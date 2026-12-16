'use strict';
(() => {
  // ---------- Utilities ----------
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const FOLDER = 'inode/directory';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function bytes(n) {
    n = Number(n) || 0;
    if (n < 1024) return `${n} B`;
    const u = ['KB', 'MB', 'GB', 'TB'];
    let i = -1;
    do { n /= 1024; i++; } while (n >= 1024 && i < u.length - 1);
    return `${n.toFixed(n < 10 ? 1 : 0)} ${u[i]}`;
  }
  const dateFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  const fmtDate = d => (d ? dateFmt.format(new Date(d)) : '—');
  function ago(d) {
    if (!d) return 'never';
    const s = (Date.now() - new Date(d).getTime()) / 1000;
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)} min ago`;
    if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
    if (s < 604800) return `${Math.floor(s / 86400)} d ago`;
    return fmtDate(d);
  }
  const initials = name => String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
  function category(mime) {
    if (mime === FOLDER) return 'Folder';
    if (/^image\//.test(mime)) return 'Images';
    if (/^video\//.test(mime)) return 'Videos';
    if (/^audio\//.test(mime)) return 'Audio';
    if (mime === 'application/pdf') return 'PDF';
    return 'Documents';
  }
  const PREVIEWABLE = /^(image\/(png|jpeg|gif|webp)|application\/pdf|text\/plain)$/;

  // ---------- Icons (Lucide-style strokes) ----------
  const ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3l-5.5 2.9 1-6.2L3 9.6l6.2-.9z"/>',
    users: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 4a4 4 0 0 1 0 8M22 21a7 7 0 0 0-4-6.3"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-14"/>',
    activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    chart: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>',
    sliders: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    upload: '<path d="M12 15V3M7 8l5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    folderPlus: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM12 10v6M9 13h6"/>',
    more: '<circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/>',
    file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
    video: '<rect x="2" y="6" width="14" height="12" rx="2"/><path d="m22 8-6 4 6 4z"/>',
    music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    move: '<path d="M5 9 2 12l3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    restore: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.2 3.2M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6M2 2l20 20M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h10"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    chevron: '<path d="m9 18 6-6-6-6"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    server: '<rect x="3" y="3" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M7 6.5h.01M7 17.5h.01"/>',
    key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.3-9.3M17 6l3 3M14 9l2 2"/>',
    database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    userPlus: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M19 8v6M16 11h6"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
  };
  const icon = (name, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`;
  const TYPE_ICON = { Images: 'image', Videos: 'video', Audio: 'music', PDF: 'file', Documents: 'file', Folder: 'folder' };
  const typeBadge = mime => { const c = category(mime); return `<span class="ftype ${c}">${icon(TYPE_ICON[c])}</span>`; };

  // ---------- State ----------
  let me = null;
  let config = { maxFileMb: 10, blockedExtensions: [] };
  const view = { mode: localStorage.getItem('lv.view') || 'grid', sort: 'name' };
  let currentItems = [];

  // ---------- API ----------
  async function api(path, opts = {}) {
    const isForm = opts.body instanceof FormData;
    const res = await fetch('/api' + path, {
      credentials: 'same-origin',
      ...opts,
      headers: { ...(isForm || !opts.body ? {} : { 'Content-Type': 'application/json' }), ...(opts.headers || {}) },
      body: opts.body && !isForm && typeof opts.body !== 'string' ? JSON.stringify(opts.body) : opts.body,
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && me && !path.startsWith('/auth/')) { showLogin('Your session ended. Please sign in again.'); throw new Error('Session ended'); }
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  // ---------- Feedback ----------
  function toast(message, isError = false) {
    let host = $('.toasts');
    if (!host) { host = document.createElement('div'); host.className = 'toasts'; host.setAttribute('role', 'status'); host.setAttribute('aria-live', 'polite'); document.body.append(host); }
    const t = document.createElement('div');
    t.className = 'toast' + (isError ? ' err' : '');
    t.innerHTML = `${icon(isError ? 'alert' : 'check', 'sm')}<span>${esc(message)}</span>`;
    host.append(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, 3200);
  }

  function countUp(el, target, format = v => Math.round(v).toLocaleString()) {
    if (reduceMotion) { el.textContent = format(target); return; }
    const start = performance.now();
    const dur = 1100;
    const step = t => {
      const p = Math.min(1, (t - start) / dur);
      el.textContent = format(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function animateBars(root = document) {
    requestAnimationFrame(() => requestAnimationFrame(() => $$('.bar > span[data-w]', root).forEach(b => { b.style.width = b.dataset.w + '%'; })));
  }

  // ---------- Modal / dialogs ----------
  function closeModal() { $('.modal-backdrop')?.remove(); }
  function modal({ title, body, submitText = 'Save', danger = false, wide = false, onSubmit, hideActions = false }) {
    closeModal();
    const root = document.createElement('div');
    root.className = 'modal-backdrop';
    root.innerHTML = `<form class="modal${wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="modal-title" novalidate>
      <div class="modal-head"><h2 id="modal-title">${esc(title)}</h2><button type="button" class="btn ghost icon" data-close aria-label="Close">${icon('x')}</button></div>
      <div class="modal-body form-grid">${body}</div>
      <p class="modal-error" role="alert"></p>
      ${hideActions ? '' : `<div class="modal-actions"><button type="button" class="btn ghost" data-close>Cancel</button><button type="submit" class="btn ${danger ? 'danger' : 'primary'}">${esc(submitText)}</button></div>`}
    </form>`;
    document.body.append(root);
    const form = $('form', root);
    $$('[data-close]', root).forEach(b => (b.onclick = closeModal));
    root.addEventListener('mousedown', e => { if (e.target === root) closeModal(); });
    form.onsubmit = async e => {
      e.preventDefault();
      if (!onSubmit) return closeModal();
      const btn = $('button[type=submit]', form);
      btn?.classList.add('loading');
      $('.modal-error', form).textContent = '';
      try { await onSubmit(form); closeModal(); } catch (err) { $('.modal-error', form).textContent = err.message; btn?.classList.remove('loading'); }
    };
    setTimeout(() => $('input:not([disabled]),select', form)?.focus(), 30);
    return form;
  }
  const confirmDialog = (title, message, submitText, onSubmit) => modal({ title, body: `<p class="muted">${esc(message)}</p>`, submitText, danger: true, onSubmit });

  // ---------- Dropdown menus ----------
  function closeMenu() { $('.dropdown')?.remove(); }
  function openMenu(anchor, items) {
    closeMenu();
    const m = document.createElement('div');
    m.className = 'dropdown';
    m.setAttribute('role', 'menu');
    m.innerHTML = items.map(it => (it === '-' ? '<hr>' : `<button type="button" role="menuitem" class="${it.danger ? 'danger' : ''}" data-k="${it.key}">${icon(it.icon, 'sm')}${esc(it.label)}</button>`)).join('');
    document.body.append(m);
    const r = anchor.getBoundingClientRect();
    const w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + 'px';
    m.style.top = (r.bottom + h + 8 > innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px';
    m.onclick = e => { const b = e.target.closest('button'); if (!b) return; closeMenu(); items.find(i => i.key === b.dataset.k)?.run(); };
    $('button', m)?.focus();
  }
  document.addEventListener('mousedown', e => { if (!e.target.closest('.dropdown') && !e.target.closest('[data-menu]')) closeMenu(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeMenu(); closeModal(); $('.sidebar')?.classList.remove('open'); $('.scrim')?.remove(); } });
  addEventListener('scroll', closeMenu, true);
  addEventListener('resize', closeMenu);

  // ---------- Routing ----------
  function route() {
    const [path, qs] = location.hash.replace(/^#\/?/, '').split('?');
    const [page = 'dashboard', arg = null] = path.split('/');
    return { page, arg: arg ? decodeURIComponent(arg) : null, params: new URLSearchParams(qs || '') };
  }
  const go = hash => { if (location.hash === hash) render(); else location.hash = hash; };
  addEventListener('hashchange', () => me && render());

  // ---------- Login ----------
  function showLogin(message = '') {
    me = null;
    closeModal();
    document.body.innerHTML = `<main class="login">
      <section class="login-art" aria-hidden="true">
        <div class="brand"><div class="brand-mark">L</div><div>LUNEXA VAULT<small>PRIVATE FILE SPACE</small></div></div>
        <div class="login-stage">
          <span class="l-card c3"></span><span class="l-card c2"></span>
          <div class="l-card c1">
            <div class="l-ring"><svg viewBox="0 0 120 120"><circle class="track" cx="60" cy="60" r="54"/><circle class="arc" cx="60" cy="60" r="54"/></svg><div class="lock">${icon('lock')}</div></div>
            <small>Your files, on your server</small>
          </div>
          <div class="l-file f1"><span class="dot">${icon('image', 'sm')}</span>Uploads stay on local disk</div>
          <div class="l-file f2"><span class="dot">${icon('folder', 'sm')}</span>Folders, sharing & trash</div>
        </div>
        <div class="login-facts"><ul>
          <li>${icon('key', 'sm')}Argon2id password hashing</li>
          <li>${icon('shield', 'sm')}Server-side role checks</li>
          <li>${icon('users', 'sm')}Admin-provisioned accounts</li>
        </ul></div>
      </section>
      <section class="login-panel">
        <form class="login-form" id="login-form" novalidate>
          <p class="eyebrow">Welcome back</p>
          <h1>Sign in to your vault.</h1>
          <div class="field"><label for="login-email">Email address</label><input id="login-email" type="email" autocomplete="username" required placeholder="you@example.com"></div>
          <div class="field"><label for="login-password">Password</label><div class="pw-wrap"><input id="login-password" type="password" autocomplete="current-password" required placeholder="Your password"><button type="button" class="pw-toggle" aria-label="Show password" aria-pressed="false">${icon('eye', 'sm')}</button></div></div>
          <p class="login-error" id="login-error" role="alert">${esc(message)}</p>
          <button class="btn primary" type="submit">Sign in ${icon('arrow', 'sm')}</button>
          <p class="login-note">Accounts are created by your vault administrator. Ask them to reset your password if you can&apos;t sign in.</p>
        </form>
      </section>
    </main>`;
    const form = $('#login-form');
    const toggle = $('.pw-toggle');
    toggle.onclick = () => {
      const pw = $('#login-password');
      const show = pw.type === 'password';
      pw.type = show ? 'text' : 'password';
      toggle.setAttribute('aria-pressed', String(show));
      toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      toggle.innerHTML = icon(show ? 'eyeOff' : 'eye', 'sm');
    };
    form.onsubmit = async e => {
      e.preventDefault();
      const email = $('#login-email').value.trim();
      const password = $('#login-password').value;
      const err = $('#login-error');
      const fail = msg => { err.textContent = msg; form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake'); };
      if (!email || !password) return fail('Enter your email and password.');
      const btn = $('button[type=submit]', form);
      btn.classList.add('loading');
      err.textContent = '';
      try {
        const d = await api('/auth/login', { method: 'POST', body: { email, password } });
        me = d.user; config = d.config || config;
        startApp();
      } catch (ex) { btn.classList.remove('loading'); fail(ex.message); }
    };
    $('#login-email').focus();
  }

  // ---------- Shell ----------
  const NAV = [
    { group: 'Storage', items: [
      { page: 'dashboard', label: 'Dashboard', icon: 'home' },
      { page: 'files', label: 'My files', icon: 'folder' },
      { page: 'favorites', label: 'Favorites', icon: 'star' },
      { page: 'shared', label: 'Shared', icon: 'users' },
      { page: 'trash', label: 'Trash', icon: 'trash' },
    ] },
    { group: 'Insights', items: [
      { page: 'analytics', label: 'Usage analytics', icon: 'chart' },
      { page: 'activity', label: 'Activity log', icon: 'activity' },
    ] },
    { group: 'Account', items: [
      { page: 'members', label: 'Members', icon: 'userPlus', admin: true },
      { page: 'settings', label: 'Settings', icon: 'sliders' },
    ] },
  ];

  function startApp() {
    document.body.innerHTML = `<div class="shell">
      <aside class="sidebar" aria-label="Main navigation">
        <div class="brand"><div class="brand-mark">L</div><div>LUNEXA VAULT<small>PRIVATE FILE SPACE</small></div></div>
        ${NAV.map(g => `<nav class="nav" aria-label="${g.group}"><div class="nav-label">${g.group}</div>${g.items.filter(i => !i.admin || me.role === 'admin').map(i => `<button type="button" class="nav-item" data-nav="${i.page}">${icon(i.icon)}${i.label}</button>`).join('')}</nav>`).join('')}
        <div class="side-foot">
          <div class="side-quota" id="side-quota"></div>
          <div class="side-user"><div class="avatar" id="side-avatar"></div><div class="who"><strong id="side-name"></strong><small>${esc(me.role)}</small></div><button type="button" class="btn ghost icon" id="logout" aria-label="Sign out" title="Sign out">${icon('logout')}</button></div>
        </div>
      </aside>
      <div class="main">
        <header class="topbar">
          <button type="button" class="btn ghost icon menu-toggle" id="menu-toggle" aria-label="Open navigation">${icon('menu')}</button>
          <form class="search" id="global-search" role="search"><label class="sr-only" for="global-q">Search all files</label>${icon('search', 'sm')}<input id="global-q" type="search" placeholder="Search all your files" autocomplete="off"></form>
          <span class="top-date">${new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date())}</span>
          <input type="file" id="upload-input" multiple hidden>
        </header>
        <main class="view" id="view" tabindex="-1"></main>
      </div>
    </div>`;
    renderUser();
    $$('[data-nav]').forEach(b => (b.onclick = () => { closeSidebar(); go('#/' + b.dataset.nav); }));
    $('#menu-toggle').onclick = () => {
      $('.sidebar').classList.add('open');
      const s = document.createElement('div'); s.className = 'scrim'; s.onclick = closeSidebar; document.body.append(s);
    };
    $('#logout').onclick = async () => { try { await api('/auth/logout', { method: 'POST' }); } catch {} showLogin(); };
    $('#global-search').onsubmit = e => { e.preventDefault(); const q = $('#global-q').value.trim(); if (q) go('#/search?q=' + encodeURIComponent(q)); };
    $('#upload-input').onchange = e => { const files = [...e.target.files]; e.target.value = ''; uploadFiles(files, $('#upload-input').dataset.parent || null); };
    if (!location.hash) history.replaceState(null, '', '#/dashboard');
    render();
  }
  function closeSidebar() { $('.sidebar')?.classList.remove('open'); $('.scrim')?.remove(); }
  function renderUser() {
    const n = $('#side-name'); if (n) n.textContent = me.name;
    const a = $('#side-avatar'); if (a) a.textContent = initials(me.name);
  }
  async function refreshQuota() {
    try {
      const d = await api('/dashboard');
      const pct = d.quota ? Math.min(100, (d.used / d.quota) * 100) : 0;
      const q = $('#side-quota');
      if (q) { q.innerHTML = `<div style="display:flex;justify-content:space-between"><span>Storage</span><span class="muted">${pct.toFixed(0)}%</span></div><div class="bar"><span data-w="${pct}"></span></div><span class="muted">${bytes(d.used)} of ${bytes(d.quota)} used</span>`; animateBars(q); }
      return d;
    } catch { return null; }
  }

  const PAGES = { dashboard, files, favorites, shared, trash, analytics, activity, members, settings, search };
  async function render() {
    const { page } = route();
    const fn = PAGES[page] || dashboard;
    if (page === 'members' && me.role !== 'admin') return go('#/dashboard');
    $$('[data-nav]').forEach(b => b.classList.toggle('active', b.dataset.nav === (page === 'search' ? 'files' : page)));
    closeMenu();
    const el = $('#view');
    el.innerHTML = '';
    try { await fn(el, route()); } catch (err) {
      if (err.message !== 'Session ended') el.innerHTML = `<div class="panel empty"><div class="em-icon">${icon('alert')}</div><h3>Couldn&apos;t load this page</h3><p>${esc(err.message)}</p><button class="btn" type="button" id="retry">Try again</button></div>`;
      $('#retry')?.addEventListener('click', render);
    }
    animateBars(el);
    document.title = `${({ dashboard: 'Dashboard', files: 'My files', favorites: 'Favorites', shared: 'Shared', trash: 'Trash', analytics: 'Usage analytics', activity: 'Activity log', members: 'Members', settings: 'Settings', search: 'Search' })[page] || 'Dashboard'} — LUNEXA VAULT`;
    if (page !== 'search' && $('#global-q')) $('#global-q').value = '';
  }
  const head = (title, sub, actions = '') => `<div class="page-head reveal"><div><h1>${esc(title)}</h1><p>${esc(sub)}</p></div><div class="actions">${actions}</div></div>`;
  const emptyState = (ic, title, text, action = '') => `<div class="empty"><div class="em-icon">${icon(ic)}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${action}</div>`;

  // ---------- Chart ----------
  function lineChart(daily) {
    const W = 640, H = 230, pl = 54, pr = 16, pt = 30, pb = 34;
    const max = Math.max(...daily.map(d => d.bytes), 1);
    const xs = daily.map((_, i) => pl + (i * (W - pl - pr)) / (daily.length - 1));
    const ys = daily.map(d => pt + (1 - d.bytes / max) * (H - pt - pb));
    let path = `M${xs[0]},${ys[0]}`;
    for (let i = 0; i < xs.length - 1; i++) {
      const x0 = xs[Math.max(0, i - 1)], y0 = ys[Math.max(0, i - 1)], x1 = xs[i], y1 = ys[i], x2 = xs[i + 1], y2 = ys[i + 1], x3 = xs[Math.min(xs.length - 1, i + 2)], y3 = ys[Math.min(ys.length - 1, i + 2)];
      path += ` C${x1 + (x2 - x0) / 6},${y1 + (y2 - y0) / 6} ${x2 - (x3 - x1) / 6},${y2 - (y3 - y1) / 6} ${x2},${y2}`;
    }
    const base = H - pb;
    const ticks = [0, .5, 1].map(f => ({ y: pt + (1 - f) * (H - pt - pb), label: bytes(max * f) }));
    const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Bytes uploaded per day over the last 7 days">
      <defs><linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#7b5cfa" stop-opacity=".28"/><stop offset="1" stop-color="#7b5cfa" stop-opacity="0"/></linearGradient></defs>
      ${ticks.map(t => `<line class="grid-line" x1="${pl}" x2="${W - pr}" y1="${t.y}" y2="${t.y}"/><text class="axis" x="${pl - 10}" y="${t.y + 4}" text-anchor="end">${esc(t.label)}</text>`).join('')}
      <path class="area" d="${path} L${xs[xs.length - 1]},${base} L${xs[0]},${base} Z"/>
      <path class="line" d="${path}" style="--len:1600"/>
      ${daily.map((d, i) => `<text class="axis" x="${xs[i]}" y="${H - 8}" text-anchor="middle">${dayFmt.format(new Date(d.day + 'T12:00:00'))}</text>`).join('')}
      ${daily.map((d, i) => d.count ? `<circle class="pt" cx="${xs[i]}" cy="${ys[i]}" r="6" style="animation-delay:${1 + i * .08}s"><title>${d.count} file(s), ${bytes(d.bytes)}</title></circle><text class="pt-label" x="${xs[i]}" y="${ys[i] - 14}" text-anchor="middle" style="animation-delay:${1.2 + i * .08}s">${d.count}</text>` : '').join('')}
    </svg>`;
  }
  function ring(pct, size = 168) {
    const r = 70, c = 2 * Math.PI * r;
    return `<div class="ring" style="width:${size}px;height:${size}px"><svg viewBox="0 0 168 168"><circle class="track" cx="84" cy="84" r="${r}"/><circle class="arc" cx="84" cy="84" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="${c}" data-offset="${c * (1 - Math.min(pct, 100) / 100)}"/></svg><div class="ring-label"><b data-count="${pct}">0%</b><span>Used</span></div></div>`;
  }

  // ---------- Dashboard ----------
  const CAT_META = [
    { key: 'Images', color: 'var(--primary)' },
    { key: 'Videos', color: 'var(--accent)' },
    { key: 'Documents', color: '#8b8d9a' },
    { key: 'PDF', color: 'var(--danger)' },
  ];
  const ACTION_TEXT = {
    login: 'Signed in', logout: 'Signed out', login_failed: 'Failed sign-in attempt', file_upload: 'Uploaded', folder_create: 'Created folder', file_rename: 'Renamed',
    file_move: 'Moved', file_copy: 'Copied', file_delete: 'Moved to trash', file_restore: 'Restored', file_permanent_delete: 'Deleted forever', trash_empty: 'Emptied trash',
    file_download: 'Downloaded', file_share: 'Shared', share_revoke: 'Revoked share', user_create: 'Created member', user_update: 'Updated member', user_delete: 'Deleted member',
    database_backup: 'Downloaded backup', profile_update: 'Updated profile', password_change: 'Changed password',
  };
  const FAIL_REASON = { ACCOUNT_NOT_FOUND: 'unknown account', ACCOUNT_NOT_ACTIVE: 'account disabled', PASSWORD_MISMATCH: 'wrong password' };
  const detailText = a => (a.action === 'login_failed' ? FAIL_REASON[a.detail] || a.detail : a.detail);
  const feedItem = a => `<div class="feed-item"><span class="feed-dot"></span><div><span>${esc(ACTION_TEXT[a.action] || a.action)}${a.detail && !['login', 'logout'].includes(a.action) ? ` · <span class="muted">${esc(detailText(a))}</span>` : ''}</span><small>${esc(a.actor_name)} · ${ago(a.created_at)}</small></div></div>`;

  async function dashboard(el) {
    const d = await refreshQuota() || await api('/dashboard');
    const pct = d.quota ? (d.used / d.quota) * 100 : 0;
    const hour = new Date().getHours();
    const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    const totalUpBytes = d.daily.reduce((a, x) => a + x.bytes, 0);
    const totalUpCount = d.daily.reduce((a, x) => a + x.count, 0);
    el.innerHTML = head(`${greet}, ${me.name.split(' ')[0]}`, `${d.files.toLocaleString()} files in ${d.folders} folders · ${bytes(d.used)} stored`,
      `<button class="btn" type="button" id="dash-folder">${icon('folderPlus', 'sm')}New folder</button><button class="btn primary" type="button" id="dash-upload">${icon('upload', 'sm')}Upload</button>`) +
      `<div class="dash">
        <div class="dash-col">
          <div class="cats">${CAT_META.map((c, i) => {
            const s = d.categories.find(x => x.category === c.key) || { count: 0, bytes: 0 };
            const share = d.used ? (s.bytes / d.used) * 100 : 0;
            return `<button type="button" class="cat reveal" style="--i:${i + 1}" data-cat="${c.key}">
              <div class="cat-top"><span class="folder-ic" style="--c:${c.color}"></span><span class="muted" style="font-size:12px">${s.latest ? ago(s.latest) : ''}</span></div>
              <div><h3>${c.key}</h3><small data-count="${s.count}">0</small><small> ${s.count === 1 ? 'file' : 'files'}</small></div>
              <div class="cat-foot"><b>${share.toFixed(0)}%</b><span class="muted">${bytes(s.bytes)}</span></div>
              <div class="bar"><span data-w="${share}" style="--c:${c.color}"></span></div>
            </button>`;
          }).join('')}</div>
          <section class="panel reveal" style="--i:5" aria-labelledby="chart-title">
            <div class="panel-head"><div><h2 id="chart-title">Uploads this week</h2><p>${totalUpCount} file(s) · ${bytes(totalUpBytes)} in the last 7 days</p></div></div>
            <div class="chart-wrap">${lineChart(d.daily)}</div>
          </section>
          <section class="panel reveal" style="--i:6" aria-labelledby="recent-title">
            <div class="panel-head"><div><h2 id="recent-title">Recent uploads</h2><p>Your latest files</p></div><button class="btn ghost" type="button" data-go="#/files">View all ${icon('chevron', 'sm')}</button></div>
            ${d.recent.length ? `<div class="list">${d.recent.map(f => fileRow(f)).join('')}</div>` : emptyState('upload', 'No files yet', 'Upload your first file to see it here.', `<button class="btn primary" type="button" id="empty-upload">${icon('upload', 'sm')}Upload files</button>`)}
          </section>
        </div>
        <div class="dash-side dash-col">
          <section class="storage reveal" style="--i:2" aria-label="Storage usage">
            <div class="storage-stack" aria-hidden="true"><span class="s3"></span><span class="s2"></span></div>
            <div class="storage-card">${ring(pct)}
              <div class="storage-stats"><div><small>Total space</small><b>${bytes(d.quota)}</b></div><div style="text-align:right"><small>Used space</small><b>${bytes(d.used)}</b></div></div>
            </div>
          </section>
          <section class="panel reveal" style="--i:3" aria-labelledby="fav-title">
            <div class="panel-head"><div><h2 id="fav-title">Favorites</h2><p>Starred files and folders</p></div>${d.favorites.length ? `<button class="btn ghost" type="button" data-go="#/favorites">All ${icon('chevron', 'sm')}</button>` : ''}</div>
            ${d.favorites.length ? `<div class="list">${d.favorites.map(f => fileRow(f)).join('')}</div>` : `<p class="muted" style="font-size:14px">Use the ${icon('more', 'sm')} menu on any file and choose “Add to favorites”.</p>`}
          </section>
          <section class="panel reveal" style="--i:4" aria-labelledby="act-title">
            <div class="panel-head"><div><h2 id="act-title">Recent activity</h2><p>${d.sharedWithMe} file(s) shared with you</p></div><button class="btn ghost" type="button" data-go="#/activity">Log ${icon('chevron', 'sm')}</button></div>
            <div class="feed">${d.activity.length ? d.activity.map(feedItem).join('') : '<p class="muted">No activity yet.</p>'}</div>
          </section>
        </div>
      </div>`;
    currentItems = [...d.recent, ...d.favorites];
    $$('[data-count]', el).forEach(n => {
      const v = Number(n.dataset.count);
      countUp(n, v, n.closest('.ring') ? x => `${x.toFixed(v < 10 ? 1 : 0)}%` : undefined);
    });
    requestAnimationFrame(() => requestAnimationFrame(() => $$('.ring .arc', el).forEach(a => a.setAttribute('stroke-dashoffset', a.dataset.offset))));
    $$('[data-cat]', el).forEach(b => (b.onclick = () => go('#/search?type=' + b.dataset.cat)));
    $$('[data-go]', el).forEach(b => (b.onclick = () => go(b.dataset.go)));
    const pick = () => pickUpload(null);
    $('#dash-upload').onclick = pick;
    $('#empty-upload')?.addEventListener('click', pick);
    $('#dash-folder').onclick = () => newFolder(null);
    bindItemEvents(el);
  }

  // ---------- File rendering ----------
  function fileRow(f, extra = '') {
    const own = f.owner_id === me.id;
    const isFolder = f.mime === FOLDER;
    const sub = isFolder ? `Folder · ${ago(f.updated_at)}` : `${bytes(f.size)} · ${ago(f.created_at)}${f.owner && !own ? ` · from ${esc(f.owner)}` : ''}`;
    return `<div class="row-item">${typeBadge(f.mime)}<button type="button" class="meta" data-open="${esc(f.id)}" style="border:0;background:none;text-align:left;padding:0"><strong>${esc(f.name)}</strong><small>${sub}</small></button>${extra}<button type="button" class="btn ghost icon" data-menu="${esc(f.id)}" aria-label="Actions for ${esc(f.name)}">${icon('more')}</button></div>`;
  }
  function fileCard(f, i) {
    const isFolder = f.mime === FOLDER;
    const top = isFolder ? '<span class="folder-ic"></span>' : typeBadge(f.mime);
    const sub = isFolder ? `Folder · ${fmtDate(f.updated_at)}` : `${bytes(f.size)} · ${fmtDate(f.created_at)}`;
    return `<div class="fcard reveal" style="--i:${Math.min(i, 12)}">
      <button type="button" class="open-area" data-open="${esc(f.id)}">${top}<span><strong>${esc(f.name)}</strong><small>${sub}</small></span></button>
      ${f.favorite ? `<span class="fav-star" title="Favorite">${icon('star', 'sm')}</span>` : ''}
      <button type="button" class="btn ghost icon more" data-menu="${esc(f.id)}" aria-label="Actions for ${esc(f.name)}">${icon('more')}</button>
    </div>`;
  }
  function fileTable(items, cols = 'default') {
    return `<div class="table-wrap reveal" style="--i:2"><table><thead><tr><th>Name</th>${cols === 'trash' ? '<th>Deleted</th>' : cols === 'shared' ? '<th>Owner</th><th>Shared</th>' : '<th>Modified</th>'}<th>Size</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>
      ${items.map(f => `<tr><td><div class="name-cell">${typeBadge(f.mime)}<button type="button" data-open="${esc(f.id)}">${esc(f.name)}</button>${f.favorite ? `<span class="fav-inline" style="color:var(--accent)" title="Favorite">${icon('star', 'sm')}</span>` : ''}</div></td>
        ${cols === 'trash' ? `<td class="muted">${ago(f.deleted_at)}</td>` : cols === 'shared' ? `<td>${esc(f.owner)}</td><td class="muted">${ago(f.created_at)}</td>` : `<td class="muted">${fmtDate(f.updated_at)}</td>`}
        <td class="muted">${f.mime === FOLDER ? '—' : bytes(f.size)}</td>
        <td class="td-actions"><button type="button" class="btn ghost icon" data-menu="${esc(f.id)}" aria-label="Actions for ${esc(f.name)}">${icon('more')}</button></td></tr>`).join('')}
    </tbody></table></div>`;
  }

  function bindItemEvents(root) {
    $$('[data-open]', root).forEach(b => (b.onclick = () => openItem(currentItems.find(x => x.id === b.dataset.open))));
    $$('[data-menu]', root).forEach(b => (b.onclick = e => { e.stopPropagation(); const f = currentItems.find(x => x.id === b.dataset.menu); if (f) openMenu(b, itemActions(f)); }));
  }
  function openItem(f) {
    if (!f) return;
    if (f.deleted_at) return;
    if (f.mime === FOLDER) return go('#/files/' + encodeURIComponent(f.id));
    if (PREVIEWABLE.test(f.mime)) return preview(f);
    download(f);
  }
  function download(f) {
    const a = document.createElement('a');
    a.href = `/api/files/${encodeURIComponent(f.id)}/download`;
    a.download = f.name;
    document.body.append(a); a.click(); a.remove();
  }

  function itemActions(f) {
    const own = f.owner_id === me.id;
    const isFolder = f.mime === FOLDER;
    if (f.deleted_at) return [
      { key: 'restore', label: 'Restore', icon: 'restore', run: () => act(`/files/${f.id}/restore`, 'POST', null, 'Restored') },
      '-',
      { key: 'purge', label: 'Delete forever', icon: 'trash', danger: true, run: () => confirmDialog('Delete forever?', `“${f.name}”${isFolder ? ' and everything inside it' : ''} will be permanently removed. This cannot be undone.`, 'Delete forever', async () => { await api(`/files/${f.id}/permanent`, { method: 'DELETE' }); toast('Permanently deleted'); render(); }) },
    ];
    const items = [];
    if (isFolder) items.push({ key: 'open', label: 'Open', icon: 'folder', run: () => openItem(f) });
    else {
      if (PREVIEWABLE.test(f.mime)) items.push({ key: 'preview', label: 'Preview', icon: 'eye', run: () => preview(f) });
      items.push({ key: 'download', label: 'Download', icon: 'download', run: () => download(f) });
    }
    if (!own) return items;
    items.push(
      { key: 'fav', label: f.favorite ? 'Remove from favorites' : 'Add to favorites', icon: 'star', run: async () => { try { const r = await api(`/files/${f.id}/favorite`, { method: 'POST' }); toast(r.favorite ? 'Added to favorites' : 'Removed from favorites'); render(); } catch (e) { toast(e.message, true); } } },
      '-',
      { key: 'rename', label: 'Rename', icon: 'edit', run: () => renameItem(f) },
      { key: 'move', label: 'Move to…', icon: 'move', run: () => folderPicker(f, 'move') },
    );
    if (!isFolder) items.push(
      { key: 'copy', label: 'Make a copy…', icon: 'copy', run: () => folderPicker(f, 'copy') },
      { key: 'share', label: 'Share…', icon: 'share', run: () => shareDialog(f) },
    );
    items.push('-', { key: 'trash', label: 'Move to trash', icon: 'trash', danger: true, run: () => act(`/files/${f.id}/trash`, 'POST', null, 'Moved to trash') });
    return items;
  }
  async function act(path, method, body, message) {
    try { await api(path, { method, body }); toast(message); render(); } catch (e) { toast(e.message, true); }
  }

  function renameItem(f) {
    modal({
      title: 'Rename', submitText: 'Rename',
      body: `<div class="field"><label for="rn">Name</label><input id="rn" maxlength="180" value="${esc(f.name)}" required></div>`,
      onSubmit: async form => {
        const name = $('#rn', form).value.trim();
        if (!name) throw new Error('Enter a name.');
        await api(`/files/${f.id}`, { method: 'PATCH', body: { name } });
        toast('Renamed'); render();
      },
    });
    const input = $('#rn');
    const dot = f.mime === FOLDER ? -1 : f.name.lastIndexOf('.');
    setTimeout(() => input.setSelectionRange(0, dot > 0 ? dot : f.name.length), 40);
  }
  function newFolder(parent) {
    modal({
      title: 'New folder', submitText: 'Create',
      body: '<div class="field"><label for="fn">Folder name</label><input id="fn" maxlength="100" placeholder="e.g. Invoices 2026" required></div>',
      onSubmit: async form => {
        const name = $('#fn', form).value.trim();
        if (!name) throw new Error('Enter a folder name.');
        await api('/folders', { method: 'POST', body: { name, parent } });
        toast('Folder created'); render();
      },
    });
  }

  async function folderPicker(f, mode) {
    const folders = await api('/folders/all').catch(() => []);
    const blocked = new Set();
    if (mode === 'move' && f.mime === FOLDER) {
      blocked.add(f.id);
      let grew = true;
      while (grew) { grew = false; for (const x of folders) if (x.parent_id && blocked.has(x.parent_id) && !blocked.has(x.id)) { blocked.add(x.id); grew = true; } }
    }
    const tree = (parent, depth) => folders.filter(x => (x.parent_id || null) === parent).map(x => `<button type="button" data-dest="${esc(x.id)}" style="padding-left:${10 + depth * 18}px" ${blocked.has(x.id) ? 'disabled' : ''}>${icon('folder', 'sm')}${esc(x.name)}</button>${tree(x.id, depth + 1)}`).join('');
    let dest = mode === 'copy' ? (f.parent_id || '') : null;
    const form = modal({
      title: `${mode === 'move' ? 'Move' : 'Copy'} “${f.name}”`, submitText: mode === 'move' ? 'Move here' : 'Copy here',
      body: `<p class="muted">Choose a destination folder.</p><div class="tree"><button type="button" data-dest="">${icon('home', 'sm')}My files (root)</button>${tree(null, 1)}</div>`,
      onSubmit: async () => {
        if (dest === null) throw new Error('Choose a destination.');
        await api(`/files/${f.id}/${mode}`, { method: 'POST', body: { parent: dest || null } });
        toast(mode === 'move' ? 'Moved' : 'Copy created'); render();
      },
    });
    const mark = () => $$('[data-dest]', form).forEach(b => b.classList.toggle('on', b.dataset.dest === dest));
    $$('[data-dest]', form).forEach(b => (b.onclick = () => { dest = b.dataset.dest; mark(); }));
    mark();
  }

  async function shareDialog(f) {
    const [users, shares] = await Promise.all([api('/users/lookup'), api(`/files/${f.id}/shares`)]);
    const sharedEmails = new Set(shares.map(s => s.recipient_email));
    const available = users.filter(u => !sharedEmails.has(u.email));
    const form = modal({
      title: `Share “${f.name}”`, submitText: 'Share',
      body: `${available.length ? `<div class="field"><label for="sh-user">Member</label><select id="sh-user">${available.map(u => `<option value="${esc(u.id)}">${esc(u.name)} — ${esc(u.email)}</option>`).join('')}</select></div><p class="muted" style="font-size:13px">They&apos;ll be able to view and download this file from their “Shared” page.</p>` : `<p class="muted">${users.length ? 'This file is already shared with every member.' : 'There are no other active members to share with yet.'}</p>`}
        <div><div class="nav-label" style="padding:8px 0">People with access</div>${shares.length ? `<div class="list">${shares.map(s => `<div class="row-item"><div class="avatar">${esc(initials(s.recipient_name))}</div><div class="meta"><strong>${esc(s.recipient_name)}</strong><small>${esc(s.recipient_email)} · ${ago(s.created_at)}</small></div><button type="button" class="btn danger" data-revoke="${esc(s.id)}">Remove</button></div>`).join('')}</div>` : '<p class="muted">Only you.</p>'}</div>`,
      onSubmit: async form => {
        if (!available.length) return;
        await api(`/files/${f.id}/share`, { method: 'POST', body: { userId: $('#sh-user', form).value, permission: 'read' } });
        toast('File shared');
      },
    });
    if (!available.length) $('button[type=submit]', form).remove();
    $$('[data-revoke]', form).forEach(b => (b.onclick = async () => {
      try { await api(`/files/${f.id}/share/${b.dataset.revoke}`, { method: 'DELETE' }); toast('Access removed'); shareDialog(f); } catch (e) { toast(e.message, true); }
    }));
  }

  async function preview(f) {
    const src = `/api/files/${encodeURIComponent(f.id)}/preview`;
    const form = modal({
      title: f.name, wide: true, hideActions: true,
      body: `<div class="preview-body" id="pv">${f.mime.startsWith('image/') ? `<img src="${src}" alt="${esc(f.name)}">` : f.mime === 'application/pdf' ? `<iframe src="${src}" title="${esc(f.name)}"></iframe>` : '<p class="muted">Loading…</p>'}</div>
        <div class="modal-actions"><span class="muted" style="margin-right:auto;align-self:center;font-size:14px">${bytes(f.size)} · ${fmtDate(f.created_at)}</span><button type="button" class="btn primary" id="pv-dl">${icon('download', 'sm')}Download</button></div>`,
    });
    $('#pv-dl', form).onclick = () => download(f);
    if (f.mime === 'text/plain') {
      try {
        const r = await fetch(src, { credentials: 'same-origin' });
        if (!r.ok) throw new Error();
        const text = await r.text();
        const pv = $('#pv', form); if (pv) pv.innerHTML = `<pre>${esc(text.slice(0, 200000))}</pre>`;
      } catch { const pv = $('#pv', form); if (pv) pv.innerHTML = '<p class="muted">Preview unavailable.</p>'; }
    }
  }

  // ---------- Uploads ----------
  function pickUpload(parent) {
    const input = $('#upload-input');
    input.dataset.parent = parent || '';
    input.click();
  }
  function uploadFiles(files, parent) {
    if (!files.length) return;
    const limit = config.maxFileMb * 1048576;
    const blocked = config.blockedExtensions || [];
    const ok = [];
    for (const f of files) {
      const ext = (f.name.match(/\.[^.]+$/) || [''])[0].toLowerCase();
      if (blocked.includes(ext)) toast(`${f.name}: ${ext} files aren't allowed`, true);
      else if (f.size > limit) toast(`${f.name} is larger than ${config.maxFileMb} MB`, true);
      else ok.push(f);
    }
    if (!ok.length) return;
    for (let i = 0; i < ok.length; i += 20) sendBatch(ok.slice(i, i + 20), parent);
  }
  function sendBatch(files, parent) {
    let panel = $('.uploads');
    if (!panel) { panel = document.createElement('div'); panel.className = 'uploads'; panel.setAttribute('aria-live', 'polite'); panel.innerHTML = '<div class="u-head"><span>Uploading</span><button type="button" class="btn ghost icon" aria-label="Hide uploads">' + icon('x', 'sm') + '</button></div><div class="u-list"></div>'; document.body.append(panel); $('button', panel).onclick = () => panel.remove(); }
    const row = document.createElement('div');
    row.className = 'u-row';
    const total = files.reduce((a, f) => a + f.size, 0);
    row.innerHTML = `<div class="top"><span>${files.length === 1 ? esc(files[0].name) : `${files.length} files`}</span><span class="pct">0%</span></div><div class="bar"><span style="width:0"></span></div><small class="muted">${bytes(total)}</small>`;
    $('.u-list', panel).append(row);
    const fd = new FormData();
    if (parent) fd.append('parent', parent);
    files.forEach(f => fd.append('files', f));
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/files/upload');
    xhr.upload.onprogress = e => {
      if (!e.lengthComputable) return;
      const p = Math.round((e.loaded / e.total) * 100);
      $('.bar > span', row).style.width = p + '%';
      $('.pct', row).textContent = p < 100 ? p + '%' : 'Processing…';
    };
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText); } catch {}
      if (xhr.status === 401) return showLogin('Your session ended. Please sign in again.');
      if (xhr.status >= 200 && xhr.status < 300) {
        $('.pct', row).textContent = 'Done';
        $('.bar > span', row).style.width = '100%';
        toast(`Uploaded ${data.uploaded?.length || files.length} file(s)`);
        const p = route().page;
        if (['dashboard', 'files', 'search'].includes(p)) render(); else refreshQuota();
      } else {
        $('.pct', row).textContent = 'Failed';
        $('.bar > span', row).style.background = 'var(--danger)';
        toast(data.error || 'Upload failed', true);
      }
      setTimeout(() => { row.remove(); if (panel.isConnected && !$('.u-row', panel)) panel.remove(); }, 2500);
    };
    xhr.onerror = () => { $('.pct', row).textContent = 'Failed'; toast('Network error during upload', true); };
    xhr.send(fd);
  }

  // ---------- Files page ----------
  function sortItems(items) {
    const s = view.sort;
    return [...items].sort((a, b) => {
      const fa = a.mime === FOLDER, fb = b.mime === FOLDER;
      if (fa !== fb) return fa ? -1 : 1;
      if (s === 'size') return b.size - a.size;
      if (s === 'date') return new Date(b.updated_at) - new Date(a.updated_at);
      return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
    });
  }
  function itemsView(items, empty) {
    if (!items.length) return `<div class="panel reveal" style="--i:2">${empty}</div>`;
    return view.mode === 'grid' ? `<div class="fgrid">${items.map(fileCard).join('')}</div>` : fileTable(items);
  }
  function toolbarHtml(placeholder) {
    return `<div class="toolbar reveal" style="--i:1">
      <label class="sr-only" for="filter">Filter</label><input class="input" id="filter" type="search" placeholder="${placeholder}">
      <label class="sr-only" for="sort">Sort by</label><select class="input" id="sort"><option value="name">Name</option><option value="date">Last modified</option><option value="size">Size</option></select>
      <div class="seg" role="group" aria-label="View mode"><button type="button" data-mode="grid" aria-label="Grid view" class="${view.mode === 'grid' ? 'on' : ''}">${icon('grid', 'sm')}</button><button type="button" data-mode="list" aria-label="List view" class="${view.mode === 'list' ? 'on' : ''}">${icon('list', 'sm')}</button></div>
    </div>`;
  }
  function bindToolbar(el, all, emptyHtml) {
    const holder = $('#items', el);
    const draw = () => {
      const q = $('#filter', el).value.trim().toLowerCase();
      const items = sortItems(all.filter(f => f.name.toLowerCase().includes(q)));
      holder.innerHTML = itemsView(items, q ? emptyState('search', 'No matches', `Nothing here matches “${q}”.`) : emptyHtml);
      bindItemEvents(holder);
    };
    $('#sort', el).value = view.sort;
    $('#filter', el).oninput = draw;
    $('#sort', el).onchange = e => { view.sort = e.target.value; draw(); };
    $$('[data-mode]', el).forEach(b => (b.onclick = () => { view.mode = b.dataset.mode; localStorage.setItem('lv.view', view.mode); $$('[data-mode]', el).forEach(x => x.classList.toggle('on', x === b)); draw(); }));
    draw();
    $('#empty-up', holder)?.addEventListener('click', () => pickUpload(null));
  }

  async function files(el, { arg: parent }) {
    const [items, folders] = await Promise.all([api('/files' + (parent ? `?parent=${encodeURIComponent(parent)}` : '')), api('/folders/all')]);
    currentItems = items;
    const chain = [];
    let cur = parent && folders.find(x => x.id === parent);
    while (cur) { chain.unshift(cur); cur = cur.parent_id && folders.find(x => x.id === cur.parent_id); }
    const here = chain[chain.length - 1];
    const crumbs = `<nav class="crumbs reveal" aria-label="Breadcrumb">${chain.length ? `<button type="button" data-crumb="">My files</button>` : '<span class="current">My files</span>'}${chain.map((c, i) => `${icon('chevron', 'sm')}${i === chain.length - 1 ? `<span class="current" aria-current="page">${esc(c.name)}</span>` : `<button type="button" data-crumb="${esc(c.id)}">${esc(c.name)}</button>`}`).join('')}</nav>`;
    el.innerHTML = head(here ? here.name : 'My files', `${items.filter(i => i.mime !== FOLDER).length} files · ${items.filter(i => i.mime === FOLDER).length} folders`,
      `<button class="btn" type="button" id="new-folder">${icon('folderPlus', 'sm')}New folder</button><button class="btn primary" type="button" id="upload-btn">${icon('upload', 'sm')}Upload</button>`) +
      crumbs +
      `<div class="dropzone reveal" style="--i:1" id="dropzone"><div class="dz-icon">${icon('upload')}</div><strong>Drag files here to upload</strong><span>Up to 20 files at once · ${config.maxFileMb} MB max each</span><button class="btn" type="button" id="dz-browse">Browse files</button></div>` +
      toolbarHtml('Filter this folder') + '<div id="items"></div>';
    $$('[data-crumb]', el).forEach(b => (b.onclick = () => go(b.dataset.crumb ? '#/files/' + encodeURIComponent(b.dataset.crumb) : '#/files')));
    $('#new-folder').onclick = () => newFolder(parent);
    $('#upload-btn').onclick = $('#dz-browse').onclick = () => pickUpload(parent);
    const dz = $('#dropzone');
    let depth = 0;
    el.ondragenter = e => { if (!e.dataTransfer?.types.includes('Files')) return; e.preventDefault(); depth++; dz.classList.add('drag'); };
    el.ondragover = e => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); };
    el.ondragleave = () => { depth = Math.max(0, depth - 1); if (!depth) dz.classList.remove('drag'); };
    el.ondrop = e => { e.preventDefault(); depth = 0; dz.classList.remove('drag'); uploadFiles([...(e.dataTransfer?.files || [])], parent); };
    bindToolbar(el, items, emptyState('folder', 'This folder is empty', 'Upload files or create a folder to get started.'));
  }

  async function search(el, { params }) {
    const q = params.get('q') || '';
    const type = params.get('type') || '';
    $('#global-q').value = q;
    const items = (await api('/files?all=1' + (q ? `&q=${encodeURIComponent(q)}` : ''))).filter(f => !type || category(f.mime) === type);
    currentItems = items;
    el.innerHTML = head(type ? type : `Results for “${q}”`, `${items.length} item(s) across all your folders`, `<button class="btn" type="button" data-go="#/files">${icon('folder', 'sm')}Back to files</button>`) +
      toolbarHtml('Refine results') + '<div id="items"></div>';
    $('[data-go]', el).onclick = () => go('#/files');
    bindToolbar(el, items, emptyState('search', 'Nothing found', type ? `You don't have any ${type.toLowerCase()} yet.` : 'Try a different search term.'));
  }

  async function favorites(el) {
    const items = await api('/files?favorites=1');
    currentItems = items;
    el.innerHTML = head('Favorites', `${items.length} starred item(s)`) + toolbarHtml('Filter favorites') + '<div id="items"></div>';
    bindToolbar(el, items, emptyState('star', 'No favorites yet', 'Open the actions menu on any file or folder and choose “Add to favorites”.'));
  }

  async function shared(el, { params }) {
    const tab = params.get('tab') === 'out' ? 'out' : 'in';
    el.innerHTML = head('Shared', 'Files other members shared with you, and files you shared.') +
      `<div class="tabs reveal" style="--i:1" role="tablist"><button type="button" role="tab" aria-selected="${tab === 'in'}" class="${tab === 'in' ? 'on' : ''}" data-tab="in">Shared with me</button><button type="button" role="tab" aria-selected="${tab === 'out'}" class="${tab === 'out' ? 'on' : ''}" data-tab="out">Shared by me</button></div><div id="items"></div>`;
    $$('[data-tab]', el).forEach(b => (b.onclick = () => go('#/shared' + (b.dataset.tab === 'out' ? '?tab=out' : ''))));
    const holder = $('#items', el);
    if (tab === 'in') {
      const items = await api('/files?shared=1');
      currentItems = items;
      holder.innerHTML = items.length ? fileTable(items, 'shared') : `<div class="panel">${emptyState('users', 'Nothing shared with you', 'When another member shares a file with you, it shows up here.')}</div>`;
      bindItemEvents(holder);
    } else {
      const rows = await api('/shares/outgoing');
      holder.innerHTML = rows.length ? `<div class="table-wrap reveal" style="--i:2"><table><thead><tr><th>File</th><th>Shared with</th><th>Since</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>${rows.map(s => `<tr><td><div class="name-cell">${typeBadge(s.mime)}<span>${esc(s.file_name)}</span></div></td><td>${esc(s.recipient_name)} <span class="muted">${esc(s.recipient_email)}</span></td><td class="muted">${ago(s.created_at)}</td><td class="td-actions"><button type="button" class="btn danger" data-revoke="${esc(s.id)}" data-file="${esc(s.file_id)}">Revoke</button></td></tr>`).join('')}</tbody></table></div>`
        : `<div class="panel">${emptyState('share', 'You haven’t shared anything', 'Use “Share…” from a file’s actions menu to give another member access.')}</div>`;
      $$('[data-revoke]', holder).forEach(b => (b.onclick = () => act(`/files/${b.dataset.file}/share/${b.dataset.revoke}`, 'DELETE', null, 'Access revoked')));
    }
  }

  async function trash(el) {
    const items = await api('/files?trash=1');
    currentItems = items;
    el.innerHTML = head('Trash', `${items.length} item(s) · restore them or delete them forever`, items.length ? `<button class="btn danger" type="button" id="empty-trash">${icon('trash', 'sm')}Empty trash</button>` : '') +
      `<div id="items">${items.length ? fileTable(items, 'trash') : `<div class="panel reveal" style="--i:1">${emptyState('trash', 'Trash is empty', 'Items you delete appear here until you remove them permanently.')}</div>`}</div>`;
    bindItemEvents(el);
    $('#empty-trash')?.addEventListener('click', () => confirmDialog('Empty trash?', `All ${items.length} item(s) will be permanently deleted. This cannot be undone.`, 'Empty trash', async () => { const r = await api('/trash', { method: 'DELETE' }); toast(`Deleted ${r.count} item(s)`); render(); }));
  }

  // ---------- Analytics ----------
  async function analytics(el) {
    const d = await api('/analytics');
    const total = d.categories.reduce((a, c) => a + c.bytes, 0);
    const count = d.categories.reduce((a, c) => a + c.count, 0);
    const colors = { Images: 'var(--primary)', Videos: 'var(--accent)', Documents: '#8b8d9a', PDF: 'var(--danger)', Audio: '#2a8f86' };
    el.innerHTML = head('Usage analytics', d.scope === 'system' ? 'Storage across every member of this vault.' : 'How your personal storage is used.') +
      `<div class="grid-3">
        <div class="panel stat reveal" style="--i:1"><small>Total stored</small><b>${bytes(total)}</b></div>
        <div class="panel stat reveal" style="--i:2"><small>Files</small><b data-count="${count}">0</b></div>
        <div class="panel stat reveal" style="--i:3"><small>Uploaded in 7 days</small><b>${bytes(d.daily.reduce((a, x) => a + x.bytes, 0))}</b></div>
      </div>
      <section class="panel reveal" style="--i:4"><div class="panel-head"><div><h2>Daily uploads</h2><p>Last 7 days${d.scope === 'system' ? ', all members' : ''}</p></div></div>${lineChart(d.daily)}</section>
      <div class="grid-2">
        <section class="panel reveal" style="--i:5"><div class="panel-head"><h2>By file type</h2></div>${d.categories.length ? `<div class="breakdown">${d.categories.map(c => { const p = total ? (c.bytes / total) * 100 : 0; return `<div class="breakdown-row"><div class="top"><span>${esc(c.category)} <span class="muted">· ${c.count} file(s)</span></span><span>${bytes(c.bytes)}</span></div><div class="bar"><span data-w="${p}" style="--c:${colors[c.category] || 'var(--primary)'}"></span></div></div>`; }).join('')}</div>` : '<p class="muted">No files stored yet.</p>'}</section>
        <section class="panel reveal" style="--i:6"><div class="panel-head"><h2>Largest files</h2></div>${d.largest.length ? `<div class="list">${d.largest.map(f => `<div class="row-item">${typeBadge(f.mime)}<div class="meta"><strong>${esc(f.name)}</strong><small>${fmtDate(f.created_at)}</small></div><span class="muted">${bytes(f.size)}</span></div>`).join('')}</div>` : '<p class="muted">No files stored yet.</p>'}</section>
      </div>`;
    $$('[data-count]', el).forEach(n => countUp(n, Number(n.dataset.count)));
  }

  // ---------- Activity ----------
  async function activity(el, { params }) {
    const page = Number(params.get('page')) || 1;
    const type = params.get('type') || '';
    const d = await api(`/activity?page=${page}&type=${encodeURIComponent(type)}`);
    const types = [['', 'All'], ['auth', 'Sign-ins'], ['files', 'Files'], ['sharing', 'Sharing'], ...(me.role === 'admin' ? [['admin', 'Admin']] : [])];
    const link = (p, t) => `#/activity?page=${p}${t ? `&type=${t}` : ''}`;
    el.innerHTML = head('Activity log', me.role === 'admin' ? 'Every recorded action across the vault.' : 'Everything you’ve done in your vault.') +
      `<div class="tabs reveal" style="--i:1" role="tablist">${types.map(([k, l]) => `<button type="button" role="tab" aria-selected="${k === type}" class="${k === type ? 'on' : ''}" data-href="${link(1, k)}">${l}</button>`).join('')}</div>` +
      (d.rows.length ? `<div class="table-wrap reveal" style="--i:2"><table><thead><tr><th>Action</th><th>Details</th>${me.role === 'admin' ? '<th>Member</th>' : ''}<th>When</th></tr></thead><tbody>${d.rows.map(a => `<tr><td>${a.action === 'login_failed' ? `<span class="badge red">${esc(ACTION_TEXT[a.action])}</span>` : esc(ACTION_TEXT[a.action] || a.action)}</td><td class="muted" style="white-space:normal;max-width:420px">${esc(detailText(a))}</td>${me.role === 'admin' ? `<td>${esc(a.actor_name)}</td>` : ''}<td class="muted" title="${esc(new Date(a.created_at).toLocaleString())}">${ago(a.created_at)}</td></tr>`).join('')}</tbody></table></div>
        <div class="pager"><span>Page ${d.page} of ${d.pages} · ${d.total} entries</span><div class="actions"><button class="btn" type="button" ${d.page <= 1 ? 'disabled' : ''} data-href="${link(d.page - 1, type)}">Previous</button><button class="btn" type="button" ${d.page >= d.pages ? 'disabled' : ''} data-href="${link(d.page + 1, type)}">Next</button></div></div>`
        : `<div class="panel">${emptyState('activity', 'No activity', 'Nothing has been recorded for this filter yet.')}</div>`);
    $$('[data-href]', el).forEach(b => (b.onclick = () => go(b.dataset.href)));
  }

  // ---------- Members (admin) ----------
  async function members(el) {
    const [ov, users] = await Promise.all([api('/admin/overview'), api('/admin/users')]);
    el.innerHTML = head('Members', 'Create accounts, set quotas and control access. Admins manage the whole vault; members manage only their own files.', `<button class="btn primary" type="button" id="add-user">${icon('userPlus', 'sm')}Add member</button>`) +
      `<div class="grid-3">
        <div class="panel stat reveal" style="--i:1"><small>Accounts</small><b data-count="${ov.users.total}">0</b><small>${ov.users.admins} admin(s)</small></div>
        <div class="panel stat reveal" style="--i:2"><small>Active / suspended</small><b>${ov.users.active} / ${ov.users.suspended}</b></div>
        <div class="panel stat reveal" style="--i:3"><small>Vault storage</small><b>${bytes(ov.files.bytes)}</b><div class="bar"><span data-w="${ov.quota ? Math.min(100, (ov.files.bytes / ov.quota) * 100) : 0}"></span></div><small>of ${bytes(ov.quota)} · ${ov.files.total} files</small></div>
      </div>
      <div class="table-wrap reveal" style="--i:4"><table><thead><tr><th>Member</th><th>Role</th><th>Status</th><th>Storage</th><th>Last sign-in</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>
        ${users.map(u => { const p = Math.min(100, (u.used_bytes / (u.quota_mb * 1048576)) * 100); return `<tr><td><div class="name-cell"><div class="avatar">${esc(initials(u.name))}</div><span><strong style="display:block;font-weight:500">${esc(u.name)}${u.id === me.id ? ' <span class="muted">(you)</span>' : ''}</strong><small class="muted">${esc(u.email)}</small></span></div></td>
          <td><span class="badge ${u.role === 'admin' ? 'violet' : ''}">${esc(u.role)}</span></td>
          <td><span class="badge ${u.status === 'active' ? '' : 'amber'}">${esc(u.status)}</span></td>
          <td style="min-width:160px"><div class="bar"><span data-w="${p}"></span></div><small class="muted">${bytes(u.used_bytes)} of ${u.quota_mb} MB</small></td>
          <td class="muted">${ago(u.last_login)}</td>
          <td class="td-actions"><button type="button" class="btn ghost icon" data-user="${esc(u.id)}" data-menu aria-label="Actions for ${esc(u.name)}">${icon('more')}</button></td></tr>`; }).join('')}
      </tbody></table></div>`;
    $$('[data-count]', el).forEach(n => countUp(n, Number(n.dataset.count)));
    $('#add-user').onclick = () => userForm(null);
    $$('[data-user]', el).forEach(b => (b.onclick = e => {
      e.stopPropagation();
      const u = users.find(x => x.id === b.dataset.user);
      const items = [{ key: 'edit', label: 'Edit member', icon: 'edit', run: () => userForm(u) }];
      if (u.id !== me.id) items.push('-', { key: 'del', label: 'Delete member', icon: 'trash', danger: true, run: () => confirmDialog(`Delete ${u.name}?`, 'Their account, all of their files and all shares will be permanently removed.', 'Delete member', async () => { await api(`/admin/users/${u.id}`, { method: 'DELETE' }); toast('Member deleted'); render(); }) });
      openMenu(b, items);
    }));
  }
  function userForm(u) {
    const isNew = !u;
    modal({
      title: isNew ? 'Add member' : `Edit ${u.name}`, submitText: isNew ? 'Create account' : 'Save changes',
      body: `<div class="form-row"><div class="field"><label for="u-name">Full name</label><input id="u-name" maxlength="100" value="${esc(u?.name)}" required></div><div class="field"><label for="u-email">Email</label><input id="u-email" type="email" value="${esc(u?.email)}" required></div></div>
        <div class="field"><label for="u-pass">${isNew ? 'Initial password (12+ characters)' : 'New password (leave blank to keep current)'}</label><input id="u-pass" type="password" autocomplete="new-password" minlength="12"></div>
        <div class="form-row"><div class="field"><label for="u-role">Role</label><select id="u-role"><option value="member">Member</option><option value="admin">Administrator</option></select></div><div class="field"><label for="u-status">Status</label><select id="u-status"><option value="active">Active</option><option value="suspended">Suspended</option></select></div></div>
        <div class="field"><label for="u-quota">Storage quota (MB)</label><input id="u-quota" type="number" min="1" value="${u?.quota_mb ?? 100}"></div>`,
      onSubmit: async form => {
        const body = { name: $('#u-name', form).value.trim(), email: $('#u-email', form).value.trim(), role: $('#u-role', form).value, status: $('#u-status', form).value, quota_mb: Number($('#u-quota', form).value) };
        const pw = $('#u-pass', form).value;
        if (isNew || pw) body.password = pw;
        if (isNew) await api('/admin/users', { method: 'POST', body }); else await api(`/admin/users/${u.id}`, { method: 'PATCH', body });
        toast(isNew ? 'Member created' : 'Member updated');
        if (!isNew && u.id === me.id) { me.name = body.name; renderUser(); }
        render();
      },
    });
    if (u) { $('#u-role').value = u.role; $('#u-status').value = u.status; }
  }

  // ---------- Settings ----------
  async function settings(el) {
    el.innerHTML = head('Settings', 'Manage your profile and sign-in security.') +
      `<div class="settings-grid">
        <form class="panel reveal" style="--i:1" id="profile-form"><h2>Profile</h2>
          <div class="row-item" style="padding:0"><div class="avatar" style="width:52px;height:52px;font-size:18px">${esc(initials(me.name))}</div><div class="meta"><strong>${esc(me.name)}</strong><small>Member since ${fmtDate(me.created_at)}</small></div></div>
          <div class="field"><label for="p-name">Display name</label><input id="p-name" maxlength="100" value="${esc(me.name)}" required></div>
          <div class="field"><label for="p-email">Email address</label><input id="p-email" value="${esc(me.email)}" disabled></div>
          <div class="field"><label for="p-role">Role</label><input id="p-role" value="${esc(me.role)}" disabled></div>
          <button class="btn primary" type="submit">Save profile</button></form>
        <form class="panel reveal" style="--i:2" id="pw-form"><h2>Change password</h2><p class="muted" style="font-size:14px">You&apos;ll be signed out everywhere after changing it.</p>
          <div class="field"><label for="pw-cur">Current password</label><input id="pw-cur" type="password" autocomplete="current-password" required></div>
          <div class="field"><label for="pw-new">New password (12+ characters)</label><input id="pw-new" type="password" autocomplete="new-password" minlength="12" required></div>
          <div class="field"><label for="pw-new2">Confirm new password</label><input id="pw-new2" type="password" autocomplete="new-password" required></div>
          <button class="btn primary" type="submit">Update password</button></form>
        ${me.role === 'admin' ? `<div class="panel reveal" style="--i:3"><h2>Database backup</h2><p class="muted" style="font-size:14px">Download a consistent snapshot of the vault database (accounts, file index, shares and activity). Uploaded file contents live in the server&apos;s uploads folder.</p><a class="btn" href="/api/admin/backup" download>${icon('database', 'sm')}Download backup</a></div>` : ''}
      </div>`;
    $('#profile-form').onsubmit = async e => {
      e.preventDefault();
      const btn = $('button', e.target); btn.classList.add('loading');
      try { const d = await api('/profile', { method: 'PATCH', body: { name: $('#p-name').value } }); me = d.user; renderUser(); toast('Profile saved'); render(); } catch (err) { toast(err.message, true); btn.classList.remove('loading'); }
    };
    $('#pw-form').onsubmit = async e => {
      e.preventDefault();
      if ($('#pw-new').value !== $('#pw-new2').value) return toast('New passwords do not match', true);
      const btn = $('button', e.target); btn.classList.add('loading');
      try { await api('/profile/password', { method: 'POST', body: { current: $('#pw-cur').value, password: $('#pw-new').value } }); showLogin('Password updated. Sign in with your new password.'); } catch (err) { toast(err.message, true); btn.classList.remove('loading'); }
    };
  }

  // ---------- Boot ----------
  (async () => {
    try { const d = await api('/auth/me'); me = d.user; config = d.config || config; startApp(); } catch { showLogin(); }
  })();
})();
