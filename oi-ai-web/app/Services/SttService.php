<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class SttService
{
    private const ALLOWED_MIMES = [
        'audio/ogg',
        'application/ogg',
        'audio/opus',
        'audio/mpeg',
        'audio/mp3',
        'audio/mp4',
        'audio/m4a',
        'audio/x-m4a',
        'audio/wav',
        'audio/x-wav',
        'audio/webm',
        'video/webm',
        'video/ogg',
        'application/octet-stream', // Fallback container untuk beberapa file Opus WA
    ];

    public function isConfigured(): bool
    {
        $key = (string) config('oi_ai.stt.api_key', '');
        return $key !== '' && !str_contains($key, 'ganti-dengan');
    }

    /**
     * Transkripsi file audio / voice note menggunakan endpoint Whisper OpenAI-compatible
     * (mendukung Groq whisper-large-v3-turbo maupun OpenAI whisper-1).
     */
    public function transcribe(UploadedFile $audio): string
    {
        if (!$this->isConfigured()) {
            throw new RuntimeException('STT_API_KEY belum dikonfigurasi di .env (bisa pakai Groq Whisper gratis atau OpenAI Whisper).');
        }

        $maxBytes = (int) config('oi_ai.stt.max_kb', 15360) * 1024;
        if ($audio->getSize() <= 0 || $audio->getSize() > $maxBytes) {
            throw new RuntimeException('Ukuran audio tidak valid atau melebihi batas maksimal 15 MB.');
        }

        // Verifikasi binary MIME menggunakan finfo_file
        $realPath = $audio->getRealPath();
        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        $detectedMime = $finfo ? (string) finfo_file($finfo, $realPath) : '';
        if ($finfo) {
            finfo_close($finfo);
        }

        if (!in_array($detectedMime, self::ALLOWED_MIMES, true)) {
            throw new RuntimeException("Format audio tidak didukung ({$detectedMime}).");
        }

        $ext = strtolower($audio->getClientOriginalExtension() ?: 'ogg');
        if (!in_array($ext, ['ogg', 'opus', 'mp3', 'm4a', 'wav', 'webm', 'mp4', 'oga'], true)) {
            $ext = 'ogg';
        }

        $baseUrl = rtrim((string) config('oi_ai.stt.base_url', 'https://api.groq.com/openai/v1'), '/');
        $apiKey = (string) config('oi_ai.stt.api_key');
        $model = (string) config('oi_ai.stt.model', 'whisper-large-v3-turbo');
        $language = (string) config('oi_ai.stt.language', 'id');

        // Beri kosakata nama cabang & produk ke Whisper agar nama kota/barang akurat (mis. Palembang, Bawang Merah)
        $branchNames = \App\Models\Branch::where('is_active', true)->limit(20)->pluck('name')->implode(', ');
        $productNames = \App\Models\Product::where('is_active', true)->limit(20)->pluck('name')->implode(', ');
        $vocabPrompt = trim("Oi AI. Cabang: {$branchNames}. Produk: {$productNames}.");

        $response = Http::withToken($apiKey)
            ->timeout(45)
            ->acceptJson()
            ->attach('file', file_get_contents($realPath), "voicenote.{$ext}")
            ->post("{$baseUrl}/audio/transcriptions", [
                'model' => $model,
                'language' => $language,
                'prompt' => mb_substr($vocabPrompt, 0, 500),
                'response_format' => 'json',
            ]);

        if (!$response->successful()) {
            throw new RuntimeException('Gagal transkripsi suara (' . $response->status() . ').');
        }

        $text = trim((string) ($response->json('text') ?? ''));
        if ($text === '') {
            throw new RuntimeException('Suara terlalu pelan atau tidak terdeteksi kata-kata yang jelas.');
        }

        return $text;
    }
}
