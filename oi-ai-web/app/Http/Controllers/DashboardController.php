<?php

namespace App\Http\Controllers;

use App\Models\AgentLog;
use App\Models\ApprovalRequest;
use App\Models\Branch;
use App\Models\Order;
use App\Services\ReportService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Inertia\Inertia;

class DashboardController extends Controller
{
    public function __construct(private readonly ReportService $reportService)
    {
    }

    public function index(Request $request)
    {
        $user = $request->user();
        $branchId = $user->isBranchAdmin() ? $user->branch_id : ($request->integer('branch_id') ?: null);
        $cacheKey = 'oi_dash_overview_b' . ($branchId ? (string) $branchId : 'all');
        if ($request->boolean('fresh')) {
            Cache::forget($cacheKey);
        }
        $overview = Cache::remember($cacheKey, now()->addSeconds(20), fn () => $this->reportService->buildOverview($branchId, 30));

        $pendingItems = ApprovalRequest::query()
            ->where('status', 'pending')
            ->latest('id')
            ->limit(5)
            ->get(['id', 'action_type', 'title', 'summary_text', 'requested_by_role', 'created_at', 'expires_at']);

        // Daftar pesanan pending (read-only, selaras dengan cakupan cabang & periode 30 hari di overview)
        $startDate = Carbon::now()->subDays(29)->startOfDay();
        $endDate = Carbon::now()->endOfDay();
        $pendingOrders = Order::query()
            ->with(['customer:id,name', 'branch:id,name,region'])
            ->where('status', 'pending_approval')
            ->when($branchId, fn ($q) => $q->where('branch_id', $branchId))
            ->whereBetween('created_at', [$startDate, $endDate])
            ->latest('created_at')
            ->limit(5)
            ->get(['id', 'order_code', 'customer_id', 'branch_id', 'total', 'created_at'])
            ->map(fn (Order $order) => [
                'id' => $order->id,
                'order_code' => $order->order_code,
                'customer_name' => $order->customer?->name ?? 'Pelanggan',
                'branch_name' => $order->branch?->name ?? '-',
                'total' => round((float) $order->total, 2),
                'created_at' => $order->created_at?->toIso8601String(),
            ])
            ->values()
            ->all();

        $totalSpentUsd = (float) AgentLog::sum('estimated_cost_usd');
        $budgetLimit = (float) config('oi_ai.budget_limit_usd', 4.00);

        return Inertia::render('Dashboard', [
            'overview' => $overview,
            'branches' => Branch::where('is_active', true)->orderBy('name')->get(['id', 'code', 'name', 'region']),
            'selectedBranchId' => $branchId,
            'pendingItems' => $pendingItems,
            'pendingOrders' => $pendingOrders,
            'aiBudget' => [
                'spent_usd' => round($totalSpentUsd, 4),
                'limit_usd' => $budgetLimit,
                'pct' => $budgetLimit > 0 ? min(100, round(($totalSpentUsd / $budgetLimit) * 100, 1)) : 0,
            ],
        ]);
    }
}
