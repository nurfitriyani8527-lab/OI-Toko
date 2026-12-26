import 'dotenv/config';

const trimTrailingSlash = (url) => (url || '').replace(/\/+$/, '');

export const config = {
  laravelApiUrl: trimTrailingSlash(process.env.LARAVEL_API_URL || 'http://127.0.0.1:8000'),
  internalApiKey: (process.env.INTERNAL_API_KEY || '').trim(),
  authDir: process.env.AUTH_DIR || './auth_info',
  pollIntervalMs: Math.max(2000, Number(process.env.POLL_INTERVAL_MS) || 3000),
  heartbeatIntervalMs: Math.max(5000, Number(process.env.HEARTBEAT_INTERVAL_MS) || 10000),
  httpTimeoutMs: Math.max(10000, Number(process.env.HTTP_TIMEOUT_MS) || 60000),
  logLevel: process.env.LOG_LEVEL || 'info',
  printQrInTerminal: process.env.PRINT_QR_TERMINAL !== 'false',
  // Experimental Baileys VoIP Bridge (WA Call langsung diangkat AI)
  enableWaVoip: process.env.ENABLE_WA_VOIP !== 'false',
  voipAutoAnswer: process.env.VOIP_AUTO_ANSWER !== 'false',
  voipRelayMode: (process.env.VOIP_RELAY_MODE || 'auto').toLowerCase(), // auto | udp | datachannel
  voipSilenceMs: Math.max(600, Number(process.env.VOIP_SILENCE_MS) || 950),
  voipMinSpeechBytes: Math.max(6400, Number(process.env.VOIP_MIN_SPEECH_BYTES) || 19200), // ~0.6s @ 16kHz s16le mono
  voipMinRms: Math.max(50, Number(process.env.VOIP_MIN_RMS) || 220),
  // Text-to-Speech (opsional OpenAI-compatible; jika kosong pakai google-tts-api id gratis)
  ttsApiKey: (process.env.TTS_API_KEY || '').trim(),
  ttsBaseUrl: trimTrailingSlash(process.env.TTS_BASE_URL || 'https://api.openai.com/v1'),
  ttsModel: process.env.TTS_MODEL || 'tts-1',
  ttsVoice: process.env.TTS_VOICE || 'alloy',
  ttsLang: process.env.TTS_LANG || 'id',
  // Gemini Live API (Full-Duplex 2-Arah < 1 detik, suara manusia natural Bahasa Indonesia)
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiLiveModel: (process.env.GEMINI_LIVE_MODEL || '').trim(), // kosong = auto-detect model bidi terbaru
  geminiLiveVoice: (process.env.GEMINI_LIVE_VOICE || 'Zephyr').trim(), // Zephyr | Puck | Kore | Charon | Fenrir | Aoede
};

export function validateConfig() {
  const issues = [];
  if (!config.laravelApiUrl.startsWith('http://') && !config.laravelApiUrl.startsWith('https://')) {
    issues.push('LARAVEL_API_URL harus diawali http:// atau https://');
  }
  if (!config.internalApiKey || config.internalApiKey.includes('ganti-dengan')) {
    issues.push('INTERNAL_API_KEY belum diisi (samakan dengan INTERNAL_API_KEY di oi-ai-web/.env)');
  }
  return issues;
}
