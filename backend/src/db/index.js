const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, '../../data/cert-manager.db');

const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('数据库连接失败:', err.message);
  } else {
    console.log('数据库连接成功');
    initDatabase();
  }
});

function initDatabase() {
  db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS certificates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      domain TEXT NOT NULL,
      subject TEXT,
      issuer TEXT,
      serial_number TEXT,
      fingerprint TEXT,
      not_before TEXT,
      not_after TEXT,
      days_remaining INTEGER,
      status TEXT DEFAULT 'valid',
      security_level TEXT DEFAULT 'high',
      chain_complete INTEGER DEFAULT 1,
      server_id INTEGER,
      cert_content TEXT,
      key_content TEXT,
      csr_content TEXT,
      importance TEXT DEFAULT 'normal',
      owner TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      last_scanned_at TEXT,
      FOREIGN KEY (server_id) REFERENCES servers(id)
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS servers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      ip_address TEXT NOT NULL,
      port INTEGER DEFAULT 443,
      environment TEXT,
      status TEXT DEFAULT 'active',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS scan_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cert_id INTEGER NOT NULL,
      domain TEXT,
      scan_time TEXT DEFAULT CURRENT_TIMESTAMP,
      status TEXT,
      security_level TEXT,
      chain_complete INTEGER,
      days_remaining INTEGER,
      error_message TEXT,
      FOREIGN KEY (cert_id) REFERENCES certificates(id)
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS work_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cert_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      risk_level TEXT DEFAULT 'low',
      title TEXT NOT NULL,
      description TEXT,
      status TEXT DEFAULT 'pending',
      assignee TEXT,
      priority TEXT DEFAULT 'medium',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      due_date TEXT,
      resolved_at TEXT,
      FOREIGN KEY (cert_id) REFERENCES certificates(id)
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS renewal_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cert_id INTEGER NOT NULL,
      domain TEXT,
      trigger_days INTEGER,
      status TEXT DEFAULT 'pending',
      assignee TEXT,
      escalated INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      completed_at TEXT,
      FOREIGN KEY (cert_id) REFERENCES certificates(id)
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS deploy_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cert_id INTEGER NOT NULL,
      server_id INTEGER,
      deploy_type TEXT,
      status TEXT,
      result TEXT,
      deployed_at TEXT DEFAULT CURRENT_TIMESTAMP,
      rollback_at TEXT,
      operator TEXT,
      FOREIGN KEY (cert_id) REFERENCES certificates(id),
      FOREIGN KEY (server_id) REFERENCES servers(id)
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS operation_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      operation_type TEXT NOT NULL,
      target_type TEXT,
      target_id INTEGER,
      operator TEXT,
      details TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      ip_address TEXT
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT,
      recipient TEXT,
      status TEXT DEFAULT 'pending',
      sent_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS daily_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      report_date TEXT UNIQUE,
      total_certs INTEGER,
      valid_certs INTEGER,
      expiring_30d INTEGER,
      expiring_7d INTEGER,
      expiring_1d INTEGER,
      health_score REAL,
      deploy_success_rate REAL,
      high_risk_count INTEGER,
      medium_risk_count INTEGER,
      low_risk_count INTEGER,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )`);

    console.log('数据库表初始化完成');
    seedInitialData();
  });
}

function seedInitialData() {
  db.get('SELECT COUNT(*) as count FROM servers', (err, row) => {
    if (err) return;
    if (row.count === 0) {
      const servers = [
        { name: '生产服务器-01', ip: '192.168.1.10', port: 443, env: 'production' },
        { name: '生产服务器-02', ip: '192.168.1.11', port: 443, env: 'production' },
        { name: '测试服务器-01', ip: '192.168.2.10', port: 8443, env: 'testing' },
        { name: '开发服务器-01', ip: '192.168.3.10', port: 443, env: 'development' }
      ];
      
      const stmt = db.prepare('INSERT INTO servers (name, ip_address, port, environment) VALUES (?, ?, ?, ?)');
      servers.forEach(s => stmt.run(s.name, s.ip, s.port, s.env));
      stmt.finalize();
      console.log('初始服务器数据已插入');
    }
  });

  db.get('SELECT COUNT(*) as count FROM certificates', (err, row) => {
    if (err) return;
    if (row.count === 0) {
      const now = new Date();
      const certs = [
        { domain: 'www.example.com', days: 45, serverId: 1, importance: 'critical', owner: '张三' },
        { domain: 'api.example.com', days: 25, serverId: 1, importance: 'high', owner: '李四' },
        { domain: 'admin.example.com', days: 6, serverId: 2, importance: 'high', owner: '王五' },
        { domain: 'test.example.com', days: 90, serverId: 3, importance: 'normal', owner: '赵六' },
        { domain: 'dev.example.com', days: 0, serverId: 4, importance: 'low', owner: '孙七' }
      ];
      
      const stmt = db.prepare(`INSERT INTO certificates 
        (domain, subject, issuer, not_before, not_after, days_remaining, status, security_level, chain_complete, server_id, importance, owner)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
      
      certs.forEach(c => {
        const notAfter = new Date(now.getTime() + c.days * 24 * 60 * 60 * 1000);
        const notBefore = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        const status = c.days <= 0 ? 'expired' : (c.days <= 7 ? 'expiring_soon' : 'valid');
        const securityLevel = c.days <= 7 ? 'low' : (c.days <= 30 ? 'medium' : 'high');
        
        stmt.run(
          c.domain,
          `CN=${c.domain}`,
          'CN=Test CA',
          notBefore.toISOString(),
          notAfter.toISOString(),
          c.days,
          status,
          securityLevel,
          1,
          c.serverId,
          c.importance,
          c.owner
        );
      });
      stmt.finalize();
      console.log('初始证书数据已插入');
    }
  });
}

module.exports = db;
