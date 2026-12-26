import WebSocket from 'ws';
import {
  CallStatus,
  createAudioPlayer,
} from 'baileys-voip';

const GEMINI_WS_ENDPOINT =
  'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';

const FRAME_SAMPLES = 960; // 60ms @ 16kHz mono
const FRAME_BYTES = FRAME_SAMPLES * 2; // 1920 bytes
const SILENCE_FRAME = new Int16Array(FRAME_SAMPLES);
const DEFAULT_LIVE_MODEL = 'models/gemini-3.8-live';

/**
 * Buat nada konfirmasi lembut 2-ketuk (~240ms, 16kHz s16le mono) tanpa API call.
 * Diputar HANYA jika Gemini Live langsung memanggil tool tanpa sempat bicara duluan.
 */
function buildSoftHandoffChime() {
  const sampleRate = 16000;
  const totalSamples = Math.floor(sampleRate * 0.24);
  const buf = Buffer.alloc(totalSamples * 2);
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const isSecond = t >= 0.11;
    const localT = isSecond ? t - 0.11 : t;
    const freq = isSecond ? 659.25 : 523.25; // C5 -> E5 lembut
    const env = Math.sin(Math.min(1, localT / 0.12) * Math.PI);
    const val = Math.round(Math.sin(2 * Math.PI * freq * t) * env * 2200);
    buf.writeInt16LE(Math.max(-32768, Math.min(32767, val)), i * 2);
  }
  return buf;
}

const SOFT_HANDOFF_CHIME = buildSoftHandoffChime();
const NATURAL_PAUSE_220MS = Buffer.alloc(Math.floor(16000 * 0.22) * 2);

const ACK_PHRASES = {
  greeting: 'Halo, saya Oi AI, ada yang bisa saya bantu?',
  check: 'Siap, sebentar saya cek datanya.',
  crud: 'Siap, sedang saya siapkan prosesnya.',
  confirm: 'Baik, langsung saya jalankan.',
  wait1: 'Sebentar ya Pak, datanya masih saya susun.',
  wait2: 'Hampir selesai Pak, mohon tunggu sebentar.',
  serverIssue: 'Maaf Pak, sepertinya di server ada kendala atau data yang kurang sehingga belum bisa diambil.',
};

// Durasi minimum per klip (ms) untuk menolak hasil sintesis yang terpotong setengah kalimat!
const MIN_CLIP_MS = {
  greeting: 1800,
  check: 950,
  crud: 1000,
  confirm: 950,
  wait1: 1600,
  wait2: 1500,
  serverIssue: 2400,
};

// Ambang waktu watchdog 3-tahap & proteksi anti-loop tool (ms)
export const SERVER_WATCHDOG = {
  wait1Ms: 4800,
  wait2Ms: 10500,
  timeoutMs: 16500,
  maxConsecutiveFailures: 3,
  maxToolCallsPerTurn: 2,
  ackCooldownMs: 12000,
};

/**
 * Pangkas hening awal/akhir PCM 16kHz s16le secara lembut agar konsonan/suku kata akhir tidak ikut terpotong.
 */
function trimPcmSilence(buf, threshold = 100, padMs = 65) {
  const sampleCount = Math.floor(buf.length / 2);
  if (sampleCount === 0) return buf;
  let first = -1;
  let last = -1;
  for (let i = 0; i < sampleCount; i++) {
    if (Math.abs(buf.readInt16LE(i * 2)) >= threshold) {
      if (first === -1) first = i;
      last = i;
    }
  }
  if (first === -1) return buf;
  const padSamples = Math.floor((16000 * padMs) / 1000);
  const start = Math.max(0, first - padSamples);
  const end = Math.min(sampleCount, last + 1 + padSamples);
  return Buffer.from(buf.subarray(start * 2, end * 2));
}

const cachedAckClips = new Map();
let ackWarmPromise = null;

/**
 * Deteksi obrolan sopan / sapaan / penutup murni (bukan perintah data/CRUD server).
 * Mencegah AI memutar "Oke Pak, saya cek dulu di server ya" untuk ucapan seperti "terima kasih" atau "makasih".
 */
export function isPureSmallTalkOrClosing(command) {
  const raw = String(command || '').trim().toLowerCase();
  if (!raw) return true;
  if (raw.length > 65) return false;

  const hasBusinessIntent =
    /\b(stok|stock|cabang|produk|barang|harga|omzet|penjualan|jual|beli|laku|terlaris|aset|asset|totalin|total|laporan|report|link|tautan|kirim|order|pesanan|pesan|pembayaran|bayar|transfer|upload|invoice|tagihan|lunas|bukti|mutasi|riwayat|ringkasan|summary|rekap|pembeli|pelanggan|usulan|pending|rekening|qris|branding|tagline|bagi|distribusi|nonaktif|aktif|detail|draf|draft|tambah|kurang|kurangi|ubah|update|edit|hapus|tolak|buat|bikin|cek|cari|berapa|daftar|katalog|restock|forecast|proyeksi|estimasi|konfirmasi|confirm|setuju|batal|cancel|acc|approve)\b/i.test(
      raw,
    );
  if (hasBusinessIntent) return false;

  return /\b(terima\s*kasih|makasih|thanks|thank\s*you|sama[\s-]*sama|halo|hai|hello|pagi|siang|sore|malam|sampai\s*jumpa|dadah|bye|mantap|keren|bagus|sip|siap|oke|ok|baik|cukup|sudah|udah|pamit|tutup|selesai)\b/i.test(
    raw,
  );
}

/**
 * Klasifikasi singkat perintah voice agar kalimat jeda sesuai konteks (cek vs tambah/ubah/CRUD vs konfirmasi).
 */
export function classifyQueryIntent(command) {
  const text = String(command || '').trim();
  // Jika diawali kata persetujuan/batal (mis. "YA ubah stok Cabai Rawit..."), selalu kategorikan sebagai 'confirm'
  if (/^(ya|iya|ok|oke|okay|setuju|konfirmasi|confirm|lanjut|lanjutkan|gas|acc|batal|cancel|tidak)\b/i.test(text)) {
    return 'confirm';
  }
  if (
    text.length <= 45 &&
    /\b(ya|iya|ok|oke|okay|setuju|konfirmasi|confirm|lanjut|gas|acc|batal|cancel|tidak)\b/i.test(text) &&
    !/\b(tambah|kurang|ubah|set|cek|berapa|stok|buat|bikin|order|laporan|cabang|produk|barang|harga)\b/i.test(text)
  ) {
    return 'confirm';
  }
  if (
    /\b(tambah|kurang|kurangi|ubah|set|update|edit|hapus|nonaktif|aktif|tolak|bagi|distribusikan|buat|bikin|daftarkan|order|pesan|draf|draft|laporan|restock|rekening|qris|branding|tagline)\b/i.test(
      text,
    )
  ) {
    return 'crud';
  }
  return 'check';
}

function synthesizeSingleAckClip({ apiKey, modelName, voiceName, text }) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${GEMINI_WS_ENDPOINT}?key=${encodeURIComponent(apiKey)}`);
    const chunks = [];
    let settled = false;
    const finish = (err, buf) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close();
        }
      } catch {
        // ignore
      }
      if (err) reject(err);
      else resolve(buf);
    };
    const timer = setTimeout(() => finish(new Error('Timeout sintesis ack clip')), 10000);

    ws.once('open', () => {
      const thinkingConfig = buildThinkingConfigForModel(modelName);
      ws.send(JSON.stringify({
        setup: {
          model: modelName,
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName } },
            },
            ...(thinkingConfig ? { thinkingConfig } : {}),
          },
          systemInstruction: {
            parts: [{ text: 'Ucapkan persis kalimat yang diminta dengan tempo cepat, santai, lugas, tanpa jeda. Jangan tambah kata atau sapaan apa pun.' }],
          },
        },
      }));
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString('utf8'));
        if (msg.setupComplete) {
          ws.send(JSON.stringify({
            clientContent: {
              turns: [{ role: 'user', parts: [{ text: `Bacakan persis: "${text}"` }] }],
              turnComplete: true,
            },
          }));
          return;
        }
        const parts = msg.serverContent?.modelTurn?.parts || [];
        for (const p of parts) {
          if (p.inlineData?.data && String(p.inlineData.mimeType || '').startsWith('audio/pcm')) {
            const pcm16 = downsample24kTo16k(Buffer.from(p.inlineData.data, 'base64'));
            if (pcm16.length > 0) chunks.push(pcm16);
          }
        }
        if (msg.serverContent?.turnComplete) {
          const merged = chunks.length > 0 ? trimPcmSilence(Buffer.concat(chunks)) : Buffer.alloc(0);
          if (merged.length < 3200) finish(new Error('Audio ack clip terlalu pendek'));
          else finish(null, merged);
        }
      } catch {
        // ignore parse glitch
      }
    });

    ws.once('error', (err) => finish(err));
    ws.once('close', () => {
      if (!settled) {
        const merged = chunks.length > 0 ? trimPcmSilence(Buffer.concat(chunks)) : Buffer.alloc(0);
        if (merged.length >= 3200) finish(null, merged);
        else finish(new Error('WS ack clip tertutup sebelum selesai'));
      }
    });
  });
}

/**
 * Pre-cache 3 klip suara asli Gemini (Zephyr) di RAM saat startup agar konfirmasi sebelum cek server
 * keluar 0ms, terdengar natural satu suara dengan Agent 1, dan hemat biaya token di setiap panggilan!
 */
export async function warmGeminiAckClips(config, log) {
  if (!config?.geminiApiKey || config.geminiApiKey.includes('ganti-dengan')) return;
  if (cachedAckClips.size === Object.keys(ACK_PHRASES).length) return;
  if (ackWarmPromise) return ackWarmPromise;

  ackWarmPromise = (async () => {
    const modelName = await resolveGeminiLiveModel(config.geminiApiKey, config.geminiLiveModel, log);
    const voiceName = config.geminiLiveVoice || 'Zephyr';
    const entries = Object.entries(ACK_PHRASES);
    const ready = [];
    const failed = [];
    const CONCURRENCY = 3; // Hormati batas sesi konkuren Gemini Live agar 0 klip gagal!
    for (let i = 0; i < entries.length; i += CONCURRENCY) {
      const batch = entries.slice(i, i + CONCURRENCY);
      const results = await Promise.allSettled(
        batch.map(async ([key, text]) => {
          const minMs = MIN_CLIP_MS[key] ?? 1200;
          let lastErr = null;
          for (let attempt = 1; attempt <= 3; attempt++) {
            try {
              const buf = await synthesizeSingleAckClip({
                apiKey: config.geminiApiKey,
                modelName,
                voiceName,
                text,
              });
              const ms = Math.round((buf.length / 2 / 16000) * 1000);
              if (ms < minMs) {
                throw new Error(`Klip '${key}' terlalu pendek (${ms}ms < ${minMs}ms), coba ulang`);
              }
              cachedAckClips.set(key, buf);
              return { key, ms, attempt };
            } catch (err) {
              lastErr = err;
            }
          }
          throw lastErr || new Error(`Gagal membuat klip '${key}'`);
        }),
      );
      for (const r of results) {
        if (r.status === 'fulfilled') ready.push(r.value);
        else failed.push(r.reason?.message);
      }
    }
    log?.('INFO', 'Cache suara konfirmasi pre-handoff (Zephyr) siap', {
      voice: voiceName,
      ready,
      ...(failed.length ? { failed } : {}),
    });
  })().finally(() => {
    ackWarmPromise = null;
  });

  return ackWarmPromise;
}

let cachedLiveModel = null;

/**
 * Pull-based AudioResource bebas double-timer & bebas bufferbloat untuk baileys-voip AudioPlayer.
 * - Tidak memakai setInterval kedua maupun PassThrough (mencegah akumulasi silence & lag!).
 * - Zero O(N^2) Buffer.concat: antre langsung dalam bentuk Int16Array(960).
 * - Saat AI diam, tetap mengembalikan SILENCE_FRAME agar RTP terus mengalir (cegah "Menghubungkan ulang...").
 * - Saat barge-in, antrean langsung dikosongkan O(1) dengan fade-out lembut ~80ms.
 */
export function createLivePcmResource() {
  const frames = [];
  let carry = Buffer.alloc(0);
  let ended = false;
  let playbackDuration = 0;
  let peakQueueFrames = 0;
  let fadeRemainingSamples = 0;
  let fadeTotalSamples = 1;
  let lastEmittedSample = 0;

  return {
    get ended() {
      return ended;
    },
    get readable() {
      return !ended;
    },
    get playbackDuration() {
      return playbackDuration;
    },
    get queuedFrames() {
      return frames.length;
    },
    get peakQueueFrames() {
      return peakQueueFrames;
    },
    pushPcm(pcm16) {
      if (ended || !pcm16 || pcm16.length === 0) return;
      fadeRemainingSamples = 0;
      const src = carry.length > 0 ? Buffer.concat([carry, pcm16]) : pcm16;
      let offset = 0;
      while (offset + FRAME_BYTES <= src.length) {
        const frame = new Int16Array(FRAME_SAMPLES);
        for (let i = 0; i < FRAME_SAMPLES; i++) {
          frame[i] = src.readInt16LE(offset + i * 2);
        }
        frames.push(frame);
        offset += FRAME_BYTES;
      }
      carry = offset < src.length ? Buffer.from(src.subarray(offset)) : Buffer.alloc(0);
      if (frames.length > peakQueueFrames) {
        peakQueueFrames = frames.length;
      }
    },
    flushTail() {
      if (ended || carry.length < 2) {
        carry = Buffer.alloc(0);
        return;
      }
      const frame = new Int16Array(FRAME_SAMPLES);
      const count = Math.min(FRAME_SAMPLES, Math.floor(carry.length / 2));
      for (let i = 0; i < count; i++) {
        frame[i] = carry.readInt16LE(i * 2);
      }
      frames.push(frame);
      carry = Buffer.alloc(0);
      if (frames.length > peakQueueFrames) {
        peakQueueFrames = frames.length;
      }
    },
    bargeIn() {
      frames.length = 0;
      carry = Buffer.alloc(0);
      fadeTotalSamples = 1280; // 80ms @ 16kHz
      fadeRemainingSamples = fadeTotalSamples;
    },
    read() {
      if (ended) return undefined;
      playbackDuration += 60;

      if (frames.length > 0) {
        const frame = frames.shift();
        lastEmittedSample = frame[FRAME_SAMPLES - 1];
        return frame;
      }

      if (carry.length >= 2) {
        const frame = new Int16Array(FRAME_SAMPLES);
        const count = Math.min(FRAME_SAMPLES, Math.floor(carry.length / 2));
        for (let i = 0; i < count; i++) {
          frame[i] = carry.readInt16LE(i * 2);
        }
        lastEmittedSample = frame[count - 1];
        carry = Buffer.alloc(0);
        return frame;
      }

      if (fadeRemainingSamples > 0) {
        const frame = new Int16Array(FRAME_SAMPLES);
        for (let i = 0; i < FRAME_SAMPLES; i++) {
          if (fadeRemainingSamples > 0) {
            const gain = fadeRemainingSamples / fadeTotalSamples;
            frame[i] = Math.round(lastEmittedSample * gain * 0.5);
            fadeRemainingSamples -= 1;
          }
        }
        if (fadeRemainingSamples === 0) lastEmittedSample = 0;
        return frame;
      }

      lastEmittedSample = 0;
      return SILENCE_FRAME;
    },
    destroy() {
      ended = true;
      frames.length = 0;
      carry = Buffer.alloc(0);
    },
  };
}

/**
 * Downsample raw PCM s16le mono dari 24 kHz (output Gemini Live) -> 16 kHz (input baileys-voip).
 * Rasio tepat 3:2 dengan interpolasi linear — nol FFmpeg, latensi < 0.1 ms!
 */
export function downsample24kTo16k(pcm24k) {
  const inSamples = Math.floor(pcm24k.length / 2);
  if (inSamples < 3) return Buffer.alloc(0);

  const outSamples = Math.floor((inSamples * 2) / 3);
  const out = Buffer.allocUnsafe(outSamples * 2);

  for (let i = 0; i < outSamples; i++) {
    const srcPos = i * 1.5;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const s0 = pcm24k.readInt16LE(idx * 2);
    const s1 = idx + 1 < inSamples ? pcm24k.readInt16LE((idx + 1) * 2) : s0;
    const val = Math.round(s0 + (s1 - s0) * frac);
    out.writeInt16LE(Math.max(-32768, Math.min(32767, val)), i * 2);
  }

  return out;
}

/**
 * Pilih konfigurasi thinking yang cocok per keluarga model agar TTFB secepat mungkin.
 * - gemini-3.8-live: tidak menerima thinkingConfig (mengembalikan 1007) -> omit.
 * - gemini-3.1-flash-live-preview: thinkingLevel 'minimal' (memangkas TTFB jadi ~590ms!).
 * - gemini-2.5-flash-native-audio-*: thinkingBudget 0 (memangkas fase thinking ~1.6s).
 */
export function buildThinkingConfigForModel(modelName) {
  const lower = String(modelName || '').toLowerCase();
  if (lower.includes('3.1-flash-live')) {
    return { thinkingLevel: 'minimal' };
  }
  if (lower.includes('2.5-flash-native-audio')) {
    return { thinkingBudget: 0 };
  }
  return undefined;
}

/**
 * Deteksi otomatis model Gemini Live tercepat yang aktif pada API key user (support bidiGenerateContent).
 * Urutan prioritas terverifikasi benchmark: gemini-3.8-live -> gemini-3.1-flash-live-preview -> native-audio.
 */
export async function resolveGeminiLiveModel(apiKey, preferredModel, log) {
  if (preferredModel) {
    return preferredModel.startsWith('models/') ? preferredModel : `models/${preferredModel}`;
  }
  if (cachedLiveModel) return cachedLiveModel;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}&pageSize=100`,
      { signal: AbortSignal.timeout(8000) },
    );
    if (res.ok) {
      const json = await res.json();
      const bidiModels = (json.models || []).filter(
        (m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('bidiGenerateContent'),
      );

      const ranked = [
        ...bidiModels.filter((m) => /gemini-3\.8-live$/i.test(m.name)),
        ...bidiModels.filter((m) => /gemini-3\.1-flash-live/i.test(m.name)),
        ...bidiModels.filter((m) => /native-audio-latest/i.test(m.name)),
        ...bidiModels.filter((m) => /native-audio/i.test(m.name)),
        ...bidiModels.filter((m) => /live/i.test(m.name) && !/translate|extended-thinking|transcribe/i.test(m.name)),
        ...bidiModels,
      ];

      if (ranked.length > 0) {
        cachedLiveModel = ranked[0].name;
        log?.('INFO', 'Auto-detect model Gemini Live berhasil', {
          selected: cachedLiveModel,
          candidates: bidiModels.slice(0, 6).map((m) => m.name),
        });
        return cachedLiveModel;
      }
    }
  } catch (err) {
    log?.('WARN', 'Auto-detect model Gemini Live gagal, pakai default', { err: err.message });
  }

  return DEFAULT_LIVE_MODEL;
}

function buildSystemInstruction(callerName, callerPhone) {
  return [
    'Kamu adalah Oi AI, asisten eksekutif operasional bisnis multi-cabang yang berbicara Bahasa Indonesia SERIUS, tegas, tenang, presisi, dan profesional seperti tangan kanan direktur operasional di telepon.',
    `Identitas penelepon: nama=${callerName || 'Pelanggan'}, nomor=${callerPhone || 'tidak diketahui'}.`,
    'ATURAN WAJIB GAYA BICARA, AKURASI & ANTI-LOOP:',
    '1. JAWAB HANYA APA YANG DITANYA dengan fakta konkret & deskriptif dari server. Dilarang keras mengarang angka, status pesanan, atau menyatakan "tidak ada pembayaran / tidak ada data" sebelum memeriksa ke `query_oi_ai`!',
    '2. Bicara lugas, jelas, tempo agak cepat, serius namun tetap sopan (bukan basa-basi, bukan kalimat generik berulang seperti "oke Pak saya proses dulu" berkali-kali). Sampaikan 1 sampai 2 kalimat padat berisi detail konkret: nama cabang, jumlah produk, contoh perubahan sebelum->sesudah, kode invoice/konfirmasi, nominal Rp, dan status persisnya.',
    '3. OBROLAN MANUSIA (pembuka, "halo", "apa kabar", "terima kasih", "makasih", "oke siap", "mantap", "sampai jumpa"): JANGAN PERNAH panggil `query_oi_ai`! Balas singkat, sopan, dan profesional — contoh untuk "terima kasih": "Sama-sama Pak, ada lagi yang perlu saya periksa?" atau jika pamit, ucapkan penutup singkat dan panggil `hangup_call`.',
    '4. Identitas penelepon sudah terverifikasi otomatis oleh server — jangan membacakan penjelasan teknis verifikasi kecuali ditanya.',
    '5. ATURAN SATU PANGGILAN (ANTI-LOOP!): GABUNGKAN seluruh maksud penelepon dalam SATU panggilan `query_oi_ai` saja! Contoh: jika Owner minta "isi semua barang di Cabang Jambi masing-masing 10 kg" atau "isi sisa 11 produk yang masih nol di Jambi jadi 10", kirim SATU perintah massal ("Set stok semua produk di Cabang Jambi menjadi 10" atau "Set stok semua produk yang masih 0 di Cabang Jambi menjadi 10") — JANGAN pernah memecah satu per satu per produk dan JANGAN pernah mengulang panggilan `query_oi_ai` berkali-kali jika server sudah membalas! Bila server membalas error atau hasil tertentu, langsung jelaskan ke penelepon secara konkret dan tunggu arahan berikutnya.',
    '6. SEMUA PERTANYAAN & AKSI BISNIS WAJIB panggil `query_oi_ai` dengan entitas lengkap:',
    '   - LAYANAN PEMBELI / CUSTOMER SERVICE (CS):',
    '     * Tanya harga/stok produk -> cek dulu via `query_oi_ai`, sebutkan harga resmi & ketersediaan cabang, lalu tawarkan sopan mau pesan berapa dan di cabang mana.',
    '     * Pembeli mau beli barang (mis. "beli bawang merah 10 kg cabang Jakarta") -> panggil `query_oi_ai` untuk HITUNG TOTAL DULU, sebutkan total Rp dan rinciannya, lalu MINTA KONFIRMASI dulu ("Totalnya Rp ..., mau langsung saya buatkan invoice dan kirim link pembayarannya ke WhatsApp?").',
    '     * Setelah pembeli konfirmasi YA/Oke/Setuju -> panggil `query_oi_ai` untuk buat invoice & kirim link pembayaran ke WhatsApp (terangkan bahwa link pembayaran & kode invoice sudah dikirim ke chat WhatsApp untuk transfer/QRIS & upload bukti bayar, lalu tutup ramah: "Kalau sudah selesai bayar atau butuh bantuan lagi, silakan kabari saya ya.").',
    '     * Pembeli cek status pesanan/ACC -> panggil `query_oi_ai` untuk cek status invoice miliknya.',
    '   - OPERASIONAL OWNER / ADMIN:',
    '     * Ringkasan bisnis eksekutif / rekap harian / bulanan',
    '     * Pesanan & pembayaran terbuka (`pending_approval` / `awaiting_verification` / `awaiting_payment`), detail lengkap item & bukti bayar (by invoice atau nama pembeli), ACC / tolak pembayaran (minta konfirmasi YA/BATAL)',
    '     * Stok multi-cabang (1 produk atau seluruh stok 1 cabang), stok menipis, tambah/kurang/set/bagi rata stok untuk 1 produk, beberapa produk, atau SEMUA produk sekaligus (sebutkan cabang, jumlah produk, contoh sebelum->sesudah, kode konfirmasi, lalu tanya mau lanjut YA atau BATAL)',
    '     * Riwayat mutasi stok (barang masuk/keluar/order/koreksi, per cabang/produk/hari)',
    '     * Laporan & prediksi/estimasi penjualan (per cabang tertentu atau seluruh cabang, produk paling laku, nilai aset, dan kirim tautan laporan privat ke WhatsApp)',
    '     * Daftar usulan aksi AI yang masih aktif menunggu konfirmasi & eksekusi YA/BATAL',
    '     * CRUD lengkap: tambah cabang baru (bisa sekalian isi stok awal semua barang jika diminta), ubah/nonaktifkan cabang, tambah/ubah/nonaktifkan produk & harga, ubah nama/tagline web, ubah rekening pembayaran/QRIS',
    '7. Setelah hasil `query_oi_ai` kembali: laporkan secara DESKRIPTIF dan JELAS apa yang sudah atau akan berubah (misal: "Cabang Jambi sudah ditambahkan. Untuk pengisian 12 produk masing-masing 10 unit, seperti Bawang Merah dan Bawang Putih dari 0 ke 10, total tambah 120 unit, kode AB12 — mau langsung saya jalankan?"). Jangan cuma bilang "sedang diproses". Untuk status pembayaran, bacakan persis (`Lunas & Di-ACC`, `Menunggu ACC Pemilik`, `Menunggu Konfirmasi`, `Menunggu Pembayaran`). Bila `report_sent_to_whatsapp=true`, WAJIB beri tahu tautan laporan sudah dikirim ke WhatsApp. Beri label "Estimasi" pada angka prediksi.',
    '8. Jika penelepon menyela saat kamu bicara, langsung berhenti dengan tenang dan dengarkan baik-baik.',
    '9. Jika penelepon minta dihubungi/ditelepon kembali beberapa detik atau menit lagi, panggil `schedule_callback`, konfirmasi singkat waktunya, lalu tutup telepon.',
    '10. Jika penelepon pamit atau minta menutup telepon ("matiin aja", "sudah cukup", "makasih ya udah", "sampai jumpa"), panggil `hangup_call` dan ucapkan penutup profesional 1 kalimat singkat.',
  ].join('\n');
}

function buildToolsDeclaration() {
  return [
    {
      functionDeclarations: [
        {
          name: 'query_oi_ai',
          description:
            'WAJIB untuk SEMUA pertanyaan data, analitik, riwayat, & CRUD bisnis Oi AI ke database Laravel: ringkasan bisnis eksekutif, daftar semua pesanan/pembayaran terbuka (pending_approval/awaiting_verification/awaiting_payment), detail lengkap pesanan & bukti bayar, cek stok 1 produk atau seluruh stok cabang, tambah/kurang/set/bagi rata stok lintas cabang, riwayat mutasi stok, usulan aksi pending + konfirmasi YA/BATAL, ACC/tolak pembayaran invoice, nilai aset stok, laporan & prediksi/estimasi penjualan per cabang atau seluruh cabang (+ kirim link laporan ke WA), produk terlaris, stok menipis, tambah/ubah/nonaktifkan cabang & produk/harga, ubah branding web & rekening pembayaran, dan buat draf pesanan. JANGAN panggil untuk sapaan, terima kasih, atau penutup biasa.',
          parameters: {
            type: 'OBJECT',
            properties: {
              command: {
                type: 'STRING',
                description:
                  'Perintah bisnis Bahasa Indonesia lengkap beserta entitasnya, mis. "Cek semua pembayaran atau pesanan yang belum lunas termasuk pending_approval", "Detail pesanan ORD-PEND-201 atau milik Bu Sari", "Riwayat mutasi stok cabang Palembang 7 hari terakhir", "Ringkasan bisnis hari ini", "Cek seluruh stok barang cabang Palembang Pusat", "Prediksi penjualan cabang Palembang dan kirim link laporannya", atau "ACC pembayaran ORD-PEND-201".',
              },
            },
            required: ['command'],
          },
        },
        {
          name: 'schedule_callback',
          description: 'Menjadwalkan Oi AI menelepon balik penelepon ini di WhatsApp setelah jeda waktu tertentu.',
          parameters: {
            type: 'OBJECT',
            properties: {
              delay_seconds: {
                type: 'INTEGER',
                description: 'Jeda waktu dalam detik sebelum menelepon kembali (minimal 10, maksimal 3600). Misal 1 menit = 60.',
              },
              message: {
                type: 'STRING',
                description: 'Pesan pengingat yang akan disampaikan saat menelepon kembali.',
              },
            },
            required: ['delay_seconds', 'message'],
          },
        },
        {
          name: 'hangup_call',
          description: 'Menutup panggilan telepon setelah mengucapkan salam perpisahan singkat.',
          parameters: {
            type: 'OBJECT',
            properties: {
              reason: {
                type: 'STRING',
                description: 'Alasan penutupan panggilan.',
              },
            },
          },
        },
      ],
    },
  ];
}

/**
 * Buka & setup WebSocket Gemini Live LEBIH AWAL secara paralel dengan `offer.accept()`
 * sehingga saat panggilan berubah menjadi `Active`, sesi AI sudah siap 0ms tanpa jeda loading!
 */
export async function openGeminiLiveSession({ config, callerPhone, callerName, log }) {
  const startedAt = Date.now();
  const modelName = await resolveGeminiLiveModel(config.geminiApiKey, config.geminiLiveModel, log);
  const voiceName = config.geminiLiveVoice || 'Zephyr';
  const thinkingConfig = buildThinkingConfigForModel(modelName);
  const wsUrl = `${GEMINI_WS_ENDPOINT}?key=${encodeURIComponent(config.geminiApiKey)}`;
  const ws = new WebSocket(wsUrl);

  let readyResolve;
  let readyReject;
  let closedEarly = false;
  const readyPromise = new Promise((resolve, reject) => {
    readyResolve = resolve;
    readyReject = reject;
  });

  const sendJson = (obj) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(obj));
    }
  };

  let setupReady = false;
  let setupDoneMs = null;

  const onEarlyMessage = (raw) => {
    if (setupReady) return;
    try {
      const msg = JSON.parse(raw.toString('utf8'));
      if (msg.setupComplete) {
        setupReady = true;
        setupDoneMs = Date.now() - startedAt;
        log?.('INFO', '✅ Gemini Live setupComplete', { model: modelName, voice: voiceName, wsReadyMs: setupDoneMs });
        readyResolve({ modelName, voiceName, wsReadyMs: setupDoneMs });
      }
    } catch {
      // ignore
    }
  };

  const onEarlyError = (err) => {
    if (!setupReady) {
      closedEarly = true;
      readyReject(err);
    }
  };

  const onEarlyClose = (code, reasonBuf) => {
    if (!setupReady) {
      closedEarly = true;
      const reason = reasonBuf?.toString('utf8') || '';
      readyReject(new Error(`Gemini Live WS tutup sebelum setupComplete (${code}): ${reason}`));
    }
  };

  ws.on('message', onEarlyMessage);
  ws.once('error', onEarlyError);
  ws.once('close', onEarlyClose);

  ws.once('open', () => {
    log?.('INFO', 'WebSocket Gemini Live terbuka — mengirim setup', {
      model: modelName,
      voice: voiceName,
      openMs: Date.now() - startedAt,
      thinking: thinkingConfig || 'model-default',
    });

    const generationConfig = {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName },
        },
      },
      ...(thinkingConfig ? { thinkingConfig } : {}),
    };

    sendJson({
      setup: {
        model: modelName,
        generationConfig,
        realtimeInputConfig: {
          automaticActivityDetection: {
            disabled: false,
            startOfSpeechSensitivity: 'START_SENSITIVITY_LOW',
            endOfSpeechSensitivity: 'END_SENSITIVITY_HIGH',
            prefixPaddingMs: 140,
            silenceDurationMs: 450,
          },
        },
        systemInstruction: {
          parts: [{ text: buildSystemInstruction(callerName, callerPhone) }],
        },
        tools: buildToolsDeclaration(),
      },
    });
  });

  const detachEarlyListeners = () => {
    ws.off('message', onEarlyMessage);
    ws.off('error', onEarlyError);
    ws.off('close', onEarlyClose);
  };

  return {
    ws,
    modelName,
    voiceName,
    startedAt,
    readyPromise,
    sendJson,
    detachEarlyListeners,
    isReady: () => setupReady,
    getSetupMs: () => setupDoneMs,
    isClosedEarly: () => closedEarly,
    close() {
      detachEarlyListeners();
      // Pasang error listener no-op agar penutupan WS saat masih CONNECTING tidak pernah crash Node.js
      ws.on('error', () => {});
      try {
        if (ws.readyState === WebSocket.OPEN) {
          ws.close();
        } else if (ws.readyState === WebSocket.CONNECTING) {
          ws.terminate();
        }
      } catch {
        // ignore
      }
    },
  };
}

/**
 * Jalankan sesi panggilan suara 2-arah FULL-DUPLEX menggunakan Gemini Live API WebSocket.
 * - Menggunakan pull-based LivePcmResource (1 clock tunggal, 0 bufferbloat, 0 "Menghubungkan ulang...").
 * - Mendukung pre-opened WebSocket agar sapaan keluar secepat mungkin begitu panggilan Active.
 */
export async function runGeminiLiveCall({
  call,
  sock,
  callerJid,
  callerPhone,
  callerName,
  initialPrompt,
  laravelClient,
  config,
  onScheduleCallback,
  preOpenedSession,
  log,
}) {
  const activeAt = Date.now();
  const session =
    preOpenedSession ||
    (await openGeminiLiveSession({ config, callerPhone, callerName, log }));

  const wasPrewarmed = Boolean(preOpenedSession);
  const { ws, sendJson } = session;

  const player = createAudioPlayer({ behaviors: { noSubscriber: 'stop' } });
  player.on('error', (err) => log('WARN', 'AudioPlayer (Live) error', { err: err?.message }));
  call.subscribe(player);

  const pcmResource = createLivePcmResource();
  player.play(pcmResource);

  // Sapaan instan 0ms dari cache RAM (suara asli Zephyr) — tanpa menunggu WS setupComplete atau generasi LLM!
  let usedRamGreeting = false;
  let muteMicUntil = 0;
  if (!initialPrompt) {
    const greetingClip = cachedAckClips.get('greeting');
    if (greetingClip) {
      usedRamGreeting = true;
      const greetMs = Math.round((greetingClip.length / 2 / 16000) * 1000);
      muteMicUntil = Date.now() + Math.max(400, greetMs - 250);
      pcmResource.pushPcm(greetingClip);
      log('INFO', '⚡ Sapaan instan 0ms diputar dari cache RAM (Zephyr)!', {
        fromActiveMs: Date.now() - activeAt,
        clipMs: greetMs,
      });
    }
  }

  let active = true;
  let pendingHangup = false;
  let hangupTimer = null;
  let turnCounter = 0;
  let aiSpokeBeforeTool = false;
  let toolInFlight = false;
  let consecutiveServerFailures = 0;
  let consecutiveToolCallsInTurn = 0;
  let lastAckPlayedAt = 0;
  let lastToolSig = '';
  let lastToolFinishedAt = 0;
  const activeWaitTimers = new Set();
  let isGreetingTurn = !usedRamGreeting;
  let greetingStartedAt = null;
  let noEchoInterruptUntil = 0;
  let firstGreetingAudioLogged = usedRamGreeting;
  let currentTurnFirstAudioLogged = false;
  let lastToolDoneAt = null;

  const clearWatchdogTimers = (timers = null) => {
    const list = timers || [...activeWaitTimers];
    for (const t of list) {
      clearTimeout(t);
      activeWaitTimers.delete(t);
    }
  };

  const playCachedClip = (key, fallbackChime = false) => {
    if (!active) return 0;
    const clip = cachedAckClips.get(key);
    if (clip) {
      const clipMs = Math.round((clip.length / 2 / 16000) * 1000);
      // Lindungi durasi penuh klip konfirmasi agar gema speaker tidak memutus kalimat setengah jadi!
      noEchoInterruptUntil = Math.max(noEchoInterruptUntil, Date.now() + clipMs + 150);
      pcmResource.pushPcm(clip);
      pcmResource.pushPcm(NATURAL_PAUSE_220MS);
      return clipMs;
    }
    if (fallbackChime) {
      pcmResource.pushPcm(SOFT_HANDOFF_CHIME);
    }
    return 0;
  };

  const cleanup = () => {
    if (!active) return;
    active = false;
    clearWatchdogTimers();
    if (hangupTimer) clearTimeout(hangupTimer);
    log('INFO', 'Ringkasan metrik panggilan Gemini Live', {
      id: call.id,
      model: session.modelName,
      prewarmed: wasPrewarmed,
      wsReadyMs: session.getSetupMs(),
      peakQueueFrames: pcmResource.peakQueueFrames,
    });
    try {
      rxStream?.destroy();
    } catch {
      // ignore
    }
    try {
      pcmResource.destroy();
    } catch {
      // ignore
    }
    session.close();
  };

  call.on('stateChange', (_from, to) => {
    if (to.status === CallStatus.Ended) {
      log('INFO', 'Panggilan WA berakhir — menutup sesi Gemini Live', { id: call.id, reason: to.endReason });
      cleanup();
    }
  });

  // Tunggu WS setupComplete (jika pre-opened paralel dengan offer.accept(), biasanya sudah selesai!)
  try {
    await session.readyPromise;
  } catch (err) {
    log('ERROR', 'Sesi Gemini Live gagal siap', { err: err?.message });
    cleanup();
    return;
  }

  if (!active || call.state.status === CallStatus.Ended) {
    cleanup();
    return;
  }

  session.detachEarlyListeners();
  log('INFO', 'Sesi Gemini Live terpasang ke panggilan Active', {
    model: session.modelName,
    prewarmed: wasPrewarmed,
    waitAfterActiveMs: Date.now() - activeAt,
  });

  // Buffer PCM masuk = 1 frame 60ms (1920 bytes @ 16kHz s16le mono) -> 40ms lebih responsif dari batch 100ms!
  const PCM_BATCH_BYTES = FRAME_BYTES;
  let inPending = Buffer.alloc(0);

  const rxStream = call.receiver.subscribe(undefined, {
    end: { behavior: 'manual' },
  });

  rxStream.on('data', (chunk) => {
    if (!active || ws.readyState !== WebSocket.OPEN) return;
    if (muteMicUntil > 0 && Date.now() < muteMicUntil) return;
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    inPending = inPending.length > 0 ? Buffer.concat([inPending, buf]) : buf;

    while (inPending.length >= PCM_BATCH_BYTES) {
      const slice = inPending.subarray(0, PCM_BATCH_BYTES);
      inPending = inPending.subarray(PCM_BATCH_BYTES);
      try {
        // Gunakan field modern `realtimeInput.audio` (wajib untuk gemini-3.8-live / Gemini 3+ Live API!)
        sendJson({
          realtimeInput: {
            audio: {
              mimeType: 'audio/pcm;rate=16000',
              data: slice.toString('base64'),
            },
          },
        });
      } catch {
        break;
      }
    }
  });

  rxStream.on('error', (err) => {
    log('WARN', 'Stream audio masuk (Live) error', { err: err?.message });
  });

  // Jika sapaan instan RAM tidak dipakai (misal telepon balik pengingat), picu sapaan lewat Gemini Live
  if (!usedRamGreeting) {
    sendJson({
      clientContent: {
        turns: [
          {
            role: 'user',
            parts: [
              {
                text:
                  initialPrompt ||
                  'Panggilan baru terangkat. Sapa singkat 1 kalimat ramah dan rapi: "Halo, saya Oi AI, ada yang bisa saya bantu?"',
              },
            ],
          },
        ],
        turnComplete: true,
      },
    });
  }

  ws.on('message', async (raw) => {
    if (!active) return;
    let msg;
    try {
      msg = JSON.parse(raw.toString('utf8'));
    } catch {
      return;
    }

    const sc = msg.serverContent;
    if (sc) {
      if (sc.interrupted) {
        // Cegah gema speaker/noise memutus sapaan, klip konfirmasi RAM, atau salam penutup (pendingHangup)
        const greetingElapsed = greetingStartedAt ? Date.now() - greetingStartedAt : 0;
        const inGreetingGuard = isGreetingTurn && (!greetingStartedAt || greetingElapsed < 1000);
        const inAckGuard = Date.now() < noEchoInterruptUntil;
        if (pendingHangup || inGreetingGuard || inAckGuard) {
          log('INFO', 'Abaikan echo barge-in agar kalimat selesai rapi', { pendingHangup, inGreetingGuard, inAckGuard, greetingElapsed });
        } else {
          log('INFO', 'Barge-in terdeteksi — meredam audio & mendengarkan penelepon');
          isGreetingTurn = false;
          aiSpokeBeforeTool = false;
          consecutiveToolCallsInTurn = 0;
          pcmResource.bargeIn();
        }
      }

      const parts = sc.modelTurn?.parts || [];
      for (const part of parts) {
        const inline = part.inlineData;
        if (inline?.data && String(inline.mimeType || '').startsWith('audio/pcm')) {
          const pcm24 = Buffer.from(inline.data, 'base64');
          const pcm16 = downsample24kTo16k(pcm24);
          if (pcm16.length > 0 && active) {
            if (!firstGreetingAudioLogged) {
              firstGreetingAudioLogged = true;
              greetingStartedAt = Date.now();
              log('INFO', '⚡ Audio sapaan pertama masuk!', {
                fromActiveMs: greetingStartedAt - activeAt,
                model: session.modelName,
              });
            } else if (lastToolDoneAt && !currentTurnFirstAudioLogged) {
              currentTurnFirstAudioLogged = true;
              log('INFO', '⚡ Audio jawaban pasca-tool pertama masuk!', {
                afterToolMs: Date.now() - lastToolDoneAt,
              });
            }
            aiSpokeBeforeTool = true;
            pcmResource.pushPcm(pcm16);
          }
        }
      }

      if (sc.turnComplete) {
        pcmResource.flushTail();
        isGreetingTurn = false;
        aiSpokeBeforeTool = false;
        consecutiveToolCallsInTurn = 0;
        currentTurnFirstAudioLogged = false;
        lastToolDoneAt = null;
      }

      if (sc.turnComplete && pendingHangup) {
        log('INFO', 'AI selesai kirim salam penutup — menunggu antrean audio habis sebelum menutup panggilan');
        const hangStart = Date.now();
        const waitForDrain = () => {
          if (!active) return;
          const elapsed = Date.now() - hangStart;
          if (pcmResource.queuedFrames > 0 && elapsed < 9000) {
            hangupTimer = setTimeout(waitForDrain, 150);
            return;
          }
          hangupTimer = setTimeout(async () => {
            try {
              await call.hangup();
            } catch {
              // ignore
            }
            cleanup();
          }, 450);
        };
        waitForDrain();
      }
    }

    const callsList = msg.toolCall?.functionCalls || [];
    if (callsList.length > 0) {
      const responses = [];

      for (const fc of callsList) {
        const fnName = fc.name;
        const args = fc.args || {};
        const toolT0 = Date.now();
        log('INFO', 'Gemini Live memanggil tool', { name: fnName, args });

        try {
          if (fnName === 'query_oi_ai') {
            const cmdText = String(args.command || '');
            // Guard deterministik: jika AI tak sengaja memanggil tool untuk "terima kasih" / sapaan / penutup,
            // JANGAN putar "Oke Pak, saya cek dulu di server ya" dan JANGAN hit server!
            if (isPureSmallTalkOrClosing(cmdText)) {
              log('INFO', 'Abaikan tool query_oi_ai untuk obrolan/penutup manusia biasa', { cmdText });
              responses.push({
                id: fc.id,
                name: fnName,
                response: {
                  output: {
                    conversational_only: true,
                    instruction:
                      'Ini hanya sapaan, ucapan terima kasih, atau penutup biasa — bukan permintaan data server. Jawab langsung dengan hangat, sopan, dan singkat tanpa menyebut cek server.',
                  },
                },
              });
              continue;
            }

            // Anti-dobel: jika permintaan server sebelumnya masih berjalan, JANGAN tembak ulang & JANGAN putar ack dobel!
            if (toolInFlight) {
              log('INFO', 'Abaikan panggilan query_oi_ai duplikat (permintaan sebelumnya masih diproses)', { cmdText });
              responses.push({
                id: fc.id,
                name: fnName,
                response: {
                  output: {
                    already_processing: true,
                    instruction:
                      'Permintaan sebelumnya masih sedang dicek di server. Jangan panggil ulang tool — minta penelepon tunggu sebentar saja.',
                  },
                },
              });
              continue;
            }

            // Anti-loop cepat: jika perintah yang hampir sama terpicu ulang < 2.2s setelah baru selesai, jangan putar ack dobel!
            const toolSig = cmdText.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 80);
            if (toolSig && toolSig === lastToolSig && Date.now() - lastToolFinishedAt < 2200) {
              log('INFO', 'Abaikan pengulangan query_oi_ai beruntun dalam < 2.2s', { cmdText });
              responses.push({
                id: fc.id,
                name: fnName,
                response: {
                  output: {
                    already_answered: true,
                    instruction:
                      'Pertanyaan ini baru saja selesai dijawab. Sampaikan hasil sebelumnya dengan ringkas tanpa mengecek ulang ke server.',
                  },
                },
              });
              continue;
            }

            // Circuit-breaker anti-loop: maksimal 2 panggilan query_oi_ai per giliran bicara user
            // (mencegah spam "Siap, sedang saya siapkan prosesnya" berkali-kali saat AI mencoba ulang sendiri!)
            if (consecutiveToolCallsInTurn >= SERVER_WATCHDOG.maxToolCallsPerTurn) {
              log('WARN', 'Circuit-breaker: hentikan pengulangan query_oi_ai dalam 1 giliran', {
                consecutiveToolCallsInTurn,
                cmdText,
              });
              responses.push({
                id: fc.id,
                name: fnName,
                response: {
                  output: {
                    stop_retrying: true,
                    instruction:
                      'BERHENTI memanggil query_oi_ai lagi dalam giliran ini. Langsung sampaikan hasil atau kendala terakhir secara jelas dan deskriptif kepada penelepon, lalu tunggu arahan berikutnya.',
                  },
                },
              });
              continue;
            }

            turnCounter += 1;
            consecutiveToolCallsInTurn += 1;
            const intent = classifyQueryIntent(cmdText);
            toolInFlight = true;
            const localTimers = [];

            // Tahap 1 (0ms): Putar konfirmasi MAKSIMAL 1x per giliran & hormati cooldown 12 detik agar tidak pernah dobel/spam!
            const nowMs = Date.now();
            const canPlayVoiceAck =
              !aiSpokeBeforeTool &&
              active &&
              consecutiveToolCallsInTurn === 1 &&
              nowMs - lastAckPlayedAt >= SERVER_WATCHDOG.ackCooldownMs &&
              pcmResource.queuedFrames <= 4;

            if (canPlayVoiceAck) {
              const clipMs = playCachedClip(intent, true);
              if (clipMs > 0) {
                lastAckPlayedAt = nowMs;
                log('INFO', 'Memutar suara konfirmasi tahap 1 dari RAM (0ms)', { intent, clipMs });
              }
            } else if (!aiSpokeBeforeTool && active && pcmResource.queuedFrames <= 2) {
              pcmResource.pushPcm(SOFT_HANDOFF_CHIME);
              log('INFO', 'Lewati suara konfirmasi berulang (cooldown/chained) — pakai chime lembut', {
                consecutiveToolCallsInTurn,
                sinceLastAckMs: nowMs - lastAckPlayedAt,
              });
            }

            // Tahap 2 (4.8s): Jika server masih memproses laporan/query berat, kabari dengan tenang tanpa dobel/tumpuk
            const tWait1 = setTimeout(() => {
              if (!active || !toolInFlight || pcmResource.queuedFrames > 6) return;
              const clipMs = playCachedClip('wait1', false);
              log('INFO', '⏳ Watchdog tahap 2 — masih mengecek server', { waitMs: SERVER_WATCHDOG.wait1Ms, clipMs });
            }, SERVER_WATCHDOG.wait1Ms);

            // Tahap 3 (10.5s): Update terakhir sebelum batas timeout 3-tahap
            const tWait2 = setTimeout(() => {
              if (!active || !toolInFlight || pcmResource.queuedFrames > 6) return;
              const clipMs = playCachedClip('wait2', false);
              log('INFO', '⏳ Watchdog tahap 3 — laporan masih disiapkan', { waitMs: SERVER_WATCHDOG.wait2Ms, clipMs });
            }, SERVER_WATCHDOG.wait2Ms);

            localTimers.push(tWait1, tWait2);
            activeWaitTimers.add(tWait1);
            activeWaitTimers.add(tWait2);

            let res;
            try {
              res = await laravelClient.sendIncoming(
                {
                  wa_message_id: `LIVE-${call.id}-T${turnCounter}`,
                  phone: callerPhone || '6289900001111',
                  push_name: callerName || null,
                  channel: 'voice',
                  type: 'text',
                  text: cmdText,
                },
                { timeoutMs: SERVER_WATCHDOG.timeoutMs },
              );
              consecutiveServerFailures = 0;
              lastToolSig = toolSig;
              lastToolFinishedAt = Date.now();
            } catch (reqErr) {
              consecutiveServerFailures += 1;
              const isTimeout = reqErr?.name === 'TimeoutError' || reqErr?.name === 'AbortError' || /timeout|aborted/i.test(reqErr?.message || '');
              const reachedCap = isTimeout || consecutiveServerFailures >= SERVER_WATCHDOG.maxConsecutiveFailures;
              log('WARN', 'Permintaan server Agent 2 gagal/timeout', {
                err: reqErr?.message,
                isTimeout,
                consecutiveServerFailures,
                reachedCap,
              });
              if (reachedCap && active) {
                playCachedClip('serverIssue', false);
              }
              responses.push({
                id: fc.id,
                name: fnName,
                response: {
                  error: reqErr?.message || 'Server gagal merespons.',
                  timed_out: isTimeout,
                  consecutive_failures: consecutiveServerFailures,
                  instruction: reachedCap
                    ? 'Sampaikan jujur dan sopan bahwa sepertinya di server sedang ada kendala atau ada data yang kurang sehingga belum bisa diambil sekarang, dan sarankan coba sebentar lagi atau cek dashboard web. Jangan memanggil ulang tool untuk permintaan ini.'
                    : 'Sampaikan singkat bahwa pengecekan server sempat terganggu, lalu tawarkan coba sekali lagi.',
                },
              });
              continue;
            } finally {
              toolInFlight = false;
              clearWatchdogTimers(localTimers);
            }

            const toolMs = Date.now() - toolT0;
            lastToolDoneAt = Date.now();
            currentTurnFirstAudioLogged = false;
            log('INFO', '✅ Handoff Agent 2 selesai', {
              toolMs,
              laravelMs: res?.latency_ms ?? null,
              fast_handoff: Boolean(res?.fast_handoff),
            });

            const replyText = res?.reply_text || 'Permintaan sudah diproses.';
            const waReportMessage = res?.wa_report_message || null;
            const urlMatch = !waReportMessage ? replyText.match(/https?:\/\/\S+/) : null;
            const shouldSendToWa = Boolean(waReportMessage || urlMatch);
            let reportSentToWa = false;

            // Prioritaskan JID nomor telepon (@s.whatsapp.net) agar pesan pasti masuk ke chat WA utama (fallback ke @lid)
            const targetJids = [
              callerPhone ? `${callerPhone}@s.whatsapp.net` : null,
              callerJid || null,
            ].filter((v, i, arr) => v && arr.indexOf(v) === i);

            if (shouldSendToWa && targetJids.length > 0) {
              const outgoingText = waReportMessage || replyText;
              for (const jid of targetJids) {
                try {
                  await sock.sendMessage(jid, { text: outgoingText });
                  reportSentToWa = true;
                  log('INFO', '📨 Tautan laporan privat berhasil dikirim ke chat WA', { jid });
                  break;
                } catch (sendErr) {
                  log('WARN', 'Gagal mengirim tautan laporan ke JID WA', { jid, err: sendErr?.message });
                }
              }
            }

            const isPaymentLink =
              /\/bayar\//i.test(String(waReportMessage || replyText)) ||
              (Array.isArray(res?.handoff_data) && res.handoff_data.some((e) => e?.tool === 'create_order_draft'));

            responses.push({
              id: fc.id,
              name: fnName,
              response: {
                output: {
                  summary: replyText,
                  data: res?.handoff_data || null,
                  fast_handoff: Boolean(res?.fast_handoff),
                  role: res?.actor?.role || 'customer',
                  report_sent_to_whatsapp: reportSentToWa,
                  payment_link_sent_to_whatsapp: isPaymentLink && reportSentToWa,
                  ...(shouldSendToWa
                    ? {
                        instruction: reportSentToWa
                          ? isPaymentLink
                            ? 'Beri tahu pembeli bahwa kode invoice dan tautan pembayaran (QRIS/transfer & upload bukti bayar) sudah dikirim ke chat WhatsApp mereka. Sebutkan kode invoice dan total Rp secara jelas, lalu tutup dengan ramah: silakan selesaikan pembayaran di link tersebut, dan kalau butuh bantuan lagi tinggal kabari saja.'
                            : 'Beri tahu penelepon bahwa tautan laporan lengkap sudah dikirim ke WhatsApp (mis. "Oke Pak, laporannya sudah saya kirim ke WhatsApp ya, silakan dicek link-nya."), lalu sebutkan angka kuncinya secara singkat dan natural.'
                          : isPaymentLink
                            ? 'PENTING: Tautan pembayaran GAGAL dikirim ke chat WhatsApp saat ini. Sebutkan kode invoice dan totalnya, lalu minta pembeli mengecek lewat halaman web Cek Pesanan.'
                            : 'PENTING: Tautan laporan GAGAL dikirim ke chat WhatsApp saat ini. JANGAN bilang sudah dikirim — sampaikan jujur bahwa laporan sudah tersimpan di menu Laporan dashboard web.',
                      }
                    : {}),
                },
              },
            });
          } else if (fnName === 'schedule_callback') {
            const delaySec = Math.max(10, Math.min(3600, Number(args.delay_seconds) || 60));
            const reminder = String(args.message || 'Telepon kembali sesuai permintaan Anda.');
            onScheduleCallback?.({
              callerJid,
              callerPhone,
              callerName,
              delaySeconds: delaySec,
              message: reminder,
            });
            pendingHangup = true;
            responses.push({
              id: fc.id,
              name: fnName,
              response: {
                output: {
                  scheduled: true,
                  delay_seconds: delaySec,
                  instruction: `Konfirmasi singkat bahwa kamu akan menelepon kembali dalam ${delaySec} detik, lalu pamit singkat.`,
                },
              },
            });
          } else if (fnName === 'hangup_call') {
            pendingHangup = true;
            responses.push({
              id: fc.id,
              name: fnName,
              response: {
                output: {
                  ok: true,
                  instruction: 'Ucapkan salam perpisahan singkat dan hangat. Panggilan akan ditutup otomatis setelah kamu selesai bicara.',
                },
              },
            });
          } else {
            responses.push({
              id: fc.id,
              name: fnName,
              response: { error: `Tool tidak dikenal: ${fnName}` },
            });
          }
        } catch (err) {
          log('ERROR', 'Eksekusi tool Gemini Live gagal', { name: fnName, err: err?.message });
          responses.push({
            id: fc.id,
            name: fnName,
            response: { error: err?.message || 'Gagal mengakses backend Oi AI.' },
          });
        }
      }

      sendJson({
        toolResponse: {
          functionResponses: responses,
        },
      });
    }
  });

  ws.on('error', (err) => {
    log('ERROR', 'WebSocket Gemini Live error', { err: err?.message });
  });

  ws.on('close', (code, reasonBuf) => {
    const reason = reasonBuf?.toString('utf8') || '';
    log('INFO', 'WebSocket Gemini Live ditutup', { code, reason });
    if (active && call.state.status === CallStatus.Active && !pendingHangup) {
      call.hangup().catch(() => {});
    }
    cleanup();
  });

  await new Promise((resolve) => {
    if (!active || call.state.status === CallStatus.Ended) return resolve();
    call.once('stateChange', (_f, to) => {
      if (to.status === CallStatus.Ended) resolve();
    });
    ws.once('close', resolve);
  });
}
