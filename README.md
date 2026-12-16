# LUNEXA VAULT

A private, self-hosted file vault built with Node.js, Express, SQLite, Argon2id and vanilla HTML/CSS/JavaScript. Uploaded files live on local disk outside the public web root. There is no public registration flow and no third-party object storage.

## Requirements
- Node.js 18+
- Writable persistent disk space
- Build tools may be needed by `better-sqlite3` if a platform-specific prebuilt binary is unavailable

## Local setup
1. Copy `.env.example` to `.env`.
2. Set a unique `SESSION_SECRET` (32+ characters), `ADMIN_EMAIL`, and a strong `ADMIN_PASSWORD` (12+ characters). Do this before setup.
3. Run `npm install`.
4. Run `npm run setup` once to create the database and first administrator.
5. If the admin account already exists but the .env password is not accepted, run `npm run admin:reset` explicitly. This updates only the administrator credentials and invalidates its old sessions; it does not delete files or database records.
6. Run `npm start` and open **http://localhost:3000**.

Public registration is disabled. Administrators provision accounts from Team & Members. Passwords are stored as Argon2id hashes.

## Pterodactyl / Node hosting
- Use Node.js 18+ and run `npm install`.
- Set `HOST=0.0.0.0`, `SERVER_PORT` to the allocated panel port, `NODE_ENV=production`, and a strong `SESSION_SECRET`.
- Point `DATA_DIR` and `UPLOAD_DIR` at persistent mounted disk. Keep the SQLite DB and uploaded files on persistent storage.
- Configure `MAX_FILE_MB` and `TOTAL_STORAGE_MB` according to actual host disk allocation. These are application limits, not a disk-capacity detector.
- Run `npm run setup` once, then start with `npm start`.
- Browse using the hostname/domain and port assigned by the hosting provider. Do not open `0.0.0.0` in a browser.

## Environment variables

| Variable | Default | Meaning |
|---|---|---|
| `HOST` | `0.0.0.0` | Bind address |
| `SERVER_PORT` | empty | Hosting panel port override |
| `PORT` | `3000` | Local/default port |
| `SESSION_SECRET` | generated only in development | Session signing secret; required in production |
| `DATA_DIR` | `./data` | SQLite database and session store |
| `UPLOAD_DIR` | `./data/uploads` | Private uploaded-file directory |
| `AVATAR_DIR` | `./data/avatars` | Reserved avatar directory |
| `TRASH_DIR` | `./data/trash` | Reserved trash directory |
| `MAX_FILE_MB` | `10` | Per-file upload limit |
| `TOTAL_STORAGE_MB` | `250` | System quota ceiling and initial admin quota |
| `SESSION_DAYS` | `7` | Session lifetime |
| `ADMIN_NAME` | `Vault Administrator` | Initial administrator display name |
| `ADMIN_EMAIL` | `admin@example.com` | Initial administrator email (must be explicitly set) |
| `ADMIN_PASSWORD` | none | Initial administrator password (12+ characters; must be explicitly set) |

## Included in this implementation
- Admin-provisioned accounts; no public signup.
- Argon2id password hashes, HttpOnly/SameSite session cookies, Secure cookies in production, SQLite-backed sessions, login rate limiting, security headers, and backend role enforcement.
- Dashboard metrics from SQLite, multiple file upload, drag/drop, folder creation/navigation, search, sorting, rename, move, copy, download, trash, restore, permanent delete, and SHA-256 content hashes.
- File sharing to existing active accounts with read/download or edit permission; revoke API endpoint.
- Activity logging, per-user/system analytics, duplicate/large/old-file suggestions, admin member management, quotas, and SQLite database backup download.
- Responsive dark interface and reduced-motion preference support.

## Scope and operational limitations
This is a functional first implementation, not a claim that every item in the extensive specification is complete. The following are not yet implemented: user-facing file preview controls/details panel; folder copy; profile photo upload; email-based password reset or credential delivery; full outgoing-share management/revoke UI; activity date/type filters and pagination UI; system settings editor; full backup restore; physical quarantine/retention policies; and an automated end-to-end test suite. The file preview endpoint supports a limited set of MIME types but is not currently exposed as a polished preview workflow.

The configured quota is an application-level limit and cannot detect or guarantee available host disk capacity. Operators must set it conservatively. File type checks use a server-side extension denylist and size limits; this is not antivirus scanning. Trash is a logical deletion state until permanent deletion. The database backup endpoint backs up SQLite metadata only; for a complete backup, archive `DATA_DIR` and `UPLOAD_DIR` together while the service is stopped or use a consistent filesystem snapshot.

## Project structure

```text
lunexa-vault/
  server.js
  setup.js
  package.json
  .env.example
  README.md
  public/
    index.html
    404.html
    css/main.css
    js/app.js
  src/                 # extension points for future route/service extraction
  data/                # runtime-only, never served as static content
```

## Checks and verification
Run `npm run check` for JavaScript syntax checks. Dependency installation and live integration tests could not be completed in the build environment, so the app has not been verified through real login/upload/permission/restart scenarios here. After installing and setting up locally, verify admin login, member creation, member login, upload/download, trash/restore, and that a member's direct request to `/api/admin/users` returns 404.


## Login troubleshooting and console diagnostics
- Login is checked against the `users` table in `DATA_DIR/vault.sqlite`; editing `.env` does not automatically change an existing account.
- Run `npm run admin:reset` only when you intentionally want the administrator email/password from `.env` applied to the existing admin account.
- Authentication rejection reasons (account not found, inactive account, or password mismatch) are written to the server terminal without logging the password.
- API failures and uncaught server errors are printed with stack traces in the server terminal. Never share logs containing secrets or personal data.
# Event-Manage-Website-With-Payment-Gateways
# Event-Manage-Website-With-Payment-Gateways
# Web-Local-Storage-System
# Web-Local-Storage-System
