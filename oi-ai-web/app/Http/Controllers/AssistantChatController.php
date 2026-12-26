<?php

namespace App\Http\Controllers;

use App\Models\Conversation;
use App\Services\OiAgentService;
use App\Support\PhoneNormalizer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Throwable;

class AssistantChatController extends Controller
{
    public function __construct(private readonly OiAgentService $agentService)
    {
    }

    private function historyCacheKey(int $userId): string
    {
        return "oi_assistant_history_u{$userId}";
    }

    /**
     * Ambil riwayat percakapan persisten milik akun yang sedang login (channel = 'web').
     * Menggunakan Laravel Cache (otomatis Redis jika CACHE_STORE=redis, atau cache lokal cepat).
     */
    public function history(Request $request): JsonResponse
    {
        $user = $request->user();
        $phone = PhoneNormalizer::normalize($user->phone) ?? ('628990000' . str_pad((string) $user->id, 4, '0', STR_PAD_LEFT));
        $cacheKey = $this->historyCacheKey((int) $user->id);

        if ($request->boolean('fresh')) {
            Cache::forget($cacheKey);
        }

        $messages = Cache::remember($cacheKey, now()->addMinutes(10), function () use ($phone) {
            $conversation = Conversation::query()
                ->where('channel', 'web')
                ->where('phone', $phone)
                ->with(['messages' => fn ($q) => $q->latest('id')->limit(30)])
                ->first();

            return $conversation
                ? $conversation->messages->reverse()->values()->map(function ($m) {
                    $localTime = $m->created_at?->copy()->timezone('Asia/Jakarta');

                    return [
                        'id' => $m->id,
                        'role' => $m->direction === 'in' ? 'user' : 'bot',
                        'text' => (string) $m->content,
                        'status' => $m->status,
                        'created_at' => $localTime ? ($localTime->format('H:i') . ' WIB') : '',
                        'date_label' => !$localTime
                            ? ''
                            : ($localTime->isToday()
                                ? 'Hari ini'
                                : ($localTime->isYesterday() ? 'Kemarin' : $localTime->format('d M'))),
                    ];
                })->all()
                : [];
        });

        $apiKey = (string) config('oi_ai.deepseek_api_key', '');
        $aiConfigured = $apiKey !== '' && !str_contains($apiKey, 'ganti-dengan');

        return response()->json([
            'ok' => true,
            'ai_configured' => $aiConfigured,
            'model' => config('oi_ai.deepseek_model', 'deepseek-chat'),
            'cache_driver' => config('cache.default'),
            'role' => $user->role,
            'branch_name' => $user->branch?->name,
            'messages' => $messages,
        ]);
    }

    /**
     * Kirim pesan bantuan ke DeepSeek AI (OiAgentService dengan seluruh tool & RBAC asli).
     */
    public function send(Request $request): JsonResponse
    {
        $data = $request->validate([
            'text' => ['required', 'string', 'min:1', 'max:2000'],
        ], [
            'text.required' => 'Tulis pertanyaan terlebih dahulu.',
            'text.max' => 'Pesan maksimal 2.000 karakter.',
        ]);

        $user = $request->user();
        $phone = PhoneNormalizer::normalize($user->phone) ?? ('628990000' . str_pad((string) $user->id, 4, '0', STR_PAD_LEFT));

        try {
            $res = $this->agentService->handleIncomingMessage(
                channel: 'web',
                phone: $phone,
                text: trim($data['text']),
                pushName: $user->name
            );

            Cache::forget($this->historyCacheKey((int) $user->id));

            return response()->json([
                'ok' => true,
                'reply_text' => $res['reply_text'],
                'wa_report_message' => $res['wa_report_message'] ?? null,
                'mode' => $res['mode'],
                'actor' => $res['actor'],
                'latency_ms' => $res['latency_ms'],
                'created_at' => now()->timezone('Asia/Jakarta')->format('H:i') . ' WIB',
                'date_label' => 'Hari ini',
            ]);
        } catch (Throwable $e) {
            return response()->json([
                'ok' => false,
                'message' => 'Asisten Oi AI sedang sibuk sebentar. Coba kirim ulang pertanyaanmu ya.',
            ], 500);
        }
    }
}
