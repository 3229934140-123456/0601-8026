const express = require('express');
const router = express.Router();
const workOrderService = require('../services/workOrderService');
const reportService = require('../services/reportService');

router.get('/', async (req, res) => {
  try {
    const filters = {
      status: req.query.status,
      riskLevel: req.query.riskLevel,
      assignee: req.query.assignee,
      certId: req.query.certId ? parseInt(req.query.certId) : undefined,
      type: req.query.type,
      limit: req.query.limit ? parseInt(req.query.limit) : undefined
    };

    const orders = await workOrderService.getWorkOrders(filters);
    res.json({ success: true, data: orders });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/stats', async (req, res) => {
  try {
    const stats = await workOrderService.getWorkOrderStats();
    res.json({ success: true, data: stats });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const order = await workOrderService.getWorkOrderById(parseInt(req.params.id));
    if (!order) {
      return res.status(404).json({ success: false, error: '工单不存在' });
    }
    res.json({ success: true, data: order });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const { certId, type, riskLevel, title, description, assignee, priority } = req.body;
    const result = await workOrderService.createWorkOrder(
      parseInt(certId), type, riskLevel, title, description, assignee, priority
    );

    await reportService.addOperationLog(
      'create',
      'workorder',
      result.id,
      req.body.operator || 'admin',
      `创建工单: ${title}`,
      req.ip
    );

    res.json({ success: true, data: result });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const result = await workOrderService.updateWorkOrder(parseInt(req.params.id), req.body);
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

router.post('/:id/resolve', async (req, res) => {
  try {
    const result = await workOrderService.resolveWorkOrder(parseInt(req.params.id), req.body.resolution);
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

module.exports = router;
