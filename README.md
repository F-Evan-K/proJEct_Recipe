# KitchenFlow AI

KitchenFlow membantu satu outlet dapur mencatat penjualan dan stok, mengelola resep per porsi, dan menyiapkan rencana produksi. Estimasi penjualan besok dibuat dari riwayat per menu dalam database.

| Bagian | Teknologi |
| --- | --- |
| `frontend/` | React, TypeScript, Vite |
| `backend/` | NestJS, Prisma, MySQL |
| `ml-service/` | Python, FastAPI, scikit-learn |
| `compose.yaml` | MySQL 8.4 untuk pengembangan lokal |
| `vercel.json` | Pengaturan versi web di Vercel dengan PostgreSQL di Supabase |

## Versi web

KitchenFlow bisa dibuka langsung di browser tanpa instalasi: https://kitchenflow-lovat.vercel.app

Versi web memakai kode yang sama dengan versi laptop. Frontend, backend, dan layanan Python berjalan di Vercel, sedangkan databasenya PostgreSQL di Supabase. Halaman data membutuhkan login. Pendaftar baru menunggu persetujuan admin.

- Data versi web terpisah dari data di laptop.
- Push ke GitHub belum memperbarui versi web secara otomatis. Pemilik proyek Vercel memasangnya dengan `npx vercel deploy --prod` dari folder utama.
- Pengaturan rahasia (`DATABASE_URL`, `ML_SERVICE_KEY`, `FRONTEND_ORIGINS`) disimpan di Vercel, bukan di repo.
- `backend/prisma/hosting/schema.prisma` adalah salinan skema untuk PostgreSQL. Jika `backend/prisma/schema.prisma` berubah, ubah file ini juga dan terapkan ke database online sebelum memasang versi baru.
- Uji forecast dari riwayat berjalan di latar belakang dan belum diuji di Vercel. Pakai versi laptop untuk membuat laporan baru.

## Setup setelah clone

Bagian ini untuk menjalankan KitchenFlow di laptop. Panduannya memakai Windows. Siapkan Git, Node.js 22 dengan npm, Docker Desktop dengan Compose, dan Python 3.14 untuk forecasting. Jalankan Docker Desktop sebelum menjalankan perintah MySQL.

### 1. Clone dan siapkan konfigurasi

```cmd
git clone https://github.com/F-Evan-K/proJEct_Recipe.git
cd proJEct_Recipe
copy .env.example .env
copy backend\.env.example backend\.env
copy frontend\.env.example frontend\.env
copy ml-service\.env.example ml-service\.env
```

Salin template hanya pada clone baru. Simpan pengaturan yang sudah kamu isi saat update project.

- **`.env` di folder utama.** Isi password MySQL untuk `MYSQL_PASSWORD` dan password root yang berbeda untuk `MYSQL_ROOT_PASSWORD`. Port lokal default adalah `3307`.
- **`backend/.env`.** Sesuaikan `DATABASE_URL` dengan user, password, nama database, dan port dari `.env` utama. Jika password mengandung karakter khusus seperti `@` atau `#`, tulis versi URL-encoded di `DATABASE_URL`. Isi `BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_EMAIL`, dan `BOOTSTRAP_ADMIN_PASSWORD` dengan data admin lokalmu. Gunakan email yang belum pernah didaftarkan dan password 12–128 karakter.
- **`frontend/.env`.** Gunakan nilai bawaan `VITE_API_URL=/api/v1` dan `VITE_DATA_MODE=api`. Vite meneruskan request ke backend lokal di port `3000`.
- **Forecasting.** Buat kunci acak dengan perintah di bawah, lalu isi `ML_SERVICE_KEY` dengan nilai yang sama di `backend/.env` dan `ml-service/.env`.

```cmd
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Git menyimpan template `.env.example`. Simpan file `.env`, password, dan kunci layanan di komputer masing-masing. Setiap clone memakai database lokalnya sendiri.

### 2. Pasang dependensi dan siapkan database

Jalankan dari folder `proJEct_Recipe`.

```cmd
npm --prefix frontend ci
npm --prefix backend ci
docker compose up -d --wait mysql
npm run db:generate
npm run db:migrate
npm --prefix backend run auth:create-admin
```

Setelah admin dibuat, hapus nilai `BOOTSTRAP_ADMIN_PASSWORD` dari `backend/.env`. Gunakan email dan password yang tadi kamu pilih untuk login. Akun staf bisa mendaftar dari halaman login, kemudian admin mengaktifkannya lewat **Kelola Akun**.

Untuk mengisi beberapa contoh menu, resep, dan stok lokal, jalankan `npm run db:seed`. Seed bersifat opsional dan tidak berisi riwayat penjualan. Kalau MySQL sudah pernah dibuat, mengubah password di file `.env` saja tidak memperbarui password dalam volume database.

### 3. Jalankan layanan

Buka terminal terpisah di folder `proJEct_Recipe` untuk setiap layanan.

| Layanan | Perintah | Alamat |
| --- | --- | --- |
| Backend | `npm run dev:backend` | [Dokumentasi API](http://127.0.0.1:3000/api/docs) |
| Frontend | `npm run dev` | [Buka KitchenFlow](http://127.0.0.1:5173) |
| Forecasting | `.\ml-service\start.cmd` | `http://127.0.0.1:8000` |

Sebelum menjalankan forecasting untuk pertama kali, buat lingkungan Python dan pasang dependensinya.

```cmd
python -m venv ml-service\.venv
.\ml-service\.venv\Scripts\python.exe -m pip install -r ml-service\requirements.txt
```

Kalau Vite memilih port lain, buka alamat **Local** yang ditampilkan terminal. Tekan Ctrl+C untuk menghentikan layanan aplikasi. Gunakan `docker compose stop` untuk menghentikan MySQL sambil menyimpan data.

## Forecasting dan impor penjualan

1. Masuk ke **AI Forecasting**. Catat penjualan satu per satu atau unduh template dari **Impor riwayat penjualan**.
2. Template sudah berisi tanggal, hari, ID menu, dan nama menu untuk 7, 30, atau 84 hari terakhir. Isi kolom `porsi`, lalu ubah `kondisi` menjadi `stockout` atau `tutup` bila perlu. Baris yang porsinya kosong dilewati, sedangkan 0 berarti buka tetapi tidak ada yang terjual. Simpan tetap sebagai CSV. Tanggal yang diubah Excel menjadi `24/12/2026` atau `12/24/2026` tetap terbaca karena dicocokkan dengan kolom `hari`. File lama dengan empat kolom `menu_id,tanggal,porsi,kondisi` dan tanggal `YYYY-MM-DD` tetap diterima.
3. Klik **Periksa CSV**. Tinjau mana yang baru atau akan diganti, perbaiki baris yang bermasalah, lalu simpan. Satu file dapat berisi hingga 1.000 catatan.
4. Setelah semua catatan hari ini masuk, klik **Jalankan estimasi**. Estimasi bisa disalin ke draft **Kitchen Planner** jika seluruh menu memenuhi syarat. Admin meninjau dan menyetujui draft secara terpisah.

Model membandingkan Random Forest dan rata-rata hari sejenis. Setiap menu perlu minimal 42 catatan hari buka tanpa stockout dalam 84 hari terakhir. Hari tanpa catatan dibiarkan kosong. MAE dan WAPE di halaman berasal dari tujuh observasi uji dan belum cukup untuk menyimpulkan akurasi bisnis. Beberapa grafik dashboard masih memakai ilustrasi.

Butuh data untuk mencoba? `datasets/synthetic/` berisi contoh CSV **sintetis** siap impor beserta label permintaan sebenarnya, dan generator untuk membuat data baru. Lihat `datasets/synthetic/README.md`. Data itu dikarang, jadi jangan dilaporkan sebagai hasil nyata.

## Uji forecast dari riwayat

Untuk instalasi yang sudah ada, jalankan `npm run db:generate` dan `npm run db:migrate`, lalu mulai ulang backend serta layanan Python. Pada **AI Forecasting → Uji forecast dari riwayat**, pilih 1–5 menu dan periode 7–42 hari yang berakhir paling lambat kemarin (WIB).

- Setiap tanggal diuji ulang dengan jendela 84 hari sebelumnya. Random Forest dan rata-rata hari sejenis dibandingkan pada tanggal aktual yang sama. Kolom **Strategi KitchenFlow** mengikuti pemilihan model untuk estimasi harian, memakai tujuh observasi valid terakhir dari riwayat sebelum tanggal uji.
- MAE menunjukkan rata-rata selisih absolut dalam porsi. WAPE membandingkan total selisih absolut dengan total porsi aktual. Bias positif berarti prediksi cenderung terlalu tinggi. Laporan menunjukkan cakupan tanggal yang dinilai serta alasan hari lain dilewati.
- MySQL menyimpan salinan data saat evaluasi diminta dan hasilnya. Permintaan dengan periode, menu, dan data yang sama membuka evaluasi yang sudah ada. Jika catatan berubah, permintaan berikutnya membuat evaluasi baru. Hasil bisa dibuka dari **Riwayat evaluasi** atau diekspor ke CSV.
- Backtest memakai nilai penjualan yang tersimpan saat evaluasi dibuat, termasuk koreksi historis. Hasilnya mengukur performa pada periode dan menu yang dipilih. Untuk pelaporan akademik, simpan periode akhir terpisah jika menggunakan hasil ini untuk menyetel model.
- **Kandidat v2** (`ml-service/forecast_v2.py`, `daily-sales-v2-candidate`) ikut dinilai di setiap backtest sebagai baris dan kolom tambahan. v2 memakai fitur yang sama dengan v1 ditambah periode gajian (tgl 25 s.d. 1), libur nasional dan cuti bersama beserta H-1 (`ml-service/holidays_id.py`, dari SKB 3 Menteri 2026 dan 2027), serta memprediksi rasio terhadap rata-rata 28 hari. v2 **tidak** dipakai oleh estimasi harian maupun Kitchen Planner; `daily-sales-v1` tetap bawaan. v2 baru layak dipromosikan jika unggul di data penjualan asli. Daftar libur perlu ditambah setiap kali SKB tahun berikutnya terbit; tanggal di luar tahun yang tercakup dianggap hari biasa.
- `ml-service/compare_synthetic.py` membandingkan v1 dan v2 pada data **sintetis**. Pola di data itu ditanam oleh generator, jadi hasilnya hanya menunjukkan model mampu menangkap pola yang memang ada, bukan akurasi nyata.
- Backend memproses antrean selama berjalan. Jika proses berhenti saat menangani evaluasi, backend bisa mengambil ulang pekerjaan itu setelah lease dua menit berakhir. Detail gagal bisa dicoba ulang dengan salinan data yang sama.

## Pengujian dan kolaborasi

```cmd
npm run build
npm test
.\ml-service\.venv\Scripts\python.exe -m unittest discover -s ml-service -p "test_*.py"
```

`npm test` membutuhkan MySQL lokal dengan migrasi yang sudah diterapkan. Untuk menguji layanan Python dari backend, jalankan layanan Python terlebih dahulu, lalu jalankan `node --test --test-concurrency=1 test-integration/forecast.cjs test-integration/backtest.cjs` dari folder `backend`.

Untuk mulai mengerjakan fitur baru, jalankan `git switch main`, `git pull --ff-only`, lalu buat branch sendiri dengan `git switch -c feat/nama-fitur`. Setelah pekerjaanmu dipush, buat pull request menuju `main`.
