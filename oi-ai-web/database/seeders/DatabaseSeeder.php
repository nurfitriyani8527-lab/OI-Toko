<?php

namespace Database\Seeders;

use App\Models\AgentLog;
use App\Models\ApprovalRequest;
use App\Models\Branch;
use App\Models\Conversation;
use App\Models\Customer;
use App\Models\Message;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\Stock;
use App\Models\StockMovement;
use App\Models\User;
use App\Models\WaSession;
use Carbon\Carbon;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        // Idempotent guard: hanya seed demo jika cabang belum pernah di-seed
        if (Branch::count() > 0) {
            return;
        }

        // 1. 10 Cabang Enterprise lintas 5 wilayah (siap tembus 100+ cabang)
        $branchesData = [
            ['code' => 'PLM-01', 'name' => 'Palembang Pusat', 'region' => 'Sumatera', 'city' => 'Palembang', 'address' => 'Jl. Sudirman No. 120'],
            ['code' => 'JKT-01', 'name' => 'Jakarta Selatan', 'region' => 'Jabodetabek', 'city' => 'Jakarta Selatan', 'address' => 'Jl. Kemang Raya No. 45'],
            ['code' => 'JKT-02', 'name' => 'Jakarta Barat', 'region' => 'Jabodetabek', 'city' => 'Jakarta Barat', 'address' => 'Jl. Tanjung Duren No. 18'],
            ['code' => 'BKS-01', 'name' => 'Bekasi Timur', 'region' => 'Jabodetabek', 'city' => 'Bekasi', 'address' => 'Jl. Cut Mutia No. 88'],
            ['code' => 'BGR-01', 'name' => 'Bogor Pajajaran', 'region' => 'Jabodetabek', 'city' => 'Bogor', 'address' => 'Jl. Pajajaran No. 32'],
            ['code' => 'BDG-01', 'name' => 'Bandung Dago', 'region' => 'Jawa Barat', 'city' => 'Bandung', 'address' => 'Jl. Ir. H. Juanda No. 91'],
            ['code' => 'SMG-01', 'name' => 'Semarang Simpang', 'region' => 'Jawa Tengah', 'city' => 'Semarang', 'address' => 'Jl. Pandanaran No. 55'],
            ['code' => 'YGY-01', 'name' => 'Yogyakarta Malioboro', 'region' => 'Jawa Tengah', 'city' => 'Yogyakarta', 'address' => 'Jl. Gejayan No. 27'],
            ['code' => 'SBY-01', 'name' => 'Surabaya Timur', 'region' => 'Jawa Timur', 'city' => 'Surabaya', 'address' => 'Jl. Dharmawangsa No. 64'],
            ['code' => 'MDN-01', 'name' => 'Medan Kesawan', 'region' => 'Sumatera', 'city' => 'Medan', 'address' => 'Jl. Ahmad Yani No. 11'],
        ];

        $branches = [];
        foreach ($branchesData as $b) {
            $branches[$b['code']] = Branch::create([...$b, 'is_active' => true]);
        }

        // 2. Akun Demo Dashboard (Owner & Branch Admin — nomor WA bisa diubah di System Settings)
        $owner = User::create([
            'name' => 'Rivaldi (Owner)',
            'email' => 'owner@oiai.test',
            'phone' => '6281234567890',
            'role' => 'owner',
            'branch_id' => null,
            'is_active' => true,
            'password' => Hash::make('password123'),
        ]);

        User::create([
            'name' => 'Admin Palembang',
            'email' => 'admin.plm@oiai.test',
            'phone' => '6281234567891',
            'role' => 'branch_admin',
            'branch_id' => $branches['PLM-01']->id,
            'is_active' => true,
            'password' => Hash::make('password123'),
        ]);

        User::create([
            'name' => 'Admin Jakarta',
            'email' => 'admin.jkt@oiai.test',
            'phone' => '6281234567892',
            'role' => 'branch_admin',
            'branch_id' => $branches['JKT-01']->id,
            'is_active' => true,
            'password' => Hash::make('password123'),
        ]);

        // 3. 12 Produk / Bahan Pokok
        $productsData = [
            ['sku' => 'BWM-01', 'name' => 'Bawang Merah', 'category' => 'Bumbu', 'unit' => 'kg', 'price' => 35000, 'min_stock_threshold' => 100],
            ['sku' => 'CBM-01', 'name' => 'Cabai Merah', 'category' => 'Bumbu', 'unit' => 'kg', 'price' => 40000, 'min_stock_threshold' => 50],
            ['sku' => 'BWP-01', 'name' => 'Bawang Putih', 'category' => 'Bumbu', 'unit' => 'kg', 'price' => 30000, 'min_stock_threshold' => 40],
            ['sku' => 'BRS-01', 'name' => 'Beras Medium', 'category' => 'Sembako', 'unit' => 'kg', 'price' => 15000, 'min_stock_threshold' => 100],
            ['sku' => 'TLR-01', 'name' => 'Telur Ayam', 'category' => 'Protein', 'unit' => 'kg', 'price' => 25000, 'min_stock_threshold' => 60],
            ['sku' => 'MYK-01', 'name' => 'Minyak Goreng', 'category' => 'Sembako', 'unit' => 'liter', 'price' => 18000, 'min_stock_threshold' => 80],
            ['sku' => 'GLP-01', 'name' => 'Gula Pasir', 'category' => 'Sembako', 'unit' => 'kg', 'price' => 17000, 'min_stock_threshold' => 60],
            ['sku' => 'TPG-01', 'name' => 'Tepung Terigu', 'category' => 'Sembako', 'unit' => 'kg', 'price' => 13000, 'min_stock_threshold' => 50],
            ['sku' => 'CBR-01', 'name' => 'Cabai Rawit', 'category' => 'Bumbu', 'unit' => 'kg', 'price' => 48000, 'min_stock_threshold' => 35],
            ['sku' => 'AYM-01', 'name' => 'Ayam Broiler', 'category' => 'Protein', 'unit' => 'kg', 'price' => 36000, 'min_stock_threshold' => 45],
            ['sku' => 'DGS-01', 'name' => 'Daging Sapi', 'category' => 'Protein', 'unit' => 'kg', 'price' => 128000, 'min_stock_threshold' => 25],
            ['sku' => 'KTG-01', 'name' => 'Kentang Dieng', 'category' => 'Sayur', 'unit' => 'kg', 'price' => 19000, 'min_stock_threshold' => 50],
        ];

        $products = [];
        foreach ($productsData as $p) {
            $products[$p['sku']] = Product::create([...$p, 'is_active' => true]);
        }

        // 4. Stok awal 10 cabang x 12 produk = 120 baris stok (termasuk beberapa stok menipis!)
        $lowAlerts = [
            'PLM-01|BWM-01' => 34,
            'JKT-01|CBM-01' => 18,
            'BKS-01|MYK-01' => 28,
            'SBY-01|CBR-01' => 12,
            'MDN-01|TLR-01' => 22,
        ];

        $branchIndex = 0;
        foreach ($branches as $bCode => $branch) {
            $branchIndex++;
            $prodIndex = 0;
            foreach ($products as $sku => $product) {
                $prodIndex++;
                $key = "{$bCode}|{$sku}";
                $qty = $lowAlerts[$key] ?? (round((float) $product->min_stock_threshold * (1.25 + (($branchIndex + $prodIndex) % 5) * 0.35), 0));

                Stock::create([
                    'branch_id' => $branch->id,
                    'product_id' => $product->id,
                    'quantity' => $qty,
                ]);
            }
        }

        // 5. Pelanggan WA Demo
        $customerA = Customer::create(['name' => 'Bu Sari (Resto Nusantara)', 'phone' => '6285100001001', 'role' => 'customer']);
        $customerB = Customer::create(['name' => 'Pak Hendra (Katering Maju)', 'phone' => '6285100001002', 'role' => 'customer']);
        $ownerCustomer = Customer::create(['name' => $owner->name, 'phone' => $owner->phone, 'role' => 'owner']);
        $customers = [$customerA, $customerB];

        // 6. Histori pesanan COMPLETED 4 minggu penuh + minggu berjalan untuk grafik & Moving Average
        $productList = array_values($products);
        $topBranchCodes = ['PLM-01', 'JKT-01', 'BDG-01', 'JKT-02', 'SBY-01'];
        $seq = 100;

        for ($weeksAgo = 4; $weeksAgo >= 0; $weeksAgo--) {
            $weekStart = Carbon::now()->startOfWeek()->subWeeks($weeksAgo);
            $daysInWeek = $weeksAgo === 0 ? max(1, Carbon::now()->dayOfWeekIso) : 7;

            foreach ($topBranchCodes as $bIdx => $bCode) {
                $branch = $branches[$bCode];
                $ordersThisWeek = $weeksAgo === 0 ? 1 : 3;

                for ($o = 0; $o < $ordersThisWeek; $o++) {
                    $seq++;
                    $dayOffset = min($daysInWeek - 1, ($o * 2) % $daysInWeek);
                    $completedAt = $weekStart->copy()->addDays($dayOffset)->setHour(9 + ($o * 3))->setMinute(15);

                    $trendBoost = 1 + ((4 - $weeksAgo) * 0.08);
                    $branchWeight = match ($bCode) {
                        'PLM-01' => 1.35,
                        'JKT-01' => 1.15,
                        'BDG-01' => 0.90,
                        default => 0.65,
                    };

                    $order = Order::create([
                        'order_code' => "ORD-HIST-{$seq}",
                        'customer_id' => $customers[$o % 2]->id,
                        'branch_id' => $branch->id,
                        'status' => 'completed',
                        'total' => 0,
                        'notes' => 'Transaksi historis demo',
                        'completed_at' => $completedAt,
                        'created_at' => $completedAt->copy()->subHours(2),
                        'updated_at' => $completedAt,
                    ]);

                    $total = 0;
                    // Pilih 3 produk dominan agar ranking Top 5 rapi & realistis
                    $chosenIndices = [
                        ($o + $bIdx) % 5,
                        ($o + 1) % 6,
                        (2 + $o) % 8,
                    ];
                    $chosenIndices = array_unique($chosenIndices);

                    foreach ($chosenIndices as $pIdx) {
                        $prod = $productList[$pIdx];
                        $baseQty = match ($pIdx) {
                            0 => 85, // Bawang Merah
                            1 => 62, // Cabai Merah
                            2 => 54, // Bawang Putih
                            3 => 48, // Beras Medium
                            4 => 40, // Telur Ayam
                            default => 28,
                        };
                        $qty = round($baseQty * $trendBoost * $branchWeight);
                        $subtotal = round($qty * (float) $prod->price, 2);
                        $total += $subtotal;

                        OrderItem::create([
                            'order_id' => $order->id,
                            'product_id' => $prod->id,
                            'quantity' => $qty,
                            'price' => $prod->price,
                            'subtotal' => $subtotal,
                        ]);
                    }

                    $order->update(['total' => $total]);
                }
            }
        }

        // 7. Percakapan WA Demo + 2 Approval Pending (1 Pesanan + 1 Bulk Update Region Jabodetabek!)
        $conv = Conversation::create([
            'channel' => 'whatsapp',
            'phone' => $owner->phone,
            'last_active_at' => now()->subMinutes(12),
        ]);

        $msg1 = Message::create([
            'conversation_id' => $conv->id,
            'wa_message_id' => 'DEMO-MSG-001',
            'direction' => 'in',
            'type' => 'text',
            'status' => 'done',
            'content' => 'Tambahkan stok Bawang Merah 50 kg untuk semua cabang Jabodetabek.',
        ]);

        $jabodetabekBranches = Branch::where('region', 'Jabodetabek')->orderBy('id')->get();
        $bwm = $products['BWM-01'];
        $changes = [];
        $itemsPayload = [];
        foreach ($jabodetabekBranches as $jb) {
            $before = (float) Stock::where('branch_id', $jb->id)->where('product_id', $bwm->id)->value('quantity');
            $changes[] = [
                'branch_id' => $jb->id,
                'branch_code' => $jb->code,
                'branch_name' => $jb->name,
                'region' => $jb->region,
                'before' => $before,
                'delta' => 50,
                'after' => $before + 50,
            ];
            $itemsPayload[] = [
                'branch_id' => $jb->id,
                'product_id' => $bwm->id,
                'mode' => 'add',
                'quantity' => 50,
            ];
        }

        $bulkApproval = ApprovalRequest::create([
            'action_type' => 'bulk_stock_adjustment',
            'reference_id' => $bwm->id,
            'conversation_id' => $conv->id,
            'requested_by_phone' => $owner->phone,
            'requested_by_role' => 'owner',
            'title' => "Tambah Bawang Merah ({$jabodetabekBranches->count()} cabang Jabodetabek)",
            'summary_text' => implode("\n", array_map(
                fn ($c) => "• {$c['branch_name']}: {$c['before']} → {$c['after']} kg (+50)",
                $changes
            )) . "\nTotal perubahan bersih: +" . ($jabodetabekBranches->count() * 50) . ' kg',
            'payload' => [
                'product_id' => $bwm->id,
                'product_name' => $bwm->name,
                'unit' => $bwm->unit,
                'mode' => 'add',
                'quantity' => 50,
                'branch_count' => $jabodetabekBranches->count(),
                'total_delta' => $jabodetabekBranches->count() * 50,
                'changes' => $changes,
                'items' => $itemsPayload,
                'note' => 'Restock massal Jabodetabek via Oi AI WhatsApp',
            ],
            'confirm_code' => 'OI42',
            'status' => 'pending',
            'expires_at' => now()->addHours(12),
        ]);

        Message::create([
            'conversation_id' => $conv->id,
            'wa_message_id' => 'DEMO-MSG-002',
            'direction' => 'out',
            'type' => 'text',
            'status' => 'done',
            'content' => "Siap bos! Preview tambah Bawang Merah +50 kg di {$jabodetabekBranches->count()} cabang Jabodetabek sudah siap (kode OI42). Balas YA untuk eksekusi, atau setujui lewat Dashboard Approval Engine.",
        ]);

        // Pending Order #1
        $pendingOrder = Order::create([
            'order_code' => 'ORD-PEND-201',
            'customer_id' => $customerA->id,
            'branch_id' => $branches['PLM-01']->id,
            'status' => 'pending_approval',
            'total' => 20 * 35000,
            'notes' => 'Draf pesanan dari WhatsApp Bu Sari',
        ]);
        OrderItem::create([
            'order_id' => $pendingOrder->id,
            'product_id' => $bwm->id,
            'quantity' => 20,
            'price' => 35000,
            'subtotal' => 700000,
        ]);
        ApprovalRequest::create([
            'action_type' => 'approve_order',
            'reference_id' => $pendingOrder->id,
            'requested_by_phone' => $customerA->phone,
            'requested_by_role' => 'customer',
            'title' => "Pesanan ORD-PEND-201 — Palembang Pusat",
            'summary_text' => "• Bawang Merah: 20 kg (Rp 700.000)\nTotal: Rp 700.000",
            'payload' => [
                'order_id' => $pendingOrder->id,
                'order_code' => 'ORD-PEND-201',
                'branch_id' => $branches['PLM-01']->id,
                'branch_name' => 'Palembang Pusat',
                'total' => 700000,
            ],
            'confirm_code' => 'OR21',
            'status' => 'pending',
            'expires_at' => now()->addHours(24),
        ]);

        // Sample Stock Movement & Agent Audit Logs (bukti efisiensi token budget ~$4)
        StockMovement::create([
            'branch_id' => $branches['BDG-01']->id,
            'product_id' => $products['BWP-01']->id,
            'type' => 'in',
            'qty_before' => 60,
            'qty_delta' => 50,
            'qty_after' => 110,
            'actor_type' => 'ai_confirmed',
            'actor_id' => $owner->id,
            'reference_type' => 'manual_seed',
            'note' => 'Restock pagi Bandung Dago dikonfirmasi Owner',
        ]);

        AgentLog::create([
            'conversation_id' => $conv->id,
            'message_id' => $msg1->id,
            'approval_request_id' => $bulkApproval->id,
            'actor_phone' => $owner->phone,
            'actor_role' => 'owner',
            'tool_name' => 'propose_bulk_stock_adjustment',
            'input' => ['product' => 'Bawang Merah', 'mode' => 'add', 'quantity' => 50, 'region' => 'Jabodetabek'],
            'output' => ['status' => 'awaiting_owner_confirmation', 'branch_count' => $jabodetabekBranches->count(), 'confirm_code' => 'OI42'],
            'prompt_tokens' => 740,
            'completion_tokens' => 185,
            'estimated_cost_usd' => 0.000403,
            'latency_ms' => 1120,
            'status' => 'success',
        ]);

        AgentLog::create([
            'conversation_id' => $conv->id,
            'actor_phone' => $customerA->phone,
            'actor_role' => 'customer',
            'tool_name' => 'get_stock',
            'input' => ['product' => 'Bawang Merah', 'branch' => 'Palembang'],
            'output' => ['found' => true, 'quantity' => 34, 'unit' => 'kg'],
            'prompt_tokens' => 520,
            'completion_tokens' => 94,
            'estimated_cost_usd' => 0.000244,
            'latency_ms' => 640,
            'status' => 'success',
        ]);

        // Singleton WA session row
        WaSession::primary();
    }
}
