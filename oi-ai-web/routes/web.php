<?php

use App\Http\Controllers\ApprovalController;
use App\Http\Controllers\AssistantChatController;
use App\Http\Controllers\AuditLogController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\InventoryController;
use App\Http\Controllers\LandingController;
use App\Http\Controllers\OrderAdminController;
use App\Http\Controllers\PaymentController;
use App\Http\Controllers\ReportController;
use App\Http\Controllers\SettingsController;
use App\Http\Controllers\SystemMaintenanceController;
use App\Http\Controllers\VoiceCallController;
use App\Http\Controllers\WhatsAppAdminController;
use Illuminate\Support\Facades\Route;

// Public Landing Page & Guest routes
Route::get('/', [LandingController::class, 'index'])->name('landing');
Route::post('/tanya-ai', [LandingController::class, 'askAi'])
    ->middleware('throttle:30,1')
    ->name('landing.ask');

Route::get('/login', [AuthController::class, 'showLogin'])->name('login')->middleware('guest');
Route::post('/login', [AuthController::class, 'login'])->middleware(['guest', 'throttle:10,1']);

// Fallback aman media publik (branding logo & QRIS) untuk shared hosting cPanel
Route::get('/storage/{folder}/{filename}', [SystemMaintenanceController::class, 'servePublicStorage'])
    ->where(['folder' => 'branding|payment', 'filename' => '[A-Za-z0-9._-]+'])
    ->name('storage.public');

// Private Report Links (token SHA-256, 24h expiry, no-referrer & noindex headers)
Route::get('/reports/{token}', [ReportController::class, 'showPrivate'])->name('reports.private');
Route::get('/reports/{token}/pdf', [ReportController::class, 'exportPdf'])->name('reports.pdf');
Route::get('/reports/{token}/csv', [ReportController::class, 'exportCsv'])->name('reports.csv');

// Semi Payment Gateway Pembeli & Cek Invoice Publik
Route::post('/buat-pesanan', [PaymentController::class, 'createWebOrder'])
    ->middleware('throttle:10,1')
    ->name('payment.create');
Route::get('/bayar/{token}', [PaymentController::class, 'showCheckout'])->name('payment.checkout');
Route::post('/bayar/{token}/upload', [PaymentController::class, 'uploadProof'])
    ->middleware('throttle:10,1')
    ->name('payment.upload');
Route::get('/bayar/{token}/proof', [PaymentController::class, 'streamTokenProof'])->name('payment.proof');
Route::get('/cek-pesanan', [PaymentController::class, 'showTrack'])->name('orders.track');
Route::post('/cek-pesanan', [PaymentController::class, 'checkTrack'])
    ->middleware('throttle:20,1')
    ->name('orders.track.check');

// Authenticated Dashboard routes
Route::middleware('auth')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout'])->name('logout');

    Route::get('/dashboard', [DashboardController::class, 'index'])->name('dashboard');
    Route::get('/reports', [ReportController::class, 'index'])->name('reports.index');
    Route::get('/reports/archive/{report}', [ReportController::class, 'showArchive'])
        ->name('reports.archive');
    Route::get('/reports/archive/{report}/pdf', [ReportController::class, 'exportArchivePdf'])
        ->name('reports.archive.pdf');
    Route::get('/reports/archive/{report}/csv', [ReportController::class, 'exportArchiveCsv'])
        ->name('reports.archive.csv');
    Route::post('/reports/generate', [ReportController::class, 'generate'])
        ->middleware('role:owner')
        ->name('reports.generate');

    // WhatsApp AI Agent Console (Pairing Code, QR, Live Status & Simulator)
    Route::get('/whatsapp', [WhatsAppAdminController::class, 'index'])->name('whatsapp.index');
    Route::get('/whatsapp/state', [WhatsAppAdminController::class, 'state'])->name('whatsapp.state');
    Route::post('/whatsapp/command', [WhatsAppAdminController::class, 'sendCommand'])
        ->middleware('role:owner')
        ->name('whatsapp.command');
    Route::post('/whatsapp/simulate', [WhatsAppAdminController::class, 'simulate'])
        ->name('whatsapp.simulate');

    // Asisten Chat Gelembung AI Global di Panel Admin (DeepSeek + Riwayat Persisten)
    Route::get('/assistant/history', [AssistantChatController::class, 'history'])
        ->name('assistant.history');
    Route::post('/assistant/chat', [AssistantChatController::class, 'send'])
        ->middleware('throttle:30,1')
        ->name('assistant.chat');

    // Halaman browser Voice Call & Pusat Persetujuan dipindahkan langsung ke WhatsApp (redirect aman ke dashboard).
    // Endpoint POST di bawah tetap dijaga untuk kompatibilitas API internal & konfirmasi Owner dari WhatsApp/Bot.
    Route::redirect('/voice-call', '/dashboard')->name('voice.index');
    Route::post('/voice-call/turn', [VoiceCallController::class, 'turn'])->name('voice.turn');
    Route::post('/voice-call/transcribe', [VoiceCallController::class, 'transcribeBrowserAudio'])->name('voice.transcribe');

    Route::redirect('/approvals', '/dashboard')->name('approvals.index');
    Route::post('/approvals/{approval}/approve', [ApprovalController::class, 'approve'])
        ->middleware('role:owner')
        ->name('approvals.approve');
    Route::post('/approvals/{approval}/reject', [ApprovalController::class, 'reject'])
        ->middleware('role:owner')
        ->name('approvals.reject');

    // Multi-Branch Inventory (100+ branches ready: search + region filter + pagination)
    Route::get('/inventory', [InventoryController::class, 'index'])->name('inventory.index');
    Route::get('/inventory/data', [InventoryController::class, 'data'])->name('inventory.data');
    Route::post('/inventory/adjust', [InventoryController::class, 'adjust'])->name('inventory.adjust');

    // Agent Audit Logs (owner & branch_admin)
    Route::get('/audit-logs', [AuditLogController::class, 'index'])->name('audit.index');

    // Pesanan & Verifikasi Pembayaran (Semi Payment Gateway — ACC Owner atomik)
    Route::get('/orders', [OrderAdminController::class, 'index'])->name('orders.index');
    Route::get('/orders/search', [OrderAdminController::class, 'search'])->name('orders.search');
    Route::get('/orders/{order}/proof', [OrderAdminController::class, 'streamProof'])->name('orders.proof');
    Route::post('/orders/{order}/approve', [OrderAdminController::class, 'approve'])
        ->middleware('role:owner')
        ->name('orders.approve');
    Route::post('/orders/{order}/reject', [OrderAdminController::class, 'reject'])
        ->middleware('role:owner')
        ->name('orders.reject');

    // System Settings (Manage Owner & Branch Admin WA numbers, Branding, QRIS/Bank, Branches, Products)
    Route::get('/settings', [SettingsController::class, 'index'])
        ->middleware('role:owner')
        ->name('settings.index');
    Route::post('/settings/branding', [SettingsController::class, 'updateBranding'])
        ->middleware('role:owner')
        ->name('settings.branding');
    Route::post('/settings/payment', [SettingsController::class, 'updatePayment'])
        ->middleware('role:owner')
        ->name('settings.payment');
    Route::post('/settings/users', [SettingsController::class, 'storeUser'])
        ->middleware('role:owner')
        ->name('settings.users.store');
    Route::put('/settings/users/{user}', [SettingsController::class, 'updateUser'])
        ->middleware('role:owner')
        ->name('settings.users.update');
    Route::post('/settings/branches', [SettingsController::class, 'storeBranch'])
        ->middleware('role:owner')
        ->name('settings.branches.store');
    Route::post('/settings/products', [SettingsController::class, 'storeProduct'])
        ->middleware('role:owner')
        ->name('settings.products.store');

    // Symlink & verifikasi folder storage cPanel (khusus Owner, aman & idempotent)
    Route::get('/symlink', [SystemMaintenanceController::class, 'createStorageSymlink'])
        ->middleware('role:owner')
        ->name('system.symlink');
    Route::get('/link-storage', [SystemMaintenanceController::class, 'createStorageSymlink'])
        ->middleware('role:owner')
        ->name('system.link-storage');
});
