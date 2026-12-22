'use strict';
/**
 * FINORA - tampilan: kerangka halaman (header, sidebar, navbar, footer) dan
 * seluruh halaman (dashboard, transaksi, dompet, transfer, anggaran, tabungan,
 * kategori, laporan, pengaturan, masuk, setup).
 * HTML & kelas CSS identik dengan versi PHP agar assets/css/style.css dan
 * assets/js/app.js dipakai apa adanya.
 */
const K = require('./core');
const {
  ctx, APP, FIN_BOOT_JS, FIN_CURRENCIES, FIN_DATE_FORMATS, FIN_MONTHS, FIN_MONTHS_SHORT, FIN_DAYS_SHORT, FIN_WALLET_TYPES,
  FIN_CATEGORY_ICONS, FIN_COLORS, FIN_PAGES,
  q, q_all, q_one, q_val,
  take_flashes, csrf_field, e, qs, url, action_url, asset, return_field, input_int, input_str,
  db_to_cents, format_cents, money, money_input, currency_symbol, percent_of, idiv, dotComma,
  today, curYear, curMonth, curHour, curHM, addDays, addMonths, daysBetween, dowIso, dowNum, ymdParts, valid_date,
  fmt_date, short_date, month_label, month_range, clamp_year, clamp_month, mb_substr_safe,
  settings, uid, current_user,
  wallets_with_balance, period_totals, expense_by_category, monthly_series, budgets_for_month, savings_with_progress,
  icon, logo_svg, cat_chip, selected, checked, progress_level, empty_state, json_attr, pagination, tx_form_options, fmt_percent,
} = K;
const ICONS_SVG = require('./icons');

const BOOT_HASH = require('crypto').createHash('sha256').update(FIN_BOOT_JS).digest('base64');

const BAL_BTN = `<button type="button" class="bal-toggle" data-bal-toggle aria-label="Sembunyikan atau tampilkan saldo">${icon('eye', 'ic-sm bal-eye')}${icon('eye-off', 'ic-sm bal-eyeoff')}</button>`;
const CSP = "default-src 'self'; script-src 'self' https://cdn.jsdelivr.net 'sha256-" + BOOT_HASH + "'; "
  + "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://fonts.googleapis.com; "
  + "font-src 'self' https://fonts.gstatic.com https://cdn.jsdelivr.net; img-src 'self' data: blob:; "
  + "connect-src 'self' https://cdn.jsdelivr.net https://fonts.googleapis.com https://fonts.gstatic.com; "
  + "frame-ancestors 'none'; form-action 'self'; base-uri 'self'";

const range = (a, b, step = 1) => { const out = []; if (step > 0) for (let i = a; i <= b; i += step) out.push(i); else for (let i = a; i >= b; i += step) out.push(i); return out; };
const initialOf = (u) => (Array.from(String((u && u.name) || 'F').trim())[0] || 'F').toUpperCase();

/* =====================================================================
 *  KERANGKA HALAMAN
 * ===================================================================== */

/** Membungkus isi halaman dengan header/sidebar/navbar/footer. */
async function shell(o, body) {
  const c = ctx();
  const authLayout = !!o.authLayout;
  const pageTitle = o.pageTitle || 'FINORA';
  const pageKey = o.pageKey || '';
  const S = settings();
  const U = authLayout ? null : await current_user();
  const flashes = take_flashes();
  const oldInput = c.old || {};
  const reopenModal = c.reopen || '';
  const theme = S.theme === 'dark' ? 'dark' : 'light';

  let head = `<!DOCTYPE html>
<html lang="id" data-bs-theme="${e(theme)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${e(pageTitle)} · FINORA</title>
<meta name="description" content="FINORA - aplikasi pencatatan keuangan pribadi.">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="${theme === 'dark' ? '#070F1F' : '#0A1A33'}">
<meta name="color-scheme" content="light dark">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="FINORA">
<meta name="format-detection" content="telephone=no">
<link rel="icon" type="image/png" sizes="192x192" href="${e(asset('images/icon-192.png'))}">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" href="${e(asset('images/apple-touch-icon.png'))}">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" integrity="sha384-QWTKZyjpPEjISv5WaRU9OFeRpok6YctnYmDr5pNlyT2bRjXh0JMhjY6hW+ALEwIH" crossorigin="anonymous">
<link rel="stylesheet" href="${e(asset('css/style.css'))}">
<script>${FIN_BOOT_JS}</script>
</head>
<body class="${authLayout ? 'auth-body' : 'app-body'}"
      data-base="/"
      data-reopen="${e(reopenModal)}"
      data-old="${json_attr(oldInput)}"
      data-today="${e(today())}"
      data-currency="${e(S.currency)}">
${ICONS_SVG}
<div class="nav-progress" id="navProgress" aria-hidden="true"></div>
<div class="offline-bar" id="offlineBar" hidden>${icon('wifi-off')} Kamu sedang offline. Data tidak dapat diperbarui.</div>
`;
  if (authLayout) {
    head += '<main class="auth-shell">\n';
  } else {
    head += '<div class="app-shell">\n' + sidebar(U, pageKey) + '<div class="app-main">\n' + navbar(U, o, theme)
      + '<main class="app-content" id="main">\n';
  }
  return head + body + await footer(authLayout, pageKey, flashes);
}

function sidebar(U, pageKey) {
  const navGroups = {
    Utama: ['dashboard', 'transactions', 'wallets', 'transfers'],
    Rencana: ['budgets', 'savings', 'categories'],
    Analisis: ['reports', 'settings'],
  };
  const groups = Object.keys(navGroups).map((g) => `
      <div class="nav-group-label">${e(g)}</div>
      ${navGroups[g].map((k) => `<a class="nav-item${pageKey === k ? ' active' : ''}" href="${e(url(k))}"${pageKey === k ? ' aria-current="page"' : ''}>
          ${icon(FIN_PAGES[k][1])}<span>${e(FIN_PAGES[k][0])}</span>
        </a>`).join('\n      ')}`).join('');
  return `<aside class="sidebar offcanvas-lg offcanvas-start" tabindex="-1" id="sidebar" aria-label="Navigasi utama">
  <div class="sidebar-head">
    <a class="brand" href="${e(url('dashboard'))}">
      <span class="brand-mark" aria-hidden="true">${logo_svg()}</span>
      <span class="brand-text">FINORA<small>Personal Finance</small></span>
    </a>
    <button type="button" class="btn-icon d-lg-none" data-bs-dismiss="offcanvas" data-bs-target="#sidebar" aria-label="Tutup menu">${icon('x')}</button>
  </div>

  <nav class="sidebar-nav">${groups}
  </nav>

  <div class="sidebar-foot">
    <div class="user-card">
      <span class="avatar">${e(initialOf(U))}</span>
      <div class="user-meta"><strong>${e(U ? U.name : '')}</strong><small>${e(U ? U.email : '')}</small></div>
      <form method="post" action="/logout.php" data-confirm="Keluar dari FINORA?" data-confirm-ok="Keluar">
        ${csrf_field()}
        <button type="submit" class="btn-icon" aria-label="Keluar" title="Keluar">${icon('log-out')}</button>
      </form>
    </div>
  </div>
</aside>
`;
}

function navbar(U, o, theme) {
  return `<header class="topbar">
  <a class="topbar-brand d-lg-none" href="${e(url('dashboard'))}" aria-label="FINORA">
    <span class="brand-mark sm" aria-hidden="true">${logo_svg()}</span>
  </a>
  <div class="topbar-title">
    <h1>${e(o.pageTitle)}</h1>
    ${o.pageSubtitle ? `<p>${e(o.pageSubtitle)}</p>` : ''}
  </div>
  <div class="topbar-actions">
    <form method="post" action="${e(action_url('settings-store'))}" class="d-inline">
      ${csrf_field()}${return_field()}
      <input type="hidden" name="op" value="theme">
      <input type="hidden" name="theme" value="${theme === 'dark' ? 'light' : 'dark'}">
      <button type="submit" class="btn-icon" aria-label="Ganti tema" title="${theme === 'dark' ? 'Mode terang' : 'Mode gelap'}">
        ${icon(theme === 'dark' ? 'sun' : 'moon')}
      </button>
    </form>
    <button type="button" class="btn btn-primary btn-add d-none d-lg-inline-flex" data-tx-new>
      ${icon('plus')}<span>Transaksi</span>
    </button>
    <div class="dropdown d-none d-lg-block">
      <button class="avatar-btn" type="button" data-bs-toggle="dropdown" aria-expanded="false" aria-label="Menu akun">
        <span class="avatar">${e(initialOf(U))}</span>
      </button>
      <ul class="dropdown-menu dropdown-menu-end shadow-sm">
        <li class="dropdown-header">${e(U ? U.name : '')}<br><small>${e(U ? U.email : '')}</small></li>
        <li><a class="dropdown-item" href="${e(url('settings'))}">${icon('settings')} Pengaturan</a></li>
        <li><hr class="dropdown-divider"></li>
        <li>
          <form method="post" action="/logout.php" data-confirm="Keluar dari FINORA?" data-confirm-ok="Keluar">
            ${csrf_field()}
            <button class="dropdown-item text-danger" type="submit">${icon('log-out')} Keluar</button>
          </form>
        </li>
      </ul>
    </div>
  </div>
</header>
`;
}

async function footer(authLayout, pageKey, flashes) {
  let out = '';
  if (!authLayout) {
    const txOpt = await tx_form_options(uid());
    const activeWallets = txOpt.wallets.filter((w) => Number(w.is_active) === 1);
    out += `</main>
</div><!-- /.app-main -->
</div><!-- /.app-shell -->

<!-- Navigasi bawah (mobile) -->
<nav class="bottom-nav d-lg-none" aria-label="Navigasi cepat">
  <a href="${e(url('dashboard'))}" class="${pageKey === 'dashboard' ? 'active' : ''}">${icon('house')}<span>Beranda</span></a>
  <a href="${e(url('transactions'))}" class="${pageKey === 'transactions' ? 'active' : ''}">${icon('list')}<span>Transaksi</span></a>
  <button type="button" class="fab" data-tx-new aria-label="Tambah transaksi">${icon('plus')}</button>
  <a href="${e(url('wallets'))}" class="${pageKey === 'wallets' ? 'active' : ''}">${icon('wallet')}<span>Dompet</span></a>
  <button type="button" data-bs-toggle="offcanvas" data-bs-target="#sidebar" aria-controls="sidebar"
          class="${['transfers', 'budgets', 'savings', 'categories', 'reports', 'settings'].includes(pageKey) ? 'active' : ''}">
    ${icon('menu')}<span>Menu</span>
  </button>
</nav>

<!-- Modal transaksi (tambah & edit) -->
<div class="modal fade" id="txModal" tabindex="-1" aria-labelledby="txModalTitle" aria-hidden="true">
  <div class="modal-dialog modal-dialog-centered modal-fullscreen-sm-down">
    <form class="modal-content" id="txForm" method="post"
          action="${e(action_url('transaction-store'))}"
          data-store-url="${e(action_url('transaction-store'))}"
          data-update-url="${e(action_url('transaction-update'))}" novalidate>
      ${csrf_field()}${return_field()}
      <input type="hidden" name="id" value="">
      <div class="modal-header">
        <h2 class="modal-title" id="txModalTitle">Tambah Transaksi</h2>
        <button type="button" class="btn-icon" data-bs-dismiss="modal" aria-label="Tutup">${icon('x')}</button>
      </div>
      <div class="modal-body">
        ${!activeWallets.length || !txOpt.categories.length ? `<div class="alert alert-warning mb-3">
            Buat minimal satu <a href="${e(url('wallets'))}">dompet aktif</a> dan satu
            <a href="${e(url('categories'))}">kategori</a> sebelum mencatat transaksi.
          </div>` : ''}
        <div class="segmented mb-3" role="radiogroup" aria-label="Jenis transaksi">
          <input type="radio" class="btn-check" name="type" id="txTypeExpense" value="expense" checked>
          <label for="txTypeExpense" class="seg-expense">${icon('arrow-up-right')} Pengeluaran</label>
          <input type="radio" class="btn-check" name="type" id="txTypeIncome" value="income">
          <label for="txTypeIncome" class="seg-income">${icon('arrow-down-left')} Pemasukan</label>
        </div>

        <label class="form-label" for="txAmount">Nominal</label>
        <div class="amount-field mb-3">
          <span class="amount-prefix">${e(currency_symbol())}</span>
          <input type="text" class="form-control js-money" id="txAmount" name="amount" inputmode="decimal"
                 autocomplete="off" placeholder="0" required maxlength="22">
        </div>

        <div class="row g-3">
          <div class="col-12 col-sm-6">
            <label class="form-label" for="txCategory">Kategori</label>
            <select class="form-select" id="txCategory" name="category_id" required>
              <option value="">Pilih kategori</option>
              ${txOpt.categories.map((c) => `<option value="${Number(c.id)}" data-type="${e(c.type)}">${e(c.name)}</option>`).join('\n              ')}
            </select>
          </div>
          <div class="col-12 col-sm-6">
            <label class="form-label" for="txWallet">Dompet</label>
            <select class="form-select" id="txWallet" name="wallet_id" required>
              <option value="">Pilih dompet</option>
              ${txOpt.wallets.map((w) => `<option value="${Number(w.id)}"${Number(w.is_active) ? '' : ' data-inactive="1" hidden disabled'}>
                  ${e(w.name)} · ${e(money(w.balance))}${Number(w.is_active) ? '' : ' (nonaktif)'}
                </option>`).join('\n              ')}
            </select>
          </div>
          <div class="col-12">
            <label class="form-label" for="txDate">Tanggal</label>
            <input type="date" class="form-control" id="txDate" name="transaction_date" value="${e(today())}" required>
          </div>
          <div class="col-12">
            <label class="form-label" for="txNote">Catatan <span class="text-muted fw-normal">(opsional)</span></label>
            <input type="text" class="form-control" id="txNote" name="note" maxlength="255" placeholder="Contoh: makan siang bersama tim">
          </div>
        </div>
      </div>
      <div class="modal-footer sticky-footer">
        <button type="button" class="btn btn-light" data-bs-dismiss="modal">Batal</button>
        <button type="submit" class="btn btn-primary flex-grow-1 flex-sm-grow-0" data-submit-label>Simpan Transaksi</button>
      </div>
    </form>
  </div>
</div>
`;
  }
  out += `
<!-- Modal konfirmasi -->
<div class="modal fade" id="confirmModal" tabindex="-1" aria-hidden="true">
  <div class="modal-dialog modal-dialog-centered modal-sm">
    <div class="modal-content confirm-box">
      <div class="modal-body text-center">
        <div class="confirm-icon">${icon('circle-exclamation-point')}</div>
        <p class="confirm-text mb-0" id="confirmText">Yakin?</p>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-light flex-grow-1" data-bs-dismiss="modal">Batal</button>
        <button type="button" class="btn btn-danger flex-grow-1" id="confirmOk">Hapus</button>
      </div>
    </div>
  </div>
</div>

<!-- Notifikasi -->
<div class="toast-stack" id="toastStack" aria-live="polite">
  ${flashes.map((f) => {
    const t = ['success', 'danger', 'warning', 'info'].includes(f.type) ? f.type : 'info';
    return `<div class="toast fin-toast fin-toast-${e(t)}" role="status" data-bs-delay="4500">
      <span class="toast-ic">${icon(t === 'success' ? 'circle-check' : (t === 'danger' ? 'circle-x' : 'info'))}</span>
      <div class="toast-body">${e(f.msg)}</div>
      <button type="button" class="btn-icon sm" data-bs-dismiss="toast" aria-label="Tutup">${icon('x')}</button>
    </div>`;
  }).join('\n  ')}
</div>

${authLayout ? '</main>\n' : ''}
<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js" integrity="sha384-YvpcrYf0tY3lHB60NNkmXc5s9fDVZLESaAA55NDzOxhy9GkcIdslK1eN7N6jIeHz" crossorigin="anonymous"></script>
${!authLayout ? '<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.js" integrity="sha384-zYPBGXwO4633CABX/5Spf6emCKUJCfoOkhOMYyxMsatqQZPnDblmmOewfjsIVWCM" crossorigin="anonymous"></script>' : ''}
<script src="${e(asset('js/app.js'))}"></script>
</body>
</html>
`;
  return out;
}

/* =====================================================================
 *  MASUK & SETUP AWAL
 * ===================================================================== */

async function loginPage() {
  const old = ctx().old || {};
  const body = `<section class="auth-card">
  <div class="auth-brand">
    <span class="brand-mark lg" aria-hidden="true">${logo_svg()}</span>
    <h1>FINORA</h1>
    <p>Catat, rencanakan, dan pahami keuanganmu dalam satu tempat.</p>
  </div>
  <form method="post" class="auth-form" novalidate>
    ${csrf_field()}
    <h2>Masuk</h2>
    <p class="text-muted mb-4">Gunakan akun pemilik FINORA.</p>
    <div class="mb-3">
      <label class="form-label" for="email">Email</label>
      <input type="email" class="form-control form-control-lg" id="email" name="email" autocomplete="username"
             value="${e(old.email || '')}" required autofocus>
    </div>
    <div class="mb-4">
      <label class="form-label" for="password">Password</label>
      <div class="pw-field">
        <input type="password" class="form-control form-control-lg" id="password" name="password" autocomplete="current-password" required>
        <button type="button" class="btn-icon sm" data-toggle-password="#password" aria-label="Tampilkan password">${icon('eye')}</button>
      </div>
    </div>
    <button type="submit" class="btn btn-primary btn-lg w-100">Masuk</button>
    <p class="auth-note">${icon('shield-check')} Sesi terenkripsi melalui HTTPS.</p>
  </form>
</section>
`;
  return shell({ authLayout: true, pageTitle: 'Masuk' }, body);
}

async function registerPage(closed) {
  const old = ctx().old || {};
  const setupKey = process.env.SETUP_KEY || '';
  const inner = closed ? `<div class="auth-form">
      <h2>Pendaftaran ditutup</h2>
      <p class="text-muted">Akun pemilik FINORA sudah dibuat. Pendaftaran publik dinonaktifkan demi keamanan.</p>
      <a class="btn btn-primary btn-lg w-100" href="/login.php">Ke halaman masuk</a>
    </div>` : `<form method="post" class="auth-form" novalidate>
      ${csrf_field()}
      <h2>Setup awal</h2>
      <p class="text-muted mb-4">Buat akun pemilik. Halaman ini otomatis tertutup setelah akun dibuat.</p>
      ${setupKey !== '' ? `<div class="mb-3">
          <label class="form-label" for="setup_key">Kunci setup</label>
          <input type="password" class="form-control" id="setup_key" name="setup_key" required autocomplete="off">
          <div class="form-text">Sesuai nilai SETUP_KEY di pengaturan Vercel.</div>
        </div>` : ''}
      <div class="mb-3">
        <label class="form-label" for="name">Nama</label>
        <input type="text" class="form-control" id="name" name="name" maxlength="100" value="${e(old.name || '')}" required autocomplete="name">
      </div>
      <div class="mb-3">
        <label class="form-label" for="email">Email</label>
        <input type="email" class="form-control" id="email" name="email" maxlength="190" value="${e(old.email || '')}" required autocomplete="username">
      </div>
      <div class="mb-3">
        <label class="form-label" for="password">Password</label>
        <div class="pw-field">
          <input type="password" class="form-control" id="password" name="password" minlength="8" maxlength="72" required autocomplete="new-password">
          <button type="button" class="btn-icon sm" data-toggle-password="#password" aria-label="Tampilkan password">${icon('eye')}</button>
        </div>
        <div class="form-text">Minimal 8 karakter, berisi huruf dan angka.</div>
      </div>
      <div class="mb-4">
        <label class="form-label" for="password_confirm">Ulangi password</label>
        <input type="password" class="form-control" id="password_confirm" name="password_confirm" minlength="8" maxlength="72" required autocomplete="new-password">
      </div>
      <button type="submit" class="btn btn-primary btn-lg w-100">Buat akun &amp; mulai</button>
    </form>`;
  const body = `<section class="auth-card">
  <div class="auth-brand">
    <span class="brand-mark lg" aria-hidden="true">${logo_svg()}</span>
    <h1>FINORA</h1>
    <p>Satu akun pemilik untuk mengelola seluruh keuangan pribadimu.</p>
  </div>
  ${inner}
</section>
`;
  return shell({ authLayout: true, pageTitle: closed ? 'Pendaftaran Ditutup' : 'Setup Awal' }, body);
}

/* =====================================================================
 *  DASHBOARD
 * ===================================================================== */

async function dashboardPage(user) {
  const U = uid();
  const Q = ctx().query;
  const mode = Q.mode === 'year' ? 'year' : 'month';
  const year = clamp_year(Q.year !== undefined ? Q.year : curYear());
  const month = clamp_month(Q.month !== undefined ? Q.month : curMonth());
  let from, to, periodLabel, pFrom, pTo, series, budgetMonth;
  if (mode === 'month') {
    [from, to] = month_range(year, month);
    periodLabel = month_label(year, month);
    const [py, pm] = ymdParts(addMonths(from, -1));
    [pFrom, pTo] = month_range(py, pm);
    series = await monthly_series(U, year, month, 6);
    budgetMonth = month;
  } else {
    from = year + '-01-01';
    to = year + '-12-31';
    periodLabel = 'Tahun ' + year;
    pFrom = (year - 1) + '-01-01';
    pTo = (year - 1) + '-12-31';
    series = await monthly_series(U, year, 12, 12);
    budgetMonth = year === curYear() ? curMonth() : 12;
  }
  const [totals, prev, wallets, byCat, recent, budgetsAll, goalsAll] = await Promise.all([
    period_totals(U, from, to),
    period_totals(U, pFrom, pTo),
    wallets_with_balance(U),
    expense_by_category(U, from, to),
    q_all(`SELECT t.*, c.name AS category_name, c.icon, c.color, w.name AS wallet_name
           FROM transactions t
           JOIN categories c ON c.id = t.category_id
           JOIN wallets w ON w.id = t.wallet_id
           WHERE t.user_id = ? ORDER BY t.transaction_date DESC, t.id DESC LIMIT 6`, [U]),
    budgets_for_month(U, year, budgetMonth),
    savings_with_progress(U, 'active'),
  ]);
  const net = totals.income - totals.expense;
  const totalBalance = wallets.reduce((s, w) => s + db_to_cents(w.balance), 0);
  const budgets = budgetsAll.slice().sort((a, b) => b.pct - a.pct);
  const goals = goalsAll.slice(0, 3);
  const delta = (now, before) => (before <= 0 ? null : idiv((now - before) * 1000, before) / 10);
  const incDelta = delta(totals.income, prev.income);
  const expDelta = delta(totals.expense, prev.expense);

  const trendChart = {
    type: 'bar',
    labels: series.map((r) => r.label),
    datasets: [
      { label: 'Pemasukan', data: series.map((r) => r.income / 100), color: 'income' },
      { label: 'Pengeluaran', data: series.map((r) => r.expense / 100), color: 'expense' },
    ],
  };
  const catChart = {
    type: 'doughnut',
    labels: byCat.map((r) => r.name),
    datasets: [{ label: 'Pengeluaran', data: byCat.map((r) => db_to_cents(r.total) / 100), colors: byCat.map((r) => r.color) }],
  };
  const hour = curHour();
  const greet = hour < 11 ? 'Selamat pagi' : (hour < 15 ? 'Selamat siang' : (hour < 19 ? 'Selamat sore' : 'Selamat malam'));
  const pageSubtitle = greet + ', ' + String(user.name).trim().split(' ')[0];
  const deltaTxt = (d) => (d > 0 ? '+' : '') + dotComma(d);
  const nowY = curYear();

  const body = `
<form class="period-bar compact" method="get" action="/index.php">
  <input type="hidden" name="page" value="dashboard">
  <div class="segmented compact" role="radiogroup" aria-label="Periode">
    <input type="radio" class="btn-check js-autosubmit" name="mode" id="modeMonth" value="month"${checked(mode === 'month')}>
    <label for="modeMonth">Bulanan</label>
    <input type="radio" class="btn-check js-autosubmit" name="mode" id="modeYear" value="year"${checked(mode === 'year')}>
    <label for="modeYear">Tahunan</label>
  </div>
  ${mode === 'month' ? `<select name="month" class="form-select form-select-sm js-autosubmit" aria-label="Bulan">
      ${range(1, 12).map((m) => `<option value="${m}"${selected(m, month)}>${e(FIN_MONTHS_SHORT[m])}</option>`).join('')}
    </select>` : ''}
  <select name="year" class="form-select form-select-sm js-autosubmit" aria-label="Tahun">
    ${range(nowY + 1, nowY - 6, -1).map((y) => `<option value="${y}"${selected(y, year)}>${y}</option>`).join('')}
  </select>
  <noscript><button class="btn btn-sm btn-primary">Terapkan</button></noscript>
</form>

<section class="hero-card">
  <div class="hero-top">
    <div>
      <span class="hero-label">Total saldo semua dompet ${BAL_BTN}</span>
      <div class="hero-amount">${e(format_cents(totalBalance))}</div>
      <span class="hero-sub">${wallets.length} dompet · diperbarui ${e(fmt_date(today()))}</span>
    </div>
    <a href="${e(url('transfers'))}" class="hero-action">${icon('arrow-left-right')}<span>Transfer</span></a>
  </div>
  ${wallets.length ? `<div class="hero-wallets">
      ${wallets.filter((w) => Number(w.is_active)).map((w) => `<a class="wallet-pill" href="${e(url('wallets', { id: w.id }))}">
          ${icon((FIN_WALLET_TYPES[w.type] || {}).icon || 'wallet')}
          <span>${e(w.name)}</span>
          <strong>${e(money(w.balance))}</strong>
        </a>`).join('\n      ')}
    </div>` : ''}
</section>

<div class="stat-grid">
  <div class="stat-card">
    <div class="stat-ic income">${icon('arrow-down-left')}</div>
    <span class="stat-label">Pemasukan</span>
    <strong class="stat-value">${e(format_cents(totals.income))}</strong>
    ${incDelta !== null
    ? `<span class="stat-delta ${incDelta >= 0 ? 'up' : 'down'}">${icon(incDelta >= 0 ? 'trending-up' : 'trending-down')}${e(deltaTxt(incDelta))}%</span>`
    : `<span class="stat-delta muted">${e(periodLabel)}</span>`}
  </div>
  <div class="stat-card">
    <div class="stat-ic expense">${icon('arrow-up-right')}</div>
    <span class="stat-label">Pengeluaran</span>
    <strong class="stat-value">${e(format_cents(totals.expense))}</strong>
    ${expDelta !== null
    ? `<span class="stat-delta ${expDelta <= 0 ? 'up' : 'down'}">${icon(expDelta >= 0 ? 'trending-up' : 'trending-down')}${e(deltaTxt(expDelta))}%</span>`
    : `<span class="stat-delta muted">${e(periodLabel)}</span>`}
  </div>
  <div class="stat-card span-2-sm">
    <div class="stat-ic ${net >= 0 ? 'net' : 'expense'}">${icon('scale')}</div>
    <span class="stat-label">Selisih (arus kas bersih)</span>
    <strong class="stat-value ${net < 0 ? 'text-expense' : ''}">${e(format_cents(net, true))}</strong>
    <span class="stat-delta muted">${e(periodLabel)} · ${totals.count} transaksi</span>
  </div>
</div>

<div class="row g-3 g-lg-4">
  <div class="col-12 col-xl-8">
    <section class="panel h-100">
      <div class="panel-head">
        <h2>Pemasukan vs Pengeluaran</h2>
        <span class="panel-hint">${mode === 'month' ? '6 bulan terakhir' : 'Per bulan, ' + year}</span>
      </div>
      <div class="chart-box"><canvas data-chart="${json_attr(trendChart)}" aria-label="Grafik pemasukan dan pengeluaran" role="img"></canvas></div>
    </section>
  </div>
  <div class="col-12 col-xl-4">
    <section class="panel h-100">
      <div class="panel-head">
        <h2>Pengeluaran per Kategori</h2>
        <span class="panel-hint">${e(periodLabel)}</span>
      </div>
      ${byCat.length ? `<div class="chart-box donut"><canvas data-chart="${json_attr(catChart)}" aria-label="Grafik pengeluaran per kategori" role="img"></canvas></div>
        <ul class="legend-list">
          ${byCat.slice(0, 5).map((c) => { const cc = db_to_cents(c.total); return `<li><span class="dot" style="--c:${e(c.color)}"></span><span class="grow">${e(c.name)}</span>
              <span class="text-muted small me-2">${e(dotComma(percent_of(cc, totals.expense)))}%</span>
              <strong>${e(format_cents(cc))}</strong></li>`; }).join('\n          ')}
        </ul>` : empty_state('chart-pie', 'Belum ada pengeluaran', 'Pengeluaran pada periode ini akan tampil di sini.')}
    </section>
  </div>

  <div class="col-12 col-xl-7">
    <section class="panel h-100">
      <div class="panel-head">
        <h2>Transaksi Terbaru</h2>
        <a class="panel-link" href="${e(url('transactions'))}">Lihat semua ${icon('chevron-right')}</a>
      </div>
      ${recent.length ? `<ul class="tx-feed">
          ${recent.map((t) => `<li>
              ${cat_chip(t.icon, t.color)}
              <div class="grow">
                <strong>${e(t.category_name)}</strong>
                <small>${e(fmt_date(t.transaction_date))} · ${e(t.wallet_name)}${t.note ? ' · ' + e(t.note) : ''}</small>
              </div>
              <span class="amount ${t.type === 'income' ? 'text-income' : 'text-expense'}">
                ${e((t.type === 'income' ? '+' : '-') + money(t.amount))}
              </span>
            </li>`).join('\n          ')}
        </ul>` : empty_state('receipt', 'Belum ada transaksi', 'Catat pemasukan atau pengeluaran pertamamu.', '<button type="button" class="btn btn-primary btn-sm" data-tx-new>' + icon('plus') + ' Tambah transaksi</button>')}
    </section>
  </div>

  <div class="col-12 col-xl-5 d-flex flex-column gap-3 gap-lg-4">
    <section class="panel">
      <div class="panel-head">
        <h2>Anggaran ${e(FIN_MONTHS_SHORT[budgetMonth] + ' ' + year)}</h2>
        <a class="panel-link" href="${e(url('budgets', { year, month: budgetMonth }))}">Kelola ${icon('chevron-right')}</a>
      </div>
      ${budgets.length ? `<ul class="budget-mini">
          ${budgets.slice(0, 4).map((b) => `<li>
              <div class="d-flex align-items-center gap-2 mb-1">
                ${cat_chip(b.icon, b.color, 'sm')}
                <span class="grow fw-semibold">${e(b.category_name)}</span>
                <span class="small ${b.level === 'over' ? 'text-expense' : 'text-muted'}">${e(format_cents(b.spent_c))} / ${e(format_cents(b.amount_c))}</span>
              </div>
              <div class="bar bar-${e(b.level)}"><span style="width:${Math.min(100, b.pct)}%"></span></div>
            </li>`).join('\n          ')}
        </ul>` : empty_state('chart-pie', 'Belum ada anggaran', 'Tetapkan batas belanja per kategori.', '<a class="btn btn-light btn-sm" href="' + e(url('budgets')) + '">Buat anggaran</a>')}
    </section>

    <section class="panel">
      <div class="panel-head">
        <h2>Target Tabungan</h2>
        <a class="panel-link" href="${e(url('savings'))}">Kelola ${icon('chevron-right')}</a>
      </div>
      ${goals.length ? `<ul class="budget-mini">
          ${goals.map((g) => `<li>
              <div class="d-flex align-items-center gap-2 mb-1">
                <span class="grow fw-semibold">${e(g.name)}</span>
                <span class="small text-muted">${e(dotComma(g.pct))}%</span>
              </div>
              <div class="bar bar-goal"><span style="width:${Math.min(100, g.pct)}%"></span></div>
              <small class="text-muted">${e(format_cents(g.collected_c))} dari ${e(format_cents(g.target_c))}</small>
            </li>`).join('\n          ')}
        </ul>` : empty_state('piggy-bank', 'Belum ada target', 'Mulai menabung untuk tujuan tertentu.', '<a class="btn btn-light btn-sm" href="' + e(url('savings')) + '">Buat target</a>')}
    </section>
  </div>
</div>

`;
  return { pageSubtitle, body };
}

/* =====================================================================
 *  TRANSAKSI
 * ===================================================================== */

async function transactionsPage() {
  const U = uid();
  const Q = ctx().query;
  const f = {
    q: mb_substr_safe(input_str(Q, 'q'), 0, 80),
    type: ['income', 'expense'].includes(Q.type) ? Q.type : '',
    category_id: input_int(Q, 'category_id'),
    wallet_id: input_int(Q, 'wallet_id'),
    date_from: valid_date(Q.date_from) ? Q.date_from : '',
    date_to: valid_date(Q.date_to) ? Q.date_to : '',
  };
  const where = ['t.user_id = ?'];
  const params = [U];
  if (f.q !== '') {
    where.push('(t.note ILIKE ? OR c.name ILIKE ? OR w.name ILIKE ?)');
    const like = '%' + f.q.replace(/[\\%_]/g, (m) => '\\' + m) + '%';
    params.push(like, like, like);
  }
  if (f.type !== '') { where.push('t.type = ?'); params.push(f.type); }
  if (f.category_id) { where.push('t.category_id = ?'); params.push(f.category_id); }
  if (f.wallet_id) { where.push('t.wallet_id = ?'); params.push(f.wallet_id); }
  if (f.date_from !== '') { where.push('t.transaction_date >= ?'); params.push(f.date_from); }
  if (f.date_to !== '') { where.push('t.transaction_date <= ?'); params.push(f.date_to); }
  const whereSql = where.join(' AND ');
  const joins = 'FROM transactions t JOIN categories c ON c.id = t.category_id JOIN wallets w ON w.id = t.wallet_id';

  const sum = await q_one(
    `SELECT COUNT(*) AS cnt,
            COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount END), 0) AS income,
            COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount END), 0) AS expense
     ${joins} WHERE ${whereSql}`, params);
  const total = Number(sum.cnt);
  const perPage = APP.per_page;
  const pages = Math.max(1, Math.ceil(total / perPage));
  const pageNo = Math.min(pages, Math.max(1, input_int(Q, 'p', 1)));
  const offset = (pageNo - 1) * perPage;
  const [rows, categories, walletList] = await Promise.all([
    q_all(`SELECT t.*, c.name AS category_name, c.icon, c.color, w.name AS wallet_name
           ${joins} WHERE ${whereSql}
           ORDER BY t.transaction_date DESC, t.id DESC LIMIT ${perPage} OFFSET ${offset}`, params),
    q_all('SELECT id, name, type FROM categories WHERE user_id = ? ORDER BY type, name', [U]),
    q_all('SELECT id, name FROM wallets WHERE user_id = ? ORDER BY name', [U]),
  ]);
  const activeFilters = [f.category_id, f.wallet_id, f.date_from, f.date_to].filter(Boolean).length;
  const hasFilter = !!(f.q || f.type || activeFilters);

  const body = `
<form class="filter-bar" method="get" action="/index.php" role="search">
  <input type="hidden" name="page" value="transactions">
  <div class="filter-row">
    <div class="search-field">
      ${icon('search')}
      <input type="search" name="q" class="form-control" placeholder="Cari catatan, kategori, dompet…" value="${e(f.q)}" aria-label="Cari transaksi">
    </div>
    <button type="button" class="btn btn-light btn-filter d-lg-none" data-bs-toggle="collapse" data-bs-target="#txFilters" aria-expanded="false">
      ${icon('funnel')}<span>Filter</span>${activeFilters ? `<span class="badge rounded-pill text-bg-primary">${activeFilters}</span>` : ''}
    </button>
  </div>
  <div class="type-tabs">
    ${[['', 'Semua'], ['income', 'Pemasukan'], ['expense', 'Pengeluaran']].map(([val, lbl]) => `<input type="radio" class="btn-check js-autosubmit" name="type" id="ft${val || 'all'}" value="${e(val)}"${checked(f.type === val)}>
      <label for="ft${val || 'all'}">${e(lbl)}</label>`).join('\n    ')}
  </div>
  <div class="collapse d-lg-block${activeFilters ? ' show' : ''}" id="txFilters">
    <div class="filter-grid">
      <select name="category_id" class="form-select" aria-label="Kategori">
        <option value="">Semua kategori</option>
        ${categories.map((c) => `<option value="${Number(c.id)}"${selected(c.id, f.category_id)}>${e(c.name)} (${c.type === 'income' ? 'Masuk' : 'Keluar'})</option>`).join('\n        ')}
      </select>
      <select name="wallet_id" class="form-select" aria-label="Dompet">
        <option value="">Semua dompet</option>
        ${walletList.map((w) => `<option value="${Number(w.id)}"${selected(w.id, f.wallet_id)}>${e(w.name)}</option>`).join('\n        ')}
      </select>
      <input type="date" name="date_from" class="form-control" value="${e(f.date_from)}" aria-label="Dari tanggal">
      <input type="date" name="date_to" class="form-control" value="${e(f.date_to)}" aria-label="Sampai tanggal">
      <div class="d-flex gap-2">
        <button type="submit" class="btn btn-primary flex-grow-1">Terapkan</button>
        <a href="${e(url('transactions'))}" class="btn btn-light" title="Reset filter">${icon('refresh-cw')}</a>
      </div>
    </div>
  </div>
</form>

<div class="summary-strip">
  <div><span>Pemasukan</span><strong class="text-income">${e(money(sum.income))}</strong></div>
  <div><span>Pengeluaran</span><strong class="text-expense">${e(money(sum.expense))}</strong></div>
  <div><span>Selisih</span><strong>${e(format_cents(db_to_cents(sum.income) - db_to_cents(sum.expense), true))}</strong></div>
</div>

<section class="panel p-0">
  ${rows.length ? `<table class="table fin-table tx-table mb-0">
      <thead>
        <tr><th>Kategori</th><th>Tanggal</th><th>Dompet</th><th>Catatan</th><th class="text-end">Nominal</th><th class="text-end">Aksi</th></tr>
      </thead>
      <tbody>
        ${rows.map((t) => {
    const edit = {
      id: Number(t.id), type: t.type, amount: money_input(t.amount),
      category_id: Number(t.category_id), wallet_id: Number(t.wallet_id),
      transaction_date: t.transaction_date, note: t.note ? String(t.note) : '',
    };
    return `<tr>
            <td class="tx-cat">
              ${cat_chip(t.icon, t.color)}
              <div>
                <strong>${e(t.category_name)}${t.source === 'interest' ? ' <span class="badge auto-badge">Otomatis</span>' : ''}</strong>
                <small class="d-lg-none">${e(fmt_date(t.transaction_date))} · ${e(t.wallet_name)}${t.note ? ' · ' + e(t.note) : ''}</small>
              </div>
            </td>
            <td class="tx-hide">${e(fmt_date(t.transaction_date))}</td>
            <td class="tx-hide">${e(t.wallet_name)}</td>
            <td class="tx-hide text-muted tx-note">${t.note ? e(t.note) : '—'}
            </td>
            <td class="tx-amount text-end ${t.type === 'income' ? 'text-income' : 'text-expense'}">
              ${e((t.type === 'income' ? '+' : '-') + money(t.amount))}
            </td>
            <td class="tx-actions text-end">
              <div class="dropdown">
                <button class="btn-icon sm" type="button" data-bs-toggle="dropdown" aria-expanded="false" aria-label="Aksi">${icon('ellipsis-vertical')}</button>
                <ul class="dropdown-menu dropdown-menu-end">
                  <li><button type="button" class="dropdown-item" data-tx-edit="${json_attr(edit)}">${icon('pencil')} Edit</button></li>
                  <li>
                    <form method="post" action="${e(action_url('transaction-delete'))}" data-confirm="Hapus transaksi ${e(t.category_name)} sebesar ${e(money(t.amount))}?">
                      ${csrf_field()}${return_field()}
                      <input type="hidden" name="id" value="${Number(t.id)}">
                      <button type="submit" class="dropdown-item text-danger">${icon('trash')} Hapus</button>
                    </form>
                  </li>
                </ul>
              </div>
            </td>
          </tr>`;
  }).join('\n        ')}
      </tbody>
    </table>
    <div class="panel-foot">
      <span class="text-muted small">Menampilkan ${offset + 1}–${offset + rows.length} dari ${total} transaksi</span>
      ${pagination(pageNo, pages)}
    </div>` : empty_state('receipt', hasFilter ? 'Tidak ada hasil' : 'Belum ada transaksi',
    hasFilter ? 'Coba ubah kata kunci atau filter.' : 'Ketuk tombol + untuk mencatat transaksi pertama.',
    '<button type="button" class="btn btn-primary btn-sm" data-tx-new>' + icon('plus') + ' Tambah transaksi</button>')}
</section>

`;
  return { pageSubtitle: 'Kelola pemasukan dan pengeluaran', body };
}

/* =====================================================================
 *  DOMPET
 * ===================================================================== */

async function walletsPage() {
  const U = uid();
  const Q = ctx().query;
  const detailId = input_int(Q, 'id');
  const wallets = await wallets_with_balance(U);
  const totalActive = wallets.reduce((s, w) => s + db_to_cents(w.balance), 0);
  const [mFrom, mTo] = month_range(curYear(), curMonth());
  const interestMonth = {};
  (await q_all("SELECT wallet_id, SUM(amount) AS total FROM transactions WHERE user_id = ? AND source = 'interest' AND transaction_date BETWEEN ? AND ? GROUP BY wallet_id", [U, mFrom, mTo]))
    .forEach((r) => { interestMonth[Number(r.wallet_id)] = r.total; });

  let detail = null;
  if (detailId) {
    detail = wallets.find((w) => Number(w.id) === detailId) || null;
    if (!detail) {
      K.flash('danger', 'Dompet tidak ditemukan.');
      K.redirect(url('wallets'));
    }
  }

  let pageTitle = null;
  let pageSubtitle;
  let flow, ledger, total, pages, pageNo;
  if (detail) {
    flow = await q_one(
      `SELECT
          COALESCE((SELECT SUM(amount) FROM transactions WHERE wallet_id = ? AND type = 'income'), 0) AS income,
          COALESCE((SELECT SUM(amount) FROM transactions WHERE wallet_id = ? AND type = 'expense'), 0) AS expense,
          COALESCE((SELECT SUM(amount) FROM transfers WHERE to_wallet_id = ?), 0) AS tin,
          COALESCE((SELECT SUM(amount) FROM transfers WHERE from_wallet_id = ?), 0) AS tout`,
      [detailId, detailId, detailId, detailId]);
    const ledgerSql = `
      SELECT 'tx' AS kind, t.id, t.transaction_date AS d, t.type AS dir, t.amount, c.name AS label, c.icon, c.color, t.note, t.created_at
        FROM transactions t JOIN categories c ON c.id = t.category_id
       WHERE t.wallet_id = ? AND t.user_id = ?
      UNION ALL
      SELECT 'tr', tr.id, tr.transfer_date, 'expense', tr.amount, 'Transfer ke ' || w2.name, 'arrow-up-right', '#2F6BFF', tr.note, tr.created_at
        FROM transfers tr JOIN wallets w2 ON w2.id = tr.to_wallet_id
       WHERE tr.from_wallet_id = ? AND tr.user_id = ?
      UNION ALL
      SELECT 'tr', tr.id, tr.transfer_date, 'income', tr.amount, 'Transfer dari ' || w3.name, 'arrow-down-left', '#2F6BFF', tr.note, tr.created_at
        FROM transfers tr JOIN wallets w3 ON w3.id = tr.from_wallet_id
       WHERE tr.to_wallet_id = ? AND tr.user_id = ?`;
    const lp = [detailId, U, detailId, U, detailId, U];
    total = Number(await q_val(`SELECT COUNT(*) FROM (${ledgerSql}) x`, lp));
    const perPage = APP.per_page;
    pages = Math.max(1, Math.ceil(total / perPage));
    pageNo = Math.min(pages, Math.max(1, input_int(Q, 'p', 1)));
    const offset = (pageNo - 1) * perPage;
    ledger = await q_all(`SELECT * FROM (${ledgerSql}) x ORDER BY d DESC, created_at DESC LIMIT ${perPage} OFFSET ${offset}`, lp);
    pageTitle = detail.name;
    pageSubtitle = 'Riwayat mutasi dompet';
  } else {
    pageSubtitle = 'Saldo dihitung otomatis dari seluruh mutasi';
  }

  const fillFor = (w) => json_attr({
    op: 'update', id: Number(w.id), name: w.name, type: w.type,
    initial_balance: money_input(w.initial_balance), description: w.description ? String(w.description) : '',
    is_active: Number(w.is_active) ? '1' : '0',
    interest_enabled: Number(w.interest_enabled) ? '1' : '0',
    interest_rate: Number(w.interest_enabled) || Number(w.interest_rate) > 0 ? fmt_percent(w.interest_rate) : '',
    interest_tax: fmt_percent(w.interest_tax),
    interest_tax_threshold: money_input(w.interest_tax_threshold),
  });

  let body = '\n';
  if (detail) {
    const wt = FIN_WALLET_TYPES[detail.type] || FIN_WALLET_TYPES.cash;
    body += `  <a href="${e(url('wallets'))}" class="back-link">${icon('chevron-left')} Semua dompet</a>
  <section class="hero-card compact">
    <div class="hero-top">
      <div>
        <span class="hero-label">${icon(wt.icon, 'ic-sm')} ${e(wt.label)}${Number(detail.is_active) ? '' : ' · Nonaktif'} ${BAL_BTN}</span>
        <div class="hero-amount">${e(money(detail.balance))}</div>
        <span class="hero-sub">Saldo awal ${e(money(detail.initial_balance))}${detail.description ? ' · ' + e(detail.description) : ''}</span>
        ${Number(detail.interest_enabled) ? `<span class="interest-pill">${icon('percent', 'ic-sm')} Bunga ${e(fmt_percent(detail.interest_rate))}% p.a. · bulan ini ${e(money(interestMonth[Number(detail.id)] || 0))}</span>` : ''}
      </div>
      <button type="button" class="hero-action" data-bs-toggle="modal" data-bs-target="#walletModal" data-title="Edit Dompet" data-fill="${fillFor(detail)}">
        ${icon('pencil')}<span>Edit</span>
      </button>
    </div>
  </section>
  <div class="summary-strip four">
    <div><span>Pemasukan</span><strong class="text-income">${e(money(flow.income))}</strong></div>
    <div><span>Pengeluaran</span><strong class="text-expense">${e(money(flow.expense))}</strong></div>
    <div><span>Transfer masuk</span><strong>${e(money(flow.tin))}</strong></div>
    <div><span>Transfer keluar</span><strong>${e(money(flow.tout))}</strong></div>
  </div>
  <section class="panel">
    <div class="panel-head"><h2>Mutasi</h2><span class="panel-hint">${total} catatan</span></div>
    ${ledger.length ? `<ul class="tx-feed">
        ${ledger.map((l) => `<li>
            ${cat_chip(l.icon, l.color)}
            <div class="grow">
              <strong>${e(l.label)}${l.kind === 'tr' ? ' <span class="badge text-bg-light">Transfer</span>' : ''}</strong>
              <small>${e(fmt_date(l.d))}${l.note ? ' · ' + e(l.note) : ''}</small>
            </div>
            <span class="amount ${l.dir === 'income' ? 'text-income' : 'text-expense'}">${e((l.dir === 'income' ? '+' : '-') + money(l.amount))}</span>
          </li>`).join('\n        ')}
      </ul>
      <div class="panel-foot border-0 px-0">${pagination(pageNo, pages)}</div>` : empty_state('receipt', 'Belum ada mutasi', 'Transaksi dan transfer dompet ini akan tampil di sini.')}
  </section>
`;
  } else {
    body += `  <div class="page-actions">
    <div class="total-chip"><span>Total saldo</span>${BAL_BTN}<strong>${e(format_cents(totalActive))}</strong></div>
    <button type="button" class="btn btn-primary" data-bs-toggle="modal" data-bs-target="#walletModal" data-title="Tambah Dompet"
            data-fill="${json_attr({ op: 'create', type: 'bank', is_active: '1', interest_enabled: '0', interest_tax: '20', interest_tax_threshold: '7.500.000' })}">
      ${icon('plus')}<span>Dompet</span>
    </button>
  </div>

  ${wallets.length ? `<div class="wallet-grid">
      ${wallets.map((w) => {
    const wt = FIN_WALLET_TYPES[w.type] || FIN_WALLET_TYPES.cash;
    const bal = db_to_cents(w.balance);
    return `<article class="wallet-card type-${e(w.type)}${Number(w.is_active) ? '' : ' inactive'}">
          <div class="wallet-card-top">
            <span class="wallet-ic">${icon(wt.icon)}</span>
            <div class="grow">
              <h3>${e(w.name)}</h3>
              <small>${e(wt.label)}${Number(w.is_active) ? '' : ' · Nonaktif'}</small>
            </div>
            <div class="dropdown">
              <button class="btn-icon sm" data-bs-toggle="dropdown" aria-label="Aksi dompet">${icon('ellipsis-vertical')}</button>
              <ul class="dropdown-menu dropdown-menu-end">
                <li><a class="dropdown-item" href="${e(url('wallets', { id: w.id }))}">${icon('list')} Riwayat mutasi</a></li>
                <li><button type="button" class="dropdown-item" data-bs-toggle="modal" data-bs-target="#walletModal" data-title="Edit Dompet" data-fill="${fillFor(w)}">${icon('pencil')} Edit</button></li>
                <li>
                  <form method="post" action="${e(action_url('wallet-store'))}">
                    ${csrf_field()}${return_field()}
                    <input type="hidden" name="op" value="toggle"><input type="hidden" name="id" value="${Number(w.id)}">
                    <button type="submit" class="dropdown-item">${icon(Number(w.is_active) ? 'eye-off' : 'eye')} ${Number(w.is_active) ? 'Nonaktifkan' : 'Aktifkan'}</button>
                  </form>
                </li>
                <li>
                  <form method="post" action="${e(action_url('wallet-store'))}" data-confirm="Hapus dompet ${e(w.name)}? Dompet yang sudah memiliki transaksi atau transfer tidak dapat dihapus.">
                    ${csrf_field()}${return_field()}
                    <input type="hidden" name="op" value="delete"><input type="hidden" name="id" value="${Number(w.id)}">
                    <button type="submit" class="dropdown-item text-danger">${icon('trash')} Hapus</button>
                  </form>
                </li>
              </ul>
            </div>
          </div>
          <a href="${e(url('wallets', { id: w.id }))}" class="wallet-balance ${bal < 0 ? 'text-expense' : ''}">${e(format_cents(bal))}</a>
          ${Number(w.interest_enabled) ? `<div class="interest-badge">${icon('percent', 'ic-sm')} ${e(fmt_percent(w.interest_rate))}% p.a. · bulan ini +${e(money(interestMonth[Number(w.id)] || 0))}</div>` : ''}
          <div class="wallet-foot">
            <span>Saldo awal ${e(money(w.initial_balance))}</span>
            ${w.description ? `<span class="text-truncate">${e(w.description)}</span>` : ''}
          </div>
        </article>`;
  }).join('\n      ')}
    </div>` : `<section class="panel">${empty_state('wallet', 'Belum ada dompet', 'Tambahkan dompet tunai, rekening bank, atau e-wallet.')}</section>`}
`;
  }
  body += `
<div class="modal fade" id="walletModal" tabindex="-1" aria-hidden="true">
  <div class="modal-dialog modal-dialog-centered modal-fullscreen-sm-down">
    <form class="modal-content" method="post" action="${e(action_url('wallet-store'))}" novalidate>
      ${csrf_field()}${return_field()}
      <input type="hidden" name="op" value="create"><input type="hidden" name="id" value="">
      <div class="modal-header">
        <h2 class="modal-title" data-modal-title>Tambah Dompet</h2>
        <button type="button" class="btn-icon" data-bs-dismiss="modal" aria-label="Tutup">${icon('x')}</button>
      </div>
      <div class="modal-body">
        <div class="mb-3">
          <label class="form-label" for="wName">Nama dompet</label>
          <input type="text" class="form-control" id="wName" name="name" maxlength="100" placeholder="Contoh: BCA, GoPay, Dompet" required>
        </div>
        <label class="form-label">Jenis</label>
        <div class="segmented three mb-3">
          ${Object.keys(FIN_WALLET_TYPES).map((k) => `<input type="radio" class="btn-check" name="type" id="wt-${e(k)}" value="${e(k)}">
            <label for="wt-${e(k)}">${icon(FIN_WALLET_TYPES[k].icon)} ${e(FIN_WALLET_TYPES[k].label)}</label>`).join('\n          ')}
        </div>
        <label class="form-label" for="wInit">Saldo awal</label>
        <div class="amount-field sm mb-3">
          <span class="amount-prefix">${e(currency_symbol())}</span>
          <input type="text" class="form-control js-money" id="wInit" name="initial_balance" inputmode="decimal" placeholder="0" maxlength="22">
        </div>
        <div class="mb-3">
          <label class="form-label" for="wDesc">Deskripsi <span class="text-muted fw-normal">(opsional)</span></label>
          <input type="text" class="form-control" id="wDesc" name="description" maxlength="255">
        </div>
        <div class="form-check form-switch mb-3">
          <input type="hidden" name="is_active" value="0">
          <input class="form-check-input" type="checkbox" role="switch" id="wActive" name="is_active" value="1" checked>
          <label class="form-check-label" for="wActive">Dompet aktif</label>
        </div>

        <div class="interest-box">
          <div class="form-check form-switch">
            <input type="hidden" name="interest_enabled" value="0">
            <input class="form-check-input" type="checkbox" role="switch" id="wInterest" name="interest_enabled" value="1" data-reveal="#wInterestFields">
            <label class="form-check-label fw-semibold" for="wInterest">${icon('percent', 'ic-sm')} Bunga harian otomatis</label>
          </div>
          <p class="form-text mb-0">Seperti SeaBank / Neo Bank: bunga masuk otomatis setiap hari dari saldo akhir hari sebelumnya.</p>
          <div id="wInterestFields" class="row g-3 mt-1" hidden>
            <div class="col-6">
              <label class="form-label" for="wRate">Bunga per tahun</label>
              <div class="input-group">
                <input type="text" class="form-control" id="wRate" name="interest_rate" inputmode="decimal" placeholder="4,25" maxlength="7">
                <span class="input-group-text">% p.a.</span>
              </div>
            </div>
            <div class="col-6">
              <label class="form-label" for="wTax">Pajak bunga</label>
              <div class="input-group">
                <input type="text" class="form-control" id="wTax" name="interest_tax" inputmode="decimal" placeholder="20" maxlength="6">
                <span class="input-group-text">%</span>
              </div>
            </div>
            <div class="col-12">
              <label class="form-label" for="wThreshold">Pajak berlaku jika saldo di atas</label>
              <div class="amount-field sm">
                <span class="amount-prefix">${e(currency_symbol())}</span>
                <input type="text" class="form-control js-money" id="wThreshold" name="interest_tax_threshold" inputmode="decimal" placeholder="7.500.000" maxlength="22">
              </div>
              <div class="form-text">Samakan persen bunga &amp; pajak dengan yang tertera di aplikasi bank. Isi 0 pada pajak jika tidak dipotong.</div>
            </div>
          </div>
        </div>
      </div>
      <div class="modal-footer sticky-footer">
        <button type="button" class="btn btn-light" data-bs-dismiss="modal">Batal</button>
        <button type="submit" class="btn btn-primary flex-grow-1 flex-sm-grow-0">Simpan</button>
      </div>
    </form>
  </div>
</div>

`;
  return { pageTitle, pageSubtitle, body };
}

/* =====================================================================
 *  TRANSFER
 * ===================================================================== */

async function transfersPage() {
  const U = uid();
  const Q = ctx().query;
  const old = ctx().old || {};
  const active = await wallets_with_balance(U, true);
  const total = Number(await q_val('SELECT COUNT(*) FROM transfers WHERE user_id = ?', [U]));
  const perPage = APP.per_page;
  const pages = Math.max(1, Math.ceil(total / perPage));
  const pageNo = Math.min(pages, Math.max(1, input_int(Q, 'p', 1)));
  const offset = (pageNo - 1) * perPage;
  const rows = await q_all(
    `SELECT tr.*, wf.name AS from_name, wf.type AS from_type, wt.name AS to_name, wt.type AS to_type
     FROM transfers tr
     JOIN wallets wf ON wf.id = tr.from_wallet_id
     JOIN wallets wt ON wt.id = tr.to_wallet_id
     WHERE tr.user_id = ? ORDER BY tr.transfer_date DESC, tr.id DESC LIMIT ${perPage} OFFSET ${offset}`, [U]);
  const [mf, mt] = month_range(curYear(), curMonth());
  const monthTotal = await q_val('SELECT COALESCE(SUM(amount), 0) FROM transfers WHERE user_id = ? AND transfer_date BETWEEN ? AND ?', [U, mf, mt]);

  const body = `
<div class="row g-3 g-lg-4">
  <div class="col-12 col-lg-5">
    <section class="panel">
      <div class="panel-head"><h2>Transfer baru</h2></div>
      ${active.length < 2 ? empty_state('arrow-left-right', 'Butuh dua dompet aktif', 'Tambahkan minimal dua dompet aktif untuk melakukan transfer.', '<a class="btn btn-primary btn-sm" href="' + e(url('wallets')) + '">Kelola dompet</a>') : `<form method="post" action="${e(action_url('transfer-store'))}" id="transferForm" novalidate>
          ${csrf_field()}${return_field()}
          <input type="hidden" name="op" value="create">
          <div class="transfer-flow">
            <div>
              <label class="form-label" for="trFrom">Dari dompet</label>
              <select class="form-select" id="trFrom" name="from_wallet_id" required>
                <option value="">Pilih dompet asal</option>
                ${active.map((w) => `<option value="${Number(w.id)}" data-balance="${e(money(w.balance))}"${selected(w.id, old.from_wallet_id || '')}>${e(w.name)} · ${e(money(w.balance))}</option>`).join('\n                ')}
              </select>
            </div>
            <button type="button" class="swap-btn" data-swap aria-label="Tukar dompet">${icon('arrow-left-right')}</button>
            <div>
              <label class="form-label" for="trTo">Ke dompet</label>
              <select class="form-select" id="trTo" name="to_wallet_id" required>
                <option value="">Pilih dompet tujuan</option>
                ${active.map((w) => `<option value="${Number(w.id)}"${selected(w.id, old.to_wallet_id || '')}>${e(w.name)} · ${e(money(w.balance))}</option>`).join('\n                ')}
              </select>
            </div>
          </div>
          <label class="form-label mt-3" for="trAmount">Nominal</label>
          <div class="amount-field mb-3">
            <span class="amount-prefix">${e(currency_symbol())}</span>
            <input type="text" class="form-control js-money" id="trAmount" name="amount" inputmode="decimal" placeholder="0" required maxlength="22" value="${e(old.amount || '')}">
          </div>
          <div class="row g-3 mb-3">
            <div class="col-12 col-sm-6">
              <label class="form-label" for="trDate">Tanggal</label>
              <input type="date" class="form-control" id="trDate" name="transfer_date" value="${e(old.transfer_date || today())}" required>
            </div>
            <div class="col-12 col-sm-6">
              <label class="form-label" for="trNote">Catatan</label>
              <input type="text" class="form-control" id="trNote" name="note" maxlength="255" value="${e(old.note || '')}" placeholder="Opsional">
            </div>
          </div>
          <button type="submit" class="btn btn-primary w-100">${icon('arrow-left-right')} Transfer sekarang</button>
          <p class="form-text mt-2 mb-0">Transfer tidak dihitung sebagai pemasukan maupun pengeluaran.</p>
        </form>`}
    </section>
  </div>

  <div class="col-12 col-lg-7">
    <section class="panel">
      <div class="panel-head">
        <h2>Riwayat transfer</h2>
        <span class="panel-hint">Bulan ini ${e(money(monthTotal))}</span>
      </div>
      ${rows.length ? `<ul class="tx-feed">
          ${rows.map((r) => `<li>
              <span class="cat-chip" style="--c:#2F6BFF">${icon('arrow-left-right')}</span>
              <div class="grow">
                <strong>${e(r.from_name)} → ${e(r.to_name)}</strong>
                <small>${e(fmt_date(r.transfer_date))}${r.note ? ' · ' + e(r.note) : ''}</small>
              </div>
              <span class="amount">${e(money(r.amount))}</span>
              <form method="post" action="${e(action_url('transfer-store'))}" data-confirm="Batalkan transfer ${e(money(r.amount))} dari ${e(r.from_name)} ke ${e(r.to_name)}? Saldo kedua dompet akan dikembalikan.">
                ${csrf_field()}${return_field()}
                <input type="hidden" name="op" value="delete"><input type="hidden" name="id" value="${Number(r.id)}">
                <button type="submit" class="btn-icon sm danger" aria-label="Hapus transfer">${icon('trash')}</button>
              </form>
            </li>`).join('\n          ')}
        </ul>
        <div class="panel-foot border-0 px-0">${pagination(pageNo, pages)}</div>` : empty_state('arrow-left-right', 'Belum ada transfer', 'Riwayat perpindahan dana akan muncul di sini.')}
    </section>
  </div>
</div>

`;
  return { pageSubtitle: 'Pindahkan dana tanpa memengaruhi laporan', body };
}

/* =====================================================================
 *  ANGGARAN
 * ===================================================================== */

async function budgetsPage() {
  const U = uid();
  const Q = ctx().query;
  const year = clamp_year(Q.year !== undefined ? Q.year : curYear());
  const month = clamp_month(Q.month !== undefined ? Q.month : curMonth());
  const budgets = await budgets_for_month(U, year, month);
  const expenseCats = await q_all("SELECT id, name FROM categories WHERE user_id = ? AND type = 'expense' ORDER BY name", [U]);
  let sumBudget = 0; let sumSpent = 0; let warn = 0; let over = 0;
  budgets.forEach((b) => {
    sumBudget += b.amount_c; sumSpent += b.spent_c;
    if (b.level === 'over') over++; else if (b.level === 'warn') warn++;
  });
  const sumPct = percent_of(sumSpent, sumBudget);
  const first = year + '-' + K.pad2(month) + '-01';
  const [py, pm] = ymdParts(addMonths(first, -1));
  const [ny, nm] = ymdParts(addMonths(first, 1));
  const prevCount = Number(await q_val('SELECT COUNT(*) FROM budgets WHERE user_id = ? AND period_year = ? AND period_month = ?', [U, py, pm]));
  const [mFrom, mTo] = month_range(year, month);
  const nowY = curYear();
  const fillNew = json_attr({ op: 'create', period_year: String(year), period_month: String(month) });

  const body = `
<div class="page-actions">
  <div class="month-nav">
    <a class="btn-icon" href="${e(url('budgets', { year: py, month: pm }))}" aria-label="Bulan sebelumnya">${icon('chevron-left')}</a>
    <strong>${e(month_label(year, month))}</strong>
    <a class="btn-icon" href="${e(url('budgets', { year: ny, month: nm }))}" aria-label="Bulan berikutnya">${icon('chevron-right')}</a>
  </div>
  <div class="d-flex gap-2">
    ${!budgets.length && prevCount ? `<form method="post" action="${e(action_url('budget-store'))}">
        ${csrf_field()}${return_field()}
        <input type="hidden" name="op" value="copy"><input type="hidden" name="period_year" value="${year}"><input type="hidden" name="period_month" value="${month}">
        <button type="submit" class="btn btn-light">${icon('copy')}<span class="d-none d-sm-inline">Salin bulan lalu</span></button>
      </form>` : ''}
    <button type="button" class="btn btn-primary" data-bs-toggle="modal" data-bs-target="#budgetModal" data-title="Tambah Anggaran"
            data-fill="${fillNew}">
      ${icon('plus')}<span>Anggaran</span>
    </button>
  </div>
</div>

${budgets.length ? `<section class="panel budget-summary">
    <div class="d-flex flex-wrap gap-3 align-items-end justify-content-between mb-2">
      <div>
        <span class="text-muted small">Terpakai dari total anggaran</span>
        <div class="fs-4 fw-bold">${e(format_cents(sumSpent))} <span class="text-muted fs-6 fw-semibold">/ ${e(format_cents(sumBudget))}</span></div>
      </div>
      <div class="text-sm-end">
        <span class="text-muted small d-block">Sisa</span>
        <div class="fw-bold ${sumBudget - sumSpent < 0 ? 'text-expense' : 'text-income'}">${e(format_cents(sumBudget - sumSpent))}</div>
      </div>
    </div>
    <div class="bar lg bar-${e(progress_level(sumPct))}"><span style="width:${Math.min(100, sumPct)}%"></span></div>
    ${over || warn ? `<div class="budget-alerts">
        ${over ? `<span class="alert-chip over">${icon('circle-x', 'ic-sm')} ${over} kategori melebihi anggaran</span>` : ''}
        ${warn ? `<span class="alert-chip warn">${icon('circle-exclamation-point', 'ic-sm')} ${warn} kategori mencapai 80%</span>` : ''}
      </div>` : ''}
  </section>

  <div class="budget-grid">
    ${budgets.map((b) => `<article class="budget-card level-${e(b.level)}">
        <div class="d-flex align-items-center gap-2">
          ${cat_chip(b.icon, b.color)}
          <div class="grow">
            <h3>${e(b.category_name)}</h3>
            <small>${e(dotComma(b.pct))}% terpakai</small>
          </div>
          <div class="dropdown">
            <button class="btn-icon sm" data-bs-toggle="dropdown" aria-label="Aksi">${icon('ellipsis-vertical')}</button>
            <ul class="dropdown-menu dropdown-menu-end">
              <li><a class="dropdown-item" href="${e(url('transactions', { category_id: b.category_id, date_from: mFrom, date_to: mTo }))}">${icon('list')} Lihat transaksi</a></li>
              <li><button type="button" class="dropdown-item" data-bs-toggle="modal" data-bs-target="#budgetModal" data-title="Edit Anggaran"
                    data-fill="${json_attr({ op: 'update', id: Number(b.id), category_id: Number(b.category_id), amount: money_input(b.amount), period_year: String(b.period_year), period_month: String(b.period_month) })}">${icon('pencil')} Edit</button></li>
              <li>
                <form method="post" action="${e(action_url('budget-store'))}" data-confirm="Hapus anggaran ${e(b.category_name)}?">
                  ${csrf_field()}${return_field()}
                  <input type="hidden" name="op" value="delete"><input type="hidden" name="id" value="${Number(b.id)}">
                  <button type="submit" class="dropdown-item text-danger">${icon('trash')} Hapus</button>
                </form>
              </li>
            </ul>
          </div>
        </div>
        <div class="bar bar-${e(b.level)} my-3"><span style="width:${Math.min(100, b.pct)}%"></span></div>
        <dl class="budget-figs">
          <div><dt>Anggaran</dt><dd>${e(format_cents(b.amount_c))}</dd></div>
          <div><dt>Terpakai</dt><dd>${e(format_cents(b.spent_c))}</dd></div>
          <div><dt>Sisa</dt><dd class="${b.remaining_c < 0 ? 'text-expense' : ''}">${e(format_cents(b.remaining_c))}</dd></div>
        </dl>
        ${b.level === 'over' ? `<p class="budget-msg over">${icon('circle-x', 'ic-sm')} Melebihi anggaran ${e(format_cents(-b.remaining_c))}</p>`
    : (b.level === 'warn' ? `<p class="budget-msg warn">${icon('circle-exclamation-point', 'ic-sm')} Penggunaan sudah mencapai 80%</p>` : '')}
      </article>`).join('\n    ')}
  </div>` : `<section class="panel">
    ${empty_state('chart-pie', 'Belum ada anggaran bulan ini', 'Tentukan batas pengeluaran per kategori agar belanja tetap terkendali.',
    '<button type="button" class="btn btn-primary btn-sm" data-bs-toggle="modal" data-bs-target="#budgetModal" data-title="Tambah Anggaran" data-fill="' + fillNew + '">' + icon('plus') + ' Buat anggaran</button>')}
  </section>`}

<div class="modal fade" id="budgetModal" tabindex="-1" aria-hidden="true">
  <div class="modal-dialog modal-dialog-centered modal-fullscreen-sm-down">
    <form class="modal-content" method="post" action="${e(action_url('budget-store'))}" novalidate>
      ${csrf_field()}${return_field()}
      <input type="hidden" name="op" value="create"><input type="hidden" name="id" value="">
      <div class="modal-header">
        <h2 class="modal-title" data-modal-title>Tambah Anggaran</h2>
        <button type="button" class="btn-icon" data-bs-dismiss="modal" aria-label="Tutup">${icon('x')}</button>
      </div>
      <div class="modal-body">
        <div class="mb-3">
          <label class="form-label" for="bCat">Kategori pengeluaran</label>
          <select class="form-select" id="bCat" name="category_id" required>
            <option value="">Pilih kategori</option>
            ${expenseCats.map((c) => `<option value="${Number(c.id)}">${e(c.name)}</option>`).join('')}
          </select>
        </div>
        <label class="form-label" for="bAmount">Nominal anggaran</label>
        <div class="amount-field mb-3">
          <span class="amount-prefix">${e(currency_symbol())}</span>
          <input type="text" class="form-control js-money" id="bAmount" name="amount" inputmode="decimal" placeholder="0" required maxlength="22">
        </div>
        <div class="row g-3">
          <div class="col-7">
            <label class="form-label" for="bMonth">Bulan</label>
            <select class="form-select" id="bMonth" name="period_month">
              ${range(1, 12).map((m) => `<option value="${m}">${e(FIN_MONTHS[m])}</option>`).join('')}
            </select>
          </div>
          <div class="col-5">
            <label class="form-label" for="bYear">Tahun</label>
            <select class="form-select" id="bYear" name="period_year">
              ${range(nowY + 2, nowY - 5, -1).map((y) => `<option value="${y}">${y}</option>`).join('')}
            </select>
          </div>
        </div>
      </div>
      <div class="modal-footer sticky-footer">
        <button type="button" class="btn btn-light" data-bs-dismiss="modal">Batal</button>
        <button type="submit" class="btn btn-primary flex-grow-1 flex-sm-grow-0">Simpan</button>
      </div>
    </form>
  </div>
</div>

`;
  return { pageSubtitle: 'Batas belanja ' + month_label(year, month), body };
}

/* =====================================================================
 *  KATEGORI
 * ===================================================================== */

async function categoriesPage() {
  const U = uid();
  const tab = ctx().query.type === 'income' ? 'income' : 'expense';
  const cats = await q_all(
    `SELECT c.*,
        (SELECT COUNT(*) FROM transactions t WHERE t.category_id = c.id) AS tx_count,
        (SELECT COUNT(*) FROM budgets b WHERE b.category_id = c.id) AS budget_count
     FROM categories c WHERE c.user_id = ? ORDER BY c.name`, [U]);
  const groups = { expense: [], income: [] };
  cats.forEach((c) => groups[c.type].push(c));

  const body = `
<div class="page-actions">
  <div class="type-tabs">
    <a href="${e(url('categories', { type: 'expense' }))}" class="${tab === 'expense' ? 'active' : ''}">Pengeluaran <span class="count">${groups.expense.length}</span></a>
    <a href="${e(url('categories', { type: 'income' }))}" class="${tab === 'income' ? 'active' : ''}">Pemasukan <span class="count">${groups.income.length}</span></a>
  </div>
  <button type="button" class="btn btn-primary" data-bs-toggle="modal" data-bs-target="#catModal"
          data-fill="${json_attr({ op: 'create', type: tab, icon: 'ellipsis', color: '#2F6BFF' })}" data-title="Tambah Kategori">
    ${icon('plus')}<span>Kategori</span>
  </button>
</div>

<section class="panel p-0">
  ${groups[tab].length ? `<ul class="cat-list">
      ${groups[tab].map((c) => {
    const used = Number(c.tx_count);
    const bc = Number(c.budget_count);
    const confirmMsg = used ? 'Kategori ini dipakai ' + used + ' transaksi dan tidak dapat dihapus. Pindahkan transaksinya ke kategori lain terlebih dahulu.'
      : 'Hapus kategori ' + c.name + '?' + (bc ? ' Anggaran terkait juga ikut terhapus.' : '');
    return `<li>
          ${cat_chip(c.icon, c.color, 'lg')}
          <div class="grow">
            <strong>${e(c.name)}</strong>
            <small>${used ? used + ' transaksi' : 'Belum dipakai'}${bc ? ' · ' + bc + ' anggaran' : ''}</small>
          </div>
          <button type="button" class="btn-icon sm" data-bs-toggle="modal" data-bs-target="#catModal" data-title="Edit Kategori" aria-label="Edit"
                  data-fill="${json_attr({ op: 'update', id: Number(c.id), name: c.name, type: c.type, icon: c.icon, color: c.color })}">
            ${icon('pencil')}
          </button>
          <form method="post" action="${e(action_url('category-store'))}"
                data-confirm="${e(confirmMsg)}"
                ${used ? 'data-confirm-block="1"' : ''}>
            ${csrf_field()}${return_field()}
            <input type="hidden" name="op" value="delete"><input type="hidden" name="id" value="${Number(c.id)}">
            <button type="submit" class="btn-icon sm danger" aria-label="Hapus">${icon('trash')}</button>
          </form>
        </li>`;
  }).join('\n      ')}
    </ul>` : empty_state('tags', 'Belum ada kategori', 'Tambahkan kategori untuk mengelompokkan transaksi.')}
</section>

<div class="modal fade" id="catModal" tabindex="-1" aria-hidden="true">
  <div class="modal-dialog modal-dialog-centered modal-fullscreen-sm-down">
    <form class="modal-content" method="post" action="${e(action_url('category-store'))}">
      ${csrf_field()}${return_field()}
      <input type="hidden" name="op" value="create"><input type="hidden" name="id" value="">
      <div class="modal-header">
        <h2 class="modal-title" data-modal-title>Tambah Kategori</h2>
        <button type="button" class="btn-icon" data-bs-dismiss="modal" aria-label="Tutup">${icon('x')}</button>
      </div>
      <div class="modal-body">
        <div class="mb-3">
          <label class="form-label" for="catName">Nama kategori</label>
          <input type="text" class="form-control" id="catName" name="name" maxlength="60" required>
        </div>
        <div class="mb-3">
          <label class="form-label" for="catType">Jenis</label>
          <select class="form-select" id="catType" name="type">
            <option value="expense">Pengeluaran</option>
            <option value="income">Pemasukan</option>
          </select>
          <div class="form-text">Jenis tidak dapat diubah jika kategori sudah dipakai transaksi.</div>
        </div>
        <label class="form-label">Ikon</label>
        <div class="icon-picker mb-3">
          ${FIN_CATEGORY_ICONS.map((ic) => `<input type="radio" class="btn-check" name="icon" id="ic-${e(ic)}" value="${e(ic)}">
            <label for="ic-${e(ic)}" title="${e(ic)}">${icon(ic)}</label>`).join('\n          ')}
        </div>
        <label class="form-label" for="catColor">Warna</label>
        <div class="color-picker">
          ${FIN_COLORS.map((col) => `<button type="button" class="swatch" style="--c:${e(col)}" data-color="${e(col)}" aria-label="Warna ${e(col)}"></button>`).join('\n          ')}
          <input type="color" class="form-control form-control-color" id="catColor" name="color" value="#2F6BFF" title="Warna khusus">
        </div>
      </div>
      <div class="modal-footer sticky-footer">
        <button type="button" class="btn btn-light" data-bs-dismiss="modal">Batal</button>
        <button type="submit" class="btn btn-primary flex-grow-1 flex-sm-grow-0">Simpan</button>
      </div>
    </form>
  </div>
</div>

`;
  return { pageSubtitle: 'Kelompokkan transaksi dengan ikon dan warna', body };
}

/* =====================================================================
 *  TABUNGAN
 * ===================================================================== */

async function savingsPage() {
  const U = uid();
  const statuses = { active: 'Aktif', completed: 'Tercapai', cancelled: 'Dibatalkan' };
  let status = ctx().query.status || 'active';
  if (status !== 'all' && !statuses[status]) status = 'active';
  const goals = await savings_with_progress(U, status === 'all' ? null : status);
  const counts = { all: 0, active: 0, completed: 0, cancelled: 0 };
  (await q_all('SELECT status, COUNT(*) AS n FROM savings_goals WHERE user_id = ? GROUP BY status', [U]))
    .forEach((r) => { counts[r.status] = Number(r.n); counts.all += Number(r.n); });
  const totalSaved = (await savings_with_progress(U, 'active')).reduce((s, g) => s + g.collected_c, 0);

  const contribs = {};
  if (goals.length) {
    const ids = goals.map((g) => Number(g.id));
    const ph = ids.map(() => '?').join(',');
    (await q_all(`SELECT * FROM goal_contributions WHERE user_id = ? AND goal_id IN (${ph}) ORDER BY contribution_date DESC, id DESC`, [U].concat(ids)))
      .forEach((c) => { (contribs[Number(c.goal_id)] = contribs[Number(c.goal_id)] || []).push(c); });
  }
  const badge = { active: 'text-bg-primary', completed: 'text-bg-success', cancelled: 'text-bg-secondary' };

  const body = `
<div class="page-actions">
  <div class="type-tabs scroll">
    ${[['active', 'Aktif'], ['completed', 'Tercapai'], ['cancelled', 'Dibatalkan'], ['all', 'Semua']].map(([k, lbl]) => `<a href="${e(url('savings', { status: k }))}" class="${status === k ? 'active' : ''}">${e(lbl)} <span class="count">${counts[k]}</span></a>`).join('\n    ')}
  </div>
  <button type="button" class="btn btn-primary" data-bs-toggle="modal" data-bs-target="#goalModal" data-title="Target Baru"
          data-fill="${json_attr({ op: 'create', status: 'active' })}">
    ${icon('plus')}<span>Target</span>
  </button>
</div>

<div class="total-chip mb-3"><span>Dana terkumpul (target aktif)</span><strong>${e(format_cents(totalSaved))}</strong></div>

${goals.length ? `<div class="goal-grid">
    ${goals.map((g) => {
    const gid = Number(g.id);
    const remaining = Math.max(0, g.target_c - g.collected_c);
    const daysLeft = g.deadline ? daysBetween(today(), g.deadline) : null;
    const hist = contribs[gid] || [];
    return `<article class="goal-card status-${e(g.status)}">
        <div class="d-flex align-items-start gap-2">
          <span class="goal-ic">${icon(g.status === 'completed' ? 'circle-check' : 'target')}</span>
          <div class="grow">
            <h3>${e(g.name)}</h3>
            <span class="badge ${badge[g.status]}">${e(statuses[g.status])}</span>
            ${daysLeft !== null && g.status === 'active' ? `<span class="small ${daysLeft < 0 ? 'text-expense' : 'text-muted'} ms-1">
                ${daysLeft < 0 ? 'Lewat ' + Math.abs(daysLeft) + ' hari' : (daysLeft === 0 ? 'Jatuh tempo hari ini' : daysLeft + ' hari lagi')}
              </span>` : ''}
          </div>
          <div class="dropdown">
            <button class="btn-icon sm" data-bs-toggle="dropdown" aria-label="Aksi">${icon('ellipsis-vertical')}</button>
            <ul class="dropdown-menu dropdown-menu-end">
              <li><button type="button" class="dropdown-item" data-bs-toggle="modal" data-bs-target="#goalModal" data-title="Edit Target"
                    data-fill="${json_attr({ op: 'update', id: gid, name: g.name, target_amount: money_input(g.target_amount), deadline: g.deadline ? String(g.deadline) : '', description: g.description ? String(g.description) : '', status: g.status })}">${icon('pencil')} Edit</button></li>
              <li>
                <form method="post" action="${e(action_url('savings-store'))}" data-confirm="Hapus target ${e(g.name)} beserta seluruh riwayat kontribusinya?">
                  ${csrf_field()}${return_field()}
                  <input type="hidden" name="op" value="delete"><input type="hidden" name="id" value="${gid}">
                  <button type="submit" class="dropdown-item text-danger">${icon('trash')} Hapus</button>
                </form>
              </li>
            </ul>
          </div>
        </div>
        ${g.description ? `<p class="goal-desc">${e(g.description)}</p>` : ''}
        <div class="goal-amounts">
          <strong>${e(format_cents(g.collected_c))}</strong>
          <span>dari ${e(format_cents(g.target_c))}</span>
        </div>
        <div class="bar lg bar-goal"><span style="width:${Math.min(100, g.pct)}%"></span></div>
        <div class="d-flex justify-content-between small text-muted mt-1">
          <span>${e(dotComma(g.pct))}%</span>
          <span>${remaining > 0 ? 'Kurang ' + e(format_cents(remaining)) : 'Target tercapai'}${g.deadline ? ' · ' + e(fmt_date(g.deadline)) : ''}</span>
        </div>
        <div class="goal-actions">
          ${g.status !== 'cancelled' ? `<button type="button" class="btn btn-primary btn-sm" data-bs-toggle="modal" data-bs-target="#contribModal" data-title="Tambah Dana · ${e(g.name)}"
                    data-fill="${json_attr({ goal_id: gid, type: 'deposit' })}">${icon('plus')} Tambah dana</button>
            <button type="button" class="btn btn-light btn-sm" data-bs-toggle="modal" data-bs-target="#contribModal" data-title="Tarik Dana · ${e(g.name)}"
                    data-fill="${json_attr({ goal_id: gid, type: 'withdraw' })}"${g.collected_c <= 0 ? ' disabled' : ''}>${icon('arrow-up-right')} Tarik</button>` : ''}
          <button type="button" class="btn btn-link btn-sm ms-auto" data-bs-toggle="collapse" data-bs-target="#hist${gid}" aria-expanded="false">
            Riwayat (${hist.length})
          </button>
        </div>
        <div class="collapse" id="hist${gid}">
          ${hist.length ? `<ul class="contrib-list">
              ${hist.map((c) => `<li>
                  <span class="${c.type === 'deposit' ? 'text-income' : 'text-expense'} fw-semibold">${e((c.type === 'deposit' ? '+' : '-') + money(c.amount))}</span>
                  <small class="grow">${e(fmt_date(c.contribution_date))}${c.note ? ' · ' + e(c.note) : ''}</small>
                  <form method="post" action="${e(action_url('savings-store'))}" data-confirm="Hapus catatan kontribusi ini?">
                    ${csrf_field()}${return_field()}
                    <input type="hidden" name="op" value="delete_contribution"><input type="hidden" name="id" value="${Number(c.id)}">
                    <button type="submit" class="btn-icon sm danger" aria-label="Hapus">${icon('x')}</button>
                  </form>
                </li>`).join('\n              ')}
            </ul>` : '<p class="small text-muted mt-2 mb-0">Belum ada kontribusi.</p>'}
        </div>
      </article>`;
  }).join('\n    ')}
  </div>` : `<section class="panel">
    ${empty_state('piggy-bank', 'Belum ada target di sini', 'Buat target seperti dana darurat, laptop baru, atau liburan.')}
  </section>`}

<div class="modal fade" id="goalModal" tabindex="-1" aria-hidden="true">
  <div class="modal-dialog modal-dialog-centered modal-fullscreen-sm-down">
    <form class="modal-content" method="post" action="${e(action_url('savings-store'))}" novalidate>
      ${csrf_field()}${return_field()}
      <input type="hidden" name="op" value="create"><input type="hidden" name="id" value="">
      <div class="modal-header">
        <h2 class="modal-title" data-modal-title>Target Baru</h2>
        <button type="button" class="btn-icon" data-bs-dismiss="modal" aria-label="Tutup">${icon('x')}</button>
      </div>
      <div class="modal-body">
        <div class="mb-3">
          <label class="form-label" for="gName">Nama target</label>
          <input type="text" class="form-control" id="gName" name="name" maxlength="100" placeholder="Contoh: Dana darurat" required>
        </div>
        <label class="form-label" for="gTarget">Nominal target</label>
        <div class="amount-field mb-3">
          <span class="amount-prefix">${e(currency_symbol())}</span>
          <input type="text" class="form-control js-money" id="gTarget" name="target_amount" inputmode="decimal" placeholder="0" required maxlength="22">
        </div>
        <div class="row g-3 mb-3">
          <div class="col-12 col-sm-6">
            <label class="form-label" for="gDeadline">Deadline <span class="text-muted fw-normal">(opsional)</span></label>
            <input type="date" class="form-control" id="gDeadline" name="deadline">
          </div>
          <div class="col-12 col-sm-6">
            <label class="form-label" for="gStatus">Status</label>
            <select class="form-select" id="gStatus" name="status">
              ${Object.keys(statuses).map((k) => `<option value="${e(k)}">${e(statuses[k])}</option>`).join('')}
            </select>
          </div>
        </div>
        <label class="form-label" for="gDesc">Deskripsi <span class="text-muted fw-normal">(opsional)</span></label>
        <textarea class="form-control" id="gDesc" name="description" rows="2" maxlength="255"></textarea>
      </div>
      <div class="modal-footer sticky-footer">
        <button type="button" class="btn btn-light" data-bs-dismiss="modal">Batal</button>
        <button type="submit" class="btn btn-primary flex-grow-1 flex-sm-grow-0">Simpan</button>
      </div>
    </form>
  </div>
</div>

<div class="modal fade" id="contribModal" tabindex="-1" aria-hidden="true">
  <div class="modal-dialog modal-dialog-centered modal-fullscreen-sm-down">
    <form class="modal-content" method="post" action="${e(action_url('savings-store'))}" novalidate>
      ${csrf_field()}${return_field()}
      <input type="hidden" name="op" value="contribute"><input type="hidden" name="goal_id" value="">
      <div class="modal-header">
        <h2 class="modal-title" data-modal-title>Tambah Dana</h2>
        <button type="button" class="btn-icon" data-bs-dismiss="modal" aria-label="Tutup">${icon('x')}</button>
      </div>
      <div class="modal-body">
        <div class="segmented mb-3">
          <input type="radio" class="btn-check" name="type" id="cDep" value="deposit" checked>
          <label for="cDep" class="seg-income">${icon('plus')} Setor</label>
          <input type="radio" class="btn-check" name="type" id="cWd" value="withdraw">
          <label for="cWd" class="seg-expense">${icon('arrow-up-right')} Tarik</label>
        </div>
        <label class="form-label" for="cAmount">Nominal</label>
        <div class="amount-field mb-3">
          <span class="amount-prefix">${e(currency_symbol())}</span>
          <input type="text" class="form-control js-money" id="cAmount" name="amount" inputmode="decimal" placeholder="0" required maxlength="22">
        </div>
        <div class="row g-3">
          <div class="col-12 col-sm-6">
            <label class="form-label" for="cDate">Tanggal</label>
            <input type="date" class="form-control" id="cDate" name="contribution_date" value="${e(today())}" required>
          </div>
          <div class="col-12 col-sm-6">
            <label class="form-label" for="cNote">Catatan</label>
            <input type="text" class="form-control" id="cNote" name="note" maxlength="255" placeholder="Opsional">
          </div>
        </div>
        <p class="form-text mt-3 mb-0">Kontribusi tabungan adalah alokasi dana internal dan tidak tercatat sebagai pengeluaran.</p>
      </div>
      <div class="modal-footer sticky-footer">
        <button type="button" class="btn btn-light" data-bs-dismiss="modal">Batal</button>
        <button type="submit" class="btn btn-primary flex-grow-1 flex-sm-grow-0">Simpan</button>
      </div>
    </form>
  </div>
</div>

`;
  return { pageSubtitle: 'Alokasikan dana untuk tujuan finansial', body };
}

/* =====================================================================
 *  PENGATURAN
 * ===================================================================== */

async function settingsPage(user) {
  const U = uid();
  const S = settings();
  const old = ctx().old || {};
  const account = await q_one('SELECT created_at, last_login_at FROM users WHERE id = ?', [U]);
  const stats = await q_one(
    `SELECT (SELECT COUNT(*) FROM transactions WHERE user_id = ?) AS tx,
            (SELECT COUNT(*) FROM wallets WHERE user_id = ?) AS wallets,
            (SELECT COUNT(*) FROM categories WHERE user_id = ?) AS cats`, [U, U, U]);
  const lastLogin = account.last_login_at ? fmt_date(String(account.last_login_at).slice(0, 10)) + ' ' + String(account.last_login_at).slice(11, 16) : '-';

  const body = `
<div class="row g-3 g-lg-4">
  <div class="col-12 col-xl-7 d-flex flex-column gap-3 gap-lg-4">
    <section class="panel">
      <div class="panel-head"><h2>${icon('user', 'ic-sm')} Profil</h2></div>
      <form method="post" action="${e(action_url('settings-store'))}" novalidate>
        ${csrf_field()}${return_field()}<input type="hidden" name="op" value="profile">
        <div class="row g-3">
          <div class="col-12 col-md-6">
            <label class="form-label" for="sName">Nama</label>
            <input type="text" class="form-control" id="sName" name="name" maxlength="100" value="${e(old.name !== undefined ? old.name : user.name)}" required autocomplete="name">
          </div>
          <div class="col-12 col-md-6">
            <label class="form-label" for="sEmail">Email</label>
            <input type="email" class="form-control" id="sEmail" name="email" maxlength="190" value="${e(old.email !== undefined ? old.email : user.email)}" required autocomplete="email">
          </div>
        </div>
        <button type="submit" class="btn btn-primary mt-3">Simpan profil</button>
      </form>
    </section>

    <section class="panel">
      <div class="panel-head"><h2>${icon('lock', 'ic-sm')} Ubah password</h2></div>
      <form method="post" action="${e(action_url('settings-store'))}" novalidate>
        ${csrf_field()}${return_field()}<input type="hidden" name="op" value="password">
        <input type="text" name="username" value="${e(user.email)}" autocomplete="username" hidden>
        <div class="row g-3">
          <div class="col-12">
            <label class="form-label" for="pCur">Password saat ini</label>
            <input type="password" class="form-control" id="pCur" name="current_password" required autocomplete="current-password">
          </div>
          <div class="col-12 col-md-6">
            <label class="form-label" for="pNew">Password baru</label>
            <input type="password" class="form-control" id="pNew" name="new_password" minlength="8" maxlength="72" required autocomplete="new-password">
            <div class="form-text">Minimal 8 karakter, berisi huruf dan angka.</div>
          </div>
          <div class="col-12 col-md-6">
            <label class="form-label" for="pNew2">Ulangi password baru</label>
            <input type="password" class="form-control" id="pNew2" name="new_password_confirm" minlength="8" maxlength="72" required autocomplete="new-password">
          </div>
        </div>
        <button type="submit" class="btn btn-primary mt-3">Ubah password</button>
      </form>
    </section>

    <section class="panel">
      <div class="panel-head"><h2>${icon('settings', 'ic-sm')} Preferensi</h2></div>
      <form method="post" action="${e(action_url('settings-store'))}">
        ${csrf_field()}${return_field()}<input type="hidden" name="op" value="preferences">
        <div class="row g-3">
          <div class="col-12 col-md-6">
            <label class="form-label" for="sCur">Mata uang</label>
            <select class="form-select" id="sCur" name="currency">
              ${Object.keys(FIN_CURRENCIES).map((code) => `<option value="${e(code)}"${selected(code, S.currency)}>${e(FIN_CURRENCIES[code].label)}</option>`).join('')}
            </select>
            <div class="form-text">Hanya mengubah format tampilan, bukan konversi nilai.</div>
          </div>
          <div class="col-12 col-md-6">
            <label class="form-label" for="sDate">Format tanggal</label>
            <select class="form-select" id="sDate" name="date_format">
              ${Object.keys(FIN_DATE_FORMATS).map((fmt) => `<option value="${e(fmt)}"${selected(fmt, S.date_format)}>${e(FIN_DATE_FORMATS[fmt])}</option>`).join('')}
            </select>
          </div>
          <div class="col-12">
            <label class="form-label">Tema</label>
            <div class="segmented" style="max-width:320px">
              <input type="radio" class="btn-check" name="theme" id="thLight" value="light"${checked(S.theme === 'light')}>
              <label for="thLight">${icon('sun')} Terang</label>
              <input type="radio" class="btn-check" name="theme" id="thDark" value="dark"${checked(S.theme === 'dark')}>
              <label for="thDark">${icon('moon')} Gelap</label>
            </div>
          </div>
        </div>
        <button type="submit" class="btn btn-primary mt-3">Simpan preferensi</button>
      </form>
    </section>
  </div>

  <div class="col-12 col-xl-5 d-flex flex-column gap-3 gap-lg-4">
    <section class="panel">
      <div class="panel-head"><h2>${icon('shield-check', 'ic-sm')} Akun</h2></div>
      <dl class="info-list">
        <div><dt>Dibuat</dt><dd>${e(fmt_date(String(account.created_at).slice(0, 10)))}</dd></div>
        <div><dt>Login terakhir</dt><dd>${e(lastLogin)}</dd></div>
        <div><dt>Transaksi</dt><dd>${Number(stats.tx)}</dd></div>
        <div><dt>Dompet / Kategori</dt><dd>${Number(stats.wallets)} / ${Number(stats.cats)}</dd></div>
        <div><dt>Versi</dt><dd>FINORA ${e(APP.version)}</dd></div>
      </dl>
      <form method="post" action="/logout.php" data-confirm="Keluar dari FINORA?" data-confirm-ok="Keluar">
        ${csrf_field()}
        <button type="submit" class="btn btn-outline-danger w-100">${icon('log-out')} Keluar</button>
      </form>
    </section>
  </div>
</div>

`;
  return { pageSubtitle: 'Profil, keamanan, dan preferensi', body };
}

/* =====================================================================
 *  LAPORAN
 * ===================================================================== */

const REPORT_TYPES = { daily: 'Harian', weekly: 'Mingguan', monthly: 'Bulanan', yearly: 'Tahunan' };

function csvLine(row) {
  return row.map((f) => {
    const s = String(f === null || f === undefined ? '' : f);
    return /[;"\\\n\r\t ]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }).join(';');
}

async function reportsPage(user) {
  const U = uid();
  const Q = ctx().query;
  const rtype = REPORT_TYPES[Q.type] ? Q.type : 'monthly';
  const date = valid_date(Q.date) ? Q.date : today();
  const year = clamp_year(Q.year !== undefined ? Q.year : curYear());
  const month = clamp_month(Q.month !== undefined ? Q.month : curMonth());
  let from, to, label, prevQ, nextQ;
  switch (rtype) {
    case 'daily':
      from = to = date;
      label = fmt_date(date, 'j F Y');
      prevQ = { date: addDays(date, -1) };
      nextQ = { date: addDays(date, 1) };
      break;
    case 'weekly': {
      const dow = dowIso(date);
      from = addDays(date, -(dow - 1));
      to = addDays(from, 6);
      label = short_date(from) + ' – ' + fmt_date(to, 'd M Y');
      prevQ = { date: addDays(from, -7) };
      nextQ = { date: addDays(from, 7) };
      break;
    }
    case 'yearly':
      from = year + '-01-01';
      to = year + '-12-31';
      label = 'Tahun ' + year;
      prevQ = { year: year - 1 };
      nextQ = { year: year + 1 };
      break;
    default: {
      [from, to] = month_range(year, month);
      label = month_label(year, month);
      const [py, pm] = ymdParts(addMonths(from, -1));
      const [ny, nm] = ymdParts(addMonths(from, 1));
      prevQ = { year: py, month: pm };
      nextQ = { year: ny, month: nm };
    }
  }

  const totals = await period_totals(U, from, to);
  const net = totals.income - totals.expense;
  const byCat = await expense_by_category(U, from, to);
  const incomeByCat = await q_all(
    `SELECT c.name, c.color, c.icon, SUM(t.amount) AS total FROM transactions t JOIN categories c ON c.id = t.category_id
     WHERE t.user_id = ? AND t.type = 'income' AND t.transaction_date BETWEEN ? AND ? GROUP BY c.id, c.name, c.color, c.icon ORDER BY total DESC`,
    [U, from, to]);

  let buckets = [];
  if (rtype === 'yearly') {
    (await monthly_series(U, year, 12, 12)).forEach((r) => buckets.push({ label: FIN_MONTHS_SHORT[r.month], income: r.income, expense: r.expense }));
  } else if (rtype !== 'daily') {
    const daily = {};
    (await q_all(
      `SELECT transaction_date AS d,
              COALESCE(SUM(CASE WHEN type = 'income' THEN amount END), 0) AS income,
              COALESCE(SUM(CASE WHEN type = 'expense' THEN amount END), 0) AS expense
       FROM transactions WHERE user_id = ? AND transaction_date BETWEEN ? AND ? GROUP BY transaction_date`, [U, from, to]))
      .forEach((r) => { daily[r.d] = r; });
    for (let d = from; d <= to; d = addDays(d, 1)) {
      const dayNum = ymdParts(d)[2];
      buckets.push({
        label: rtype === 'weekly' ? FIN_DAYS_SHORT[dowNum(d)] + ' ' + dayNum : String(dayNum),
        income: db_to_cents(daily[d] ? daily[d].income : 0),
        expense: db_to_cents(daily[d] ? daily[d].expense : 0),
      });
    }
  }

  const [toY, toM] = ymdParts(to);
  const compare = await monthly_series(U, toY, toM, 12);

  const t0 = today();
  const endForAvg = to < t0 ? to : t0;
  const days = Math.max(1, daysBetween(from, endForAvg) + 1);
  const avgExpense = from > t0 ? 0 : idiv(idiv(totals.expense, days) + 50, 100) * 100;

  const txQuery = `SELECT t.*, c.name AS category_name, c.icon, c.color, w.name AS wallet_name
                   FROM transactions t JOIN categories c ON c.id = t.category_id JOIN wallets w ON w.id = t.wallet_id
                   WHERE t.user_id = ? AND t.transaction_date BETWEEN ? AND ?
                   ORDER BY t.transaction_date DESC, t.id DESC`;

  /* ---- Ekspor CSV (kompatibel Excel: UTF-8 BOM, pemisah titik koma) ---- */
  if (Q.export === 'csv') {
    const csvSafe = (v) => (/^[=+\-@\t\r]/.test(String(v)) ? "'" + v : String(v));
    const num = (c) => {
      const neg = c < 0; c = Math.abs(c);
      return (neg ? '-' : '') + Math.floor(c / 100) + ',' + String(c % 100).padStart(2, '0');
    };
    const lines = [];
    const put = (row) => lines.push(csvLine(row));
    put(['Laporan Keuangan FINORA']);
    put(['Periode', REPORT_TYPES[rtype] + ' - ' + label, fmt_date(from, 'd/m/Y') + ' s.d. ' + fmt_date(to, 'd/m/Y')]);
    put(['Mata uang', settings().currency]);
    put([]);
    put(['Total pemasukan', num(totals.income)]);
    put(['Total pengeluaran', num(totals.expense)]);
    put(['Arus kas bersih', num(net)]);
    put([]);
    put(['Pengeluaran per kategori']);
    put(['Kategori', 'Total', 'Persentase']);
    byCat.forEach((c) => { const cc = db_to_cents(c.total); put([csvSafe(c.name), num(cc), dotComma(percent_of(cc, totals.expense)) + '%']); });
    put([]);
    put(['Daftar transaksi']);
    put(['Tanggal', 'Jenis', 'Kategori', 'Dompet', 'Catatan', 'Nominal']);
    (await q_all(txQuery, [U, from, to])).forEach((t) => {
      const c = db_to_cents(t.amount);
      put([fmt_date(t.transaction_date, 'd/m/Y'), t.type === 'income' ? 'Pemasukan' : 'Pengeluaran', csvSafe(t.category_name), csvSafe(t.wallet_name), csvSafe(t.note || ''), num(t.type === 'income' ? c : -c)]);
    });
    return {
      raw: true,
      contentType: 'text/csv; charset=utf-8',
      headers: { 'Content-Disposition': 'attachment; filename="finora-laporan-' + from.replace(/-/g, '') + '-' + to.replace(/-/g, '') + '.csv"' },
      body: '\uFEFF' + lines.join('\r\n') + '\r\n',
    };
  }

  const baseQ = Object.assign({ type: rtype },
    rtype === 'daily' || rtype === 'weekly' ? { date } : (rtype === 'yearly' ? { year } : { year, month }));

  /* ---- Tampilan cetak / simpan PDF ---- */
  if (Q.print !== undefined) {
    const allTx = await q_all(txQuery, [U, from, to]);
    const html = `<!DOCTYPE html>
<html lang="id" data-bs-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Laporan ${e(label)} · FINORA</title>
<meta name="robots" content="noindex">
<link rel="stylesheet" href="${e(asset('css/style.css'))}">
</head>
<body class="print-body" data-autoprint="1">
<div class="print-toolbar no-print">
  <a href="${e(url('reports', baseQ))}">&larr; Kembali</a>
  <button type="button" data-print>Cetak / Simpan PDF</button>
</div>
<article class="print-doc">
  <header class="print-head">
    <div><strong class="print-brand">FINORA</strong><span>Laporan Keuangan ${e(REPORT_TYPES[rtype])}</span></div>
    <div class="text-end"><strong>${e(label)}</strong><span>${e(fmt_date(from, 'j F Y'))} – ${e(fmt_date(to, 'j F Y'))}</span></div>
  </header>
  <p class="print-meta">Pemilik: ${e(user.name)} · Dicetak ${e(fmt_date(today(), 'j F Y'))} ${curHM()} WIB</p>
  <table class="print-table summary">
    <tr><th>Total pemasukan</th><td>${e(format_cents(totals.income))}</td></tr>
    <tr><th>Total pengeluaran</th><td>${e(format_cents(totals.expense))}</td></tr>
    <tr><th>Arus kas bersih</th><td><strong>${e(format_cents(net, true))}</strong></td></tr>
    <tr><th>Jumlah transaksi</th><td>${totals.count}</td></tr>
  </table>
  <h2>Pengeluaran per kategori</h2>
  <table class="print-table">
    <thead><tr><th>Kategori</th><th class="r">Total</th><th class="r">%</th></tr></thead>
    <tbody>
    ${byCat.map((c) => { const cc = db_to_cents(c.total); return `<tr><td>${e(c.name)}</td><td class="r">${e(format_cents(cc))}</td><td class="r">${e(dotComma(percent_of(cc, totals.expense)))}%</td></tr>`; }).join('\n    ')}
    ${!byCat.length ? '<tr><td colspan="3">Tidak ada pengeluaran.</td></tr>' : ''}
    </tbody>
  </table>
  <h2>Perbandingan 12 bulan</h2>
  <table class="print-table">
    <thead><tr><th>Bulan</th><th class="r">Pemasukan</th><th class="r">Pengeluaran</th><th class="r">Bersih</th></tr></thead>
    <tbody>
    ${compare.map((r) => `<tr><td>${e(month_label(r.year, r.month))}</td><td class="r">${e(format_cents(r.income))}</td><td class="r">${e(format_cents(r.expense))}</td><td class="r">${e(format_cents(r.income - r.expense, true))}</td></tr>`).join('\n    ')}
    </tbody>
  </table>
  <h2>Transaksi</h2>
  <table class="print-table">
    <thead><tr><th>Tanggal</th><th>Kategori</th><th>Dompet</th><th>Catatan</th><th class="r">Nominal</th></tr></thead>
    <tbody>
    ${allTx.map((t) => `<tr><td>${e(fmt_date(t.transaction_date))}</td><td>${e(t.category_name)}</td><td>${e(t.wallet_name)}</td><td>${e(t.note || '')}</td>
        <td class="r">${e((t.type === 'income' ? '+' : '-') + money(t.amount))}</td></tr>`).join('\n    ')}
    ${!allTx.length ? '<tr><td colspan="5">Tidak ada transaksi.</td></tr>' : ''}
    </tbody>
  </table>
  <p class="print-meta">Transfer antar-dompet dan kontribusi tabungan tidak dihitung sebagai pemasukan atau pengeluaran.</p>
</article>
<script src="${e(asset('js/app.js'))}"></script>
</body>
</html>
`;
    return { raw: true, contentType: 'text/html; charset=utf-8', headers: {}, body: html };
  }

  const transactions = await q_all(txQuery + ' LIMIT 50', [U, from, to]);
  const trendChart = {
    type: 'bar',
    labels: buckets.map((b) => b.label),
    datasets: [
      { label: 'Pemasukan', data: buckets.map((b) => b.income / 100), color: 'income' },
      { label: 'Pengeluaran', data: buckets.map((b) => b.expense / 100), color: 'expense' },
    ],
  };
  const catChart = {
    type: 'doughnut',
    labels: byCat.map((r) => r.name),
    datasets: [{ label: 'Pengeluaran', data: byCat.map((r) => db_to_cents(r.total) / 100), colors: byCat.map((r) => r.color) }],
  };
  const compareChart = {
    type: 'line',
    labels: compare.map((r) => r.label),
    datasets: [
      { label: 'Pemasukan', data: compare.map((r) => r.income / 100), color: 'income' },
      { label: 'Pengeluaran', data: compare.map((r) => r.expense / 100), color: 'expense' },
    ],
  };
  const nowY = curYear();
  let prevExp = null;
  const rowsCmp = compare.map((r) => {
    const chg = prevExp !== null && prevExp > 0 ? idiv((r.expense - prevExp) * 1000, prevExp) / 10 : null;
    prevExp = r.expense;
    return Object.assign({}, r, { chg });
  }).reverse();
  const [cmY, cmM] = [toY, toM];

  const body = `
<div class="report-bar">
  <div class="type-tabs">
    ${Object.keys(REPORT_TYPES).map((k) => `<a href="${e(url('reports', { type: k }))}" class="${rtype === k ? 'active' : ''}">${e(REPORT_TYPES[k])}</a>`).join('\n    ')}
  </div>
  <div class="d-flex gap-2">
    <a class="btn btn-light" href="${e(url('reports', Object.assign({}, baseQ, { export: 'csv' })))}">${icon('download')}<span>CSV</span></a>
    <a class="btn btn-light" href="${e(url('reports', Object.assign({}, baseQ, { print: 1 })))}" target="_blank" rel="noopener">${icon('printer')}<span>PDF</span></a>
  </div>
</div>

<form class="period-bar" method="get" action="/index.php">
  <input type="hidden" name="page" value="reports"><input type="hidden" name="type" value="${e(rtype)}">
  <a class="btn-icon" href="${e(url('reports', Object.assign({ type: rtype }, prevQ)))}" aria-label="Periode sebelumnya">${icon('chevron-left')}</a>
  ${rtype === 'daily' || rtype === 'weekly' ? `<input type="date" name="date" class="form-control form-control-sm js-autosubmit" value="${e(date)}" aria-label="Tanggal">` : `
    ${rtype === 'monthly' ? `<select name="month" class="form-select form-select-sm js-autosubmit" aria-label="Bulan">
        ${range(1, 12).map((m) => `<option value="${m}"${selected(m, month)}>${e(FIN_MONTHS[m])}</option>`).join('')}
      </select>` : ''}
    <select name="year" class="form-select form-select-sm js-autosubmit" aria-label="Tahun">
      ${range(nowY + 1, nowY - 8, -1).map((y) => `<option value="${y}"${selected(y, year)}>${y}</option>`).join('')}
    </select>`}
  <a class="btn-icon" href="${e(url('reports', Object.assign({ type: rtype }, nextQ)))}" aria-label="Periode berikutnya">${icon('chevron-right')}</a>
  <span class="period-label">${e(label)}</span>
</form>

<div class="stat-grid four">
  <div class="stat-card"><div class="stat-ic income">${icon('arrow-down-left')}</div><span class="stat-label">Total pemasukan</span><strong class="stat-value">${e(format_cents(totals.income))}</strong></div>
  <div class="stat-card"><div class="stat-ic expense">${icon('arrow-up-right')}</div><span class="stat-label">Total pengeluaran</span><strong class="stat-value">${e(format_cents(totals.expense))}</strong></div>
  <div class="stat-card"><div class="stat-ic net">${icon('scale')}</div><span class="stat-label">Arus kas bersih</span><strong class="stat-value ${net < 0 ? 'text-expense' : ''}">${e(format_cents(net, true))}</strong></div>
  <div class="stat-card"><div class="stat-ic neutral">${icon('calendar')}</div><span class="stat-label">Rata-rata keluar / hari</span><strong class="stat-value">${e(format_cents(avgExpense))}</strong><span class="stat-delta muted">${totals.count} transaksi</span></div>
</div>

<div class="row g-3 g-lg-4">
  ${rtype !== 'daily' ? `<div class="col-12 col-xl-8">
    <section class="panel h-100">
      <div class="panel-head"><h2>Pemasukan & Pengeluaran</h2><span class="panel-hint">${e(label)}</span></div>
      <div class="chart-box"><canvas data-chart="${json_attr(trendChart)}" role="img" aria-label="Grafik pemasukan dan pengeluaran"></canvas></div>
    </section>
  </div>` : ''}
  <div class="col-12 ${rtype === 'daily' ? 'col-xl-6' : 'col-xl-4'}">
    <section class="panel h-100">
      <div class="panel-head"><h2>Pengeluaran per Kategori</h2></div>
      ${byCat.length ? `<div class="chart-box donut"><canvas data-chart="${json_attr(catChart)}" role="img" aria-label="Grafik pengeluaran per kategori"></canvas></div>
        <ul class="legend-list">
          ${byCat.map((c) => { const cc = db_to_cents(c.total); return `<li><span class="dot" style="--c:${e(c.color)}"></span><span class="grow">${e(c.name)}</span>
              <span class="text-muted small me-2">${e(dotComma(percent_of(cc, totals.expense)))}%</span><strong>${e(format_cents(cc))}</strong></li>`; }).join('\n          ')}
        </ul>` : empty_state('chart-pie', 'Tidak ada pengeluaran', 'Belum ada pengeluaran pada periode ini.')}
    </section>
  </div>
  ${rtype === 'daily' ? `<div class="col-12 col-xl-6">
    <section class="panel h-100">
      <div class="panel-head"><h2>Pemasukan per Kategori</h2></div>
      ${incomeByCat.length ? `<ul class="legend-list">
          ${incomeByCat.map((c) => `<li><span class="dot" style="--c:${e(c.color)}"></span><span class="grow">${e(c.name)}</span><strong>${e(money(c.total))}</strong></li>`).join('\n          ')}
        </ul>` : empty_state('arrow-down-left', 'Tidak ada pemasukan', 'Belum ada pemasukan pada periode ini.')}
    </section>
  </div>` : ''}

  <div class="col-12">
    <section class="panel">
      <div class="panel-head"><h2>Perbandingan Antarbulan</h2><span class="panel-hint">12 bulan hingga ${e(month_label(cmY, cmM))}</span></div>
      <div class="chart-box"><canvas data-chart="${json_attr(compareChart)}" role="img" aria-label="Grafik perbandingan antarbulan"></canvas></div>
      <table class="table fin-table rtable mt-3 mb-0">
        <thead><tr><th>Bulan</th><th class="text-end">Pemasukan</th><th class="text-end">Pengeluaran</th><th class="text-end">Bersih</th><th class="text-end">Perubahan pengeluaran</th></tr></thead>
        <tbody>
          ${rowsCmp.map((r) => {
    const n = r.income - r.expense;
    return `<tr>
              <td class="td-main" data-label="Bulan"><strong>${e(month_label(r.year, r.month))}</strong></td>
              <td class="text-end" data-label="Pemasukan">${e(format_cents(r.income))}</td>
              <td class="text-end" data-label="Pengeluaran">${e(format_cents(r.expense))}</td>
              <td class="text-end ${n < 0 ? 'text-expense' : 'text-income'}" data-label="Bersih">${e(format_cents(n, true))}</td>
              <td class="text-end" data-label="Perubahan">
                ${r.chg === null ? '<span class="text-muted">—</span>' : `<span class="chg ${r.chg > 0 ? 'down' : 'up'}">${e((r.chg > 0 ? '+' : '') + dotComma(r.chg))}%</span>`}
              </td>
            </tr>`;
  }).join('\n          ')}
        </tbody>
      </table>
    </section>
  </div>

  <div class="col-12">
    <section class="panel">
      <div class="panel-head">
        <h2>Transaksi Periode Ini</h2>
        <a class="panel-link" href="${e(url('transactions', { date_from: from, date_to: to }))}">Lihat semua ${icon('chevron-right')}</a>
      </div>
      ${transactions.length ? `<ul class="tx-feed">
          ${transactions.map((t) => `<li>
              ${cat_chip(t.icon, t.color)}
              <div class="grow"><strong>${e(t.category_name)}</strong><small>${e(fmt_date(t.transaction_date))} · ${e(t.wallet_name)}${t.note ? ' · ' + e(t.note) : ''}</small></div>
              <span class="amount ${t.type === 'income' ? 'text-income' : 'text-expense'}">${e((t.type === 'income' ? '+' : '-') + money(t.amount))}</span>
            </li>`).join('\n          ')}
        </ul>
        ${totals.count > 50 ? `<p class="small text-muted mt-2 mb-0">Menampilkan 50 dari ${totals.count} transaksi. Ekspor CSV memuat seluruh data.</p>` : ''}` : empty_state('receipt', 'Tidak ada transaksi', 'Belum ada transaksi pada periode ini.')}
    </section>
  </div>
</div>

`;
  return { pageSubtitle: 'Analisis arus kas ' + REPORT_TYPES[rtype].toLowerCase(), body };
}

module.exports = {
  shell, CSP, loginPage, registerPage,
  dashboardPage, transactionsPage, walletsPage, transfersPage, budgetsPage, categoriesPage, savingsPage, settingsPage, reportsPage,
};
