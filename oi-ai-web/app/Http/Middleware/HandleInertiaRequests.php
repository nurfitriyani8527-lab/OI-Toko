<?php

namespace App\Http\Middleware;

use App\Models\ApprovalRequest;
use App\Models\Order;
use App\Models\WaSession;
use App\Services\AppSettingService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    protected $rootView = 'app';

    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    public function share(Request $request): array
    {
        $user = $request->user()?->loadMissing('branch:id,code,name,region');
        $pendingApprovals = 0;
        $awaitingVerification = 0;
        $waOnline = false;
        $waStatus = 'offline';
        $unreadChats = 0;

        $branding = [
            'app_name' => 'Oi AI',
            'app_tagline' => 'Asisten AI WhatsApp Multi-Cabang',
            'logo_url' => null,
        ];

        try {
            $branding = app(AppSettingService::class)->branding();
        } catch (\Throwable) {
            // Aman sebelum tabel app_settings dimigrasi
        }

        if ($user) {
            try {
                $pendingApprovals = ApprovalRequest::where('status', 'pending')
                    ->where(function ($q) {
                        $q->whereNull('expires_at')->orWhere('expires_at', '>', now());
                    })
                    ->count();

                if (Schema::hasTable('orders')) {
                    $awaitingVerification = Order::where('status', 'awaiting_verification')
                        ->when($user->isBranchAdmin() && $user->branch_id, fn ($q) => $q->where('branch_id', $user->branch_id))
                        ->count();
                }

                $session = WaSession::where('instance_key', 'primary')->first();
                if ($session) {
                    $seenRecently = $session->last_seen_at && $session->last_seen_at->gt(now()->subSeconds(45));
                    $waStatus = $seenRecently ? $session->status : 'offline';
                    $waOnline = $seenRecently && $session->status === 'connected';
                }
                $unreadChats = \App\Models\Conversation::where('last_active_at', '>=', now()->subDay())->count();
            } catch (\Throwable) {
                // Safe before migrations complete
            }
        }

        return [
            ...parent::share($request),
            'branding' => $branding,
            'auth' => [
                'user' => $user ? [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'phone' => $user->phone,
                    'role' => $user->role,
                    'branch_id' => $user->branch_id,
                    'branch' => $user->branch ? [
                        'id' => $user->branch->id,
                        'code' => $user->branch->code,
                        'name' => $user->branch->name,
                        'region' => $user->branch->region,
                    ] : null,
                ] : null,
            ],
            'navBadges' => [
                'pendingApprovals' => $pendingApprovals,
                'awaitingVerification' => $awaitingVerification,
                'activeChats' => $unreadChats,
                'waOnline' => $waOnline,
                'waStatus' => $waStatus,
                'aiConfigured' => (string) config('oi_ai.deepseek_api_key', '') !== '',
            ],
            'flash' => [
                'success' => fn () => $request->session()->get('success'),
                'error' => fn () => $request->session()->get('error'),
            ],
        ];
    }
}
