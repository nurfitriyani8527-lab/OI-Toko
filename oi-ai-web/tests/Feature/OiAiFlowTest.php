<?php

namespace Tests\Feature;

use App\Models\ApprovalRequest;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\Product;
use App\Models\Stock;
use App\Models\StockMovement;
use App\Models\User;
use App\Services\ApprovalService;
use App\Services\ReportService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class OiAiFlowTest extends TestCase
{
    use RefreshDatabase;

    private string $internalKey = 'test-internal-key-secret-oi-ai-2026';

    protected function setUp(): void
    {
        parent::setUp();
        config(['oi_ai.internal_api_key' => $this->internalKey]);
        config(['oi_ai.deepseek_api_key' => '']); // Test deterministic fallback path safely offline
    }

    public function test_internal_api_rejects_missing_or_invalid_key(): void
    {
        $this->postJson('/api/internal/wa/incoming', [
            'wa_message_id' => 'MSG-UNAUTH-1',
            'phone' => '081234567890',
            'text' => 'halo',
        ])->assertStatus(401);

        $this->withHeader('X-Internal-API-Key', 'wrong-key')
            ->postJson('/api/internal/wa/incoming', [
                'wa_message_id' => 'MSG-UNAUTH-2',
                'phone' => '081234567890',
                'text' => 'halo',
            ])->assertStatus(401);
    }

    public function test_unknown_whatsapp_sender_auto_registers_and_idempotency_works(): void
    {
        $branch = Branch::create(['code' => 'PLM-01', 'name' => 'Palembang Pusat', 'region' => 'Sumatera', 'city' => 'Palembang', 'is_active' => true]);
        $product = Product::create(['sku' => 'BWM-01', 'name' => 'Bawang Merah', 'category' => 'Bumbu', 'unit' => 'kg', 'price' => 35000, 'min_stock_threshold' => 100, 'is_active' => true]);
        Stock::create(['branch_id' => $branch->id, 'product_id' => $product->id, 'quantity' => 80]);

        $res1 = $this->withHeader('X-Internal-API-Key', $this->internalKey)
            ->postJson('/api/internal/wa/incoming', [
                'wa_message_id' => 'WA-IDEM-001',
                'phone' => '085199990001',
                'push_name' => 'Juri Demo',
                'type' => 'text',
                'text' => 'Cek stok bawang merah',
            ])->assertOk();

        $res1->assertJsonPath('ignored', false);
        $res1->assertJsonPath('actor.role', 'customer');
        $this->assertDatabaseHas('customers', ['phone' => '6285199990001', 'role' => 'customer']);

        // Kirim wa_message_id yang sama -> wajib diabaikan
        $this->withHeader('X-Internal-API-Key', $this->internalKey)
            ->postJson('/api/internal/wa/incoming', [
                'wa_message_id' => 'WA-IDEM-001',
                'phone' => '085199990001',
                'type' => 'text',
                'text' => 'Cek stok bawang merah',
            ])->assertOk()->assertJsonPath('ignored', true);
    }

    public function test_bulk_stock_proposal_executes_atomically_and_blocks_double_approve(): void
    {
        $owner = User::factory()->create(['phone' => '6281234567890', 'role' => 'owner', 'is_active' => true]);
        $b1 = Branch::create(['code' => 'JKT-01', 'name' => 'Jakarta Selatan', 'region' => 'Jabodetabek', 'city' => 'Jakarta', 'is_active' => true]);
        $b2 = Branch::create(['code' => 'BKS-01', 'name' => 'Bekasi Timur', 'region' => 'Jabodetabek', 'city' => 'Bekasi', 'is_active' => true]);
        $prod = Product::create(['sku' => 'BWM-01', 'name' => 'Bawang Merah', 'category' => 'Bumbu', 'unit' => 'kg', 'price' => 35000, 'min_stock_threshold' => 100, 'is_active' => true]);

        Stock::create(['branch_id' => $b1->id, 'product_id' => $prod->id, 'quantity' => 50]);
        Stock::create(['branch_id' => $b2->id, 'product_id' => $prod->id, 'quantity' => 30]);

        $approvalService = app(ApprovalService::class);
        $proposal = $approvalService->createBulkStockProposal(
            productId: $prod->id,
            branchIds: [$b1->id, $b2->id],
            mode: 'add',
            quantity: 25,
            requestedByPhone: $owner->phone,
            requestedByRole: 'owner'
        );

        // Sebelum approve: stok TIDAK berubah!
        $this->assertEquals(50, (float) Stock::where('branch_id', $b1->id)->where('product_id', $prod->id)->value('quantity'));
        $this->assertEquals(30, (float) Stock::where('branch_id', $b2->id)->where('product_id', $prod->id)->value('quantity'));

        // Approve pertama -> sukses!
        $approvalService->approve($proposal['approval']->id, $owner->id, 'web', 'OK restock');
        $this->assertEquals(75, (float) Stock::where('branch_id', $b1->id)->where('product_id', $prod->id)->value('quantity'));
        $this->assertEquals(55, (float) Stock::where('branch_id', $b2->id)->where('product_id', $prod->id)->value('quantity'));
        $this->assertEquals(2, StockMovement::count());

        // Approve kedua -> wajib gagal (anti-double-cut)!
        $this->expectException(\RuntimeException::class);
        $approvalService->approve($proposal['approval']->id, $owner->id, 'web', 'Klik ganda');
    }

    public function test_role_guard_and_private_report_security(): void
    {
        $branch = Branch::create(['code' => 'PLM-01', 'name' => 'Palembang Pusat', 'region' => 'Sumatera', 'city' => 'Palembang', 'is_active' => true]);
        $owner = User::factory()->create(['phone' => '6281234567890', 'role' => 'owner', 'is_active' => true]);
        $admin = User::factory()->create(['phone' => '6281234567891', 'role' => 'branch_admin', 'branch_id' => $branch->id, 'is_active' => true]);

        // branch_admin ditolak di halaman Settings khusus owner
        $this->actingAs($admin)->get('/settings')->assertStatus(403);

        // CSV Formula injection sanitizer
        $this->assertSame("'=SUM(A1:A2)", ReportService::sanitizeCsvCell('=SUM(A1:A2)'));

        // Private report token valid vs invalid
        $snapshot = app(ReportService::class)->createPrivateSnapshot($owner->id);
        $this->get('/reports/invalid-token-123')->assertStatus(403);
        $this->get("/reports/{$snapshot['raw_token']}")
            ->assertOk()
            ->assertHeader('Referrer-Policy', 'no-referrer');
    }

    public function test_whatsapp_pairing_command_polling_loop(): void
    {
        $owner = User::factory()->create(['phone' => '6281234567890', 'role' => 'owner', 'is_active' => true]);

        $this->actingAs($owner)->post('/whatsapp/command', [
            'command' => 'request_pairing',
            'phone' => '081234567890',
        ])->assertRedirect();

        $cmdRes = $this->withHeader('X-Internal-API-Key', $this->internalKey)
            ->getJson('/api/internal/wa/command')
            ->assertOk()
            ->assertJsonPath('command', 'request_pairing')
            ->assertJsonPath('payload.phone', '6281234567890');

        $cmdId = $cmdRes->json('id');

        $this->withHeader('X-Internal-API-Key', $this->internalKey)
            ->postJson('/api/internal/wa/status', [
                'status' => 'waiting_pairing',
                'pairing_code' => 'ABCD-1234',
            ])->assertOk();

        $this->withHeader('X-Internal-API-Key', $this->internalKey)
            ->postJson('/api/internal/wa/command/ack', [
                'command_id' => $cmdId,
                'status' => 'done',
                'result_message' => 'Pairing code dibuat',
            ])->assertOk();

        $this->withHeader('X-Internal-API-Key', $this->internalKey)
            ->getJson('/api/internal/wa/command')
            ->assertOk()
            ->assertJsonPath('command', null);

        $this->actingAs($owner)
            ->getJson('/whatsapp/state')
            ->assertOk()
            ->assertJsonPath('session.pairing_code', 'ABCD-1234');
    }

    public function test_order_draft_reject_does_not_mutate_stock(): void
    {
        $owner = User::factory()->create(['phone' => '6281234567890', 'role' => 'owner', 'is_active' => true]);
        $branch = Branch::create(['code' => 'PLM-01', 'name' => 'Palembang Pusat', 'region' => 'Sumatera', 'city' => 'Palembang', 'is_active' => true]);
        $prod = Product::create(['sku' => 'BWM-01', 'name' => 'Bawang Merah', 'category' => 'Bumbu', 'unit' => 'kg', 'price' => 35000, 'min_stock_threshold' => 100, 'is_active' => true]);
        $customer = Customer::create(['name' => 'Bu Sari', 'phone' => '6285100001001', 'role' => 'customer']);
        Stock::create(['branch_id' => $branch->id, 'product_id' => $prod->id, 'quantity' => 100]);

        $svc = app(ApprovalService::class);
        $draft = $svc->createOrderDraft($customer->id, $branch->id, [['product_id' => $prod->id, 'quantity' => 20]], $customer->phone, 'customer');

        $svc->reject($draft['approval']->id, $owner->id, 'web', 'Batal');

        $this->assertEquals(100, (float) Stock::where('branch_id', $branch->id)->where('product_id', $prod->id)->value('quantity'));
        $this->assertEquals('rejected', ApprovalRequest::find($draft['approval']->id)->status);
    }

    public function test_voice_call_turn_and_audio_endpoint(): void
    {
        $owner = User::factory()->create(['phone' => '6281234567890', 'role' => 'owner', 'is_active' => true]);
        $branch = Branch::create(['code' => 'PLM-01', 'name' => 'Palembang Pusat', 'region' => 'Sumatera', 'city' => 'Palembang', 'is_active' => true]);
        $prod = Product::create(['sku' => 'BWM-01', 'name' => 'Bawang Merah', 'category' => 'Bumbu', 'unit' => 'kg', 'price' => 35000, 'min_stock_threshold' => 100, 'is_active' => true]);
        Stock::create(['branch_id' => $branch->id, 'product_id' => $prod->id, 'quantity' => 80]);

        // Voice Call Web turn menggunakan channel 'voice'
        $this->actingAs($owner)
            ->postJson('/voice-call/turn', ['text' => 'Cek stok bawang merah'])
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonStructure(['reply_text', 'spoken_text', 'mode', 'latency_ms']);

        $this->assertDatabaseHas('conversations', ['channel' => 'voice', 'phone' => '6281234567890']);

        // Audio endpoint menolak tanpa API key internal
        $this->postJson('/api/internal/wa/incoming-audio', [])->assertStatus(401);

        // Audio endpoint mengembalikan pesan ramah bila STT_API_KEY belum diisi
        config(['oi_ai.stt.api_key' => '']);
        $fakeAudio = \Illuminate\Http\UploadedFile::fake()->create('voicenote.ogg', 32, 'audio/ogg');
        $this->withHeader('X-Internal-API-Key', $this->internalKey)
            ->post('/api/internal/wa/incoming-audio', [
                'wa_message_id' => 'WA-VN-001',
                'phone' => '081234567890',
                'audio' => $fakeAudio,
            ])->assertOk()->assertJsonPath('stt_configured', false);
    }

    public function test_agent2_fast_lane_voice_handoff_skips_second_llm_round(): void
    {
        config(['oi_ai.deepseek_api_key' => 'sk-test-fake-unit-only']);
        \Illuminate\Support\Facades\Http::fake([
            'https://api.deepseek.com/*' => \Illuminate\Support\Facades\Http::response([
                'usage' => ['prompt_tokens' => 420, 'completion_tokens' => 35],
                'choices' => [[
                    'message' => [
                        'role' => 'assistant',
                        'content' => null,
                        'tool_calls' => [[
                            'id' => 'call_fast_1',
                            'type' => 'function',
                            'function' => [
                                'name' => 'get_stock',
                                'arguments' => json_encode(['product' => 'Bawang Merah', 'branch' => 'Palembang']),
                            ],
                        ]],
                    ],
                ]],
            ], 200),
        ]);

        $branch = Branch::create(['code' => 'PLM-01', 'name' => 'Palembang Pusat', 'region' => 'Sumatera', 'city' => 'Palembang', 'is_active' => true]);
        $prod = Product::create(['sku' => 'BWM-01', 'name' => 'Bawang Merah', 'category' => 'Bumbu', 'unit' => 'kg', 'price' => 35000, 'min_stock_threshold' => 100, 'is_active' => true]);
        Stock::create(['branch_id' => $branch->id, 'product_id' => $prod->id, 'quantity' => 80]);

        $res = $this->withHeader('X-Internal-API-Key', $this->internalKey)
            ->postJson('/api/internal/wa/incoming', [
                'wa_message_id' => 'LIVE-FAST-001',
                'phone' => '081234567890',
                'channel' => 'voice',
                'type' => 'text',
                'text' => 'Cek stok bawang merah cabang Palembang',
            ])->assertOk();

        $res->assertJsonPath('fast_handoff', true);
        $res->assertJsonPath('handoff_data.0.tool', 'get_stock');
        $res->assertJsonPath('handoff_data.0.data.total_quantity_matched', 80);

        // Terbukti HANYA 1 panggilan HTTP ke DeepSeek (tidak ada putaran LLM ke-2!)
        \Illuminate\Support\Facades\Http::assertSentCount(1);
    }

    public function test_owner_can_create_branch_product_and_update_via_tools_while_non_owner_is_denied(): void
    {
        $tools = app(\App\Agents\BusinessTools::class);
        $owner = ['role' => 'owner', 'phone' => '6281234567890', 'name' => 'Owner', 'user_id' => 1, 'branch_id' => null];
        $admin = ['role' => 'branch_admin', 'phone' => '6281299998888', 'name' => 'Admin', 'user_id' => 2, 'branch_id' => 1];

        $branchRes = $tools->execute('create_branch', [
            'name' => 'Cabang Makassar',
            'region' => 'Sulawesi',
            'city' => 'Makassar',
        ], $owner, 1, 'Tambah cabang baru Makassar');

        $this->assertTrue($branchRes['created']);
        $this->assertDatabaseHas('branches', ['name' => 'Cabang Makassar', 'region' => 'Sulawesi']);

        $prodRes = $tools->execute('create_product', [
            'name' => 'Tomat Merah',
            'price' => 15000,
            'unit' => 'kg',
            'initial_stock' => 25,
        ], $owner, 1, 'Tambah barang Tomat Merah harga 15000 stok awal 25');

        $this->assertTrue($prodRes['created']);
        $this->assertDatabaseHas('products', ['name' => 'Tomat Merah', 'price' => 15000]);
        $this->assertDatabaseHas('stocks', [
            'branch_id' => $branchRes['branch_id'],
            'product_id' => $prodRes['product_id'],
            'quantity' => 25,
        ]);

        $updRes = $tools->execute('update_product', [
            'product' => 'Tomat Merah',
            'price' => 18000,
        ], $owner, 1, 'Ubah harga Tomat Merah jadi 18000');
        $this->assertEquals(18000.0, $updRes['price_rp']);

        $this->expectException(\RuntimeException::class);
        $this->expectExceptionMessage('Akses ditolak');
        $tools->execute('create_branch', ['name' => 'Cabang Ilegal'], $admin, 1, 'Tambah cabang ilegal');
    }

    public function test_owner_asset_and_sales_forecast_generates_private_wa_report_link(): void
    {
        $branch = Branch::create(['code' => 'PLM-01', 'name' => 'Palembang Pusat', 'region' => 'Sumatera', 'city' => 'Palembang', 'is_active' => true]);
        $prodA = Product::create(['sku' => 'BWM-01', 'name' => 'Bawang Merah', 'category' => 'Bumbu', 'unit' => 'kg', 'price' => 30000, 'min_stock_threshold' => 10, 'is_active' => true]);
        $prodB = Product::create(['sku' => 'CBM-01', 'name' => 'Cabai Merah', 'category' => 'Bumbu', 'unit' => 'kg', 'price' => 50000, 'min_stock_threshold' => 10, 'is_active' => true]);
        Stock::create(['branch_id' => $branch->id, 'product_id' => $prodA->id, 'quantity' => 10]); // 300.000
        Stock::create(['branch_id' => $branch->id, 'product_id' => $prodB->id, 'quantity' => 4]);  // 200.000 => total 500.000

        $tools = app(\App\Agents\BusinessTools::class);
        $owner = ['role' => 'owner', 'phone' => '6281234567890', 'name' => 'Owner', 'user_id' => null, 'branch_id' => null];
        $admin = ['role' => 'branch_admin', 'phone' => '6281299998888', 'name' => 'Admin', 'user_id' => null, 'branch_id' => $branch->id];

        $res = $tools->execute('get_asset_and_sales_forecast', [
            'branch' => 'Palembang',
            'days' => 30,
            'send_report_link' => true,
        ], $owner, 1, 'Totalin aset cabang Palembang dan estimasi penjualan ke depan');

        $this->assertEquals(500000.0, $res['inventory_asset_value_rp']);
        $this->assertEquals(14.0, $res['total_stock_units']);
        $this->assertEquals('Palembang Pusat', $res['scope']);
        $this->assertArrayHasKey('estimated_daily_revenue_rp', $res);
        $this->assertArrayHasKey('estimated_yearly_revenue_rp', $res);
        $this->assertIsArray($res['stock_composition']);
        $this->assertTrue($res['is_estimate']);
        $this->assertNotEmpty($res['private_url']);
        $this->assertStringContainsString($res['private_url'], $res['wa_report_message']);
        $this->assertStringContainsString('500.000', $res['wa_report_message']);
        $this->assertStringContainsString('Per Hari', $res['wa_report_message']);
        $this->assertStringContainsString('Per Tahun', $res['wa_report_message']);

        // Extract raw token & pastikan endpoint /reports/{token} + CSV + PDF mengembalikan 200!
        $token = basename(parse_url($res['private_url'], PHP_URL_PATH));
        $this->get("/reports/{$token}")->assertOk();
        $this->get("/reports/{$token}/csv")->assertOk();
        $this->get("/reports/{$token}/pdf")->assertOk();

        // Pastikan Owner bisa membuka arsip grafik laporan lewat dashboard login (/reports/archive/{id})
        $ownerUser = \App\Models\User::factory()->create(['role' => 'owner', 'phone' => '6281234567890', 'is_active' => true]);
        $this->actingAs($ownerUser)->get("/reports/archive/{$res['report_id']}")->assertOk();

        // Non-owner wajib ditolak!
        $this->expectException(\RuntimeException::class);
        $this->expectExceptionMessage('Akses ditolak');
        $tools->execute('get_asset_and_sales_forecast', ['branch' => 'Palembang'], $admin, 1, 'Totalin aset');
    }

    public function test_semi_payment_gateway_order_upload_owner_acc_and_invoice_tracking(): void
    {
        \Illuminate\Support\Facades\Storage::fake('local');
        $branch = Branch::create(['code' => 'PLM-02', 'name' => 'Palembang Ilir', 'region' => 'Sumatera', 'city' => 'Palembang', 'is_active' => true]);
        $product = Product::create(['sku' => 'BWM-02', 'name' => 'Bawang Merah Super', 'category' => 'Bumbu', 'unit' => 'kg', 'price' => 35000, 'min_stock_threshold' => 10, 'is_active' => true]);
        Stock::create(['branch_id' => $branch->id, 'product_id' => $product->id, 'quantity' => 50]);
        $owner = \App\Models\User::factory()->create(['role' => 'owner', 'phone' => '6281234567890', 'is_active' => true]);

        // 1. Pembeli pesan lewat web -> harga dihitung server, invoice OI-... & token /bayar/...
        $orderRes = $this->postJson('/buat-pesanan', [
            'customer_name' => 'Budi Santoso',
            'phone' => '081277778888',
            'branch_id' => $branch->id,
            'product_id' => $product->id,
            'quantity' => 4,
            'notes' => 'Ambil sore',
        ])->assertCreated();

        $invoiceCode = $orderRes->json('invoice_code');
        $redirectPath = $orderRes->json('redirect_path');
        $this->assertStringStartsWith('OI-', $invoiceCode);
        $this->assertEquals(140000.0, (float) $orderRes->json('total'));

        // Stok BELUM terpotong sebelum ACC Owner
        $this->assertEquals(50.0, (float) Stock::where('branch_id', $branch->id)->where('product_id', $product->id)->value('quantity'));

        // 2. Halaman checkout /bayar/{token} & upload bukti bayar
        $this->get($redirectPath)->assertOk();
        $fakeProof = \Illuminate\Http\UploadedFile::fake()->image('bukti.png', 400, 400);
        $this->post("{$redirectPath}/upload", [
            'payment_method' => 'qris',
            'proof' => $fakeProof,
            'note' => 'Sudah scan QRIS',
        ])->assertRedirect();

        $order = \App\Models\Order::where('invoice_code', $invoiceCode)->firstOrFail();
        $this->assertEquals('awaiting_verification', $order->status);
        $this->assertNotEmpty($order->payment_proof_path);

        // 3. Cek invoice publik dengan 4 digit benar -> OK; 4 digit salah -> 404
        $this->postJson('/cek-pesanan', ['invoice_code' => $invoiceCode, 'phone_last4' => '9999'])->assertNotFound();
        $this->postJson('/cek-pesanan', ['invoice_code' => $invoiceCode, 'phone_last4' => '8888'])
            ->assertOk()
            ->assertJsonPath('order.status', 'awaiting_verification');

        // 4. Owner ACC pembayaran -> stok terpotong atomik (50 -> 46) & double-ACC dicegah
        $this->actingAs($owner)->get('/orders')->assertOk();
        $this->actingAs($owner)->post("/orders/{$order->id}/approve")->assertRedirect();
        $order->refresh();
        $this->assertEquals('completed', $order->status);
        $this->assertEquals(46.0, (float) Stock::where('branch_id', $branch->id)->where('product_id', $product->id)->value('quantity'));

        // Double-ACC tidak boleh potong stok kedua kali
        $this->actingAs($owner)->post("/orders/{$order->id}/approve")->assertRedirect();
        $this->assertEquals(46.0, (float) Stock::where('branch_id', $branch->id)->where('product_id', $product->id)->value('quantity'));
    }

    public function test_owner_ai_full_productivity_payment_acc_branding_and_customer_rbac(): void
    {
        $branch = Branch::create(['code' => 'JKT-99', 'name' => 'Jakarta Pusat', 'region' => 'Jabodetabek', 'city' => 'Jakarta', 'is_active' => true]);
        $product = Product::create(['sku' => 'BRS-99', 'name' => 'Beras Pandan', 'category' => 'Sembako', 'unit' => 'kg', 'price' => 20000, 'min_stock_threshold' => 10, 'is_active' => true]);
        Stock::create(['branch_id' => $branch->id, 'product_id' => $product->id, 'quantity' => 30]);
        $ownerUser = \App\Models\User::factory()->create(['role' => 'owner', 'phone' => '6281234567890', 'is_active' => true]);
        $buyerCustomer = \App\Models\Customer::create(['name' => 'Siti', 'phone' => '6281200001111', 'role' => 'customer', 'branch_id' => $branch->id]);
        $conv = \App\Models\Conversation::create(['channel' => 'whatsapp', 'phone' => '6281234567890', 'last_active_at' => now()]);

        $tools = app(\App\Agents\BusinessTools::class);
        $ownerActor = ['role' => 'owner', 'phone' => '6281234567890', 'name' => 'Owner', 'user_id' => $ownerUser->id, 'customer_id' => $buyerCustomer->id, 'branch_id' => null];
        $buyerActor = ['role' => 'customer', 'phone' => '6281200001111', 'name' => 'Siti', 'user_id' => null, 'customer_id' => $buyerCustomer->id, 'branch_id' => null];
        $otherBuyer = ['role' => 'customer', 'phone' => '6281200002222', 'name' => 'Asing', 'user_id' => null, 'customer_id' => null, 'branch_id' => null];

        // Pembeli buat pesanan lewat WA AI -> dapat invoice OI-... & payment_url
        $ord = $tools->execute('create_order_draft', [
            'branch' => 'Jakarta Pusat',
            'items' => [['product' => 'Beras Pandan', 'quantity' => 5]],
        ], $buyerActor, $conv->id, 'Mau beli beras pandan 5 kg di Jakarta Pusat');
        $this->assertStringStartsWith('OI-', $ord['invoice_code']);
        $this->assertStringContainsString('/bayar/', $ord['payment_url']);

        // Pembeli bisa cek invoice sendiri
        $chk = $tools->execute('check_invoice_status', ['invoice_code' => $ord['invoice_code']], $buyerActor, $conv->id, 'Cek invoice');
        $this->assertTrue($chk['found']);
        $this->assertFalse($chk['is_approved']);

        // Pembeli lain wajib ditolak
        try {
            $tools->execute('check_invoice_status', ['invoice_code' => $ord['invoice_code']], $otherBuyer, $conv->id, 'Cek invoice orang lain');
            $this->fail('Seharusnya akses invoice orang lain ditolak.');
        } catch (\RuntimeException $e) {
            $this->assertStringContainsString('Akses ditolak', $e->getMessage());
        }

        // Owner usulkan ACC via WA AI -> belum dieksekusi sampai konfirmasi YA/ACC
        $prop = $tools->execute('propose_order_payment_decision', [
            'invoice_code' => $ord['invoice_code'],
            'decision' => 'approve',
        ], $ownerActor, $conv->id, 'ACC invoice tersebut');
        $this->assertEquals('awaiting_owner_confirmation', $prop['status']);
        $this->assertEquals(30.0, (float) Stock::where('branch_id', $branch->id)->where('product_id', $product->id)->value('quantity'));

        // Owner konfirmasi "YA ACC" -> stok otomatis dipotong 30 -> 25
        $exec = $tools->execute('confirm_pending_action', ['confirm_code' => $prop['confirm_code']], $ownerActor, $conv->id, 'YA ACC');
        $this->assertTrue($exec['executed']);
        $this->assertEquals(25.0, (float) Stock::where('branch_id', $branch->id)->where('product_id', $product->id)->value('quantity'));

        // Owner ubah cabang, branding web, dan info rekening lewat AI
        $updB = $tools->execute('update_branch', ['branch' => 'Jakarta Pusat', 'address' => 'Jl. Thamrin No. 1'], $ownerActor, $conv->id, 'Ubah alamat cabang');
        $this->assertTrue($updB['updated']);

        $updBrand = $tools->execute('update_app_branding', ['app_name' => 'Oi Mart', 'app_tagline' => 'Belanja Pintar AI'], $ownerActor, $conv->id, 'Ubah nama app');
        $this->assertEquals('Oi Mart', $updBrand['app_name']);

        $updPay = $tools->execute('update_payment_settings', ['bank_name' => 'BCA', 'bank_account' => '1234567890', 'bank_holder' => 'Toko Oi'], $ownerActor, $conv->id, 'Ubah rekening BCA');
        $this->assertTrue($updPay['has_bank']);
        $this->assertEquals('1234567890', $updPay['bank_account']);
    }

    public function test_voice_phone_full_awareness_open_orders_mutations_summary_and_all_branch_stock(): void
    {
        $bPalembang = Branch::create(['code' => 'PLM-01', 'name' => 'Palembang Pusat', 'region' => 'Sumatera', 'city' => 'Palembang', 'is_active' => true]);
        $bJakarta = Branch::create(['code' => 'JKT-01', 'name' => 'Jakarta Selatan', 'region' => 'Jabodetabek', 'city' => 'Jakarta', 'is_active' => true]);
        $prodBwm = Product::create(['sku' => 'BWM-01', 'name' => 'Bawang Merah', 'category' => 'Bumbu', 'unit' => 'kg', 'price' => 35000, 'min_stock_threshold' => 100, 'is_active' => true]);
        $prodCbm = Product::create(['sku' => 'CBM-01', 'name' => 'Cabai Merah', 'category' => 'Bumbu', 'unit' => 'kg', 'price' => 40000, 'min_stock_threshold' => 50, 'is_active' => true]);
        Stock::create(['branch_id' => $bPalembang->id, 'product_id' => $prodBwm->id, 'quantity' => 80]);
        Stock::create(['branch_id' => $bPalembang->id, 'product_id' => $prodCbm->id, 'quantity' => 60]);
        Stock::create(['branch_id' => $bJakarta->id, 'product_id' => $prodBwm->id, 'quantity' => 120]);

        $ownerUser = User::factory()->create(['role' => 'owner', 'phone' => '6281234567890', 'is_active' => true]);
        $adminUser = User::factory()->create(['role' => 'branch_admin', 'phone' => '6281299998888', 'branch_id' => $bJakarta->id, 'is_active' => true]);
        $buSari = Customer::create(['name' => 'Bu Sari', 'phone' => '6285100009001', 'role' => 'customer', 'branch_id' => $bPalembang->id]);
        $conv = \App\Models\Conversation::create(['channel' => 'voice', 'phone' => '6281234567890', 'last_active_at' => now()]);

        // Order lama status `pending_approval` (seperti ORD-PEND-201) + 1 awaiting_payment + 1 awaiting_verification
        $pendOrder = \App\Models\Order::create([
            'order_code' => 'ORD-PEND-201',
            'invoice_code' => 'ORD-PEND-201',
            'customer_id' => $buSari->id,
            'branch_id' => $bPalembang->id,
            'status' => 'pending_approval',
            'total' => 700000,
            'notes' => 'Pesanan Bu Sari Palembang',
        ]);
        \App\Models\OrderItem::create([
            'order_id' => $pendOrder->id,
            'product_id' => $prodBwm->id,
            'quantity' => 20,
            'price' => 35000,
            'subtotal' => 700000,
        ]);
        \App\Models\Order::create([
            'order_code' => 'OI-20261224-PAY1',
            'invoice_code' => 'OI-20261224-PAY1',
            'customer_id' => $buSari->id,
            'branch_id' => $bPalembang->id,
            'status' => 'awaiting_payment',
            'total' => 140000,
        ]);
        \App\Models\Order::create([
            'order_code' => 'OI-20261224-VER1',
            'invoice_code' => 'OI-20261224-VER1',
            'customer_id' => $buSari->id,
            'branch_id' => $bJakarta->id,
            'status' => 'awaiting_verification',
            'total' => 200000,
        ]);

        StockMovement::create([
            'branch_id' => $bPalembang->id,
            'product_id' => $prodBwm->id,
            'type' => 'in',
            'qty_before' => 50,
            'qty_delta' => 30,
            'qty_after' => 80,
            'actor_type' => 'ai_confirmed',
            'note' => 'Restock pagi',
        ]);

        $tools = app(\App\Agents\BusinessTools::class);
        $owner = ['role' => 'owner', 'phone' => $ownerUser->phone, 'name' => 'Owner', 'user_id' => $ownerUser->id, 'customer_id' => null, 'branch_id' => null];
        $admin = ['role' => 'branch_admin', 'phone' => $adminUser->phone, 'name' => 'Admin JKT', 'user_id' => $adminUser->id, 'customer_id' => null, 'branch_id' => $bJakarta->id];
        $buyer = ['role' => 'customer', 'phone' => $buSari->phone, 'name' => 'Bu Sari', 'user_id' => null, 'customer_id' => $buSari->id, 'branch_id' => null];

        // 1. Default list_pending_orders (status=open) WAJIB menangkap KETIGA status terbuka termasuk ORD-PEND-201!
        $open = $tools->execute('list_pending_orders', [], $owner, $conv->id, 'Apakah ada pembayaran?');
        $this->assertEquals(3, $open['total_open_orders']);
        $this->assertEquals(1, $open['counts_by_status']['pending_approval']);
        $this->assertEquals(1, $open['counts_by_status']['awaiting_payment']);
        $this->assertEquals(1, $open['counts_by_status']['awaiting_verification']);
        $codes = array_column($open['orders'], 'invoice_code');
        $this->assertContains('ORD-PEND-201', $codes);

        // 2. Detail pesanan by nama pembeli & by invoice_code mengembalikan item & harga lengkap
        $detailByName = $tools->execute('get_order_detail', ['customer' => 'Bu Sari'], $owner, $conv->id, 'Detail pesanan Bu Sari');
        $this->assertTrue($detailByName['found']);
        $this->assertEquals('OI-20261224-VER1', $detailByName['invoice_code']);

        $detail = $tools->execute('get_order_detail', ['invoice_code' => 'ORD-PEND-201'], $owner, $conv->id, 'Detail pesanan ORD-PEND-201');
        $this->assertTrue($detail['found']);
        $this->assertCount(1, $detail['items']);
        $this->assertEquals('Bawang Merah', $detail['items'][0]['product']);

        // 3. Riwayat mutasi stok akurat & Branch Admin terkunci di cabangnya
        $movOwner = $tools->execute('get_stock_movements', ['branch' => 'Palembang'], $owner, $conv->id, 'Riwayat mutasi Palembang');
        $this->assertTrue($movOwner['found']);
        $this->assertEquals(30.0, $movOwner['movements'][0]['qty_delta']);
        $movAdmin = $tools->execute('get_stock_movements', ['branch' => 'Palembang'], $admin, $conv->id, 'Riwayat mutasi Palembang');
        $this->assertFalse($movAdmin['found']); // admin JKT tidak boleh lihat mutasi Palembang

        // 4. get_stock tanpa produk menampilkan seluruh barang di 1 cabang sekaligus
        $branchStocks = $tools->execute('get_stock', ['branch' => 'Palembang'], $owner, $conv->id, 'Cek seluruh stok cabang Palembang');
        $this->assertEquals('branch_all_products', $branchStocks['mode']);
        $this->assertEquals(2, $branchStocks['product_count']);
        $this->assertEquals(1, $branchStocks['low_stock_count']);

        // 5. get_business_summary mengembalikan ringkasan eksekutif lengkap
        $summary = $tools->execute('get_business_summary', ['days' => 30], $owner, $conv->id, 'Kasih ringkasan bisnis');
        $this->assertEquals(3, $summary['open_orders_count']);
        $this->assertEquals(1, $summary['low_stock_count']);
        $this->assertGreaterThan(0, $summary['inventory_asset_value_rp']);

        // 6. list_pending_approvals & RBAC customer ditolak pada get_stock_movements
        $approvals = $tools->execute('list_pending_approvals', [], $owner, $conv->id, 'Cek usulan pending');
        $this->assertEquals(0, $approvals['count']);

        try {
            $tools->execute('get_stock_movements', [], $buyer, $conv->id, 'Lihat mutasi');
            $this->fail('Customer tidak boleh melihat riwayat mutasi stok.');
        } catch (\RuntimeException $e) {
            $this->assertStringContainsString('Akses ditolak', $e->getMessage());
        }

        // 7. Voice fast-lane: "apakah ada pembayaran" mengembalikan ORD-PEND-201 Bu Sari Rp 700.000 dalam 1 LLM call!
        config(['oi_ai.deepseek_api_key' => 'sk-test-fake-unit-only']);
        \Illuminate\Support\Facades\Http::fake([
            'https://api.deepseek.com/*' => \Illuminate\Support\Facades\Http::response([
                'usage' => ['prompt_tokens' => 450, 'completion_tokens' => 25],
                'choices' => [[
                    'message' => [
                        'role' => 'assistant',
                        'content' => null,
                        'tool_calls' => [[
                            'id' => 'call_pay_1',
                            'type' => 'function',
                            'function' => [
                                'name' => 'list_pending_orders',
                                'arguments' => json_encode(['status' => 'open']),
                            ],
                        ]],
                    ],
                ]],
            ], 200),
        ]);

        $voiceRes = $this->withHeader('X-Internal-API-Key', $this->internalKey)
            ->postJson('/api/internal/wa/incoming', [
                'wa_message_id' => 'LIVE-PAY-CHECK-1',
                'phone' => $ownerUser->phone,
                'channel' => 'voice',
                'type' => 'text',
                'text' => 'Apakah ada pembayaran yang belum selesai?',
            ])->assertOk();

        $voiceRes->assertJsonPath('fast_handoff', true);
        $reply = (string) $voiceRes->json('reply_text');
        $this->assertStringContainsString('ORD-PEND-201', $reply);
        $this->assertStringContainsString('Bu Sari', $reply);
        $this->assertStringContainsString('700.000', $reply);
        $this->assertStringContainsString('Menunggu Konfirmasi', $reply);
        \Illuminate\Support\Facades\Http::assertSentCount(1);
    }

    public function test_multi_product_bulk_stock_all_products_only_zero_and_web_acc_syncs_approvals(): void
    {
        $ownerUser = User::factory()->create(['role' => 'owner', 'phone' => '6281234567890', 'is_active' => true]);
        $p1 = Product::create(['sku' => 'BWM-1', 'name' => 'Bawang Merah', 'category' => 'Bumbu', 'unit' => 'kg', 'price' => 35000, 'min_stock_threshold' => 10, 'is_active' => true]);
        $p2 = Product::create(['sku' => 'BWP-1', 'name' => 'Bawang Putih', 'category' => 'Bumbu', 'unit' => 'kg', 'price' => 30000, 'min_stock_threshold' => 10, 'is_active' => true]);
        $p3 = Product::create(['sku' => 'BRS-1', 'name' => 'Beras Medium', 'category' => 'Sembako', 'unit' => 'kg', 'price' => 15000, 'min_stock_threshold' => 10, 'is_active' => true]);
        $conv = \App\Models\Conversation::create(['channel' => 'voice', 'phone' => $ownerUser->phone, 'last_active_at' => now()]);
        $owner = ['role' => 'owner', 'phone' => $ownerUser->phone, 'name' => 'Owner', 'user_id' => $ownerUser->id, 'customer_id' => null, 'branch_id' => null];
        $tools = app(\App\Agents\BusinessTools::class);

        // 1. Tambah Cabang Jambi (stok awal 0), isi 1 produk saja (Bawang Merah = 10), lalu isi SEMUA produk yang masih 0 jadi 10 dalam 1 proposal!
        $jambi = $tools->execute('create_branch', ['name' => 'Cabang Jambi', 'region' => 'Sumatera'], $owner, $conv->id, 'Tambah cabang Jambi');
        Stock::where('branch_id', $jambi['branch_id'])->where('product_id', $p1->id)->update(['quantity' => 10]);

        $prop = $tools->execute('propose_bulk_stock_adjustment', [
            'all_products' => true,
            'only_zero_stock' => true,
            'mode' => 'set',
            'quantity' => 10,
            'branches' => ['Jambi'],
        ], $owner, $conv->id, 'Set stok 10 untuk semua produk sisanya di Cabang Jambi');

        $this->assertEquals('awaiting_owner_confirmation', $prop['status']);
        $this->assertEquals(2, $prop['product_count']);
        $this->assertEquals(20.0, $prop['total_delta']);

        $exec = $tools->execute('confirm_pending_action', ['confirm_code' => $prop['confirm_code']], $owner, $conv->id, 'YA');
        $this->assertTrue($exec['executed']);
        $this->assertEquals(10.0, (float) Stock::where('branch_id', $jambi['branch_id'])->where('product_id', $p1->id)->value('quantity'));
        $this->assertEquals(10.0, (float) Stock::where('branch_id', $jambi['branch_id'])->where('product_id', $p2->id)->value('quantity'));
        $this->assertEquals(10.0, (float) Stock::where('branch_id', $jambi['branch_id'])->where('product_id', $p3->id)->value('quantity'));

        // 2. Tambah Cabang Bengkulu langsung dengan initial_stock=15 -> semua 3 produk langsung 15 + tercatat di mutasi!
        $bkl = $tools->execute('create_branch', ['name' => 'Cabang Bengkulu', 'region' => 'Sumatera', 'initial_stock' => 15], $owner, $conv->id, 'Tambah cabang Bengkulu stok awal 15');
        $this->assertEquals(15.0, (float) Stock::where('branch_id', $bkl['branch_id'])->where('product_id', $p2->id)->value('quantity'));

        // 3. Sinkronisasi Web ACC -> approval_requests lama otomatis ditutup sehingga bot tidak lagi melaporkan pesanan sudah lunas sebagai pending!
        $buyer = Customer::create(['name' => 'Bu Sari', 'phone' => '6285100001001', 'role' => 'customer', 'branch_id' => $jambi['branch_id']]);
        $draft = app(ApprovalService::class)->createOrderDraft($buyer->id, $jambi['branch_id'], [['product_id' => $p1->id, 'quantity' => 2]], $buyer->phone, 'customer');
        $this->assertEquals(1, $tools->execute('list_pending_approvals', [], $owner, $conv->id, 'cek')['count']);

        app(\App\Services\OrderPaymentService::class)->approveOrderPayment($draft['order']->id, $ownerUser->id, 'web');

        $this->assertEquals('approved', ApprovalRequest::find($draft['approval']->id)->status);
        $this->assertEquals(0, $tools->execute('list_pending_approvals', [], $owner, $conv->id, 'cek')['count']);
        $this->assertEquals(0, $tools->execute('list_pending_orders', [], $owner, $conv->id, 'cek')['total_open_orders']);
        $this->assertEquals(0, $tools->execute('get_business_summary', [], $owner, $conv->id, 'cek')['pending_approvals_count']);
    }

    public function test_customer_cs_quote_confirm_invoice_and_latest_order_lookup(): void
    {
        $branch = Branch::create(['code' => 'JKT-01', 'name' => 'Jakarta Selatan', 'region' => 'Jabodetabek', 'city' => 'Jakarta', 'is_active' => true]);
        $prod = Product::create(['sku' => 'BWM-01', 'name' => 'Bawang Merah', 'category' => 'Bumbu', 'unit' => 'kg', 'price' => 35000, 'min_stock_threshold' => 10, 'is_active' => true]);
        Stock::create(['branch_id' => $branch->id, 'product_id' => $prod->id, 'quantity' => 25]);
        $buyer = Customer::create(['name' => 'Andi', 'phone' => '6285200001234', 'role' => 'customer']);
        $conv = \App\Models\Conversation::create(['channel' => 'voice', 'phone' => $buyer->phone, 'last_active_at' => now()]);
        $buyerActor = ['role' => 'customer', 'phone' => $buyer->phone, 'name' => $buyer->name, 'user_id' => null, 'customer_id' => $buyer->id, 'branch_id' => null];
        $tools = app(\App\Agents\BusinessTools::class);

        // 1. Quote pesanan sebelum konfirmasi -> hitung server-side (10 x 35.000 = 350.000), BELUM buat order di DB
        $quote = $tools->execute('quote_customer_order', [
            'branch' => 'Jakarta',
            'items' => [['product' => 'Bawang Merah', 'quantity' => 10]],
        ], $buyerActor, $conv->id, 'Saya mau beli bawang merah 10 kg di cabang Jakarta');
        $this->assertTrue($quote['can_order']);
        $this->assertEquals(350000.0, $quote['total_rp']);
        $this->assertEquals(0, \App\Models\Order::count());

        // 2. Quote melebihi stok -> ditolak sopan sebelum buat order
        $overQuote = $tools->execute('quote_customer_order', [
            'branch' => 'Jakarta',
            'items' => [['product' => 'Bawang Merah', 'quantity' => 50]],
        ], $buyerActor, $conv->id, 'Beli 50 kg');
        $this->assertFalse($overQuote['can_order']);

        // 3. Pembeli konfirmasi -> create_order_draft buat invoice OI-... + link /bayar/... + pesan WA CS ramah
        $created = $tools->execute('create_order_draft', [
            'branch' => 'Jakarta',
            'items' => [['product' => 'Bawang Merah', 'quantity' => 10]],
        ], $buyerActor, $conv->id, 'Ya lanjut buatkan invoice');
        $this->assertStringStartsWith('OI-', $created['invoice_code']);
        $this->assertStringContainsString('/bayar/', $created['payment_url']);
        $this->assertStringContainsString('kabari saya ya', $created['wa_report_message']);

        // 4. Pembeli cek status tanpa menghafal kode invoice -> otomatis ambil pesanan terakhir miliknya!
        $latest = $tools->execute('check_invoice_status', [], $buyerActor, $conv->id, 'Pesanan saya sudah di-ACC belum?');
        $this->assertTrue($latest['found']);
        $this->assertEquals($created['invoice_code'], $latest['invoice_code']);
        $this->assertEquals('awaiting_payment', $latest['status']);
    }

    public function test_symlink_route_is_owner_only_and_idempotent(): void
    {
        $owner = User::factory()->create(['role' => 'owner', 'phone' => '6281234567890', 'is_active' => true]);
        $branch = Branch::create(['code' => 'JKT-01', 'name' => 'Jakarta', 'region' => 'Jabodetabek', 'city' => 'Jakarta', 'is_active' => true]);
        $admin = User::factory()->create(['role' => 'branch_admin', 'phone' => '6281299998888', 'branch_id' => $branch->id, 'is_active' => true]);

        $this->get('/symlink')->assertRedirect('/login');
        $this->actingAs($admin)->get('/symlink')->assertStatus(403);
        $this->actingAs($owner)
            ->get('/symlink')
            ->assertOk()
            ->assertSee('Sinkronisasi Storage');
    }

    public function test_admin_ai_bubble_chat_persists_history_and_requires_auth(): void
    {
        $owner = User::factory()->create(['role' => 'owner', 'phone' => '6281234567890', 'is_active' => true]);
        $branch = Branch::create(['code' => 'PLM-01', 'name' => 'Palembang Pusat', 'region' => 'Sumatera', 'city' => 'Palembang', 'is_active' => true]);
        $prod = Product::create(['sku' => 'BWM-01', 'name' => 'Bawang Merah', 'category' => 'Bumbu', 'unit' => 'kg', 'price' => 35000, 'min_stock_threshold' => 100, 'is_active' => true]);
        Stock::create(['branch_id' => $branch->id, 'product_id' => $prod->id, 'quantity' => 80]);

        $this->getJson('/assistant/history')->assertStatus(401);
        $this->postJson('/assistant/chat', ['text' => 'halo'])->assertStatus(401);

        $send = $this->actingAs($owner)
            ->postJson('/assistant/chat', ['text' => 'Cek stok bawang merah'])
            ->assertOk()
            ->assertJsonPath('ok', true);
        $this->assertNotEmpty($send->json('reply_text'));

        $hist = $this->actingAs($owner)
            ->getJson('/assistant/history')
            ->assertOk()
            ->assertJsonPath('ok', true);
        $this->assertGreaterThanOrEqual(2, count($hist->json('messages')));
    }
}
