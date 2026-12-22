'use strict';
/**
 * FINORA - inti aplikasi: konstanta, database (Postgres), sesi cookie,
 * uang (tanpa float), tanggal (WIB), dan fungsi bantu umum.
 * Padanan dari includes/functions.php + includes/auth.php versi PHP.
 */
const crypto = require('crypto');
const { AsyncLocalStorage } = require('node:async_hooks');

const als = new AsyncLocalStorage();
const ctx = () => als.getStore();

/* =====================================================================
 *  KONSTANTA
 * ===================================================================== */

const APP = {
  name: 'FINORA',
  version: '2.0.0',
  per_page: 15,
  session_lifetime: 60 * 60 * 24 * 7,
  max_login_attempts: 5,
  lockout_minutes: 15,
};

const FIN_BOOT_JS = "(function(){try{var s=navigator.standalone===true||(window.matchMedia&&matchMedia('(display-mode: standalone)').matches);if(!s||sessionStorage.getItem('finora.launched'))return;sessionStorage.setItem('finora.launched','1');var p=new URLSearchParams(location.search).get('page');if(p&&p!=='dashboard'){document.documentElement.className+=' boot-redirect';location.replace(location.pathname.replace(/[^\\/]*$/,'')+'index.php?page=dashboard');}}catch(e){}})();(function(){var d=document.documentElement,K='finora.hidebal',S='.hero-amount,.wallet-pill strong,.total-chip strong,.wallet-balance';function mask(t){var m=t.match(/^[^0-9-]*/);return (m?m[0]:'')+'******';}function apply(){var h=d.classList.contains('hide-bal');document.querySelectorAll(S).forEach(function(el){if(h){if(el.dataset.bal===undefined)el.dataset.bal=el.textContent;var t=mask(el.dataset.bal);if(el.textContent!==t)el.textContent=t;}else if(el.dataset.bal!==undefined){el.textContent=el.dataset.bal;delete el.dataset.bal;}});}try{if(localStorage.getItem(K)==='1')d.classList.add('hide-bal');}catch(e){}new MutationObserver(apply).observe(d,{childList:true,subtree:true});document.addEventListener('click',function(ev){var b=ev.target.closest&&ev.target.closest('[data-bal-toggle]');if(!b)return;ev.preventDefault();var h=d.classList.toggle('hide-bal');try{localStorage.setItem(K,h?'1':'0');}catch(e){}apply();});})();";

const FIN_CURRENCIES = {
  IDR: { label: 'Rupiah (IDR)', symbol: 'Rp ', thousand: '.', decimal: ',', always_decimals: false },
  USD: { label: 'Dolar AS (USD)', symbol: '$', thousand: ',', decimal: '.', always_decimals: true },
  EUR: { label: 'Euro (EUR)', symbol: '€ ', thousand: '.', decimal: ',', always_decimals: true },
  SGD: { label: 'Dolar Singapura (SGD)', symbol: 'S$', thousand: ',', decimal: '.', always_decimals: true },
  MYR: { label: 'Ringgit (MYR)', symbol: 'RM ', thousand: ',', decimal: '.', always_decimals: true },
};
const FIN_DATE_FORMATS = {
  'd/m/Y': '31/12/2026',
  'd-m-Y': '31-12-2026',
  'Y-m-d': '2026-12-31',
  'd M Y': '31 Des 2026',
  'j F Y': '31 Desember 2026',
};
const FIN_MONTHS = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const FIN_MONTHS_SHORT = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const FIN_DAYS_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const FIN_WALLET_TYPES = {
  cash: { label: 'Tunai', icon: 'banknote' },
  bank: { label: 'Bank', icon: 'landmark' },
  ewallet: { label: 'E-Wallet', icon: 'smartphone' },
};
const FIN_CATEGORY_ICONS = [
  'briefcase', 'laptop', 'gift', 'trending-up', 'coins', 'hand-coins', 'banknote', 'utensils',
  'coffee', 'bus', 'car', 'plane', 'graduation-cap', 'gamepad-2', 'tv', 'heart-pulse',
  'dumbbell', 'receipt', 'zap', 'smartphone', 'shopping-bag', 'shirt', 'house', 'baby',
  'landmark', 'wallet', 'piggy-bank', 'file-text', 'target', 'percent', 'ellipsis',
];
const FIN_COLORS = ['#12A86B', '#0EA5E9', '#2F6BFF', '#6366F1', '#8B5CF6', '#EC4899', '#EF4444', '#F97316', '#EAB308', '#14B8A6', '#64748B', '#0A1A33'];
const FIN_DEFAULT_CATEGORIES = [
  ['Gaji', 'income', 'briefcase', '#12A86B'],
  ['Freelance', 'income', 'laptop', '#0EA5E9'],
  ['Bonus', 'income', 'gift', '#8B5CF6'],
  ['Investasi', 'income', 'trending-up', '#14B8A6'],
  ['Lainnya', 'income', 'coins', '#64748B'],
  ['Makanan', 'expense', 'utensils', '#F97316'],
  ['Transportasi', 'expense', 'bus', '#2F6BFF'],
  ['Pendidikan', 'expense', 'graduation-cap', '#6366F1'],
  ['Hiburan', 'expense', 'gamepad-2', '#EC4899'],
  ['Kesehatan', 'expense', 'heart-pulse', '#EF4444'],
  ['Tagihan', 'expense', 'receipt', '#EAB308'],
  ['Belanja', 'expense', 'shopping-bag', '#8B5CF6'],
  ['Lainnya', 'expense', 'ellipsis', '#64748B'],
];
const FIN_PAGES = {
  dashboard: ['Dashboard', 'layout-dashboard'],
  transactions: ['Transaksi', 'list'],
  wallets: ['Dompet', 'wallet'],
  transfers: ['Transfer', 'arrow-left-right'],
  budgets: ['Anggaran', 'chart-pie'],
  savings: ['Tabungan', 'piggy-bank'],
  categories: ['Kategori', 'tags'],
  reports: ['Laporan', 'chart-column'],
  settings: ['Pengaturan', 'settings'],
};

/* =====================================================================
 *  SKEMA DATABASE (Postgres) - dibuat otomatis saat pertama dijalankan
 * ===================================================================== */

const NOW_WIB = "to_char(timezone('Asia/Jakarta', now()), 'YYYY-MM-DD HH24:MI:SS')";

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  failed_logins INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  last_login_at TEXT,
  created_at TEXT NOT NULL DEFAULT ${NOW_WIB}
);
CREATE TABLE IF NOT EXISTS settings (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  currency CHAR(3) NOT NULL DEFAULT 'IDR',
  date_format VARCHAR(10) NOT NULL DEFAULT 'd/m/Y',
  theme VARCHAR(5) NOT NULL DEFAULT 'light'
);
CREATE TABLE IF NOT EXISTS categories (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(60) NOT NULL,
  type VARCHAR(7) NOT NULL CHECK (type IN ('income','expense')),
  icon VARCHAR(40) NOT NULL DEFAULT 'ellipsis',
  color CHAR(7) NOT NULL DEFAULT '#64748B',
  created_at TEXT NOT NULL DEFAULT ${NOW_WIB},
  UNIQUE (user_id, type, name)
);
CREATE TABLE IF NOT EXISTS wallets (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  type VARCHAR(7) NOT NULL DEFAULT 'cash' CHECK (type IN ('cash','bank','ewallet')),
  initial_balance BIGINT NOT NULL DEFAULT 0,
  description VARCHAR(255),
  is_active SMALLINT NOT NULL DEFAULT 1,
  interest_enabled SMALLINT NOT NULL DEFAULT 0,
  interest_rate DOUBLE PRECISION NOT NULL DEFAULT 0,
  interest_tax DOUBLE PRECISION NOT NULL DEFAULT 20,
  interest_tax_threshold BIGINT NOT NULL DEFAULT 750000000,
  interest_last_date TEXT,
  created_at TEXT NOT NULL DEFAULT ${NOW_WIB}
);
CREATE TABLE IF NOT EXISTS transactions (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  wallet_id BIGINT NOT NULL REFERENCES wallets(id),
  category_id BIGINT NOT NULL REFERENCES categories(id),
  type VARCHAR(7) NOT NULL CHECK (type IN ('income','expense')),
  amount BIGINT NOT NULL,
  transaction_date TEXT NOT NULL,
  note VARCHAR(255),
  source VARCHAR(8) NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','interest')),
  created_at TEXT NOT NULL DEFAULT ${NOW_WIB}
);
CREATE INDEX IF NOT EXISTS idx_tx_user_date ON transactions (user_id, transaction_date);
CREATE INDEX IF NOT EXISTS idx_tx_wallet ON transactions (wallet_id);
CREATE INDEX IF NOT EXISTS idx_tx_category ON transactions (category_id);
CREATE TABLE IF NOT EXISTS transfers (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  from_wallet_id BIGINT NOT NULL REFERENCES wallets(id),
  to_wallet_id BIGINT NOT NULL REFERENCES wallets(id),
  amount BIGINT NOT NULL,
  transfer_date TEXT NOT NULL,
  note VARCHAR(255),
  created_at TEXT NOT NULL DEFAULT ${NOW_WIB}
);
CREATE INDEX IF NOT EXISTS idx_tr_user_date ON transfers (user_id, transfer_date);
CREATE INDEX IF NOT EXISTS idx_tr_from ON transfers (from_wallet_id);
CREATE INDEX IF NOT EXISTS idx_tr_to ON transfers (to_wallet_id);
CREATE TABLE IF NOT EXISTS budgets (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id BIGINT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  period_year INTEGER NOT NULL,
  period_month INTEGER NOT NULL,
  amount BIGINT NOT NULL,
  created_at TEXT NOT NULL DEFAULT ${NOW_WIB},
  UNIQUE (user_id, category_id, period_year, period_month)
);
CREATE TABLE IF NOT EXISTS savings_goals (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  target_amount BIGINT NOT NULL,
  deadline TEXT,
  description VARCHAR(255),
  status VARCHAR(9) NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed','cancelled')),
  created_at TEXT NOT NULL DEFAULT ${NOW_WIB}
);
CREATE TABLE IF NOT EXISTS goal_contributions (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  goal_id BIGINT NOT NULL REFERENCES savings_goals(id) ON DELETE CASCADE,
  type VARCHAR(8) NOT NULL DEFAULT 'deposit' CHECK (type IN ('deposit','withdraw')),
  amount BIGINT NOT NULL,
  contribution_date TEXT NOT NULL,
  note VARCHAR(255),
  created_at TEXT NOT NULL DEFAULT ${NOW_WIB}
);
`;

/* =====================================================================
 *  DATABASE
 * ===================================================================== */

let _db = null;
let _ready = null;

function openDb() {
  if (_db) return _db;
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL || '';
  if (url) {
    const pg = require('pg');
    pg.types.setTypeParser(20, (v) => Number(v));
    pg.types.setTypeParser(1700, (v) => Number(v));
    const local = /@(localhost|127\.0\.0\.1)/.test(url);
    const pool = new pg.Pool({
      connectionString: url,
      max: 3,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 15000,
      ssl: /sslmode=/.test(url) || local ? undefined : true,
    });
    _db = {
      query: (t, p) => pool.query(t, p),
      exec: (s) => pool.query(s),
      connect: () => pool.connect(),
    };
  } else {
    // Mode lokal tanpa DATABASE_URL: database Postgres di memori/folder (hanya untuk uji coba).
    const { PGlite } = require('@electric-sql/pglite');
    const lite = new PGlite(process.env.PGLITE_DIR || 'memory://', { parsers: { 20: (v) => Number(v), 1700: (v) => Number(v) } });
    const query = async (t, p) => {
      const r = await lite.query(t, p || []);
      return { rows: r.rows, rowCount: r.affectedRows != null ? r.affectedRows : r.rows.length };
    };
    _db = {
      query,
      exec: async (s) => { await lite.exec(s); },
      connect: async () => ({ query, release() {} }),
      lite,
    };
  }
  return _db;
}

/** Pastikan tabel ada (dijalankan sekali per instance). */
function ensureReady() {
  if (!_ready) {
    _ready = (async () => {
      const db = openDb();
      const r = await db.query("SELECT to_regclass('public.goal_contributions') AS t");
      if (!r.rows[0] || !r.rows[0].t) {
        await db.exec(SCHEMA_SQL);
      }
    })().catch((e) => { _ready = null; throw e; });
  }
  return _ready;
}

/** Ubah placeholder "?" menjadi $1, $2, ... */
function toPg(sql) {
  let i = 0;
  return sql.replace(/\?/g, () => '$' + (++i));
}

function makeQ(run) {
  const q = async (sql, params = []) => run(toPg(sql), params);
  const all = async (sql, params = []) => (await q(sql, params)).rows;
  const one = async (sql, params = []) => (await q(sql, params)).rows[0] || null;
  const val = async (sql, params = []) => {
    const row = (await q(sql, params)).rows[0];
    if (!row) return null;
    const v = Object.values(row)[0];
    return v === undefined ? null : v;
  };
  const insert = async (sql, params = []) => {
    const r = await q(sql + ' RETURNING id', params);
    return Number(r.rows[0].id);
  };
  return { q, all, one, val, insert };
}

const base = makeQ(async (t, p) => { await ensureReady(); return openDb().query(t, p); });
const q = base.q;
const q_all = base.all;
const q_one = base.one;
const q_val = base.val;
const q_insert = base.insert;

/** Jalankan fungsi dalam satu transaksi. fn menerima {q, all, one, val, insert}. */
async function tx(fn) {
  await ensureReady();
  const client = await openDb().connect();
  const T = makeQ((t, p) => client.query(t, p));
  try {
    await client.query('BEGIN');
    const out = await fn(T);
    await client.query('COMMIT');
    return out;
  } catch (e) {
    try { await client.query('ROLLBACK'); } catch (_) { /* abaikan */ }
    throw e;
  } finally {
    client.release();
  }
}

/* =====================================================================
 *  ALIRAN: REDIRECT, FLASH, SESI (cookie bertanda tangan)
 * ===================================================================== */

class Redirect extends Error {
  constructor(to, status = 303) {
    super('redirect');
    this.to = to;
    this.status = status;
  }
}
function redirect(to) { throw new Redirect(to); }

function secretKey() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
  return crypto.createHash('sha256').update('finora:' + (url || 'dev-only-secret')).digest('hex');
}
function hmac(s) { return crypto.createHmac('sha256', secretKey()).update(s).digest('base64url'); }

function encodeSession(obj) {
  const p = Buffer.from(JSON.stringify(obj)).toString('base64url');
  return p + '.' + hmac(p);
}
function decodeSession(v) {
  try {
    const [p, sig] = String(v || '').split('.');
    if (!p || !sig) return {};
    const want = Buffer.from(hmac(p));
    const got = Buffer.from(sig);
    if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return {};
    const o = JSON.parse(Buffer.from(p, 'base64url').toString('utf8'));
    return o && typeof o === 'object' ? o : {};
  } catch (_) { return {}; }
}
function parseCookies(h) {
  const out = {};
  String(h || '').split(';').forEach((kv) => {
    const i = kv.indexOf('=');
    if (i > 0) out[kv.slice(0, i).trim()] = decodeURIComponent(kv.slice(i + 1).trim());
  });
  return out;
}

const sess = () => ctx().sess;

function flash(type, msg) {
  const s = sess();
  s.flash = (s.flash || []).concat([{ type, msg: String(msg).slice(0, 300) }]).slice(-6);
}
function take_flashes() {
  const s = sess();
  const f = Array.isArray(s.flash) ? s.flash : [];
  delete s.flash;
  return f;
}
function remember_form(modalId, body) {
  const old = {};
  Object.keys(body || {}).forEach((k) => {
    if (typeof body[k] === 'string' && !/password/i.test(k) && k !== 'csrf_token' && k !== 'return') {
      old[k] = body[k].slice(0, 300);
    }
  });
  sess().old = old;
  sess().reopen = modalId;
}
function fail(message, back, modal = null) {
  flash('danger', message);
  if (modal !== null) remember_form(modal, ctx().body);
  redirect(back);
}
function csrf_token() {
  const s = sess();
  if (!s.csrf || typeof s.csrf !== 'string') s.csrf = crypto.randomBytes(32).toString('hex');
  return s.csrf;
}
function csrf_field() { return '<input type="hidden" name="csrf_token" value="' + e(csrf_token()) + '">'; }
function verify_csrf(back = null) {
  back = back || url('dashboard');
  const t = ctx().body.csrf_token || '';
  const s = sess().csrf;
  if (typeof t !== 'string' || !s || t.length !== s.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(t))) {
    flash('danger', 'Sesi formulir kedaluwarsa. Silakan ulangi.');
    redirect(back);
  }
}
function require_post() {
  if (ctx().method !== 'POST') redirect(url('dashboard'));
}

/* =====================================================================
 *  STRING, URL
 * ===================================================================== */

function e(v) {
  return String(v === null || v === undefined ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}
function clean_text(value, max = 255) {
  let s = typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
  s = s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
  return Array.from(s).slice(0, max).join('');
}
function str_length(s) { return Array.from(s).length; }
function mb_substr_safe(s, start, len) { return Array.from(s).slice(start, start + len).join(''); }

function qs(params) {
  const u = new URLSearchParams();
  Object.keys(params).forEach((k) => {
    const v = params[k];
    if (v !== null && v !== undefined && v !== '') u.append(k, String(v));
  });
  return u.toString();
}
const base_path = () => '/';
function url(page = 'dashboard', params = {}) {
  return '/index.php?' + qs(Object.assign({ page }, params));
}
const action_url = (name) => '/actions/' + name + '.php';
function asset(p) {
  return '/assets/' + String(p).replace(/^\/+/, '') + '?v=' + e(process.env.VERCEL_GIT_COMMIT_SHA ? process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7) : APP.version);
}
function current_url() { return ctx().currentUrl || '/index.php'; }
function safe_return(fallback) {
  const b = ctx().body;
  const r = (b && b.return) || ctx().query.return || '';
  if (typeof r === 'string' && r !== '' && !/[\r\n\\]/.test(r) && r.indexOf('//') === -1 && r.indexOf('/index.php') === 0) return r;
  return fallback;
}
function return_field() { return '<input type="hidden" name="return" value="' + e(current_url()) + '">'; }
function input_int(src, key, def = 0) {
  const v = src ? src[key] : null;
  if (typeof v === 'string' && /^\d{1,15}$/.test(v)) return parseInt(v, 10);
  if (Number.isInteger(v)) return v;
  return def;
}
function input_str(src, key, def = '') {
  const v = src ? src[key] : undefined;
  return typeof v === 'string' ? v.trim() : (typeof v === 'number' ? String(v) : def);
}

/* =====================================================================
 *  UANG (seluruh perhitungan dalam sen / bilangan bulat)
 * ===================================================================== */

/** Pembagian bulat (memotong ke nol, seperti intdiv PHP) - aman untuk angka besar. */
function idiv(a, b) { return Number(BigInt(Math.trunc(a)) / BigInt(Math.trunc(b))); }
const db_to_cents = (v) => (v === null || v === undefined || v === '' ? 0 : Math.round(Number(v)));
const cents_to_db = (c) => c;

/** "1.250.000" / "1250000,50" -> sen. null jika tidak valid. */
function parse_money_input(raw) {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;
  raw = String(raw).trim();
  if (raw === '' || raw.indexOf('-') !== -1) return null;
  let s = raw.replace(/[^0-9.,]/g, '');
  if (s === '') return null;
  if (s.indexOf(',') !== -1) {
    if (!/^(\d{1,3}(\.\d{3})*|\d+),\d{1,2}$/.test(s)) return null;
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  } else if (!/^\d+(\.\d{1,2})?$/.test(s)) {
    return null;
  }
  const parts = s.split('.');
  let int = parts[0].replace(/^0+/, '');
  if (int === '') int = '0';
  if (int.length > 13) return null;
  const dec = (parts[1] || '').slice(0, 2).padEnd(2, '0');
  return parseInt(int, 10) * 100 + parseInt(dec, 10);
}

function group_digits(digits, sep) {
  let out = '';
  const len = digits.length;
  for (let i = 0; i < len; i++) {
    if (i > 0 && (len - i) % 3 === 0) out += sep;
    out += digits[i];
  }
  return out;
}
function format_cents(cents, signed = false, currency = null) {
  cents = Math.round(Number(cents) || 0);
  const code = currency || settings().currency || 'IDR';
  const cfg = FIN_CURRENCIES[code] || FIN_CURRENCIES.IDR;
  const neg = cents < 0;
  const abs = Math.abs(cents);
  const int = group_digits(String(Math.floor(abs / 100)), cfg.thousand);
  const dec = abs % 100;
  let str = cfg.symbol + int;
  if (cfg.always_decimals || dec !== 0) str += cfg.decimal + String(dec).padStart(2, '0');
  if (neg) return '-' + str;
  return (signed && cents > 0 ? '+' : '') + str;
}
const money = (dbValue, signed = false) => format_cents(db_to_cents(dbValue), signed);
function money_input(dbValue) {
  const c = Math.abs(db_to_cents(dbValue));
  if (c === 0) return '';
  let s = group_digits(String(Math.floor(c / 100)), '.');
  if (c % 100 !== 0) s += ',' + String(c % 100).padStart(2, '0');
  return s;
}
function currency_symbol() {
  const cfg = FIN_CURRENCIES[settings().currency] || FIN_CURRENCIES.IDR;
  return cfg.symbol.trim();
}
/** Persentase (1 desimal) tanpa float pada uang. */
function percent_of(part, whole) {
  if (whole <= 0) return 0;
  const sign = part < 0 ? -1 : 1;
  const tenths = Number((BigInt(Math.abs(part)) * 2000n + BigInt(whole)) / (2n * BigInt(whole)));
  return (sign * tenths) / 10;
}
const dotComma = (n) => String(n).replace('.', ',');

/* =====================================================================
 *  TANGGAL (zona waktu WIB / Asia/Jakarta)
 * ===================================================================== */

const pad2 = (n) => String(n).padStart(2, '0');
function nowJ() { return new Date(Date.now() + 7 * 3600 * 1000); }
function ymdOf(d) { return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate()); }
function parseYmd(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
}
const today = () => ymdOf(nowJ());
const curYear = () => nowJ().getUTCFullYear();
const curMonth = () => nowJ().getUTCMonth() + 1;
const curHour = () => nowJ().getUTCHours();
const curHM = () => pad2(nowJ().getUTCHours()) + ':' + pad2(nowJ().getUTCMinutes());
function addDays(ymd, n) { const d = parseYmd(ymd); d.setUTCDate(d.getUTCDate() + n); return ymdOf(d); }
function addMonths(ymd, n) { const d = parseYmd(ymd); d.setUTCMonth(d.getUTCMonth() + n, 1); return ymdOf(d); }
function daysBetween(a, b) { return Math.round((parseYmd(b) - parseYmd(a)) / 86400000); }
function dowIso(ymd) { const w = parseYmd(ymd).getUTCDay(); return w === 0 ? 7 : w; }
function dowNum(ymd) { return parseYmd(ymd).getUTCDay(); }
function ymdParts(ymd) { const d = parseYmd(ymd); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]; }
function valid_date(s) {
  const m = typeof s === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(s) : null;
  if (!m) return false;
  const y = +m[1]; const mo = +m[2]; const d = +m[3];
  if (y < 1970 || y > 2100) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}
function fmt_date(ymd, format = null) {
  if (!ymd) return '-';
  const s = String(ymd).slice(0, 10);
  if (!valid_date(s) && !/^\d{4}-\d{2}-\d{2}$/.test(s)) return '-';
  const [y, m, d] = ymdParts(s);
  format = format || settings().date_format || 'd/m/Y';
  switch (format) {
    case 'd M Y': return pad2(d) + ' ' + FIN_MONTHS_SHORT[m] + ' ' + y;
    case 'j F Y': return d + ' ' + FIN_MONTHS[m] + ' ' + y;
    case 'd-m-Y': return pad2(d) + '-' + pad2(m) + '-' + y;
    case 'Y-m-d': return y + '-' + pad2(m) + '-' + pad2(d);
    default: return pad2(d) + '/' + pad2(m) + '/' + y;
  }
}
function short_date(ymd) { const [, m, d] = ymdParts(ymd); return d + ' ' + FIN_MONTHS_SHORT[m]; }
const month_label = (y, m) => (FIN_MONTHS[m] || '') + ' ' + y;
function month_range(y, m) {
  const start = y + '-' + pad2(m) + '-01';
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return [start, y + '-' + pad2(m) + '-' + pad2(last)];
}
function clamp_year(y) { y = parseInt(y, 10); return y >= 2000 && y <= 2100 ? y : curYear(); }
function clamp_month(m) { m = parseInt(m, 10); return m >= 1 && m <= 12 ? m : curMonth(); }

/* =====================================================================
 *  PENGATURAN PENGGUNA
 * ===================================================================== */

const DEFAULT_SETTINGS = { currency: 'IDR', date_format: 'd/m/Y', theme: 'light' };
function settings() { return (ctx() && ctx().settings) || DEFAULT_SETTINGS; }
async function loadSettings(refresh = false) {
  const c = ctx();
  if (c.settings && !refresh) return c.settings;
  const uid = c.sess.uid;
  if (!uid) { c.settings = DEFAULT_SETTINGS; return c.settings; }
  let row = await q_one('SELECT currency, date_format, theme FROM settings WHERE user_id = ?', [uid]);
  if (!row) {
    await q('INSERT INTO settings (user_id) VALUES (?) ON CONFLICT (user_id) DO NOTHING', [uid]);
    row = DEFAULT_SETTINGS;
  }
  c.settings = Object.assign({}, DEFAULT_SETTINGS, row);
  return c.settings;
}

/* =====================================================================
 *  AUTENTIKASI
 * ===================================================================== */

const uid = () => (ctx().sess.uid ? Number(ctx().sess.uid) : 0);
const pvOf = (hash) => crypto.createHash('sha256').update(String(hash)).digest('hex').slice(0, 10);

async function users_count() { return Number(await q_val('SELECT COUNT(*) FROM users')); }

async function current_user() {
  const c = ctx();
  if (c.user !== undefined) return c.user;
  c.user = null;
  const s = c.sess;
  if (s.uid) {
    const row = await q_one('SELECT id, name, email, created_at, last_login_at, password_hash FROM users WHERE id = ?', [Number(s.uid)]);
    if (row && (!s.pv || s.pv === pvOf(row.password_hash))) {
      c.user = row;
    } else {
      Object.keys(s).forEach((k) => { if (k !== 'flash') delete s[k]; });
    }
  }
  return c.user;
}
async function require_login() {
  const u = await current_user();
  if (u) { await loadSettings(); return u; }
  if ((await users_count()) === 0) redirect('/register.php');
  redirect('/login.php');
  return null;
}
async function login_user(user) {
  const s = sess();
  const now = Date.now();
  const row = await q_one('SELECT password_hash FROM users WHERE id = ?', [Number(user.id)]);
  s.uid = Number(user.id);
  s.pv = pvOf(row ? row.password_hash : '');
  s.last_seen = Math.floor(now / 1000);
  s.csrf = crypto.randomBytes(32).toString('hex');
  await q('UPDATE users SET failed_logins = 0, locked_until = NULL, last_login_at = ' + NOW_WIB + ' WHERE id = ?', [Number(user.id)]);
  ctx().user = undefined;
}
function logout_user() {
  const s = sess();
  Object.keys(s).forEach((k) => delete s[k]);
  ctx().user = undefined;
  ctx().settings = null;
}

/* =====================================================================
 *  DOMPET & SALDO
 *  Saldo = saldo awal + pemasukan - pengeluaran + transfer masuk - transfer keluar
 * ===================================================================== */

const wallet_balance_sql = () => `(w.initial_balance
    + COALESCE((SELECT SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE -t.amount END) FROM transactions t WHERE t.wallet_id = w.id), 0)
    + COALESCE((SELECT SUM(ti.amount) FROM transfers ti WHERE ti.to_wallet_id = w.id), 0)
    - COALESCE((SELECT SUM(tf.amount) FROM transfers tf WHERE tf.from_wallet_id = w.id), 0))`;

async function wallets_with_balance(uid, activeOnly = false, db = base) {
  const sql = 'SELECT w.*, ' + wallet_balance_sql() + ' AS balance FROM wallets w WHERE w.user_id = ?'
    + (activeOnly ? ' AND w.is_active = 1' : '') + ' ORDER BY w.is_active DESC, w.name ASC';
  return db.all(sql, [uid]);
}
async function wallet_balance_cents(uid, walletId, db = base) {
  const v = await db.val('SELECT ' + wallet_balance_sql() + ' FROM wallets w WHERE w.id = ? AND w.user_id = ?', [walletId, uid]);
  return v === null ? null : db_to_cents(v);
}
async function find_wallet(uid, id, db = base) {
  return id > 0 ? db.one('SELECT * FROM wallets WHERE id = ? AND user_id = ?', [id, uid]) : null;
}
async function find_category(uid, id) {
  return id > 0 ? q_one('SELECT * FROM categories WHERE id = ? AND user_id = ?', [id, uid]) : null;
}
async function period_totals(uid, from, to) {
  const row = await q_one(
    `SELECT COALESCE(SUM(CASE WHEN type = 'income' THEN amount END), 0) AS income,
            COALESCE(SUM(CASE WHEN type = 'expense' THEN amount END), 0) AS expense,
            COUNT(*) AS cnt
     FROM transactions WHERE user_id = ? AND transaction_date BETWEEN ? AND ?`, [uid, from, to]);
  return { income: db_to_cents(row.income), expense: db_to_cents(row.expense), count: Number(row.cnt) };
}
async function expense_by_category(uid, from, to) {
  return q_all(
    `SELECT c.id, c.name, c.color, c.icon, SUM(t.amount) AS total
     FROM transactions t JOIN categories c ON c.id = t.category_id
     WHERE t.user_id = ? AND t.type = 'expense' AND t.transaction_date BETWEEN ? AND ?
     GROUP BY c.id, c.name, c.color, c.icon ORDER BY total DESC`, [uid, from, to]);
}
async function monthly_series(uid, endYear, endMonth, count) {
  const endStart = endYear + '-' + pad2(endMonth) + '-01';
  const startStart = addMonths(endStart, -(count - 1));
  const from = startStart;
  const to = month_range(endYear, endMonth)[1];
  const rows = await q_all(
    `SELECT substr(transaction_date, 1, 7) AS ym,
            COALESCE(SUM(CASE WHEN type = 'income' THEN amount END), 0) AS income,
            COALESCE(SUM(CASE WHEN type = 'expense' THEN amount END), 0) AS expense
     FROM transactions WHERE user_id = ? AND transaction_date BETWEEN ? AND ?
     GROUP BY substr(transaction_date, 1, 7)`, [uid, from, to]);
  const map = {};
  rows.forEach((r) => { map[r.ym] = r; });
  const out = [];
  for (let i = 0; i < count; i++) {
    const d = addMonths(startStart, i);
    const [y, m] = ymdParts(d);
    const ym = y + '-' + pad2(m);
    out.push({
      ym, year: y, month: m,
      label: FIN_MONTHS_SHORT[m] + ' ' + pad2(y % 100),
      income: db_to_cents(map[ym] ? map[ym].income : 0),
      expense: db_to_cents(map[ym] ? map[ym].expense : 0),
    });
  }
  return out;
}
async function budgets_for_month(uid, year, month) {
  const [from, to] = month_range(year, month);
  const rows = await q_all(
    `SELECT b.*, c.name AS category_name, c.icon, c.color,
            COALESCE((SELECT SUM(t.amount) FROM transactions t
                      WHERE t.user_id = b.user_id AND t.category_id = b.category_id AND t.type = 'expense'
                        AND t.transaction_date BETWEEN ? AND ?), 0) AS spent
     FROM budgets b JOIN categories c ON c.id = b.category_id
     WHERE b.user_id = ? AND b.period_year = ? AND b.period_month = ?
     ORDER BY c.name`, [from, to, uid, year, month]);
  rows.forEach((r) => {
    const amount = db_to_cents(r.amount);
    const spent = db_to_cents(r.spent);
    r.amount_c = amount;
    r.spent_c = spent;
    r.remaining_c = amount - spent;
    r.pct = percent_of(spent, amount);
    r.level = r.pct >= 100 ? 'over' : (r.pct >= 80 ? 'warn' : 'ok');
  });
  return rows;
}
async function savings_with_progress(uid, status = null) {
  let sql = `SELECT g.*,
              COALESCE((SELECT SUM(CASE WHEN gc.type = 'deposit' THEN gc.amount ELSE -gc.amount END)
                        FROM goal_contributions gc WHERE gc.goal_id = g.id), 0) AS collected
             FROM savings_goals g WHERE g.user_id = ?`;
  const params = [uid];
  if (status !== null) { sql += ' AND g.status = ?'; params.push(status); }
  sql += ` ORDER BY CASE g.status WHEN 'active' THEN 0 WHEN 'completed' THEN 1 ELSE 2 END,
           (g.deadline IS NULL), g.deadline, g.created_at DESC`;
  const rows = await q_all(sql, params);
  rows.forEach((r) => {
    r.target_c = db_to_cents(r.target_amount);
    r.collected_c = db_to_cents(r.collected);
    r.pct = percent_of(r.collected_c, r.target_c);
  });
  return rows;
}

/* =====================================================================
 *  TAMPILAN BANTU
 * ===================================================================== */

function icon(name, cls = '') {
  return '<svg class="lucide' + (cls !== '' ? ' ' + e(cls) : '') + '" aria-hidden="true" focusable="false"><use href="#' + e(name) + '"></use></svg>';
}
const logo_svg = () => '<svg class="logo-svg" aria-hidden="true" focusable="false"><use href="#finora-logo" width="100%" height="100%"></use></svg>';
function cat_chip(ic, color, size = '') {
  color = /^#[0-9A-Fa-f]{6}$/.test(String(color || '')) ? color : '#64748B';
  return '<span class="cat-chip ' + e(size) + '" style="--c:' + e(color) + '">' + icon(ic || 'ellipsis') + '</span>';
}
const selected = (a, b) => (String(a) === String(b) ? ' selected' : '');
const checked = (c) => (c ? ' checked' : '');
const progress_level = (pct) => (pct >= 100 ? 'over' : (pct >= 80 ? 'warn' : 'ok'));
function empty_state(iconName, title, text, actionHtml = '') {
  return '<div class="empty-state"><div class="empty-icon">' + icon(iconName) + '</div><h3>' + e(title) + '</h3><p>' + e(text) + '</p>' + actionHtml + '</div>';
}
function json_attr(data) { return e(JSON.stringify(data)); }

function pagination(page, pages) {
  if (pages <= 1) return '';
  const params = Object.assign({}, ctx().query);
  const link = (p) => e('/index.php?' + qs(Object.assign({}, params, { p })));
  let html = '<nav class="pager" aria-label="Halaman">';
  html += page > 1
    ? '<a class="pager-btn" href="' + link(page - 1) + '" aria-label="Sebelumnya">' + icon('chevron-left') + '</a>'
    : '<span class="pager-btn disabled">' + icon('chevron-left') + '</span>';
  const start = Math.max(1, page - 2);
  const end = Math.min(pages, page + 2);
  if (start > 1) html += '<a class="pager-num" href="' + link(1) + '">1</a>' + (start > 2 ? '<span class="pager-gap">…</span>' : '');
  for (let i = start; i <= end; i++) {
    html += i === page ? '<span class="pager-num active">' + i + '</span>' : '<a class="pager-num" href="' + link(i) + '">' + i + '</a>';
  }
  if (end < pages) html += (end < pages - 1 ? '<span class="pager-gap">…</span>' : '') + '<a class="pager-num" href="' + link(pages) + '">' + pages + '</a>';
  html += page < pages
    ? '<a class="pager-btn" href="' + link(page + 1) + '" aria-label="Berikutnya">' + icon('chevron-right') + '</a>'
    : '<span class="pager-btn disabled">' + icon('chevron-right') + '</span>';
  return html + '</nav>';
}

async function tx_form_options(uid) {
  return {
    wallets: await wallets_with_balance(uid),
    categories: await q_all('SELECT id, name, type, icon, color FROM categories WHERE user_id = ? ORDER BY type, name', [uid]),
  };
}

/* =====================================================================
 *  VALIDASI FORM TRANSAKSI
 * ===================================================================== */

async function validate_transaction_input(uid, inp, currentWalletId = null) {
  const type = inp.type || '';
  if (!['income', 'expense'].includes(type)) throw new Error('Jenis transaksi tidak valid.');
  const amount = parse_money_input(inp.amount || '');
  if (amount === null || amount <= 0) throw new Error('Nominal harus berupa angka lebih dari 0.');
  const wallet = await find_wallet(uid, input_int(inp, 'wallet_id'));
  if (!wallet) throw new Error('Pilih dompet yang valid.');
  if (!wallet.is_active && Number(wallet.id) !== Number(currentWalletId)) throw new Error('Dompet "' + wallet.name + '" sedang nonaktif.');
  const cat = await find_category(uid, input_int(inp, 'category_id'));
  if (!cat) throw new Error('Pilih kategori yang valid.');
  if (cat.type !== type) throw new Error('Kategori tidak sesuai dengan jenis transaksi.');
  const date = String(inp.transaction_date || '');
  if (!valid_date(date)) throw new Error('Tanggal transaksi tidak valid.');
  const note = clean_text(inp.note || '', 255);
  return { type, amount, wallet_id: Number(wallet.id), category_id: Number(cat.id), date, note: note === '' ? null : note };
}

/* =====================================================================
 *  BUNGA HARIAN OTOMATIS (seperti SeaBank / Neo Bank)
 *  - Bunga = saldo akhir hari x (bunga % p.a. / 365)
 *  - Pajak dipotong bila saldo di atas batas
 *  - Dikreditkan keesokan harinya sebagai pemasukan "Bunga" (majemuk)
 *  - Tanpa cron: hari yang terlewat dihitung saat aplikasi dibuka
 * ===================================================================== */

function decimal_scaled(value, places) {
  const s = String(value).trim().replace(/^\+/, '');
  const parts = s.split('.');
  const dec = (parts[1] || '').padEnd(places, '0').slice(0, places);
  return parseInt(parts[0] || '0', 10) * Math.pow(10, places) + parseInt(dec || '0', 10);
}
/** Input persen pengguna ("4,25" / "4.25") -> angka, atau null bila tidak valid. */
function parse_percent_input(raw, max = 100) {
  const s = String(raw === undefined || raw === null ? '' : raw).trim().replace(',', '.');
  if (!/^\d{1,3}(\.\d{1,3})?$/.test(s)) return null;
  const scaled = decimal_scaled(s, 3);
  if (scaled > Math.floor(max * 1000)) return null;
  return scaled / 1000;
}
function fmt_percent(value) {
  const s = String(Number(Number(value).toFixed(3)));
  return s.replace('.', ',') || '0';
}
function daily_interest(balanceCents, ratePercent, taxPercent, thresholdCents) {
  if (balanceCents <= 0) return { gross: 0, tax: 0, net: 0 };
  const rate = decimal_scaled(ratePercent, 3);
  const d = 365 * 100 * 1000;
  let gross = idiv(balanceCents, d) * rate + idiv((balanceCents % d) * rate, d);
  gross = idiv(gross, 100) * 100;
  let tax = 0;
  if (balanceCents > thresholdCents) tax = idiv(idiv(gross * decimal_scaled(taxPercent, 2), 10000), 100) * 100;
  return { gross, tax, net: gross - tax };
}
async function interest_category_id(uid) {
  const id = await q_val("SELECT id FROM categories WHERE user_id = ? AND type = 'income' AND name = 'Bunga'", [uid]);
  if (id) return Number(id);
  return q_insert("INSERT INTO categories (user_id, name, type, icon, color) VALUES (?, 'Bunga', 'income', 'percent', '#14B8A6')", [uid]);
}
async function accrue_interest(uid) {
  const yesterday = addDays(today(), -1);
  const due = await q_all('SELECT id FROM wallets WHERE user_id = ? AND interest_enabled = 1 AND (interest_last_date IS NULL OR interest_last_date < ?)', [uid, yesterday]);
  if (!due.length) return [];
  const catId = await interest_category_id(uid);
  const result = [];
  for (const row of due) {
    try {
      await tx(async (T) => {
        const w = await T.one('SELECT * FROM wallets WHERE id = ? AND user_id = ? FOR UPDATE', [row.id, uid]);
        if (!w || !w.interest_enabled) return;
        const last = w.interest_last_date;
        if (!last || !w.is_active) {
          // Baru diaktifkan / dompet nonaktif: mulai hitung dari hari ini, tanpa backfill.
          await T.q('UPDATE wallets SET interest_last_date = ? WHERE id = ?', [yesterday, w.id]);
          return;
        }
        if (last >= yesterday) return;
        let start = addDays(last, 1);
        if (daysBetween(start, yesterday) > 400) start = addDays(yesterday, -400);
        const wid = Number(w.id);
        let bal = db_to_cents(await T.val(
          `SELECT w.initial_balance
             + COALESCE((SELECT SUM(CASE WHEN type = 'income' THEN amount ELSE -amount END) FROM transactions WHERE wallet_id = w.id AND transaction_date < ?), 0)
             + COALESCE((SELECT SUM(amount) FROM transfers WHERE to_wallet_id = w.id AND transfer_date < ?), 0)
             - COALESCE((SELECT SUM(amount) FROM transfers WHERE from_wallet_id = w.id AND transfer_date < ?), 0)
           FROM wallets w WHERE w.id = ?`, [start, start, start, wid]));
        const mut = {};
        const muts = await T.all(
          `SELECT d, SUM(v) AS v FROM (
              SELECT transaction_date AS d, CASE WHEN type = 'income' THEN amount ELSE -amount END AS v FROM transactions WHERE wallet_id = ? AND transaction_date BETWEEN ? AND ?
              UNION ALL SELECT transfer_date, amount FROM transfers WHERE to_wallet_id = ? AND transfer_date BETWEEN ? AND ?
              UNION ALL SELECT transfer_date, -amount FROM transfers WHERE from_wallet_id = ? AND transfer_date BETWEEN ? AND ?
           ) x GROUP BY d`, [wid, start, yesterday, wid, start, yesterday, wid, start, yesterday]);
        muts.forEach((m) => { mut[m.d] = db_to_cents(m.v); });
        const threshold = db_to_cents(w.interest_tax_threshold);
        let pending = 0;
        let total = 0;
        let days = 0;
        const rows = [];
        for (let day = start; day <= yesterday; day = addDays(day, 1)) {
          bal += pending + (mut[day] || 0);
          pending = 0;
          const i = daily_interest(bal, w.interest_rate, w.interest_tax, threshold);
          if (i.net > 0) {
            const note = 'Bunga ' + short_date(day) + ' · ' + fmt_percent(w.interest_rate) + '% p.a.'
              + (i.tax > 0 ? ' (pajak ' + fmt_percent(w.interest_tax) + '%)' : '');
            rows.push([uid, wid, catId, i.net, addDays(day, 1), note]);
            pending = i.net;
            total += i.net;
            days++;
          }
        }
        for (let k = 0; k < rows.length; k += 100) {
          const chunk = rows.slice(k, k + 100);
          const ph = chunk.map(() => "(?, ?, ?, 'income', ?, ?, ?, 'interest')").join(', ');
          await T.q('INSERT INTO transactions (user_id, wallet_id, category_id, type, amount, transaction_date, note, source) VALUES ' + ph, [].concat(...chunk));
        }
        await T.q('UPDATE wallets SET interest_last_date = ? WHERE id = ?', [yesterday, wid]);
        if (total > 0) result.push({ wallet: w.name, total, days });
      });
    } catch (ex) {
      console.error('FINORA interest:', ex.message);
    }
  }
  return result;
}

module.exports = {
  als, ctx, APP, FIN_BOOT_JS, FIN_CURRENCIES, FIN_DATE_FORMATS, FIN_MONTHS, FIN_MONTHS_SHORT, FIN_DAYS_SHORT,
  FIN_WALLET_TYPES, FIN_CATEGORY_ICONS, FIN_COLORS, FIN_DEFAULT_CATEGORIES, FIN_PAGES, SCHEMA_SQL, NOW_WIB,
  openDb, ensureReady, q, q_all, q_one, q_val, q_insert, tx, makeQ,
  Redirect, redirect, flash, take_flashes, fail, csrf_token, csrf_field, verify_csrf, require_post,
  encodeSession, decodeSession, parseCookies, sess,
  e, clean_text, str_length, mb_substr_safe, qs, base_path, url, action_url, asset, current_url, safe_return, return_field,
  input_int, input_str, idiv, db_to_cents, cents_to_db, parse_money_input, format_cents, money, money_input, currency_symbol,
  percent_of, dotComma,
  pad2, nowJ, ymdOf, parseYmd, today, curYear, curMonth, curHour, curHM, addDays, addMonths, daysBetween, dowIso, dowNum, ymdParts,
  valid_date, fmt_date, short_date, month_label, month_range, clamp_year, clamp_month,
  settings, loadSettings, uid, users_count, current_user, require_login, login_user, logout_user,
  wallets_with_balance, wallet_balance_cents, find_wallet, find_category, period_totals, expense_by_category, monthly_series,
  budgets_for_month, savings_with_progress,
  icon, logo_svg, cat_chip, selected, checked, progress_level, empty_state, json_attr, pagination, tx_form_options,
  validate_transaction_input, decimal_scaled, parse_percent_input, fmt_percent, daily_interest, accrue_interest, pvOf,
};
