<?php

namespace App\Http\Controllers;

use App\Models\Branch;
use App\Models\Product;
use App\Models\Stock;
use App\Models\WaSession;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Schema;
use Inertia\Inertia;
use Inertia\Response;

class LandingController extends Controller
{
    public function index(): Response
    {
        $hasMapsUrl = Schema::hasColumn('branches', 'maps_url');
        $hasLat = Schema::hasColumn('branches', 'latitude');
        $hasLng = Schema::hasColumn('branches', 'longitude');

        $branchColumns = ['id', 'code', 'name', 'region', 'city', 'address', 'is_active'];
        if ($hasMapsUrl) {
            $branchColumns[] = 'maps_url';
        }
        if ($hasLat) {
            $branchColumns[] = 'latitude';
        }
        if ($hasLng) {
            $branchColumns[] = 'longitude';
        }

        $branches = Branch::query()
            ->where('is_active', true)
            ->orderBy('region')
            ->orderBy('city')
            ->orderBy('name')
            ->get($branchColumns)
            ->map(function (Branch $branch) use ($hasMapsUrl, $hasLat, $hasLng) {
                $lat = $hasLat && $branch->latitude !== null ? (float) $branch->latitude : null;
                $lng = $hasLng && $branch->longitude !== null ? (float) $branch->longitude : null;
                $mapsUrl = $hasMapsUrl ? ($branch->maps_url ?? null) : null;

                $query = trim(implode(' ', array_filter([
                    $branch->name,
                    $branch->address,
                    $branch->city,
                ])));

                $computedMapsUrl = $mapsUrl
                    ?: ($lat !== null && $lng !== null
                        ? "https://www.google.com/maps/search/?api=1&query={$lat},{$lng}"
                        : 'https://www.google.com/maps/search/?api=1&query=' . urlencode($query));

                $embedQuery = $lat !== null && $lng !== null
                    ? "{$lat},{$lng}"
                    : $query;

                return [
                    'id' => $branch->id,
                    'code' => $branch->code,
                    'name' => $branch->name,
                    'region' => $branch->region,
                    'city' => $branch->city,
                    'address' => $branch->address,
                    'latitude' => $lat,
                    'longitude' => $lng,
                    'maps_url' => $computedMapsUrl,
                    'embed_url' => 'https://maps.google.com/maps?q=' . urlencode($embedQuery) . '&t=&z=14&ie=UTF8&iwloc=&output=embed',
                ];
            })
            ->values();

        $activeBranchIds = $branches->pluck('id');
        $totalActiveBranches = $branches->count();

        $stockByProduct = Stock::query()
            ->whereIn('branch_id', $activeBranchIds)
            ->selectRaw('product_id, SUM(quantity) as total_qty, SUM(CASE WHEN quantity > 0 THEN 1 ELSE 0 END) as available_branches')
            ->groupBy('product_id')
            ->get()
            ->keyBy('product_id');

        $products = Product::query()
            ->where('is_active', true)
            ->orderBy('category')
            ->orderBy('name')
            ->get(['id', 'sku', 'name', 'category', 'unit', 'price', 'min_stock_threshold'])
            ->map(function (Product $product) use ($stockByProduct, $totalActiveBranches) {
                $agg = $stockByProduct->get($product->id);
                $totalQty = $agg ? (float) $agg->total_qty : 0.0;
                $availableBranches = $agg ? (int) $agg->available_branches : 0;
                $threshold = (float) $product->min_stock_threshold;

                $availability = match (true) {
                    $totalQty <= 0 => 'out',
                    $totalQty <= max($threshold, 1) * max(1, (int) floor($totalActiveBranches * 0.25)) => 'low',
                    default => 'available',
                };

                return [
                    'id' => $product->id,
                    'sku' => $product->sku,
                    'name' => $product->name,
                    'category' => $product->category,
                    'unit' => $product->unit,
                    'price' => (float) $product->price,
                    'total_stock' => round($totalQty, 2),
                    'available_branches' => $availableBranches,
                    'total_branches' => $totalActiveBranches,
                    'availability' => $availability,
                ];
            })
            ->values();

        $categories = $products->pluck('category')->filter()->unique()->sort()->values();
        $regions = $branches->pluck('region')->filter()->unique()->values();

        $waSession = WaSession::query()->where('instance_key', 'primary')->first();
        $rawWaPhone = $waSession?->connected_phone ?: config('oi_ai.public_wa_number', '');
        $waPhone = preg_replace('/\D+/', '', (string) $rawWaPhone);
        $waOnline = $waSession && in_array($waSession->status, ['connected', 'open', 'ready'], true);

        return Inertia::render('Landing', [
            'products' => $products,
            'categories' => $categories,
            'branches' => $branches,
            'regions' => $regions,
            'stats' => [
                'totalProducts' => $products->count(),
                'totalBranches' => $totalActiveBranches,
                'totalRegions' => $regions->count(),
                'availableProducts' => $products->where('availability', '!=', 'out')->count(),
            ],
            'contact' => [
                'waNumber' => $waPhone ?: '6281234567890',
                'waConfigured' => $waPhone !== '',
                'waOnline' => $waOnline,
                'businessHours' => 'Senin – Minggu, 07.00 – 21.00 WIB (AI 24/7)',
            ],
            'isAuthenticated' => Auth::check(),
        ]);
    }

    /**
     * Endpoint publik ringan (read-only) untuk mini chat "Tanya AI" di landing page.
     * Menjawab pertanyaan stok, harga, produk, dan cabang langsung dari database tanpa mengekspos tool internal.
     */
    public function askAi(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'message' => ['required', 'string', 'max:400'],
        ]);

        $rawMessage = trim($validated['message']);
        $q = mb_strtolower($rawMessage);

        $activeBranches = Branch::query()
            ->where('is_active', true)
            ->orderBy('region')
            ->orderBy('name')
            ->get(['id', 'code', 'name', 'region', 'city', 'address']);

        $activeProducts = Product::query()
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'sku', 'name', 'category', 'unit', 'price']);

        $matchedProducts = $activeProducts->filter(function (Product $p) use ($q) {
            $name = mb_strtolower($p->name);
            if (str_contains($q, $name)) {
                return true;
            }
            $words = array_filter(preg_split('/\s+/', $name), fn ($w) => mb_strlen($w) >= 4);
            foreach ($words as $w) {
                if (str_contains($q, $w)) {
                    return true;
                }
            }
            return false;
        })->values();

        $matchedBranches = $activeBranches->filter(function (Branch $b) use ($q) {
            return str_contains($q, mb_strtolower($b->name))
                || str_contains($q, mb_strtolower($b->city))
                || str_contains($q, mb_strtolower($b->region));
        })->values();

        // 1. Jika user menanyakan produk spesifik (harga / stok)
        if ($matchedProducts->isNotEmpty()) {
            $product = $matchedProducts->first();
            $stockQuery = Stock::query()
                ->with('branch:id,name,city,region')
                ->where('product_id', $product->id)
                ->whereIn('branch_id', $activeBranches->pluck('id'));

            if ($matchedBranches->isNotEmpty()) {
                $stockQuery->whereIn('branch_id', $matchedBranches->pluck('id'));
            }

            $stocks = $stockQuery->orderByDesc('quantity')->get();
            $totalStock = (float) $stocks->sum('quantity');
            $priceText = 'Rp ' . number_format((float) $product->price, 0, ',', '.');

            $lines = [];
            $lines[] = "Harga resmi **{$product->name}** adalah **{$priceText} / {$product->unit}** (kategori: {$product->category}).";

            if ($matchedBranches->isNotEmpty()) {
                $lines[] = 'Ketersediaan di cabang yang kamu sebut:';
                foreach ($stocks->take(5) as $s) {
                    $qty = number_format((float) $s->quantity, 0, ',', '.');
                    $status = (float) $s->quantity > 0 ? 'Tersedia' : 'Kosong';
                    $lines[] = "• {$s->branch?->name} ({$s->branch?->city}): {$qty} {$product->unit} — {$status}";
                }
            } else {
                $availCount = $stocks->where('quantity', '>', 0)->count();
                $totalFmt = number_format($totalStock, 0, ',', '.');
                $lines[] = "Total stok nasional: **{$totalFmt} {$product->unit}** tersedia di **{$availCount} dari {$activeBranches->count()} cabang**.";

                $topStocks = $stocks->where('quantity', '>', 0)->take(3);
                if ($topStocks->isNotEmpty()) {
                    $lines[] = 'Contoh cabang dengan stok terbanyak:';
                    foreach ($topStocks as $s) {
                        $qty = number_format((float) $s->quantity, 0, ',', '.');
                        $lines[] = "• {$s->branch?->name} ({$s->branch?->city}): {$qty} {$product->unit}";
                    }
                }
            }

            return response()->json([
                'reply' => implode("\n", $lines),
                'suggestions' => ['Cara pesan lewat WA', 'Daftar semua cabang', 'Produk lainnya'],
            ]);
        }

        // 2. Jika user menanyakan cabang spesifik atau daftar cabang
        if ($matchedBranches->isNotEmpty() || str_contains($q, 'cabang') || str_contains($q, 'lokasi') || str_contains($q, 'alamat') || str_contains($q, 'toko')) {
            $targets = $matchedBranches->isNotEmpty() ? $matchedBranches->take(5) : $activeBranches->take(5);
            $lines = $matchedBranches->isNotEmpty()
                ? ["Ditemukan **{$matchedBranches->count()} cabang** yang cocok:"]
                : ["Saat ini kami punya **{$activeBranches->count()} cabang aktif** di berbagai wilayah:"];

            foreach ($targets as $b) {
                $addr = $b->address ?: $b->city;
                $lines[] = "• **{$b->name}** ({$b->region}) — {$addr}";
            }

            if ($activeBranches->count() > 5 && $matchedBranches->isEmpty()) {
                $lines[] = 'Lihat daftar lengkap & Google Maps di bagian **Daftar Cabang** pada halaman ini.';
            }

            return response()->json([
                'reply' => implode("\n", $lines),
                'suggestions' => ['Cek harga beras', 'Cara pesan lewat WA', 'Jam operasional'],
            ]);
        }

        // 3. Pertanyaan produk / katalog / harga umum
        if (str_contains($q, 'harga') || str_contains($q, 'produk') || str_contains($q, 'jual') || str_contains($q, 'barang') || str_contains($q, 'katalog')) {
            $lines = ["Saat ini tersedia **{$activeProducts->count()} produk aktif** di katalog kami:"];
            foreach ($activeProducts->take(5) as $p) {
                $priceText = 'Rp ' . number_format((float) $p->price, 0, ',', '.');
                $lines[] = "• **{$p->name}** — {$priceText} / {$p->unit}";
            }
            $lines[] = 'Coba ketik nama produk tertentu (misal: *"stok bawang merah di Bogor"* atau *"harga beras"*).';

            return response()->json([
                'reply' => implode("\n", $lines),
                'suggestions' => ['Cek stok bawang merah', 'Harga beras medium', 'Daftar cabang'],
            ]);
        }

        // 4. Cara pesan / pembayaran / jam operasional
        if (str_contains($q, 'pesan') || str_contains($q, 'order') || str_contains($q, 'beli') || str_contains($q, 'bayar') || str_contains($q, 'jam') || str_contains($q, 'buka')) {
            return response()->json([
                'reply' => implode("\n", [
                    "Gampang banget! Gini alur pemesanan di **Oi AI**:",
                    "1. Pilih produk & cek ketersediaan di cabang terdekat.",
                    "2. Klik tombol **Chat WhatsApp** untuk pesan langsung (atau telepon AI 24/7).",
                    "3. Pesananmu langsung diproses & dikonfirmasi oleh tim cabang terkait.",
                    "Jam operasional cabang: **Senin–Minggu, 07.00–21.00 WIB**, sementara asisten Oi AI aktif **24/7**!",
                ]),
                'suggestions' => ['Daftar cabang', 'Cek produk & harga', 'Jam operasional'],
            ]);
        }

        // Default friendly response
        return response()->json([
            'reply' => "Halo! Saya asisten **Oi AI** 👋\nSaya bisa bantu cek **stok & harga** dari {$activeProducts->count()} produk di {$activeBranches->count()} cabang aktif kami.\n\nCoba tanya misalnya: *\"Stok cabai merah di Jakarta\"*, *\"Harga beras medium\"*, atau *\"Alamat cabang Bandung\"*.",
            'suggestions' => ['Cek harga beras', 'Daftar cabang', 'Cara pesan'],
        ]);
    }
}
