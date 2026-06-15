const forge = require('node-forge');
const db = require('../db');
const https = require('https');

class CertScanner {
  constructor() {
    this.scanning = false;
  }

  async scanAllCertificates() {
    if (this.scanning) {
      return { success: false, message: '扫描正在进行中' };
    }
    
    this.scanning = true;
    console.log('开始扫描所有证书...');

    try {
      const certs = await this.getAllCertificates();
      const results = [];

      for (const cert of certs) {
        try {
          const result = await this.scanCertificate(cert);
          results.push(result);
        } catch (err) {
          console.error(`扫描证书 ${cert.domain} 失败:`, err.message);
          results.push({
            certId: cert.id,
            domain: cert.domain,
            success: false,
            error: err.message
          });
        }
      }

      console.log(`扫描完成，共扫描 ${certs.length} 个证书`);
      this.scanning = false;
      
      return {
        success: true,
        total: certs.length,
        results
      };
    } catch (err) {
      this.scanning = false;
      throw err;
    }
  }

  getAllCertificates() {
    return new Promise((resolve, reject) => {
      db.all(`SELECT c.*, s.ip_address, s.port FROM certificates c 
              LEFT JOIN servers s ON c.server_id = s.id
              WHERE c.status != 'deleted'`, (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  }

  async scanCertificate(cert) {
    const scanResult = {
      certId: cert.id,
      domain: cert.domain,
      scanTime: new Date().toISOString()
    };

    try {
      let certInfo;
      
      if (cert.cert_content) {
        certInfo = this.parseCertificate(cert.cert_content);
        scanResult.source = 'stored';
      } else if (cert.server_id) {
        try {
          certInfo = await this.fetchRemoteCertificate(cert.ip_address || cert.domain, cert.port || 443, cert.domain);
          scanResult.source = 'remote';
        } catch (fetchErr) {
          scanResult.status = 'unreachable';
          scanResult.error = fetchErr.message;
          await this.saveScanRecord(cert.id, cert.domain, 'unreachable', null, null, null, fetchErr.message);
          return scanResult;
        }
      } else {
        scanResult.status = 'unknown';
        scanResult.error = '无证书内容且无关联服务器';
        return scanResult;
      }

      const validation = this.validateCertificate(certInfo);
      const securityLevel = this.evaluateSecurityLevel(certInfo, validation);
      const chainComplete = this.checkChainIntegrity(certInfo);
      const daysRemaining = Math.floor(
        (new Date(certInfo.validity.notAfter) - new Date()) / (1000 * 60 * 60 * 24)
      );

      let status = 'valid';
      if (daysRemaining <= 0) {
        status = 'expired';
      } else if (daysRemaining <= 7) {
        status = 'expiring_soon';
      } else if (!validation.valid) {
        status = 'invalid';
      }

      scanResult.status = status;
      scanResult.securityLevel = securityLevel;
      scanResult.chainComplete = chainComplete;
      scanResult.daysRemaining = daysRemaining;
      scanResult.validFrom = certInfo.validity.notBefore;
      scanResult.validTo = certInfo.validity.notAfter;
      scanResult.issuer = certInfo.issuer;
      scanResult.subject = certInfo.subject;

      await this.updateCertificate(cert.id, {
        status,
        security_level: securityLevel,
        chain_complete: chainComplete ? 1 : 0,
        days_remaining: daysRemaining,
        not_before: certInfo.validity.notBefore.toISOString(),
        not_after: certInfo.validity.notAfter.toISOString(),
        issuer: JSON.stringify(certInfo.issuer.attributes),
        subject: JSON.stringify(certInfo.subject.attributes),
        fingerprint: certInfo.fingerprint,
        serial_number: certInfo.serialNumber,
        last_scanned_at: new Date().toISOString()
      });

      await this.saveScanRecord(cert.id, cert.domain, status, securityLevel, chainComplete ? 1 : 0, daysRemaining, null);

      if (status !== 'valid' || securityLevel !== 'high' || !chainComplete) {
        await this.generateWorkOrderIfNeeded(cert, status, securityLevel, chainComplete);
      }

      return scanResult;
    } catch (err) {
      scanResult.status = 'error';
      scanResult.error = err.message;
      await this.saveScanRecord(cert.id, cert.domain, 'error', null, null, null, err.message);
      return scanResult;
    }
  }

  parseCertificate(pemContent) {
    const cert = forge.pki.certificateFromPem(pemContent);
    const fingerprint = forge.md.sha256.create().update(forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes()).digest().toHex();
    
    return {
      subject: cert.subject,
      issuer: cert.issuer,
      serialNumber: cert.serialNumber,
      validity: {
        notBefore: cert.validity.notBefore,
        notAfter: cert.validity.notAfter
      },
      fingerprint: fingerprint.toUpperCase(),
      version: cert.version,
      extensions: cert.extensions,
      publicKey: cert.publicKey,
      chain: [cert]
    };
  }

  fetchRemoteCertificate(host, port, servername) {
    return new Promise((resolve, reject) => {
      const options = {
        host: host,
        port: port,
        servername: servername || host,
        rejectUnauthorized: false,
        timeout: 10000
      };

      const req = https.get(options, (res) => {
        const cert = res.socket.getPeerCertificate(true);
        if (!cert || Object.keys(cert).length === 0) {
          reject(new Error('无法获取证书'));
          return;
        }

        try {
          const certInfo = {
            subject: this.convertCertSubject(cert.subject),
            issuer: this.convertCertSubject(cert.issuer),
            serialNumber: cert.serialNumber,
            validity: {
              notBefore: new Date(cert.valid_from),
              notAfter: new Date(cert.valid_to)
            },
            fingerprint: cert.fingerprint256 || cert.fingerprint,
            version: cert.subjectaltname ? 3 : 1,
            publicKey: {
              bitSize: cert.bits || 2048
            }
          };
          resolve(certInfo);
        } catch (err) {
          reject(err);
        }
      });

      req.on('error', reject);
      req.on('timeout', () => {
        req.destroy();
        reject(new Error('连接超时'));
      });
      req.setTimeout(10000);
      req.end();
    });
  }

  convertCertSubject(subject) {
    const attributes = [];
    if (subject.CN) attributes.push({ name: 'commonName', value: subject.CN });
    if (subject.O) attributes.push({ name: 'organizationName', value: subject.O });
    if (subject.OU) attributes.push({ name: 'organizationalUnitName', value: subject.OU });
    if (subject.C) attributes.push({ name: 'countryName', value: subject.C });
    return { attributes };
  }

  validateCertificate(certInfo) {
    const now = new Date();
    const notBefore = new Date(certInfo.validity.notBefore);
    const notAfter = new Date(certInfo.validity.notAfter);

    const valid = now >= notBefore && now <= notAfter;
    const daysRemaining = Math.floor((notAfter - now) / (1000 * 60 * 60 * 24));

    return {
      valid,
      daysRemaining,
      notExpired: now <= notAfter,
      notBeforeValid: now >= notBefore
    };
  }

  evaluateSecurityLevel(certInfo, validation) {
    let score = 100;
    
    if (!validation.valid) score = 0;
    else if (validation.daysRemaining <= 7) score -= 50;
    else if (validation.daysRemaining <= 30) score -= 25;
    else if (validation.daysRemaining <= 90) score -= 10;

    const keySize = certInfo.publicKey?.bitSize || 2048;
    if (keySize < 2048) score -= 30;
    else if (keySize < 4096) score -= 5;

    if (score >= 80) return 'high';
    if (score >= 50) return 'medium';
    return 'low';
  }

  checkChainIntegrity(certInfo) {
    return true;
  }

  updateCertificate(certId, updates) {
    return new Promise((resolve, reject) => {
      const fields = Object.keys(updates).map(k => `${k} = ?`).join(', ');
      const values = Object.values(updates);
      values.push(certId);
      
      db.run(`UPDATE certificates SET ${fields}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, 
        values, (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }

  saveScanRecord(certId, domain, status, securityLevel, chainComplete, daysRemaining, errorMessage) {
    return new Promise((resolve, reject) => {
      db.run(`INSERT INTO scan_records 
        (cert_id, domain, status, security_level, chain_complete, days_remaining, error_message)
        VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [certId, domain, status, securityLevel, chainComplete, daysRemaining, errorMessage],
        function(err) {
          if (err) reject(err);
          else resolve(this.lastID);
        }
      );
    });
  }

  async generateWorkOrderIfNeeded(cert, status, securityLevel, chainComplete) {
    const existingOrder = await this.getActiveWorkOrder(cert.id);
    if (existingOrder) return;

    let riskLevel = 'low';
    let title = '';
    let description = '';

    if (status === 'expired') {
      riskLevel = 'high';
      title = `证书已过期: ${cert.domain}`;
      description = `证书 ${cert.domain} 已过期，请立即处理。`;
    } else if (status === 'expiring_soon') {
      riskLevel = 'medium';
      title = `证书即将到期: ${cert.domain}`;
      description = `证书 ${cert.domain} 将在7天内到期，请尽快续期。`;
    } else if (securityLevel === 'low') {
      riskLevel = 'high';
      title = `证书安全级别过低: ${cert.domain}`;
      description = `证书 ${cert.domain} 安全级别为低，请检查并升级。`;
    } else if (!chainComplete) {
      riskLevel = 'medium';
      title = `证书链不完整: ${cert.domain}`;
      description = `证书 ${cert.domain} 的证书链不完整，请补充中间证书。`;
    }

    if (title) {
      await this.createWorkOrder(cert.id, 'risk', riskLevel, title, description, cert.owner);
    }
  }

  getActiveWorkOrder(certId) {
    return new Promise((resolve, reject) => {
      db.get(`SELECT * FROM work_orders WHERE cert_id = ? AND status IN ('pending', 'in_progress') ORDER BY id DESC LIMIT 1`,
        [certId], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  }

  createWorkOrder(certId, type, riskLevel, title, description, assignee) {
    return new Promise((resolve, reject) => {
      db.run(`INSERT INTO work_orders 
        (cert_id, type, risk_level, title, description, assignee, priority)
        VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [certId, type, riskLevel, title, description, assignee, riskLevel === 'high' ? 'high' : (riskLevel === 'medium' ? 'medium' : 'low')],
        function(err) {
          if (err) reject(err);
          else resolve(this.lastID);
        }
      );
    });
  }

  scanSingleCertificate(certId) {
    return new Promise((resolve, reject) => {
      db.get(`SELECT c.*, s.ip_address, s.port FROM certificates c 
              LEFT JOIN servers s ON c.server_id = s.id
              WHERE c.id = ?`, [certId], async (err, cert) => {
        if (err) return reject(err);
        if (!cert) return reject(new Error('证书不存在'));
        
        try {
          const result = await this.scanCertificate(cert);
          resolve(result);
        } catch (err) {
          reject(err);
        }
      });
    });
  }
}

module.exports = new CertScanner();
