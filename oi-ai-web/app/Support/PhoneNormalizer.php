<?php

namespace App\Support;

class PhoneNormalizer
{
    public static function normalize(?string $raw): ?string
    {
        if ($raw === null || trim($raw) === '') {
            return null;
        }

        $withoutDomain = explode(':', explode('@', trim($raw))[0])[0];
        $digits = preg_replace('/\D+/', '', $withoutDomain);

        if ($digits === null || $digits === '') {
            return null;
        }

        if (str_starts_with($digits, '0')) {
            $digits = '62' . substr($digits, 1);
        } elseif (str_starts_with($digits, '8')) {
            $digits = '62' . $digits;
        }

        if (!preg_match('/^[1-9][0-9]{8,14}$/', $digits)) {
            return null;
        }

        return $digits;
    }

    public static function formatDisplay(?string $phone): string
    {
        $normalized = self::normalize($phone);
        if (!$normalized) {
            return '-';
        }
        return '+' . $normalized;
    }
}
