import { spawn } from 'node:child_process';
import ffmpegPath from 'ffmpeg-static';
import * as googleTTS from 'google-tts-api';
import { config } from './config.js';

/**
 * Bersihkan markdown WhatsApp, URL, dan emoji agar enak dibacakan TTS suara AI.
 */
export function stripForSpeech(text) {
  if (!text) return '';
  let clean = String(text)
    // Hilangkan header transkrip otomatis dari endpoint STT
    .replace(/^🎙️\s*\*?Transkrip:\*?\s*["“][^"”]*["”]\s*/i, '')
    // Ganti URL pembayaran/laporan panjang dengan kalimat ramah
    .replace(/https?:\/\/\S*\/bayar\/\S*/gi, 'tautan pembayaran sudah saya kirim lewat pesan teks')
    .replace(/https?:\/\/\S*\/cek-pesanan\S*/gi, 'tautan cek pesanan sudah saya kirim lewat teks')
    .replace(/https?:\/\/\S+/g, 'tautan laporan sudah saya kirim ke chat WhatsApp Anda')
    // Hilangkan markdown & simbol list
    .replace(/[*_`~•▪▸►]/g, ' ')
    // Hilangkan sebagian emoji umum
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Batasi panjang agar voice note tetap ringkas & nyaman didengar (maks ~320 karakter)
  if (clean.length > 320) {
    clean = clean.slice(0, 317) + '...';
  }
  return clean;
}

/**
 * Bungkus raw PCM (signed 16-bit LE, mono, 16 kHz) menjadi file WAV standar (44-byte header)
 * agar langsung kompatibel dengan Groq/OpenAI Whisper tanpa perlu proses FFmpeg tambahan.
 */
export function encodePcmToWav(pcmBuffer, sampleRate = 16000, channels = 1, bitsPerSample = 16) {
  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const blockAlign = channels * (bitsPerSample / 8);
  const dataSize = pcmBuffer.length;
  const header = Buffer.alloc(44);

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcmBuffer]);
}

/**
 * Hitung energi RMS sederhana dari PCM s16le untuk menyaring sunyi / noise tipis.
 */
export function computePcmRms(pcmBuffer) {
  const sampleCount = Math.floor(pcmBuffer.length / 2);
  if (sampleCount === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < sampleCount; i++) {
    const sample = pcmBuffer.readInt16LE(i * 2);
    sumSq += sample * sample;
  }
  return Math.sqrt(sumSq / sampleCount);
}

/**
 * Konversi teks Bahasa Indonesia menjadi MP3 Buffer.
 * - Jika TTS_API_KEY diisi: pakai OpenAI-compatible /audio/speech (suara neural).
 * - Jika kosong: pakai google-tts-api Bahasa Indonesia gratis (tanpa API key).
 */
export async function synthesizeSpeechMp3(rawText) {
  const text = stripForSpeech(rawText);
  if (!text) return null;

  if (config.ttsApiKey && !config.ttsApiKey.includes('ganti-dengan')) {
    const response = await fetch(`${config.ttsBaseUrl}/audio/speech`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.ttsApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.ttsModel,
        voice: config.ttsVoice,
        input: text,
        response_format: 'mp3',
      }),
      signal: AbortSignal.timeout(25000),
    });

    if (!response.ok) {
      throw new Error(`TTS API error ${response.status}`);
    }
    const arr = await response.arrayBuffer();
    return Buffer.from(arr);
  }

  // Fallback gratis tanpa API key: Google TTS Bahasa Indonesia
  const chunks = await googleTTS.getAllAudioBase64(text, {
    lang: config.ttsLang || 'id',
    slow: false,
    host: 'https://translate.google.com',
    timeout: 15000,
    splitPunct: ',.?!;:\n',
  });

  if (!Array.isArray(chunks) || chunks.length === 0) {
    return null;
  }

  const buffers = chunks.map((c) => Buffer.from(c.base64, 'base64'));
  return Buffer.concat(buffers);
}

/**
 * Konversi MP3 Buffer -> OGG/Opus mono 48kHz agar tampil sebagai Voice Note PTT asli di WhatsApp.
 */
export function convertMp3ToOpusPtt(mp3Buffer) {
  return new Promise((resolve, reject) => {
    if (!ffmpegPath) {
      reject(new Error('Binary ffmpeg-static tidak tersedia untuk konversi Voice Note.'));
      return;
    }

    const proc = spawn(ffmpegPath, [
      '-hide_banner',
      '-loglevel', 'error',
      '-i', 'pipe:0',
      '-vn',
      '-c:a', 'libopus',
      '-b:a', '32k',
      '-ar', '48000',
      '-ac', '1',
      '-application', 'voip',
      '-f', 'ogg',
      'pipe:1',
    ], { stdio: ['pipe', 'pipe', 'pipe'] });

    const outChunks = [];
    const errChunks = [];

    proc.stdout.on('data', (chunk) => outChunks.push(chunk));
    proc.stderr.on('data', (chunk) => errChunks.push(chunk));
    proc.on('error', (err) => reject(err));
    proc.on('close', (code) => {
      if (code === 0 && outChunks.length > 0) {
        resolve(Buffer.concat(outChunks));
      } else {
        const stderrTxt = Buffer.concat(errChunks).toString('utf8').slice(0, 200);
        reject(new Error(`FFmpeg Opus gagal (code ${code}): ${stderrTxt}`));
      }
    });

    proc.stdin.on('error', () => {
      // Abaikan EPIPE bila proses keluar lebih awal
    });
    proc.stdin.end(mp3Buffer);
  });
}

/**
 * Sintesis balasan teks AI langsung menjadi Voice Note OGG/Opus PTT WhatsApp.
 */
export async function synthesizeSpeechOpus(rawText) {
  const mp3 = await synthesizeSpeechMp3(rawText);
  if (!mp3 || mp3.length === 0) return null;
  return convertMp3ToOpusPtt(mp3);
}
