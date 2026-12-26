# Oi AI — WhatsApp Gateway & VoIP AI Call (`oi-ai-bot`)

Repo layanan **WhatsApp Gateway + Voice Note + Telepon Suara WA** berbasis **Node.js + Baileys v7 + `baileys-voip`** untuk ekosistem **Oi AI**.  
Service ini **tidak mengakses database MySQL secara langsung** — seluruh autentikasi role, AI multi-step DeepSeek, STT Whisper, stok, dan approval diproses di repo pasangan: **`oi-ai-web`**.

## Fitur Utama
- **Pairing Code 8 Karakter & QR Code** dikontrol langsung dari Dashboard Admin `oi-ai-web` (tanpa harus baca terminal!).
- **Voice Note WhatsApp (STT)**: otomatis mengunduh pesan suara WA (maks 15 MB) dan mengirim ke `/api/internal/wa/incoming-audio`.
- **Eksperimental: Telepon Suara WhatsApp Langsung (`baileys-voip` + `node-datachannel` + `ffmpeg-static`)**:
  - Ketika nomor bot ditelepon di WhatsApp (1:1), Oi AI otomatis mengangkat, menyapa dalam Bahasa Indonesia, menangkap suara penelepon dengan deteksi hening (`afterSilence`), mengubah suara → teks via Whisper (`STT_API_KEY` di `oi-ai-web/.env`), memproses lewat `OiAgentService`, lalu menjawab balik dengan suara AI (`google-tts-api` Bahasa Indonesia gratis atau OpenAI `TTS_API_KEY`)!
  - **Catatan Penting**: fitur panggilan WA ini menggunakan protokol *unofficial* — **gunakan nomor WA cadangan khusus lomba/demo**, jangan nomor pribadi/toko utama!
- **Support `@lid` Baileys modern** + normalisasi nomor `628...`.
- **Auto-reconnect** dengan exponential backoff + heartbeat status setiap 10 detik.
- **Anti-duplikasi pesan** (LRU cache + `UNIQUE(wa_message_id)` di Laravel).

## Cara Menjalankan
```bash
npm install
cp .env.example .env
# Edit LARAVEL_API_URL dan INTERNAL_API_KEY (samakan dengan oi-ai-web/.env)
# Isi juga STT_API_KEY di oi-ai-web/.env (Groq Whisper gratis) agar suara penelepon & voice note ditranskripsi!
npm start
```

## Pengujian Unit
```bash
npm test
```

## Menonaktifkan Auto-Answer Telepon WA (Opsional)
Set `ENABLE_WA_VOIP=false` atau `VOIP_AUTO_ANSWER=false` di `.env`.
