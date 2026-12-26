import { config } from './config.js';

async function request(path, { method = 'GET', body = null, timeoutMs = config.httpTimeoutMs } = {}) {
  const url = `${config.laravelApiUrl}${path}`;
  const headers = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'X-Internal-API-Key': config.internalApiKey,
  };

  const response = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeoutMs),
  });

  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text.slice(0, 300) };
  }

  if (!response.ok) {
    const err = new Error(`Laravel API ${response.status} on ${path}: ${json?.message || json?.raw || 'unknown error'}`);
    err.status = response.status;
    err.payload = json;
    throw err;
  }

  return json;
}

export const laravelClient = {
  sendIncoming(payload, options = {}) {
    return request('/api/internal/wa/incoming', {
      method: 'POST',
      body: payload,
      timeoutMs: options.timeoutMs ?? config.httpTimeoutMs,
    });
  },

  async sendIncomingAudio({ wa_message_id, phone, push_name, channel = 'whatsapp', buffer, mimetype = 'audio/ogg', filename = 'voicenote.ogg' }) {
    const url = `${config.laravelApiUrl}/api/internal/wa/incoming-audio`;
    const form = new FormData();
    form.append('wa_message_id', wa_message_id);
    form.append('phone', phone);
    form.append('channel', channel);
    if (push_name) form.append('push_name', push_name);
    form.append('audio', new Blob([buffer], { type: mimetype }), filename);

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'X-Internal-API-Key': config.internalApiKey,
      },
      body: form,
      signal: AbortSignal.timeout(config.httpTimeoutMs),
    });

    const text = await response.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { raw: text.slice(0, 300) };
    }

    if (!response.ok) {
      const err = new Error(`Laravel audio API ${response.status}: ${json?.message || json?.reply_text || json?.raw || 'unknown error'}`);
      err.status = response.status;
      err.payload = json;
      throw err;
    }

    return json;
  },

  reportStatus(payload) {
    return request('/api/internal/wa/status', {
      method: 'POST',
      body: payload,
      timeoutMs: 10000,
    });
  },

  fetchCommand() {
    return request('/api/internal/wa/command', {
      method: 'GET',
      timeoutMs: 10000,
    });
  },

  ackCommand(payload) {
    return request('/api/internal/wa/command/ack', {
      method: 'POST',
      body: payload,
      timeoutMs: 10000,
    });
  },
};
