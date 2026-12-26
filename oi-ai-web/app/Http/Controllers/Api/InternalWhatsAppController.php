<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\WaSession;
use App\Services\OiAgentService;
use App\Services\SttService;
use App\Support\PhoneNormalizer;
use Illuminate\Http\Request;
use Throwable;

class InternalWhatsAppController extends Controller
{
    public function __construct(
        private readonly OiAgentService $agentService,
        private readonly SttService $sttService
    ) {
    }

    public function incoming(Request $request)
    {
        $data = $request->validate([
            'wa_message_id' => ['required', 'string', 'max:128'],
            'phone' => ['required', 'string', 'max:32'],
            'push_name' => ['nullable', 'string', 'max:120'],
            'channel' => ['nullable', 'string', 'in:whatsapp,voice'],
            'type' => ['nullable', 'string', 'in:text,image,audio'],
            'text' => ['required', 'string', 'max:4000'],
        ]);

        try {
            $result = $this->agentService->handleIncomingMessage(
                channel: $data['channel'] ?? 'whatsapp',
                phone: $data['phone'],
                text: $data['text'],
                waMessageId: $data['wa_message_id'],
                pushName: $data['push_name'] ?? null,
                type: $data['type'] ?? 'text'
            );

            return response()->json($result);
        } catch (Throwable $e) {
            return response()->json([
                'ignored' => false,
                'message' => 'Gagal memproses pesan di AI Agent.',
                'reply_text' => 'Maaf, permintaan gagal diproses sementara. Silakan coba lagi sebentar.',
            ], 500);
        }
    }

    public function incomingAudio(Request $request)
    {
        $data = $request->validate([
            'wa_message_id' => ['required', 'string', 'max:128'],
            'phone' => ['required', 'string', 'max:32'],
            'push_name' => ['nullable', 'string', 'max:120'],
            'channel' => ['nullable', 'string', 'in:whatsapp,voice'],
            'audio' => ['required', 'file', 'max:15360'],
        ]);

        if (!$this->sttService->isConfigured()) {
            return response()->json([
                'ignored' => false,
                'stt_configured' => false,
                'reply_text' => '🎙️ Voice note diterima! Untuk mengaktifkan transkripsi suara otomatis, isi `STT_API_KEY` (Groq Whisper gratis atau OpenAI Whisper) di file `.env` server Oi AI. Untuk sementara silakan kirim pesan teks atau coba menu Telepon AI di dashboard web.',
            ]);
        }

        try {
            $transcript = $this->sttService->transcribe($request->file('audio'));
            $channel = $data['channel'] ?? 'whatsapp';

            $result = $this->agentService->handleIncomingMessage(
                channel: $channel,
                phone: $data['phone'],
                text: $transcript,
                waMessageId: $data['wa_message_id'],
                pushName: $data['push_name'] ?? null,
                type: 'audio',
                transcript: $transcript
            );

            if (!empty($result['ignored'])) {
                return response()->json($result);
            }

            $result['transcript'] = $transcript;
            if ($channel !== 'voice') {
                $result['reply_text'] = "🎙️ *Transkrip:* \"{$transcript}\"\n\n" . $result['reply_text'];
            }
            return response()->json($result);
        } catch (Throwable $e) {
            return response()->json([
                'ignored' => false,
                'message' => $e->getMessage(),
                'reply_text' => 'Maaf, voice note belum berhasil diproses: ' . $e->getMessage(),
            ], 422);
        }
    }

    public function updateStatus(Request $request)
    {
        $data = $request->validate([
            'status' => ['required', 'string', 'in:initializing,connecting,waiting_qr,waiting_pairing,connected,reconnecting,disconnected,offline'],
            'connected_phone' => ['nullable', 'string', 'max:32'],
            'qr_code' => ['nullable', 'string', 'max:20000'],
            'pairing_code' => ['nullable', 'string', 'max:24'],
            'last_error' => ['nullable', 'string', 'max:1000'],
            'bot_version' => ['nullable', 'string', 'max:24'],
        ]);

        $session = WaSession::primary();
        $isConnected = $data['status'] === 'connected';

        $session->update([
            'status' => $data['status'],
            'connected_phone' => PhoneNormalizer::normalize($data['connected_phone'] ?? null) ?? ($isConnected ? $session->connected_phone : null),
            'qr_code' => $isConnected ? null : ($data['qr_code'] ?? $session->qr_code),
            'pairing_code' => $isConnected ? null : ($data['pairing_code'] ?? $session->pairing_code),
            'last_error' => $data['last_error'] ?? null,
            'bot_version' => $data['bot_version'] ?? $session->bot_version,
            'last_seen_at' => now(),
        ]);

        return response()->json(['ok' => true, 'status' => $session->status]);
    }

    public function getCommand()
    {
        $session = WaSession::primary();
        $session->update(['last_seen_at' => now()]);

        if (!$session->pending_command) {
            return response()->json(['command' => null]);
        }

        return response()->json([
            'id' => $session->pending_command_id,
            'command' => $session->pending_command,
            'payload' => $session->command_payload ?? [],
        ]);
    }

    public function ackCommand(Request $request)
    {
        $data = $request->validate([
            'command_id' => ['nullable', 'string', 'max:64'],
            'status' => ['required', 'string', 'in:done,failed'],
            'result_message' => ['nullable', 'string', 'max:255'],
        ]);

        $session = WaSession::primary();
        if (!$data['command_id'] || $session->pending_command_id === $data['command_id']) {
            $session->update([
                'pending_command_id' => null,
                'pending_command' => null,
                'command_payload' => null,
                'last_command_result' => $data['result_message'] ?? $data['status'],
                'last_seen_at' => now(),
            ]);
        }

        return response()->json(['ok' => true]);
    }
}
