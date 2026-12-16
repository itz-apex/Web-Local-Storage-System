'use strict';
require('dotenv').config();
const path = require('path');
const argon2 = require('argon2');
const Database = require('better-sqlite3');

(async () => {
  const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = String(process.env.ADMIN_PASSWORD || '');
  const name = String(process.env.ADMIN_NAME || 'Vault Administrator').trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('ADMIN_EMAIL is missing or invalid in .env');
  if (password.length < 12) throw new Error('ADMIN_PASSWORD must contain at least 12 characters in .env');
  const dataDir = path.resolve(process.env.DATA_DIR || './data');
  const db = new Database(path.join(dataDir, 'vault.sqlite'));
  try {
    const user = db.prepare('SELECT id FROM users WHERE lower(email)=?').get(email);
    const hash = await argon2.hash(password, { type: argon2.argon2id });
    if (user) {
      db.prepare("UPDATE users SET name=?, email=?, password_hash=?, role='admin', status='active', session_version=session_version+1 WHERE id=?").run(name, email, hash, user.id);
      console.log(`[admin:reset] Updated existing administrator ${email}. Existing files and database records were preserved.`);
    } else {
      const id = 'admin-' + require('crypto').randomUUID();
      db.prepare("INSERT INTO users(id,name,email,password_hash,role,status,quota_mb,created_at) VALUES(?,?,?,?, 'admin','active',?,?)")
        .run(id, name, email, hash, Number(process.env.TOTAL_STORAGE_MB || 250), new Date().toISOString());
      console.log(`[admin:reset] Created administrator ${email}.`);
    }
  } finally { db.close(); }
})().catch(err => { console.error('[admin:reset] FAILED:', err.stack || err); process.exitCode = 1; });
