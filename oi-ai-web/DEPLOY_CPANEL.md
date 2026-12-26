# Panduan Deploy `oi-ai-web` ke cPanel (`oitoko.kemaswebstudio.id`)

Alur otomatis: setiap kali kamu atau temanmu `git push origin main`, **GitHub Actions** akan otomatis menjalankan `composer install --no-dev` + `npm run build` di cloud (PHP 8.2 + Node 22), lalu mengunggah hasilnya lewat **FTP** ke cPanel **tanpa menimpa `.env`, `storage/`, maupun file upload user** (logo, QRIS, bukti pembayaran).

---

## 1. Setup Subdomain, Database & Akun FTP di cPanel

1. **cPanel → Domains**
   - Buat subdomain **`oitoko.kemaswebstudio.id`**.
   - Arahkan **Document Root** tepat ke folder `/public`:
     `/home/gzjwbpnh/oitoko.kemaswebstudio.id/public`
     *(Wajib berujung `/public` agar file `.env` dan kode backend tidak bisa diakses dari browser.)*

2. **cPanel → MySQL® Databases**
   - Buat database baru (mis. `gzjwbpnh_oitoko`).
   - Buat user database + password kuat, lalu hubungkan ke database dengan **ALL PRIVILEGES**.

3. **cPanel → FTP Accounts**
   - Buat akun FTP khusus (mis. `oitoko@kemaswebstudio.id`) dengan **Directory**:
     `/home/gzjwbpnh/oitoko.kemaswebstudio.id`
   - Catat: **FTP Server** (mis. `ftp.kemaswebstudio.id`), **FTP Username**, dan **FTP Password**.

---

## 2. Simpan Kredensial FTP ke GitHub Secrets (Sekali Saja)

Di repo **PRIVATE** `oi-ai-web` → **Settings → Secrets and variables → Actions → New repository secret**, tambahkan:

- `FTP_SERVER` → alamat FTP cPanel (tanpa `ftp://`)
- `FTP_USERNAME` → username FTP penuh (mis. `oitoko@kemaswebstudio.id`)
- `FTP_PASSWORD` → password akun FTP
- `FTP_SERVER_DIR` *(opsional)* → isi `./` jika directory akun FTP sudah langsung menunjuk `/home/gzjwbpnh/oitoko.kemaswebstudio.id`

> Setelah 3 secret wajib terisi, kamu bisa kirim/set via `gh secret set` atau langsung lewat GitHub UI. **Jangan pernah menulis password FTP di file kode atau repo.**

---

## 3. Siapkan `.env` Produksi di cPanel (Upload Sekali Saja)

Buka **cPanel → File Manager → `/home/gzjwbpnh/oitoko.kemaswebstudio.id`**, buat file `.env` berisi:

```env
APP_NAME="Oi AI"
APP_ENV=production
APP_KEY=
APP_DEBUG=false
APP_URL=https://oitoko.kemaswebstudio.id

LOG_CHANNEL=stack
LOG_LEVEL=error

DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=GANTI_NAMA_DB_CPANEL
DB_USERNAME=GANTI_USER_DB_CPANEL
DB_PASSWORD=GANTI_PASSWORD_DB_CPANEL

SESSION_DRIVER=database
CACHE_STORE=database
QUEUE_CONNECTION=database

INTERNAL_API_KEY=GANTI_SECRET_MINIMAL_32_KARAKTER
DEEPSEEK_API_KEY=GANTI_DEEPSEEK_API_KEY
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-chat

STT_API_KEY=GANTI_GROQ_API_KEY
STT_BASE_URL=https://api.groq.com/openai/v1
STT_MODEL=whisper-large-v3-turbo
STT_LANGUAGE=id
```

---

## 4. Perintah Pertama Kali di Terminal cPanel (Jalankan Sekali)

Buka **cPanel → Terminal**, lalu jalankan satu per satu:

```bash
cd ~/oitoko.kemaswebstudio.id

# 1. Buat struktur folder storage & cache (karena storage/ tidak ditimpa FTP)
mkdir -p storage/app/public storage/app/private/payment-proofs \
  storage/framework/cache/data storage/framework/sessions \
  storage/framework/testing storage/framework/views storage/logs bootstrap/cache
chmod -R 775 storage bootstrap/cache

# 2. Generate APP_KEY produksi (hanya sekali!)
php artisan key:generate --force

# 3. Jalankan migrasi tabel (termasuk app_settings, orders invoice, dll.)
php artisan migrate --force

# 4. Masukkan data demo 10 cabang lomba (hanya jika tabel branches masih kosong)
php artisan db:seed --force

# 5. Aktifkan symlink public/storage untuk logo, QRIS, dan aset publik
php artisan storage:link

# 6. Cache konfigurasi & route agar kencang di production
php artisan optimize
```

> **Penting setelah login pertama:** segera ganti password akun demo (`owner@oiai.test`, `admin.plm@oiai.test`, `admin.jkt@oiai.test`) dan ubah nomor WhatsApp Owner ke nomor aslimu lewat menu **Pengaturan Sistem (`/settings`)**.

---

## 5. Update Harian (Otomatis!)

Setiap kali ada update kode dari kamu atau temanmu:
1. Cukup `git push origin main` ke `oi-ai-web`.
2. GitHub Actions otomatis build & upload via FTP dalam ~1–2 menit.
3. Hanya jika ada **migration baru**, jalankan `php artisan migrate --force && php artisan optimize` di Terminal cPanel.

---

## 6. Tahap 2 Nanti (Koneksi `oi-ai-bot`)

Saat Tahap 1 sudah live & bisa login di `https://oitoko.kemaswebstudio.id`, cukup ubah di `oi-ai-bot/.env`:
- `LARAVEL_API_URL=https://oitoko.kemaswebstudio.id`
- `INTERNAL_API_KEY=` *(samakan persis dengan `.env` cPanel di atas)*
