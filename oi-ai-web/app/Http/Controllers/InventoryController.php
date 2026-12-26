<?php

namespace App\Http\Controllers;

use App\Models\Branch;
use App\Models\Product;
use App\Models\Stock;
use App\Models\StockMovement;
use App\Services\StockService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Inertia\Inertia;
use Throwable;

class InventoryController extends Controller
{
    public function __construct(private readonly StockService $stockService)
    {
    }

    private function cacheVersion(): int
    {
        return (int) Cache::get('oi_inv_cache_ver', 1);
    }

    private function bumpCacheVersion(?int $branchId = null): void
    {
        Cache::put('oi_inv_cache_ver', $this->cacheVersion() + 1, now()->addDays(7));
        Cache::forget('oi_dash_overview_ball');
        if ($branchId) {
            Cache::forget("oi_dash_overview_b{$branchId}");
        }
    }

    public function index(Request $request)
    {
        $user = $request->user();
        $tab = $request->string('tab', 'stocks')->toString();
        $branchScope = $user->isBranchAdmin() ? $user->branch_id : null;

        return Inertia::render('Inventory/Index', [
            'initialTab' => in_array($tab, ['stocks', 'movements'], true) ? $tab : 'stocks',
            'branches' => Branch::where('is_active', true)
                ->when($branchScope, fn ($q) => $q->where('id', $branchScope))
                ->orderBy('region')
                ->orderBy('name')
                ->get(['id', 'code', 'name', 'region']),
            'regions' => Branch::where('is_active', true)
                ->when($branchScope, fn ($q) => $q->where('id', $branchScope))
                ->distinct()
                ->orderBy('region')
                ->pluck('region')
                ->all(),
            'categories' => Product::where('is_active', true)
                ->distinct()
                ->orderBy('category')
                ->pluck('category')
                ->filter()
                ->values()
                ->all(),
            'products' => Product::where('is_active', true)
                ->orderBy('name')
                ->get(['id', 'sku', 'name', 'category', 'unit', 'price', 'min_stock_threshold']),
            'summary' => $this->querySummary($branchScope),
            'initialStocks' => $this->queryStocks($request),
            'initialMovements' => $this->queryMovements($request),
        ]);
    }

    public function data(Request $request)
    {
        if ($request->boolean('fresh')) {
            $this->bumpCacheVersion();
        }
        $type = $request->string('type', 'stocks')->toString();
        if ($type === 'movements') {
            return response()->json($this->queryMovements($request));
        }
        return response()->json($this->queryStocks($request));
    }

    public function adjust(Request $request)
    {
        $user = $request->user();
        $data = $request->validate([
            'branch_id' => ['required', 'integer', 'exists:branches,id'],
            'product_id' => ['required', 'integer', 'exists:products,id'],
            'mode' => ['required', 'string', 'in:add,subtract,set'],
            'quantity' => ['required', 'numeric', 'min:0', 'max:1000000'],
            'note' => ['required', 'string', 'min:3', 'max:255'],
        ], [
            'note.required' => 'Catatan alasan perubahan stok wajib diisi untuk audit.',
        ]);

        if ($user->isBranchAdmin() && (int) $data['branch_id'] !== (int) $user->branch_id) {
            return back()->with('error', 'Admin cabang hanya dapat mengubah stok cabangnya sendiri.');
        }

        try {
            $this->stockService->adjustSingle(
                branchId: (int) $data['branch_id'],
                productId: (int) $data['product_id'],
                mode: $data['mode'],
                quantity: (float) $data['quantity'],
                actorType: 'user',
                actorId: $user->id,
                referenceType: 'manual_adjustment',
                referenceId: null,
                note: $data['note']
            );

            $this->bumpCacheVersion((int) $data['branch_id']);

            return back()->with('success', 'Stok berhasil diperbarui dan tercatat di riwayat mutasi.');
        } catch (Throwable $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    private function querySummary(?int $branchScope): array
    {
        $ver = $this->cacheVersion();
        $scopeKey = $branchScope ? (string) $branchScope : 'all';

        return Cache::remember("oi_inv_summary_v{$ver}_b{$scopeKey}", now()->addSeconds(30), function () use ($branchScope) {
            $agg = Stock::query()
                ->join('branches', 'branches.id', '=', 'stocks.branch_id')
                ->join('products', 'products.id', '=', 'stocks.product_id')
                ->where('branches.is_active', true)
                ->where('products.is_active', true)
                ->when($branchScope, fn ($q) => $q->where('stocks.branch_id', $branchScope))
                ->selectRaw('COUNT(*) as total_items')
                ->selectRaw('SUM(CASE WHEN stocks.quantity >= products.min_stock_threshold THEN 1 ELSE 0 END) as safe_count')
                ->selectRaw('SUM(CASE WHEN stocks.quantity > 0 AND stocks.quantity < products.min_stock_threshold THEN 1 ELSE 0 END) as low_count')
                ->selectRaw('SUM(CASE WHEN stocks.quantity <= 0 THEN 1 ELSE 0 END) as empty_count')
                ->first();

            return [
                'total_items' => (int) ($agg->total_items ?? 0),
                'safe_count' => (int) ($agg->safe_count ?? 0),
                'low_count' => (int) ($agg->low_count ?? 0),
                'empty_count' => (int) ($agg->empty_count ?? 0),
            ];
        });
    }

    private function queryStocks(Request $request)
    {
        $user = $request->user();
        $search = trim($request->string('search', '')->toString());
        $region = trim($request->string('region', '')->toString());
        $category = trim($request->string('category', '')->toString());
        $status = trim($request->string('status', '')->toString());
        $branchId = $user->isBranchAdmin() ? $user->branch_id : ($request->integer('branch_id') ?: null);
        $lowOnly = $request->boolean('low_only');
        $page = max(1, (int) $request->query('page', 1));
        $ver = $this->cacheVersion();

        $key = 'oi_inv_stocks_v' . $ver . '_' . md5(json_encode([$branchId, $region, $category, $status, $lowOnly, mb_strtolower($search), $page]));

        return Cache::remember($key, now()->addSeconds(25), function () use ($branchId, $region, $category, $status, $lowOnly, $search) {
            return Stock::query()
                ->join('branches', 'branches.id', '=', 'stocks.branch_id')
                ->join('products', 'products.id', '=', 'stocks.product_id')
                ->where('branches.is_active', true)
                ->where('products.is_active', true)
                ->when($branchId, fn ($q) => $q->where('stocks.branch_id', $branchId))
                ->when($region !== '', fn ($q) => $q->where('branches.region', $region))
                ->when($category !== '', fn ($q) => $q->where('products.category', $category))
                ->when($status === 'safe', fn ($q) => $q->whereColumn('stocks.quantity', '>=', 'products.min_stock_threshold'))
                ->when($status === 'low', fn ($q) => $q->where('stocks.quantity', '>', 0)->whereColumn('stocks.quantity', '<', 'products.min_stock_threshold'))
                ->when($status === 'empty', fn ($q) => $q->where('stocks.quantity', '<=', 0))
                ->when($status === '' && $lowOnly, fn ($q) => $q->whereColumn('stocks.quantity', '<', 'products.min_stock_threshold'))
                ->when($search !== '', function ($q) use ($search) {
                    $q->where(function ($sub) use ($search) {
                        $sub->where('products.name', 'like', "%{$search}%")
                            ->orWhere('products.sku', 'like', "%{$search}%")
                            ->orWhere('branches.name', 'like', "%{$search}%")
                            ->orWhere('branches.code', 'like', "%{$search}%");
                    });
                })
                ->select(
                    'stocks.id',
                    'stocks.branch_id',
                    'stocks.product_id',
                    'stocks.quantity',
                    'stocks.updated_at',
                    'branches.code as branch_code',
                    'branches.name as branch_name',
                    'branches.region as region',
                    'products.sku',
                    'products.name as product_name',
                    'products.category',
                    'products.unit',
                    'products.price',
                    'products.min_stock_threshold'
                )
                ->orderByRaw('CASE WHEN stocks.quantity <= 0 THEN 0 WHEN stocks.quantity < products.min_stock_threshold THEN 1 ELSE 2 END')
                ->orderBy('branches.name')
                ->orderBy('products.name')
                ->paginate(18)
                ->withQueryString()
                ->toArray();
        });
    }

    private function queryMovements(Request $request)
    {
        $user = $request->user();
        $branchId = $user->isBranchAdmin() ? $user->branch_id : ($request->integer('branch_id') ?: null);
        $search = trim($request->string('search', '')->toString());
        $page = max(1, (int) $request->query('page', 1));
        $ver = $this->cacheVersion();

        $key = 'oi_inv_movs_v' . $ver . '_' . md5(json_encode([$branchId, mb_strtolower($search), $page]));

        return Cache::remember($key, now()->addSeconds(25), function () use ($branchId, $search) {
            return StockMovement::query()
                ->with(['branch:id,code,name', 'product:id,name,unit'])
                ->when($branchId, fn ($q) => $q->where('branch_id', $branchId))
                ->when($search !== '', function ($q) use ($search) {
                    $q->where(function ($sub) use ($search) {
                        $sub->where('note', 'like', "%{$search}%")
                            ->orWhereHas('product', fn ($p) => $p->where('name', 'like', "%{$search}%")->orWhere('sku', 'like', "%{$search}%"))
                            ->orWhereHas('branch', fn ($b) => $b->where('name', 'like', "%{$search}%")->orWhere('code', 'like', "%{$search}%"));
                    });
                })
                ->latest('id')
                ->paginate(20)
                ->withQueryString()
                ->toArray();
        });
    }
}
