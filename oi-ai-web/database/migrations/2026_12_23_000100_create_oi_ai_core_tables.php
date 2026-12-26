<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('branches')) {
            Schema::create('branches', function (Blueprint $table) {
                $table->id();
                $table->string('code', 32)->unique();
                $table->string('name', 120);
                $table->string('region', 80)->index();
                $table->string('city', 80)->index();
                $table->string('address', 255)->nullable();
                $table->boolean('is_active')->default(true)->index();
                $table->timestamps();
            });
        }

        if (Schema::hasTable('users')) {
            Schema::table('users', function (Blueprint $table) {
                if (!Schema::hasColumn('users', 'phone')) {
                    $table->string('phone', 25)->nullable()->unique()->after('email');
                }
                if (!Schema::hasColumn('users', 'role')) {
                    $table->string('role', 30)->default('branch_admin')->index()->after('phone');
                }
                if (!Schema::hasColumn('users', 'branch_id')) {
                    $table->foreignId('branch_id')->nullable()->after('role')->constrained('branches')->nullOnDelete();
                }
                if (!Schema::hasColumn('users', 'is_active')) {
                    $table->boolean('is_active')->default(true)->index()->after('branch_id');
                }
            });
        }

        if (!Schema::hasTable('products')) {
            Schema::create('products', function (Blueprint $table) {
                $table->id();
                $table->string('sku', 40)->unique();
                $table->string('name', 150)->index();
                $table->string('category', 80)->default('Bahan Pokok')->index();
                $table->string('unit', 24)->default('kg');
                $table->decimal('price', 14, 2);
                $table->decimal('min_stock_threshold', 12, 2)->default(20);
                $table->boolean('is_active')->default(true)->index();
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('stocks')) {
            Schema::create('stocks', function (Blueprint $table) {
                $table->id();
                $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
                $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
                $table->decimal('quantity', 12, 2)->default(0);
                $table->timestamps();

                $table->unique(['branch_id', 'product_id']);
                $table->index(['product_id', 'quantity']);
            });
        }

        if (!Schema::hasTable('customers')) {
            Schema::create('customers', function (Blueprint $table) {
                $table->id();
                $table->string('name', 120);
                $table->string('phone', 25)->unique();
                $table->string('role', 30)->default('customer')->index();
                $table->foreignId('branch_id')->nullable()->constrained('branches')->nullOnDelete();
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('orders')) {
            Schema::create('orders', function (Blueprint $table) {
                $table->id();
                $table->string('order_code', 40)->unique();
                $table->foreignId('customer_id')->constrained('customers')->restrictOnDelete();
                $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
                $table->string('status', 32)->default('pending_approval')->index();
                $table->decimal('total', 14, 2)->default(0);
                $table->text('notes')->nullable();
                $table->timestamp('completed_at')->nullable();
                $table->timestamps();

                $table->index(['branch_id', 'status', 'created_at']);
                $table->index(['status', 'created_at']);
            });
        }

        if (!Schema::hasTable('order_items')) {
            Schema::create('order_items', function (Blueprint $table) {
                $table->id();
                $table->foreignId('order_id')->constrained('orders')->cascadeOnDelete();
                $table->foreignId('product_id')->constrained('products')->restrictOnDelete();
                $table->decimal('quantity', 12, 2);
                $table->decimal('price', 14, 2);
                $table->decimal('subtotal', 14, 2);
                $table->timestamps();

                $table->index(['order_id', 'product_id']);
            });
        }

        if (!Schema::hasTable('conversations')) {
            Schema::create('conversations', function (Blueprint $table) {
                $table->id();
                $table->string('channel', 24)->default('whatsapp');
                $table->string('phone', 40);
                $table->timestamp('last_active_at')->nullable()->index();
                $table->timestamps();

                $table->unique(['channel', 'phone']);
            });
        }

        if (!Schema::hasTable('messages')) {
            Schema::create('messages', function (Blueprint $table) {
                $table->id();
                $table->foreignId('conversation_id')->constrained('conversations')->cascadeOnDelete();
                $table->string('wa_message_id', 128)->nullable()->unique();
                $table->string('direction', 8); // in | out
                $table->string('type', 20)->default('text'); // text | audio | image
                $table->string('status', 20)->default('done')->index(); // processing | done | failed
                $table->text('content');
                $table->text('transcript')->nullable();
                $table->timestamps();

                $table->index(['conversation_id', 'created_at']);
            });
        }

        if (!Schema::hasTable('approval_requests')) {
            Schema::create('approval_requests', function (Blueprint $table) {
                $table->id();
                $table->string('action_type', 48)->index(); // approve_order | bulk_stock_adjustment
                $table->unsignedBigInteger('reference_id')->nullable()->index();
                $table->foreignId('conversation_id')->nullable()->constrained('conversations')->nullOnDelete();
                $table->string('requested_by_phone', 40)->nullable()->index();
                $table->string('requested_by_role', 30)->nullable();
                $table->string('title', 180);
                $table->text('summary_text')->nullable();
                $table->json('payload');
                $table->string('confirm_code', 12)->nullable();
                $table->string('status', 24)->default('pending'); // pending | approved | rejected | expired | cancelled
                $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
                $table->string('approved_via', 24)->nullable(); // web | whatsapp
                $table->text('decision_note')->nullable();
                $table->timestamp('expires_at')->nullable()->index();
                $table->timestamp('executed_at')->nullable();
                $table->timestamps();

                $table->index(['status', 'created_at']);
            });
        }

        if (!Schema::hasTable('stock_movements')) {
            Schema::create('stock_movements', function (Blueprint $table) {
                $table->id();
                $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
                $table->foreignId('product_id')->constrained('products')->restrictOnDelete();
                $table->string('type', 24)->index(); // in | out | adjustment | order
                $table->decimal('qty_before', 12, 2);
                $table->decimal('qty_delta', 12, 2);
                $table->decimal('qty_after', 12, 2);
                $table->string('actor_type', 24)->default('user'); // user | ai_confirmed | system
                $table->unsignedBigInteger('actor_id')->nullable();
                $table->string('reference_type', 40)->nullable();
                $table->unsignedBigInteger('reference_id')->nullable();
                $table->string('note', 255)->nullable();
                $table->timestamps();

                $table->index(['branch_id', 'product_id', 'created_at']);
                $table->index(['created_at']);
            });
        }

        if (!Schema::hasTable('agent_logs')) {
            Schema::create('agent_logs', function (Blueprint $table) {
                $table->id();
                $table->foreignId('conversation_id')->nullable()->constrained('conversations')->nullOnDelete();
                $table->foreignId('message_id')->nullable()->constrained('messages')->nullOnDelete();
                $table->foreignId('approval_request_id')->nullable()->constrained('approval_requests')->nullOnDelete();
                $table->string('actor_phone', 40)->nullable()->index();
                $table->string('actor_role', 30)->nullable();
                $table->string('tool_name', 80)->index();
                $table->json('input')->nullable();
                $table->json('output')->nullable();
                $table->unsignedInteger('prompt_tokens')->default(0);
                $table->unsignedInteger('completion_tokens')->default(0);
                $table->decimal('estimated_cost_usd', 10, 6)->default(0);
                $table->unsignedInteger('latency_ms')->default(0);
                $table->string('status', 20)->default('success')->index(); // success | error | denied
                $table->timestamps();

                $table->index(['created_at', 'status']);
            });
        }

        if (!Schema::hasTable('business_reports')) {
            Schema::create('business_reports', function (Blueprint $table) {
                $table->id();
                $table->foreignId('owner_id')->nullable()->constrained('users')->nullOnDelete();
                $table->string('title', 180)->default('Laporan Bisnis Multi-Cabang');
                $table->string('report_type', 48)->default('multi_branch_overview');
                $table->date('period_start');
                $table->date('period_end');
                $table->json('report_data');
                $table->string('access_token_hash', 64)->unique();
                $table->timestamp('expires_at')->index();
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('wa_sessions')) {
            Schema::create('wa_sessions', function (Blueprint $table) {
                $table->id();
                $table->string('instance_key', 32)->unique()->default('primary');
                $table->string('status', 32)->default('offline'); // offline | connecting | waiting_qr | waiting_pairing | connected | reconnecting | disconnected
                $table->string('connected_phone', 32)->nullable();
                $table->longText('qr_code')->nullable();
                $table->string('pairing_code', 20)->nullable();
                $table->string('pending_command_id', 64)->nullable();
                $table->string('pending_command', 32)->nullable(); // request_pairing | request_qr | reconnect | logout
                $table->json('command_payload')->nullable();
                $table->string('last_command_result', 255)->nullable();
                $table->text('last_error')->nullable();
                $table->string('bot_version', 24)->nullable();
                $table->timestamp('last_seen_at')->nullable();
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('wa_sessions');
        Schema::dropIfExists('business_reports');
        Schema::dropIfExists('agent_logs');
        Schema::dropIfExists('stock_movements');
        Schema::dropIfExists('approval_requests');
        Schema::dropIfExists('messages');
        Schema::dropIfExists('conversations');
        Schema::dropIfExists('order_items');
        Schema::dropIfExists('orders');
        Schema::dropIfExists('customers');
        Schema::dropIfExists('stocks');
        Schema::dropIfExists('products');

        if (Schema::hasTable('users')) {
            Schema::table('users', function (Blueprint $table) {
                if (Schema::hasColumn('users', 'branch_id')) {
                    $table->dropConstrainedForeignId('branch_id');
                }
                foreach (['is_active', 'role', 'phone'] as $col) {
                    if (Schema::hasColumn('users', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }

        Schema::dropIfExists('branches');
    }
};
