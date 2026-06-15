const express = require('express');
const router = express.Router();
const certManager = require('../services/certManager');

router.get('/', async (req, res) => {
  try {
    const servers = await certManager.getAllServers();
    res.json({ success: true, data: servers });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const server = await certManager.getServerById(parseInt(req.params.id));
    if (!server) {
      return res.status(404).json({ success: false, error: '服务器不存在' });
    }
    res.json({ success: true, data: server });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const { name, ip_address, port, environment } = req.body;
    
    const result = await new Promise((resolve, reject) => {
      const db = require('../db');
      db.run(`INSERT INTO servers (name, ip_address, port, environment) VALUES (?, ?, ?, ?)`,
        [name, ip_address, port || 443, environment || 'production'],
        function(err) {
          if (err) reject(err);
          else resolve({ id: this.lastID });
        }
      );
    });

    res.json({ success: true, data: result });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

module.exports = router;
