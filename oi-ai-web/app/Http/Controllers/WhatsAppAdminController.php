<?php

namespace App\Http\Controllers;

use App\Models\Conversation;
use App\Models\WaSession;
use App\Services\OiAgentService;
use App\Support\PhoneNormalizer;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Throwable;

class WhatsAppAdminController extends Controller
{
    public function __construct(private readonly OiAgentService $agentService)
    {
    }

    public function index()
    {
        $session = WaSession::primary();
        $conversations = Conversation::query()
            ->with(['messages' => fn ($q) => $q->latest('id')->limit(20)])
            ->orderByDesc('last_active_at')
            ->limit(15)
            ->get()
            ->map(fn ($c) => [
                'id' => $c->id,
                'channel' => $c->channel,
                'phone' => $c->phone,
                'last_active_at' => $c->last_active_at?->toIso8601String(),
                'messages' => $c->messages->reverse()->values()->map(fn ($m) => [
                    'id' => $m->id,
                    'direction' => $m->direction,
                    'content' => $m->content,
                    'status' => $m->status,
                    'created_at' => $m->created_at?->format('H:i'),
                ])->all(),
            ])->all();

        return Inertia::render('WhatsApp/Index', [
            'session' => $this->formatSession($session),
            'conversations' => $conversations,
            'aiConfigured' => (string) config('oi_ai.deepseek_api_key', '') !== '',
            'model' => config('oi_ai.deepseek_model', 'deepseek-chat'),
        ]);
    }

    public function state()
    {
        $session = WaSession::primary();
        return response()->json(['session' => $this->formatSession($session)]);
    }

    public function sendCommand(Request $request)
    {
        $data = $request->validate([
            'command' => ['required', 'string', 'in:request_pairing,request_qr,reconnect,logout'],
            'phone' => ['nullable', 'string', 'max:32'],
        ]);

        $payload = [];
        if ($data['command'] === 'request_pairing') {
            $normalized = PhoneNormalizer::normalize($data['phone'] ?? null);
            if (!$normalized) {
                return back()->withErrors(['phone' => 'Masukkan nomor WhatsApp yang valid (contoh: 081234567890 atau 6281234567890).']);
            }
            $payload['phone'] = $normalized;
        }

        $session = WaSession::primary();
        $session->update([
            'pending_command_id' => (string) Str::uuid(),
            'pending_command' => $data['command'],
            'command_payload' => $payload,
            'last_command_result' => 'Menunggu eksekusi oleh oi-ai-bot...',
            'pairing_code' => $data['command'] === 'request_pairing' ? null : $session->pairing_code,
            'qr_code' => $data['command'] === 'request_qr' ? null : $session->qr_code,
        ]);

        return back()->with('success', 'Perintah dikirim ke WhatsApp Gateway. Tunggu 3–5 detik...');
    }

    public function simulate(Request $request)
    {
        $data = $request->validate([
            'phone' => ['nullable', 'string', 'max:32'],
            'text' => ['required', 'string', 'max:2000'],
        ], [
            'text.required' => 'Pesan uji tidak boleh kosong.',
        ]);

        $phone = PhoneNormalizer::normalize($data['phone'] ?: $request->user()->phone) ?? '6289900001111';

        try {
            $res = $this->agentService->handleIncomingMessage(
                channel: 'web',
                phone: $phone,
                text: $data['text'],
                pushName: $request->user()->name
            );

            return response()->json([
                'ok' => true,
                'reply_text' => $res['reply_text'],
                'mode' => $res['mode'],
                'actor' => $res['actor'],
                'latency_ms' => $res['latency_ms'],
            ]);
        } catch (Throwable $e) {
            return response()->json([
                'ok' => false,
                'message' => 'Gagal memproses pesan simulasi: ' . mb_substr($e->getMessage(), 0, 200),
            ], 500);
        }
    }

    private function formatSession(WaSession $s): array
    {
        $seenRecently = $s->last_seen_at && $s->last_seen_at->gt(now()->subSeconds(45));
        return [
            'status' => $seenRecently ? $s->status : 'offline',
            'bot_reachable' => $seenRecently,
            'connected_phone' => $s->connected_phone,
            'qr_code' => $seenRecently ? $s->qr_code : null,
            'pairing_code' => $seenRecently ? $s->pairing_code : null,
            'pending_command' => $s->pending_command,
            'last_command_result' => $s->last_command_result,
            'last_error' => $s->last_error,
            'bot_version' => $s->bot_version,
            'last_seen_at' => $s->last_seen_at?->toIso8601String(),
        ];
    }
}
