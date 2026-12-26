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
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;

class OrderPaymentService
{
    public const STATUS_LABELS = [
        'awaiting_payment' => 'Menunggu Pembayaran',
        'awaiting_verification' => 'Menunggu ACC Pemilik',
        'pending_approval' => 'Menunggu Konfirmasi',
        'approved' => 'Disetujui',
        'completed' => 'Lunas & Di-ACC',
        'rejected' => 'Ditolak',
    ];

    public function __construct(private readonly AppSettingService $settings)
    {
    }

    /**
     * Membuat pesanan pembeli + invoice unik OI-YYYYMMDD-XXXX + tautan bayar privat SHA-256.
     * Harga dihitung 100% dari database (tidak pernah percaya harga client).
     *
     * @param  array<int, array{product_id:int, quantity:float}>  $items
     */
    public function createCustomerOrder(
        int $customerId,
        int $branchId,
        array $items,
        ?string $notes = null,
        ?string $paymentMethod = null
    ): array {
        if (empty($items)) {
            throw new RuntimeException('Daftar barang pesanan tidak boleh kosong.');
        }

        return DB::transaction(function () use ($customerId, $branchId, $items, $notes, $paymentMethod) {
            $branch = Branch::where('id', $branchId)->where('is_active', true)->firstOrFail();

            do {
                $rand = strtoupper(Str::random(4));
                $invoiceCode = 'OI-' . now()->format('Ymd') . '-' . $rand;
            } while (Order::where('invoice_code', $invoiceCode)->orWhere('order_code', $invoiceCode)->exists());

            $rawToken = bin2hex(random_bytes(20));
            $tokenHash = hash('sha256', $rawToken);

            $total = 0;
            $lines = [];
            $previewItems = [];

            foreach ($items as $item) {
                $qty = round((float) ($item['quantity'] ?? 0), 2);
                if (!is_finite($qty) || $qty <= 0 || $qty > 100000) {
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
                ];
            }

            $method = in_array($paymentMethod, ['qris', 'transfer'], true) ? $paymentMethod : null;

            $order = Order::create([
                'order_code' => $invoiceCode,
                'invoice_code' => $invoiceCode,
                'payment_token_hash' => $tokenHash,
                'customer_id' => $customerId,
                'branch_id' => $branch->id,
                'status' => 'awaiting_payment',
                'payment_method' => $method,
                'total' => round($total, 2),
                'notes' => $notes ? mb_substr(trim($notes), 0, 500) : null,
            ]);

            foreach ($lines as $line) {
                OrderItem::create(['order_id' => $order->id, ...$line]);
            }

            $paymentUrl = url("/bayar/{$rawToken}");
            $payment = $this->settings->paymentInfo();

            return [
                'order' => $order->fresh(['items.product', 'branch', 'customer']),
                'invoice_code' => $invoiceCode,
                'payment_token' => $rawToken,
                'payment_url' => $paymentUrl,
                'preview_items' => $previewItems,
                'payment_info' => $payment,
                'wa_invoice_message' => $this->formatWhatsAppInvoiceMessage($order, $branch, $previewItems, $paymentUrl, $payment),
            ];
        });
    }

    /**
     * Unggah bukti pembayaran secara aman (validasi MIME biner, simpan di disk private non-publik).
     */
    public function uploadProof(Order $order, UploadedFile $file, string $method, ?string $note = null): Order
    {
        if (!in_array($order->status, ['awaiting_payment', 'awaiting_verification', 'rejected', 'pending_approval'], true)) {
            throw new RuntimeException('Pesanan ini sudah lunas/disetujui sehingga bukti tidak perlu diunggah lagi.');
        }

        if (!in_array($method, ['qris', 'transfer'], true)) {
            throw new RuntimeException('Metode pembayaran harus QRIS atau Transfer Bank.');
        }

        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        $realMime = $finfo ? finfo_file($finfo, $file->getRealPath()) : null;
        if ($finfo) {
            finfo_close($finfo);
        }

        $allowed = [
            'image/jpeg' => 'jpg',
            'image/png' => 'png',
            'image/webp' => 'webp',
        ];

        if (!$realMime || !isset($allowed[$realMime])) {
            throw new RuntimeException('Bukti pembayaran wajib berupa gambar JPG, PNG, atau WEBP yang valid.');
        }

        if ($file->getSize() > 4 * 1024 * 1024) {
            throw new RuntimeException('Ukuran file bukti maksimal 4 MB.');
        }

        $filename = 'proof_' . bin2hex(random_bytes(16)) . '.' . $allowed[$realMime];
        $path = $file->storeAs('payment-proofs', $filename, 'local');
        if (!$path) {
            throw new RuntimeException('Gagal menyimpan file bukti pembayaran.');
        }

        // Hapus bukti lama hanya jika memang milik pesanan ini & ada di disk local
        $oldPath = $order->payment_proof_path;
        if ($oldPath && str_starts_with($oldPath, 'payment-proofs/') && Storage::disk('local')->exists($oldPath)) {
            Storage::disk('local')->delete($oldPath);
        }

        $order->update([
            'payment_method' => $method,
            'payment_proof_path' => $path,
            'payment_proof_note' => $note ? mb_substr(trim($note), 0, 255) : null,
            'payment_uploaded_at' => now(),
            'rejection_reason' => null,
            'status' => 'awaiting_verification',
        ]);

        return $order->fresh(['items.product', 'branch', 'customer']);
    }

    /**
     * ACC pembayaran & potong stok secara atomik + anti double-ACC.
     */
    public function approveOrderPayment(
        int $orderId,
        ?int $verifierUserId,
        string $via = 'web',
        ?string $note = null
    ): Order {
        return DB::transaction(function () use ($orderId, $verifierUserId, $via, $note) {
            $order = Order::with('items.product', 'branch')
                ->where('id', $orderId)
                ->lockForUpdate()
                ->firstOrFail();

            if (in_array($order->status, ['completed', 'approved'], true)) {
                throw new RuntimeException("Invoice {$order->invoice_code} sudah pernah di-ACC sebelumnya.");
            }

            if ($order->status === 'rejected') {
                throw new RuntimeException("Invoice {$order->invoice_code} berstatus ditolak. Minta pembeli unggah bukti baru dulu.");
            }

            // Kunci stok terurut berdasarkan product_id agar bebas deadlock
            $items = $order->items->sortBy('product_id')->values();
            foreach ($items as $item) {
                $stock = Stock::where('branch_id', $order->branch_id)
                    ->where('product_id', $item->product_id)
                    ->lockForUpdate()
                    ->first();

                $before = (float) ($stock?->quantity ?? 0);
                $qty = (float) $item->quantity;

                if (!$stock || $before < $qty) {
                    $pName = $item->product?->name ?? "Produk #{$item->product_id}";
                    throw new RuntimeException("Stok {$pName} tidak mencukupi (sisa {$before}, butuh {$qty}).");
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
                    'actor_id' => $verifierUserId,
                    'reference_type' => 'order',
                    'reference_id' => $order->id,
                    'note' => "ACC pembayaran {$order->invoice_code}",
                ]);
            }

            $order->update([
                'status' => 'completed',
                'verified_by' => $verifierUserId,
                'verified_at' => now(),
                'completed_at' => now(),
                'rejection_reason' => null,
            ]);

            // Sinkronkan approval_requests lama agar bot WA/telepon tidak lagi mengira pesanan ini pending
            ApprovalRequest::where('reference_id', $order->id)
                ->whereIn('action_type', ['approve_order', 'approve_payment', 'reject_payment'])
                ->where('status', 'pending')
                ->update([
                    'status' => 'approved',
                    'approved_by' => $verifierUserId,
                    'approved_via' => $via,
                    'decision_note' => $note ?: "Disinkronkan dari ACC pembayaran {$order->invoice_code}",
                    'executed_at' => now(),
                ]);

            AgentLog::create([
                'actor_role' => 'owner',
                'tool_name' => 'payment_approve',
                'input' => ['order_id' => $order->id, 'invoice_code' => $order->invoice_code, 'via' => $via, 'note' => $note],
                'output' => ['status' => 'completed', 'total' => (float) $order->total],
                'status' => 'success',
            ]);

            return $order->fresh(['items.product', 'branch', 'customer', 'verifier']);
        });
    }

    /**
     * Tolak bukti pembayaran tanpa memotong stok (pembeli masih bisa unggah ulang).
     */
    public function rejectOrderPayment(
        int $orderId,
        ?int $verifierUserId,
        string $via = 'web',
        ?string $reason = null
    ): Order {
        return DB::transaction(function () use ($orderId, $verifierUserId, $via, $reason) {
            $order = Order::where('id', $orderId)->lockForUpdate()->firstOrFail();

            if (in_array($order->status, ['completed', 'approved'], true)) {
                throw new RuntimeException("Invoice {$order->invoice_code} sudah lunas dan tidak dapat ditolak.");
            }

            $cleanReason = trim((string) ($reason ?: 'Bukti pembayaran belum valid atau nominal belum sesuai.'));
            $order->update([
                'status' => 'rejected',
                'verified_by' => $verifierUserId,
                'verified_at' => now(),
                'rejection_reason' => mb_substr($cleanReason, 0, 255),
            ]);

            ApprovalRequest::where('reference_id', $order->id)
                ->whereIn('action_type', ['approve_order', 'approve_payment', 'reject_payment'])
                ->where('status', 'pending')
                ->update([
                    'status' => 'rejected',
                    'approved_by' => $verifierUserId,
                    'approved_via' => $via,
                    'decision_note' => mb_substr($cleanReason, 0, 255),
                    'executed_at' => now(),
                ]);

            AgentLog::create([
                'actor_role' => 'owner',
                'tool_name' => 'payment_reject',
                'input' => ['order_id' => $order->id, 'invoice_code' => $order->invoice_code, 'via' => $via],
                'output' => ['status' => 'rejected', 'reason' => $cleanReason],
                'status' => 'success',
            ]);

            return $order->fresh(['items.product', 'branch', 'customer', 'verifier']);
        });
    }

    public function findByRawToken(string $rawToken): ?Order
    {
        if (!preg_match('/^[a-f0-9]{20,80}$/i', $rawToken)) {
            return null;
        }
        $hash = hash('sha256', $rawToken);
        return Order::with(['items.product', 'branch', 'customer'])
            ->where('payment_token_hash', $hash)
            ->first();
    }

    public function findForTracking(string $invoiceCode, string $phoneOrLast4, bool $bypassPhoneCheck = false): ?Order
    {
        $code = strtoupper(trim($invoiceCode));
        if ($code === '') {
            return null;
        }

        $order = Order::with(['items.product', 'branch', 'customer'])
            ->where(function ($q) use ($code) {
                $q->where('invoice_code', $code)->orWhere('order_code', $code);
            })
            ->first();

        if (!$order) {
            return null;
        }

        if ($bypassPhoneCheck) {
            return $order;
        }

        $digits = preg_replace('/\D+/', '', $phoneOrLast4);
        $custDigits = preg_replace('/\D+/', '', (string) ($order->customer?->phone ?? ''));

        if ($digits === '' || strlen($digits) < 4 || $custDigits === '') {
            return null;
        }

        if (str_ends_with($custDigits, substr($digits, -4))) {
            return $order;
        }

        return null;
    }

    public function formatWhatsAppInvoiceMessage(
        Order $order,
        Branch $branch,
        array $items,
        string $paymentUrl,
        array $payment
    ): string {
        $lines = [
            "🧾 *Invoice Pesanan {$order->invoice_code}*",
            "📍 Cabang: {$branch->name} ({$branch->city})",
            '',
            '*Rincian Pesanan:*',
        ];
        foreach ($items as $item) {
            $sub = number_format((float) $item['subtotal'], 0, ',', '.');
            $lines[] = "• {$item['product_name']}: {$item['quantity']} {$item['unit']} — Rp {$sub}";
        }
        $totalFmt = number_format((float) $order->total, 0, ',', '.');
        $lines[] = '';
        $lines[] = "💰 *Total Tagihan:* Rp {$totalFmt}";

        if (!empty($payment['has_bank'])) {
            $lines[] = "🏦 Transfer: {$payment['bank_name']} · {$payment['bank_account']}" .
                ($payment['bank_holder'] ? " a/n {$payment['bank_holder']}" : '');
        }
        if (!empty($payment['has_qris'])) {
            $lines[] = '📱 QRIS tersedia di halaman pembayaran.';
        }

        $lines[] = '';
        $lines[] = "🔗 *Bayar & Upload Bukti di sini:*\n{$paymentUrl}";
        $lines[] = "🔍 Cek status kapan saja: ketik *Cek invoice {$order->invoice_code}* atau buka " . url('/cek-pesanan');
        $lines[] = '✅ Setelah selesai bayar & unggah bukti di tautan di atas, Owner akan memverifikasi pesanan Anda. Kalau butuh bantuan lagi, silakan kabari saya ya!';

        return implode("\n", $lines);
    }

    public function statusLabel(string $status): string
    {
        return self::STATUS_LABELS[$status] ?? ucfirst(str_replace('_', ' ', $status));
    }
}
