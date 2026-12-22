# FINORA di Vercel (tanpa PHP)

Folder ini adalah FINORA versi Node.js + Postgres. Tampilan, fitur, dan URL-nya sama persis dengan versi PHP.
Folder PHP lama tidak diubah sama sekali.

## 1. Push ke GitHub (hanya folder ini)

```
cd finora-vercel
git init
git add .
git commit -m "FINORA untuk Vercel"
git branch -M main
git remote add origin https://github.com/USERNAME/finora.git
git push -u origin main
```

Jangan push folder PHP lama: `config/database.php` berisi password database InfinityFree.
File `*.sql` otomatis diabaikan (`.gitignore`) supaya datamu tidak ikut naik.

## 2. Buat database gratis (Neon) dan pasang ke Vercel

1. vercel.com -> Add New -> Project -> pilih repo tadi -> Deploy.
2. Di project tersebut buka tab Storage -> Create Database -> Neon (Postgres) -> pilih paket Free -> Connect.
   Vercel mengisi `DATABASE_URL` otomatis.
3. (Disarankan) Settings -> Environment Variables -> tambahkan `SESSION_SECRET` berisi teks acak panjang.
4. Redeploy (Deployments -> titik tiga -> Redeploy) supaya variabel terbaca.

## 3. Pindahkan data lama (sekali saja)

Lakukan ini SEBELUM membuka situsnya pertama kali.

1. Ekspor database dari phpMyAdmin InfinityFree (file `.sql`).
2. Di laptop, dari folder `finora-vercel`:
   ```
   npm install
   node scripts/make-import-sql.js "C:\path\ke\dump.sql"
   ```
   Hasilnya `finora-import.sql` (di folder yang sama dengan dump).
3. Neon Console -> project kamu -> SQL Editor -> tempel isi `finora-import.sql` -> Run.
4. Buka situs Vercel kamu dan masuk dengan email + password lama (hash password ikut dipindahkan).

Kalau tidak ada data lama: lewati langkah ini. Buka situs, lalu buat akun pemilik di halaman setup (`/register.php`).
Isi `SETUP_KEY` di Environment Variables kalau ingin halaman setup dikunci.

## Catatan

- Uang disimpan dalam satuan sen (bilangan bulat), jadi tidak ada selisih pembulatan.
- Semua tanggal dihitung dengan zona WIB.
- Tes lokal: `npm install` lalu `npm run dev` (tanpa `DATABASE_URL` memakai database sementara di memori).
- Neon Free cukup untuk catatan teks. Database akan "tidur" kalau lama tidak dipakai, jadi akses pertama bisa agak lambat.
