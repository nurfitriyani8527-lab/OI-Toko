# Oi Toko

Platform manajemen operasional bisnis multi-cabang berbasis Laravel dan gateway WhatsApp AI berbasis Node.js (Baileys).

## Ringkasan Fitur

- **Multi-cabang**: Pengelolaan stok, produk, dan operasional lintas cabang/wilayah dengan kontrol akses berbasis peran (Owner & Admin Cabang) serta validasi perubahan stok massal via WhatsApp Owner.
- **WhatsApp AI**: Asisten AI via WhatsApp (dan simulator di halaman `/whatsapp`) untuk cek stok, membuat draf pesanan, dan mengajukan pembaruan stok dengan alur konfirmasi aman.
- **Telepon Suara**: Penanganan panggilan suara WhatsApp 2-arah oleh AI (`baileys-voip` + Gemini Live atau fallback Whisper + DeepSeek + TTS).
- **Pesanan & Verifikasi Pembayaran**: Alur pemesanan dari web/WhatsApp (`/buat-pesanan`, `/bayar/{token}`, `/cek-pesanan`) hingga verifikasi bukti pembayaran di dashboard (`/orders`).
- **Laporan PDF/CSV**: Ekspor laporan operasional dan transaksi dalam format PDF dan CSV (termasuk arsip dan tautan privat bertoken).
- **Dynamic Branding**: Kustomisasi identitas/tampilan bisnis serta pengaturan QRIS/bank secara dinamis dari halaman Pengaturan (`/settings`).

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

> Pastikan database MySQL (`oi_ai`, atau sesuai `DB_CONNECTION` di `oi-ai-web/.env`) sudah aktif sebelum menjalankan `php artisan migrate --seed`.
> Pastikan `INTERNAL_API_KEY` di `oi-ai-web/.env` dan `oi-ai-bot/.env` **identik persis** (tanpa spasi berlebih) agar koneksi bot, heartbeat, dan QR Code berjalan normal.
> Untuk pengembangan lokal dengan *hot reload*, `npm run build` dapat diganti dengan `npm run dev` di terminal terpisah.

### 2. Gateway WhatsApp (`oi-ai-bot`)

Buka terminal baru, salin `oi-ai-bot/.env.example` menjadi `oi-ai-bot/.env`, pastikan `LARAVEL_API_URL` (`http://127.0.0.1:8000`) dan `INTERNAL_API_KEY` sama persis dengan `oi-ai-web/.env`, lalu jalankan:

```bash
cd oi-ai-bot
npm install && npm start
```

> Untuk fitur AI chat, isi `DEEPSEEK_API_KEY` di `oi-ai-web/.env`. Untuk fitur telepon suara, isi `GEMINI_API_KEY` di `oi-ai-bot/.env` (atau gunakan fallback Whisper + DeepSeek + Google TTS).

## Akun Demo (Juri)

Berikut akun bawaan dari `DatabaseSeeder` (password sama untuk semua akun):

| Peran | Email | Password | Cabang |
| --- | --- | --- | --- |
| Owner | `owner@oiai.test` | `password123` | Semua cabang |
| Admin Cabang | `admin.plm@oiai.test` | `password123` | Palembang Pusat (`PLM-01`) |
| Admin Cabang | `admin.jkt@oiai.test` | `password123` | Jakarta Selatan (`JKT-01`) |
