<?php

namespace App\Http\Controllers;

use App\Services\OiAgentService;
use App\Services\SttService;
use App\Support\PhoneNormalizer;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Throwable;

class VoiceCallController extends Controller
{
    public function __construct(
        private readonly OiAgentService $agentService,
        private readonly SttService $sttService
    ) {
    }

    public function index(Request $request)
    {
        $user = $request->user();

        return Inertia::render('VoiceCall/Index', [
            'user' => [
                'name' => $user->name,
                'role' => $user->role,
                'phone' => $user->phone ?: '6281234567890',
                'branch_name' => $user->branch?->name,
            ],
            'aiConfigured' => (string) config('oi_ai.deepseek_api_key', '') !== '',
            'sttConfigured' => $this->sttService->isConfigured(),
            'model' => config('oi_ai.deepseek_model', 'deepseek-chat'),
        ]);
    }

    /**
     * Endpoint 1 giliran percakapan Telepon AI (channel = 'voice').
     * Menggunakan otak OiAgentService & BusinessTools yang sama persis dengan WhatsApp!
     */
    public function turn(Request $request)
    {
        $data = $request->validate([
            'text' => ['required', 'string', 'max:1500'],
            'phone' => ['nullable', 'string', 'max:32'],
        ], [
            'text.required' => 'Teks ucapan tidak boleh kosong.',
        ]);

        $user = $request->user();
        $phone = PhoneNormalizer::normalize(($data['phone'] ?? null) ?: $user->phone) ?? '6281234567890';

        // Demi keamanan, admin cabang tidak bisa spoofing nomor owner di voice call
        if (!$user->isOwner()) {
            $phone = PhoneNormalizer::normalize($user->phone) ?? '6289900002222';
        }

        try {
            $res = $this->agentService->handleIncomingMessage(
                channel: 'voice',
                phone: $phone,
                text: $data['text'],
                pushName: $user->name,
                type: 'audio',
                transcript: $data['text']
            );

            // Rapikan markdown agar terdengar natural saat dibacakan TTS
            $spokenText = $this->stripForSpeech((string) ($res['reply_text'] ?? ''));

            return response()->json([
                'ok' => true,
                'reply_text' => $res['reply_text'],
                'spoken_text' => $spokenText,
                'mode' => $res['mode'],
                'actor' => $res['actor'],
                'latency_ms' => $res['latency_ms'],
            ]);
        } catch (Throwable $e) {
            return response()->json([
                'ok' => false,
                'message' => 'Maaf, sambungan AI sedang sibuk sebentar. Silakan ulangi ucapan Anda.',
            ], 500);
        }
    }

    /**
     * Endpoint opsional upload rekaman suara browser (fallback jika browser tidak punya SpeechRecognition).
     */
    public function transcribeBrowserAudio(Request $request)
    {
        $request->validate([
            'audio' => ['required', 'file', 'max:15360'],
        ]);

        try {
            $transcript = $this->sttService->transcribe($request->file('audio'));
            return response()->json(['ok' => true, 'transcript' => $transcript]);
        } catch (Throwable $e) {
            return response()->json(['ok' => false, 'message' => $e->getMessage()], 422);
        }
    }

    private function stripForSpeech(string $text): string
    {
        $clean = preg_replace('/https?:\/\/\S+/', 'tautan laporan sudah saya siapkan di layar', $text) ?? $text;
        $clean = str_replace(['*', '`', '_', '•', '⚠️', '✅', '📊', '📦', '👋', '🎙️'], ' ', $clean);
        $clean = preg_replace('/\s+/', ' ', $clean) ?? $clean;
        return trim($clean);
    }
}
