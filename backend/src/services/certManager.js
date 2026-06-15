const forge = require('node-forge');
const db = require('../db');
const certScanner = require('./certScanner');

class CertManager {
  async getAllCertificates(filters = {}) {
    let sql = `SELECT c.*, s.name as server_name, s.ip_address 
               FROM certificates c 
               LEFT JOIN servers s ON c.server_id = s.id 
               WHERE 1=1`;
    const params = [];

    if (filters.domain) {
      sql += ` AND c.domain LIKE ?`;
      params.push(`%${filters.domain}%`);
    }
    if (filters.status) {
      sql += ` AND c.status = ?`;
      params.push(filters.status);
    }
    if (filters.importance) {
      sql += ` AND c.importance = ?`;
      params.push(filters.importance);
    }
    if (filters.securityLevel) {
      sql += ` AND c.security_level = ?`;
      params.push(filters.securityLevel);
    }
    if (filters.serverId) {
      sql += ` AND c.server_id = ?`;
      params.push(filters.serverId);
    }
    if (filters.minDays !== undefined) {
      sql += ` AND c.days_remaining >= ?`;
      params.push(filters.minDays);
    }
    if (filters.maxDays !== undefined) {
      sql += ` AND c.days_remaining <= ?`;
      params.push(filters.maxDays);
    }

    if (filters.sortBy) {
      const order = filters.sortOrder === 'desc' ? 'DESC' : 'ASC';
      sql += ` ORDER BY c.${filters.sortBy} ${order}`;
    } else {
      sql += ` ORDER BY c.days_remaining ASC`;
    }

    if (filters.limit) {
      sql += ` LIMIT ?`;
      params.push(filters.limit);
    }
    if (filters.offset) {
      sql += ` OFFSET ?`;
      params.push(filters.offset);
    }

    return new Promise((resolve, reject) => {
      db.all(sql, params, (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  }

  getCertificateById(id) {
    return new Promise((resolve, reject) => {
      db.get(`SELECT c.*, s.name as server_name, s.ip_address, s.port as server_port
              FROM certificates c 
              LEFT JOIN servers s ON c.server_id = s.id 
              WHERE c.id = ?`, [id], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  }

  async uploadCertificate(data) {
    const { domain, certContent, keyContent, csrContent, serverId, importance, owner } = data;

    const validation = this.validateCertAndKey(certContent, keyContent);
    if (!validation.valid) {
      throw new Error(`证书验证失败: ${validation.error}`);
    }

    const certInfo = this.parseCert(certContent);
    const daysRemaining = Math.floor(
      (new Date(certInfo.validity.notAfter) - new Date()) / (1000 * 60 * 60 * 24)
    );

    let status = 'valid';
    if (daysRemaining <= 0) status = 'expired';
    else if (daysRemaining <= 7) status = 'expiring_soon';

    const securityLevel = daysRemaining <= 7 ? 'low' : (daysRemaining <= 30 ? 'medium' : 'high');

    return new Promise((resolve, reject) => {
      db.run(`INSERT INTO certificates 
        (domain, subject, issuer, serial_number, fingerprint, not_before, not_after, 
         days_remaining, status, security_level, chain_complete, server_id, 
         cert_content, key_content, csr_content, importance, owner)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          domain || certInfo.domain,
          JSON.stringify(certInfo.subject.attributes),
          JSON.stringify(certInfo.issuer.attributes),
          certInfo.serialNumber,
          certInfo.fingerprint,
          certInfo.validity.notBefore.toISOString(),
          certInfo.validity.notAfter.toISOString(),
          daysRemaining,
          status,
          securityLevel,
          1,
          serverId || null,
          certContent,
          keyContent || null,
          csrContent || null,
          importance || 'normal',
          owner || null
        ],
        function(err) {
          if (err) reject(err);
          else resolve({ id: this.lastID, ...certInfo, daysRemaining, status });
        }
      );
    });
  }

  validateCertAndKey(certPem, keyPem) {
    try {
      if (!certPem) {
        return { valid: false, error: '证书内容不能为空' };
      }

      const cert = forge.pki.certificateFromPem(certPem);

      if (keyPem) {
        const privateKey = forge.pki.privateKeyFromPem(keyPem);
        const certPublicKey = cert.publicKey;
        
        const testData = 'test data for key validation';
        const encrypted = certPublicKey.encrypt(testData);
        const decrypted = privateKey.decrypt(encrypted);
        
        if (decrypted !== testData) {
          return { valid: false, error: '证书与密钥不匹配' };
        }
      }

      return { valid: true, cert };
    } catch (err) {
      return { valid: false, error: err.message };
    }
  }

  parseCert(certPem) {
    const cert = forge.pki.certificateFromPem(certPem);
    const fingerprint = forge.md.sha256.create()
      .update(forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes())
      .digest()
      .toHex()
      .toUpperCase();

    let domain = '';
    const cnAttr = cert.subject.attributes.find(a => a.name === 'commonName');
    if (cnAttr) domain = cnAttr.value;

    return {
      subject: cert.subject,
      issuer: cert.issuer,
      serialNumber: cert.serialNumber,
      fingerprint,
      validity: {
        notBefore: cert.validity.notBefore,
        notAfter: cert.validity.notAfter
      },
      domain,
      version: cert.version
    };
  }

  validateCSR(csrPem) {
    try {
      const csr = forge.pki.certificationRequestFromPem(csrPem);
      
      if (!csr.verify()) {
        return { valid: false, error: 'CSR签名验证失败' };
      }

      let domain = '';
      const cnAttr = csr.subject.attributes.find(a => a.name === 'commonName');
      if (cnAttr) domain = cnAttr.value;

      return {
        valid: true,
        subject: csr.subject,
        publicKey: csr.publicKey,
        domain
      };
    } catch (err) {
      return { valid: false, error: err.message };
    }
  }

  async requestCertificate(domain, csrContent, serverId) {
    const csrValidation = this.validateCSR(csrContent);
    if (!csrValidation.valid) {
      throw new Error(`CSR验证失败: ${csrValidation.error}`);
    }

    const mockCert = this.generateMockCertificate(domain, csrValidation);
    const certPem = forge.pki.certificateToPem(mockCert.cert);
    const keyPem = forge.pki.privateKeyToPem(mockCert.privateKey);

    return this.uploadCertificate({
      domain,
      certContent: certPem,
      keyContent: keyPem,
      csrContent,
      serverId,
      importance: 'normal',
      owner: '系统自动申请'
    });
  }

  generateMockCertificate(domain, csrValidation) {
    const keys = forge.pki.rsa.generateKeyPair(2048);
    const cert = forge.pki.createCertificate();
    
    cert.publicKey = keys.publicKey;
    cert.serialNumber = Math.floor(Math.random() * 1000000).toString();
    cert.validity.notBefore = new Date();
    cert.validity.notAfter = new Date();
    cert.validity.notAfter.setFullYear(cert.validity.notAfter.getFullYear() + 1);

    const attrs = [
      { name: 'commonName', value: domain },
      { name: 'countryName', value: 'CN' },
      { name: 'organizationName', value: 'SSL Manager' }
    ];
    
    cert.setSubject(attrs);
    cert.setIssuer([{ name: 'commonName', value: 'SSL Manager Test CA' }]);
    cert.sign(keys.privateKey, forge.md.sha256.create());

    return {
      cert,
      privateKey: keys.privateKey,
      publicKey: keys.publicKey
    };
  }

  async deployCertificate(certId, serverId, operator = 'system') {
    const cert = await this.getCertificateById(certId);
    if (!cert) {
      throw new Error('证书不存在');
    }

    const server = await this.getServerById(serverId);
    if (!server) {
      throw new Error('服务器不存在');
    }

    let deployStatus = 'success';
    let result = '部署成功';

    try {
      await this.simulateDeploy(cert, server);
      
      await new Promise((resolve, reject) => {
        db.run(`INSERT INTO deploy_records 
          (cert_id, server_id, deploy_type, status, result, operator)
          VALUES (?, ?, ?, ?, ?, ?)`,
          [certId, serverId, 'manual', 'success', '证书部署成功', operator],
          (err) => {
            if (err) reject(err);
            else resolve();
          }
        );
      });

      await new Promise((resolve, reject) => {
        db.run(`UPDATE certificates SET server_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
          [serverId, certId], (err) => {
            if (err) reject(err);
            else resolve();
          }
        );
      });

      const verifyResult = await this.verifyDeployment(cert, server);
      if (!verifyResult.success) {
        deployStatus = 'failed';
        result = `部署验证失败: ${verifyResult.error}`;
        await this.rollbackDeployment(certId, serverId, operator);
      }

      return { success: deployStatus === 'success', status: deployStatus, result, server };
    } catch (err) {
      deployStatus = 'failed';
      result = err.message;
      
      await new Promise((resolve, reject) => {
        db.run(`INSERT INTO deploy_records 
          (cert_id, server_id, deploy_type, status, result, operator)
          VALUES (?, ?, ?, ?, ?, ?)`,
          [certId, serverId, 'manual', 'failed', err.message, operator],
          (err) => {
            if (err) reject(err);
            else resolve();
          }
        );
      });

      return { success: false, status: 'failed', result: err.message };
    }
  }

  async simulateDeploy(cert, server) {
    await new Promise(resolve => setTimeout(resolve, 500));
    return true;
  }

  async verifyDeployment(cert, server) {
    await new Promise(resolve => setTimeout(resolve, 300));
    return { success: true };
  }

  async rollbackDeployment(certId, serverId, operator) {
    await new Promise((resolve, reject) => {
      db.run(`INSERT INTO deploy_records 
        (cert_id, server_id, deploy_type, status, result, operator, rollback_at)
        VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
        [certId, serverId, 'rollback', 'success', '回滚成功', operator],
        (err) => {
          if (err) reject(err);
          else resolve();
        }
      );
    });

    return { success: true };
  }

  getServerById(id) {
    return new Promise((resolve, reject) => {
      db.get(`SELECT * FROM servers WHERE id = ?`, [id], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  }

  getAllServers() {
    return new Promise((resolve, reject) => {
      db.all(`SELECT * FROM servers ORDER BY name`, [], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  }

  getScanHistory(certId, limit = 50) {
    return new Promise((resolve, reject) => {
      db.all(`SELECT * FROM scan_records WHERE cert_id = ? ORDER BY scan_time DESC LIMIT ?`,
        [certId, limit], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  }

  getDeployHistory(certId, limit = 50) {
    return new Promise((resolve, reject) => {
      db.all(`SELECT d.*, s.name as server_name FROM deploy_records d 
              LEFT JOIN servers s ON d.server_id = s.id 
              WHERE d.cert_id = ? 
              ORDER BY d.deployed_at DESC LIMIT ?`,
        [certId, limit], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  }

  updateCertificate(certId, updates) {
    return new Promise((resolve, reject) => {
      const fields = Object.keys(updates).map(k => `${k} = ?`).join(', ');
      const values = Object.values(updates);
      values.push(certId);
      
      db.run(`UPDATE certificates SET ${fields}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, 
        values, function(err) {
        if (err) reject(err);
        else resolve({ changed: this.changes });
      });
    });
  }

  deleteCertificate(certId) {
    return new Promise((resolve, reject) => {
      db.run(`UPDATE certificates SET status = 'deleted', updated_at = CURRENT_TIMESTAMP WHERE id = ?`, 
        [certId], function(err) {
        if (err) reject(err);
        else resolve({ deleted: this.changes });
      });
    });
  }
}

module.exports = new CertManager();
