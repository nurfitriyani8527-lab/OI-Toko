<?php

namespace App\Services;

use App\Models\ApprovalRequest;
use App\Models\Branch;
use App\Models\BusinessReport;
use App\Models\Order;
use App\Models\Stock;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class ReportService
{
    public function __construct(private readonly ForecastService $forecastService)
    {
    }

    public function buildOverview(?int $branchId = null, int $days = 30): array
    {
        $endDate = Carbon::now()->endOfDay();
        $startDate = Carbon::now()->subDays($days - 1)->startOfDay();
        $prevStart = $startDate->copy()->subDays($days);
        $prevEnd = $startDate->copy()->subSecond();

        $completedBase = Order::query()
            ->where('status', 'completed')
            ->whereBetween('completed_at', [$startDate, $endDate]);
        $prevCompletedBase = Order::query()
            ->where('status', 'completed')
            ->whereBetween('completed_at', [$prevStart, $prevEnd]);
        $allOrdersBase = Order::query()->whereBetween('created_at', [$startDate, $endDate]);

        if ($branchId) {
            $completedBase->where('branch_id', $branchId);
            $prevCompletedBase->where('branch_id', $branchId);
            $allOrdersBase->where('branch_id', $branchId);
        }

        $totalRevenue = (float) $completedBase->sum('total');
        $prevRevenue = (float) $prevCompletedBase->sum('total');
        $revenueGrowthPct = $prevRevenue > 0
            ? round((($totalRevenue - $prevRevenue) / $prevRevenue) * 100, 1)
            : 0;

        $completedCount = (clone $completedBase)->count();
        $pendingApprovalCount = (clone $allOrdersBase)->where('status', 'pending_approval')->count();
        $approvedCount = (clone $allOrdersBase)->where('status', 'approved')->count();
        $totalOrdersCount = $completedCount + $approvedCount + $pendingApprovalCount;

        // Multi-Branch Revenue Performance (perbandingan antar cabang — bila 1 cabang dipilih, bandingkan dengan top cabang lainnya!)
        $topBranchIds = Order::query()
            ->select('branch_id', DB::raw('SUM(total) as rev'))
            ->where('status', 'completed')
            ->whereBetween('completed_at', [$startDate, $endDate])
            ->groupBy('branch_id')
            ->orderByDesc('rev')
            ->limit(3)
            ->pluck('branch_id')
            ->all();

        $compareBranchIds = $branchId
            ? array_values(array_unique(array_merge([$branchId], array_slice(array_values(array_diff($topBranchIds, [$branchId])), 0, 2))))
            : $topBranchIds;

        $chartBranchesQuery = Branch::query()->where('is_active', true);
        if (!empty($compareBranchIds)) {
            $chartBranchesQuery->whereIn('id', $compareBranchIds);
        } else {
            $chartBranchesQuery->orderBy('id')->limit(3);
        }
        $chartBranches = $chartBranchesQuery->get(['id', 'code', 'name'])
            ->sortBy(fn ($b) => ($branchId && $b->id === $branchId) ? 0 : 1)
            ->values();

        $scopeBranch = $branchId ? Branch::find($branchId, ['id', 'code', 'name', 'region', 'city']) : null;
        $scopeLabel = $scopeBranch ? $scopeBranch->name : 'Seluruh Cabang';

        $weekLabels = [];
        $seriesByBranch = [];
        foreach ($chartBranches as $b) {
            $seriesByBranch[$b->id] = [
                'branch_id' => $b->id,
                'name' => $b->name,
                'code' => $b->code,
                'data' => [],
            ];
        }

        for ($w = 3; $w >= 0; $w--) {
            $wStart = Carbon::now()->startOfWeek()->subWeeks($w);
            $wEnd = $wStart->copy()->endOfWeek();
            $weekLabels[] = 'Minggu ' . (4 - $w) . ' (' . $wStart->format('d M') . ')';

            $rows = Order::query()
                ->select('branch_id', DB::raw('SUM(total) as rev'))
                ->where('status', 'completed')
                ->whereBetween('completed_at', [$wStart, $wEnd])
                ->whereIn('branch_id', $chartBranches->pluck('id'))
                ->groupBy('branch_id')
                ->pluck('rev', 'branch_id');

            foreach ($chartBranches as $b) {
                $seriesByBranch[$b->id]['data'][] = round((float) ($rows[$b->id] ?? 0), 2);
            }
        }

        // Top 5 Best-Selling Products
        $topProductsRaw = DB::table('order_items')
            ->join('orders', 'orders.id', '=', 'order_items.order_id')
            ->join('products', 'products.id', '=', 'order_items.product_id')
            ->where('orders.status', 'completed')
            ->whereBetween('orders.completed_at', [$startDate, $endDate])
            ->when($branchId, fn ($q) => $q->where('orders.branch_id', $branchId))
            ->groupBy('products.id', 'products.name', 'products.unit')
            ->select(
                'products.id',
                'products.name',
                'products.unit',
                DB::raw('SUM(order_items.quantity) as total_qty'),
                DB::raw('SUM(order_items.subtotal) as total_sales')
            )
            ->orderByDesc('total_qty')
            ->limit(5)
            ->get();

        // Single batched query: cari cabang terlaris untuk masing-masing Top 5 produk (0 N+1!)
        $topProductIds = $topProductsRaw->pluck('id')->all();
        $topBranchByProduct = [];
        if (!empty($topProductIds)) {
            $branchRanks = DB::table('order_items')
                ->join('orders', 'orders.id', '=', 'order_items.order_id')
                ->join('branches', 'branches.id', '=', 'orders.branch_id')
                ->where('orders.status', 'completed')
                ->whereBetween('orders.completed_at', [$startDate, $endDate])
                ->whereIn('order_items.product_id', $topProductIds)
                ->when($branchId, fn ($q) => $q->where('orders.branch_id', $branchId))
                ->groupBy('order_items.product_id', 'branches.id', 'branches.name')
                ->select(
                    'order_items.product_id',
                    'branches.name as branch_name',
                    DB::raw('SUM(order_items.quantity) as b_qty')
                )
                ->orderByDesc('b_qty')
                ->get();

            foreach ($branchRanks as $br) {
                if (!isset($topBranchByProduct[$br->product_id])) {
                    $topBranchByProduct[$br->product_id] = [
                        'branch_name' => $br->branch_name,
                        'qty' => round((float) $br->b_qty, 2),
                    ];
                }
            }
        }

        $maxQty = (float) ($topProductsRaw->max('total_qty') ?? 1);
        $topProducts = $topProductsRaw->map(fn ($row) => [
            'id' => $row->id,
            'name' => $row->name,
            'unit' => $row->unit,
            'total_qty' => round((float) $row->total_qty, 2),
            'total_sales' => round((float) $row->total_sales, 2),
            'share_pct' => $maxQty > 0 ? (int) round(((float) $row->total_qty / $maxQty) * 100) : 0,
            'top_branch_name' => $topBranchByProduct[$row->id]['branch_name'] ?? $scopeLabel,
            'top_branch_qty' => $topBranchByProduct[$row->id]['qty'] ?? round((float) $row->total_qty, 2),
        ])->values()->all();

        // Low stock / restock alerts
        $lowStockQuery = Stock::query()
            ->join('branches', 'branches.id', '=', 'stocks.branch_id')
            ->join('products', 'products.id', '=', 'stocks.product_id')
            ->where('branches.is_active', true)
            ->where('products.is_active', true)
            ->whereColumn('stocks.quantity', '<', 'products.min_stock_threshold')
            ->when($branchId, fn ($q) => $q->where('stocks.branch_id', $branchId));

        $lowStockCount = (clone $lowStockQuery)->count();

        $pendingBulkProductIds = ApprovalRequest::query()
            ->where('action_type', 'bulk_stock_adjustment')
            ->where('status', 'pending')
            ->pluck('reference_id')
            ->filter()
            ->all();

        $stockStatusRows = Stock::query()
            ->join('branches', 'branches.id', '=', 'stocks.branch_id')
            ->join('products', 'products.id', '=', 'stocks.product_id')
            ->where('branches.is_active', true)
            ->where('products.is_active', true)
            ->when($branchId, fn ($q) => $q->where('stocks.branch_id', $branchId))
            ->select(
                'stocks.id',
                'branches.name as branch_name',
                'branches.region as region',
                'products.id as product_id',
                'products.name as product_name',
                'products.unit',
                'stocks.quantity',
                'products.min_stock_threshold',
                DB::raw('(stocks.quantity - products.min_stock_threshold) as gap')
            )
            ->orderBy('gap')
            ->limit(8)
            ->get()
            ->map(function ($row) use ($pendingBulkProductIds) {
                $isLow = (float) $row->quantity < (float) $row->min_stock_threshold;
                $hasDraft = in_array($row->product_id, $pendingBulkProductIds, true);
                return [
                    'id' => $row->id,
                    'branch_name' => $row->branch_name,
                    'region' => $row->region,
                    'product_name' => $row->product_name,
                    'unit' => $row->unit,
                    'quantity' => round((float) $row->quantity, 2),
                    'min_stock_threshold' => round((float) $row->min_stock_threshold, 2),
                    'recommended_restock' => $isLow ? round(max(10, ((float) $row->min_stock_threshold * 1.5) - (float) $row->quantity), 0) : 0,
                    'status' => $isLow ? ($hasDraft ? 'draft_created' : 'action_required') : 'safe',
                ];
            })->values()->all();

        $forecast = $this->forecastService->computeWeeklyForecast($branchId);

        // Nilai Aset Stok real-time: SUM(stocks.quantity * products.price) (aman untuk 100+ cabang)
        $assetBase = Stock::query()
            ->join('branches', 'branches.id', '=', 'stocks.branch_id')
            ->join('products', 'products.id', '=', 'stocks.product_id')
            ->where('branches.is_active', true)
            ->where('products.is_active', true)
            ->when($branchId, fn ($q) => $q->where('stocks.branch_id', $branchId));

        $inventoryAssetValue = (float) ((clone $assetBase)
            ->selectRaw('COALESCE(SUM(stocks.quantity * products.price), 0) as total_value')
            ->value('total_value') ?? 0);
        $totalStockUnits = (float) ((clone $assetBase)->sum('stocks.quantity') ?? 0);

        $topAssetProducts = (clone $assetBase)
            ->groupBy('products.id', 'products.name', 'products.unit', 'products.price')
            ->select(
                'products.id',
                'products.name as product_name',
                'products.unit',
                'products.price as unit_price',
                DB::raw('SUM(stocks.quantity) as total_qty'),
                DB::raw('SUM(stocks.quantity * products.price) as asset_value')
            )
            ->orderByDesc('asset_value')
            ->limit(5)
            ->get()
            ->map(fn ($r) => [
                'id' => $r->id,
                'product_name' => $r->product_name,
                'unit' => $r->unit,
                'unit_price' => round((float) $r->unit_price, 2),
                'total_qty' => round((float) $r->total_qty, 2),
                'asset_value' => round((float) $r->asset_value, 2),
                'share_pct' => $inventoryAssetValue > 0 ? round(((float) $r->asset_value / $inventoryAssetValue) * 100, 1) : 0,
            ])->values()->all();

        // Komposisi Kesehatan Stok (Aman vs Menipis vs Kosong) dalam 1 query agregat
        $healthAgg = (clone $assetBase)
            ->selectRaw('COUNT(*) as total_items')
            ->selectRaw('SUM(CASE WHEN stocks.quantity <= 0 THEN 1 ELSE 0 END) as empty_count')
            ->selectRaw('SUM(CASE WHEN stocks.quantity > 0 AND stocks.quantity < products.min_stock_threshold THEN 1 ELSE 0 END) as low_count')
            ->selectRaw('SUM(CASE WHEN stocks.quantity >= products.min_stock_threshold THEN 1 ELSE 0 END) as safe_count')
            ->first();

        $totalItems = max(0, (int) ($healthAgg->total_items ?? 0));
        $emptyCount = (int) ($healthAgg->empty_count ?? 0);
        $lowOnlyCount = (int) ($healthAgg->low_count ?? 0);
        $safeCount = (int) ($healthAgg->safe_count ?? 0);

        // Komposisi Stok per Kategori Produk (1 query GROUP BY)
        $byCategory = (clone $assetBase)
            ->groupBy('products.category')
            ->select(
                'products.category',
                DB::raw('COUNT(DISTINCT products.id) as sku_count'),
                DB::raw('SUM(stocks.quantity) as total_qty'),
                DB::raw('SUM(stocks.quantity * products.price) as asset_value')
            )
            ->orderByDesc('asset_value')
            ->get()
            ->map(fn ($r) => [
                'category' => $r->category,
                'sku_count' => (int) $r->sku_count,
                'total_qty' => round((float) $r->total_qty, 2),
                'asset_value' => round((float) $r->asset_value, 2),
                'share_pct' => $inventoryAssetValue > 0 ? round(((float) $r->asset_value / $inventoryAssetValue) * 100, 1) : 0,
            ])->values()->all();

        // Distribusi Aset per Cabang (global agar perbandingan antar cabang tetap terlihat jelas!)
        $globalAssetBase = Stock::query()
            ->join('branches', 'branches.id', '=', 'stocks.branch_id')
            ->join('products', 'products.id', '=', 'stocks.product_id')
            ->where('branches.is_active', true)
            ->where('products.is_active', true);

        $globalAssetTotal = (float) ((clone $globalAssetBase)
            ->selectRaw('COALESCE(SUM(stocks.quantity * products.price), 0) as total_value')
            ->value('total_value') ?? 0);

        $assetByBranch = (clone $globalAssetBase)
            ->groupBy('branches.id', 'branches.code', 'branches.name', 'branches.region')
            ->select(
                'branches.id',
                'branches.code',
                'branches.name as branch_name',
                'branches.region',
                DB::raw('SUM(stocks.quantity) as total_units'),
                DB::raw('SUM(stocks.quantity * products.price) as asset_value')
            )
            ->orderByDesc('asset_value')
            ->limit(10)
            ->get()
            ->map(fn ($r) => [
                'id' => $r->id,
                'code' => $r->code,
                'branch_name' => $r->branch_name,
                'region' => $r->region,
                'total_units' => round((float) $r->total_units, 2),
                'asset_value' => round((float) $r->asset_value, 2),
                'share_pct' => $globalAssetTotal > 0 ? round(((float) $r->asset_value / $globalAssetTotal) * 100, 1) : 0,
                'is_selected' => $branchId ? ((int) $r->id === (int) $branchId) : false,
            ])->values()->all();

        return [
            'scope_label' => $scopeLabel,
            'is_branch_scoped' => (bool) $branchId,
            'branch_id' => $branchId,
            'period_start' => $startDate->toDateString(),
            'period_end' => $endDate->toDateString(),
            'days' => $days,
            'kpis' => [
                'total_revenue' => round($totalRevenue, 2),
                'revenue_growth_pct' => $revenueGrowthPct,
                'total_orders' => $totalOrdersCount,
                'completed_orders' => $completedCount + $approvedCount,
                'pending_orders' => $pendingApprovalCount,
                'inventory_asset_value' => round($inventoryAssetValue, 2),
                'global_asset_value' => round($globalAssetTotal, 2),
                'total_stock_units' => round($totalStockUnits, 2),
                'projected_4w_qty' => $forecast['projected_4w_qty'],
                'projected_4w_revenue' => $forecast['projected_4w_revenue'],
                'projected_daily_revenue' => $forecast['horizons']['daily']['estimated_revenue'] ?? 0,
                'projected_weekly_revenue' => $forecast['horizons']['weekly']['estimated_revenue'] ?? 0,
                'projected_yearly_revenue' => $forecast['horizons']['yearly']['estimated_revenue'] ?? 0,
                'low_stock_count' => $lowStockCount,
                'total_branches' => Branch::where('is_active', true)->count(),
            ],
            'stock_composition' => [
                'health' => [
                    'total_items' => $totalItems,
                    'safe_count' => $safeCount,
                    'low_count' => $lowOnlyCount,
                    'empty_count' => $emptyCount,
                    'safe_pct' => $totalItems > 0 ? round(($safeCount / $totalItems) * 100, 1) : 0,
                    'low_pct' => $totalItems > 0 ? round(($lowOnlyCount / $totalItems) * 100, 1) : 0,
                    'empty_pct' => $totalItems > 0 ? round(($emptyCount / $totalItems) * 100, 1) : 0,
                ],
                'by_category' => $byCategory,
            ],
            'asset_summary' => [
                'total_value_rp' => round($inventoryAssetValue, 2),
                'global_total_value_rp' => round($globalAssetTotal, 2),
                'branch_share_of_global_pct' => $globalAssetTotal > 0 ? round(($inventoryAssetValue / $globalAssetTotal) * 100, 1) : 0,
                'total_units' => round($totalStockUnits, 2),
                'top_products' => $topAssetProducts,
                'by_branch' => $assetByBranch,
            ],
            'branch_revenue' => [
                'labels' => $weekLabels,
                'series' => array_values($seriesByBranch),
            ],
            'forecast' => $forecast,
            'top_products' => $topProducts,
            'stock_status' => $stockStatusRows,
        ];
    }

    public function createPrivateSnapshot(?int $ownerUserId, ?int $branchId = null, int $days = 30): array
    {
        $data = $this->buildOverview($branchId, $days);
        $rawToken = bin2hex(random_bytes(24));
        $tokenHash = hash('sha256', $rawToken);
        $ttlHours = (int) config('oi_ai.report_ttl_hours', 24);

        $branchLabel = $branchId ? (Branch::find($branchId)?->name ?? 'Cabang Terpilih') : 'Seluruh Cabang';

        $report = BusinessReport::create([
            'owner_id' => $ownerUserId,
            'title' => "Laporan Bisnis & Estimasi Stok — {$branchLabel}",
            'report_type' => 'multi_branch_overview',
            'period_start' => $data['period_start'],
            'period_end' => $data['period_end'],
            'report_data' => $data,
            'access_token_hash' => $tokenHash,
            'expires_at' => now()->addHours($ttlHours),
        ]);

        return [
            'report' => $report,
            'raw_token' => $rawToken,
            'url' => url("/reports/{$rawToken}"),
            'expires_at' => $report->expires_at->toIso8601String(),
        ];
    }

    /**
     * Format pesan WhatsApp rapi berisi ringkasan nilai aset, estimasi penjualan,
     * produk paling laku, dan tautan laporan privat (berlaku 24 jam).
     */
    public function formatWhatsAppReportMessage(string $title, array $data, string $url): string
    {
        $kpis = $data['kpis'] ?? [];
        $h = $data['forecast']['horizons'] ?? [];
        $scope = $data['scope_label'] ?? 'Seluruh Cabang';
        $assetRp = number_format((float) ($kpis['inventory_asset_value'] ?? 0), 0, ',', '.');
        $revRp = number_format((float) ($kpis['total_revenue'] ?? 0), 0, ',', '.');
        $estDay = number_format((float) ($h['daily']['estimated_revenue'] ?? 0), 0, ',', '.');
        $estWeek = number_format((float) ($h['weekly']['estimated_revenue'] ?? ($data['forecast']['forecast_weeks'][0]['estimated_revenue'] ?? 0)), 0, ',', '.');
        $estMonth = number_format((float) ($h['monthly']['estimated_revenue'] ?? ($kpis['projected_4w_revenue'] ?? 0)), 0, ',', '.');
        $estYear = number_format((float) ($h['yearly']['estimated_revenue'] ?? 0), 0, ',', '.');
        $health = $data['stock_composition']['health'] ?? [];

        $topProducts = array_slice($data['top_products'] ?? [], 0, 3);
        $topLine = !empty($topProducts)
            ? implode(', ', array_map(
                fn ($p) => "{$p['name']} ({$p['total_qty']} {$p['unit']} · {$p['top_branch_name']})",
                $topProducts
            ))
            : 'Belum ada transaksi selesai';

        return "📊 *{$title}*\n"
            . "📍 Cakupan: *{$scope}*\n"
            . "• Nilai Aset Stok: *Rp {$assetRp}* ({$kpis['total_stock_units']} unit)\n"
            . "• Omzet Aktual ({$data['days']} hari): Rp {$revRp}\n\n"
            . "📈 *Estimasi Penjualan (Moving Average):*\n"
            . "• Per Hari: Rp {$estDay}\n"
            . "• Per Minggu: Rp {$estWeek}\n"
            . "• Per Bulan (4M): *Rp {$estMonth}*\n"
            . "• Per Tahun (365H): *Rp {$estYear}*\n\n"
            . "🏆 *Produk Paling Laku:* {$topLine}\n"
            . "📦 *Komposisi Stok:* Aman {$health['safe_count']} · Menipis {$health['low_count']} · Kosong {$health['empty_count']}\n\n"
            . "🔗 *Buka Laporan Grafik Lengkap (berlaku 24 jam):*\n{$url}\n\n"
            . "_Tersedia grafik omzet antar cabang, proyeksi, komposisi stok, distribusi aset, serta unduh PDF & CSV._";
    }

    public function findByRawToken(string $rawToken): ?BusinessReport
    {
        if (!preg_match('/^[a-f0-9]{32,96}$/', $rawToken)) {
            return null;
        }
        $hash = hash('sha256', $rawToken);
        $report = BusinessReport::where('access_token_hash', $hash)->first();
        if (!$report || !hash_equals($report->access_token_hash, $hash)) {
            return null;
        }
        return $report;
    }

    public static function sanitizeCsvCell(mixed $value): string
    {
        $str = (string) ($value ?? '');
        if ($str !== '' && in_array($str[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
            return "'" . $str;
        }
        return $str;
    }
}
