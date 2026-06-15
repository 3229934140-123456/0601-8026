const express = require('express');
const cors = require('cors');
const path = require('path');
const db = require('./db');
const scheduler = require('./services/scheduler');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.use('/api/certificates', require('./routes/certificates'));
app.use('/api/servers', require('./routes/servers'));
app.use('/api/workorders', require('./routes/workorders'));
app.use('/api/renewals', require('./routes/renewals'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/notifications', require('./routes/notifications'));

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    status: 'running',
    timestamp: new Date().toISOString(),
    scheduler: scheduler.getJobs()
  });
});

app.get('/api/dashboard', async (req, res) => {
  try {
    const reportService = require('./services/reportService');
    const workOrderService = require('./services/workOrderService');
    const renewalService = require('./services/renewalService');
    
    const certStats = await reportService.getCertificateStats();
    const riskStats = await reportService.getRiskStats();
    const expiryDist = await reportService.getExpiryDistribution();
    const healthScore = reportService.calculateHealthScore(certStats, riskStats);
    const woStats = await workOrderService.getWorkOrderStats();
    const deployStats = await reportService.getDeployStats();
    const dailyReports = await reportService.getDailyReports(14);
    const renewalTasks = await renewalService.getRenewalTasks({ status: 'pending', limit: 10 });

    res.json({
      success: true,
      data: {
        certStats: { ...certStats, healthScore },
        riskStats,
        expiryDistribution: expiryDist,
        workOrderStats: woStats,
        deployStats,
        dailyReports,
        renewalTasks
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.use(express.static(path.join(__dirname, '../../frontend/build')));

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../../frontend/build/index.html'));
});

app.use((err, req, res, next) => {
  console.error('服务器错误:', err);
  res.status(500).json({ success: false, error: err.message || '服务器内部错误' });
});

app.listen(PORT, () => {
  console.log(`SSL证书管理系统后端服务已启动`);
  console.log(`服务地址: http://localhost:${PORT}`);
  console.log(`API文档: http://localhost:${PORT}/api/health`);
  
  scheduler.start();
});

module.exports = app;
