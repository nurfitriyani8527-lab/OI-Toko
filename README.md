# Oi AI

Platform manajemen operasional bisnis multi-cabang berbasis Laravel dan gateway WhatsApp AI berbasis Node.js (Baileys).

## Ringkasan Fitur

- **Multi-cabang**: Pengelolaan stok, produk, dan operasional lintas cabang/wilayah dengan kontrol akses berbasis peran (Owner & Admin Cabang) serta Approval Engine untuk perubahan stok massal.
- **WhatsApp AI**: Asisten AI via WhatsApp untuk cek stok, membuat draf pesanan, dan mengajukan pembaruan stok dengan alur konfirmasi aman.
- **Telepon Suara**: Penanganan panggilan suara WhatsApp 2-arah ol h AI (`baileys-voip` + Gemini Live atau fallback Whisper + DeepSeek + TTS).
- **Pesanan & Verifikasi Pembayaran**: Alur pemesanan dari WhatsApp hingga persetujuan dan verifikasi pembayaran di dashboard.
- **Laporan PDF/CSV**: Ekspor laporan operasional dan transaksi dalam format PDF dan CSV.
- **Dynamic Branding**: Kustomisasi identitas/tampilan bisnis secara dinamis dari pengaturan sistem.

## Arsitektur Singkat

```text
oi-ai-web (Laravel 12 + Inertia)  ↔  HTTP API (INTERNAL_API_KEY)  ↔  oi-ai-bot (Node.js + Baileys)
```

- **`oi-ai-web`**: Backend utama, dashboard web (Owner/Admin), database, orkestrasi AI, Approval Engine, laporan PDF/CSV, dan manajemen sesi WhatsApp.
- **`oi-ai-bot`**: Layanan gateway WhatsApp (chat & telepon suara) yang meneruskan pesan/panggilan ke `oi-ai-web`, melakukan *polling* perintah admin (Pairing Code / QR / Reconnect / Logout), dan mengirim *heartbeat* status.

## Instalasi Lokal

### 1. Backend & Dashboard (`oi-ai-web`)

```bash
cd oi-ai-web
composer install
npm install
cp .env.example .env
php artisan key:generate
php artisan migrate --seed
php artisan storage:link
npm run build
php artisan serve
```

> Pastikan `INTERNAL_API_KEY` di `oi-ai-web/.env` diatur sama persis dengan di `oi-ai-bot/.env`.

### 2. Gateway WhatsApp (`oi-ai-bot`)

Buka terminal baru, pastikan `LARAVEL_API_URL` dan `INTERNAL_API_KEY` pada `oi-ai-bot/.env` (salin dari `.env.example`) sudah sesuai, lalu jalankan:

```bash
cd oi-ai-bot
npm install && npm start
```

> Untuk fitur telepon suara, isi `GEMINI_API_KEY` di `oi-ai-bot/.env` atau gunakan fallback Whisper + DeepSeek + Google TTS.

## Akun Demo (Juri)

Berikut akun bawaan dari `DatabaseSeeder` (password sama untuk semua akun):

| Peran | Email | Password | Cabang |
| --- | --- | --- | --- |
| Owner | `owner@oiai.test` | `password123` | Semua cabang |
| Admin Cabang | `admin.plm@oiai.test` | `password123` | Palembang Pusat (`PLM-01`) |
| Admin Cabang | `admin.jkt@oiai.test` | `password123` | Jakarta Selatan (`JKT-01`) |
