'use strict';
/**
 * Mengubah dump MySQL FINORA (phpMyAdmin) menjadi satu file SQL Postgres
 * (skema + data) yang tinggal ditempel ke SQL Editor Neon.
 *
 *   node scripts/make-import-sql.js "path/ke/dump.sql" [output.sql]
 *
 * Hasilnya JANGAN di-commit ke GitHub (berisi data dan hash password kamu);
 * *.sql sudah ada di .gitignore.
 */
const fs = require('fs');
const path = require('path');
const { SCHEMA_SQL } = require('../lib/core');

const src = process.argv[2];
if (!src) { console.error('Pemakaian: node scripts/make-import-sql.js dump.sql [output.sql]'); process.exit(1); }
const out = process.argv[3] || path.join(path.dirname(path.resolve(src)), 'finora-import.sql');
const text = fs.readFileSync(src, 'utf8');

// Kolom yang dibawa ke skema baru. Kolom lain (pin_hash, receipt, updated_at) dibuang.
const TABLES = [
  ['users', ['id', 'name', 'email', 'password_hash', 'failed_logins', 'locked_until', 'last_login_at', 'created_at'], []],
  ['settings', ['id', 'user_id', 'currency', 'date_format', 'theme'], []],
  ['categories', ['id', 'user_id', 'name', 'type', 'icon', 'color', 'created_at'], []],
  ['wallets', ['id', 'user_id', 'name', 'type', 'initial_balance', 'description', 'is_active', 'interest_enabled', 'interest_rate', 'interest_tax', 'interest_tax_threshold', 'interest_last_date', 'created_at'], ['initial_balance', 'interest_tax_threshold']],
  ['transactions', ['id', 'user_id', 'wallet_id', 'category_id', 'type', 'amount', 'transaction_date', 'note', 'source', 'created_at'], ['amount']],
  ['transfers', ['id', 'user_id', 'from_wallet_id', 'to_wallet_id', 'amount', 'transfer_date', 'note', 'created_at'], ['amount']],
  ['budgets', ['id', 'user_id', 'category_id', 'period_year', 'period_month', 'amount', 'created_at'], ['amount']],
  ['savings_goals', ['id', 'user_id', 'name', 'target_amount', 'deadline', 'description', 'status', 'created_at'], ['target_amount']],
  ['goal_contributions', ['id', 'user_id', 'goal_id', 'type', 'amount', 'contribution_date', 'note', 'created_at'], ['amount']],
];

/** Baca daftar nilai SQL mulai dari posisi i (setelah VALUES). Mengembalikan {rows, end}. */
function parseValues(s, i) {
  const rows = [];
  const n = s.length;
  const ws = () => { while (i < n && /\s/.test(s[i])) i++; };
  for (;;) {
    ws();
    if (s[i] !== '(') throw new Error('Format VALUES tidak dikenal di posisi ' + i);
    i++;
    const row = [];
    for (;;) {
      ws();
      if (s[i] === "'") {
        i++;
        let v = '';
        for (;;) {
          const ch = s[i++];
          if (ch === undefined) throw new Error('String tidak ditutup');
          if (ch === '\\') {
            const nx = s[i++];
            const map = { n: '\n', r: '\r', t: '\t', 0: '\0', Z: '\x1a', b: '\b' };
            v += Object.prototype.hasOwnProperty.call(map, nx) ? map[nx] : nx;
          } else if (ch === "'") {
            if (s[i] === "'") { v += "'"; i++; } else break;
          } else v += ch;
        }
        row.push({ s: v });
      } else {
        let j = i;
        while (j < n && s[j] !== ',' && s[j] !== ')') j++;
        const tok = s.slice(i, j).trim();
        i = j;
        row.push(tok.toUpperCase() === 'NULL' ? null : { n: tok });
      }
      ws();
      if (s[i] === ',') { i++; continue; }
      if (s[i] === ')') { i++; break; }
      throw new Error('Karakter tak terduga di posisi ' + i + ': ' + s.slice(i, i + 20));
    }
    rows.push(row);
    ws();
    if (s[i] === ',') { i++; continue; }
    if (s[i] === ';') { i++; break; }
    throw new Error('Akhir INSERT tidak dikenal di posisi ' + i);
  }
  return { rows, end: i };
}

const data = {};
const re = /INSERT INTO `(\w+)` \(([^)]*)\) VALUES/g;
let m;
while ((m = re.exec(text))) {
  const cols = m[2].split(',').map((c) => c.trim().replace(/`/g, ''));
  const { rows, end } = parseValues(text, re.lastIndex);
  re.lastIndex = end;
  (data[m[1]] = data[m[1]] || []).push(...rows.map((r) => Object.fromEntries(cols.map((c, k) => [c, r[k]]))));
}

/** "12345.67" -> "1234567" (sen), tanpa float. */
function toCents(v) {
  if (v === null) return '0';
  const raw = v.n !== undefined ? v.n : v.s;
  const mt = /^(-?)(\d+)(?:\.(\d+))?$/.exec(String(raw).trim());
  if (!mt) throw new Error('Nominal tidak valid: ' + raw);
  const frac = ((mt[3] || '') + '00').slice(0, 2);
  const whole = (mt[2] + frac).replace(/^0+(?=\d)/, '');
  return (mt[1] === '-' && whole !== '0' ? '-' : '') + whole;
}
const lit = (v) => (v === null ? 'NULL' : (v.s !== undefined ? "'" + v.s.replace(/'/g, "''") + "'" : v.n));

const lines = ['-- FINORA: skema + data (dibuat otomatis dari dump MySQL)', 'BEGIN;', SCHEMA_SQL.trim()];
const counts = {};
for (const [table, cols, money] of TABLES) {
  const rows = data[table] || [];
  counts[table] = rows.length;
  for (const r of rows) {
    const vals = cols.map((c) => {
      if (!(c in r)) throw new Error(table + ': kolom ' + c + ' tidak ada di dump');
      return money.includes(c) ? toCents(r[c]) : lit(r[c]);
    });
    lines.push('INSERT INTO ' + table + ' (' + cols.join(', ') + ') VALUES (' + vals.join(', ') + ');');
  }
}
for (const [table] of TABLES) {
  lines.push("SELECT setval(pg_get_serial_sequence('" + table + "', 'id'), COALESCE((SELECT MAX(id) FROM " + table + "), 1), (SELECT MAX(id) FROM " + table + ') IS NOT NULL);');
}
lines.push('COMMIT;', '');
fs.writeFileSync(out, lines.join('\n'));
console.log('Selesai ->', out);
console.log(Object.entries(counts).map(([k, v]) => k + ': ' + v).join(', '));
