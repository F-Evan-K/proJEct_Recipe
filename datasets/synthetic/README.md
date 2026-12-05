# Dataset penjualan SINTETIS (berlabel)

> **Semua data di folder ini dikarang.** Gunanya untuk mencoba alur impor CSV, forecasting, dan perbandingan model.
> Jangan dipakai sebagai data restoran sungguhan, dan jangan melaporkan akurasi dari data ini sebagai hasil nyata.
> Setiap file diberi awalan `sintetis-`, dan kolom `sumber` di file label selalu berisi `SINTETIS`.

## Isi folder

| File | Kegunaan |
|---|---|
| `generate_sales.py` | Pembuat dataset. Hanya memakai library standar Python; seed yang sama selalu menghasilkan file yang sama. |
| `test_generate_sales.py` | Tes generator. |
| `sintetis-contoh-120h.csv` | Contoh siap impor: 120 hari × 4 menu (ID 1–4), 7 Agustus – 4 Desember 2026, seed 2026. |
| `sintetis-contoh-120h.truth.csv` | Label untuk contoh di atas: permintaan sebenarnya dan setiap komponennya. |

## Dua jenis file

**1. File impor** (`sintetis-<nama>.csv`) memakai format impor KitchenFlow: `menu_id,tanggal,porsi,kondisi`.
Kondisi berisi `normal`, `stockout`, atau `tutup`. Satu file berisi paling banyak 1.000 baris; bila lebih, generator membaginya menjadi `-bagian1`, `-bagian2`, dan seterusnya.

**2. File label** (`sintetis-<nama>.truth.csv`) berisi jawaban yang pada data asli tidak pernah diketahui:

| Kolom | Arti |
|---|---|
| `porsi_tercatat` | Angka yang masuk ke file impor. |
| `permintaan_sebenarnya` | Permintaan pelanggan yang sebenarnya. Pada hari **stockout**, angka ini lebih besar dari `porsi_tercatat` karena penjualan terhenti saat stok habis. |
| `rata_rata_dasar` | Rata-rata porsi pada Senin–Kamis. |
| `efek_hari` | Pengali hari: Jumat dan Sabtu–Minggu berbeda per menu. |
| `efek_gajian` | 1,12 pada tanggal 25 sampai tanggal 1, selain itu 1. |
| `efek_tren` | Pertumbuhan atau penurunan per minggu. |
| `nilai_harapan` | Dasar × hari × gajian × tren, sebelum ditambah noise acak. |
| `peristiwa` | `hari_libur` (tutup) atau `kehabisan_stok`. |
| `sumber`, `generator`, `seed` | Penanda bahwa baris ini sintetis, versi generator, dan seed-nya. |

## Pola yang ditanam

- Empat profil menu: ramai dan naik pelan, stabil, makan siang kantor (sepi di akhir pekan), serta menu kecil yang naik-turun.
- Ramai di akhir pekan dan hari Jumat, dan naik sekitar 12% di masa gajian.
- Tutup pada 1 Januari, 17 Agustus, dan 25 Desember.
- Sekitar 4% hari buka mengalami stockout; penjualan berhenti di 50–90% dari permintaan.
- Noise acak sekitar 10–25% per hari.

## Cara memakai

Membuat data baru yang berakhir kemarin (zona Asia/Jakarta). Model hanya mau memprediksi bila data terakhir paling lama 7 hari yang lalu:

```powershell
cd datasets\synthetic
..\..\ml-service\.venv\Scripts\python.exe generate_sales.py --days 120
```

File muncul di `datasets/synthetic/output/`; folder ini tidak ikut di-commit. Pilihan lain:
`--menus 1,2,3,4` (sesuaikan dengan ID di halaman impor), `--end 2026-12-04`, `--seed 7`, `--name nama-file`.

Lalu impor lewat **AI Forecasting → Impor riwayat penjualan → Periksa CSV → Simpan**.

Menjalankan tes:

```powershell
..\..\ml-service\.venv\Scripts\python.exe -m unittest test_generate_sales
```
