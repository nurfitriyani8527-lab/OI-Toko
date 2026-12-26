<?php

namespace App\Http\Controllers;

use App\Models\Order;
use App\Services\OrderPaymentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use RuntimeException;

class OrderAdminController extends Controller
{
    public function __construct(private readonly OrderPaymentService $paymentService)
    {
    }

    private function cacheVersion(): int
    {
        return (int) Cache::get('oi_orders_cache_ver', 1);
    }

    private function bumpCacheVersion(): void
    {
        $next = $this->cacheVersion() + 1;
        Cache::put('oi_orders_cache_ver', $next, now()->addDays(7));
        Cache::forget('oi_dash_overview_ball');
    }

    private function serializeOrder(Order $o): array
    {
        return [
            'id' => $o->id,
            'invoice_code' => $o->invoice_code ?: $o->order_code,
            'status' => $o->status,
            'status_label' => $this->paymentService->statusLabel($o->status),
            'payment_method' => $o->payment_method,
            'has_proof' => (bool) $o->payment_proof_path,
            'proof_url' => $o->payment_proof_path ? url("/orders/{$o->id}/proof") : null,
            'payment_proof_note' => $o->payment_proof_note,
            'payment_uploaded_at' => $o->payment_uploaded_at?->toIso8601String(),
            'verified_at' => $o->verified_at?->toIso8601String(),
            'verified_by_name' => $o->verifier?->name,
            'rejection_reason' => $o->rejection_reason,
            'total' => round((float) $o->total, 2),
            'notes' => $o->notes,
            'created_at' => $o->created_at?->toIso8601String(),
            'customer' => [
                'name' => $o->customer?->name ?? 'Pelanggan',
                'phone' => $o->customer?->phone ?? '-',
            ],
            'branch' => [
                'name' => $o->branch?->name ?? '-',
                'city' => $o->branch?->city ?? '-',
                'region' => $o->branch?->region ?? '-',
            ],
            'items' => $o->items->map(fn ($item) => [
                'product_name' => $item->product?->name ?? 'Produk',
                'unit' => $item->product?->unit ?? 'unit',
                'quantity' => round((float) $item->quantity, 2),
                'subtotal' => round((float) $item->subtotal, 2),
            ])->values()->all(),
        ];
    }

    public function index(Request $request)
    {
        $user = $request->user();
        $status = (string) $request->query('status', 'all');
        $search = trim((string) $request->query('q', ''));
        $page = max(1, (int) $request->query('page', 1));

        $allowedStatuses = ['all', 'awaiting_verification', 'awaiting_payment', 'pending_approval', 'completed', 'rejected'];
        if (!in_array($status, $allowedStatuses, true)) {
            $status = 'all';
        }

        if ($request->boolean('fresh')) {
            $this->bumpCacheVersion();
        }

        $branchScope = $user->isBranchAdmin() && $user->branch_id ? (int) $user->branch_id : 0;
        $ver = $this->cacheVersion();

        // Cache ringkasan counts + total nominal Rp (otomatis Redis jika CACHE_STORE=redis)
        $summaryKey = "oi_orders_summary_v{$ver}_b{$branchScope}";
        $summary = Cache::remember($summaryKey, now()->addSeconds(45), function () use ($branchScope) {
            $rows = Order::query()
                ->when($branchScope > 0, fn ($q) => $q->where('branch_id', $branchScope))
                ->selectRaw('status, COUNT(*) as cnt, COALESCE(SUM(total), 0) as sum_total')
                ->groupBy('status')
                ->get()
                ->keyBy('status');

            $getCnt = fn (array $statuses) => collect($statuses)->sum(fn ($s) => (int) ($rows[$s]->cnt ?? 0));
            $getSum = fn (array $statuses) => round((float) collect($statuses)->sum(fn ($s) => (float) ($rows[$s]->sum_total ?? 0)), 2);

            $allStatuses = $rows->keys()->all();

            return [
                'counts' => [
                    'all' => $getCnt($allStatuses),
                    'awaiting_verification' => $getCnt(['awaiting_verification', 'pending_approval']),
                    'awaiting_payment' => $getCnt(['awaiting_payment']),
                    'completed' => $getCnt(['completed', 'approved']),
                    'rejected' => $getCnt(['rejected']),
                ],
                'totals' => [
                    'all' => $getSum($allStatuses),
                    'awaiting_verification' => $getSum(['awaiting_verification', 'pending_approval']),
                    'awaiting_payment' => $getSum(['awaiting_payment']),
                    'completed' => $getSum(['completed', 'approved']),
                    'rejected' => $getSum(['rejected']),
                ],
            ];
        });

        $listKey = "oi_orders_list_v{$ver}_b{$branchScope}_s{$status}_p{$page}_q" . md5(mb_strtolower($search));
        $orders = Cache::remember($listKey, now()->addSeconds(30), function () use ($branchScope, $status, $search) {
            return Order::query()
                ->when($branchScope > 0, fn ($q) => $q->where('branch_id', $branchScope))
                ->with(['customer:id,name,phone', 'branch:id,name,city,region', 'items.product:id,name,unit', 'verifier:id,name'])
                ->when($status !== 'all', function ($q) use ($status) {
                    if ($status === 'completed') {
                        $q->whereIn('status', ['completed', 'approved']);
                    } elseif ($status === 'awaiting_verification') {
                        $q->whereIn('status', ['awaiting_verification', 'pending_approval']);
                    } else {
                        $q->where('status', $status);
                    }
                })
                ->when($search !== '', function ($q) use ($search) {
                    $q->where(function ($sub) use ($search) {
                        $sub->where('invoice_code', 'like', "%{$search}%")
                            ->orWhere('order_code', 'like', "%{$search}%")
                            ->orWhereHas('customer', fn ($c) => $c->where('name', 'like', "%{$search}%")->orWhere('phone', 'like', "%{$search}%"));
                    });
                })
                ->latest('id')
                ->paginate(20)
                ->withQueryString()
                ->through(fn (Order $o) => $this->serializeOrder($o))
                ->toArray();
        });

        return Inertia::render('Orders/Index', [
            'orders' => $orders,
            'counts' => $summary['counts'],
            'totals' => $summary['totals'],
            'cacheDriver' => config('cache.default'),
            'filters' => [
                'status' => $status,
                'q' => $search,
            ],
        ]);
    }

    /**
     * Endpoint pencarian cepat JSON untuk Spotlight Search (debounced + cached, RBAC cabang terjaga).
     */
    public function search(Request $request): JsonResponse
    {
        $user = $request->user();
        $q = trim((string) $request->query('q', ''));
        $branchScope = $user->isBranchAdmin() && $user->branch_id ? (int) $user->branch_id : 0;
        $ver = $this->cacheVersion();

        $cacheKey = "oi_orders_spot_v{$ver}_b{$branchScope}_q" . md5(mb_strtolower($q));
        $results = Cache::remember($cacheKey, now()->addSeconds(30), function () use ($branchScope, $q) {
            return Order::query()
                ->when($branchScope > 0, fn ($query) => $query->where('branch_id', $branchScope))
                ->with(['customer:id,name,phone', 'branch:id,name,city,region', 'items.product:id,name,unit', 'verifier:id,name'])
                ->when($q !== '', function ($query) use ($q) {
                    $query->where(function ($sub) use ($q) {
                        $sub->where('invoice_code', 'like', "%{$q}%")
                            ->orWhere('order_code', 'like', "%{$q}%")
                            ->orWhereHas('customer', fn ($c) => $c->where('name', 'like', "%{$q}%")->orWhere('phone', 'like', "%{$q}%"));
                    });
                })
                ->latest('id')
                ->limit(10)
                ->get()
                ->map(fn (Order $o) => $this->serializeOrder($o))
                ->values()
                ->all();
        });

        return response()->json([
            'ok' => true,
            'query' => $q,
            'results' => $results,
        ]);
    }

    public function streamProof(Request $request, Order $order)
    {
        $user = $request->user();
        if ($user->isBranchAdmin() && $user->branch_id !== $order->branch_id) {
            abort(403, 'Akses ditolak.');
        }

        if (!$order->payment_proof_path || !Storage::disk('local')->exists($order->payment_proof_path)) {
            abort(404);
        }

        $fullPath = Storage::disk('local')->path($order->payment_proof_path);
        $mime = mime_content_type($fullPath) ?: 'image/jpeg';

        return response()->file($fullPath, [
            'Content-Type' => $mime,
            'Cache-Control' => 'private, max-age=300',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function approve(Request $request, Order $order)
    {
        $data = $request->validate([
            'note' => ['nullable', 'string', 'max:255'],
        ]);

        try {
            $updated = $this->paymentService->approveOrderPayment(
                $order->id,
                $request->user()->id,
                'web',
                $data['note'] ?? null
            );

            $this->bumpCacheVersion();
            Cache::forget("oi_dash_overview_b{$updated->branch_id}");

            return redirect()->back()->with('success', "Pembayaran {$updated->invoice_code} berhasil di-ACC & stok otomatis diperbarui.");
        } catch (RuntimeException $e) {
            return redirect()->back()->with('error', $e->getMessage());
        }
    }

    public function reject(Request $request, Order $order)
    {
        $data = $request->validate([
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        try {
            $updated = $this->paymentService->rejectOrderPayment(
                $order->id,
                $request->user()->id,
                'web',
                $data['reason'] ?? null
            );

            $this->bumpCacheVersion();
            Cache::forget("oi_dash_overview_b{$updated->branch_id}");

            return redirect()->back()->with('success', "Pembayaran {$updated->invoice_code} ditolak. Stok tidak berubah.");
        } catch (RuntimeException $e) {
            return redirect()->back()->with('error', $e->getMessage());
        }
    }
}
