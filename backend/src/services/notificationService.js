const db = require('../db');
const nodemailer = require('nodemailer');

class NotificationService {
  constructor() {
    this.transporter = null;
  }

  init() {
    this.transporter = nodemailer.createTransport({
      host: 'smtp.example.com',
      port: 587,
      secure: false,
      auth: {
        user: 'admin@example.com',
        pass: 'password'
      }
    });
  }

  async sendNotification(type, title, content, recipient, level = 'normal') {
    return new Promise((resolve, reject) => {
      db.run(`INSERT INTO notifications (type, title, content, recipient, status)
              VALUES (?, ?, ?, ?, 'pending')`,
        [type, title, content, recipient],
        function(err) {
          if (err) reject(err);
          else {
            console.log(`[通知] ${title} -> ${recipient} (${level})`);
            resolve({ id: this.lastID, sent: true });
          }
        }
      );
    });
  }

  async getNotifications(filters = {}) {
    let sql = `SELECT * FROM notifications WHERE 1=1`;
    const params = [];

    if (filters.status) {
      sql += ` AND status = ?`;
      params.push(filters.status);
    }
    if (filters.type) {
      sql += ` AND type = ?`;
      params.push(filters.type);
    }

    sql += ` ORDER BY created_at DESC`;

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
}

module.exports = new NotificationService();
