'use strict';
/**
 * FINORA - pemroses form (padanan folder actions/ + login/register/logout versi PHP).
 * Semua mengikuti pola PRG: proses -> flash -> redirect.
 */
const bcrypt = require('bcryptjs');
const K = require('./core');
const {
  ctx, FIN_WALLET_TYPES, FIN_CURRENCIES, FIN_DATE_FORMATS, FIN_CATEGORY_ICONS, FIN_DEFAULT_CATEGORIES, APP,
  q, q_all, q_one, q_val, q_insert, tx,
  redirect, flash, fail, verify_csrf, require_post, require_login, login_user, logout_user, users_count, current_user,
  url, safe_return, input_int, input_str, clean_text, str_length, parse_money_input, format_cents, month_label,
  find_wallet, find_category, wallet_balance_cents, validate_transaction_input, parse_percent_input, decimal_scaled,
  valid_date, addDays, addMonths, ymdParts, today, db_to_cents, NOW_WIB, pvOf, uid,
} = K;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const wibStamp = (ms) => new Date(ms + 7 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' ');
const passOk = (p) => p.length >= 8 && p.length <= 72 && /[A-Za-z]/.test(p) && /\d/.test(p);

/** Pembuka standar aksi: wajib login, POST, CSRF. Mengembalikan {U, B, op, back}. */
async function begin(defaultPage) {
  await require_login();
  require_post();
  const back = safe_return(url(defaultPage));
  verify_csrf(back);
  const B = ctx().body;
  return { U: uid(), B, op: B.op || '', back };
}

/* =====================================================================
 *  MASUK / SETUP / KELUAR
 * ===================================================================== */

async function loginPost() {
  const self = '/login.php';
  const B = ctx().body;
  verify_csrf(self);
  const email = input_str(B, 'email').toLowerCase();
  const password = String(B.password || '');
  ctx().sess.old = { email };
  if (email === '' || password === '') { flash('danger', 'Email dan password wajib diisi.'); redirect(self); }

  const user = await q_one('SELECT * FROM users WHERE email = ?', [email]);
  if (user && user.locked_until && Date.parse(String(user.locked_until).replace(' ', 'T') + '+07:00') > Date.now()) {
    const left = Math.ceil((Date.parse(String(user.locked_until).replace(' ', 'T') + '+07:00') - Date.now()) / 60000);
    flash('danger', 'Terlalu banyak percobaan masuk. Coba lagi dalam ' + left + ' menit.');
    redirect(self);
  }
  if (user && bcrypt.compareSync(password, user.password_hash)) {
    delete ctx().sess.old;
    await login_user(user);
    flash('success', 'Selamat datang kembali, ' + user.name + '!');
    redirect(url('dashboard'));
  }
  if (user) {
    const fails = Number(user.failed_logins) + 1;
    if (fails >= APP.max_login_attempts) {
      await q('UPDATE users SET failed_logins = 0, locked_until = ? WHERE id = ?', [wibStamp(Date.now() + APP.lockout_minutes * 60000), user.id]);
    } else {
      await q('UPDATE users SET failed_logins = ? WHERE id = ?', [fails, user.id]);
    }
  }
  await sleep(400);
  flash('danger', 'Email atau password salah.');
  redirect(self);
}

async function registerPost() {
  const self = '/register.php';
  const B = ctx().body;
  const setupKey = process.env.SETUP_KEY || '';
  verify_csrf(self);
  const name = clean_text(B.name || '');
  const email = input_str(B, 'email').toLowerCase();
  const pass = String(B.password || '');
  const pass2 = String(B.password_confirm || '');
  const key = String(B.setup_key || '');
  ctx().sess.old = { name, email };

  let err = null;
  if (setupKey !== '' && key !== setupKey) err = 'Kunci setup tidak cocok.';
  else if (str_length(name) < 2 || str_length(name) > 100) err = 'Nama harus 2-100 karakter.';
  else if (!EMAIL_RE.test(email) || email.length > 190) err = 'Format email tidak valid.';
  else if (pass.length < 8 || pass.length > 72) err = 'Password minimal 8 karakter (maksimal 72).';
  else if (!/[A-Za-z]/.test(pass) || !/\d/.test(pass)) err = 'Password harus mengandung huruf dan angka.';
  else if (pass !== pass2) err = 'Konfirmasi password tidak sama.';
  if (err) { flash('danger', err); redirect(self); }

  const hash = bcrypt.hashSync(pass, 10);
  const newId = await tx(async (T) => {
    await T.q('LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE');
    if (Number(await T.val('SELECT COUNT(*) FROM users')) > 0) return 0;
    const id = await T.insert('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)', [name, email, hash]);
    await T.q('INSERT INTO settings (user_id) VALUES (?)', [id]);
    for (const c of FIN_DEFAULT_CATEGORIES) {
      await T.q('INSERT INTO categories (user_id, name, type, icon, color) VALUES (?, ?, ?, ?, ?)', [id, c[0], c[1], c[2], c[3]]);
    }
    await T.q("INSERT INTO wallets (user_id, name, type, initial_balance, description) VALUES (?, 'Tunai', 'cash', 0, 'Uang tunai di tangan')", [id]);
    return id;
  });
  if (!newId) { flash('warning', 'Akun pemilik sudah dibuat. Silakan masuk.'); redirect('/login.php'); }
  delete ctx().sess.old;
  await login_user({ id: newId });
  flash('success', 'Akun berhasil dibuat. Selamat datang di FINORA!');
  redirect(url('dashboard'));
}

async function logoutPost() {
  if (ctx().method !== 'POST') redirect((await current_user()) ? url('dashboard') : '/login.php');
  verify_csrf(url('dashboard'));
  logout_user();
  flash('success', 'Kamu sudah keluar. Sampai jumpa!');
  redirect('/login.php');
}

/* =====================================================================
 *  TRANSAKSI
 * ===================================================================== */

async function transactionStore() {
  const { U, B, back } = await begin('transactions');
  let d;
  try { d = await validate_transaction_input(U, B); } catch (ex) { fail(ex.message, back, 'txModal'); }
  await q(
    'INSERT INTO transactions (user_id, wallet_id, category_id, type, amount, transaction_date, note) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [U, d.wallet_id, d.category_id, d.type, d.amount, d.date, d.note]);
  flash('success', (d.type === 'income' ? 'Pemasukan ' : 'Pengeluaran ') + format_cents(d.amount) + ' berhasil dicatat.');
  redirect(back);
}

async function transactionUpdate() {
  const { U, B, back } = await begin('transactions');
  const t = await q_one('SELECT * FROM transactions WHERE id = ? AND user_id = ?', [input_int(B, 'id'), U]);
  if (!t) fail('Transaksi tidak ditemukan.', back);
  let d;
  try { d = await validate_transaction_input(U, B, Number(t.wallet_id)); } catch (ex) { fail(ex.message, back, 'txModal'); }
  await q(
    'UPDATE transactions SET wallet_id = ?, category_id = ?, type = ?, amount = ?, transaction_date = ?, note = ? WHERE id = ? AND user_id = ?',
    [d.wallet_id, d.category_id, d.type, d.amount, d.date, d.note, t.id, U]);
  flash('success', 'Transaksi berhasil diperbarui.');
  redirect(back);
}

async function transactionDelete() {
  const { U, B, back } = await begin('transactions');
  const t = await q_one('SELECT id FROM transactions WHERE id = ? AND user_id = ?', [input_int(B, 'id'), U]);
  if (!t) fail('Transaksi tidak ditemukan.', back);
  await q('DELETE FROM transactions WHERE id = ? AND user_id = ?', [t.id, U]);
  flash('success', 'Transaksi berhasil dihapus.');
  redirect(back);
}

/* =====================================================================
 *  KATEGORI
 * ===================================================================== */

async function categoryStore() {
  const { U, B, op, back } = await begin('categories');

  if (op === 'delete') {
    const cat = await find_category(U, input_int(B, 'id'));
    if (!cat) fail('Kategori tidak ditemukan.', back);
    const used = Number(await q_val('SELECT COUNT(*) FROM transactions WHERE category_id = ? AND user_id = ?', [cat.id, U]));
    if (used > 0) fail('Kategori "' + cat.name + '" dipakai ' + used + ' transaksi sehingga tidak dapat dihapus.', back);
    await q('DELETE FROM categories WHERE id = ? AND user_id = ?', [cat.id, U]);
    flash('success', 'Kategori "' + cat.name + '" dihapus.');
    redirect(back);
  }
  if (!['create', 'update'].includes(op)) fail('Aksi tidak dikenal.', back);

  const name = clean_text(B.name || '', 60);
  const type = B.type || '';
  let iconName = String(B.icon || 'ellipsis');
  let color = String(B.color || '').toUpperCase();
  if (str_length(name) < 2) fail('Nama kategori minimal 2 karakter.', back, 'catModal');
  if (!['income', 'expense'].includes(type)) fail('Jenis kategori tidak valid.', back, 'catModal');
  if (!FIN_CATEGORY_ICONS.includes(iconName)) iconName = 'ellipsis';
  if (!/^#[0-9A-F]{6}$/.test(color)) color = '#64748B';

  const id = op === 'update' ? input_int(B, 'id') : 0;
  if (op === 'update') {
    const cat = await find_category(U, id);
    if (!cat) fail('Kategori tidak ditemukan.', back);
    if (cat.type !== type && Number(await q_val('SELECT COUNT(*) FROM transactions WHERE category_id = ?', [id])) > 0) {
      fail('Jenis kategori tidak dapat diubah karena sudah dipakai transaksi.', back, 'catModal');
    }
    if (cat.type !== type && type === 'income' && Number(await q_val('SELECT COUNT(*) FROM budgets WHERE category_id = ?', [id])) > 0) {
      fail('Kategori ini memiliki anggaran. Hapus anggarannya sebelum mengubah jenis menjadi pemasukan.', back, 'catModal');
    }
  }
  const dup = await q_val('SELECT id FROM categories WHERE user_id = ? AND type = ? AND name = ? AND id <> ?', [U, type, name, id]);
  if (dup) fail('Kategori "' + name + '" sudah ada.', back, 'catModal');

  if (op === 'create') {
    await q('INSERT INTO categories (user_id, name, type, icon, color) VALUES (?, ?, ?, ?, ?)', [U, name, type, iconName, color]);
    flash('success', 'Kategori "' + name + '" ditambahkan.');
  } else {
    await q('UPDATE categories SET name = ?, type = ?, icon = ?, color = ? WHERE id = ? AND user_id = ?', [name, type, iconName, color, id, U]);
    flash('success', 'Kategori diperbarui.');
  }
  redirect(url('categories', { type }));
}

/* =====================================================================
 *  DOMPET
 * ===================================================================== */

async function walletStore() {
  const { U, B, op, back } = await begin('wallets');

  if (op === 'delete' || op === 'toggle') {
    const w = await find_wallet(U, input_int(B, 'id'));
    if (!w) fail('Dompet tidak ditemukan.', back);
    if (op === 'toggle') {
      await q('UPDATE wallets SET is_active = 1 - is_active WHERE id = ? AND user_id = ?', [w.id, U]);
      flash('success', 'Dompet "' + w.name + '" ' + (Number(w.is_active) ? 'dinonaktifkan.' : 'diaktifkan.'));
      redirect(back);
    }
    const used = Number(await q_val(
      'SELECT (SELECT COUNT(*) FROM transactions WHERE wallet_id = ?) + (SELECT COUNT(*) FROM transfers WHERE from_wallet_id = ? OR to_wallet_id = ?)',
      [w.id, w.id, w.id]));
    if (used > 0) fail('Dompet "' + w.name + '" memiliki ' + used + ' mutasi sehingga tidak dapat dihapus. Nonaktifkan saja agar riwayat tetap tersimpan.', back);
    await q('DELETE FROM wallets WHERE id = ? AND user_id = ?', [w.id, U]);
    flash('success', 'Dompet "' + w.name + '" dihapus.');
    redirect(url('wallets'));
  }
  if (!['create', 'update'].includes(op)) fail('Aksi tidak dikenal.', back);

  const name = clean_text(B.name || '', 100);
  const type = B.type || '';
  const desc = clean_text(B.description || '', 255);
  const active = (B.is_active || '0') === '1' ? 1 : 0;
  const rawInit = String(B.initial_balance || '').trim();
  const init = rawInit === '' ? 0 : parse_money_input(rawInit);

  if (str_length(name) < 2) fail('Nama dompet minimal 2 karakter.', back, 'walletModal');
  if (!FIN_WALLET_TYPES[type]) fail('Pilih jenis dompet: tunai, bank, atau e-wallet.', back, 'walletModal');
  if (init === null) fail('Saldo awal harus berupa angka 0 atau lebih.', back, 'walletModal');

  const iEnabled = (B.interest_enabled || '0') === '1' ? 1 : 0;
  let iRate = 0;
  let iTax = 20;
  let iThreshold = 750000000;
  if (iEnabled) {
    iRate = parse_percent_input(B.interest_rate || '', 100);
    if (iRate === null || decimal_scaled(iRate, 3) <= 0) fail('Isi bunga per tahun, contoh 4,25 (maksimal 100%).', back, 'walletModal');
    const taxRaw = String(B.interest_tax || '').trim();
    const taxParsed = parse_percent_input(taxRaw === '' ? '0' : taxRaw, 100);
    if (taxParsed === null) fail('Pajak bunga harus 0 - 100%.', back, 'walletModal');
    iTax = taxParsed;
    const thrRaw = String(B.interest_tax_threshold || '').trim();
    iThreshold = thrRaw === '' ? 0 : parse_money_input(thrRaw);
    if (iThreshold === null) fail('Batas saldo kena pajak tidak valid.', back, 'walletModal');
  }

  const id = op === 'update' ? input_int(B, 'id') : 0;
  const existing = op === 'update' ? await find_wallet(U, id) : null;
  if (op === 'update' && !existing) fail('Dompet tidak ditemukan.', back);
  // Bunga mulai dihitung dari saldo akhir hari ini (masuk besok) saat pertama diaktifkan.
  let iLast = existing ? existing.interest_last_date : null;
  if (iEnabled && (!existing || !Number(existing.interest_enabled))) iLast = addDays(today(), -1);
  if (await q_val('SELECT id FROM wallets WHERE user_id = ? AND name = ? AND id <> ?', [U, name, id])) {
    fail('Nama dompet "' + name + '" sudah dipakai.', back, 'walletModal');
  }

  if (op === 'create') {
    await q(`INSERT INTO wallets (user_id, name, type, initial_balance, description, is_active, interest_enabled, interest_rate, interest_tax, interest_tax_threshold, interest_last_date)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [U, name, type, init, desc === '' ? null : desc, active, iEnabled, iRate, iTax, iThreshold, iLast]);
    flash('success', 'Dompet "' + name + '" ditambahkan.');
  } else {
    await q(`UPDATE wallets SET name = ?, type = ?, initial_balance = ?, description = ?, is_active = ?,
                    interest_enabled = ?, interest_rate = ?, interest_tax = ?, interest_tax_threshold = ?, interest_last_date = ?
             WHERE id = ? AND user_id = ?`,
    [name, type, init, desc === '' ? null : desc, active, iEnabled,
      iEnabled ? iRate : existing.interest_rate, iEnabled ? iTax : existing.interest_tax,
      iEnabled ? iThreshold : existing.interest_tax_threshold, iLast, id, U]);
    flash('success', 'Dompet "' + name + '" diperbarui.');
  }
  redirect(back);
}

/* =====================================================================
 *  TRANSFER
 * ===================================================================== */

async function transferStore() {
  const { U, B, back } = await begin('transfers');
  const op = B.op || 'create';

  if (op === 'delete') {
    const id = input_int(B, 'id');
    await tx(async (T) => {
      const tr = await T.one('SELECT * FROM transfers WHERE id = ? AND user_id = ? FOR UPDATE', [id, U]);
      if (!tr) fail('Transfer tidak ditemukan.', back);
      // Kunci kedua dompet agar perhitungan saldo konsisten.
      await T.q('SELECT id FROM wallets WHERE id IN (?, ?) AND user_id = ? ORDER BY id FOR UPDATE', [tr.from_wallet_id, tr.to_wallet_id, U]);
      const destBalance = await wallet_balance_cents(U, Number(tr.to_wallet_id), T);
      if (destBalance - db_to_cents(tr.amount) < 0) fail('Transfer tidak dapat dibatalkan karena saldo dompet tujuan sudah terpakai.', back);
      await T.q('DELETE FROM transfers WHERE id = ? AND user_id = ?', [id, U]);
    });
    flash('success', 'Transfer dibatalkan. Saldo kedua dompet telah dikembalikan.');
    redirect(back);
  }

  const fromId = input_int(B, 'from_wallet_id');
  const toId = input_int(B, 'to_wallet_id');
  const amount = parse_money_input(B.amount || '');
  const date = String(B.transfer_date || '');
  const note = clean_text(B.note || '', 255);
  if (!fromId || !toId) fail('Pilih dompet asal dan tujuan.', back, 'transferForm');
  if (fromId === toId) fail('Dompet asal dan tujuan tidak boleh sama.', back, 'transferForm');
  if (amount === null || amount <= 0) fail('Nominal transfer harus lebih dari 0.', back, 'transferForm');
  if (!valid_date(date)) fail('Tanggal transfer tidak valid.', back, 'transferForm');

  const names = await tx(async (T) => {
    const locked = await T.all('SELECT id, name, is_active FROM wallets WHERE id IN (?, ?) AND user_id = ? ORDER BY id FOR UPDATE', [fromId, toId, U]);
    const byId = {};
    locked.forEach((w) => { byId[Number(w.id)] = w; });
    if (!byId[fromId] || !byId[toId]) fail('Dompet tidak ditemukan.', back, 'transferForm');
    if (!Number(byId[fromId].is_active) || !Number(byId[toId].is_active)) fail('Transfer hanya dapat dilakukan antar-dompet aktif.', back, 'transferForm');
    const balance = await wallet_balance_cents(U, fromId, T);
    if (balance === null || balance < amount) {
      fail('Saldo ' + byId[fromId].name + ' tidak mencukupi (tersedia ' + format_cents(balance || 0) + ').', back, 'transferForm');
    }
    await T.q('INSERT INTO transfers (user_id, from_wallet_id, to_wallet_id, amount, transfer_date, note) VALUES (?, ?, ?, ?, ?, ?)',
      [U, fromId, toId, amount, date, note === '' ? null : note]);
    return [byId[fromId].name, byId[toId].name];
  });
  flash('success', 'Transfer ' + format_cents(amount) + ' dari ' + names[0] + ' ke ' + names[1] + ' berhasil.');
  redirect(back);
}

/* =====================================================================
 *  ANGGARAN
 * ===================================================================== */

async function budgetStore() {
  const { U, B, op, back } = await begin('budgets');

  if (op === 'delete') {
    const b = await q_one('SELECT id FROM budgets WHERE id = ? AND user_id = ?', [input_int(B, 'id'), U]);
    if (!b) fail('Anggaran tidak ditemukan.', back);
    await q('DELETE FROM budgets WHERE id = ? AND user_id = ?', [b.id, U]);
    flash('success', 'Anggaran dihapus.');
    redirect(back);
  }

  const year = input_int(B, 'period_year');
  const month = input_int(B, 'period_month');
  if (year < 2000 || year > 2100 || month < 1 || month > 12) fail('Periode anggaran tidak valid.', back, op === 'copy' ? null : 'budgetModal');

  if (op === 'copy') {
    const [py, pm] = ymdParts(addMonths(year + '-' + K.pad2(month) + '-01', -1));
    const r = await q(
      `INSERT INTO budgets (user_id, category_id, period_year, period_month, amount)
       SELECT user_id, category_id, ?::int, ?::int, amount FROM budgets WHERE user_id = ? AND period_year = ? AND period_month = ?
       ON CONFLICT DO NOTHING`, [year, month, U, py, pm]);
    flash('success', (r.rowCount || 0) + ' anggaran disalin dari ' + month_label(py, pm) + '.');
    redirect(url('budgets', { year, month }));
  }
  if (!['create', 'update'].includes(op)) fail('Aksi tidak dikenal.', back);

  const cat = await find_category(U, input_int(B, 'category_id'));
  const amount = parse_money_input(B.amount || '');
  if (!cat || cat.type !== 'expense') fail('Pilih kategori pengeluaran yang valid.', back, 'budgetModal');
  if (amount === null || amount <= 0) fail('Nominal anggaran harus lebih dari 0.', back, 'budgetModal');

  const id = op === 'update' ? input_int(B, 'id') : 0;
  if (op === 'update' && !(await q_val('SELECT id FROM budgets WHERE id = ? AND user_id = ?', [id, U]))) fail('Anggaran tidak ditemukan.', back);
  const dup = await q_val('SELECT id FROM budgets WHERE user_id = ? AND category_id = ? AND period_year = ? AND period_month = ? AND id <> ?',
    [U, cat.id, year, month, id]);
  if (dup) fail('Anggaran "' + cat.name + '" untuk ' + month_label(year, month) + ' sudah ada. Edit anggaran tersebut.', back, 'budgetModal');

  try {
    if (op === 'create') {
      await q('INSERT INTO budgets (user_id, category_id, period_year, period_month, amount) VALUES (?, ?, ?, ?, ?)', [U, cat.id, year, month, amount]);
      flash('success', 'Anggaran ' + cat.name + ' ' + month_label(year, month) + ' dibuat.');
    } else {
      await q('UPDATE budgets SET category_id = ?, period_year = ?, period_month = ?, amount = ? WHERE id = ? AND user_id = ?', [cat.id, year, month, amount, id, U]);
      flash('success', 'Anggaran diperbarui.');
    }
  } catch (ex) {
    if (ex.code === '23505') fail('Anggaran untuk kategori dan periode tersebut sudah ada.', back, 'budgetModal');
    throw ex;
  }
  redirect(url('budgets', { year, month }));
}

/* =====================================================================
 *  TABUNGAN
 * ===================================================================== */

async function goalCollected(T, goalId) {
  return db_to_cents(await T.val("SELECT COALESCE(SUM(CASE WHEN type = 'deposit' THEN amount ELSE -amount END), 0) FROM goal_contributions WHERE goal_id = ?", [goalId]));
}
/** Sinkronkan status aktif <-> tercapai berdasarkan dana terkumpul. */
async function syncGoalStatus(T, U, goalId) {
  const g = await T.one('SELECT status, target_amount FROM savings_goals WHERE id = ? AND user_id = ?', [goalId, U]);
  if (!g || g.status === 'cancelled') return null;
  const reached = (await goalCollected(T, goalId)) >= db_to_cents(g.target_amount);
  const nw = reached ? 'completed' : 'active';
  if (nw !== g.status) {
    await T.q('UPDATE savings_goals SET status = ? WHERE id = ? AND user_id = ?', [nw, goalId, U]);
    return nw;
  }
  return null;
}

async function savingsStore() {
  const { U, B, op, back } = await begin('savings');
  const base = { val: q_val };

  switch (op) {
    case 'create':
    case 'update': {
      const name = clean_text(B.name || '', 100);
      const target = parse_money_input(B.target_amount || '');
      const deadline = String(B.deadline || '').trim();
      const desc = clean_text(B.description || '', 255);
      let status = B.status || 'active';
      if (str_length(name) < 2) fail('Nama target minimal 2 karakter.', back, 'goalModal');
      if (target === null || target <= 0) fail('Nominal target harus lebih dari 0.', back, 'goalModal');
      if (deadline !== '' && !valid_date(deadline)) fail('Tanggal deadline tidak valid.', back, 'goalModal');
      if (!['active', 'completed', 'cancelled'].includes(status)) status = 'active';
      if (op === 'create') {
        await q('INSERT INTO savings_goals (user_id, name, target_amount, deadline, description, status) VALUES (?, ?, ?, ?, ?, ?)',
          [U, name, target, deadline || null, desc || null, status === 'cancelled' ? 'cancelled' : 'active']);
        flash('success', 'Target "' + name + '" dibuat.');
      } else {
        const id = input_int(B, 'id');
        if (!(await q_val('SELECT id FROM savings_goals WHERE id = ? AND user_id = ?', [id, U]))) fail('Target tidak ditemukan.', back);
        await q('UPDATE savings_goals SET name = ?, target_amount = ?, deadline = ?, description = ?, status = ? WHERE id = ? AND user_id = ?',
          [name, target, deadline || null, desc || null, status, id, U]);
        if (status === 'completed' && (await goalCollected(base, id)) < target) flash('info', 'Status ditandai tercapai walaupun dana belum memenuhi target.');
        flash('success', 'Target "' + name + '" diperbarui.');
      }
      redirect(back);
      break;
    }
    case 'delete': {
      const g = await q_one('SELECT id, name FROM savings_goals WHERE id = ? AND user_id = ?', [input_int(B, 'id'), U]);
      if (!g) fail('Target tidak ditemukan.', back);
      await q('DELETE FROM savings_goals WHERE id = ? AND user_id = ?', [g.id, U]);
      flash('success', 'Target "' + g.name + '" dihapus.');
      redirect(back);
      break;
    }
    case 'contribute': {
      const goalId = input_int(B, 'goal_id');
      const type = B.type || '';
      const amount = parse_money_input(B.amount || '');
      const date = String(B.contribution_date || '');
      const note = clean_text(B.note || '', 255);
      if (!['deposit', 'withdraw'].includes(type)) fail('Jenis kontribusi tidak valid.', back, 'contribModal');
      if (amount === null || amount <= 0) fail('Nominal harus lebih dari 0.', back, 'contribModal');
      if (!valid_date(date)) fail('Tanggal tidak valid.', back, 'contribModal');
      const out = await tx(async (T) => {
        const g = await T.one('SELECT * FROM savings_goals WHERE id = ? AND user_id = ? FOR UPDATE', [goalId, U]);
        if (!g) fail('Target tidak ditemukan.', back);
        if (g.status === 'cancelled') fail('Target yang dibatalkan tidak dapat menerima kontribusi.', back);
        const collected = await goalCollected(T, goalId);
        if (type === 'withdraw' && amount > collected) fail('Penarikan melebihi dana terkumpul (' + format_cents(collected) + ').', back, 'contribModal');
        await T.q('INSERT INTO goal_contributions (user_id, goal_id, type, amount, contribution_date, note) VALUES (?, ?, ?, ?, ?, ?)',
          [U, goalId, type, amount, date, note || null]);
        return { g, changed: await syncGoalStatus(T, U, goalId) };
      });
      flash('success', (type === 'deposit' ? 'Dana ' : 'Penarikan ') + format_cents(amount) + (type === 'deposit' ? ' ditambahkan ke "' : ' dari "') + out.g.name + '".');
      if (out.changed === 'completed') flash('success', 'Selamat! Target "' + out.g.name + '" tercapai.');
      redirect(back);
      break;
    }
    case 'delete_contribution': {
      const c = await q_one('SELECT gc.id, gc.goal_id, gc.type, gc.amount FROM goal_contributions gc WHERE gc.id = ? AND gc.user_id = ?', [input_int(B, 'id'), U]);
      if (!c) fail('Kontribusi tidak ditemukan.', back);
      await tx(async (T) => {
        await T.q('SELECT id FROM savings_goals WHERE id = ? AND user_id = ? FOR UPDATE', [c.goal_id, U]);
        if (c.type === 'deposit' && (await goalCollected(T, Number(c.goal_id))) - db_to_cents(c.amount) < 0) {
          fail('Setoran ini tidak dapat dihapus karena dananya sudah ditarik. Hapus penarikan terlebih dahulu.', back);
        }
        await T.q('DELETE FROM goal_contributions WHERE id = ? AND user_id = ?', [c.id, U]);
        await syncGoalStatus(T, U, Number(c.goal_id));
      });
      flash('success', 'Catatan kontribusi dihapus.');
      redirect(back);
      break;
    }
    default:
      fail('Aksi tidak dikenal.', back);
  }
}

/* =====================================================================
 *  PENGATURAN
 * ===================================================================== */

async function settingsStore() {
  const { U, B, op, back } = await begin('settings');

  switch (op) {
    case 'profile': {
      const name = clean_text(B.name || '', 100);
      const email = input_str(B, 'email').toLowerCase();
      if (str_length(name) < 2) fail('Nama minimal 2 karakter.', back, 'profile');
      if (!EMAIL_RE.test(email) || email.length > 190) fail('Format email tidak valid.', back, 'profile');
      if (await q_val('SELECT id FROM users WHERE email = ? AND id <> ?', [email, U])) fail('Email sudah dipakai.', back, 'profile');
      await q('UPDATE users SET name = ?, email = ? WHERE id = ?', [name, email, U]);
      flash('success', 'Profil diperbarui.');
      break;
    }
    case 'password': {
      const cur = String(B.current_password || '');
      const nw = String(B.new_password || '');
      const nw2 = String(B.new_password_confirm || '');
      const hash = String(await q_val('SELECT password_hash FROM users WHERE id = ?', [U]));
      if (!bcrypt.compareSync(cur, hash)) { await sleep(300); fail('Password saat ini salah.', back); }
      if (!passOk(nw)) fail('Password baru minimal 8 karakter dan berisi huruf serta angka.', back);
      if (nw !== nw2) fail('Konfirmasi password baru tidak sama.', back);
      const newHash = bcrypt.hashSync(nw, 10);
      await q('UPDATE users SET password_hash = ? WHERE id = ?', [newHash, U]);
      ctx().sess.pv = pvOf(newHash);
      flash('success', 'Password berhasil diubah.');
      break;
    }
    case 'preferences': {
      const currency = String(B.currency || 'IDR');
      const dateFormat = String(B.date_format || 'd/m/Y');
      const theme = (B.theme || 'light') === 'dark' ? 'dark' : 'light';
      if (!FIN_CURRENCIES[currency] || !FIN_DATE_FORMATS[dateFormat]) fail('Pilihan preferensi tidak valid.', back);
      await q(`INSERT INTO settings (user_id, currency, date_format, theme) VALUES (?, ?, ?, ?)
               ON CONFLICT (user_id) DO UPDATE SET currency = EXCLUDED.currency, date_format = EXCLUDED.date_format, theme = EXCLUDED.theme`,
      [U, currency, dateFormat, theme]);
      flash('success', 'Preferensi disimpan.');
      break;
    }
    case 'theme': {
      const theme = (B.theme || 'light') === 'dark' ? 'dark' : 'light';
      await q('INSERT INTO settings (user_id, theme) VALUES (?, ?) ON CONFLICT (user_id) DO UPDATE SET theme = EXCLUDED.theme', [U, theme]);
      break;
    }
    default:
      fail('Aksi tidak dikenal.', back);
  }
  redirect(back);
}

module.exports = {
  loginPost, registerPost, logoutPost,
  actions: {
    'transaction-store': transactionStore,
    'transaction-update': transactionUpdate,
    'transaction-delete': transactionDelete,
    'category-store': categoryStore,
    'wallet-store': walletStore,
    'transfer-store': transferStore,
    'budget-store': budgetStore,
    'savings-store': savingsStore,
    'settings-store': settingsStore,
  },
};
