# Oi AI — Arsitektur Sistem & Blueprint Teknis Final

> **Kategori Lomba:** Ekonomi Digital — Tech League GDGOC IPB  
> **Brand:** **Oi AI** (*Multi-Branch WhatsApp AI Business Agent*)  
> **Target Skala:** Enterprise multi-cabang **100+ cabang** (demo lomba: **10 cabang** lintas wilayah/region)  
> **AI Engine:** **DeepSeek API** (`deepseek-chat`, multi-step tool calling, budget hemat `~$4 USD`)  
> **Model Repositori:** **2 Repo Terpisah** (`oi-ai-web` & `oi-ai-bot`)

---

## 1. Pemetaan Arsitektur & Komponen

```text
[Owner / Branch Admin / Customer di WhatsApp]
            │ (Pesan Teks / Future: Voice Note & AI Voice Call)
            ▼
┌──────────────────────────────────────────────────────────┐
│ REPO 2: oi-ai-bot  (Node.js + @whiskeysockets/baileys)   │
│ • Menjaga koneksi WebSocket WhatsApp & auto-reconnect    │
│ • Pairing Code 8-digit & QR Code (dikontrol dari Web!)   │
│ • Resolve @lid / normalisasi nomor HP ke format 628...   │
│ • Kirim pesan masuk & status ke oi-ai-web                │
│ • Zero Direct DB Access (tidak pernah sentuh MySQL!)     │
└──────────────────────────┬───────────────────────────────┘
                           │ HTTP JSON (Header: X-Internal-API-Key)
                           │ (Polling ringan status/perintah pairing tiap 3s)
                           ▼
┌──────────────────────────────────────────────────────────┐
│ REPO 1: oi-ai-web  (Laravel 12 + Inertia.js + React)     │
│ Hosting: Hyper Cloud Host (PHP 8.2.37, FTP + MySQL)      │
│ • Channel-Agnostic Orchestrator: OiAgentService          │
│   (hari ini: whatsapp | roadmap: voice call WebRTC/SIP)  │
│ • BusinessTools (RBAC + Branch Scope + Zero Direct SQL)  │
│ • Approval Engine & Bulk Stock Confirm (FOR UPDATE Lock) │
│ • stock_movements (audit mutasi per perubahan stok)      │
│ • ReportService & ForecastService (Moving Average 4W)    │
│ • Dashboard Admin React (sesuai docs/design-reference.jpg)│
└──────────────────────────────────────────────────────────┘
```

### Realitas Infrastruktur Hosting (Terverifikasi 23 Des 2026)
- **Hyper Cloud Host**: `PHP 8.2.37` (cocok Laravel 12), `git` tersedia, namun **`node`, `npm`, `composer`, `pm2`, `screen`, `tmux` TIDAK tersedia**.
- **Deploy `oi-ai-web`**: Build `vendor/` dan `public/build/` di lokal → upload via FTP ke hosting → jalankan migrasi via Terminal cPanel (`php artisan migrate`).
- **Jalankan `oi-ai-bot`**: Dijalankan di luar shared hosting (laptop saat demo / VPS atau container kecil terpisah untuk 24/7). Setelah `node src/index.js` hidup 1x, **Pairing Code 8-digit, QR Code, status koneksi, reconnect, dan logout dikontrol 100% dari Dashboard Admin Web**.

---

## 2. Skema Database MySQL (14 Tabel Inti)

| # | Tabel | Fungsi Utama & Guard Integritas |
|---|---|---|
| 1 | `branches` | Master cabang (`code` UNIQUE, `name`, `region`, `city`, `is_active`). Siap 100+ cabang dengan filter region. |
| 2 | `products` | Master barang/bahan (`sku` UNIQUE, `name`, `unit`, `price DECIMAL(12,2)`, `min_stock_threshold`, `is_active`). |
| 3 | `stocks` | Saldo stok per cabang (`UNIQUE(branch_id, product_id)`, `quantity DECIMAL(12,2)`, index `(product_id, quantity)`). Wajib `FOR UPDATE` saat mutasi. |
| 4 | `stock_movements` | **Audit mutasi stok** (`branch_id`, `product_id`, `type`: `in`/`out`/`adjustment`/`order`, `qty_before`, `qty_delta`, `qty_after`, `actor_type`, `actor_id`, `reference_type`, `reference_id`, `note`). |
| 5 | `users` | Akun login Dashboard Web (`name`, `email` UNIQUE, `password`, `phone` UNIQUE nullable `628...`, `role`: `owner`/`branch_admin`, `branch_id` nullable). **Sumber otorisasi nomor Owner & Admin!** |
| 6 | `customers` | Identitas WA (`name`, `phone` UNIQUE `628...`, `role`: `customer`/`branch_admin`/`owner`, `branch_id` nullable). Nomor asing **auto-register** sebagai `customer`. |
| 7 | `orders` | Transaksi pesanan (`order_code` UNIQUE, `customer_id`, `branch_id`, `status`: `draft`/`pending_approval`/`approved`/`completed`/`rejected`, `total DECIMAL(14,2)`). |
| 8 | `order_items` | Detail pesanan multi-item (`order_id`, `product_id`, `quantity`, `price` snapshot historis). |
| 9 | `conversations` | Sesi percakapan multi-channel (`channel`: `whatsapp`/`voice`/`web`, `phone`, `last_active_at`, `UNIQUE(channel, phone)`). |
| 10 | `messages` | Riwayat pesan (`wa_message_id` UNIQUE nullable, `direction`: `in`/`out`, `type`, `status`: `processing`/`done`/`failed`, `content`). |
| 11 | `approval_requests` | Antrean Approval Engine terpusat (`action_type`: `approve_order`/`bulk_stock_adjustment`, `reference_id`, `requested_by_phone`, `payload` JSON, `summary_text`, `confirm_code`, `status`: `pending`/`approved`/`rejected`/`expired`, `approved_by` FK `users`, `expires_at`, `executed_at`). |
| 12 | `agent_logs` | Audit AI lengkap (`conversation_id`, `message_id`, `approval_request_id`, `tool_name`, `input` JSON, `output` JSON, `prompt_tokens`, `completion_tokens`, `estimated_cost_usd`, `latency_ms`, `status`). |
| 13 | `business_reports` | Arsip laporan privat (`owner_id` FK `users`, `report_type`, `period_start`, `period_end`, `report_data` JSON, `access_token_hash` SHA-256 UNIQUE, `expires_at`). |
| 14 | `wa_sessions` | State kontrol gateway Baileys (1 baris singleton): `status`, `connected_phone`, `qr_code`, `pairing_code`, `pending_command`, `command_payload`, `last_seen_at`. (Tanpa `wa_outbox` sesuai kesepakatan!) |

---

## 3. Keamanan & Strategi Skala 100+ Cabang

1. **Zero Direct DB Access & Zero `approve_order` Tool**: DeepSeek **tidak pernah** diberi akses SQL bebas maupun tool eksekusi final (`approve_order`). Eksekusi stok & approval hanya terjadi via `ApprovalService` (tombol Dashboard Owner) atau balasan konfirmasi 2-langkah `YA/OK` dari nomor `owner` yang cocok dengan `approval_requests` aktif (expired 15 menit).
2. **Prioritas Role Selalu Live DB**: Setiap pesan WA masuk, sistem cek `users.phone` terlebih dahulu (untuk `owner` & `branch_admin` yang diinput dari Web Settings), baru jatuh ke `customers.phone` (auto-create sebagai `customer` jika nomor baru). **Tidak pernah** percaya cache role di `conversations`.
3. **Anti-Bengkak Token DeepSeek (`~$4 USD`)**:
   - Riwayat chat dipotong **8 pesan terakhir**.
   - Semua perhitungan (sum omzet, top 5 produk, moving average 4 minggu, batch 100 cabang) dikerjakan **SQL / Laravel**.
   - Untuk bulk update stok banyak cabang, payload lengkap disimpan di DB (`approval_requests.payload`), LLM hanya terima ringkasan total.
   - Setiap tool call dicatat `prompt_tokens`, `completion_tokens`, dan `estimated_cost_usd` di `agent_logs`.
4. **Anti-Race Condition & Anti-Deadlock**:
   - `DB::transaction()` + `SELECT ... FOR UPDATE` pada `approval_requests` dan `stocks` (diurutkan `ORDER BY branch_id, product_id`).
   - Idempotensi `wa_message_id` dengan status `processing` / `done` / `failed` (aman saat retry).
   - Rate limit `/api/internal/wa/incoming` per nomor `phone` (bukan per IP bot).
5. **Laporan Privat Aman**:
   - Token mentah hanya dikirim via link WA/ditampilkan sekali; DB hanya simpan `hash('sha256', $token)`.
   - Verifikasi `hash_equals` + `expires_at` (24 jam) + header `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex`, `Cache-Control: private, no-store`.

---

## 4. Kontrak API Internal (`oi-ai-bot` ↔ `oi-ai-web`)

Seluruh endpoint di bawah `/api/internal/wa/*` dilindungi header `X-Internal-API-Key` (`hash_equals`).

| Method | Endpoint | Fungsi |
|---|---|---|
| `POST` | `/api/internal/wa/incoming` | Kirim pesan WA masuk `{wa_message_id, phone, push_name, type, text}`. Mengembalikan `{reply_text, status, meta}`. |
| `POST` | `/api/internal/wa/status` | Bot lapor heartbeat, status (`connected`/`waiting_qr`/`waiting_pairing`/`disconnected`), `connected_phone`, `qr_code`, `pairing_code`. |
| `GET` | `/api/internal/wa/command` | Bot polling perintah dari Dashboard Admin (`request_qr`, `request_pairing`, `reconnect`, `logout`). |
| `POST` | `/api/internal/wa/command/ack` | Bot menandai perintah dari Admin sudah dieksekusi / gagal. |

---

## 5. AI Tools (`OiAgentService` + `BusinessTools.php`)

| Tool | Fungsi | Role Diizinkan |
|---|---|---|
| `get_product_catalog` | Daftar produk aktif, satuan, harga resmi (limit & filter search) | `customer`, `branch_admin`, `owner` |
| `search_branches` | Cari cabang berdasarkan nama, kota, atau `region` (siap 100+ cabang) | `customer`, `branch_admin`, `owner` |
| `get_stock` | Cek stok produk per cabang atau lintas region | `customer`, `branch_admin`, `owner` |
| `create_order_draft` | Buat `orders` (`pending_approval`) + `approval_requests` (multi-item!) | `customer`, `branch_admin`, `owner` |
| `get_branch_sales` | Ringkasan omzet & pesanan selesai (dikunci `branch_id` untuk admin) | `branch_admin`, `owner` |
| `get_low_stock_report` | Daftar item di bawah `min_stock_threshold` + ringkasan per region | `owner` |
| `get_best_selling_products` | Top 5 produk terlaris dari pesanan `completed` | `owner` |
| `forecast_product_demand` | Estimasi kebutuhan stok minggu depan (Moving Average 4 minggu kalender penuh) | `owner` |
| `generate_report` | Simpan snapshot laporan JSON ke `business_reports` + kirim URL token privat 24 jam | `owner` |
| `propose_bulk_stock_adjustment` | **Gebrakan Utama:** Ajukan tambah/kurang/set stok 1–100 cabang (per nama atau per region) → preview total sebelum→sesudah → tunggu konfirmasi `YA/OK` atau Approval Web | `owner` |
| `confirm_pending_action` | Mengeksekusi `approval_requests` (`bulk_stock_adjustment`) hanya jika pesan terbaru berisi persetujuan eksplisit dari Owner yang sama | `owner` |
| `cancel_pending_action` | Membatalkan pengajuan `pending` milik Owner | `owner` |

---

## 6. Design System & Palet Warna (Kesepakatan Tim)

Referensi visual tersimpan di [`docs/design-reference.jpg`](./docs/design-reference.jpg).

| Token | Hex | Penggunaan |
|---|---|---|
| `--oi-navy-950` | `#121A26` | Background sidebar gelap |
| `--oi-navy-900` | `#182334` | Surface hover / card footer sidebar |
| `--oi-navy-800` | `#1E2E42` | Seri chart utama & heading gelap |
| `--oi-navy-700` | `#2A4365` | Seri chart kedua |
| `--oi-steel-500` | `#4E6E94` | Seri chart pendukung |
| `--oi-amber-500` | `#D98A1C` | Accent utama (nav aktif, tombol primer, bar chart emas, badge pending) |
| `--oi-amber-600` | `#B87110` | Hover accent utama |
| `--oi-amber-50` | `#FDF3E3` | Background badge warning/pending |
| `--oi-amber-900` | `#8A5308` | Teks badge warning/pending (WCAG AA) |
| `--oi-canvas` | `#F4F6F9` | Background utama halaman |
| `--oi-surface` | `#FFFFFF` | Card, tabel, top bar |
| `--oi-border` | `#E2E8F0` | Garis tepi halus |
| `--oi-emerald-500` | `#10B981` | Status Safe / Connected / Active Token |
| `--oi-rose-600` | `#DC2626` | Status Critical / Rejected / Offline |

---

## 7. Arsitektur 2-Agent Saling Oper (Multi-Agent Handoff)

```text
[Penelepon di WhatsApp (HP / WA Web)]
       │ Audio 16 kHz / 24 kHz kontinu (60 ms frame, anti "Menghubungkan ulang...")
       ▼
┌────────────────────────────────────────────────────────────────┐
│ AGENT 1 — Voice Concierge Agent (oi-ai-bot / Gemini Live API)  │
│ • Model: gemini-2.5-flash-native-audio-latest (voice: Zephyr)  │
│ • Obrolan 2-arah < 1 detik, smooth barge-in (fade-out 80 ms)   │
│ • Tutup telepon otomatis (hangup_call) & telepon balik         │
│   terjadwal (schedule_callback via calls.place)                │
└──────────────────────────────┬─────────────────────────────────┘
                               │ Handoff terstruktur (tool: query_oi_ai)
                               │ channel = "voice" + X-Internal-API-Key
                               ▼
┌────────────────────────────────────────────────────────────────┐
│ AGENT 2 — Operations Agent (oi-ai-web / DeepSeek + MySQL)      │
│ • Fast-Lane Voice Handoff: riwayat dipangkas 3 pesan & skip    │
│   putaran LLM ke-2 untuk aksi baca SQL (hemat ~50% token!)     │
│ • Validasi role live DB, Approval Engine (FOR UPDATE lock),    │
│   Bulk Stock 100+ cabang, stock_movements, & Laporan Privat    │
│ • Mengembalikan { reply_text, handoff_data, fast_handoff }     │
└────────────────────────────────────────────────────────────────┘
```

Seluruh operan antar-agent tercatat otomatis di halaman **Log Aktivitas AI** (`/audit-logs`) dengan badge `Agent 1 → 2 · Telepon` vs `Agent 2 · WhatsApp` beserta token & biaya USD.
