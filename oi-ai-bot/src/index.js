import fs from 'node:fs/promises';
import path from 'node:path';
import pino from 'pino';
import QRCode from 'qrcode';
import makeWASocket, {
  Browsers,
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  useMultiFileAuthState,
} from 'baileys';
import { config, validateConfig } from './config.js';
import { laravelClient } from './laravelClient.js';
import { attachVoipBridge } from './voipBridge.js';
import { synthesizeSpeechOpus } from './tts.js';
import {
  extractMessageContent,
  formatPairingCode,
  normalizePhone,
  resolveSenderPhone,
} from './phone.js';

const logger = pino({ level: config.logLevel === 'silent' ? 'silent' : 'info' });
const baileysLogger = pino({ level: 'warn' });

const MAX_SEEN_IDS = 500;
const seenMessageIds = new Set();

function rememberMessageId(id) {
  if (!id) return false;
  if (seenMessageIds.has(id)) return false;
  seenMessageIds.add(id);
  if (seenMessageIds.size > MAX_SEEN_IDS) {
    const oldest = seenMessageIds.values().next().value;
    seenMessageIds.delete(oldest);
  }
  return true;
}

const state = {
  status: 'initializing',
  connectedPhone: null,
  qrCode: null,
  pairingCode: null,
  lastError: null,
  reconnectAttempts: 0,
  isShuttingDown: false,
  isCommandRunning: false,
  preferPairing: false,
};

let sock = null;
let callManager = null;
let reconnectTimer = null;
let pollTimer = null;
let heartbeatTimer = null;

async function syncStatus() {
  try {
    await laravelClient.reportStatus({
      status: state.status,
      connected_phone: state.connectedPhone,
      qr_code: state.qrCode,
      pairing_code: state.pairingCode,
      last_error: state.lastError,
      bot_version: '1.0.0',
    });
  } catch (err) {
    logger.warn({ err: err.message }, 'Gagal kirim status ke Laravel (pastikan oi-ai-web berjalan)');
  }
}

async function clearAuthDir() {
  const target = path.resolve(config.authDir);
  await fs.rm(target, { recursive: true, force: true });
}

/**
 * Migrasi non-destruktif sesi LID dari Baileys v6 (session-<lid>.<dev>.json)
 * ke format alamat Signal Baileys v7 (session-<lid>_1.<dev>.json).
 * Tanpa ini, panggilan masuk dari kontak v6 gagal dengan SessionNotFound.
 */
async function migrateLegacyLidSessions(authDir) {
  try {
    const entries = await fs.readdir(authDir);
    const lidSet = new Set();
    for (const file of entries) {
      const m = /^lid-mapping-(\d+)_reverse\.json$/.exec(file);
      if (m) lidSet.add(m[1]);
    }
    if (lidSet.size === 0) return;

    let copied = 0;
    for (const file of entries) {
      const m = /^session-(\d+)\.(\d+)\.json$/.exec(file);
      if (!m) continue;
      const [, userId, deviceId] = m;
      if (!lidSet.has(userId)) continue;

      const dstName = `session-${userId}_1.${deviceId}.json`;
      if (entries.includes(dstName)) continue;

      await fs.copyFile(path.join(authDir, file), path.join(authDir, dstName));
      copied += 1;
      logger.info({ from: file, to: dstName }, 'Migrasi sesi Signal LID v6 -> v7');
    }
    if (copied > 0) {
      logger.info({ copied }, 'Migrasi sesi LID selesai — panggilan masuk siap didekripsi');
    }
  } catch (err) {
    logger.warn({ err: err.message }, 'Gagal memeriksa migrasi sesi LID legacy');
  }
}

function clearReconnectTimer() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function scheduleReconnect(delayMs = null) {
  if (state.isShuttingDown) return;
  clearReconnectTimer();
  const wait = delayMs ?? Math.min(30000, 2000 * Math.pow(1.5, state.reconnectAttempts));
  state.reconnectAttempts += 1;
  logger.info(`Menjadwalkan reconnect dalam ${Math.round(wait / 1000)} detik...`);
  reconnectTimer = setTimeout(() => {
    connectWhatsApp().catch((err) => {
      logger.error({ err: err.message }, 'Reconnect gagal');
      scheduleReconnect();
    });
  }, wait);
}

async function destroyCurrentSocket() {
  clearReconnectTimer();
  if (callManager) {
    try {
      await callManager.destroy();
    } catch {
      // ignore destroy error
    }
    callManager = null;
  }
  if (!sock) return;
  try {
    sock.ev.removeAllListeners();
    sock.end(new Error('Restart requested'));
  } catch {
    // ignore close error
  }
  sock = null;
}

async function connectWhatsApp({ resetAuth = false } = {}) {
  if (state.isShuttingDown) return;
  await destroyCurrentSocket();

  if (resetAuth) {
    await clearAuthDir();
    state.connectedPhone = null;
    state.qrCode = null;
    state.pairingCode = null;
  }

  state.status = 'connecting';
  state.lastError = null;
  await syncStatus();

  const authDir = path.resolve(config.authDir);
  await fs.mkdir(authDir, { recursive: true });
  await migrateLegacyLidSessions(authDir);
  const { state: authState, saveCreds } = await useMultiFileAuthState(authDir);

  let version;
  try {
    const latest = await fetchLatestBaileysVersion();
    version = latest.version;
  } catch {
    version = undefined;
  }

  sock = makeWASocket({
    ...(version ? { version } : {}),
    auth: {
      creds: authState.creds,
      keys: makeCacheableSignalKeyStore(authState.keys, baileysLogger),
    },
    browser: Browsers.ubuntu('Chrome'),
    logger: baileysLogger,
    markOnlineOnConnect: false,
    syncFullHistory: false,
    generateHighQualityLinkPreview: false,
    printQRInTerminal: false,
  });

  sock.ev.on('creds.update', saveCreds);

  // Pasang bridge panggilan suara WhatsApp eksperimental (baileys-voip)
  callManager = attachVoipBridge(sock, { logger, laravelClient, config });

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      try {
        // Generate compact SVG data URL so React Admin renders QR cleanly without extra deps
        state.qrCode = await QRCode.toDataURL(qr, { width: 320, margin: 2 });
        if (!state.preferPairing) {
          state.status = 'waiting_qr';
          state.pairingCode = null;
        }
        if (config.printQrInTerminal && !state.preferPairing) {
          const ascii = await QRCode.toString(qr, { type: 'terminal', small: true });
          console.log('\n[Oi AI Bot] Scan QR ini (atau gunakan Pairing Code dari Dashboard Admin):\n' + ascii);
        }
        await syncStatus();
      } catch (err) {
        logger.error({ err: err.message }, 'Gagal render QR');
      }
    }

    if (connection === 'open') {
      state.reconnectAttempts = 0;
      state.status = 'connected';
      state.qrCode = null;
      state.pairingCode = null;
      state.preferPairing = false;
      state.lastError = null;
      state.connectedPhone = normalizePhone(sock?.user?.id) || sock?.user?.id?.split(':')[0] || null;
      logger.info({ phone: state.connectedPhone }, '✅ WhatsApp terhubung ke Oi AI!');
      await syncStatus();
    }

    if (connection === 'close') {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const reasonText = lastDisconnect?.error?.message || `Code ${statusCode ?? 'unknown'}`;
      const isLoggedOut = statusCode === DisconnectReason.loggedOut;

      logger.warn({ statusCode, reasonText }, 'Koneksi WhatsApp terputus');

      if (isLoggedOut) {
        state.status = 'disconnected';
        state.connectedPhone = null;
        state.qrCode = null;
        state.pairingCode = null;
        state.lastError = 'Sesi keluar (logged out). Silakan pairing ulang dari Dashboard Admin.';
        await clearAuthDir();
        await syncStatus();
        if (!state.isShuttingDown) {
          scheduleReconnect(3000);
        }
      } else {
        state.status = 'reconnecting';
        state.lastError = reasonText;
        await syncStatus();
        scheduleReconnect();
      }
    }
  });

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify' || !Array.isArray(messages)) return;

    for (const msg of messages) {
      try {
        await handleIncomingMessage(msg);
      } catch (err) {
        logger.error({ err: err.message }, 'Error saat memproses pesan masuk');
      }
    }
  });
}

async function handleIncomingMessage(msg) {
  if (!msg?.key || msg.key.fromMe) return;

  const waMessageId = msg.key.id;
  if (!rememberMessageId(waMessageId)) return;

  const remoteJid = msg.key.remoteJid;
  const senderPhone = await resolveSenderPhone(sock, msg);
  if (!senderPhone) return;

  const extracted = extractMessageContent(msg);
  if (!extracted) return;

  if (extracted.type === 'audio') {
    logger.info({ from: senderPhone, id: waMessageId }, 'Voice note masuk — mengunduh audio...');
    try {
      await sock.sendPresenceUpdate('composing', remoteJid);
    } catch {
      // non-fatal
    }

    try {
      const audioBuffer = await downloadMediaMessage(
        msg,
        'buffer',
        {},
        { logger: baileysLogger, reuploadRequest: sock.updateMediaMessage },
      );

      if (!audioBuffer || audioBuffer.length === 0) {
        throw new Error('File audio kosong atau gagal diunduh dari WhatsApp.');
      }
      if (audioBuffer.length > 15 * 1024 * 1024) {
        await sock.sendMessage(
          remoteJid,
          { text: 'Ukuran voice note terlalu besar (maksimal 15 MB). Coba kirim pesan suara yang lebih singkat ya.' },
          { quoted: msg },
        );
        return;
      }

      const rawMime =
        msg.message?.audioMessage?.mimetype ||
        msg.message?.ephemeralMessage?.message?.audioMessage?.mimetype ||
        'audio/ogg; codecs=opus';
      const baseMime = rawMime.split(';')[0].trim();

      const res = await laravelClient.sendIncomingAudio({
        wa_message_id: waMessageId,
        phone: senderPhone,
        push_name: msg.pushName || null,
        buffer: audioBuffer,
        mimetype: baseMime,
        filename: 'voicenote.ogg',
      });

      if (res?.ignored) return;
      if (res?.reply_text) {
        // Kirim balasan sebagai Voice Note OGG/Opus PTT asli + teks ringkas bila ada link/invoice
        let sentVoiceNote = false;
        try {
          await sock.sendPresenceUpdate('recording', remoteJid);
        } catch {
          // non-fatal
        }

        try {
          const opusBuf = await synthesizeSpeechOpus(res.reply_text);
          if (opusBuf && opusBuf.length > 0) {
            await sock.sendMessage(
              remoteJid,
              { audio: opusBuf, mimetype: 'audio/ogg; codecs=opus', ptt: true },
              { quoted: msg },
            );
            sentVoiceNote = true;
          }
        } catch (ttsErr) {
          logger.warn({ err: ttsErr.message }, 'Gagal sintesis Voice Note PTT — fallback ke teks');
        }

        const hasActionableDetail =
          Boolean(res.wa_report_message) ||
          /https?:\/\/\S+/i.test(res.reply_text) ||
          /\bOI-\d{8}-[A-Z0-9]+\b/i.test(res.reply_text);

        if (!sentVoiceNote) {
          await sock.sendMessage(remoteJid, { text: res.wa_report_message || res.reply_text }, { quoted: msg });
        } else if (hasActionableDetail) {
          const linkText = res.wa_report_message || res.reply_text;
          await sock.sendMessage(remoteJid, { text: linkText });
        }
      }
    } catch (err) {
      logger.error({ err: err.message, from: senderPhone }, 'Gagal memproses voice note');
      const fallbackMsg =
        err?.payload?.reply_text ||
        'Maaf, voice note belum berhasil diproses sementara. Coba ulangi dengan pesan teks atau voice note lebih pendek ya.';
      await sock.sendMessage(remoteJid, { text: fallbackMsg }, { quoted: msg });
    } finally {
      try {
        await sock.sendPresenceUpdate('paused', remoteJid);
      } catch {
        // non-fatal
      }
    }
    return;
  }

  if (!extracted.text) return;

  logger.info({ from: senderPhone, id: waMessageId }, `Pesan masuk: ${extracted.text.slice(0, 80)}`);

  try {
    await sock.sendPresenceUpdate('composing', remoteJid);
  } catch {
    // Non-fatal
  }

  try {
    const res = await laravelClient.sendIncoming({
      wa_message_id: waMessageId,
      phone: senderPhone,
      push_name: msg.pushName || null,
      type: extracted.type,
      text: extracted.text,
    });

    if (res?.ignored) {
      logger.info({ id: waMessageId }, 'Pesan duplikat diabaikan oleh backend');
      return;
    }

    const reply = res?.reply_text;
    if (reply) {
      await sock.sendMessage(remoteJid, { text: res?.wa_report_message || reply }, { quoted: msg });
    }
  } catch (err) {
    logger.error({ err: err.message, from: senderPhone }, 'Gagal memproses lewat Laravel AI Agent');
    await sock.sendMessage(remoteJid, {
      text: 'Maaf, server Oi AI sedang sibuk sebentar. Silakan coba kirim ulang pesan dalam beberapa detik ya.',
    });
  } finally {
    try {
      await sock.sendPresenceUpdate('paused', remoteJid);
    } catch {
      // Non-fatal
    }
  }
}

async function waitForSocketReady(timeoutMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (sock && !sock.authState?.creds?.registered) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return Boolean(sock);
}

async function handleAdminCommand(cmd) {
  if (!cmd?.command) return;
  const { id, command, payload } = cmd;
  logger.info({ id, command }, 'Menerima perintah dari Dashboard Admin');

  try {
    if (command === 'request_pairing') {
      const targetPhone = normalizePhone(payload?.phone);
      if (!targetPhone) {
        throw new Error('Nomor HP pairing tidak valid. Gunakan format 628xxxxxxxxxx.');
      }

      state.preferPairing = true;
      state.qrCode = null;
      state.pairingCode = null;

      // Pastikan sesi bersih & belum terdaftar sebelum minta pairing code
      if (state.status === 'connected' || sock?.authState?.creds?.registered) {
        await connectWhatsApp({ resetAuth: true });
      } else if (!sock) {
        await connectWhatsApp({ resetAuth: true });
      } else {
        // Beri waktu socket stabil saat state connecting/waiting_qr
        await connectWhatsApp({ resetAuth: true });
      }

      await new Promise((r) => setTimeout(r, 2500));
      await waitForSocketReady(6000);

      const rawCode = await sock.requestPairingCode(targetPhone);
      state.pairingCode = formatPairingCode(rawCode);
      state.status = 'waiting_pairing';
      state.lastError = null;
      await syncStatus();

      await laravelClient.ackCommand({
        command_id: id,
        status: 'done',
        result_message: `Pairing code dibuat untuk ${targetPhone}`,
      });
      return;
    }

    if (command === 'request_qr') {
      state.preferPairing = false;
      state.pairingCode = null;
      await connectWhatsApp({ resetAuth: state.status === 'connected' || Boolean(sock?.authState?.creds?.registered) });
      await laravelClient.ackCommand({
        command_id: id,
        status: 'done',
        result_message: 'Mode QR diaktifkan',
      });
      return;
    }

    if (command === 'reconnect') {
      state.preferPairing = false;
      await connectWhatsApp({ resetAuth: false });
      await laravelClient.ackCommand({
        command_id: id,
        status: 'done',
        result_message: 'Reconnect dijalankan',
      });
      return;
    }

    if (command === 'logout') {
      state.preferPairing = false;
      if (sock) {
        try {
          await sock.logout();
        } catch {
          // Force clear below even if offline
        }
      }
      await clearAuthDir();
      state.connectedPhone = null;
      state.qrCode = null;
      state.pairingCode = null;
      state.status = 'disconnected';
      await syncStatus();
      await connectWhatsApp({ resetAuth: false });
      await laravelClient.ackCommand({
        command_id: id,
        status: 'done',
        result_message: 'Sesi WhatsApp diputuskan',
      });
      return;
    }

    await laravelClient.ackCommand({
      command_id: id,
      status: 'failed',
      result_message: `Perintah tidak dikenal: ${command}`,
    });
  } catch (err) {
    logger.error({ command, err: err.message }, 'Gagal menjalankan perintah Admin');
    state.lastError = err.message;
    await syncStatus();
    try {
      await laravelClient.ackCommand({
        command_id: id,
        status: 'failed',
        result_message: err.message,
      });
    } catch {
      // ignore ack failure
    }
  }
}

async function pollCommands() {
  if (state.isShuttingDown || state.isCommandRunning) return;
  state.isCommandRunning = true;
  try {
    const res = await laravelClient.fetchCommand();
    if (res?.command) {
      await handleAdminCommand(res);
    }
  } catch {
    // Silent during temporary backend downtime; heartbeat logs warning
  } finally {
    state.isCommandRunning = false;
  }
}

function setupShutdown() {
  const shutdown = async (signal) => {
    if (state.isShuttingDown) return;
    state.isShuttingDown = true;
    logger.info({ signal }, 'Mematikan Oi AI Bot...');
    clearReconnectTimer();
    if (pollTimer) clearInterval(pollTimer);
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    state.status = 'offline';
    await syncStatus();
    await destroyCurrentSocket();
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

async function main() {
  console.log('==============================================');
  console.log('  Oi AI — WhatsApp Gateway (Node.js + Baileys)');
  console.log(`  Backend : ${config.laravelApiUrl}`);
  console.log('==============================================');

  const issues = validateConfig();
  if (issues.length > 0) {
    console.error('\n[Konfigurasi Belum Lengkap]');
    for (const issue of issues) {
      console.error(` - ${issue}`);
    }
    console.error('\nSalin .env.example menjadi .env lalu isi nilainya.');
    process.exit(1);
  }

  setupShutdown();
  await connectWhatsApp();

  pollTimer = setInterval(pollCommands, config.pollIntervalMs);
  heartbeatTimer = setInterval(syncStatus, config.heartbeatIntervalMs);
}

main().catch((err) => {
  logger.error({ err: err.message }, 'Fatal error pada Oi AI Bot');
  process.exit(1);
});
