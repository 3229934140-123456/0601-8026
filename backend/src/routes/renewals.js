const express = require('express');
const router = express.Router();
const renewalService = require('../services/renewalService');

router.get('/', async (req, res) => {
  try {
    const filters = {
      status: req.query.status,
      certId: req.query.certId ? parseInt(req.query.certId) : undefined
    };

    const tasks = await renewalService.getRenewalTasks(filters);
    res.json({ success: true, data: tasks });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/check', async (req, res) => {
  try {
    const result = await renewalService.checkRenewals();
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/:id/complete', async (req, res) => {
  try {
    const result = await renewalService.completeTask(parseInt(req.params.id));
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

module.exports = router;
