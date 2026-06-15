const db = require('../db');
const notificationService = require('./notificationService');

class RenewalService {
  constructor() {
    this.triggerDays = [30, 7, 1];
  }

  async checkRenewals() {
    console.log('检查证书续期...');
    
    const certs = await this.getCertsForRenewalCheck();
    const tasks = [];

    for (const cert of certs) {
      for (const days of this.triggerDays) {
        if (cert.days_remaining <= days && cert.days_remaining > 0) {
          const existingTask = await this.getExistingTask(cert.id, days);
          if (!existingTask) {
            const task = await this.createRenewalTask(cert, days);
            tasks.push(task);
          }
          break;
        }
      }
    }

    await this.checkEscalations();

    console.log(`续期检查完成，生成 ${tasks.length} 个新任务`);
    return { total: certs.length, newTasks: tasks.length, tasks };
  }

  getCertsForRenewalCheck() {
    return new Promise((resolve, reject) => {
      db.all(`SELECT * FROM certificates 
              WHERE status IN ('valid', 'expiring_soon') 
              AND days_remaining <= 30 
              AND days_remaining > 0
              ORDER BY days_remaining ASC`, 
        [], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  }

  getExistingTask(certId, triggerDays) {
    return new Promise((resolve, reject) => {
      db.get(`SELECT * FROM renewal_tasks 
              WHERE cert_id = ? AND trigger_days = ? AND status = 'pending'`,
        [certId, triggerDays], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  }

  async createRenewalTask(cert, triggerDays) {
    const assignee = this.getAssigneeByImportance(cert.importance);
    
    return new Promise((resolve, reject) => {
      db.run(`INSERT INTO renewal_tasks 
        (cert_id, domain, trigger_days, assignee, status)
        VALUES (?, ?, ?, ?, 'pending')`,
        [cert.id, cert.domain, triggerDays, assignee],
        async function(err) {
          if (err) {
            reject(err);
            return;
          }

          const taskId = this.lastID;
          
          const title = `证书续期提醒: ${cert.domain}`;
          const content = `证书 ${cert.domain} 将在 ${triggerDays} 天内到期，请及时续期。\n重要级别: ${cert.importance}\n负责人: ${assignee}`;
          
          await notificationService.sendNotification('renewal', title, content, assignee, 
            cert.importance === 'critical' ? 'high' : 'normal');

          resolve({ id: taskId, cert_id: cert.id, domain: cert.domain, trigger_days: triggerDays });
        }
      );
    });
  }

  getAssigneeByImportance(importance) {
    const assignees = {
      'critical': '高级管理员',
      'high': '运维主管',
      'medium': '运维工程师',
      'normal': '运维工程师',
      'low': '初级运维'
    };
    return assignees[importance] || '运维工程师';
  }

  async checkEscalations() {
    const pendingTasks = await this.getPendingTasks();
    const escalated = [];

    for (const task of pendingTasks) {
      const cert = await this.getCertById(task.cert_id);
      if (!cert) continue;

      const overdue = this.isTaskOverdue(task);
      
      if (overdue && !task.escalated) {
        await this.escalateTask(task, cert);
        escalated.push(task.id);
      }
    }

    return escalated;
  }

  getPendingTasks() {
    return new Promise((resolve, reject) => {
      db.all(`SELECT * FROM renewal_tasks WHERE status = 'pending'`, [], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  }

  getCertById(certId) {
    return new Promise((resolve, reject) => {
      db.get(`SELECT * FROM certificates WHERE id = ?`, [certId], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  }

  isTaskOverdue(task) {
    const created = new Date(task.created_at);
    const now = new Date();
    const hoursPassed = (now - created) / (1000 * 60 * 60);
    
    const escalationHours = task.trigger_days <= 1 ? 4 : (task.trigger_days <= 7 ? 24 : 72);
    return hoursPassed > escalationHours;
  }

  async escalateTask(task, cert) {
    const superior = this.getSuperior(cert.importance);
    
    await new Promise((resolve, reject) => {
      db.run(`UPDATE renewal_tasks SET escalated = 1 WHERE id = ?`,
        [task.id], (err) => {
          if (err) reject(err);
          else resolve();
        }
      );
    });

    const title = `【升级通知】证书续期任务逾期: ${task.domain}`;
    const content = `证书 ${task.domain} 的续期任务已逾期，请关注处理。\n原负责人: ${task.assignee}\n剩余天数: ${task.trigger_days} 天`;
    
    await notificationService.sendNotification('escalation', title, content, superior, 'high');

    return { escalated: true, superior };
  }

  getSuperior(importance) {
    const superiors = {
      'critical': 'CTO',
      'high': '技术总监',
      'medium': '运维主管',
      'normal': '运维主管',
      'low': '运维工程师'
    };
    return superiors[importance] || '运维主管';
  }

  getRenewalTasks(filters = {}) {
    let sql = `SELECT rt.*, c.importance, c.owner, c.days_remaining 
               FROM renewal_tasks rt 
               LEFT JOIN certificates c ON rt.cert_id = c.id 
               WHERE 1=1`;
    const params = [];

    if (filters.status) {
      sql += ` AND rt.status = ?`;
      params.push(filters.status);
    }
    if (filters.certId) {
      sql += ` AND rt.cert_id = ?`;
      params.push(filters.certId);
    }

    sql += ` ORDER BY rt.created_at DESC`;

    return new Promise((resolve, reject) => {
      db.all(sql, params, (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  }

  completeTask(taskId) {
    return new Promise((resolve, reject) => {
      db.run(`UPDATE renewal_tasks SET status = 'completed', completed_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [taskId], function(err) {
          if (err) reject(err);
          else resolve({ updated: this.changes });
        }
      );
    });
  }
}

module.exports = new RenewalService();
