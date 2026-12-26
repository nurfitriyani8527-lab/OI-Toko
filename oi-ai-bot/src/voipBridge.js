import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import ffmpegStatic from 'ffmpeg-static';
import {
  AudioPlayerStatus,
  CallStatus,
  SAMPLE_RATE,
  createAudioPlayer,
  createAudioResource,
  createCallManager,
  createNodeDatachannelDialer,
  createUdpDialer,
  entersState,
} from 'baileys-voip';
import { normalizePhone } from './phone.js';
import { computePcmRms, encodePcmToWav, synthesizeSpeechMp3 } from './tts.js';
import {
  openGeminiLiveSession,
  resolveGeminiLiveModel,
  runGeminiLiveCall,
  warmGeminiAckClips,
} from './geminiLiveCall.js';

if (!process.env.FFMPEG_PATH && ffmpegStatic) {
  process.env.FFMPEG_PATH = ffmpegStatic;
}

const VOIP_LOG_PATH = path.resolve('./voip-debug.log');

// Pre-cache MP3 pendek di memori agar telepon langsung keluar suara 0ms (hilangkan delay & "menghubungkan ulang")
const GREETING_TEXT = 'Halo, saya Oi AI, ada yang bisa saya bantu?';
const ACK_TEXT = 'Oke, sebentar ya.';
let cachedGreetingMp3 = null;
let cachedAckMp3 = null;

async function warmVoipAudioCache() {
  try {
    if (!cachedGreetingMp3) cachedGreetingMp3 = await synthesizeSpeechMp3(GREETING_TEXT);
    if (!cachedAckMp3) cachedAckMp3 = await synthesizeSpeechMp3(ACK_TEXT);
    writeVoipLog('INFO', 'Audio sapaan & konfirmasi cepat siap di memori (0ms delay)');
  } catch (err) {
    writeVoipLog('WARN', 'Gagal pre-cache audio sapaan', { err: err?.message });
  }
}

function writeVoipLog(level, message, data = null) {
  const ts = new Date().toISOString();
  let suffix = '';
  if (data !== null && data !== undefined) {
    try {
      suffix = ' ' + JSON.stringify(data);
    } catch {
      suffix = ' [unserializable]';
    }
  }
  const line = `[${ts}] [${level}] ${message}${suffix}\n`;
  console.log(`[VOIP] [${level}] ${message}${suffix}`);
  try {
    fs.appendFileSync(VOIP_LOG_PATH, line, 'utf8');
  } catch {
    // ignore file write error
  }
}

function createSmartDialRelay(mode = 'auto') {
  const dcDialer = createNodeDatachannelDialer({ timeoutMs: 5000 });
  const udpDialer = createUdpDialer({ timeoutMs: 8000 });

  return async (endpoint, events) => {
    const safeInfo = {
      mode,
      ip: endpoint?.ip,
      port: endpoint?.port,
      hasIceUfrag: Boolean(endpoint?.iceUfrag),
      hasIcePwd: Boolean(endpoint?.icePwd),
      ufragLen: endpoint?.iceUfrag ? String(endpoint.iceUfrag).length : 0,
    };

    if (mode === 'udp') {
      writeVoipLog('INFO', 'Relay dial menggunakan UDP', safeInfo);
      return udpDialer(endpoint, events);
    }

    if (mode === 'datachannel') {
      writeVoipLog('INFO', 'Relay dial menggunakan node-datachannel', safeInfo);
      return dcDialer(endpoint, events);
    }

    // Mode auto: coba node-datachannel dulu, fallback otomatis ke UDP bila gagal/timeout
    try {
      writeVoipLog('INFO', 'Relay dial (auto) mencoba node-datachannel', safeInfo);
      return await dcDialer(endpoint, events);
    } catch (err) {
      writeVoipLog('WARN', `node-datachannel gagal (${err.message}), fallback ke UDP`, safeInfo);
      return udpDialer(endpoint, events);
    }
  };
}

async function resolveCallerPhone(sock, offer) {
  const candidates = [offer.callerPn, offer.caller, offer.from].filter(Boolean);
  for (const c of candidates) {
    if (String(c).endsWith('@lid')) continue;
    const norm = normalizePhone(String(c));
    if (norm) return norm;
  }

  for (const c of candidates) {
    if (String(c).endsWith('@lid') && sock?.signalRepository?.lidMapping?.getPNForLID) {
      try {
        const pn = await sock.signalRepository.lidMapping.getPNForLID(String(c));
        const norm = normalizePhone(pn);
        if (norm) return norm;
      } catch {
        // ignore
      }
    }
  }
  return null;
}

function playBufferAndWait(player, mp3Buffer, timeoutMs = 35000) {
  return new Promise((resolve) => {
    if (!mp3Buffer || mp3Buffer.length === 0) {
      resolve();
      return;
    }

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      player.off(AudioPlayerStatus.Idle, finish);
      player.off('error', onErr);
      resolve();
    };
    const onErr = (err) => {
      writeVoipLog('WARN', 'AudioPlayer error saat memutar TTS', { err: err?.message });
      finish();
    };
    const timer = setTimeout(finish, timeoutMs);

    player.once(AudioPlayerStatus.Idle, finish);
    player.once('error', onErr);

    const resource = createAudioResource(Readable.from([mp3Buffer]));
    player.play(resource);
  });
}

function captureUtterance(call, silenceMs) {
  return new Promise((resolve) => {
    const chunks = [];
    let resolved = false;
    const finish = () => {
      if (resolved) return;
      resolved = true;
      call.off('stateChange', onEnd);
      resolve(Buffer.concat(chunks));
    };

    const onEnd = (_from, to) => {
      if (to.status === CallStatus.Ended) finish();
    };

    call.on('stateChange', onEnd);

    const stream = call.receiver.subscribe(undefined, {
      end: { behavior: 'afterSilence', durationMs: silenceMs },
    });

    stream.on('data', (chunk) => {
      if (Buffer.isBuffer(chunk)) chunks.push(chunk);
      else chunks.push(Buffer.from(chunk));
    });
    stream.on('end', finish);
    stream.on('close', finish);
    stream.on('error', (err) => {
      writeVoipLog('WARN', 'Stream audio penelepon error', { err: err?.message });
      finish();
    });
  });
}

/**
 * Pasang VoIP bridge eksperimental (baileys-voip) ke socket Baileys v7.
 * Peringatan: protokol unofficial — gunakan nomor WA cadangan khusus demo!
 */
export function attachVoipBridge(sock, { logger, laravelClient, config }) {
  if (!config.enableWaVoip) {
    writeVoipLog('INFO', 'WA VoIP bridge dinonaktifkan (ENABLE_WA_VOIP=false).');
    return null;
  }

  // Diagnostik mentah: lihat apakah WhatsApp benar-benar mengirim stanza/event panggilan ke bot ini
  const onRawWsCall = (node) => {
    const child = Array.isArray(node?.content) ? node.content[0] : null;
    writeVoipLog('INFO', 'Stanza CB:call masuk dari WhatsApp', {
      from: node?.attrs?.from,
      offline: node?.attrs?.offline || null,
      childTag: child?.tag || null,
      callId: child?.attrs?.['call-id'] || null,
    });
  };
  const onBaileysCall = (events) => {
    for (const ev of events || []) {
      writeVoipLog('INFO', 'Event sock.ev call diterima', {
        id: ev?.id,
        status: ev?.status,
        from: ev?.from,
        isVideo: ev?.isVideo,
        isGroup: ev?.isGroup,
        offline: ev?.offline,
      });
    }
  };
  sock.ws.on('CB:call', onRawWsCall);
  sock.ev.on('call', onBaileysCall);

  let calls;
  try {
    calls = createCallManager(sock, {
      dialRelay: createSmartDialRelay(config.voipRelayMode || 'auto'),
    });
  } catch (err) {
    writeVoipLog('ERROR', 'Gagal membuat CallManager', { err: err?.message, stack: err?.stack });
    return null;
  }

  writeVoipLog('INFO', 'WA VoIP Bridge aktif (baileys-voip)', {
    autoAnswer: config.voipAutoAnswer,
    mode: config.geminiApiKey ? 'GEMINI_LIVE_REALTIME_2WAY' : 'WHISPER_DEEPSEEK_TTS',
    relayMode: config.voipRelayMode || 'auto',
    silenceMs: config.voipSilenceMs,
    ffmpegReady: Boolean(process.env.FFMPEG_PATH),
    logFile: VOIP_LOG_PATH,
  });

  // Hangatkan model Gemini Live & klip suara konfirmasi pre-handoff (Zephyr) di startup
  const useGeminiLive = Boolean(config.geminiApiKey && !config.geminiApiKey.includes('ganti-dengan'));
  if (useGeminiLive) {
    void resolveGeminiLiveModel(config.geminiApiKey, config.geminiLiveModel, writeVoipLog);
    void warmGeminiAckClips(config, writeVoipLog);
  } else {
    void warmVoipAudioCache();
  }

  const callbackTimers = new Set();

  const scheduleCallback = ({ callerJid, callerPhone, callerName, delaySeconds, message }) => {
    if (!callerJid) return;
    writeVoipLog('INFO', `Menjadwalkan telepon balik WA dalam ${delaySeconds} detik`, {
      callerJid,
      callerPhone,
      message,
    });

    const t = setTimeout(async () => {
      callbackTimers.delete(t);
      let outCall = null;
      try {
        writeVoipLog('INFO', '📞 Memulai telepon balik otomatis ke WA pengguna...', { callerJid, callerPhone });
        outCall = await calls.place(callerJid);
        await entersState(outCall, CallStatus.Active, 45_000);
        writeVoipLog('INFO', '✅ Telepon balik DIANGKAT pengguna!', { id: outCall.id, callerPhone });

        if (config.geminiApiKey) {
          await runGeminiLiveCall({
            call: outCall,
            sock,
            callerJid,
            callerPhone,
            callerName,
            initialPrompt: `Pengguna baru saja mengangkat telepon balik pengingat yang tadi dia minta. Sapa ramah dan sampaikan pesannya secara singkat: "Halo, ini panggilan pengingat yang tadi kamu minta. Pesannya: ${message}"`,
            laravelClient,
            config,
            onScheduleCallback: scheduleCallback,
            log: writeVoipLog,
          });
        }
      } catch (err) {
        writeVoipLog('ERROR', 'Telepon balik otomatis gagal/tidak diangkat', { err: err?.message });
        try {
          await outCall?.hangup();
        } catch {
          // ignore
        }
      }
    }, delaySeconds * 1000);

    callbackTimers.add(t);
  };

  calls.on('error', (err) => {
    writeVoipLog('ERROR', 'CallManager error', { err: err?.message, stack: err?.stack });
    logger?.error?.({ err: err?.message }, 'CallManager error');
  });

  calls.on('missed', (callId, reason, info) => {
    writeVoipLog('WARN', 'Panggilan WA terlewat (missed)', { callId, reason, from: info?.from });
  });

  calls.on('endedElsewhere', (callId, outcome) => {
    writeVoipLog('INFO', 'Panggilan WA dijawab/ditolak di perangkat lain', { callId, outcome });
  });

  calls.on('incoming', async (offer) => {
    let call = null;
    let preOpenedSession = null;
    const incomingAt = Date.now();
    try {
      const callerPhone = await resolveCallerPhone(sock, offer);
      writeVoipLog('INFO', 'calls.incoming terpicu!', {
        id: offer.id,
        from: offer.from,
        caller: offer.caller,
        callerPhone,
        isVideo: offer.isVideo,
        isGroup: offer.isGroup,
        autoAnswer: config.voipAutoAnswer,
      });

      if (!config.voipAutoAnswer) {
        writeVoipLog('INFO', 'Auto-answer mati (VOIP_AUTO_ANSWER=false), mengabaikan panggilan');
        return;
      }

      if (offer.isGroup) {
        writeVoipLog('INFO', 'Menolak panggilan grup (fokus 1:1)', { id: offer.id });
        await offer.reject();
        return;
      }

      // Pastikan sesi Signal sudah ada & termigrasi dari PN -> LID jika perlu
      if (offer.caller && offer.callerPn) {
        try {
          await sock.signalRepository?.lidMapping?.storeLIDPNMappings?.([
            { lid: offer.caller, pn: offer.callerPn },
          ]);
        } catch {
          // non-fatal
        }
      }

      // Pre-connect WebSocket Gemini Live PARALEL dengan offer.accept() -> pangkas ~1 detik jeda loading!
      const geminiReady = Boolean(config.geminiApiKey && !config.geminiApiKey.includes('ganti-dengan'));
      const preOpenPromise = geminiReady
        ? openGeminiLiveSession({
            config,
            callerPhone,
            callerName: offer.name || null,
            log: writeVoipLog,
          }).then((s) => {
            preOpenedSession = s;
            return s;
          })
        : null;

      writeVoipLog('INFO', 'Memanggil offer.accept()...', { id: offer.id });
      call = await offer.accept();
      writeVoipLog('INFO', 'offer.accept() sukses! Menunggu status Active...', {
        id: call.id,
        status: call.state?.status,
        acceptMs: Date.now() - incomingAt,
      });

      call.on('stateChange', (from, to) => {
        writeVoipLog('INFO', 'Call stateChange', {
          id: call.id,
          from: from?.status,
          to: to?.status,
          endReason: to?.endReason || null,
        });
      });
      call.on('error', (err) => {
        writeVoipLog('ERROR', 'Call object error', { id: call.id, err: err?.message });
      });

      await Promise.all([
        entersState(call, CallStatus.Active, 30_000),
        preOpenPromise,
      ]);
      writeVoipLog('INFO', '✅ Panggilan WhatsApp TERHUBUNG (Active)!', {
        id: call.id,
        callerPhone,
        totalPickupMs: Date.now() - incomingAt,
      });

      // MODE 1 (UTAMA): Gemini Live API Full-Duplex 2-Arah (suara manusia natural, barge-in, callback, hangup!)
      if (geminiReady) {
        const sessionToUse = preOpenedSession;
        preOpenedSession = null; // kepemilikan pindah ke runGeminiLiveCall
        await runGeminiLiveCall({
          call,
          sock,
          callerJid: offer.caller || offer.from,
          callerPhone,
          callerName: offer.name || null,
          initialPrompt: null,
          laravelClient,
          config,
          onScheduleCallback: scheduleCallback,
          preOpenedSession: sessionToUse,
          log: writeVoipLog,
        });
        return;
      }

      // MODE 2 (FALLBACK jika GEMINI_API_KEY belum diisi): Whisper + DeepSeek + TTS
      const player = createAudioPlayer({
        behaviors: { noSubscriber: 'stop' },
      });
      player.on('error', (err) => writeVoipLog('WARN', 'AudioPlayer error', { err: err?.message }));
      call.subscribe(player);

      let active = true;
      let turnIndex = 0;
      call.on('stateChange', (_from, to) => {
        if (to.status === CallStatus.Ended) {
          active = false;
        }
      });

      const speakText = async (text) => {
        if (!active) return;
        try {
          writeVoipLog('INFO', 'TTS mulai', { chars: text.length });
          const mp3 = await synthesizeSpeechMp3(text);
          if (mp3 && active) {
            writeVoipLog('INFO', 'Memutar MP3 ke telepon WA', { bytes: mp3.length });
            await playBufferAndWait(player, mp3);
            writeVoipLog('INFO', 'Selesai memutar MP3');
          }
        } catch (err) {
          writeVoipLog('WARN', 'Gagal sintesis/putar suara TTS', { err: err?.message });
        }
      };

      // Putar sapaan super singkat dari cache RAM (0ms delay -> cegah layar "menghubungkan ulang"!)
      if (cachedGreetingMp3 && active) {
        writeVoipLog('INFO', 'Memutar sapaan cepat dari cache RAM', { bytes: cachedGreetingMp3.length });
        await playBufferAndWait(player, cachedGreetingMp3, 10000);
      } else {
        await speakText(GREETING_TEXT);
      }

      while (active && call.state.status === CallStatus.Active) {
        const pcm = await captureUtterance(call, config.voipSilenceMs);
        if (!active) break;

        if (pcm.length < config.voipMinSpeechBytes) {
          continue;
        }

        const rms = computePcmRms(pcm);
        if (rms < config.voipMinRms) {
          continue;
        }

        turnIndex += 1;
        writeVoipLog('INFO', 'Suara penelepon tertangkap -> kirim ke Laravel STT (channel: voice)', {
          callId: call.id,
          turn: turnIndex,
          bytes: pcm.length,
          rms: Math.round(rms),
        });

        const wav = encodePcmToWav(pcm, SAMPLE_RATE, 1, 16);

        // Jalankan audio "Oke, sebentar ya." PARALEL dengan STT + DeepSeek agar aliran audio tetap hidup!
        const ackPromise = cachedAckMp3 && active
          ? playBufferAndWait(player, cachedAckMp3, 5000)
          : Promise.resolve();

        try {
          const [res] = await Promise.all([
            laravelClient.sendIncomingAudio({
              wa_message_id: `CALL-${call.id}-T${turnIndex}`,
              phone: callerPhone || '6289900001111',
              push_name: offer.name || null,
              channel: 'voice',
              buffer: wav,
              mimetype: 'audio/wav',
              filename: `call-${turnIndex}.wav`,
            }),
            ackPromise,
          ]);

          if (!active) break;

          if (res?.stt_configured === false) {
            await speakText('Maaf, layanan transkripsi suara belum diaktifkan. Silakan isi STT API Key di server Oi AI.');
            continue;
          }

          const reply = res?.reply_text || 'Permintaan Anda sudah diproses.';
          await speakText(reply);

          if (/https?:\/\/\S+/.test(reply) && offer.caller) {
            try {
              await sock.sendMessage(offer.caller, { text: reply });
            } catch {
              // non-fatal
            }
          }
        } catch (err) {
          writeVoipLog('ERROR', 'Gagal memproses ucapan telepon di Laravel', { err: err?.message });
          await speakText('Maaf, koneksi ke server Oi AI sedang sibuk. Bisa diulangi sebentar?');
        }
      }
    } catch (err) {
      writeVoipLog('ERROR', 'Gagal menangani panggilan WhatsApp masuk', {
        err: err?.message,
        stack: err?.stack,
      });
      preOpenedSession?.close?.();
      try {
        await call?.hangup();
      } catch {
        // ignore
      }
    }
  });

  // Patch destroy agar listener diagnostik & timer callback ikut dibersihkan saat reconnect/logout
  const origDestroy = calls.destroy.bind(calls);
  calls.destroy = async () => {
    for (const t of callbackTimers) clearTimeout(t);
    callbackTimers.clear();
    sock.ws.off('CB:call', onRawWsCall);
    sock.ev.off('call', onBaileysCall);
    return origDestroy();
  };

  return calls;
}
