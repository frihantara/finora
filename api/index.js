'use strict';
/**
 * FINORA - satu-satunya fungsi serverless Vercel.
 * Semua URL lama (/index.php?page=..., /login.php, /actions/xxx.php) diarahkan ke sini
 * lewat vercel.json, sehingga aset (CSS/JS) dan tautan di halaman tidak perlu diubah.
 */
const K = require('../lib/core');
const V = require('../lib/views');
const A = require('../lib/actions');

const COOKIE = 'FINORA_SID';

async function readBody(req) {
  if (req.method !== 'POST') return {};
  let raw = '';
  if (typeof req.body === 'string') raw = req.body;
  else if (Buffer.isBuffer(req.body)) raw = req.body.toString('utf8');
  else if (req.body && typeof req.body === 'object') return flatten(req.body);
  else {
    const chunks = [];
    let size = 0;
    for await (const ch of req) {
      size += ch.length;
      if (size > 200 * 1024) break;
      chunks.push(ch);
    }
    raw = Buffer.concat(chunks).toString('utf8');
  }
  return flatten(new URLSearchParams(raw));
}
// Nilai terakhir menang (sama seperti PHP: hidden "0" lalu checkbox "1").
function flatten(src) {
  const out = {};
  if (src instanceof URLSearchParams) {
    src.forEach((v, k) => { out[k] = v; });
  } else {
    Object.keys(src).forEach((k) => { out[k] = Array.isArray(src[k]) ? String(src[k][src[k].length - 1]) : src[k]; });
  }
  return out;
}

function routeOf(pathname, query) {
  if (query.__r) return query.__r;
  if (pathname === '/' || pathname === '/index.php' || pathname === '/index') return 'index';
  if (pathname === '/login' || pathname === '/login.php') return 'login';
  if (pathname === '/register' || pathname === '/register.php') return 'register';
  if (pathname === '/logout' || pathname === '/logout.php') return 'logout';
  if (pathname.indexOf('/actions/') === 0) return 'action';
  return 'index';
}

function securityHeaders(res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', V.CSP);
}

function send(res, status, type, body, extra) {
  res.statusCode = status;
  res.setHeader('Content-Type', type);
  Object.keys(extra || {}).forEach((k) => res.setHeader(k, extra[k]));
  res.end(body);
}

module.exports = async function handler(req, res) {
  const u = new URL(req.url, 'http://localhost');
  const query = {};
  u.searchParams.forEach((v, k) => { query[k] = v; });
  const route = routeOf(u.pathname, query);
  const actionName = (query.name || u.pathname.replace(/^\/actions\//, '')).replace(/\.php$/, '');
  delete query.__r;
  if (route === 'action') delete query.name;

  const cookies = K.parseCookies(req.headers.cookie);
  const sess = K.decodeSession(cookies[COOKIE]);
  const nowSec = Math.floor(Date.now() / 1000);
  if (sess.uid && (!sess.last_seen || nowSec - sess.last_seen > K.APP.session_lifetime)) {
    Object.keys(sess).forEach((k) => { if (k !== 'flash') delete sess[k]; });
  }
  if (sess.uid) sess.last_seen = nowSec;

  const method = req.method === 'POST' ? 'POST' : 'GET';
  const qstr = K.qs(query);
  const c = {
    sess, query, method, body: {}, user: undefined, settings: null,
    currentUrl: (route === 'index' ? '/' : u.pathname) + (qstr ? '?' + qstr : ''),
    old: {}, reopen: '',
  };
  if (method === 'GET') {
    c.old = sess.old || {};
    c.reopen = sess.reopen || '';
    delete sess.old;
    delete sess.reopen;
  }

  const finish = (status, type, body, extra) => {
    const enc = K.encodeSession(sess);
    const secure = (req.headers['x-forwarded-proto'] || 'https') === 'https' ? '; Secure' : '';
    res.setHeader('Set-Cookie', COOKIE + '=' + enc + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + K.APP.session_lifetime + secure);
    securityHeaders(res);
    send(res, status, type, body, extra);
  };

  await K.als.run(c, async () => {
    try {
      c.body = await readBody(req);
      let out;
      if (route === 'login') out = await loginRoute();
      else if (route === 'register') out = await registerRoute();
      else if (route === 'logout') { await A.logoutPost(); }
      else if (route === 'action') {
        const fn = A.actions[actionName];
        if (!fn) return finish(404, 'text/plain; charset=utf-8', 'Tidak ditemukan.');
        await fn();
      } else out = await indexRoute();
      if (out && out.raw) return finish(200, out.contentType, out.body, out.headers);
      return finish(200, 'text/html; charset=utf-8', out || '');
    } catch (ex) {
      if (ex instanceof K.Redirect) {
        res.setHeader('Location', ex.to);
        return finish(ex.status, 'text/plain; charset=utf-8', 'Mengalihkan…');
      }
      console.error('FINORA error:', ex && ex.stack ? ex.stack : ex);
      return finish(500, 'text/plain; charset=utf-8', 'Terjadi kesalahan pada server. Coba muat ulang halaman.');
    }
  });
};

async function loginRoute() {
  if (K.ctx().method === 'POST') return A.loginPost();
  if (await K.current_user()) K.redirect(K.url('dashboard'));
  if ((await K.users_count()) === 0) K.redirect('/register');
  return V.loginPage();
}

async function registerRoute() {
  if (K.ctx().method === 'POST') {
    if ((await K.users_count()) > 0) { K.flash('warning', 'Akun pemilik sudah dibuat. Silakan masuk.'); K.redirect('/login'); }
    return A.registerPost();
  }
  if (await K.current_user()) K.redirect(K.url('dashboard'));
  return V.registerPage((await K.users_count()) > 0);
}

const PAGES = {
  dashboard: V.dashboardPage, transactions: V.transactionsPage, wallets: V.walletsPage, transfers: V.transfersPage,
  budgets: V.budgetsPage, savings: V.savingsPage, categories: V.categoriesPage, reports: V.reportsPage, settings: V.settingsPage,
};

async function indexRoute() {
  const user = await K.require_login();
  // POST ke /index.php tidak dipakai; arahkan ke dashboard.
  if (K.ctx().method === 'POST') K.redirect(K.url('dashboard'));
  const results = await K.accrue_interest(user.id);
  results.forEach((r) => K.flash('success', 'Bunga ' + K.format_cents(r.total) + ' masuk ke ' + r.wallet + ' (' + r.days + ' hari).'));
  const page = PAGES[K.ctx().query.page] ? K.ctx().query.page : 'dashboard';
  const r = await PAGES[page](user);
  if (r.raw) return r;
  return V.shell({
    pageKey: page,
    pageTitle: r.pageTitle || K.FIN_PAGES[page][0],
    pageSubtitle: r.pageSubtitle,
  }, r.body);
}
