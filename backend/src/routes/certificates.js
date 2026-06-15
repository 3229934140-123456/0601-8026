const express = require('express');
const router = express.Router();
const certManager = require('../services/certManager');
const certScanner = require('../services/certScanner');
const reportService = require('../services/reportService');

router.get('/', async (req, res) => {
  try {
    const filters = {
      domain: req.query.domain,
      status: req.query.status,
      importance: req.query.importance,
      securityLevel: req.query.securityLevel,
      serverId: req.query.serverId ? parseInt(req.query.serverId) : undefined,
      minDays: req.query.minDays !== undefined ? parseInt(req.query.minDays) : undefined,
      maxDays: req.query.maxDays !== undefined ? parseInt(req.query.maxDays) : undefined,
      sortBy: req.query.sortBy,
      sortOrder: req.query.sortOrder,
      limit: req.query.limit ? parseInt(req.query.limit) : undefined,
      offset: req.query.offset ? parseInt(req.query.offset) : undefined
    };

    const certs = await certManager.getAllCertificates(filters);
    res.json({ success: true, data: certs, total: certs.length });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/stats', async (req, res) => {
  try {
    const certStats = await reportService.getCertificateStats();
    const riskStats = await reportService.getRiskStats();
    const expiryDist = await reportService.getExpiryDistribution();
    const healthScore = reportService.calculateHealthScore(certStats, riskStats);

    res.json({
      success: true,
      data: {
        ...certStats,
        healthScore,
        riskStats,
        expiryDistribution: expiryDist
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const cert = await certManager.getCertificateById(req.params.id);
    if (!cert) {
      return res.status(404).json({ success: false, error: '证书不存在' });
    }
    res.json({ success: true, data: cert });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/upload', async (req, res) => {
  try {
    const result = await certManager.uploadCertificate(req.body);
    
    await reportService.addOperationLog(
      'upload',
      'certificate',
      result.id,
      req.body.operator || 'admin',
      `上传证书: ${req.body.domain}`,
      req.ip
    );

    res.json({ success: true, data: result });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

router.post('/request', async (req, res) => {
  try {
    const { domain, csrContent, serverId } = req.body;
    const result = await certManager.requestCertificate(domain, csrContent, serverId);
    
    await reportService.addOperationLog(
      'request',
      'certificate',
      result.id,
      'system',
      `申请证书: ${domain}`,
      req.ip
    );

    res.json({ success: true, data: result });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

router.post('/scan', async (req, res) => {
  try {
    const result = await certScanner.scanAllCertificates();
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/:id/scan', async (req, res) => {
  try {
    const result = await certScanner.scanSingleCertificate(parseInt(req.params.id));
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/:id/deploy', async (req, res) => {
  try {
    const { serverId, operator } = req.body;
    const result = await certManager.deployCertificate(
      parseInt(req.params.id), 
      parseInt(serverId), 
      operator || 'admin'
    );
    
    await reportService.addOperationLog(
      'deploy',
      'certificate',
      parseInt(req.params.id),
      operator || 'admin',
      `部署证书到服务器 ${serverId}`,
      req.ip
    );

    res.json({ success: true, data: result });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

router.post('/validate/csr', async (req, res) => {
  try {
    const result = certManager.validateCSR(req.body.csrContent);
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

router.post('/validate/cert-key', async (req, res) => {
  try {
    const result = certManager.validateCertAndKey(req.body.certContent, req.body.keyContent);
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

router.get('/:id/scan-history', async (req, res) => {
  try {
    const history = await certManager.getScanHistory(parseInt(req.params.id), req.query.limit ? parseInt(req.query.limit) : 50);
    res.json({ success: true, data: history });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/:id/deploy-history', async (req, res) => {
  try {
    const history = await certManager.getDeployHistory(parseInt(req.params.id), req.query.limit ? parseInt(req.query.limit) : 50);
    res.json({ success: true, data: history });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const result = await certManager.updateCertificate(parseInt(req.params.id), req.body);
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const result = await certManager.deleteCertificate(parseInt(req.params.id));
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
