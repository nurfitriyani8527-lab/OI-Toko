<?php

namespace App\Http\Controllers;

use App\Models\Branch;
use App\Models\Customer;
use App\Models\Order;
use App\Models\Product;
use App\Services\AppSettingService;
use App\Services\OrderPaymentService;
use App\Support\PhoneNormalizer;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use RuntimeException;

class PaymentController extends Controller
{
    public function __construct(
        private readonly OrderPaymentService $paymentService,
        private readonly AppSettingService $settings
    ) {
    }

    /**
     * Pembeli membuat pesanan mandiri langsung dari Landing Page Web (semi payment gateway).
     */
    public function createWebOrder(Request $request)
    {
        $data = $request->validate([
            'customer_name' => ['required', 'string', 'min:2', 'max:120'],
            'phone' => ['required', 'string', 'min:8', 'max:25'],
            'branch_id' => ['required', 'integer', 'exists:branches,id'],
            'product_id' => ['required', 'integer', 'exists:products,id'],
            'quantity' => ['required', 'numeric', 'gt:0', 'max:100000'],
            'notes' => ['nullable', 'string', 'max:400'],
        ]);

        $phone = PhoneNormalizer::normalize($data['phone']);
        if (!$phone) {
            return response()->json([
                'message' => 'Format nomor WhatsApp tidak valid. Gunakan awalan 08 atau 628.',
            ], 422);
        }

        try {
            $customer = Customer::firstOrCreate(
                ['phone' => $phone],
                [
                    'name' => trim($data['customer_name']),
                    'role' => 'customer',
                    'branch_id' => (int) $data['branch_id'],
                ]
            );

            $created = $this->paymentService->createCustomerOrder(
                customerId: $customer->id,
                branchId: (int) $data['branch_id'],
                items: [['product_id' => (int) $data['product_id'], 'quantity' => (float) $data['quantity']]],
                notes: $data['notes'] ?? null
            );

            return response()->json([
                'ok' => true,
                'invoice_code' => $created['invoice_code'],
                'payment_url' => $created['payment_url'],
                'redirect_path' => '/bayar/' . $created['payment_token'],
                'total' => (float) $created['order']->total,
            ], 201);
        } catch (RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    /**
     * Halaman checkout & upload bukti bayar pembeli via tautan privat bertoken SHA-256.
     */
    public function showCheckout(string $token)
    {
        $order = $this->paymentService->findByRawToken($token);
        if (!$order) {
            abort(404, 'Tautan pembayaran tidak valid atau sudah tidak tersedia.');
        }

        return Inertia::render('Payment/Checkout', [
            'order' => $this->serializePublicOrder($order, $token),
            'paymentInfo' => $this->settings->paymentInfo(),
            'token' => $token,
        ])->toResponse(request())
            ->header('Referrer-Policy', 'no-referrer')
            ->header('X-Robots-Tag', 'noindex, nofollow');
    }

    public function uploadProof(Request $request, string $token)
    {
        $order = $this->paymentService->findByRawToken($token);
        if (!$order) {
            abort(404, 'Tautan pembayaran tidak ditemukan.');
        }

        $data = $request->validate([
            'payment_method' => ['required', 'string', 'in:qris,transfer'],
            'proof' => ['required', 'file', 'image', 'mimes:jpeg,jpg,png,webp', 'max:4096'],
            'note' => ['nullable', 'string', 'max:255'],
        ]);

        try {
            $this->paymentService->uploadProof(
                $order,
                $request->file('proof'),
                $data['payment_method'],
                $data['note'] ?? null
            );

            return redirect()->back()->with('success', 'Bukti pembayaran berhasil dikirim! Menunggu ACC Pemilik.');
        } catch (RuntimeException $e) {
            return redirect()->back()->with('error', $e->getMessage());
        }
    }

    public function streamTokenProof(string $token)
    {
        $order = $this->paymentService->findByRawToken($token);
        if (!$order || !$order->payment_proof_path || !Storage::disk('local')->exists($order->payment_proof_path)) {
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

    /**
     * Halaman publik Cek Status Invoice (masukkan kode OI-... + 4 digit terakhir WA).
     */
    public function showTrack(Request $request)
    {
        $prefill = strtoupper(trim((string) $request->query('invoice', '')));
        return Inertia::render('Payment/TrackOrder', [
            'prefillInvoice' => $prefill,
            'paymentInfo' => $this->settings->paymentInfo(),
        ]);
    }

    public function checkTrack(Request $request)
    {
        $data = $request->validate([
            'invoice_code' => ['required', 'string', 'min:4', 'max:40'],
            'phone_last4' => ['required', 'string', 'regex:/^\d{4,15}$/'],
        ], [
            'phone_last4.regex' => 'Masukkan minimal 4 digit terakhir nomor WhatsApp saat memesan.',
        ]);

        $order = $this->paymentService->findForTracking($data['invoice_code'], $data['phone_last4']);
        if (!$order) {
            return response()->json([
                'found' => false,
                'message' => 'Invoice tidak ditemukan atau 4 digit terakhir nomor WhatsApp tidak cocok.',
            ], 404);
        }

        return response()->json([
            'found' => true,
            'order' => $this->serializePublicOrder($order, null),
        ]);
    }

    private function serializePublicOrder(Order $order, ?string $rawToken): array
    {
        return [
            'id' => $order->id,
            'invoice_code' => $order->invoice_code ?: $order->order_code,
            'status' => $order->status,
            'status_label' => $this->paymentService->statusLabel($order->status),
            'payment_method' => $order->payment_method,
            'has_proof' => (bool) $order->payment_proof_path,
            'proof_url' => ($rawToken && $order->payment_proof_path) ? url("/bayar/{$rawToken}/proof") : null,
            'payment_proof_note' => $order->payment_proof_note,
            'payment_uploaded_at' => $order->payment_uploaded_at?->toIso8601String(),
            'verified_at' => $order->verified_at?->toIso8601String(),
            'rejection_reason' => $order->rejection_reason,
            'total' => round((float) $order->total, 2),
            'notes' => $order->notes,
            'created_at' => $order->created_at?->toIso8601String(),
            'branch' => [
                'name' => $order->branch?->name ?? '-',
                'city' => $order->branch?->city ?? '-',
                'region' => $order->branch?->region ?? '-',
                'address' => $order->branch?->address ?? null,
            ],
            'customer_name' => $order->customer?->name ?? 'Pembeli',
            'items' => $order->items->map(fn ($item) => [
                'id' => $item->id,
                'product_name' => $item->product?->name ?? 'Produk',
                'unit' => $item->product?->unit ?? 'unit',
                'quantity' => round((float) $item->quantity, 2),
                'price' => round((float) $item->price, 2),
                'subtotal' => round((float) $item->subtotal, 2),
            ])->values()->all(),
        ];
    }
}
