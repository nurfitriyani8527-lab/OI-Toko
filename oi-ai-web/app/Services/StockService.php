<?php

namespace App\Services;

use App\Models\Stock;
use App\Models\StockMovement;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class StockService
{
    public function adjustSingle(
        int $branchId,
        int $productId,
        string $mode,
        float $quantity,
        string $actorType,
        ?int $actorId,
        ?string $referenceType = null,
        ?int $referenceId = null,
        ?string $note = null
    ): StockMovement {
        if ($quantity < 0) {
            throw new RuntimeException('Kuantitas stok tidak boleh negatif.');
        }

        return DB::transaction(function () use (
            $branchId,
            $productId,
            $mode,
            $quantity,
            $actorType,
            $actorId,
            $referenceType,
            $referenceId,
            $note
        ) {
            $stock = Stock::firstOrCreate(
                ['branch_id' => $branchId, 'product_id' => $productId],
                ['quantity' => 0]
            );

            $locked = Stock::where('id', $stock->id)->lockForUpdate()->firstOrFail();
            $before = (float) $locked->quantity;

            $after = match ($mode) {
                'add' => $before + $quantity,
                'subtract' => $before - $quantity,
                'set' => $quantity,
                default => throw new RuntimeException("Mode perubahan stok tidak valid: {$mode}"),
            };

            if ($after < 0) {
                throw new RuntimeException("Stok tidak mencukupi (tersedia {$before}, tidak dapat dikurangi {$quantity}).");
            }

            $delta = $after - $before;
            $locked->update(['quantity' => round($after, 2)]);

            $movementType = match ($mode) {
                'add' => 'in',
                'subtract' => 'out',
                default => 'adjustment',
            };

            return StockMovement::create([
                'branch_id' => $branchId,
                'product_id' => $productId,
                'type' => $movementType,
                'qty_before' => round($before, 2),
                'qty_delta' => round($delta, 2),
                'qty_after' => round($after, 2),
                'actor_type' => $actorType,
                'actor_id' => $actorId,
                'reference_type' => $referenceType,
                'reference_id' => $referenceId,
                'note' => $note,
            ]);
        });
    }

    /**
     * Eksekusi perubahan stok massal dalam 1 transaksi atomik.
     * Target selalu diurutkan (branch_id, product_id) agar anti-deadlock.
     *
     * @param  array<int, array{branch_id:int, product_id:int, mode:string, quantity:float}>  $items
     * @return array<int, array<string, mixed>>
     */
    public function applyBulkInCurrentTransaction(
        array $items,
        string $actorType,
        ?int $actorId,
        string $referenceType,
        ?int $referenceId,
        string $note
    ): array {
        usort($items, function ($a, $b) {
            return [$a['branch_id'], $a['product_id']] <=> [$b['branch_id'], $b['product_id']];
        });

        $applied = [];
        foreach ($items as $item) {
            $branchId = (int) $item['branch_id'];
            $productId = (int) $item['product_id'];
            $mode = (string) ($item['mode'] ?? 'add');
            $qty = (float) ($item['quantity'] ?? 0);

            if ($qty < 0) {
                throw new RuntimeException('Kuantitas tidak boleh negatif.');
            }

            $stock = Stock::firstOrCreate(
                ['branch_id' => $branchId, 'product_id' => $productId],
                ['quantity' => 0]
            );

            $locked = Stock::where('id', $stock->id)->lockForUpdate()->firstOrFail();
            $before = (float) $locked->quantity;

            $after = match ($mode) {
                'add' => $before + $qty,
                'subtract' => $before - $qty,
                'set' => $qty,
                default => throw new RuntimeException("Mode tidak valid: {$mode}"),
            };

            if ($after < 0) {
                throw new RuntimeException("Stok cabang #{$branchId} produk #{$productId} tidak mencukupi (tersedia {$before}).");
            }

            $delta = $after - $before;
            $locked->update(['quantity' => round($after, 2)]);

            StockMovement::create([
                'branch_id' => $branchId,
                'product_id' => $productId,
                'type' => $mode === 'add' ? 'in' : ($mode === 'subtract' ? 'out' : 'adjustment'),
                'qty_before' => round($before, 2),
                'qty_delta' => round($delta, 2),
                'qty_after' => round($after, 2),
                'actor_type' => $actorType,
                'actor_id' => $actorId,
                'reference_type' => $referenceType,
                'reference_id' => $referenceId,
                'note' => $note,
            ]);

            $applied[] = [
                'branch_id' => $branchId,
                'product_id' => $productId,
                'before' => round($before, 2),
                'delta' => round($delta, 2),
                'after' => round($after, 2),
            ];
        }

        return $applied;
    }
}
