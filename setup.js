'use strict';
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const argon2 = require('argon2');
const { openDatabase } = require('./src/db');

(async () => {
  const root = path.resolve(process.env.DATA_DIR || './data');
  for (const p of [root, path.join(root, 'uploads'), path.join(root, 'avatars'), path.join(root, 'trash')]) fs.mkdirSync(p, { recursive: true });
  const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = String(process.env.ADMIN_PASSWORD || '');
  if (!email || password.length < 12) throw new Error('Set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 12 characters in .env before setup.');
  const db = openDatabase(root);
  try {
    if (db.prepare('SELECT id FROM users WHERE lower(email)=?').get(email)) {
      console.log('Administrator already exists:', email);
    } else {
      const hash = await argon2.hash(password, { type: argon2.argon2id });
      db.prepare('INSERT INTO users(id,name,email,password_hash,role,status,quota_mb,created_at) VALUES(?,?,?,?,?,?,?,?)')
        .run('admin-' + crypto.randomUUID(), process.env.ADMIN_NAME || 'Vault Administrator', email, hash, 'admin', 'active', Number(process.env.TOTAL_STORAGE_MB || 250), new Date().toISOString());
      console.log('Initial administrator created:', email);
    }
  } finally { db.close(); }
  console.log('LUNEXA VAULT database is ready at', path.join(root, 'vault.sqlite'));
})().catch(e => { console.error(e.message || e); process.exit(1); });
