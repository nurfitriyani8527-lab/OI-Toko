<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('app_settings')) {
            Schema::create('app_settings', function (Blueprint $table) {
                $table->id();
                $table->string('key', 64)->unique();
                $table->text('value')->nullable();
                $table->timestamps();
            });
        }

        if (Schema::hasTable('orders')) {
            Schema::table('orders', function (Blueprint $table) {
                if (!Schema::hasColumn('orders', 'invoice_code')) {
                    $table->string('invoice_code', 40)->nullable()->unique()->after('order_code');
                }
                if (!Schema::hasColumn('orders', 'payment_token_hash')) {
                    $table->string('payment_token_hash', 64)->nullable()->unique()->after('invoice_code');
                }
                if (!Schema::hasColumn('orders', 'payment_method')) {
                    $table->string('payment_method', 24)->nullable()->after('status');
                }
                if (!Schema::hasColumn('orders', 'payment_proof_path')) {
                    $table->string('payment_proof_path', 255)->nullable()->after('payment_method');
                }
                if (!Schema::hasColumn('orders', 'payment_proof_note')) {
                    $table->string('payment_proof_note', 255)->nullable()->after('payment_proof_path');
                }
                if (!Schema::hasColumn('orders', 'payment_uploaded_at')) {
                    $table->timestamp('payment_uploaded_at')->nullable()->after('payment_proof_note');
                }
                if (!Schema::hasColumn('orders', 'verified_by')) {
                    $table->foreignId('verified_by')->nullable()->after('payment_uploaded_at')->constrained('users')->nullOnDelete();
                }
                if (!Schema::hasColumn('orders', 'verified_at')) {
                    $table->timestamp('verified_at')->nullable()->after('verified_by');
                }
                if (!Schema::hasColumn('orders', 'rejection_reason')) {
                    $table->string('rejection_reason', 255)->nullable()->after('verified_at');
                }
            });

            // Safe backfill: pastikan pesanan lama punya invoice_code yang unik tanpa merusak data
            if (Schema::hasColumn('orders', 'invoice_code')) {
                DB::table('orders')
                    ->whereNull('invoice_code')
                    ->update(['invoice_code' => DB::raw('order_code')]);
            }
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('orders')) {
            Schema::table('orders', function (Blueprint $table) {
                if (Schema::hasColumn('orders', 'verified_by')) {
                    $table->dropConstrainedForeignId('verified_by');
                }
                $cols = array_filter([
                    'invoice_code',
                    'payment_token_hash',
                    'payment_method',
                    'payment_proof_path',
                    'payment_proof_note',
                    'payment_uploaded_at',
                    'verified_at',
                    'rejection_reason',
                ], fn ($c) => Schema::hasColumn('orders', $c));
                if (!empty($cols)) {
                    $table->dropColumn($cols);
                }
            });
        }

        Schema::dropIfExists('app_settings');
    }
};
