const db = require('../db');

class WorkOrderService {
  async createWorkOrder(certId, type, riskLevel, title, description, assignee, priority) {
    return new Promise((resolve, reject) => {
      const dueDate = this.calculateDueDate(riskLevel);
      
      db.run(`INSERT INTO work_orders 
        (cert_id, type, risk_level, title, description, assignee, priority, due_date)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [certId, type, riskLevel, title, description, assignee, priority || riskLevel, dueDate],
        function(err) {
          if (err) reject(err);
          else resolve({ id: this.lastID, title, status: 'pending' });
        }
      );
    });
  }

  calculateDueDate(riskLevel) {
    const now = new Date();
    switch (riskLevel) {
      case 'high':
        now.setDate(now.getDate() + 1);
        break;
      case 'medium':
        now.setDate(now.getDate() + 3);
        break;
      case 'low':
      default:
        now.setDate(now.getDate() + 7);
        break;
    }
    return now.toISOString();
  }

  getWorkOrders(filters = {}) {
    let sql = `SELECT wo.*, c.domain, c.importance 
               FROM work_orders wo 
               LEFT JOIN certificates c ON wo.cert_id = c.id 
               WHERE 1=1`;
    const params = [];

    if (filters.status) {
      sql += ` AND wo.status = ?`;
      params.push(filters.status);
    }
    if (filters.riskLevel) {
      sql += ` AND wo.risk_level = ?`;
      params.push(filters.riskLevel);
    }
    if (filters.assignee) {
      sql += ` AND wo.assignee = ?`;
      params.push(filters.assignee);
    }
    if (filters.certId) {
      sql += ` AND wo.cert_id = ?`;
      params.push(filters.certId);
    }
    if (filters.type) {
      sql += ` AND wo.type = ?`;
      params.push(filters.type);
    }

    sql += ` ORDER BY 
              CASE wo.risk_level 
                WHEN 'high' THEN 1 
                WHEN 'medium' THEN 2 
                ELSE 3 
              END,
              wo.created_at DESC`;

    if (filters.limit) {
      sql += ` LIMIT ?`;
      params.push(filters.limit);
    }

    return new Promise((resolve, reject) => {
      db.all(sql, params, (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  }

  getWorkOrderById(id) {
    return new Promise((resolve, reject) => {
      db.get(`SELECT wo.*, c.domain, c.importance 
              FROM work_orders wo 
              LEFT JOIN certificates c ON wo.cert_id = c.id 
              WHERE wo.id = ?`, [id], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  }

  updateWorkOrder(id, updates) {
    return new Promise((resolve, reject) => {
      const fields = Object.keys(updates).map(k => `${k} = ?`).join(', ');
      const values = Object.values(updates);
      values.push(id);
      
      db.run(`UPDATE work_orders SET ${fields} WHERE id = ?`, 
        values, function(err) {
        if (err) reject(err);
        else resolve({ updated: this.changes });
      });
    });
  }

  resolveWorkOrder(id, resolution = '') {
    return new Promise((resolve, reject) => {
      db.run(`UPDATE work_orders SET status = 'resolved', resolved_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [id], function(err) {
          if (err) reject(err);
          else resolve({ updated: this.changes });
        }
      );
    });
  }

  getWorkOrderStats() {
    return new Promise((resolve, reject) => {
      db.get(`SELECT 
        COUNT(*) as total,
        COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) as pending,
        COALESCE(SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END), 0) as in_progress,
        COALESCE(SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END), 0) as resolved,
        COALESCE(SUM(CASE WHEN risk_level = 'high' AND status != 'resolved' THEN 1 ELSE 0 END), 0) as high_risk,
        COALESCE(SUM(CASE WHEN risk_level = 'medium' AND status != 'resolved' THEN 1 ELSE 0 END), 0) as medium_risk,
        COALESCE(SUM(CASE WHEN risk_level = 'low' AND status != 'resolved' THEN 1 ELSE 0 END), 0) as low_risk
        FROM work_orders`, [], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  }
}

module.exports = new WorkOrderService();
