'use strict';
const session = require('express-session');

// Replaces connect-sqlite3, which depended on a second native SQLite driver that fails to build on modern Node.
class SqliteSessionStore extends session.Store {
  constructor(db, { defaultMaxAgeMs = 86400000 } = {}) {
    super();
    this.defaultMaxAgeMs = defaultMaxAgeMs;
    this.getStmt = db.prepare('SELECT sess FROM sessions WHERE sid=? AND expire>?');
    this.setStmt = db.prepare('INSERT INTO sessions(sid,sess,expire) VALUES(?,?,?) ON CONFLICT(sid) DO UPDATE SET sess=excluded.sess, expire=excluded.expire');
    this.destroyStmt = db.prepare('DELETE FROM sessions WHERE sid=?');
    this.touchStmt = db.prepare('UPDATE sessions SET expire=? WHERE sid=?');
    this.pruneStmt = db.prepare('DELETE FROM sessions WHERE expire<=?');
    this.pruneStmt.run(Date.now());
    this.timer = setInterval(() => this.pruneStmt.run(Date.now()), 15 * 60 * 1000);
    this.timer.unref();
  }

  expiryOf(sess) {
    const expires = sess?.cookie?.expires;
    return expires ? new Date(expires).getTime() : Date.now() + this.defaultMaxAgeMs;
  }

  get(sid, cb) {
    try {
      const row = this.getStmt.get(sid, Date.now());
      cb(null, row ? JSON.parse(row.sess) : null);
    } catch (err) { cb(err); }
  }

  set(sid, sess, cb = () => {}) {
    try { this.setStmt.run(sid, JSON.stringify(sess), this.expiryOf(sess)); cb(null); } catch (err) { cb(err); }
  }

  destroy(sid, cb = () => {}) {
    try { this.destroyStmt.run(sid); cb(null); } catch (err) { cb(err); }
  }

  touch(sid, sess, cb = () => {}) {
    try { this.touchStmt.run(this.expiryOf(sess), sid); cb(null); } catch (err) { cb(err); }
  }
}

module.exports = { SqliteSessionStore };
