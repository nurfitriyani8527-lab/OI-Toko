/**
 * Normalisasi nomor WhatsApp ke format digit internasional (Indonesia default 628...).
 * Contoh: "+62 812-3456-7890" -> "6281234567890", "081234567890" -> "6281234567890"
 */
export function normalizePhone(raw) {
  if (!raw || typeof raw !== 'string') return null;

  // Strip JID suffix such as @s.whatsapp.net or :12@s.whatsapp.net
  const withoutDomain = raw.split('@')[0].split(':')[0];
  let digits = withoutDomain.replace(/\D/g, '');
  if (!digits) return null;

  if (digits.startsWith('0')) {
    digits = '62' + digits.slice(1);
  } else if (digits.startsWith('8')) {
    digits = '62' + digits;
  }

  if (!/^[1-9][0-9]{8,14}$/.test(digits)) {
    return null;
  }

  return digits;
}

/**
 * Format 8-character Baileys pairing code menjadi "XXXX-XXXX" agar mudah dibaca di Admin Web.
 */
export function formatPairingCode(code) {
  if (!code) return null;
  const clean = String(code).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (clean.length === 8) {
    return `${clean.slice(0, 4)}-${clean.slice(4)}`;
  }
  return clean;
}

/**
 * Resolve nomor pengirim dari pesan Baileys modern (mendukung @s.whatsapp.net & @lid).
 */
export async function resolveSenderPhone(sock, msg) {
  const key = msg?.key || {};
  const remoteJid = key.remoteJid || '';

  // Abaikan grup, status broadcast, dan channel newsletter
  if (
    !remoteJid ||
    remoteJid.endsWith('@g.us') ||
    remoteJid === 'status@broadcast' ||
    remoteJid.endsWith('@newsletter')
  ) {
    return null;
  }

  const candidates = [
    key.remoteJidAlt,
    key.senderPn,
    key.participantPn,
    !remoteJid.endsWith('@lid') ? remoteJid : null,
  ].filter(Boolean);

  for (const candidate of candidates) {
    const normalized = normalizePhone(candidate);
    if (normalized) return normalized;
  }

  // Fallback resolusi LID -> PN via Baileys signalRepository (v6/v7)
  if (remoteJid.endsWith('@lid') && sock?.signalRepository?.lidMapping?.getPNForLID) {
    try {
      const pnJid = await sock.signalRepository.lidMapping.getPNForLID(remoteJid);
      const normalized = normalizePhone(pnJid);
      if (normalized) return normalized;
    } catch {
      // Abaikan jika mapping belum tersedia
    }
  }

  return null;
}

/**
 * Ekstrak teks & jenis pesan dari objek WAMessage Baileys.
 */
export function extractMessageContent(msg) {
  const m = msg?.message;
  if (!m) return null;

  // Unwrap ephemeral / viewOnce wrappers
  const inner =
    m.ephemeralMessage?.message ||
    m.viewOnceMessage?.message ||
    m.viewOnceMessageV2?.message ||
    m.documentWithCaptionMessage?.message ||
    m;

  if (inner.conversation) {
    return { type: 'text', text: inner.conversation.trim() };
  }
  if (inner.extendedTextMessage?.text) {
    return { type: 'text', text: inner.extendedTextMessage.text.trim() };
  }
  if (inner.buttonsResponseMessage?.selectedDisplayText) {
    return { type: 'text', text: inner.buttonsResponseMessage.selectedDisplayText.trim() };
  }
  if (inner.listResponseMessage?.title) {
    return { type: 'text', text: inner.listResponseMessage.title.trim() };
  }
  if (inner.imageMessage?.caption) {
    return { type: 'image', text: inner.imageMessage.caption.trim() };
  }
  if (inner.audioMessage) {
    return { type: 'audio', text: '' };
  }
  return null;
}
