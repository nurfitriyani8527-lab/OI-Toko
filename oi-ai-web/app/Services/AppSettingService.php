<?php

namespace App\Services;

use App\Models\AppSetting;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;

class AppSettingService
{
    public const DEFAULTS = [
        'app_name' => 'Oi AI',
        'app_tagline' => 'Asisten AI WhatsApp Multi-Cabang',
        'logo_path' => '',
        'payment_qris_path' => '',
        'payment_bank_name' => '',
        'payment_bank_account' => '',
        'payment_bank_holder' => '',
        'payment_instructions' => 'Transfer sesuai nominal tagihan atau scan QRIS, lalu unggah foto bukti pembayaran di halaman ini agar segera di-ACC oleh Pemilik.',
    ];

    public function getAll(): array
    {
        $values = self::DEFAULTS;
        try {
            if (!Schema::hasTable('app_settings')) {
                return $values;
            }
            $rows = AppSetting::query()->pluck('value', 'key')->all();
            foreach ($rows as $key => $val) {
                if (array_key_exists($key, $values) && $val !== null) {
                    $values[$key] = (string) $val;
                }
            }
        } catch (\Throwable) {
            return $values;
        }
        return $values;
    }

    public function get(string $key, string $default = ''): string
    {
        $all = $this->getAll();
        return $all[$key] ?? $default;
    }

    public function setMany(array $pairs): array
    {
        foreach ($pairs as $key => $val) {
            if (!array_key_exists($key, self::DEFAULTS)) {
                continue;
            }
            AppSetting::updateOrCreate(
                ['key' => $key],
                ['value' => trim((string) ($val ?? ''))]
            );
        }
        return $this->getAll();
    }

    public function branding(): array
    {
        $all = $this->getAll();
        $logoPath = $all['logo_path'] ?: null;
        $logoUrl = ($logoPath && Storage::disk('public')->exists($logoPath))
            ? Storage::disk('public')->url($logoPath)
            : null;

        return [
            'app_name' => $all['app_name'] !== '' ? $all['app_name'] : self::DEFAULTS['app_name'],
            'app_tagline' => $all['app_tagline'] !== '' ? $all['app_tagline'] : self::DEFAULTS['app_tagline'],
            'logo_url' => $logoUrl,
        ];
    }

    public function paymentInfo(): array
    {
        $all = $this->getAll();
        $qrisPath = $all['payment_qris_path'] ?: null;
        $qrisUrl = ($qrisPath && Storage::disk('public')->exists($qrisPath))
            ? Storage::disk('public')->url($qrisPath)
            : null;

        return [
            'qris_url' => $qrisUrl,
            'bank_name' => $all['payment_bank_name'],
            'bank_account' => $all['payment_bank_account'],
            'bank_holder' => $all['payment_bank_holder'],
            'instructions' => $all['payment_instructions'] !== ''
                ? $all['payment_instructions']
                : self::DEFAULTS['payment_instructions'],
            'has_bank' => $all['payment_bank_name'] !== '' && $all['payment_bank_account'] !== '',
            'has_qris' => $qrisUrl !== null,
        ];
    }
}
