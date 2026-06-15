const express = require('express');
const router = express.Router();
const notificationService = require('../services/notificationService');

router.get('/', async (req, res) => {
  try {
    const notifications = await notificationService.getNotifications({
      status: req.query.status,
      type: req.query.type,
      limit: req.query.limit ? parseInt(req.query.limit) : 50
    });
    res.json({ success: true, data: notifications });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const { type, title, content, recipient, level } = req.body;
    const result = await notificationService.sendNotification(type, title, content, recipient, level);
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

module.exports = router;
