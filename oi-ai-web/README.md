# Oi AI — Core Web Platform & AI Orchestrator (`oi-ai-web`)

Repo utama **Oi AI** (Kategori Ekonomi Digital — Tech League GDGOC IPB) berbasis **Laravel 12 + Inertia.js + React + Tailwind v4 + Chart.js + Dompdf + MySQL**.

Terhubung dengan repo pasangan: **`oi-ai-bot`** (WhatsApp Gateway Node.js + Baileys).

## Fitur Utama
- **Channel-Agnostic AI Orchestrator (`OiAgentService`)** + **DeepSeek API (`deepseek-chat`)** (max 4 iterasi tool calling + fallback demo lokal jika API key belum diisi).
- **Bulk Stock Update via WhatsApp** (1–100+ cabang per nama atau per region, konfirmasi 2-langkah sebelum→sesudah).
- **Auto-Register Customer WA** & **Mapping Nomor WA Owner / Branch Admin langsung di Web (`System Settings`)**.
- **Approval Engine** (`DB::transaction` + `SELECT ... FOR UPDATE` anti-double-approve & anti-deadlock).
- **Multi-Branch Inventory** (siap 100+ cabang: filter region, search debounce + `AbortController`, pagination, & riwayat mutasi `stock_movements`).
- **Business Reporting & 4-Week Moving Average Forecast** (Chart.js, link privat token SHA-256 berlaku 24 jam, ekspor PDF & CSV aman formula injection).
- **Kontrol WhatsApp Gateway di Dashboard Admin** (Pairing Code 8-digit, QR Code, Reconnect, Logout, plus Chat Simulator).
- **Agent Audit Logs** dengan pelacakan token & estimasi biaya USD (pantau budget `~$4 USD`).

## Instalasi Lokal
```bash
composer install
npm install
cp .env.example .env
php artisan key:generate
# Atur DB_DATABASE=oi_ai, INTERNAL_API_KEY, dan DEEPSEEK_API_KEY di .env
php artisan migrate --seed
npm run build
php artisan serve
```

## Pengujian Otomatis
```bash
php artisan test
```

## Catatan Deploy Cloud Hosting (Hyper Cloud Host — PHP 8.2.37)
Karena server tidak memiliki Node.js/Composer:
1. Build lokal: `composer install --no-dev --optimize-autoloader` dan `npm run build`.
2. Upload isi `oi-ai-web/` (termasuk `vendor/` dan `public/build/`, tanpa `node_modules/` & `.env` lokal) via FTP.
3. Buat database MySQL di cPanel, atur `.env` produksi, lalu jalankan `php artisan migrate --force` lewat Terminal cPanel.
