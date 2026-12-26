import assert from 'node:assert/strict';
import {
  extractMessageContent,
  formatPairingCode,
  normalizePhone,
  resolveSenderPhone,
} from './phone.js';
import { computePcmRms, encodePcmToWav, stripForSpeech } from './tts.js';
import {
  SERVER_WATCHDOG,
  buildThinkingConfigForModel,
  classifyQueryIntent,
  createLivePcmResource,
  downsample24kTo16k,
  isPureSmallTalkOrClosing,
} from './geminiLiveCall.js';

// 1. Test normalisasi nomor HP Indonesia & internasional
assert.equal(normalizePhone('0812-3456-7890'), '6281234567890');
assert.equal(normalizePhone('+62 812 3456 7890'), '6281234567890');
assert.equal(normalizePhone('6281234567890:12@s.whatsapp.net'), '6281234567890');
assert.equal(normalizePhone('81234567890'), '6281234567890');
assert.equal(normalizePhone('123'), null);

// 2. Test format pairing code
assert.equal(formatPairingCode('abcd1234'), 'ABCD-1234');
assert.equal(formatPairingCode('XY99-00AB'), 'XY99-00AB');

// 3. Test resolusi LID & ignore group
assert.equal(
  await resolveSenderPhone({}, { key: { remoteJid: '12345@g.us' } }),
  null,
);
assert.equal(
  await resolveSenderPhone(
    {
      signalRepository: {
        lidMapping: {
          getPNForLID: async () => '6281299998888@s.whatsapp.net',
        },
      },
    },
    { key: { remoteJid: '99887766@lid' } },
  ),
  '6281299998888',
);
assert.equal(
  await resolveSenderPhone(
    {},
    { key: { remoteJid: '99887766@lid', remoteJidAlt: '6285511112222@s.whatsapp.net' } },
  ),
  '6285511112222',
);

// 4. Test ekstraksi teks pesan
assert.deepEqual(
  extractMessageContent({ message: { conversation: '  Cek stok bawang merah  ' } }),
  { type: 'text', text: 'Cek stok bawang merah' },
);
assert.deepEqual(
  extractMessageContent({
    message: { ephemeralMessage: { message: { extendedTextMessage: { text: 'OK lanjut' } } } },
  }),
  { type: 'text', text: 'OK lanjut' },
);
assert.deepEqual(
  extractMessageContent({ message: { audioMessage: {} } }),
  { type: 'audio', text: '' },
);

// 5. Test helper suara VoIP (stripForSpeech, WAV header, RMS gate)
assert.equal(
  stripForSpeech('🎙️ *Transkrip:* "cek stok"\n\n📦 Stok *Bawang Merah*: 80 kg https://app.example.com/r/123'),
  'Stok Bawang Merah : 80 kg tautan laporan sudah saya kirim ke chat WhatsApp Anda',
);
const fakePcm = Buffer.alloc(3200);
fakePcm.writeInt16LE(1200, 0);
const wav = encodePcmToWav(fakePcm, 16000, 1, 16);
assert.equal(wav.subarray(0, 4).toString('ascii'), 'RIFF');
assert.equal(wav.subarray(8, 12).toString('ascii'), 'WAVE');
assert.equal(wav.length, 44 + 3200);
assert.equal(computePcmRms(Buffer.alloc(160)), 0);
assert.ok(computePcmRms(fakePcm) > 0);

// 6. Test downsampler PCM 24kHz -> 16kHz untuk Gemini Live (rasio tepat 3:2)
const pcm24 = Buffer.alloc(4800 * 2); // 200ms @ 24kHz
for (let i = 0; i < 4800; i++) pcm24.writeInt16LE(1000, i * 2);
const pcm16 = downsample24kTo16k(pcm24);
assert.equal(pcm16.length, 3200 * 2); // 200ms @ 16kHz
assert.equal(pcm16.readInt16LE(0), 1000);
assert.equal(pcm16.readInt16LE(100 * 2), 1000);

// 7. Test pull-based LivePcmResource (0 bufferbloat + instant O(1) barge-in + silence keepalive)
const res = createLivePcmResource();
assert.equal(res.ended, false);
assert.equal(res.readable, true);
const idleFrame = res.read();
assert.equal(idleFrame.length, 960);
assert.equal(idleFrame[0], 0);
const speechBuf = Buffer.alloc(1920 * 2 + 200);
for (let i = 0; i < speechBuf.length / 2; i++) speechBuf.writeInt16LE(900, i * 2);
res.pushPcm(speechBuf);
assert.equal(res.queuedFrames, 2);
const f1 = res.read();
assert.equal(f1[0], 900);
res.bargeIn();
assert.equal(res.queuedFrames, 0);
const fadeFrame = res.read();
assert.equal(fadeFrame.length, 960);
assert.ok(fadeFrame[0] < 900 && fadeFrame[0] >= 0);
res.destroy();
assert.equal(res.ended, true);
assert.equal(res.read(), undefined);

// 8. Test thinkingConfig per model family
assert.equal(buildThinkingConfigForModel('models/gemini-3.8-live'), undefined);
assert.deepEqual(buildThinkingConfigForModel('models/gemini-3.1-flash-live-preview'), { thinkingLevel: 'minimal' });
assert.deepEqual(buildThinkingConfigForModel('models/gemini-2.5-flash-native-audio-latest'), { thinkingBudget: 0 });

// 9. Test klasifikasi kalimat jeda pre-handoff (check vs crud vs confirm) & guard small-talk/closing
assert.equal(classifyQueryIntent('Cek stok bawang merah cabang Palembang'), 'check');
assert.equal(classifyQueryIntent('Tambah stok bawang merah 20 kg cabang Palembang'), 'crud');
assert.equal(classifyQueryIntent('Tambah cabang baru Makassar region Sulawesi'), 'crud');
assert.equal(classifyQueryIntent('Tambah produk baru Tomat Merah harga 15000'), 'crud');
assert.equal(classifyQueryIntent('Bagi rata stok beras ke semua cabang'), 'crud');
assert.equal(classifyQueryIntent('Tolak pembayaran ORD-PEND-201'), 'crud');
assert.equal(classifyQueryIntent('Cek riwayat mutasi stok cabang Palembang'), 'check');
assert.equal(classifyQueryIntent('Kasih ringkasan bisnis dan pembayaran pending'), 'check');
assert.equal(classifyQueryIntent('Buat draf pesanan cabai merah'), 'crud');
assert.equal(classifyQueryIntent('YA konfirmasi'), 'confirm');
assert.equal(classifyQueryIntent('YA ubah stok Cabai Rawit di Surabaya Timur menjadi 80 kg'), 'confirm');
assert.equal(classifyQueryIntent('Lanjutkan ubah stok Cabai Rawit'), 'confirm');
assert.equal(classifyQueryIntent('Batal'), 'confirm');

assert.equal(isPureSmallTalkOrClosing('Terima kasih ya'), true);
assert.equal(isPureSmallTalkOrClosing('Oke makasih banyak'), true);
assert.equal(isPureSmallTalkOrClosing('Halo selamat pagi'), true);
assert.equal(isPureSmallTalkOrClosing('Cek stok bawang merah'), false);
assert.equal(isPureSmallTalkOrClosing('Totalin aset cabang Palembang dan kirim link'), false);
assert.equal(isPureSmallTalkOrClosing('Estimasi penjualan yang paling laku mana'), false);
assert.equal(isPureSmallTalkOrClosing('Tambah cabang baru Medan'), false);
assert.equal(isPureSmallTalkOrClosing('Apakah ada pembayaran yang belum lunas'), false);
assert.equal(isPureSmallTalkOrClosing('Cek riwayat mutasi stok'), false);
assert.equal(isPureSmallTalkOrClosing('Kasih ringkasan hari ini'), false);
assert.equal(isPureSmallTalkOrClosing('Detail pesanan Bu Sari'), false);
assert.equal(isPureSmallTalkOrClosing('Saya mau beli bawang merah 10 kg di Jakarta'), false);
assert.equal(isPureSmallTalkOrClosing('YA konfirmasi'), false);

// 10. Test konfigurasi watchdog 3-tahap (berurutan & timeout > wait2 > wait1)
assert.ok(SERVER_WATCHDOG.wait1Ms > 0);
assert.ok(SERVER_WATCHDOG.wait2Ms > SERVER_WATCHDOG.wait1Ms);
assert.ok(SERVER_WATCHDOG.timeoutMs > SERVER_WATCHDOG.wait2Ms);
assert.equal(SERVER_WATCHDOG.maxConsecutiveFailures, 3);
assert.equal(SERVER_WATCHDOG.maxToolCallsPerTurn, 2);
assert.ok(SERVER_WATCHDOG.ackCooldownMs >= 8000);

console.log('✅ All oi-ai-bot smoke tests passed!');
