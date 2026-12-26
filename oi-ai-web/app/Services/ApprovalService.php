<?php

namespace App\Services;

use App\Models\AgentLog;
use App\Models\ApprovalRequest;
use App\Models\Branch;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\Stock;
use App\Models\StockMovement;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

class ApprovalService
{
    public function __construct(private readonly StockService $stockService)
    {
    }

    /**
     * Membuat draf pesanan multi-item + approval_request tanpa memotong stok.
     *
     * @param  array<int, array{product_id:int, quantity:float}>  $items
     */
    public function createOrderDraft(
        int $customerId,
        int $branchId,
        array $items,
        string $requestedByPhone,
        string $requestedByRole,
        ?int $conversationId = null,
        ?string $notes = null
    ): array {
        if (empty($items)) {
            throw new RuntimeException('Daftar barang pesanan tidak boleh kosong.');
        }

        return DB::transaction(function () use (
            $customerId,
            $branchId,
            $items,
            $requestedByPhone,
            $requestedByRole,
            $conversationId,
            $notes
        ) {
            $branch = Branch::where('id', $branchId)->where('is_active', true)->firstOrFail();
            $orderCode = 'ORD-' . now()->format('ymd') . '-' . strtoupper(Str::random(4));
            $total = 0;
            $lines = [];
            $previewItems = [];

            foreach ($items as $item) {
                $qty = round((float) ($item['quantity'] ?? 0), 2);
                if ($qty <= 0 || $qty > 100000) {
                    throw new RuntimeException('Kuantitas pesanan harus lebih dari 0.');
                }

                $product = Product::where('id', (int) $item['product_id'])->where('is_active', true)->firstOrFail();
                $stock = Stock::where('branch_id', $branch->id)->where('product_id', $product->id)->first();
                $available = (float) ($stock?->quantity ?? 0);

                if ($available < $qty) {
                    throw new RuntimeException(
                        "Stok {$product->name} di {$branch->name} tidak cukup (tersedia {$available} {$product->unit}, diminta {$qty} {$product->unit})."
                    );
                }

                $price = (float) $product->price;
                $subtotal = round($price * $qty, 2);
                $total += $subtotal;

                $lines[] = [
                    'product_id' => $product->id,
                    'quantity' => $qty,
                    'price' => $price,
                    'subtotal' => $subtotal,
                ];

                $previewItems[] = [
                    'product_id' => $product->id,
                    'product_name' => $product->name,
                    'unit' => $product->unit,
                    'quantity' => $qty,
                    'price' => $price,
                    'subtotal' => $subtotal,
                    'current_stock' => $available,
                ];
            }

            $order = Order::create([
                'order_code' => $orderCode,
                'customer_id' => $customerId,
                'branch_id' => $branch->id,
                'status' => 'pending_approval',
                'total' => round($total, 2),
                'notes' => $notes,
            ]);

            foreach ($lines as $line) {
                OrderItem::create(['order_id' => $order->id, ...$line]);
            }

            $summaryLines = array_map(
                fn ($i) => "• {$i['product_name']}: {$i['quantity']} {$i['unit']} (Rp " . number_format($i['subtotal'], 0, ',', '.') . ')',
                $previewItems
            );

            $approval = ApprovalRequest::create([
                'action_type' => 'approve_order',
                'reference_id' => $order->id,
                'conversation_id' => $conversationId,
                'requested_by_phone' => $requestedByPhone,
                'requested_by_role' => $requestedByRole,
                'title' => "Pesanan {$orderCode} — {$branch->name}",
                'summary_text' => implode("\n", $summaryLines) . "\nTotal: Rp " . number_format($total, 0, ',', '.'),
                'payload' => [
                    'order_id' => $order->id,
                    'order_code' => $orderCode,
                    'branch_id' => $branch->id,
                    'branch_name' => $branch->name,
                    'total' => round($total, 2),
                    'items' => $previewItems,
                ],
                'confirm_code' => strtoupper(Str::random(4)),
                'status' => 'pending',
                'expires_at' => now()->addHours(24),
            ]);

            return [
                'order' => $order,
                'approval' => $approval,
                'preview_items' => $previewItems,
            ];
        });
    }

    /**
     * Membuat usulan perubahan stok massal (1 produk x 1-100+ cabang) untuk dikonfirmasi Owner.
     *
     * @param  array<int, int>  $branchIds
     */
    public function createBulkStockProposal(
        int $productId,
        array $branchIds,
        string $mode,
        float $quantity,
        string $requestedByPhone,
        string $requestedByRole,
        ?int $conversationId = null,
        ?string $note = null
    ): array {
        return $this->createMultiProductBulkStockProposal(
            productIds: [$productId],
            branchIds: $branchIds,
            mode: $mode,
            quantity: $quantity,
            requestedByPhone: $requestedByPhone,
            requestedByRole: $requestedByRole,
            conversationId: $conversationId,
            note: $note,
            onlyZeroStock: false
        );
    }

    /**
     * Membuat usulan perubahan stok massal untuk 1 atau BANYAK produk (termasuk semua produk)
     * sekaligus di 1 hingga 100+ cabang dalam 1 proposal atomik.
     *
     * @param  array<int, int>  $productIds
     * @param  array<int, int>  $branchIds
     */
    public function createMultiProductBulkStockProposal(
        array $productIds,
        array $branchIds,
        string $mode,
        float $quantity,
        string $requestedByPhone,
        string $requestedByRole,
        ?int $conversationId = null,
        ?string $note = null,
        bool $onlyZeroStock = false
    ): array {
        if (!in_array($mode, ['add', 'subtract', 'set'], true)) {
            throw new RuntimeException('Mode harus add, subtract, atau set.');
        }
        if ($quantity <= 0 && $mode !== 'set') {
            throw new RuntimeException('Kuantitas harus lebih besar dari 0.');
        }
        if ($quantity < 0 || $quantity > 1000000) {
            throw new RuntimeException('Kuantitas tidak valid.');
        }

        $productIds = array_values(array_unique(array_map('intval', $productIds)));
        $branchIds = array_values(array_unique(array_map('intval', $branchIds)));
        if (empty($productIds)) {
            throw new RuntimeException('Tidak ada produk yang cocok.');
        }
        if (empty($branchIds)) {
            throw new RuntimeException('Tidak ada cabang yang cocok.');
        }

        $products = Product::whereIn('id', $productIds)->where('is_active', true)->orderBy('name')->get();
        $branches = Branch::whereIn('id', $branchIds)->where('is_active', true)->orderBy('id')->get();
        if ($products->isEmpty()) {
            throw new RuntimeException('Produk aktif tidak ditemukan.');
        }
        if ($branches->isEmpty()) {
            throw new RuntimeException('Cabang aktif tidak ditemukan.');
        }

        $existingMap = [];
        $stockRows = Stock::whereIn('branch_id', $branches->pluck('id'))
            ->whereIn('product_id', $products->pluck('id'))
            ->get(['branch_id', 'product_id', 'quantity']);
        foreach ($stockRows as $row) {
            $existingMap["{$row->branch_id}:{$row->product_id}"] = (float) $row->quantity;
        }

        $changes = [];
        $itemsPayload = [];
        $totalDelta = 0.0;
        $affectedBranchIds = [];
        $affectedProductIds = [];

        foreach ($branches as $branch) {
            foreach ($products as $product) {
                $before = (float) ($existingMap["{$branch->id}:{$product->id}"] ?? 0);
                if ($onlyZeroStock && $before > 0) {
                    continue;
                }

                $after = match ($mode) {
                    'add' => $before + $quantity,
                    'subtract' => $before - $quantity,
                    'set' => $quantity,
                };

                if ($after < 0) {
                    throw new RuntimeException("Cabang {$branch->name} hanya memiliki {$before} {$product->unit} {$product->name}, tidak bisa dikurangi {$quantity}.");
                }

                $delta = $after - $before;
                $totalDelta += $delta;
                $affectedBranchIds[$branch->id] = true;
                $affectedProductIds[$product->id] = true;

                $changes[] = [
                    'branch_id' => $branch->id,
                    'branch_code' => $branch->code,
                    'branch_name' => $branch->name,
                    'region' => $branch->region,
                    'product_id' => $product->id,
                    'product_name' => $product->name,
                    'unit' => $product->unit,
                    'before' => round($before, 2),
                    'delta' => round($delta, 2),
                    'after' => round($after, 2),
                ];

                $itemsPayload[] = [
                    'branch_id' => $branch->id,
                    'product_id' => $product->id,
                    'mode' => $mode,
                    'quantity' => round($quantity, 2),
                ];
            }
        }

        if (empty($itemsPayload)) {
            throw new RuntimeException('Tidak ada item stok yang perlu diubah sesuai filter (mis. semua produk di cabang target sudah terisi).');
        }

        $modeLabel = match ($mode) {
            'add' => 'Tambah',
            'subtract' => 'Kurangi',
            'set' => 'Set',
        };

        $isSingleProduct = count($affectedProductIds) === 1;
        $isSingleBranch = count($affectedBranchIds) === 1;
        $firstProduct = $products->firstWhere('id', array_key_first($affectedProductIds)) ?? $products->first();
        $firstBranch = $branches->firstWhere('id', array_key_first($affectedBranchIds)) ?? $branches->first();

        $productLabel = $isSingleProduct
            ? $firstProduct->name
            : (count($affectedProductIds) . ' produk');
        $branchLabel = $isSingleBranch
            ? $firstBranch->name
            : (count($affectedBranchIds) . ' cabang');
        $unitSuffix = $isSingleProduct ? $firstProduct->unit : 'unit';

        $previewSlice = array_slice($changes, 0, 8);
        $summaryLines = array_map(function ($c) use ($isSingleProduct, $isSingleBranch) {
            $deltaStr = ($c['delta'] >= 0 ? '+' : '') . $c['delta'];
            if ($isSingleProduct) {
                return "• {$c['branch_name']}: {$c['before']} → {$c['after']} {$c['unit']} ({$deltaStr})";
            }
            if ($isSingleBranch) {
                return "• {$c['product_name']}: {$c['before']} → {$c['after']} {$c['unit']} ({$deltaStr})";
            }
            return "• {$c['branch_name']} — {$c['product_name']}: {$c['before']} → {$c['after']} {$c['unit']} ({$deltaStr})";
        }, $previewSlice);

        if (count($changes) > 8) {
            $remaining = count($changes) - 8;
            $summaryLines[] = "• ... dan {$remaining} item lainnya";
        }
        $summaryLines[] = 'Total perubahan bersih: ' . ($totalDelta >= 0 ? '+' : '') . round($totalDelta, 2) . " {$unitSuffix}";

        $confirmCode = strtoupper(Str::random(4));
        $ttl = (int) config('oi_ai.approval_ttl_minutes', 15);

        $approval = ApprovalRequest::create([
            'action_type' => 'bulk_stock_adjustment',
            'reference_id' => $isSingleProduct ? $firstProduct->id : null,
            'conversation_id' => $conversationId,
            'requested_by_phone' => $requestedByPhone,
            'requested_by_role' => $requestedByRole,
            'title' => "{$modeLabel} {$productLabel} ({$branchLabel})",
            'summary_text' => implode("\n", $summaryLines),
            'payload' => [
                'product_id' => $isSingleProduct ? $firstProduct->id : null,
                'product_name' => $productLabel,
                'product_count' => count($affectedProductIds),
                'unit' => $unitSuffix,
                'mode' => $mode,
                'quantity' => round($quantity, 2),
                'branch_count' => count($affectedBranchIds),
                'branch_label' => $branchLabel,
                'item_count' => count($itemsPayload),
                'total_delta' => round($totalDelta, 2),
                'changes' => $changes,
                'items' => $itemsPayload,
                'note' => $note ?: "Bulk update via {$requestedByRole}",
            ],
            'confirm_code' => $confirmCode,
            'status' => 'pending',
            'expires_at' => now()->addMinutes($ttl),
        ]);

        return [
            'approval' => $approval,
            'branch_count' => count($affectedBranchIds),
            'branch_label' => $branchLabel,
            'product_count' => count($affectedProductIds),
            'product_label' => $productLabel,
            'item_count' => count($itemsPayload),
            'total_delta' => round($totalDelta, 2),
            'summary_text' => implode("\n", $summaryLines),
            'confirm_code' => $confirmCode,
            'expires_in_minutes' => $ttl,
        ];
    }

    public function approve(
        int $approvalId,
        ?int $approverUserId,
        string $via = 'web',
        ?string $note = null
    ): array {
        return DB::transaction(function () use ($approvalId, $approverUserId, $via, $note) {
            $approval = ApprovalRequest::where('id', $approvalId)->lockForUpdate()->firstOrFail();

            if ($approval->status !== 'pending') {
                throw new RuntimeException("Permintaan ini sudah berstatus '{$approval->status}' dan tidak dapat diproses ulang.");
            }

            if ($approval->expires_at && $approval->expires_at->isPast()) {
                $approval->update(['status' => 'expired']);
                throw new RuntimeException('Permintaan sudah kedaluwarsa. Silakan buat ulang.');
            }

            $result = [];

            if ($approval->action_type === 'approve_order') {
                $order = Order::with('items.product')
                    ->where('id', $approval->reference_id)
                    ->lockForUpdate()
                    ->firstOrFail();

                if ($order->status !== 'pending_approval') {
                    throw new RuntimeException("Pesanan {$order->order_code} sudah berstatus '{$order->status}'.");
                }

                // Kunci stok terurut berdasarkan product_id untuk mencegah deadlock
                $items = $order->items->sortBy('product_id')->values();
                foreach ($items as $item) {
                    $stock = Stock::where('branch_id', $order->branch_id)
                        ->where('product_id', $item->product_id)
                        ->lockForUpdate()
                        ->first();

                    $before = (float) ($stock?->quantity ?? 0);
                    $qty = (float) $item->quantity;

                    if (!$stock || $before < $qty) {
                        $prodName = $item->product?->name ?? "Produk #{$item->product_id}";
                        throw new RuntimeException("Stok aktual {$prodName} tidak mencukupi (tersedia {$before}, dibutuhkan {$qty}).");
                    }

                    $after = round($before - $qty, 2);
                    $stock->update(['quantity' => $after]);

                    StockMovement::create([
                        'branch_id' => $order->branch_id,
                        'product_id' => $item->product_id,
                        'type' => 'order',
                        'qty_before' => $before,
                        'qty_delta' => -$qty,
                        'qty_after' => $after,
                        'actor_type' => $via === 'whatsapp' ? 'ai_confirmed' : 'user',
                        'actor_id' => $approverUserId,
                        'reference_type' => 'order',
                        'reference_id' => $order->id,
                        'note' => "Persetujuan pesanan {$order->order_code}",
                    ]);
                }

                $order->update(['status' => 'approved']);
                $result = ['order_code' => $order->order_code, 'new_status' => 'approved'];
            } elseif ($approval->action_type === 'bulk_stock_adjustment') {
                $payload = $approval->payload ?? [];
                $items = $payload['items'] ?? [];
                if (empty($items)) {
                    throw new RuntimeException('Data item perubahan stok kosong.');
                }

                $applied = $this->stockService->applyBulkInCurrentTransaction(
                    $items,
                    $via === 'whatsapp' ? 'ai_confirmed' : 'user',
                    $approverUserId,
                    'approval_request',
                    $approval->id,
                    (string) ($payload['note'] ?? $approval->title)
                );

                $result = [
                    'updated_items' => count($applied),
                    'updated_branches' => (int) ($payload['branch_count'] ?? count($applied)),
                    'updated_products' => (int) ($payload['product_count'] ?? 1),
                    'branch_label' => (string) ($payload['branch_label'] ?? ((int) ($payload['branch_count'] ?? count($applied)) . ' cabang')),
                    'product_name' => $payload['product_name'] ?? '',
                    'unit' => (string) ($payload['unit'] ?? 'unit'),
                    'total_delta' => $payload['total_delta'] ?? 0,
                ];
            } else {
                throw new RuntimeException("Tipe approval tidak dikenal: {$approval->action_type}");
            }

            $approval->update([
                'status' => 'approved',
                'approved_by' => $approverUserId,
                'approved_via' => $via,
                'decision_note' => $note,
                'executed_at' => now(),
            ]);

            AgentLog::create([
                'conversation_id' => $approval->conversation_id,
                'approval_request_id' => $approval->id,
                'actor_phone' => $approval->requested_by_phone,
                'actor_role' => 'owner',
                'tool_name' => "approval_execute:{$approval->action_type}",
                'input' => ['approval_id' => $approval->id, 'via' => $via],
                'output' => $result,
                'status' => 'success',
            ]);

            return [
                'approval' => $approval->fresh(),
                'result' => $result,
            ];
        });
    }

    public function reject(
        int $approvalId,
        ?int $approverUserId,
        string $via = 'web',
        ?string $note = null
    ): ApprovalRequest {
        return DB::transaction(function () use ($approvalId, $approverUserId, $via, $note) {
            $approval = ApprovalRequest::where('id', $approvalId)->lockForUpdate()->firstOrFail();

            if ($approval->status !== 'pending') {
                throw new RuntimeException("Permintaan ini sudah berstatus '{$approval->status}'.");
            }

            if ($approval->action_type === 'approve_order' && $approval->reference_id) {
                Order::where('id', $approval->reference_id)
                    ->where('status', 'pending_approval')
                    ->update(['status' => 'rejected']);
            }

            $approval->update([
                'status' => 'rejected',
                'approved_by' => $approverUserId,
                'approved_via' => $via,
                'decision_note' => $note,
                'executed_at' => now(),
            ]);

            AgentLog::create([
                'conversation_id' => $approval->conversation_id,
                'approval_request_id' => $approval->id,
                'actor_phone' => $approval->requested_by_phone,
                'actor_role' => 'owner',
                'tool_name' => "approval_reject:{$approval->action_type}",
                'input' => ['approval_id' => $approval->id, 'via' => $via, 'note' => $note],
                'output' => ['status' => 'rejected'],
                'status' => 'success',
            ]);

            return $approval->fresh();
        });
    }
}
