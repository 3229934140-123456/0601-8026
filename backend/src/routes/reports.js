const express = require('express');
const router = express.Router();
const reportService = require('../services/reportService');
const path = require('path');
const fs = require('fs');

router.get('/daily', async (req, res) => {
  try {
    const reports = await reportService.getDailyReports(req.query.limit ? parseInt(req.query.limit) : 30);
    res.json({ success: true, data: reports });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/generate/daily', async (req, res) => {
  try {
    const result = await reportService.generateDailyReport();
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/download/pdf', async (req, res) => {
  try {
    const reportDate = req.query.date || new Date().toISOString().split('T')[0];
    const fileName = `ssl-report-${reportDate}.pdf`;
    const filePath = path.join(__dirname, '../temp', fileName);

    const tempDir = path.join(__dirname, '../temp');
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    await reportService.generatePDFReport(reportDate, filePath);
    
    res.download(filePath, fileName, (err) => {
      if (err) {
        console.error('下载失败:', err);
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/download/excel', async (req, res) => {
  try {
    const fileName = `ssl-certs-${Date.now()}.xlsx`;
    const filePath = path.join(__dirname, '../temp', fileName);

    const tempDir = path.join(__dirname, '../temp');
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    await reportService.generateExcelReport(filePath);
    
    res.download(filePath, fileName, (err) => {
      if (err) {
        console.error('下载失败:', err);
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/operations', async (req, res) => {
  try {
    const filters = {
      operationType: req.query.operationType,
      targetType: req.query.targetType,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      operator: req.query.operator,
      limit: req.query.limit ? parseInt(req.query.limit) : 100,
      offset: req.query.offset ? parseInt(req.query.offset) : 0
    };

    const logs = await reportService.getOperationLogs(filters);
    res.json({ success: true, data: logs, total: logs.length });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/operations/export', async (req, res) => {
  try {
    const filters = {
      operationType: req.query.operationType,
      targetType: req.query.targetType,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      operator: req.query.operator,
      limit: 1000
    };

    const logs = await reportService.getOperationLogs(filters);
    
    const ExcelJS = require('exceljs');
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('操作日志');
    
    sheet.columns = [
      { header: 'ID', key: 'id', width: 8 },
      { header: '操作类型', key: 'operation_type', width: 15 },
      { header: '目标类型', key: 'target_type', width: 12 },
      { header: '目标ID', key: 'target_id', width: 10 },
      { header: '操作人', key: 'operator', width: 15 },
      { header: '详情', key: 'details', width: 40 },
      { header: 'IP地址', key: 'ip_address', width: 15 },
      { header: '操作时间', key: 'created_at', width: 20 }
    ];
    
    logs.forEach(log => sheet.addRow(log));

    const fileName = `operation-logs-${Date.now()}.xlsx`;
    const filePath = path.join(__dirname, '../temp', fileName);
    
    await workbook.xlsx.writeFile(filePath);
    
    res.download(filePath, fileName);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
