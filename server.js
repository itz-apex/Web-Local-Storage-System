'use strict';
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const multer = require('multer');
const argon2 = require('argon2');
const { openDatabase } = require('./src/db');
const { SqliteSessionStore } = require('./src/session-store');

const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number(process.env.SERVER_PORT || process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const DATA = path.resolve(process.env.DATA_DIR || './data');
const UPLOAD = path.resolve(process.env.UPLOAD_DIR || path.join(DATA, 'uploads'));
const AVATARS = path.resolve(process.env.AVATAR_DIR || path.join(DATA, 'avatars'));
const TRASH = path.resolve(process.env.TRASH_DIR || path.join(DATA, 'trash'));
const TOTAL_STORAGE_MB = Number(process.env.TOTAL_STORAGE_MB || 250);
const MAX_FILE_MB = Math.max(1, Number(process.env.MAX_FILE_MB || 10));
const SESSION_DAYS = Number(process.env.SESSION_DAYS || 7);
const FOLDER = 'inode/directory';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BLOCKED_EXT = ['.exe', '.bat', '.cmd', '.sh', '.msi', '.com', '.scr', '.js', '.html', '.htm', '.php', '.py'];
const PREVIEWABLE = /^(image\/(png|jpeg|gif|webp)|application\/pdf|text\/plain)$/;

for (const p of [DATA, UPLOAD, AVATARS, TRASH]) fs.mkdirSync(p, { recursive: true });

if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
  if (IS_PROD) throw new Error('SESSION_SECRET must be at least 32 characters in production');
  console.warn('[config] Using an ephemeral development session secret. Set SESSION_SECRET in .env so sessions survive restarts.');
}

const db = openDatabase(DATA);
const now = () => new Date().toISOString();
const newId = (len = 14) => crypto.randomBytes(len).toString('base64url').slice(0, len);
const publicUser = u => ({ id: u.id, name: u.name, email: u.email, role: u.role, status: u.status, quota_mb: u.quota_mb, created_at: u.created_at, last_login: u.last_login, avatar: u.avatar });
const usedBytes = ownerId => db.prepare('SELECT COALESCE(SUM(size),0) n FROM files WHERE owner_id=? AND deleted_at IS NULL').get(ownerId).n;
const ownedFolder = (id, userId) => db.prepare('SELECT * FROM files WHERE id=? AND owner_id=? AND mime=? AND deleted_at IS NULL').get(id, userId, FOLDER);

function log(user, action, detail = '') {
  db.prepare('INSERT INTO activity(user_id,actor_name,action,detail,created_at) VALUES(?,?,?,?,?)').run(user?.id || null, user?.name || 'System', action, String(detail).slice(0, 300), now());
}
function apiError(res, status, message) { return res.status(status).json({ error: message }); }
function safeFilePath(name) {
  const p = path.resolve(UPLOAD, name);
  if (!p.startsWith(UPLOAD + path.sep)) throw new Error('Invalid path');
  return p;
}
function descendantIds(rootId, ownerId) {
  const ids = [];
  const stack = [rootId];
  const children = db.prepare('SELECT id FROM files WHERE parent_id=? AND owner_id=?');
  while (stack.length) {
    const id = stack.pop();
    for (const c of children.all(id, ownerId)) { ids.push(c.id); stack.push(c.id); }
  }
  return ids;
}
function canAccess(file, user) {
  if (!file || file.deleted_at) return false;
  if (file.owner_id === user.id) return true;
  return !!db.prepare('SELECT 1 FROM shares WHERE file_id=? AND recipient_id=?').get(file.id, user.id);
}

async function bootstrapAdmin() {
  const hasAdmin = db.prepare("SELECT 1 FROM users WHERE role='admin' LIMIT 1").get();
  if (hasAdmin) return;
  const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = String(process.env.ADMIN_PASSWORD || '');
  if (!EMAIL_RE.test(email) || password.length < 12) {
    console.warn('[setup] No administrator exists. Set ADMIN_EMAIL and ADMIN_PASSWORD (12+ chars) in .env and restart, or run `npm run setup`.');
    return;
  }
  const hash = await argon2.hash(password, { type: argon2.argon2id });
  db.prepare('INSERT INTO users(id,name,email,password_hash,role,status,quota_mb,created_at) VALUES(?,?,?,?,?,?,?,?)')
    .run('admin-' + crypto.randomUUID(), process.env.ADMIN_NAME || 'Vault Administrator', email, hash, 'admin', 'active', TOTAL_STORAGE_MB, now());
  console.log(`[setup] Created initial administrator ${email}`);
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', process.env.TRUST_PROXY === '1' ? 1 : false);
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'same-site' },
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'blob:'],
      connectSrc: ["'self'"],
      frameSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'self'"],
    },
  },
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));
app.use((req, res, next) => { if (req.body === undefined) req.body = {}; next(); });

const sessionOptions = cookie => session({
  store,
  name: 'lunexa.sid',
  secret: process.env.SESSION_SECRET || crypto.randomBytes(48).toString('hex'),
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: { httpOnly: true, maxAge: SESSION_DAYS * 86400000, ...cookie },
});
const store = new SqliteSessionStore(db, { defaultMaxAgeMs: SESSION_DAYS * 86400000 });
// COOKIE_SAMESITE=none lets the vault work when embedded (e.g. a hosting panel preview) over HTTPS; plain HTTP falls back to Lax.
if (process.env.COOKIE_SAMESITE === 'none') {
  const secureSession = sessionOptions({ sameSite: 'none', secure: true });
  const plainSession = sessionOptions({ sameSite: 'lax', secure: false });
  app.use((req, res, next) => (req.secure ? secureSession : plainSession)(req, res, next));
} else {
  app.use(sessionOptions({ sameSite: process.env.COOKIE_SAMESITE === 'lax' ? 'lax' : 'strict', secure: IS_PROD }));
}

app.use('/api/auth/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, skipSuccessfulRequests: true, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many sign-in attempts. Try again in 15 minutes.' } }));

function auth(req, res, next) {
  if (!req.session.userId) return apiError(res, 401, 'Please sign in.');
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(req.session.userId);
  if (!u || u.status !== 'active' || req.session.sessionVersion !== u.session_version) {
    req.session.destroy(() => {});
    return apiError(res, 401, 'Your session is no longer active.');
  }
  req.user = u;
  next();
}
function admin(req, res, next) {
  if (req.user.role !== 'admin') return apiError(res, 404, 'This space is not accessible.');
  next();
}

const uploadError = message => Object.assign(new Error(message), { status: 400, expose: true });
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOAD),
    filename: (req, file, cb) => cb(null, crypto.randomUUID() + path.extname(file.originalname).slice(0, 12).toLowerCase()),
  }),
  defParamCharset: 'utf8',
  limits: { fileSize: MAX_FILE_MB * 1024 * 1024, files: 20 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (BLOCKED_EXT.includes(ext)) return cb(uploadError(`Files of type ${ext} are not allowed.`));
    cb(null, true);
  },
});

// ---------- Auth ----------
const clientConfig = () => ({ maxFileMb: MAX_FILE_MB, blockedExtensions: BLOCKED_EXT });
app.get('/api/auth/me', auth, (req, res) => res.json({ user: publicUser(req.user), config: clientConfig() }));

app.post('/api/auth/login', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!email || !password) return apiError(res, 400, 'Enter your email and password.');
  const u = db.prepare('SELECT * FROM users WHERE lower(email)=?').get(email);
  const passwordOK = !!(u && await argon2.verify(u.password_hash, password).catch(() => false));
  if (!u || u.status !== 'active' || !passwordOK) {
    const reason = !u ? 'ACCOUNT_NOT_FOUND' : u.status !== 'active' ? 'ACCOUNT_NOT_ACTIVE' : 'PASSWORD_MISMATCH';
    console.warn(`[auth] Login rejected: ${reason}; email=${email}; ip=${req.ip}`);
    log(u, 'login_failed', reason);
    return apiError(res, 401, 'The email or password is incorrect.');
  }
  req.session.regenerate(err => {
    if (err) { console.error('[auth] Session regeneration failed:', err.stack || err); return apiError(res, 500, 'Could not create a secure session.'); }
    req.session.userId = u.id;
    req.session.sessionVersion = u.session_version;
    db.prepare('UPDATE users SET last_login=? WHERE id=?').run(now(), u.id);
    log(u, 'login', 'Signed in');
    res.json({ user: publicUser(u), config: clientConfig() });
  });
});

app.post('/api/auth/logout', auth, (req, res) => {
  log(req.user, 'logout', 'Signed out');
  req.session.destroy(() => { res.clearCookie('lunexa.sid'); res.json({ ok: true }); });
});

app.use('/api', auth, (req, res, next) => {
  if (req.method !== 'GET' && req.get('sec-fetch-site') === 'cross-site') return apiError(res, 403, 'Cross-site request blocked.');
  next();
});

// ---------- Dashboard & analytics ----------
const CATEGORY_SQL = `CASE WHEN mime LIKE 'image/%' THEN 'Images' WHEN mime LIKE 'video/%' THEN 'Videos' WHEN mime LIKE 'audio/%' THEN 'Audio'
  WHEN mime='application/pdf' THEN 'PDF' ELSE 'Documents' END`;

function dailyUploads(ownerId) {
  const since = new Date(Date.now() - 6 * 86400000);
  since.setHours(0, 0, 0, 0);
  const rows = db.prepare(`SELECT substr(created_at,1,10) day, COUNT(*) count, COALESCE(SUM(size),0) bytes FROM files
    WHERE mime<>? AND created_at>=?${ownerId ? ' AND owner_id=?' : ''} GROUP BY day`).all(...[FOLDER, since.toISOString(), ownerId].filter(Boolean));
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(since.getTime() + i * 86400000).toISOString().slice(0, 10);
    const r = rows.find(x => x.day === d);
    return { day: d, count: r?.count || 0, bytes: r?.bytes || 0 };
  });
}

app.get('/api/dashboard', (req, res) => {
  const isAdmin = req.user.role === 'admin';
  const own = db.prepare('SELECT COUNT(*) count, COALESCE(SUM(size),0) bytes FROM files WHERE deleted_at IS NULL AND mime<>? AND owner_id=?').get(FOLDER, req.user.id);
  const folders = db.prepare('SELECT COUNT(*) n FROM files WHERE deleted_at IS NULL AND mime=? AND owner_id=?').get(FOLDER, req.user.id).n;
  const categories = db.prepare(`SELECT ${CATEGORY_SQL} category, COUNT(*) count, COALESCE(SUM(size),0) bytes, MAX(created_at) latest
    FROM files WHERE deleted_at IS NULL AND mime<>? AND owner_id=? GROUP BY category`).all(FOLDER, req.user.id);
  const recent = db.prepare('SELECT * FROM files WHERE deleted_at IS NULL AND mime<>? AND owner_id=? ORDER BY created_at DESC LIMIT 6').all(FOLDER, req.user.id);
  const favorites = db.prepare('SELECT * FROM files WHERE deleted_at IS NULL AND favorite=1 AND owner_id=? ORDER BY updated_at DESC LIMIT 5').all(req.user.id);
  const sharedWithMe = db.prepare('SELECT COUNT(*) n FROM shares s JOIN files f ON f.id=s.file_id WHERE s.recipient_id=? AND f.deleted_at IS NULL').get(req.user.id).n;
  const activity = db.prepare('SELECT * FROM activity WHERE user_id=? ORDER BY id DESC LIMIT 6').all(req.user.id);
  const quota = req.user.quota_mb * 1048576;
  const system = isAdmin ? {
    activeUsers: db.prepare("SELECT COUNT(*) n FROM users WHERE status='active'").get().n,
    usedBytes: db.prepare('SELECT COALESCE(SUM(size),0) n FROM files WHERE deleted_at IS NULL').get().n,
    totalBytes: TOTAL_STORAGE_MB * 1048576,
  } : null;
  const strip = rows => rows.map(({ stored_name, ...f }) => f);
  res.json({ files: own.count, folders, used: own.bytes, quota, available: Math.max(0, quota - own.bytes), categories, recent: strip(recent), favorites: strip(favorites), sharedWithMe, activity, daily: dailyUploads(req.user.id), system });
});

app.get('/api/analytics', (req, res) => {
  const adminMode = req.user.role === 'admin';
  const scope = adminMode ? '' : ' AND owner_id=?';
  const args = adminMode ? [FOLDER] : [FOLDER, req.user.id];
  const categories = db.prepare(`SELECT ${CATEGORY_SQL} category, COUNT(*) count, COALESCE(SUM(size),0) bytes FROM files WHERE deleted_at IS NULL AND mime<>?${scope} GROUP BY category ORDER BY bytes DESC`).all(...args);
  const largest = db.prepare(`SELECT id,name,size,mime,created_at FROM files WHERE deleted_at IS NULL AND mime<>?${scope} ORDER BY size DESC LIMIT 8`).all(...args);
  res.json({ scope: adminMode ? 'system' : 'personal', categories, largest, daily: dailyUploads(adminMode ? null : req.user.id) });
});

// ---------- Files ----------
app.get('/api/files', (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 100).toLowerCase();
  const parent = req.query.parent ? String(req.query.parent) : null;
  let rows;
  if (req.query.trash === '1') {
    rows = db.prepare('SELECT * FROM files WHERE owner_id=? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC').all(req.user.id);
  } else if (req.query.shared === '1') {
    rows = db.prepare('SELECT f.*, u.name owner, s.permission FROM shares s JOIN files f ON f.id=s.file_id JOIN users u ON u.id=f.owner_id WHERE s.recipient_id=? AND f.deleted_at IS NULL ORDER BY s.created_at DESC').all(req.user.id);
  } else if (req.query.favorites === '1') {
    rows = db.prepare('SELECT * FROM files WHERE owner_id=? AND deleted_at IS NULL AND favorite=1 ORDER BY name COLLATE NOCASE').all(req.user.id);
  } else if (req.query.all === '1') {
    rows = db.prepare('SELECT * FROM files WHERE owner_id=? AND deleted_at IS NULL ORDER BY name COLLATE NOCASE').all(req.user.id);
  } else {
    if (parent && !ownedFolder(parent, req.user.id)) return apiError(res, 404, 'Folder not found.');
    rows = db.prepare('SELECT * FROM files WHERE owner_id=? AND deleted_at IS NULL AND parent_id IS ? ORDER BY name COLLATE NOCASE').all(req.user.id, parent);
  }
  if (q) rows = rows.filter(f => f.name.toLowerCase().includes(q));
  res.json(rows.map(({ stored_name, ...f }) => f));
});

app.get('/api/folders/all', (req, res) => {
  res.json(db.prepare('SELECT id,name,parent_id FROM files WHERE owner_id=? AND mime=? AND deleted_at IS NULL ORDER BY name COLLATE NOCASE').all(req.user.id, FOLDER));
});

app.post('/api/files/upload', upload.array('files', 20), (req, res) => {
  const cleanup = () => (req.files || []).forEach(f => { try { fs.unlinkSync(f.path); } catch {} });
  try {
    if (!req.files?.length) return apiError(res, 400, 'Choose at least one file.');
    const parent = req.body.parent || null;
    if (parent && !ownedFolder(parent, req.user.id)) { cleanup(); return apiError(res, 400, 'Invalid destination folder.'); }
    const batch = req.files.reduce((a, f) => a + f.size, 0);
    if (usedBytes(req.user.id) + batch > req.user.quota_mb * 1048576) { cleanup(); return apiError(res, 413, 'Your storage quota would be exceeded.'); }
    const insert = db.prepare('INSERT INTO files(id,owner_id,parent_id,name,stored_name,mime,size,hash,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)');
    const out = [];
    for (const f of req.files) {
      const id = newId();
      const hash = crypto.createHash('sha256').update(fs.readFileSync(f.path)).digest('hex');
      const name = path.basename(f.originalname).slice(0, 180);
      insert.run(id, req.user.id, parent, name, f.filename, f.mimetype || 'application/octet-stream', f.size, hash, now(), now());
      out.push({ id, name, size: f.size });
    }
    log(req.user, 'file_upload', `${out.length} file(s): ${out.map(f => f.name).join(', ')}`);
    res.json({ uploaded: out });
  } catch (e) {
    console.error('[upload] failed', e);
    cleanup();
    apiError(res, 500, 'Upload could not be completed.');
  }
});

app.post('/api/folders', (req, res) => {
  const parent = req.body.parent || null;
  if (parent && !ownedFolder(parent, req.user.id)) return apiError(res, 400, 'Invalid parent folder.');
  const name = String(req.body.name || '').trim();
  if (!name || name.length > 100) return apiError(res, 400, 'Enter a folder name under 100 characters.');
  const id = newId();
  db.prepare('INSERT INTO files(id,owner_id,parent_id,name,stored_name,mime,size,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)').run(id, req.user.id, parent, name, '', FOLDER, 0, now(), now());
  log(req.user, 'folder_create', name);
  res.json({ id, name });
});

app.patch('/api/files/:id', (req, res) => {
  const f = db.prepare('SELECT * FROM files WHERE id=? AND owner_id=? AND deleted_at IS NULL').get(req.params.id, req.user.id);
  if (!f) return apiError(res, 404, 'File not found.');
  const name = String(req.body.name ?? f.name).trim();
  if (!name || name.length > 180) return apiError(res, 400, 'Enter a name under 180 characters.');
  db.prepare('UPDATE files SET name=?, updated_at=? WHERE id=?').run(name, now(), f.id);
  log(req.user, 'file_rename', `${f.name} → ${name}`);
  res.json({ ok: true });
});

app.post('/api/files/:id/move', (req, res) => {
  const f = db.prepare('SELECT * FROM files WHERE id=? AND owner_id=? AND deleted_at IS NULL').get(req.params.id, req.user.id);
  if (!f) return apiError(res, 404, 'File not found.');
  const parent = req.body.parent || null;
  if (parent) {
    if (!ownedFolder(parent, req.user.id) || parent === f.id) return apiError(res, 400, 'Invalid destination folder.');
    if (f.mime === FOLDER && descendantIds(f.id, req.user.id).includes(parent)) return apiError(res, 400, 'A folder cannot be moved inside itself.');
  }
  db.prepare('UPDATE files SET parent_id=?, updated_at=? WHERE id=?').run(parent, now(), f.id);
  log(req.user, 'file_move', f.name);
  res.json({ ok: true });
});

app.post('/api/files/:id/copy', (req, res) => {
  const f = db.prepare('SELECT * FROM files WHERE id=? AND owner_id=? AND deleted_at IS NULL AND mime<>?').get(req.params.id, req.user.id, FOLDER);
  if (!f) return apiError(res, 404, 'File not found.');
  const parent = req.body.parent || null;
  if (parent && !ownedFolder(parent, req.user.id)) return apiError(res, 400, 'Invalid destination folder.');
  if (usedBytes(req.user.id) + f.size > req.user.quota_mb * 1048576) return apiError(res, 413, 'Your storage quota would be exceeded.');
  const stored = crypto.randomUUID() + path.extname(f.name).slice(0, 12).toLowerCase();
  try {
    fs.copyFileSync(safeFilePath(f.stored_name), safeFilePath(stored));
  } catch { return apiError(res, 500, 'Could not copy this file.'); }
  db.prepare('INSERT INTO files(id,owner_id,parent_id,name,stored_name,mime,size,hash,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
    .run(newId(), req.user.id, parent, `Copy of ${f.name}`.slice(0, 180), stored, f.mime, f.size, f.hash, now(), now());
  log(req.user, 'file_copy', f.name);
  res.json({ ok: true });
});

app.post('/api/files/:id/trash', (req, res) => {
  const f = db.prepare('SELECT * FROM files WHERE id=? AND owner_id=? AND deleted_at IS NULL').get(req.params.id, req.user.id);
  if (!f) return apiError(res, 404, 'File not found.');
  db.prepare('UPDATE files SET deleted_at=? WHERE id=?').run(now(), f.id);
  log(req.user, 'file_delete', f.name);
  res.json({ ok: true });
});

app.post('/api/files/:id/restore', (req, res) => {
  const f = db.prepare('SELECT * FROM files WHERE id=? AND owner_id=? AND deleted_at IS NOT NULL').get(req.params.id, req.user.id);
  if (!f) return apiError(res, 404, 'File not found in trash.');
  const parentGone = f.parent_id && !ownedFolder(f.parent_id, req.user.id);
  db.prepare('UPDATE files SET deleted_at=NULL, parent_id=?, updated_at=? WHERE id=?').run(parentGone ? null : f.parent_id, now(), f.id);
  log(req.user, 'file_restore', f.name);
  res.json({ ok: true, movedToRoot: !!parentGone });
});

function purge(file, ownerId) {
  const ids = [file.id, ...(file.mime === FOLDER ? descendantIds(file.id, ownerId) : [])];
  const get = db.prepare('SELECT stored_name FROM files WHERE id=?');
  const del = db.prepare('DELETE FROM files WHERE id=?');
  for (const id of ids) {
    const row = get.get(id);
    if (row?.stored_name) { try { fs.unlinkSync(safeFilePath(row.stored_name)); } catch {} }
  }
  db.transaction(() => ids.forEach(id => del.run(id)))();
  return ids.length;
}

app.delete('/api/files/:id/permanent', (req, res) => {
  const f = db.prepare('SELECT * FROM files WHERE id=? AND owner_id=? AND deleted_at IS NOT NULL').get(req.params.id, req.user.id);
  if (!f) return apiError(res, 404, 'File not found in trash.');
  const count = purge(f, req.user.id);
  log(req.user, 'file_permanent_delete', `${f.name}${count > 1 ? ` (+${count - 1} nested)` : ''}`);
  res.json({ ok: true });
});

app.delete('/api/trash', (req, res) => {
  const rows = db.prepare('SELECT * FROM files WHERE owner_id=? AND deleted_at IS NOT NULL').all(req.user.id);
  let count = 0;
  for (const f of rows) if (db.prepare('SELECT 1 FROM files WHERE id=?').get(f.id)) count += purge(f, req.user.id);
  log(req.user, 'trash_empty', `${count} item(s)`);
  res.json({ ok: true, count });
});

app.get('/api/files/:id/download', (req, res) => {
  const f = db.prepare('SELECT * FROM files WHERE id=?').get(req.params.id);
  if (!canAccess(f, req.user)) return apiError(res, 404, 'File not found.');
  if (f.mime === FOLDER) return apiError(res, 400, 'Folders cannot be downloaded.');
  let p;
  try { p = safeFilePath(f.stored_name); } catch { return apiError(res, 404, 'File not found.'); }
  if (!fs.existsSync(p)) return apiError(res, 404, 'File data is missing.');
  log(req.user, 'file_download', f.name);
  res.download(p, f.name);
});

app.post('/api/files/:id/favorite', (req, res) => {
  const f = db.prepare('SELECT * FROM files WHERE id=? AND owner_id=? AND deleted_at IS NULL').get(req.params.id, req.user.id);
  if (!f) return apiError(res, 404, 'File not found.');
  db.prepare('UPDATE files SET favorite=? WHERE id=?').run(f.favorite ? 0 : 1, f.id);
  res.json({ favorite: !f.favorite });
});

app.get('/api/files/:id/preview', (req, res) => {
  const f = db.prepare('SELECT * FROM files WHERE id=?').get(req.params.id);
  if (!canAccess(f, req.user)) return apiError(res, 404, 'File not found.');
  if (!PREVIEWABLE.test(f.mime)) return apiError(res, 415, 'Preview is not available for this file type.');
  res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'self'; sandbox");
  res.setHeader('Content-Disposition', 'inline');
  res.type(f.mime).sendFile(safeFilePath(f.stored_name));
});

// ---------- Sharing ----------
app.get('/api/users/lookup', (req, res) => res.json(db.prepare("SELECT id,name,email FROM users WHERE status='active' AND id<>? ORDER BY name").all(req.user.id)));

app.get('/api/files/:id/shares', (req, res) => {
  const f = db.prepare('SELECT id FROM files WHERE id=? AND owner_id=? AND deleted_at IS NULL').get(req.params.id, req.user.id);
  if (!f) return apiError(res, 404, 'File not found.');
  res.json(db.prepare('SELECT s.id, s.permission, s.created_at, u.name recipient_name, u.email recipient_email FROM shares s JOIN users u ON u.id=s.recipient_id WHERE s.file_id=? ORDER BY s.created_at DESC').all(f.id));
});

app.post('/api/files/:id/share', (req, res) => {
  const f = db.prepare('SELECT * FROM files WHERE id=? AND owner_id=? AND deleted_at IS NULL AND mime<>?').get(req.params.id, req.user.id, FOLDER);
  if (!f) return apiError(res, 404, 'File not found.');
  const target = db.prepare("SELECT * FROM users WHERE id=? AND status='active' AND id<>?").get(String(req.body.userId || ''), req.user.id);
  if (!target) return apiError(res, 400, 'Choose an active member to share with.');
  const permission = req.body.permission === 'edit' ? 'edit' : 'read';
  try {
    db.prepare('INSERT INTO shares(id,file_id,owner_id,recipient_id,permission,created_at) VALUES(?,?,?,?,?,?)').run(newId(21), f.id, req.user.id, target.id, permission, now());
  } catch { return apiError(res, 409, 'This file is already shared with that member.'); }
  log(req.user, 'file_share', `${f.name} shared with ${target.email}`);
  res.json({ ok: true });
});

app.delete('/api/files/:id/share/:shareId', (req, res) => {
  const s = db.prepare('SELECT s.*, f.name file_name FROM shares s JOIN files f ON f.id=s.file_id WHERE s.id=? AND s.file_id=? AND s.owner_id=?').get(req.params.shareId, req.params.id, req.user.id);
  if (!s) return apiError(res, 404, 'Share not found.');
  db.prepare('DELETE FROM shares WHERE id=?').run(s.id);
  log(req.user, 'share_revoke', s.file_name);
  res.json({ ok: true });
});

app.get('/api/shares/outgoing', (req, res) => res.json(db.prepare('SELECT s.*, f.name file_name, f.mime, f.size, u.name recipient_name, u.email recipient_email FROM shares s JOIN files f ON f.id=s.file_id JOIN users u ON u.id=s.recipient_id WHERE s.owner_id=? AND f.deleted_at IS NULL ORDER BY s.created_at DESC').all(req.user.id)));

// ---------- Activity ----------
app.get('/api/activity', (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = 25;
  const isAdmin = req.user.role === 'admin';
  const where = [];
  const args = [];
  if (!isAdmin) { where.push('user_id=?'); args.push(req.user.id); }
  const type = String(req.query.type || '');
  const TYPES = { auth: "action IN ('login','logout','login_failed','password_change')", files: "action LIKE 'file_%' OR action LIKE 'folder_%' OR action='trash_empty'", sharing: "action LIKE 'share%' OR action='file_share'", admin: "action LIKE 'user_%' OR action='database_backup'" };
  if (TYPES[type]) where.push(`(${TYPES[type]})`);
  const clause = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const total = db.prepare(`SELECT COUNT(*) n FROM activity ${clause}`).get(...args).n;
  const rows = db.prepare(`SELECT * FROM activity ${clause} ORDER BY id DESC LIMIT ? OFFSET ?`).all(...args, limit, (page - 1) * limit);
  res.json({ rows, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
});

// ---------- Admin ----------
app.get('/api/admin/overview', admin, (req, res) => {
  const users = db.prepare("SELECT COUNT(*) total, COALESCE(SUM(status='active'),0) active, COALESCE(SUM(status='suspended'),0) suspended, COALESCE(SUM(role='admin'),0) admins FROM users").get();
  const files = db.prepare('SELECT COUNT(*) total, COALESCE(SUM(size),0) bytes FROM files WHERE deleted_at IS NULL AND mime<>?').get(FOLDER);
  res.json({ users, files, quota: TOTAL_STORAGE_MB * 1048576 });
});

app.get('/api/admin/users', admin, (req, res) => res.json(db.prepare(`SELECT u.id,u.name,u.email,u.role,u.status,u.quota_mb,u.created_at,u.last_login,
  (SELECT COALESCE(SUM(size),0) FROM files f WHERE f.owner_id=u.id AND f.deleted_at IS NULL) used_bytes FROM users u ORDER BY u.created_at DESC`).all()));

app.post('/api/admin/users', admin, async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const { role, status } = req.body;
  if (!name || name.length > 100 || !EMAIL_RE.test(email) || password.length < 12) return apiError(res, 400, 'Enter a name, valid email, and an initial password of at least 12 characters.');
  if (!['admin', 'member'].includes(role) || !['active', 'suspended'].includes(status)) return apiError(res, 400, 'Invalid role or status.');
  const quota = Math.max(1, Math.min(Number(req.body.quota_mb) || 250, TOTAL_STORAGE_MB));
  const id = newId(16);
  const hash = await argon2.hash(password, { type: argon2.argon2id });
  try {
    db.prepare('INSERT INTO users(id,name,email,password_hash,role,status,quota_mb,created_at) VALUES(?,?,?,?,?,?,?,?)').run(id, name, email, hash, role, status, quota, now());
  } catch { return apiError(res, 409, 'An account with this email already exists.'); }
  log(req.user, 'user_create', email);
  res.json({ id });
});

app.patch('/api/admin/users/:id', admin, async (req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(req.params.id);
  if (!u) return apiError(res, 404, 'User not found.');
  const name = String(req.body.name ?? u.name).trim();
  const email = String(req.body.email ?? u.email).trim().toLowerCase();
  const role = req.body.role ?? u.role;
  const status = req.body.status ?? u.status;
  const quota = Math.max(1, Math.min(Number(req.body.quota_mb ?? u.quota_mb) || u.quota_mb, TOTAL_STORAGE_MB));
  const password = req.body.password ? String(req.body.password) : '';
  if (!name || name.length > 100 || !EMAIL_RE.test(email) || !['admin', 'member'].includes(role) || !['active', 'suspended'].includes(status)) return apiError(res, 400, 'Invalid account details.');
  if (password && password.length < 12) return apiError(res, 400, 'New password must be at least 12 characters.');
  if (u.id === req.user.id && (role !== 'admin' || status !== 'active')) return apiError(res, 400, 'You cannot suspend or demote your own administrator account.');
  if (u.role === 'admin' && u.status === 'active' && (role !== 'admin' || status !== 'active') && db.prepare("SELECT COUNT(*) n FROM users WHERE role='admin' AND status='active'").get().n <= 1) return apiError(res, 400, 'The last active administrator cannot be suspended or demoted.');
  const hash = password ? await argon2.hash(password, { type: argon2.argon2id }) : null;
  try {
    db.transaction(() => {
      db.prepare('UPDATE users SET name=?, email=?, role=?, status=?, quota_mb=? WHERE id=?').run(name, email, role, status, quota, u.id);
      if (hash) db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hash, u.id);
      if ((status === 'suspended' || hash || role !== u.role) && u.id !== req.user.id) db.prepare('UPDATE users SET session_version=session_version+1 WHERE id=?').run(u.id);
    })();
  } catch { return apiError(res, 409, 'That email is already used by another account.'); }
  log(req.user, 'user_update', email);
  res.json({ ok: true });
});

app.delete('/api/admin/users/:id', admin, (req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(req.params.id);
  if (!u) return apiError(res, 404, 'User not found.');
  if (u.id === req.user.id) return apiError(res, 400, 'You cannot delete your own account.');
  if (u.role === 'admin' && u.status === 'active' && db.prepare("SELECT COUNT(*) n FROM users WHERE role='admin' AND status='active'").get().n <= 1) return apiError(res, 400, 'The last active administrator cannot be deleted.');
  for (const f of db.prepare('SELECT stored_name FROM files WHERE owner_id=?').all(u.id)) {
    if (f.stored_name) { try { fs.unlinkSync(safeFilePath(f.stored_name)); } catch {} }
  }
  db.transaction(() => {
    db.prepare('DELETE FROM shares WHERE owner_id=? OR recipient_id=?').run(u.id, u.id);
    db.prepare('DELETE FROM files WHERE owner_id=?').run(u.id);
    db.prepare('DELETE FROM users WHERE id=?').run(u.id);
  })();
  log(req.user, 'user_delete', u.email);
  res.json({ ok: true });
});

app.get('/api/admin/backup', admin, async (req, res) => {
  const dest = path.join(DATA, `backup-${Date.now()}.sqlite`);
  try { await db.backup(dest); } catch { return apiError(res, 500, 'Backup failed.'); }
  log(req.user, 'database_backup', path.basename(dest));
  res.download(dest, `lunexa-vault-backup-${new Date().toISOString().slice(0, 10)}.sqlite`, () => { try { fs.unlinkSync(dest); } catch {} });
});

// ---------- Profile ----------
app.patch('/api/profile', (req, res) => {
  const name = String(req.body.name || '').trim();
  if (!name || name.length > 100) return apiError(res, 400, 'Name must be between 1 and 100 characters.');
  db.prepare('UPDATE users SET name=? WHERE id=?').run(name, req.user.id);
  log(req.user, 'profile_update', 'Display name changed');
  res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id)) });
});

app.post('/api/profile/password', async (req, res) => {
  const current = String(req.body.current || '');
  const password = String(req.body.password || '');
  if (!await argon2.verify(req.user.password_hash, current).catch(() => false)) return apiError(res, 400, 'Current password is incorrect.');
  if (password.length < 12) return apiError(res, 400, 'New password must be at least 12 characters.');
  const hash = await argon2.hash(password, { type: argon2.argon2id });
  db.prepare('UPDATE users SET password_hash=?, session_version=session_version+1 WHERE id=?').run(hash, req.user.id);
  log(req.user, 'password_change', 'Password changed');
  req.session.destroy(() => { res.clearCookie('lunexa.sid'); res.json({ ok: true, relogin: true }); });
});

// ---------- Static & errors ----------
app.use('/api', (req, res) => apiError(res, 404, 'Endpoint not found.'));
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'], index: 'index.html' }));
app.use((req, res) => res.status(404).sendFile(path.join(__dirname, 'public', '404.html')));
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    const tooBig = err.code === 'LIMIT_FILE_SIZE';
    return apiError(res, tooBig ? 413 : 400, tooBig ? `Each file must be ${MAX_FILE_MB} MB or smaller.` : err.code === 'LIMIT_FILE_COUNT' ? 'Upload up to 20 files at a time.' : 'Upload rejected.');
  }
  if (err.expose) return apiError(res, err.status || 400, err.message);
  console.error(`[server] ${req.method} ${req.originalUrl} failed`, err.stack || err);
  return apiError(res, 500, 'Something went wrong. Check the server console for details.');
});

process.on('unhandledRejection', reason => console.error('[process] Unhandled promise rejection:', reason?.stack || reason));

bootstrapAdmin().catch(err => console.error('[setup] Could not create administrator:', err)).finally(() => {
  const server = app.listen(PORT, HOST, () => console.log(`LUNEXA VAULT listening on http://localhost:${PORT} (bind ${HOST})`));
  server.on('error', err => { console.error('[server] Failed to start:', err.stack || err); process.exit(1); });
});
