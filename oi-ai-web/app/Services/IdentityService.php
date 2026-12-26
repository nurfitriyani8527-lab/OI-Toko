<?php

namespace App\Services;

use App\Models\Customer;
use App\Models\User;
use App\Support\PhoneNormalizer;

class IdentityService
{
    /**
     * Resolve identitas & hak akses selalu langsung dari database (tanpa cache role).
     * Prioritas: tabel `users` (diatur Owner lewat System Settings) -> auto-register `customers` sebagai `customer`.
     */
    public function resolveActorByPhone(string $rawPhone, ?string $pushName = null): array
    {
        $phone = PhoneNormalizer::normalize($rawPhone);
        if (!$phone) {
            throw new \InvalidArgumentException('Format nomor WhatsApp tidak valid.');
        }

        $displayName = trim((string) $pushName) !== '' ? mb_substr(trim($pushName), 0, 120) : 'Pelanggan WA ' . substr($phone, -4);

        // Prioritas 1: Cek akun dashboard (owner / branch_admin) yang nomornya diset di Web Settings
        $staffUser = User::query()
            ->with('branch:id,code,name,region')
            ->where('phone', $phone)
            ->where('is_active', true)
            ->first();

        $customer = Customer::firstOrCreate(
            ['phone' => $phone],
            [
                'name' => $staffUser ? $staffUser->name : $displayName,
                'role' => $staffUser ? $staffUser->role : 'customer',
                'branch_id' => $staffUser?->branch_id,
            ]
        );

        if ($staffUser) {
            // Sinkronkan identitas tampilan pada record customer
            if ($customer->role !== $staffUser->role || $customer->branch_id !== $staffUser->branch_id) {
                $customer->update([
                    'name' => $staffUser->name,
                    'role' => $staffUser->role,
                    'branch_id' => $staffUser->branch_id,
                ]);
            }

            return [
                'phone' => $phone,
                'name' => $staffUser->name,
                'role' => $staffUser->role,
                'branch_id' => $staffUser->branch_id,
                'branch_name' => $staffUser->branch?->name,
                'user_id' => $staffUser->id,
                'customer_id' => $customer->id,
                'customer' => $customer,
                'user' => $staffUser,
            ];
        }

        // Jika sebelumnya staff lalu dinonaktifkan/dicabut dari users, kembalikan ke customer
        if ($customer->role !== 'customer' && !User::where('phone', $phone)->where('is_active', true)->exists()) {
            $customer->update(['role' => 'customer', 'branch_id' => null]);
        }

        return [
            'phone' => $phone,
            'name' => $customer->name,
            'role' => 'customer',
            'branch_id' => null,
            'branch_name' => null,
            'user_id' => null,
            'customer_id' => $customer->id,
            'customer' => $customer,
            'user' => null,
        ];
    }
}
