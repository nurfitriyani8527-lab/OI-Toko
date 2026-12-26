# Daftar Fitur & Panduan Tim — Oi AI

Dokumen ini dibuat supaya seluruh tim langsung paham **fitur apa saja yang dibangun**, **struktur 2 repo**, dan **cara menjalankannya** di laptop masing-masing.

---

## 1. Struktur Folder Proyek (2 Repo Terpisah)

```text
Sistem Oi Toko/
├── flow.md                    # Dokumen proposal awal (tidak diubah)
├── ARCHITECTURE.md            # Blueprint arsitektur final Oi AI
├── FITUR_DAN_PANDUAN_TIM.md   # Dokumen ini
├── docs/
│   └── design-reference.jpg   # Referensi desain & warna kesepakatan tim
├── oi-ai-web/                 # REPO 1: Laravel 12 + Inertia.js + React + MySQL
└── oi-ai-bot/                 # REPO 2: Node.js + Baileys WhatsApp Gateway
```

---

## 2. Daftar Fitur Lengkap (Dari `flow.md` + Gebrakan Baru `Oi AI`)

### A. Modul Core & Autentikasi
- [x] **Login Dashboard Role-Based (`owner` & `branch_admin`)** — tabel `users` terpisah dari `customers`.
- [x] **Kelola Nomor WA Owner & Branch Admin dari Web** (`System Settings`) — bot otomatis mengenali siapa Owner & siapa Admin cabang mana tanpa edit DB manual.
- [x] **Auto-Register Nomor WA Asing sebagai `customer`** — juri/pelanggan baru langsung bisa chat tanya stok lintas cabang.
- [x] **Branch Scoping Ketat** — `branch_admin` hanya melihat stok, pesanan, dan penjualan cabangnya sendiri.

### B. Modul WhatsApp AI Agent (DeepSeek Multi-Step)
- [x] **Multi-Step Tool Calling (max 4 iterasi)** via `deepseek-chat` + fallback aman kalau API key belum diisi / kuota habis.
- [x] **Idempotensi Pesan Masuk (`wa_message_id`)** — anti-balas ganda saat event Baileys masuk 2x.
- [x] **Cek Katalog, Cari Cabang (per nama/region), & Cek Stok Real-Time** lewat bahasa alami.
- [x] **Buat Draf Pesanan Multi-Item via WA** (`create_order_draft`) — tidak langsung potong stok!
- [x] **Bulk Update Stok 1–100 Cabang via Ngobrol di WA** — contoh: *"Tambah bawang merah 50 kg ke semua cabang Jabodetabek"* → preview total sebelum→sesudah → Owner balas **YA/OK** → eksekusi atomik!
- [x] **Simulator Chat AI di Dashboard Web** — memudahkan tim/juri menguji alur DeepSeek bahkan saat WA bot belum terkoneksi.

### C. Modul Koneksi WhatsApp di Dashboard Admin (Tanpa Terminal!)
- [x] **Pairing Code 8 Karakter** — masukkan nomor HP di web → dapat kode `XXXX-XXXX` → tautkan di HP (tanpa perlu scan kamera!).
- [x] **Tab QR Code** — alternatif scan QR langsung dari layar Dashboard Admin (auto-refresh).
- [x] **Monitoring Live + Tombol Reconnect & Logout** — kontrol penuh dari web (khusus `owner`).
- [x] **Panel Channel Hub** — WhatsApp (`Active`), AI Voice Call (`Roadmap Phase 2`), Web Simulator (`Active`).

### D. Modul Approval Engine & Audit Mutasi
- [x] **Approval Engine Terpusat** (`orders` & `bulk_stock_adjustment`) — `DB::transaction()` + `SELECT ... FOR UPDATE` anti-double-approve & anti-deadlock.
- [x] **Multi-Branch Inventory (siap 100+ cabang)** — filter region, search debounce + `AbortController`, pagination, manual adjustment dengan catatan.
- [x] **Riwayat Mutasi Stok (`stock_movements`)** — melacak `qty_before`, `qty_delta`, `qty_after`, pelaku, dan sumber perubahan di setiap cabang.
- [x] **Agent Audit Logs (`agent_logs`)** — melacak setiap pemanggilan tool AI, **token terpakai**, **estimasi biaya USD (pantau budget ~$4)**, dan **latency ms**.

### E. Modul Reporting, Forecasting & Ekspor
- [x] **Multi-Branch Revenue Performance (Chart.js)** — grafik batang & tren pendapatan mingguan lintas cabang.
- [x] **4-Week Demand Forecast (Moving Average)** — grafik aktual vs estimasi kebutuhan stok minggu berikutnya (diberi label `Estimasi`).
- [x] **Top 5 Best-Selling Products & Restock Alerts** — item di bawah `min_stock_threshold`.
- [x] **Private Report Link (Token SHA-256, berlaku 24 jam)** — `/reports/{token}` dengan proteksi `no-referrer` & `noindex`.
- [x] **Ekspor CSV (aman formula injection) & PDF (Dompdf)**.

### F. Data Demo Lomba (Diminta Eksplisit)
- [x] **Seeder 10 Cabang** (Jabodetabek, Jawa Barat, Jawa Tengah, Jawa Timur, Sumatera)
- [x] **12 Bahan/Produk Pokok** + stok variatif (termasuk item menipis untuk demo restock alert)
- [x] **Histori Pesanan `completed` 4 minggu penuh + beberapa `pending_approval`** siap demo grafik & approval!

### G. Roadmap Phase 2 (Tidak Dipaksa MVP)
- [ ] **AI Voice Call ("Halo, Oi AI!")** berbasis WebRTC / LiveKit / SIP Telephony
- [ ] **Voice Note Transcription (STT Whisper)** di `oi-ai-bot`
- [ ] **Alur Pembatalan Pesanan (`cancelled`) & Transfer Stok Antar-Cabang**

---

## 3. Cara Menjalankan di Laptop Tim

### A. Jalankan `oi-ai-web` (Laravel + Inertia + React)
```bash
cd oi-ai-web
composer install
npm install
cp .env.example .env
php artisan key:generate
# Atur DB_DATABASE=oi_ai, DEEPSEEK_API_KEY, INTERNAL_API_KEY di .env
php artisan migrate --seed
npm run build   # atau 'npm run dev' saat coding
php artisan serve
```

### B. Jalankan `oi-ai-bot` (Node.js + Baileys)
```bash
cd oi-ai-bot
npm install
cp .env.example .env
# Samakan INTERNAL_API_KEY dan LARAVEL_API_URL=http://127.0.0.1:8000
npm start
```
Setelah bot berjalan, buka Dashboard Admin → menu **WhatsApp AI Agent** → masukkan nomor HP WA bot → klik **Minta Pairing Code** (atau pilih tab **QR Code**) → tautkan dari aplikasi WhatsApp di HP.

---

## 4. Akun Demo Lokal (Hasil Seeder)

> **Catatan Keamanan:** Kredensial demo ini **hanya untuk lokal/lomba**, wajib ganti password saat deploy produksi!

| Role | Email | Password | Nomor WA Contoh |
|---|---|---|---|
| Owner (Semua Cabang) | `owner@oiai.test` | `password123` | `6281234567890` |
| Branch Admin (Palembang) | `admin.plm@oiai.test` | `password123` | `6281234567891` |
| Branch Admin (Jakarta) | `admin.jkt@oiai.test` | `password123` | `6281234567892` |

*(Nomor WA di atas bisa langsung diubah dari menu **System Settings** di Dashboard Admin!)*

---

## 5. Deploy ke Cloud Hosting (Hyper Cloud Host — FTP)
Karena hosting menggunakan **PHP 8.2.37** tanpa Node.js/Composer:
1. Di laptop: jalankan `composer install --no-dev --optimize-autoloader` dan `npm run build` di folder `oi-ai-web/`.
2. Upload isi folder `oi-ai-web/` (termasuk `vendor/` dan `public/build/`, **kecuali** `node_modules/` dan `.env` lokal) ke hosting via FTP.
3. Buat database MySQL di cPanel dan sesuaikan `.env` produksi (`APP_ENV=production`, `APP_DEBUG=false`, `APP_URL`, `DB_*`, `DEEPSEEK_API_KEY`, `INTERNAL_API_KEY`).
4. Lewat Terminal cPanel: jalankan `php artisan migrate --force` dan `php artisan config:cache`.
5. Jalankan `oi-ai-bot` dari laptop demo atau VPS kecil, arahkan `LARAVEL_API_URL` ke domain web.
