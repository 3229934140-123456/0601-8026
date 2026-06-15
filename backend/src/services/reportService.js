const PDFDocument = require('pdfkit');
const ExcelJS = require('exceljs');
const db = require('../db');
const fs = require('fs');
const path = require('path');

class ReportService {
  async generateDailyReport() {
    console.log('生成每日报告...');
    
    const reportDate = new Date().toISOString().split('T')[0];
    
    const stats = await this.getCertificateStats();
    const deployStats = await this.getDeployStats();
    const riskStats = await this.getRiskStats();
    const expiryDistribution = await this.getExpiryDistribution();
    
    const healthScore = this.calculateHealthScore(stats, riskStats);

    try {
      await this.saveDailyReport(reportDate, stats, deployStats, riskStats, healthScore, expiryDistribution);
      console.log('每日报告已保存');
    } catch (err) {
      if (!err.message.includes('UNIQUE constraint failed')) {
        throw err;
      }
    }

    return { reportDate, stats, deployStats, riskStats, healthScore, expiryDistribution };
  }

  getCertificateStats() {
    return new Promise((resolve, reject) => {
      db.get(`SELECT 
        COUNT(*) as total,
        COALESCE(SUM(CASE WHEN status = 'valid' THEN 1 ELSE 0 END), 0) as valid,
        COALESCE(SUM(CASE WHEN status = 'expiring_soon' THEN 1 ELSE 0 END), 0) as expiring_soon,
        COALESCE(SUM(CASE WHEN status = 'expired' THEN 1 ELSE 0 END), 0) as expired,
        COALESCE(SUM(CASE WHEN status = 'invalid' THEN 1 ELSE 0 END), 0) as invalid,
        COALESCE(SUM(CASE WHEN days_remaining <= 30 AND days_remaining > 0 THEN 1 ELSE 0 END), 0) as expiring_30d,
        COALESCE(SUM(CASE WHEN days_remaining <= 7 AND days_remaining > 0 THEN 1 ELSE 0 END), 0) as expiring_7d,
        COALESCE(SUM(CASE WHEN days_remaining <= 1 AND days_remaining > 0 THEN 1 ELSE 0 END), 0) as expiring_1d,
        COALESCE(AVG(CASE WHEN status != 'deleted' THEN days_remaining END), 0) as avg_days_remaining
        FROM certificates WHERE status != 'deleted'`, [], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  }

  getDeployStats() {
    return new Promise((resolve, reject) => {
      db.get(`SELECT 
        COUNT(*) as total,
        COALESCE(SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END), 0) as success,
        COALESCE(SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END), 0) as failed,
        COALESCE(SUM(CASE WHEN deploy_type = 'rollback' THEN 1 ELSE 0 END), 0) as rollbacks,
        CASE WHEN COUNT(*) > 0 THEN ROUND(SUM(CASE WHEN status = 'success' AND deploy_type != 'rollback' THEN 1 ELSE 0 END) * 100.0 / NULLIF(SUM(CASE WHEN deploy_type != 'rollback' THEN 1 ELSE 0 END), 0), 2) ELSE 100 END as success_rate
        FROM deploy_records 
        WHERE DATE(deployed_at) = DATE('now')`, [], (err, row) => {
        if (err) reject(err);
        else resolve(row || { total: 0, success: 0, failed: 0, rollbacks: 0, success_rate: 100 });
      });
    });
  }

  getRiskStats() {
    return new Promise((resolve, reject) => {
      db.get(`SELECT 
        COUNT(*) as total,
        COALESCE(SUM(CASE WHEN security_level = 'high' THEN 1 ELSE 0 END), 0) as high_security,
        COALESCE(SUM(CASE WHEN security_level = 'medium' THEN 1 ELSE 0 END), 0) as medium_security,
        COALESCE(SUM(CASE WHEN security_level = 'low' THEN 1 ELSE 0 END), 0) as low_security,
        COALESCE(SUM(CASE WHEN chain_complete = 0 THEN 1 ELSE 0 END), 0) as chain_incomplete
        FROM certificates WHERE status != 'deleted'`, [], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  }

  getExpiryDistribution() {
    return new Promise((resolve, reject) => {
      db.all(`SELECT 
        CASE 
          WHEN days_remaining <= 0 THEN '已过期'
          WHEN days_remaining <= 7 THEN '0-7天'
          WHEN days_remaining <= 30 THEN '8-30天'
          WHEN days_remaining <= 90 THEN '31-90天'
          WHEN days_remaining <= 180 THEN '91-180天'
          ELSE '180天以上'
        END as range,
        COUNT(*) as count
        FROM certificates 
        WHERE status != 'deleted'
        GROUP BY range
        ORDER BY MIN(days_remaining)`, [], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  }

  calculateHealthScore(stats, riskStats) {
    if (!stats || stats.total === 0) return 100;
    
    let score = 100;
    
    score -= (stats.expired || 0) * 30;
    score -= (stats.expiring_soon || 0) * 10;
    score -= (riskStats?.low_security || 0) * 5;
    score -= (riskStats?.chain_incomplete || 0) * 3;
    
    return Math.max(0, Math.min(100, Math.round(score)));
  }

  saveDailyReport(reportDate, stats, deployStats, riskStats, healthScore, expiryDistribution) {
    return new Promise((resolve, reject) => {
      db.run(`INSERT INTO daily_reports 
        (report_date, total_certs, valid_certs, expiring_30d, expiring_7d, expiring_1d, 
         health_score, deploy_success_rate, high_risk_count, medium_risk_count, low_risk_count)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          reportDate,
          stats.total,
          stats.valid,
          stats.expiring_30d,
          stats.expiring_7d,
          stats.expiring_1d,
          healthScore,
          deployStats.success_rate,
          riskStats?.low_security || 0,
          riskStats?.medium_security || 0,
          riskStats?.high_security || 0
        ],
        function(err) {
          if (err) reject(err);
          else resolve(this.lastID);
        }
      );
    });
  }

  getDailyReports(limit = 30) {
    return new Promise((resolve, reject) => {
      db.all(`SELECT * FROM daily_reports ORDER BY report_date DESC LIMIT ?`, 
        [limit], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  }

  async generatePDFReport(reportDate, outputPath) {
    const stats = await this.getCertificateStats();
    const riskStats = await this.getRiskStats();
    const expiryDistribution = await this.getExpiryDistribution();
    const healthScore = this.calculateHealthScore(stats, riskStats);

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument();
      const stream = fs.createWriteStream(outputPath);
      
      doc.pipe(stream);
      
      doc.fontSize(20).text('SSL证书健康度日报', { align: 'center' });
      doc.moveDown();
      
      doc.fontSize(14).text(`报告日期: ${reportDate}`);
      doc.moveDown();
      
      doc.fontSize(16).text('一、整体概览');
      doc.fontSize(12).text(`健康度评分: ${healthScore}/100`);
      doc.text(`证书总数: ${stats.total}`);
      doc.text(`有效证书: ${stats.valid}`);
      doc.text(`即将到期(30天内): ${stats.expiring_30d}`);
      doc.text(`即将到期(7天内): ${stats.expiring_7d}`);
      doc.text(`已过期: ${stats.expired}`);
      doc.moveDown();
      
      doc.fontSize(16).text('二、安全级别分布');
      doc.fontSize(12).text(`高级别安全: ${riskStats.high_security}`);
      doc.text(`中级别安全: ${riskStats.medium_security}`);
      doc.text(`低级别安全: ${riskStats.low_security}`);
      doc.text(`证书链不完整: ${riskStats.chain_incomplete}`);
      doc.moveDown();
      
      doc.fontSize(16).text('三、到期分布');
      expiryDistribution.forEach(item => {
        doc.fontSize(12).text(`${item.range}: ${item.count}个`);
      });
      doc.moveDown();
      
      doc.end();
      
      stream.on('finish', () => resolve(outputPath));
      stream.on('error', reject);
    });
  }

  async generateExcelReport(outputPath) {
    const certs = await new Promise((resolve, reject) => {
      db.all(`SELECT c.*, s.name as server_name FROM certificates c 
              LEFT JOIN servers s ON c.server_id = s.id 
              WHERE c.status != 'deleted'
              ORDER BY c.days_remaining ASC`, 
        [], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });

    const workbook = new ExcelJS.Workbook();
    
    const sheet1 = workbook.addWorksheet('证书清单');
    sheet1.columns = [
      { header: 'ID', key: 'id', width: 8 },
      { header: '域名', key: 'domain', width: 30 },
      { header: '状态', key: 'status', width: 12 },
      { header: '安全级别', key: 'security_level', width: 12 },
      { header: '剩余天数', key: 'days_remaining', width: 12 },
      { header: '到期时间', key: 'not_after', width: 20 },
      { header: '服务器', key: 'server_name', width: 20 },
      { header: '重要级别', key: 'importance', width: 12 },
      { header: '负责人', key: 'owner', width: 15 }
    ];
    
    certs.forEach(cert => {
      sheet1.addRow(cert);
    });

    const sheet2 = workbook.addWorksheet('到期统计');
    sheet2.columns = [
      { header: '范围', key: 'range', width: 20 },
      { header: '数量', key: 'count', width: 15 }
    ];

    const distribution = await this.getExpiryDistribution();
    distribution.forEach(item => sheet2.addRow(item));

    await workbook.xlsx.writeFile(outputPath);
    return outputPath;
  }

  getOperationLogs(filters = {}) {
    let sql = `SELECT * FROM operation_logs WHERE 1=1`;
    const params = [];

    if (filters.operationType) {
      sql += ` AND operation_type = ?`;
      params.push(filters.operationType);
    }
    if (filters.targetType) {
      sql += ` AND target_type = ?`;
      params.push(filters.targetType);
    }
    if (filters.startDate) {
      sql += ` AND DATE(created_at) >= ?`;
      params.push(filters.startDate);
    }
    if (filters.endDate) {
      sql += ` AND DATE(created_at) <= ?`;
      params.push(filters.endDate);
    }
    if (filters.operator) {
      sql += ` AND operator LIKE ?`;
      params.push(`%${filters.operator}%`);
    }

    sql += ` ORDER BY created_at DESC`;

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

  addOperationLog(type, targetType, targetId, operator, details, ipAddress) {
    return new Promise((resolve, reject) => {
      db.run(`INSERT INTO operation_logs 
        (operation_type, target_type, target_id, operator, details, ip_address)
        VALUES (?, ?, ?, ?, ?, ?)`,
        [type, targetType, targetId, operator, details, ipAddress],
        function(err) {
          if (err) reject(err);
          else resolve(this.lastID);
        }
      );
    });
  }
}

module.exports = new ReportService();
