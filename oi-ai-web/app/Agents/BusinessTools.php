<?php

namespace App\Agents;

use App\Models\ApprovalRequest;
use App\Models\Branch;
use App\Models\Order;
use App\Models\Product;
use App\Models\Stock;
use App\Models\StockMovement;
use App\Services\ApprovalService;
use App\Services\AppSettingService;
use App\Services\ForecastService;
use App\Services\OrderPaymentService;
use App\Services\ReportService;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class BusinessTools
{
    public function __construct(
        private readonly ApprovalService $approvalService,
        private readonly ReportService $reportService,
        private readonly ForecastService $forecastService,
        private readonly OrderPaymentService $orderPaymentService,
        private readonly AppSettingService $settingService
    ) {
    }

    /**
     * Daftar definisi tools (OpenAI/DeepSeek function calling format)
     * yang difilter ketat berdasarkan role user.
     * CATATAN KEAMANAN: tool `approve_order` SENGAJA TIDAK diekspos ke LLM!
     */
    public function definitionsForRole(string $role, bool $compact = false): array
    {
        $tools = [];

        $tools[] = $this->schema(
            'get_product_catalog',
            $compact ? 'Daftar produk aktif & harga.' : 'Ambil daftar produk/bahan aktif, satuan, harga resmi, dan batas minimum stok.',
            [
                'search' => ['type' => 'string', 'description' => $compact ? 'Kata kunci.' : 'Kata kunci nama produk (opsional).'],
                'limit' => ['type' => 'integer', 'description' => $compact ? 'Maks hasil.' : 'Maksimal hasil (default 15, maks 30).'],
            ]
        );

        $tools[] = $this->schema(
            'search_branches',
            $compact ? 'Cari cabang/region.' : 'Cari cabang berdasarkan nama, kota, kode, atau region (aman untuk skala 100+ cabang).',
            [
                'query' => ['type' => 'string', 'description' => $compact ? 'Nama/kota.' : 'Nama/kota/kode cabang (opsional).'],
                'region' => ['type' => 'string', 'description' => $compact ? 'Region.' : 'Nama region mis. Jabodetabek, Jawa Barat, Sumatera (opsional).'],
                'limit' => ['type' => 'integer', 'description' => $compact ? 'Maks baris.' : 'Maksimal baris (default 15, maks 25).'],
            ]
        );

        $tools[] = $this->schema(
            'get_stock',
            $compact
                ? 'Cek stok 1 produk atau seluruh produk di suatu cabang/region.'
                : 'Cek kuantitas stok real-time produk per cabang/region. Kosongkan `product` (atau isi "semua") jika ingin melihat SELURUH stok barang di satu cabang atau region.',
            [
                'product' => ['type' => 'string', 'description' => $compact ? 'Nama/SKU (kosong=semua).' : 'Nama atau SKU produk (kosongkan untuk melihat seluruh produk di cabang/region).'],
                'branch' => ['type' => 'string', 'description' => $compact ? 'Cabang.' : 'Nama/kode/kota cabang (opsional).'],
                'region' => ['type' => 'string', 'description' => $compact ? 'Region.' : 'Filter wilayah/region (opsional).'],
            ]
        );

        $tools[] = $this->schema(
            'quote_customer_order',
            $compact
                ? 'Hitung rincian harga, cek stok cabang, & total pembayaran pesanan pembeli SEBELUM konfirmasi buat invoice.'
                : 'Hitung rincian harga resmi, cek ketersediaan stok di cabang tujuan, dan total pembayaran pesanan pembeli (read-only, belum membuat invoice). WAJIB dipanggil dulu saat pembeli ingin membeli barang agar pembeli bisa mengonfirmasi totalnya sebelum `create_order_draft` dipanggil.',
            [
                'branch' => ['type' => 'string', 'description' => $compact ? 'Cabang.' : 'Nama/kode/kota cabang tujuan pembelian.'],
                'items' => [
                    'type' => 'array',
                    'description' => $compact ? 'Item dibeli.' : 'Daftar produk & kuantitas yang ingin dibeli.',
                    'items' => [
                        'type' => 'object',
                        'properties' => [
                            'product' => ['type' => 'string'],
                            'quantity' => ['type' => 'number'],
                        ],
                        'required' => ['product', 'quantity'],
                    ],
                ],
            ],
            ['branch', 'items']
        );

        $tools[] = $this->schema(
            'create_order_draft',
            $compact
                ? 'Buat invoice OI-... & kirim link pembayaran QRIS/transfer ke WA setelah pembeli konfirmasi.'
                : 'Membuat pesanan pembeli multi-item dengan kode invoice unik (OI-...), mengecek stok cabang, dan menghasilkan tautan pembayaran privat (/bayar/{token}) agar pembeli bisa scan QRIS/transfer dan unggah bukti bayar. Panggil SETELAH pembeli mengonfirmasi total dari `quote_customer_order`. Stok baru dipotong setelah Owner ACC.',
            [
                'branch' => ['type' => 'string', 'description' => $compact ? 'Cabang.' : 'Nama/kode/kota cabang tujuan pesanan.'],
                'items' => [
                    'type' => 'array',
                    'description' => $compact ? 'Item pesanan.' : 'Daftar produk & kuantitas yang dipesan.',
                    'items' => [
                        'type' => 'object',
                        'properties' => [
                            'product' => ['type' => 'string'],
                            'quantity' => ['type' => 'number'],
                        ],
                        'required' => ['product', 'quantity'],
                    ],
                ],
                'notes' => ['type' => 'string', 'description' => $compact ? 'Catatan.' : 'Catatan pesanan (opsional).'],
            ],
            ['branch', 'items']
        );

        $tools[] = $this->schema(
            'check_invoice_status',
            $compact ? 'Cek status invoice apakah sudah di-ACC atau belum (kosongkan kode untuk pesanan terakhir pembeli).' : 'Cek status pembayaran & verifikasi invoice (OI-... atau ORD-...). Pembeli bisa mengosongkan `invoice_code` untuk mengecek pesanan terakhir miliknya; Owner bisa cek semua cabang.',
            [
                'invoice_code' => ['type' => 'string', 'description' => $compact ? 'Kode invoice (opsional).' : 'Kode invoice seperti OI-20261224-ABCD (opsional untuk pembeli agar cek pesanan terbarunya).'],
            ]
        );

        if (in_array($role, ['branch_admin', 'owner'], true)) {
            $tools[] = $this->schema(
                'list_pending_orders',
                $compact
                    ? 'Daftar semua pesanan/pembayaran belum lunas (pending_approval, awaiting_verification, awaiting_payment).'
                    : 'Tampilkan daftar pesanan & pembayaran yang belum selesai. Default status="open" menampilkan SEMUA status terbuka sekaligus (pending_approval / menunggu konfirmasi, awaiting_verification / menunggu ACC bukti bayar, awaiting_payment / menunggu pembayaran) lengkap dengan hitungan per status.',
                [
                    'status' => ['type' => 'string', 'description' => $compact ? 'open|all|status.' : 'open (default: semua yang belum lunas) | awaiting_verification | awaiting_payment | pending_approval | rejected | completed | all.'],
                    'search' => ['type' => 'string', 'description' => $compact ? 'Nama/invoice.' : 'Cari berdasarkan nama pelanggan atau kode invoice (opsional).'],
                    'branch' => ['type' => 'string', 'description' => $compact ? 'Cabang.' : 'Filter nama/kode/kota cabang (opsional, khusus Owner).'],
                    'limit' => ['type' => 'integer', 'description' => $compact ? 'Maks baris.' : 'Maksimal baris (default 10, maks 25).'],
                ]
            );
            $tools[] = $this->schema(
                'get_order_detail',
                $compact
                    ? 'Detail lengkap pesanan/pembayaran by invoice atau nama pembeli.'
                    : 'Ambil detail lengkap satu pesanan/pembayaran: daftar item, harga, subtotal, total, cabang, pelanggan, metode & status bukti bayar, catatan, alasan tolak, dan waktu verifikasi. Bisa dicari dengan kode invoice (OI-.../ORD-...) atau nama pembeli.',
                [
                    'invoice_code' => ['type' => 'string', 'description' => $compact ? 'Kode invoice.' : 'Kode invoice/order seperti ORD-PEND-201 atau OI-20261224-ABCD (opsional jika isi customer).'],
                    'customer' => ['type' => 'string', 'description' => $compact ? 'Nama pembeli.' : 'Nama pembeli untuk mencari pesanan terbaru/terbuka miliknya (opsional jika isi invoice_code).'],
                ]
            );
            $tools[] = $this->schema(
                'get_stock_movements',
                $compact
                    ? 'Riwayat mutasi stok (masuk/keluar/order/koreksi).'
                    : 'Ambil riwayat mutasi stok (stock_movements): perubahan sebelum->delta->sesudah, tipe (in/out/adjustment/order), aktor, catatan, dan waktu. Bisa difilter per cabang, produk, tipe, dan rentang hari.',
                [
                    'branch' => ['type' => 'string', 'description' => $compact ? 'Cabang.' : 'Filter nama/kode/kota cabang (opsional; Branch Admin terkunci di cabangnya).'],
                    'product' => ['type' => 'string', 'description' => $compact ? 'Produk.' : 'Filter nama atau SKU produk (opsional).'],
                    'type' => ['type' => 'string', 'description' => $compact ? 'in|out|adjustment|order.' : 'Tipe mutasi: in | out | adjustment | order (opsional).'],
                    'days' => ['type' => 'integer', 'description' => $compact ? 'Hari (def 30).' : 'Rentang hari ke belakang (default 30, maks 180).'],
                    'limit' => ['type' => 'integer', 'description' => $compact ? 'Maks baris.' : 'Maksimal baris terbaru (default 15, maks 30).'],
                ]
            );
            $tools[] = $this->schema(
                'get_branch_sales',
                $compact ? 'Omzet & order selesai.' : 'Ringkasan omzet dan jumlah transaksi selesai (Branch Admin terkunci di cabangnya sendiri).',
                [
                    'branch' => ['type' => 'string', 'description' => $compact ? 'Cabang.' : 'Nama cabang (opsional untuk Owner).'],
                    'days' => ['type' => 'integer', 'description' => $compact ? 'Hari (def 30).' : 'Rentang hari (default 30, maks 90).'],
                ]
            );
        }

        if ($role === 'owner') {
            $tools[] = $this->schema(
                'get_business_summary',
                $compact
                    ? 'Ringkasan eksekutif bisnis (omzet, pembayaran menunggu, aset, stok menipis, top produk).'
                    : 'Ringkasan eksekutif lengkap dalam 1 panggilan: omzet periode, jumlah pesanan selesai vs terbuka (rinci per status pending_approval/awaiting_verification/awaiting_payment), jumlah usulan pending (approval_requests), nilai aset stok, stok menipis/habis, Top 3 produk terlaris, dan daftar pesanan terbuka teratas.',
                [
                    'branch' => ['type' => 'string', 'description' => $compact ? 'Cabang (opsional).' : 'Nama/kota/kode cabang (kosongkan untuk seluruh cabang).'],
                    'days' => ['type' => 'integer', 'description' => $compact ? 'Hari (def 30).' : 'Rentang hari omzet & top produk (default 30, maks 90).'],
                ]
            );

            $tools[] = $this->schema(
                'list_pending_approvals',
                $compact
                    ? 'Daftar usulan aksi AI yang menunggu konfirmasi Owner (kode konfirmasi).'
                    : 'Tampilkan daftar usulan perubahan stok atau ACC/tolak pembayaran yang masih pending menunggu konfirmasi eksplisit Owner (beserta confirm_code).',
                [
                    'limit' => ['type' => 'integer', 'description' => $compact ? 'Maks baris.' : 'Maksimal usulan (default 10).'],
                ]
            );

            $tools[] = $this->schema(
                'get_low_stock_report',
                $compact ? 'Daftar stok menipis.' : 'Ringkasan stok menipis di bawah batas minimum seluruh cabang (maks 15 baris teratas + total per region).',
                [
                    'region' => ['type' => 'string', 'description' => $compact ? 'Region.' : 'Filter wilayah (opsional).'],
                    'limit' => ['type' => 'integer', 'description' => $compact ? 'Maks item.' : 'Maksimal daftar item (default 10).'],
                ]
            );

            $tools[] = $this->schema(
                'get_best_selling_products',
                $compact ? 'Top 5 produk terlaris.' : 'Peringkat Top 5 produk terlaris dari pesanan berstatus completed.',
                [
                    'days' => ['type' => 'integer', 'description' => $compact ? 'Hari.' : 'Rentang hari (default 30).'],
                ]
            );

            $tools[] = $this->schema(
                'forecast_product_demand',
                $compact ? 'Estimasi demand 4 minggu.' : 'Estimasi kebutuhan stok minggu depan menggunakan Moving Average 4 minggu kalender penuh.',
                [
                    'product' => ['type' => 'string', 'description' => $compact ? 'Produk.' : 'Nama produk.'],
                    'branch' => ['type' => 'string', 'description' => $compact ? 'Cabang.' : 'Nama cabang (opsional).'],
                ],
                ['product']
            );

            $tools[] = $this->schema(
                'get_asset_and_sales_forecast',
                $compact
                    ? 'Hitung total nilai aset stok, estimasi penjualan ke depan, produk paling laku, & kirim link laporan privat ke WA.'
                    : 'Hitung total nilai aset stok saat ini (stok x harga), omzet aktual, estimasi penjualan minggu depan & 4 minggu (Moving Average 4 minggu), serta produk paling laku untuk satu cabang atau seluruh cabang. Secara default membuat snapshot laporan privat 24 jam dan mengembalikan tautan untuk dikirim ke WhatsApp.',
                [
                    'branch' => ['type' => 'string', 'description' => $compact ? 'Cabang (opsional).' : 'Nama/kota/kode cabang (kosongkan untuk seluruh cabang).'],
                    'days' => ['type' => 'integer', 'description' => $compact ? 'Hari (def 30).' : 'Rentang hari omzet aktual (default 30, maks 90).'],
                    'send_report_link' => ['type' => 'boolean', 'description' => $compact ? 'Buat link WA (def true).' : 'True untuk membuat tautan laporan privat yang langsung dikirim ke chat WhatsApp (default true).'],
                ]
            );

            $tools[] = $this->schema(
                'generate_report',
                $compact ? 'Buat link laporan privat 24 jam.' : 'Simpan laporan bisnis, nilai aset & estimasi stok ke arsip privat lalu kembalikan tautan aman (berlaku 24 jam).',
                [
                    'branch' => ['type' => 'string', 'description' => $compact ? 'Cabang.' : 'Nama cabang (kosongkan untuk seluruh cabang).'],
                    'days' => ['type' => 'integer', 'description' => $compact ? 'Hari.' : 'Rentang hari (default 30).'],
                ]
            );

            $tools[] = $this->schema(
                'propose_bulk_stock_adjustment',
                $compact
                    ? 'Usulkan tambah/kurang/set/bagi rata stok untuk 1 produk, beberapa produk, atau SEMUA produk sekaligus di 1/banyak cabang (butuh konfirmasi).'
                    : 'Usulkan tambah/kurang/set atau bagi rata stok untuk 1 produk, beberapa produk (`products`), atau SELURUH produk aktif (`all_products: true`, bisa ditambah `only_zero_stock: true` khusus produk yang masih 0) di 1 hingga 100+ cabang sekaligus dalam SATU usulan atomik. Wajib mengembalikan preview sebelum->sesudah dan menunggu konfirmasi eksplisit Owner (YA/OK) sebelum dieksekusi.',
                [
                    'product' => ['type' => 'string', 'description' => $compact ? '1 produk (opsional jika all_products).' : 'Nama atau SKU 1 produk (opsional jika pakai all_products=true atau products).'],
                    'products' => [
                        'type' => 'array',
                        'items' => ['type' => 'string'],
                        'description' => $compact ? 'Daftar produk.' : 'Daftar beberapa nama/SKU produk sekaligus (opsional).',
                    ],
                    'all_products' => ['type' => 'boolean', 'description' => $compact ? 'Semua produk.' : 'True untuk menerapkan ke SELURUH produk aktif sekaligus dalam 1 transaksi.'],
                    'only_zero_stock' => ['type' => 'boolean', 'description' => $compact ? 'Hanya stok 0.' : 'True jika hanya ingin mengisi produk yang stoknya masih 0 di cabang target.'],
                    'mode' => ['type' => 'string', 'enum' => ['add', 'subtract', 'set'], 'description' => 'add|subtract|set'],
                    'quantity' => ['type' => 'number', 'description' => $compact ? 'Jumlah.' : 'Jumlah satuan per produk per cabang.'],
                    'branches' => [
                        'type' => 'array',
                        'items' => ['type' => 'string'],
                        'description' => $compact ? 'Daftar cabang.' : 'Daftar nama/kode cabang target (opsional).',
                    ],
                    'region' => ['type' => 'string', 'description' => $compact ? 'Region.' : 'Terapkan ke seluruh cabang pada region ini (opsional).'],
                    'all_branches' => ['type' => 'boolean', 'description' => $compact ? 'Semua cabang.' : 'True jika diterapkan ke seluruh cabang aktif.'],
                    'note' => ['type' => 'string', 'description' => $compact ? 'Alasan.' : 'Alasan perubahan stok (opsional).'],
                ],
                ['mode', 'quantity']
            );

            $tools[] = $this->schema(
                'confirm_pending_action',
                $compact ? 'Eksekusi usulan pending setelah Owner setuju.' : 'Eksekusi usulan perubahan stok massal pending milik Owner HANYA jika pesan terbaru dari Owner berisi persetujuan eksplisit (mis. YA, OK, SETUJU, KONFIRMASI, LANJUT).',
                [
                    'confirm_code' => ['type' => 'string', 'description' => $compact ? 'Kode 4 char.' : 'Kode konfirmasi 4 karakter (opsional).'],
                ]
            );

            $tools[] = $this->schema(
                'cancel_pending_action',
                $compact ? 'Batalkan usulan stok pending.' : 'Batalkan usulan perubahan stok massal yang masih pending milik Owner.',
                [
                    'confirm_code' => ['type' => 'string', 'description' => $compact ? 'Kode 4 char.' : 'Kode konfirmasi 4 karakter (opsional).'],
                ]
            );

            $tools[] = $this->schema(
                'create_branch',
                $compact ? 'Tambah cabang baru ke database & web (bisa sekalian isi initial_stock semua produk).' : 'Tambah cabang baru ke database dan dashboard web (khusus Owner). Otomatis menginisialisasi baris stok untuk semua produk aktif (default 0, atau isi `initial_stock` jika Owner minta stok awal langsung terisi).',
                [
                    'name' => ['type' => 'string', 'description' => $compact ? 'Nama cabang.' : 'Nama cabang baru, mis. Cabang Jambi.'],
                    'city' => ['type' => 'string', 'description' => $compact ? 'Kota.' : 'Kota cabang (opsional, default dari nama cabang).'],
                    'region' => ['type' => 'string', 'description' => $compact ? 'Region/wilayah.' : 'Wilayah/region, mis. Sumatera, Sulawesi, Jabodetabek (opsional).'],
                    'code' => ['type' => 'string', 'description' => $compact ? 'Kode cabang (opsional).' : 'Kode unik cabang, mis. CBG-JMB (kosongkan agar dibuat otomatis).'],
                    'address' => ['type' => 'string', 'description' => $compact ? 'Alamat (opsional).' : 'Alamat singkat cabang (opsional).'],
                    'initial_stock' => ['type' => 'number', 'description' => $compact ? 'Stok awal semua produk (def 0).' : 'Stok awal untuk setiap produk aktif di cabang baru ini jika diminta Owner (default 0).'],
                ],
                ['name']
            );

            $tools[] = $this->schema(
                'create_product',
                $compact ? 'Tambah produk/barang baru ke database & seluruh cabang.' : 'Tambah produk/barang baru ke database dan dashboard web (khusus Owner). Otomatis dibuatkan stok di semua cabang aktif.',
                [
                    'name' => ['type' => 'string', 'description' => $compact ? 'Nama produk.' : 'Nama produk/barang baru, mis. Tomat Merah.'],
                    'price' => ['type' => 'number', 'description' => $compact ? 'Harga (Rp).' : 'Harga satuan dalam Rupiah (angka >= 0).'],
                    'unit' => ['type' => 'string', 'description' => $compact ? 'Satuan (def kg).' : 'Satuan barang, mis. kg, liter, dus, pcs (default kg).'],
                    'category' => ['type' => 'string', 'description' => $compact ? 'Kategori.' : 'Kategori produk (default Bahan Pokok).'],
                    'min_stock_threshold' => ['type' => 'number', 'description' => $compact ? 'Min stok (def 20).' : 'Batas minimum stok untuk alert restock (default 20).'],
                    'sku' => ['type' => 'string', 'description' => $compact ? 'SKU (opsional).' : 'Kode SKU unik (kosongkan agar dibuat otomatis).'],
                    'initial_stock' => ['type' => 'number', 'description' => $compact ? 'Stok awal (def 0).' : 'Stok awal per cabang aktif jika diminta (default 0).'],
                ],
                ['name', 'price']
            );

            $tools[] = $this->schema(
                'update_product',
                $compact ? 'Ubah harga, nama, satuan, min stok, atau status aktif produk.' : 'Perbarui data produk yang sudah ada di database dan dashboard web (khusus Owner): harga, nama, satuan, kategori, batas minimum stok, atau status aktif.',
                [
                    'product' => ['type' => 'string', 'description' => $compact ? 'Nama/SKU produk.' : 'Nama atau SKU produk yang ingin diubah.'],
                    'new_name' => ['type' => 'string', 'description' => $compact ? 'Nama baru.' : 'Nama baru produk (opsional).'],
                    'price' => ['type' => 'number', 'description' => $compact ? 'Harga baru (Rp).' : 'Harga satuan baru dalam Rupiah (opsional).'],
                    'unit' => ['type' => 'string', 'description' => $compact ? 'Satuan baru.' : 'Satuan baru (opsional).'],
                    'category' => ['type' => 'string', 'description' => $compact ? 'Kategori baru.' : 'Kategori baru (opsional).'],
                    'min_stock_threshold' => ['type' => 'number', 'description' => $compact ? 'Min stok baru.' : 'Batas minimum stok baru (opsional).'],
                    'is_active' => ['type' => 'boolean', 'description' => $compact ? 'Aktif/nonaktif.' : 'True untuk aktifkan, false untuk nonaktifkan produk (opsional).'],
                ],
                ['product']
            );

            $tools[] = $this->schema(
                'update_branch',
                $compact ? 'Ubah data cabang (nama, kota, region, alamat, aktif).' : 'Perbarui data cabang yang sudah ada di database dan web (khusus Owner): nama, kota, region, alamat, atau status aktif.',
                [
                    'branch' => ['type' => 'string', 'description' => $compact ? 'Cabang target.' : 'Nama, kota, atau kode cabang yang ingin diubah.'],
                    'new_name' => ['type' => 'string', 'description' => 'Nama baru (opsional).'],
                    'city' => ['type' => 'string', 'description' => 'Kota baru (opsional).'],
                    'region' => ['type' => 'string', 'description' => 'Region baru (opsional).'],
                    'address' => ['type' => 'string', 'description' => 'Alamat baru (opsional).'],
                    'is_active' => ['type' => 'boolean', 'description' => 'Status aktif cabang (opsional).'],
                ],
                ['branch']
            );

            $tools[] = $this->schema(
                'propose_order_payment_decision',
                $compact ? 'Usulkan ACC atau tolak pembayaran invoice (butuh konfirmasi Owner).' : 'Usulkan ACC (approve) atau penolakan (reject) pembayaran invoice pembeli. Wajib menampilkan ringkasan invoice & meminta konfirmasi YA/OK dari Owner sebelum stok dipotong.',
                [
                    'invoice_code' => ['type' => 'string', 'description' => 'Kode invoice mis. OI-20261224-ABCD.'],
                    'decision' => ['type' => 'string', 'enum' => ['approve', 'reject'], 'description' => 'approve untuk ACC & potong stok, reject untuk tolak.'],
                    'reason' => ['type' => 'string', 'description' => 'Catatan/alasan (opsional, disarankan saat menolak).'],
                ],
                ['invoice_code', 'decision']
            );

            $tools[] = $this->schema(
                'update_app_branding',
                $compact ? 'Ubah nama aplikasi atau tagline web (Landing & Admin).' : 'Ubah nama aplikasi atau tagline yang tampil di Landing Page, Login, dan Dashboard Admin (khusus Owner).',
                [
                    'app_name' => ['type' => 'string', 'description' => 'Nama aplikasi baru (opsional).'],
                    'app_tagline' => ['type' => 'string', 'description' => 'Tagline baru (opsional).'],
                ]
            );

            $tools[] = $this->schema(
                'update_payment_settings',
                $compact ? 'Ubah info rekening transfer & instruksi bayar web.' : 'Ubah nama bank, nomor rekening, atas nama, dan instruksi pembayaran yang tampil di halaman pembayaran pembeli (/bayar/{token}). Khusus Owner.',
                [
                    'bank_name' => ['type' => 'string', 'description' => 'Nama bank (mis. BCA, Mandiri, BRI).'],
                    'bank_account' => ['type' => 'string', 'description' => 'Nomor rekening transfer.'],
                    'bank_holder' => ['type' => 'string', 'description' => 'Nama pemilik rekening.'],
                    'instructions' => ['type' => 'string', 'description' => 'Instruksi singkat untuk pembeli.'],
                ]
            );
        }

        return $tools;
    }

    /**
     * Eksekusi tool dengan validasi ulang role, branch scope, dan parameter di server.
     */
    public function execute(string $name, array $args, array $actor, int $conversationId, string $rawUserText): array
    {
        $role = $actor['role'];

        return match ($name) {
            'get_product_catalog' => $this->getProductCatalog($args),
            'search_branches' => $this->searchBranches($args),
            'get_stock' => $this->getStock($args, $actor),
            'quote_customer_order' => $this->quoteCustomerOrder($args),
            'create_order_draft' => $this->createOrderDraft($args, $actor, $conversationId),
            'check_invoice_status' => $this->checkInvoiceStatus($args, $actor),
            'list_pending_orders' => $this->requireRole($role, ['branch_admin', 'owner'], fn () => $this->listPendingOrders($args, $actor)),
            'get_order_detail' => $this->requireRole($role, ['branch_admin', 'owner'], fn () => $this->getOrderDetail($args, $actor)),
            'get_stock_movements' => $this->requireRole($role, ['branch_admin', 'owner'], fn () => $this->getStockMovements($args, $actor)),
            'get_branch_sales' => $this->requireRole($role, ['branch_admin', 'owner'], fn () => $this->getBranchSales($args, $actor)),
            'get_business_summary' => $this->requireRole($role, ['owner'], fn () => $this->getBusinessSummary($args)),
            'list_pending_approvals' => $this->requireRole($role, ['owner'], fn () => $this->listPendingApprovals($args, $actor)),
            'get_low_stock_report' => $this->requireRole($role, ['owner'], fn () => $this->getLowStockReport($args)),
            'get_best_selling_products' => $this->requireRole($role, ['owner'], fn () => $this->getBestSellingProducts($args)),
            'forecast_product_demand' => $this->requireRole($role, ['owner'], fn () => $this->forecastDemand($args)),
            'get_asset_and_sales_forecast' => $this->requireRole($role, ['owner'], fn () => $this->getAssetAndSalesForecast($args, $actor)),
            'generate_report' => $this->requireRole($role, ['owner'], fn () => $this->generateReport($args, $actor)),
            'propose_bulk_stock_adjustment' => $this->requireRole($role, ['owner'], fn () => $this->proposeBulkStockAdjustment($args, $actor, $conversationId)),
            'propose_order_payment_decision' => $this->requireRole($role, ['owner'], fn () => $this->proposeOrderPaymentDecision($args, $actor, $conversationId)),
            'confirm_pending_action' => $this->requireRole($role, ['owner'], fn () => $this->confirmPendingAction($args, $actor, $rawUserText)),
            'cancel_pending_action' => $this->requireRole($role, ['owner'], fn () => $this->cancelPendingAction($args, $actor)),
            'create_branch' => $this->requireRole($role, ['owner'], fn () => $this->createBranch($args)),
            'update_branch' => $this->requireRole($role, ['owner'], fn () => $this->updateBranch($args)),
            'create_product' => $this->requireRole($role, ['owner'], fn () => $this->createProduct($args)),
            'update_product' => $this->requireRole($role, ['owner'], fn () => $this->updateProduct($args)),
            'update_app_branding' => $this->requireRole($role, ['owner'], fn () => $this->updateAppBranding($args)),
            'update_payment_settings' => $this->requireRole($role, ['owner'], fn () => $this->updatePaymentSettings($args)),
            default => throw new RuntimeException("Tool '{$name}' tidak diizinkan atau tidak tersedia."),
        };
    }

    private function requireRole(string $currentRole, array $allowed, callable $callback): array
    {
        if (!in_array($currentRole, $allowed, true)) {
            throw new RuntimeException("Akses ditolak: peran '{$currentRole}' tidak memiliki izin untuk tindakan ini.");
        }
        return $callback();
    }

    private function getProductCatalog(array $args): array
    {
        $limit = min(30, max(1, (int) ($args['limit'] ?? 15)));
        $search = trim((string) ($args['search'] ?? ''));

        $products = Product::query()
            ->where('is_active', true)
            ->when($search !== '', fn ($q) => $q->where('name', 'like', "%{$search}%")->orWhere('sku', 'like', "%{$search}%"))
            ->orderBy('name')
            ->limit($limit)
            ->get(['id', 'sku', 'name', 'category', 'unit', 'price', 'min_stock_threshold']);

        return [
            'count' => $products->count(),
            'products' => $products->map(fn ($p) => [
                'sku' => $p->sku,
                'name' => $p->name,
                'unit' => $p->unit,
                'price_rp' => (float) $p->price,
                'min_stock_threshold' => (float) $p->min_stock_threshold,
            ])->all(),
        ];
    }

    private function searchBranches(array $args): array
    {
        $limit = min(25, max(1, (int) ($args['limit'] ?? 15)));
        $query = trim((string) ($args['query'] ?? ''));
        $region = trim((string) ($args['region'] ?? ''));

        $totalActive = Branch::where('is_active', true)->count();
        $branches = Branch::query()
            ->where('is_active', true)
            ->when($region !== '', fn ($q) => $q->where('region', 'like', "%{$region}%"))
            ->when($query !== '', function ($q) use ($query) {
                $q->where(function ($sub) use ($query) {
                    $sub->where('name', 'like', "%{$query}%")
                        ->orWhere('city', 'like', "%{$query}%")
                        ->orWhere('code', 'like', "%{$query}%");
                });
            })
            ->orderBy('region')
            ->orderBy('name')
            ->limit($limit)
            ->get(['id', 'code', 'name', 'region', 'city']);

        $regions = Branch::where('is_active', true)->distinct()->orderBy('region')->pluck('region')->all();

        return [
            'total_active_branches' => $totalActive,
            'available_regions' => $regions,
            'matched_count' => $branches->count(),
            'branches' => $branches->map(fn ($b) => [
                'code' => $b->code,
                'name' => $b->name,
                'region' => $b->region,
                'city' => $b->city,
            ])->all(),
        ];
    }

    private function getStock(array $args, array $actor): array
    {
        $productKeyword = trim((string) ($args['product'] ?? ''));
        $branchKeyword = trim((string) ($args['branch'] ?? ''));
        $regionKeyword = trim((string) ($args['region'] ?? ''));

        $listAllProducts = $productKeyword === ''
            || in_array(mb_strtolower($productKeyword), ['semua', 'all', 'seluruh', 'semua produk', 'semua barang', 'stok'], true);

        if ($listAllProducts) {
            $query = Stock::query()
                ->join('branches', 'branches.id', '=', 'stocks.branch_id')
                ->join('products', 'products.id', '=', 'stocks.product_id')
                ->where('branches.is_active', true)
                ->where('products.is_active', true);

            $scopeLabel = 'Seluruh Cabang';
            if ($actor['role'] === 'branch_admin' && $actor['branch_id']) {
                $query->where('branches.id', $actor['branch_id']);
                $scopeLabel = Branch::find($actor['branch_id'])?->name ?? 'Cabang Anda';
            } elseif ($branchKeyword !== '') {
                $targetBranch = $this->findSingleBranch($branchKeyword);
                if (!$targetBranch) {
                    return ['found' => false, 'message' => "Cabang '{$branchKeyword}' tidak ditemukan."];
                }
                $query->where('branches.id', $targetBranch->id);
                $scopeLabel = $targetBranch->name;
            } elseif ($regionKeyword !== '') {
                $query->where('branches.region', 'like', "%{$regionKeyword}%");
                $scopeLabel = "Region {$regionKeyword}";
            }

            if ($scopeLabel === 'Seluruh Cabang') {
                $rows = (clone $query)
                    ->groupBy('products.id', 'products.sku', 'products.name', 'products.unit', 'products.price', 'products.min_stock_threshold')
                    ->select(
                        'products.sku',
                        'products.name as product',
                        'products.unit',
                        'products.price',
                        'products.min_stock_threshold',
                        DB::raw('SUM(stocks.quantity) as total_qty'),
                        DB::raw('SUM(CASE WHEN stocks.quantity < products.min_stock_threshold THEN 1 ELSE 0 END) as low_branches')
                    )
                    ->orderBy('products.name')
                    ->limit(25)
                    ->get();

                $totalUnits = (float) $rows->sum('total_qty');
                $totalAsset = (float) $rows->sum(fn ($r) => (float) $r->total_qty * (float) $r->price);

                return [
                    'found' => true,
                    'mode' => 'all_products_summary',
                    'scope' => $scopeLabel,
                    'product_count' => $rows->count(),
                    'total_quantity_matched' => round($totalUnits, 2),
                    'inventory_asset_value_rp' => round($totalAsset, 2),
                    'products' => $rows->map(fn ($r) => [
                        'sku' => $r->sku,
                        'product' => $r->product,
                        'unit' => $r->unit,
                        'quantity' => round((float) $r->total_qty, 2),
                        'price_rp' => (float) $r->price,
                        'low_branches' => (int) $r->low_branches,
                    ])->all(),
                ];
            }

            $rows = (clone $query)
                ->select(
                    'products.sku',
                    'products.name as product',
                    'products.unit',
                    'products.price',
                    'products.min_stock_threshold',
                    'stocks.quantity'
                )
                ->orderByRaw('(stocks.quantity - products.min_stock_threshold) ASC')
                ->limit(25)
                ->get();

            $totalUnits = (float) $rows->sum('quantity');
            $totalAsset = (float) $rows->sum(fn ($r) => (float) $r->quantity * (float) $r->price);
            $lowCount = $rows->filter(fn ($r) => (float) $r->quantity < (float) $r->min_stock_threshold)->count();

            return [
                'found' => true,
                'mode' => 'branch_all_products',
                'scope' => $scopeLabel,
                'product_count' => $rows->count(),
                'low_stock_count' => $lowCount,
                'total_quantity_matched' => round($totalUnits, 2),
                'inventory_asset_value_rp' => round($totalAsset, 2),
                'products' => $rows->map(fn ($r) => [
                    'sku' => $r->sku,
                    'product' => $r->product,
                    'unit' => $r->unit,
                    'quantity' => (float) $r->quantity,
                    'price_rp' => (float) $r->price,
                    'min_stock_threshold' => (float) $r->min_stock_threshold,
                    'is_low' => (float) $r->quantity < (float) $r->min_stock_threshold,
                ])->all(),
            ];
        }

        $product = Product::query()
            ->where('is_active', true)
            ->where(fn ($q) => $q->where('name', 'like', "%{$productKeyword}%")->orWhere('sku', 'like', "%{$productKeyword}%"))
            ->first();

        if (!$product) {
            return ['found' => false, 'message' => "Produk '{$productKeyword}' tidak ditemukan."];
        }

        $query = Stock::query()
            ->join('branches', 'branches.id', '=', 'stocks.branch_id')
            ->where('branches.is_active', true)
            ->where('stocks.product_id', $product->id);

        if ($actor['role'] === 'branch_admin' && $actor['branch_id']) {
            $query->where('branches.id', $actor['branch_id']);
        } elseif ($branchKeyword !== '') {
            $query->where(function ($sub) use ($branchKeyword) {
                $sub->where('branches.name', 'like', "%{$branchKeyword}%")
                    ->orWhere('branches.city', 'like', "%{$branchKeyword}%")
                    ->orWhere('branches.code', 'like', "%{$branchKeyword}%");
            });
        }

        if ($regionKeyword !== '' && $actor['role'] !== 'branch_admin') {
            $query->where('branches.region', 'like', "%{$regionKeyword}%");
        }

        $totalAcrossMatched = (float) (clone $query)->sum('stocks.quantity');
        $rows = $query
            ->orderBy('stocks.quantity')
            ->limit(20)
            ->get(['branches.code', 'branches.name', 'branches.region', 'stocks.quantity']);

        return [
            'found' => true,
            'mode' => 'single_product',
            'product' => $product->name,
            'unit' => $product->unit,
            'price_rp' => (float) $product->price,
            'min_stock_threshold' => (float) $product->min_stock_threshold,
            'total_quantity_matched' => round($totalAcrossMatched, 2),
            'branches' => $rows->map(fn ($r) => [
                'code' => $r->code,
                'branch' => $r->name,
                'region' => $r->region,
                'quantity' => (float) $r->quantity,
                'is_low' => (float) $r->quantity < (float) $product->min_stock_threshold,
            ])->all(),
        ];
    }

    private function quoteCustomerOrder(array $args): array
    {
        $branchKeyword = trim((string) ($args['branch'] ?? ''));
        $branch = $this->findSingleBranch($branchKeyword);
        if (!$branch) {
            return [
                'can_order' => false,
                'message' => "Cabang '{$branchKeyword}' tidak ditemukan. Silakan sebutkan nama kota atau cabang yang tersedia.",
            ];
        }

        $rawItems = $args['items'] ?? [];
        if (!is_array($rawItems) || empty($rawItems)) {
            return ['can_order' => false, 'message' => 'Sebutkan produk dan jumlah yang ingin dibeli.'];
        }

        $items = [];
        $insufficient = [];
        $total = 0.0;

        foreach ($rawItems as $raw) {
            $pKey = trim((string) ($raw['product'] ?? ''));
            $qty = round((float) ($raw['quantity'] ?? 0), 2);
            if ($qty <= 0 || $qty > 100000) {
                return ['can_order' => false, 'message' => "Jumlah pesanan untuk '{$pKey}' harus lebih dari 0."];
            }

            $product = Product::where('is_active', true)
                ->where(fn ($q) => $q->where('name', 'like', "%{$pKey}%")->orWhere('sku', 'like', "%{$pKey}%"))
                ->first();

            if (!$product) {
                return ['can_order' => false, 'message' => "Produk '{$pKey}' tidak ditemukan di katalog."];
            }

            $available = (float) (Stock::where('branch_id', $branch->id)->where('product_id', $product->id)->value('quantity') ?? 0);
            $price = (float) $product->price;
            $subtotal = round($price * $qty, 2);
            $sufficient = $available >= $qty;

            if (!$sufficient) {
                $insufficient[] = "{$product->name} (tersedia {$available} {$product->unit}, diminta {$qty} {$product->unit})";
            } else {
                $total += $subtotal;
            }

            $items[] = [
                'product' => $product->name,
                'sku' => $product->sku,
                'unit' => $product->unit,
                'quantity' => $qty,
                'price_rp' => $price,
                'subtotal_rp' => $subtotal,
                'available_stock' => $available,
                'stock_sufficient' => $sufficient,
            ];
        }

        if (!empty($insufficient)) {
            return [
                'can_order' => false,
                'branch' => $branch->name,
                'city' => $branch->city,
                'items' => $items,
                'insufficient_items' => $insufficient,
                'message' => "Stok di {$branch->name} belum mencukupi: " . implode(', ', $insufficient) . '.',
            ];
        }

        $totalFmt = number_format($total, 0, ',', '.');
        return [
            'can_order' => true,
            'branch' => $branch->name,
            'city' => $branch->city,
            'items' => $items,
            'total_rp' => round($total, 2),
            'instruction' => "Sampaikan rincian & total Rp {$totalFmt} untuk cabang {$branch->name}, lalu tanyakan konfirmasi pembeli apakah mau langsung dibuatkan invoice & dikirim link pembayarannya ke WhatsApp.",
        ];
    }

    private function createOrderDraft(array $args, array $actor, int $conversationId): array
    {
        $branchKeyword = trim((string) ($args['branch'] ?? ''));
        $branch = $this->findSingleBranch($branchKeyword);
        if (!$branch) {
            throw new RuntimeException("Cabang '{$branchKeyword}' tidak ditemukan.");
        }

        $rawItems = $args['items'] ?? [];
        if (!is_array($rawItems) || empty($rawItems)) {
            throw new RuntimeException('Item pesanan wajib diisi.');
        }

        $resolvedItems = [];
        foreach ($rawItems as $raw) {
            $pKey = trim((string) ($raw['product'] ?? ''));
            $qty = (float) ($raw['quantity'] ?? 0);
            $product = Product::where('is_active', true)
                ->where(fn ($q) => $q->where('name', 'like', "%{$pKey}%")->orWhere('sku', 'like', "%{$pKey}%"))
                ->first();
            if (!$product) {
                throw new RuntimeException("Produk '{$pKey}' tidak ditemukan.");
            }
            $resolvedItems[] = ['product_id' => $product->id, 'quantity' => $qty];
        }

        $created = $this->orderPaymentService->createCustomerOrder(
            customerId: (int) $actor['customer_id'],
            branchId: $branch->id,
            items: $resolvedItems,
            notes: isset($args['notes']) ? (string) $args['notes'] : null
        );

        return [
            'status' => 'awaiting_payment',
            'order_code' => $created['invoice_code'],
            'invoice_code' => $created['invoice_code'],
            'payment_url' => $created['payment_url'],
            'branch' => $branch->name,
            'total_rp' => (float) $created['order']->total,
            'items' => $created['preview_items'],
            'wa_report_message' => $created['wa_invoice_message'],
            'message' => 'Pesanan berhasil dibuat! Kirim kode invoice & link pembayaran ke pembeli agar bisa scan QRIS / transfer dan upload bukti bayar.',
        ];
    }

    private function checkInvoiceStatus(array $args, array $actor): array
    {
        $code = strtoupper(trim((string) ($args['invoice_code'] ?? '')));

        if ($code === '') {
            if ($actor['role'] === 'customer') {
                $order = Order::with(['branch:id,name,city', 'customer:id,name,phone', 'items.product:id,name,unit'])
                    ->whereHas('customer', fn ($q) => $q->where('phone', $actor['phone']))
                    ->latest('id')
                    ->first();
                if (!$order) {
                    return ['found' => false, 'message' => 'Anda belum memiliki pesanan tercatat di nomor WhatsApp ini.'];
                }
            } else {
                return ['found' => false, 'message' => 'Kode invoice wajib diisi.'];
            }
        } else {
            $order = Order::with(['branch:id,name,city', 'customer:id,name,phone', 'items.product:id,name,unit'])
                ->where(fn ($q) => $q->where('invoice_code', $code)->orWhere('order_code', $code))
                ->first();
        }

        if (!$order) {
            return ['found' => false, 'message' => "Invoice '{$code}' tidak ditemukan."];
        }

        if ($actor['role'] === 'customer' && $order->customer?->phone !== $actor['phone']) {
            throw new RuntimeException('Akses ditolak: Anda hanya dapat mengecek invoice milik nomor WhatsApp Anda sendiri.');
        }
        if ($actor['role'] === 'branch_admin' && $actor['branch_id'] && $order->branch_id !== $actor['branch_id']) {
            throw new RuntimeException('Akses ditolak: invoice ini milik cabang lain.');
        }

        return [
            'found' => true,
            'invoice_code' => $order->invoice_code ?: $order->order_code,
            'status' => $order->status,
            'status_label' => $this->orderPaymentService->statusLabel($order->status),
            'is_approved' => in_array($order->status, ['completed', 'approved'], true),
            'branch' => $order->branch?->name ?? '-',
            'total_rp' => (float) $order->total,
            'has_proof' => (bool) $order->payment_proof_path,
            'rejection_reason' => $order->rejection_reason,
            'verified_at' => $order->verified_at?->toDateTimeString(),
        ];
    }

    private function listPendingOrders(array $args, array $actor): array
    {
        $limit = min(25, max(1, (int) ($args['limit'] ?? 10)));
        $statusFilter = trim(mb_strtolower((string) ($args['status'] ?? 'open')));
        $search = trim((string) ($args['search'] ?? ''));
        $branchKeyword = trim((string) ($args['branch'] ?? ''));

        $openStatuses = ['awaiting_verification', 'awaiting_payment', 'pending_approval'];
        $allowedSingle = ['awaiting_verification', 'awaiting_payment', 'pending_approval', 'rejected', 'completed', 'approved'];

        $scopedBase = Order::query()
            ->when($actor['role'] === 'branch_admin' && $actor['branch_id'], fn ($sub) => $sub->where('branch_id', $actor['branch_id']))
            ->when($actor['role'] === 'owner' && $branchKeyword !== '', function ($sub) use ($branchKeyword) {
                $b = $this->findSingleBranch($branchKeyword);
                if ($b) {
                    $sub->where('branch_id', $b->id);
                } else {
                    $sub->whereRaw('1 = 0');
                }
            });

        $rawCounts = (clone $scopedBase)
            ->groupBy('status')
            ->select('status', DB::raw('COUNT(*) as total'))
            ->pluck('total', 'status')
            ->all();

        $countsByStatus = [
            'pending_approval' => (int) ($rawCounts['pending_approval'] ?? 0),
            'awaiting_verification' => (int) ($rawCounts['awaiting_verification'] ?? 0),
            'awaiting_payment' => (int) ($rawCounts['awaiting_payment'] ?? 0),
            'rejected' => (int) ($rawCounts['rejected'] ?? 0),
            'completed' => (int) (($rawCounts['completed'] ?? 0) + ($rawCounts['approved'] ?? 0)),
        ];
        $totalOpen = $countsByStatus['pending_approval'] + $countsByStatus['awaiting_verification'] + $countsByStatus['awaiting_payment'];

        $q = (clone $scopedBase)
            ->with(['customer:id,name,phone', 'branch:id,name', 'items:id,order_id'])
            ->when($search !== '', function ($sub) use ($search) {
                $sub->where(function ($inner) use ($search) {
                    $inner->where('invoice_code', 'like', "%{$search}%")
                        ->orWhere('order_code', 'like', "%{$search}%")
                        ->orWhereHas('customer', fn ($c) => $c->where('name', 'like', "%{$search}%")->orWhere('phone', 'like', "%{$search}%"));
                });
            })
            ->when($statusFilter === '' || $statusFilter === 'open' || $statusFilter === 'pending', fn ($sub) => $sub->whereIn('status', $openStatuses))
            ->when(in_array($statusFilter, $allowedSingle, true), fn ($sub) => $sub->where('status', $statusFilter))
            ->latest('id')
            ->limit($limit)
            ->get();

        $pendingApprovalsCount = $actor['role'] === 'owner'
            ? $this->activePendingApprovalsQuery()->count()
            : 0;

        return [
            'count' => $q->count(),
            'total_open_orders' => $totalOpen,
            'counts_by_status' => $countsByStatus,
            'pending_approvals_count' => $pendingApprovalsCount,
            'filter_status' => $statusFilter ?: 'open',
            'orders' => $q->map(fn (Order $o) => [
                'invoice_code' => $o->invoice_code ?: $o->order_code,
                'customer' => $o->customer?->name ?? 'Pelanggan',
                'branch' => $o->branch?->name ?? '-',
                'item_count' => $o->items->count(),
                'total_rp' => (float) $o->total,
                'status' => $o->status,
                'status_label' => $this->orderPaymentService->statusLabel($o->status),
                'has_proof' => (bool) $o->payment_proof_path,
                'payment_method' => $o->payment_method,
                'created_at' => $o->created_at?->format('Y-m-d H:i'),
            ])->all(),
        ];
    }

    private function getOrderDetail(array $args, array $actor): array
    {
        $code = strtoupper(trim((string) ($args['invoice_code'] ?? '')));
        $customerName = trim((string) ($args['customer'] ?? ''));

        if ($code === '' && $customerName === '') {
            return ['found' => false, 'message' => 'Sebutkan kode invoice atau nama pembeli untuk melihat detail pesanan.'];
        }

        $query = Order::with(['branch:id,code,name,city,region', 'customer:id,name,phone', 'items.product:id,sku,name,unit', 'verifier:id,name'])
            ->when($actor['role'] === 'branch_admin' && $actor['branch_id'], fn ($sub) => $sub->where('branch_id', $actor['branch_id']));

        if ($code !== '') {
            $query->where(fn ($sub) => $sub->where('invoice_code', $code)->orWhere('order_code', $code));
        } else {
            $query->whereHas('customer', fn ($c) => $c->where('name', 'like', "%{$customerName}%")->orWhere('phone', 'like', "%{$customerName}%"))
                ->orderByRaw("CASE WHEN status IN ('pending_approval','awaiting_verification','awaiting_payment') THEN 0 ELSE 1 END")
                ->latest('id');
        }

        $order = $query->first();
        if (!$order) {
            return ['found' => false, 'message' => 'Pesanan atau pembayaran tidak ditemukan sesuai filter tersebut.'];
        }

        return [
            'found' => true,
            'invoice_code' => $order->invoice_code ?: $order->order_code,
            'status' => $order->status,
            'status_label' => $this->orderPaymentService->statusLabel($order->status),
            'is_approved' => in_array($order->status, ['completed', 'approved'], true),
            'customer_name' => $order->customer?->name ?? 'Pelanggan',
            'customer_phone' => $order->customer?->phone,
            'branch' => $order->branch?->name ?? '-',
            'branch_region' => $order->branch?->region,
            'total_rp' => (float) $order->total,
            'payment_method' => $order->payment_method,
            'has_proof' => (bool) $order->payment_proof_path,
            'payment_proof_note' => $order->payment_proof_note,
            'payment_uploaded_at' => $order->payment_uploaded_at?->format('Y-m-d H:i'),
            'verified_by' => $order->verifier?->name,
            'verified_at' => $order->verified_at?->format('Y-m-d H:i'),
            'rejection_reason' => $order->rejection_reason,
            'notes' => $order->notes,
            'created_at' => $order->created_at?->format('Y-m-d H:i'),
            'items' => $order->items->map(fn ($item) => [
                'product' => $item->product?->name ?? "Produk #{$item->product_id}",
                'sku' => $item->product?->sku,
                'quantity' => (float) $item->quantity,
                'unit' => $item->product?->unit ?? 'unit',
                'price_rp' => (float) $item->price,
                'subtotal_rp' => (float) $item->subtotal,
            ])->all(),
        ];
    }

    private function getStockMovements(array $args, array $actor): array
    {
        $limit = min(30, max(1, (int) ($args['limit'] ?? 15)));
        $days = min(180, max(1, (int) ($args['days'] ?? 30)));
        $branchKeyword = trim((string) ($args['branch'] ?? ''));
        $productKeyword = trim((string) ($args['product'] ?? ''));
        $type = trim(mb_strtolower((string) ($args['type'] ?? '')));
        $allowedTypes = ['in', 'out', 'adjustment', 'order'];

        $start = now()->subDays($days - 1)->startOfDay();

        $q = StockMovement::query()
            ->with(['branch:id,code,name', 'product:id,name,unit'])
            ->where('created_at', '>=', $start);

        if ($actor['role'] === 'branch_admin' && $actor['branch_id']) {
            $q->where('branch_id', $actor['branch_id']);
        } elseif ($branchKeyword !== '') {
            $branch = $this->findSingleBranch($branchKeyword);
            if (!$branch) {
                return ['found' => false, 'message' => "Cabang '{$branchKeyword}' tidak ditemukan."];
            }
            $q->where('branch_id', $branch->id);
        }

        if ($productKeyword !== '') {
            $q->whereHas('product', fn ($p) => $p->where('name', 'like', "%{$productKeyword}%")->orWhere('sku', 'like', "%{$productKeyword}%"));
        }

        if ($type !== '' && in_array($type, $allowedTypes, true)) {
            $q->where('type', $type);
        }

        $totalMatched = (clone $q)->count();
        $rows = $q->latest('id')->limit($limit)->get();

        return [
            'found' => $rows->count() > 0,
            'days' => $days,
            'total_matched' => $totalMatched,
            'returned_count' => $rows->count(),
            'movements' => $rows->map(fn (StockMovement $m) => [
                'date' => $m->created_at?->format('Y-m-d H:i'),
                'branch' => $m->branch?->name ?? '-',
                'product' => $m->product?->name ?? '-',
                'unit' => $m->product?->unit ?? '',
                'type' => $m->type,
                'qty_before' => (float) $m->qty_before,
                'qty_delta' => (float) $m->qty_delta,
                'qty_after' => (float) $m->qty_after,
                'actor_type' => $m->actor_type,
                'note' => $m->note,
            ])->all(),
        ];
    }

    private function getBusinessSummary(array $args): array
    {
        $days = min(90, max(1, (int) ($args['days'] ?? 30)));
        $branchId = null;
        $scopeLabel = 'Seluruh Cabang';

        if (!empty($args['branch'])) {
            $b = $this->findSingleBranch((string) $args['branch']);
            if (!$b) {
                throw new RuntimeException("Cabang '{$args['branch']}' tidak ditemukan.");
            }
            $branchId = $b->id;
            $scopeLabel = $b->name;
        }

        $start = now()->subDays($days - 1)->startOfDay();
        $orderBase = Order::query()->when($branchId, fn ($sub) => $sub->where('branch_id', $branchId));

        $completedQuery = (clone $orderBase)->where('status', 'completed')->where('completed_at', '>=', $start);
        $totalRevenue = (float) (clone $completedQuery)->sum('total');
        $completedCount = (clone $completedQuery)->count();

        $statusCountsRaw = (clone $orderBase)
            ->groupBy('status')
            ->select('status', DB::raw('COUNT(*) as total'))
            ->pluck('total', 'status')
            ->all();

        $openCounts = [
            'pending_approval' => (int) ($statusCountsRaw['pending_approval'] ?? 0),
            'awaiting_verification' => (int) ($statusCountsRaw['awaiting_verification'] ?? 0),
            'awaiting_payment' => (int) ($statusCountsRaw['awaiting_payment'] ?? 0),
        ];
        $openTotal = array_sum($openCounts);

        $openOrders = (clone $orderBase)
            ->with(['customer:id,name', 'branch:id,name'])
            ->whereIn('status', ['pending_approval', 'awaiting_verification', 'awaiting_payment'])
            ->latest('id')
            ->limit(5)
            ->get()
            ->map(fn (Order $o) => [
                'invoice_code' => $o->invoice_code ?: $o->order_code,
                'customer' => $o->customer?->name ?? 'Pelanggan',
                'branch' => $o->branch?->name ?? '-',
                'total_rp' => (float) $o->total,
                'status' => $o->status,
                'status_label' => $this->orderPaymentService->statusLabel($o->status),
                'has_proof' => (bool) $o->payment_proof_path,
            ])->all();

        $stockStats = DB::table('stocks')
            ->join('branches', 'branches.id', '=', 'stocks.branch_id')
            ->join('products', 'products.id', '=', 'stocks.product_id')
            ->where('branches.is_active', true)
            ->where('products.is_active', true)
            ->when($branchId, fn ($sub) => $sub->where('branches.id', $branchId))
            ->selectRaw('
                COALESCE(SUM(stocks.quantity), 0) as total_units,
                COALESCE(SUM(stocks.quantity * products.price), 0) as asset_value,
                SUM(CASE WHEN stocks.quantity <= 0 THEN 1 ELSE 0 END) as empty_items,
                SUM(CASE WHEN stocks.quantity > 0 AND stocks.quantity < products.min_stock_threshold THEN 1 ELSE 0 END) as low_items
            ')
            ->first();

        $topProducts = DB::table('order_items')
            ->join('orders', 'orders.id', '=', 'order_items.order_id')
            ->join('products', 'products.id', '=', 'order_items.product_id')
            ->where('orders.status', 'completed')
            ->where('orders.completed_at', '>=', $start)
            ->when($branchId, fn ($sub) => $sub->where('orders.branch_id', $branchId))
            ->groupBy('products.id', 'products.name', 'products.unit')
            ->select('products.name', 'products.unit', DB::raw('SUM(order_items.quantity) as total_qty'), DB::raw('SUM(order_items.subtotal) as total_sales'))
            ->orderByDesc('total_qty')
            ->limit(3)
            ->get()
            ->map(fn ($r) => [
                'product' => $r->name,
                'qty' => round((float) $r->total_qty, 2),
                'unit' => $r->unit,
                'revenue_rp' => round((float) $r->total_sales, 2),
            ])->all();

        $activeBranches = Branch::where('is_active', true)->count();
        $activeProducts = Product::where('is_active', true)->count();
        $pendingApprovals = $this->activePendingApprovalsQuery()->count();

        return [
            'scope' => $scopeLabel,
            'days' => $days,
            'active_branches' => $activeBranches,
            'active_products' => $activeProducts,
            'total_revenue_rp' => round($totalRevenue, 2),
            'completed_orders' => $completedCount,
            'open_orders_count' => $openTotal,
            'open_counts_by_status' => $openCounts,
            'open_orders' => $openOrders,
            'pending_approvals_count' => $pendingApprovals,
            'inventory_asset_value_rp' => round((float) ($stockStats->asset_value ?? 0), 2),
            'total_stock_units' => round((float) ($stockStats->total_units ?? 0), 2),
            'low_stock_count' => (int) ($stockStats->low_items ?? 0),
            'empty_stock_count' => (int) ($stockStats->empty_items ?? 0),
            'top_3_products' => $topProducts,
        ];
    }

    private function listPendingApprovals(array $args, array $actor): array
    {
        $limit = min(20, max(1, (int) ($args['limit'] ?? 10)));
        $items = $this->activePendingApprovalsQuery()
            ->latest('id')
            ->limit($limit)
            ->get(['id', 'action_type', 'title', 'summary_text', 'confirm_code', 'requested_by_phone', 'expires_at']);

        return [
            'count' => $items->count(),
            'approvals' => $items->map(fn (ApprovalRequest $a) => [
                'id' => $a->id,
                'action_type' => $a->action_type,
                'confirm_code' => $a->confirm_code,
                'title' => $a->title,
                'summary' => $a->summary_text,
                'is_mine' => $a->requested_by_phone === $actor['phone'],
                'expires_at' => $a->expires_at?->format('Y-m-d H:i'),
            ])->all(),
        ];
    }

    /**
     * Hanya ambil approval_requests yang benar-benar masih aktif (belum kedaluwarsa &
     * bukan pesanan yang sudah di-ACC/ditolak lewat dashboard web).
     */
    private function activePendingApprovalsQuery()
    {
        $closedOrderIds = Order::whereIn('status', ['completed', 'approved', 'rejected'])->pluck('id');

        return ApprovalRequest::query()
            ->where('status', 'pending')
            ->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))
            ->when($closedOrderIds->isNotEmpty(), function ($q) use ($closedOrderIds) {
                $q->where(function ($sub) use ($closedOrderIds) {
                    $sub->whereNotIn('action_type', ['approve_order', 'approve_payment', 'reject_payment'])
                        ->orWhereNull('reference_id')
                        ->orWhereNotIn('reference_id', $closedOrderIds);
                });
            });
    }

    private function proposeOrderPaymentDecision(array $args, array $actor, int $conversationId): array
    {
        $code = strtoupper(trim((string) ($args['invoice_code'] ?? '')));
        $decision = (string) ($args['decision'] ?? 'approve');
        $reason = trim((string) ($args['reason'] ?? ''));

        if (!in_array($decision, ['approve', 'reject'], true)) {
            throw new RuntimeException('Keputusan harus approve atau reject.');
        }

        $order = Order::with(['branch:id,name', 'customer:id,name'])
            ->where(fn ($q) => $q->where('invoice_code', $code)->orWhere('order_code', $code))
            ->first();

        if (!$order) {
            throw new RuntimeException("Invoice '{$code}' tidak ditemukan.");
        }
        if (in_array($order->status, ['completed', 'approved'], true)) {
            return ['status' => 'already_completed', 'message' => "Invoice {$order->invoice_code} sudah pernah di-ACC sebelumnya."];
        }

        $confirmCode = strtoupper(\Illuminate\Support\Str::random(4));
        $actionType = $decision === 'approve' ? 'approve_payment' : 'reject_payment';
        $label = $decision === 'approve' ? 'ACC Pembayaran & Potong Stok' : 'Tolak Pembayaran';
        $totalFmt = number_format((float) $order->total, 0, ',', '.');

        $approval = ApprovalRequest::create([
            'action_type' => $actionType,
            'reference_id' => $order->id,
            'conversation_id' => $conversationId,
            'requested_by_phone' => $actor['phone'],
            'requested_by_role' => $actor['role'],
            'title' => "{$label} — {$order->invoice_code}",
            'summary_text' => "Invoice {$order->invoice_code} ({$order->customer?->name}, {$order->branch?->name}) total Rp {$totalFmt}" . ($reason !== '' ? "\nAlasan: {$reason}" : ''),
            'payload' => [
                'order_id' => $order->id,
                'invoice_code' => $order->invoice_code ?: $order->order_code,
                'decision' => $decision,
                'reason' => $reason ?: null,
            ],
            'confirm_code' => $confirmCode,
            'status' => 'pending',
            'expires_at' => now()->addMinutes(15),
        ]);

        return [
            'status' => 'awaiting_owner_confirmation',
            'approval_id' => $approval->id,
            'confirm_code' => $confirmCode,
            'invoice_code' => $order->invoice_code ?: $order->order_code,
            'decision' => $decision,
            'total_rp' => (float) $order->total,
            'has_proof' => (bool) $order->payment_proof_path,
            'instruction' => "Tampilkan ringkasan {$label} untuk {$order->invoice_code} (Rp {$totalFmt}) dan minta Owner membalas YA / ACC untuk eksekusi, atau BATAL.",
        ];
    }

    private function getBranchSales(array $args, array $actor): array
    {
        $days = min(90, max(1, (int) ($args['days'] ?? 30)));
        $branchId = null;

        if ($actor['role'] === 'branch_admin') {
            $branchId = $actor['branch_id'];
        } elseif (!empty($args['branch'])) {
            $b = $this->findSingleBranch((string) $args['branch']);
            if (!$b) {
                throw new RuntimeException("Cabang '{$args['branch']}' tidak ditemukan.");
            }
            $branchId = $b->id;
        }

        $start = now()->subDays($days - 1)->startOfDay();
        $q = Order::query()
            ->where('status', 'completed')
            ->where('completed_at', '>=', $start)
            ->when($branchId, fn ($sub) => $sub->where('branch_id', $branchId));

        $revenue = (float) (clone $q)->sum('total');
        $count = (clone $q)->count();

        return [
            'scope' => $branchId ? (Branch::find($branchId)?->name ?? "Cabang #{$branchId}") : 'Seluruh Cabang',
            'days' => $days,
            'completed_orders' => $count,
            'total_revenue_rp' => round($revenue, 2),
        ];
    }

    private function getLowStockReport(array $args): array
    {
        $limit = min(20, max(1, (int) ($args['limit'] ?? 10)));
        $region = trim((string) ($args['region'] ?? ''));

        $base = Stock::query()
            ->join('branches', 'branches.id', '=', 'stocks.branch_id')
            ->join('products', 'products.id', '=', 'stocks.product_id')
            ->where('branches.is_active', true)
            ->where('products.is_active', true)
            ->whereColumn('stocks.quantity', '<', 'products.min_stock_threshold')
            ->when($region !== '', fn ($q) => $q->where('branches.region', 'like', "%{$region}%"));

        $totalLow = (clone $base)->count();

        $byRegion = (clone $base)
            ->groupBy('branches.region')
            ->select('branches.region', DB::raw('COUNT(*) as low_items'))
            ->orderByDesc('low_items')
            ->get()
            ->all();

        $items = (clone $base)
            ->select(
                'branches.name as branch',
                'branches.region',
                'products.name as product',
                'products.unit',
                'stocks.quantity',
                'products.min_stock_threshold'
            )
            ->orderByRaw('(stocks.quantity - products.min_stock_threshold) ASC')
            ->limit($limit)
            ->get()
            ->map(fn ($r) => [
                'branch' => $r->branch,
                'region' => $r->region,
                'product' => $r->product,
                'stock' => (float) $r->quantity,
                'min_threshold' => (float) $r->min_stock_threshold,
                'unit' => $r->unit,
            ])->all();

        return [
            'total_low_stock_items' => $totalLow,
            'summary_by_region' => $byRegion,
            'top_critical_items' => $items,
        ];
    }

    private function getBestSellingProducts(array $args): array
    {
        $days = min(90, max(1, (int) ($args['days'] ?? 30)));
        $start = now()->subDays($days - 1)->startOfDay();

        $rows = DB::table('order_items')
            ->join('orders', 'orders.id', '=', 'order_items.order_id')
            ->join('products', 'products.id', '=', 'order_items.product_id')
            ->where('orders.status', 'completed')
            ->where('orders.completed_at', '>=', $start)
            ->groupBy('products.id', 'products.name', 'products.unit')
            ->select(
                'products.name',
                'products.unit',
                DB::raw('SUM(order_items.quantity) as total_qty'),
                DB::raw('SUM(order_items.subtotal) as total_sales')
            )
            ->orderByDesc('total_qty')
            ->limit(5)
            ->get();

        return [
            'days' => $days,
            'top_5' => $rows->map(fn ($r) => [
                'product' => $r->name,
                'qty' => round((float) $r->total_qty, 2),
                'unit' => $r->unit,
                'revenue_rp' => round((float) $r->total_sales, 2),
            ])->all(),
        ];
    }

    private function forecastDemand(array $args): array
    {
        $product = trim((string) ($args['product'] ?? ''));
        $branchId = null;
        if (!empty($args['branch'])) {
            $branchId = $this->findSingleBranch((string) $args['branch'])?->id;
        }

        $res = $this->forecastService->forecastSingleProduct($product, $branchId);
        if (!$res) {
            return ['found' => false, 'message' => "Produk '{$product}' tidak ditemukan."];
        }
        return ['found' => true, ...$res];
    }

    private function getAssetAndSalesForecast(array $args, array $actor): array
    {
        $days = min(90, max(7, (int) ($args['days'] ?? 30)));
        $sendLink = array_key_exists('send_report_link', $args) ? (bool) $args['send_report_link'] : true;
        $branchId = null;
        $scopeLabel = 'Seluruh Cabang';

        if (!empty($args['branch'])) {
            $b = $this->findSingleBranch((string) $args['branch']);
            if (!$b) {
                throw new RuntimeException("Cabang '{$args['branch']}' tidak ditemukan.");
            }
            $branchId = $b->id;
            $scopeLabel = $b->name;
        }

        if ($sendLink) {
            $snapshot = $this->reportService->createPrivateSnapshot($actor['user_id'] ?? null, $branchId, $days);
            $data = $snapshot['report']->report_data;
            $url = $snapshot['url'];
            $title = $snapshot['report']->title;
            $waMessage = $this->reportService->formatWhatsAppReportMessage($title, $data, $url);
            $reportId = $snapshot['report']->id;
            $expiresAt = $snapshot['expires_at'];
        } else {
            $data = $this->reportService->buildOverview($branchId, $days);
            $url = null;
            $title = "Ringkasan Aset & Estimasi Penjualan — {$scopeLabel}";
            $waMessage = null;
            $reportId = null;
            $expiresAt = null;
        }

        $kpis = $data['kpis'] ?? [];
        $forecast = $data['forecast'] ?? [];
        $topSelling = array_slice($data['top_products'] ?? [], 0, 3);
        $topAssets = array_slice($data['asset_summary']['top_products'] ?? [], 0, 3);

        return [
            'scope' => $scopeLabel,
            'days' => $days,
            'is_estimate' => true,
            'method' => $forecast['method'] ?? 'Moving Average 4 Minggu Kalender Penuh',
            'inventory_asset_value_rp' => (float) ($kpis['inventory_asset_value'] ?? 0),
            'total_stock_units' => (float) ($kpis['total_stock_units'] ?? 0),
            'actual_revenue_rp' => (float) ($kpis['total_revenue'] ?? 0),
            'estimated_daily_revenue_rp' => (float) ($forecast['horizons']['daily']['estimated_revenue'] ?? 0),
            'estimated_next_week_revenue_rp' => (float) ($forecast['horizons']['weekly']['estimated_revenue'] ?? 0),
            'estimated_next_4_weeks_revenue_rp' => (float) ($forecast['horizons']['monthly']['estimated_revenue'] ?? 0),
            'estimated_yearly_revenue_rp' => (float) ($forecast['horizons']['yearly']['estimated_revenue'] ?? 0),
            'estimated_trend_pct' => (float) ($forecast['w5_delta_pct'] ?? 0),
            'stock_composition' => $data['stock_composition']['health'] ?? null,
            'low_stock_count' => (int) ($kpis['low_stock_count'] ?? 0),
            'top_selling_products' => array_map(fn ($p) => [
                'product' => $p['name'],
                'qty' => $p['total_qty'],
                'unit' => $p['unit'],
                'revenue_rp' => $p['total_sales'],
                'top_branch_name' => $p['top_branch_name'] ?? $scopeLabel,
            ], $topSelling),
            'top_asset_products' => array_map(fn ($a) => [
                'product' => $a['product_name'],
                'qty' => $a['total_qty'],
                'unit' => $a['unit'],
                'asset_value_rp' => $a['asset_value'],
            ], $topAssets),
            'report_id' => $reportId,
            'private_url' => $url,
            'expires_at' => $expiresAt,
            'wa_report_message' => $waMessage,
        ];
    }

    private function generateReport(array $args, array $actor): array
    {
        $days = min(90, max(7, (int) ($args['days'] ?? 30)));
        $branchId = null;
        if (!empty($args['branch'])) {
            $branchId = $this->findSingleBranch((string) $args['branch'])?->id;
        }

        $snapshot = $this->reportService->createPrivateSnapshot($actor['user_id'] ?? null, $branchId, $days);
        $data = $snapshot['report']->report_data;
        $waMessage = $this->reportService->formatWhatsAppReportMessage($snapshot['report']->title, $data, $snapshot['url']);
        $top = $data['top_products'][0]['name'] ?? null;

        return [
            'report_id' => $snapshot['report']->id,
            'title' => $snapshot['report']->title,
            'private_url' => $snapshot['url'],
            'expires_at' => $snapshot['expires_at'],
            'inventory_asset_value_rp' => $data['kpis']['inventory_asset_value'] ?? 0,
            'total_revenue_rp' => $data['kpis']['total_revenue'] ?? 0,
            'estimated_4w_revenue_rp' => $data['kpis']['projected_4w_revenue'] ?? 0,
            'top_selling_product' => $top,
            'low_stock_count' => $data['kpis']['low_stock_count'] ?? 0,
            'wa_report_message' => $waMessage,
        ];
    }

    private function proposeBulkStockAdjustment(array $args, array $actor, int $conversationId): array
    {
        $pKey = trim((string) ($args['product'] ?? ''));
        $pLower = mb_strtolower($pKey);
        $onlyZeroStock = !empty($args['only_zero_stock']);
        $wantsAllProducts = !empty($args['all_products'])
            || in_array($pLower, ['semua', 'all', 'seluruh', 'semua produk', 'semua barang', 'seluruh produk', 'seluruh barang', 'produk sisanya', 'sisanya'], true)
            || ($pKey === '' && empty($args['products']));

        $productIds = [];
        if ($wantsAllProducts) {
            $productIds = Product::where('is_active', true)->orderBy('name')->pluck('id')->all();
        } elseif (!empty($args['products']) && is_array($args['products'])) {
            foreach ($args['products'] as $kw) {
                $kw = trim((string) $kw);
                if ($kw === '') {
                    continue;
                }
                $found = Product::where('is_active', true)
                    ->where(fn ($q) => $q->where('name', 'like', "%{$kw}%")->orWhere('sku', 'like', "%{$kw}%"))
                    ->first();
                if ($found) {
                    $productIds[] = $found->id;
                }
            }
        } elseif ($pKey !== '') {
            $product = Product::where('is_active', true)
                ->where(fn ($q) => $q->where('name', 'like', "%{$pKey}%")->orWhere('sku', 'like', "%{$pKey}%"))
                ->first();
            if (!$product) {
                throw new RuntimeException("Produk '{$pKey}' tidak ditemukan.");
            }
            $productIds = [$product->id];
        }

        if (empty($productIds)) {
            throw new RuntimeException('Produk target tidak ditemukan. Sebutkan nama produk, daftar `products`, atau set `all_products: true`.');
        }

        $mode = (string) ($args['mode'] ?? 'add');
        $qty = (float) ($args['quantity'] ?? 0);
        $branchIds = [];

        if (!empty($args['all_branches'])) {
            $branchIds = Branch::where('is_active', true)->pluck('id')->all();
        } elseif (!empty($args['region'])) {
            $region = trim((string) $args['region']);
            $branchIds = Branch::where('is_active', true)
                ->where('region', 'like', "%{$region}%")
                ->pluck('id')
                ->all();
        } elseif (!empty($args['branches']) && is_array($args['branches'])) {
            foreach ($args['branches'] as $keyword) {
                $b = $this->findSingleBranch((string) $keyword);
                if ($b) {
                    $branchIds[] = $b->id;
                }
            }
        } elseif (!empty($args['branch'])) {
            $b = $this->findSingleBranch((string) $args['branch']);
            if ($b) {
                $branchIds[] = $b->id;
            }
        }

        if (empty($branchIds)) {
            throw new RuntimeException('Cabang target tidak ditemukan. Sebutkan nama cabang, region, atau all_branches=true.');
        }

        $proposal = $this->approvalService->createMultiProductBulkStockProposal(
            productIds: $productIds,
            branchIds: $branchIds,
            mode: $mode,
            quantity: $qty,
            requestedByPhone: $actor['phone'],
            requestedByRole: $actor['role'],
            conversationId: $conversationId,
            note: isset($args['note']) ? (string) $args['note'] : null,
            onlyZeroStock: $onlyZeroStock
        );

        return [
            'status' => 'awaiting_owner_confirmation',
            'approval_id' => $proposal['approval']->id,
            'confirm_code' => $proposal['confirm_code'],
            'branch_count' => $proposal['branch_count'],
            'branch_label' => $proposal['branch_label'],
            'product_count' => $proposal['product_count'],
            'product_label' => $proposal['product_label'],
            'item_count' => $proposal['item_count'],
            'total_delta' => $proposal['total_delta'],
            'preview_summary' => $proposal['summary_text'],
            'expires_in_minutes' => $proposal['expires_in_minutes'],
            'instruction' => 'Sampaikan rincian preview perubahan di atas secara spesifik ke Owner (nama cabang, jumlah produk, contoh sebelum->sesudah, dan kode konfirmasi) lalu minta balasan YA/OK untuk mengeksekusi, atau BATAL.',
        ];
    }

    private function confirmPendingAction(array $args, array $actor, string $rawUserText): array
    {
        // Guard server-side: pastikan pesan mentah terbaru benar-benar berisi persetujuan eksplisit
        if (!preg_match('/\b(ya|iya|ok|oke|okay|setuju|konfirmasi|confirm|lanjut|gas|acc|approve)\b/i', $rawUserText)) {
            return [
                'executed' => false,
                'message' => 'Menunggu konfirmasi eksplisit dari Owner (balas YA / OK / KONFIRMASI).',
            ];
        }

        $code = strtoupper(trim((string) ($args['confirm_code'] ?? '')));

        $pending = ApprovalRequest::query()
            ->whereIn('action_type', ['bulk_stock_adjustment', 'approve_payment', 'reject_payment'])
            ->where('status', 'pending')
            ->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))
            ->where('requested_by_phone', $actor['phone'])
            ->when($code !== '', fn ($q) => $q->where('confirm_code', $code))
            ->latest('id')
            ->first();

        if (!$pending) {
            return ['executed' => false, 'message' => 'Tidak ada usulan perubahan stok atau ACC pembayaran pending yang cocok.'];
        }

        if ($pending->action_type === 'approve_payment') {
            $order = $this->orderPaymentService->approveOrderPayment(
                (int) $pending->reference_id,
                $actor['user_id'] ?? null,
                'whatsapp',
                'Di-ACC langsung oleh Owner lewat WhatsApp'
            );
            $pending->update([
                'status' => 'approved',
                'approved_by' => $actor['user_id'] ?? null,
                'approved_via' => 'whatsapp',
                'executed_at' => now(),
            ]);
            return [
                'executed' => true,
                'approval_id' => $pending->id,
                'action_type' => 'approve_payment',
                'result' => [
                    'invoice_code' => $order->invoice_code,
                    'status' => 'completed',
                    'total_rp' => (float) $order->total,
                ],
            ];
        }

        if ($pending->action_type === 'reject_payment') {
            $reason = (string) ($pending->payload['reason'] ?? 'Bukti pembayaran belum sesuai.');
            $order = $this->orderPaymentService->rejectOrderPayment(
                (int) $pending->reference_id,
                $actor['user_id'] ?? null,
                'whatsapp',
                $reason
            );
            $pending->update([
                'status' => 'approved',
                'approved_by' => $actor['user_id'] ?? null,
                'approved_via' => 'whatsapp',
                'executed_at' => now(),
            ]);
            return [
                'executed' => true,
                'approval_id' => $pending->id,
                'action_type' => 'reject_payment',
                'result' => [
                    'invoice_code' => $order->invoice_code,
                    'status' => 'rejected',
                    'reason' => $reason,
                ],
            ];
        }

        $res = $this->approvalService->approve(
            $pending->id,
            $actor['user_id'] ?? null,
            'whatsapp',
            'Dikonfirmasi Owner lewat WhatsApp'
        );

        return [
            'executed' => true,
            'approval_id' => $pending->id,
            'action_type' => 'bulk_stock_adjustment',
            'result' => $res['result'],
        ];
    }

    private function cancelPendingAction(array $args, array $actor): array
    {
        $code = strtoupper(trim((string) ($args['confirm_code'] ?? '')));
        $pending = ApprovalRequest::query()
            ->whereIn('action_type', ['bulk_stock_adjustment', 'approve_payment', 'reject_payment'])
            ->where('status', 'pending')
            ->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))
            ->where('requested_by_phone', $actor['phone'])
            ->when($code !== '', fn ($q) => $q->where('confirm_code', $code))
            ->latest('id')
            ->first();

        if (!$pending) {
            return ['cancelled' => false, 'message' => 'Tidak ada usulan pending untuk dibatalkan.'];
        }

        $this->approvalService->reject($pending->id, $actor['user_id'] ?? null, 'whatsapp', 'Dibatalkan Owner lewat WhatsApp');

        return ['cancelled' => true, 'approval_id' => $pending->id];
    }

    private function createBranch(array $args): array
    {
        $name = trim((string) ($args['name'] ?? ''));
        if ($name === '' || mb_strlen($name) > 120) {
            throw new RuntimeException('Nama cabang wajib diisi (maksimal 120 karakter).');
        }

        $city = trim((string) ($args['city'] ?? ''));
        if ($city === '') {
            $city = trim(preg_replace('/^(cabang|toko|gudang)\s+/i', '', $name)) ?: $name;
        }
        $region = trim((string) ($args['region'] ?? '')) ?: 'Nasional';
        $address = isset($args['address']) ? trim((string) $args['address']) : null;
        $initialStock = max(0, round((float) ($args['initial_stock'] ?? 0), 2));

        if (Branch::whereRaw('LOWER(name) = ?', [mb_strtolower($name)])->exists()) {
            throw new RuntimeException("Cabang '{$name}' sudah terdaftar di database.");
        }

        $rawCode = strtoupper(preg_replace('/[^A-Z0-9-]/i', '', (string) ($args['code'] ?? '')));
        if ($rawCode === '') {
            $prefix = strtoupper(substr(preg_replace('/[^A-Za-z]/', '', $city), 0, 3) ?: 'CBG');
            $seq = Branch::count() + 1;
            do {
                $rawCode = sprintf('CBG-%s-%02d', $prefix, $seq);
                $seq++;
            } while (Branch::where('code', $rawCode)->exists());
        } elseif (Branch::where('code', $rawCode)->exists()) {
            throw new RuntimeException("Kode cabang '{$rawCode}' sudah digunakan.");
        }

        return DB::transaction(function () use ($rawCode, $name, $region, $city, $address, $initialStock) {
            $branch = Branch::create([
                'code' => substr($rawCode, 0, 32),
                'name' => $name,
                'region' => substr($region, 0, 80),
                'city' => substr($city, 0, 80),
                'address' => $address ? substr($address, 0, 255) : null,
                'is_active' => true,
            ]);

            $productIds = Product::where('is_active', true)->pluck('id')->all();
            $now = now();
            $rows = array_map(fn ($pid) => [
                'branch_id' => $branch->id,
                'product_id' => $pid,
                'quantity' => $initialStock,
                'created_at' => $now,
                'updated_at' => $now,
            ], $productIds);

            if (!empty($rows)) {
                Stock::insertOrIgnore($rows);
                if ($initialStock > 0) {
                    $movs = array_map(fn ($pid) => [
                        'branch_id' => $branch->id,
                        'product_id' => $pid,
                        'type' => 'in',
                        'qty_before' => 0,
                        'qty_delta' => $initialStock,
                        'qty_after' => $initialStock,
                        'actor_type' => 'ai_confirmed',
                        'reference_type' => 'branch_init',
                        'reference_id' => $branch->id,
                        'note' => "Stok awal cabang baru {$branch->name}",
                        'created_at' => $now,
                        'updated_at' => $now,
                    ], $productIds);
                    StockMovement::insert($movs);
                }
            }

            return [
                'created' => true,
                'branch_id' => $branch->id,
                'code' => $branch->code,
                'name' => $branch->name,
                'region' => $branch->region,
                'city' => $branch->city,
                'initial_stock' => $initialStock,
                'initialized_products' => count($productIds),
                'message' => $initialStock > 0
                    ? "Cabang {$branch->name} ({$branch->code}) berhasil ditambahkan dengan stok awal {$initialStock} untuk seluruh " . count($productIds) . ' produk aktif.'
                    : "Cabang {$branch->name} ({$branch->code}) berhasil ditambahkan ke database dan langsung tampil di Dashboard Web.",
            ];
        });
    }

    private function createProduct(array $args): array
    {
        $name = trim((string) ($args['name'] ?? ''));
        if ($name === '' || mb_strlen($name) > 150) {
            throw new RuntimeException('Nama produk wajib diisi (maksimal 150 karakter).');
        }

        $price = round((float) ($args['price'] ?? -1), 2);
        if (!is_finite($price) || $price < 0) {
            throw new RuntimeException('Harga produk harus berupa angka >= 0.');
        }

        $unit = trim((string) ($args['unit'] ?? '')) ?: 'kg';
        $category = trim((string) ($args['category'] ?? '')) ?: 'Bahan Pokok';
        $minStock = max(0, round((float) ($args['min_stock_threshold'] ?? 20), 2));
        $initialStock = max(0, round((float) ($args['initial_stock'] ?? 0), 2));

        if (Product::whereRaw('LOWER(name) = ?', [mb_strtolower($name)])->exists()) {
            throw new RuntimeException("Produk '{$name}' sudah terdaftar di katalog.");
        }

        $rawSku = strtoupper(preg_replace('/[^A-Z0-9-]/i', '', (string) ($args['sku'] ?? '')));
        if ($rawSku === '') {
            $prefix = strtoupper(substr(preg_replace('/[^A-Za-z]/', '', $name), 0, 3) ?: 'PRD');
            $seq = Product::count() + 1;
            do {
                $rawSku = sprintf('PRD-%s-%03d', $prefix, $seq);
                $seq++;
            } while (Product::where('sku', $rawSku)->exists());
        } elseif (Product::where('sku', $rawSku)->exists()) {
            throw new RuntimeException("SKU '{$rawSku}' sudah digunakan.");
        }

        return DB::transaction(function () use ($rawSku, $name, $category, $unit, $price, $minStock, $initialStock) {
            $product = Product::create([
                'sku' => substr($rawSku, 0, 40),
                'name' => $name,
                'category' => substr($category, 0, 80),
                'unit' => substr($unit, 0, 24),
                'price' => $price,
                'min_stock_threshold' => $minStock,
                'is_active' => true,
            ]);

            $branchIds = Branch::where('is_active', true)->pluck('id')->all();
            $now = now();
            $rows = array_map(fn ($bid) => [
                'branch_id' => $bid,
                'product_id' => $product->id,
                'quantity' => $initialStock,
                'created_at' => $now,
                'updated_at' => $now,
            ], $branchIds);

            if (!empty($rows)) {
                Stock::insertOrIgnore($rows);
            }

            return [
                'created' => true,
                'product_id' => $product->id,
                'sku' => $product->sku,
                'name' => $product->name,
                'category' => $product->category,
                'unit' => $product->unit,
                'price_rp' => (float) $product->price,
                'min_stock_threshold' => (float) $product->min_stock_threshold,
                'initial_stock' => $initialStock,
                'initialized_branches' => count($branchIds),
                'message' => "Produk {$product->name} ({$product->sku}) berhasil ditambahkan ke database dan tersedia di seluruh cabang.",
            ];
        });
    }

    private function updateProduct(array $args): array
    {
        $keyword = trim((string) ($args['product'] ?? ''));
        $product = Product::query()
            ->where(fn ($q) => $q->where('name', 'like', "%{$keyword}%")->orWhere('sku', 'like', "%{$keyword}%"))
            ->first();

        if (!$product) {
            throw new RuntimeException("Produk '{$keyword}' tidak ditemukan.");
        }

        $updates = [];
        if (!empty($args['new_name'])) {
            $updates['name'] = substr(trim((string) $args['new_name']), 0, 150);
        }
        if (array_key_exists('price', $args) && $args['price'] !== null) {
            $p = round((float) $args['price'], 2);
            if ($p < 0) {
                throw new RuntimeException('Harga produk tidak boleh negatif.');
            }
            $updates['price'] = $p;
        }
        if (!empty($args['unit'])) {
            $updates['unit'] = substr(trim((string) $args['unit']), 0, 24);
        }
        if (!empty($args['category'])) {
            $updates['category'] = substr(trim((string) $args['category']), 0, 80);
        }
        if (array_key_exists('min_stock_threshold', $args) && $args['min_stock_threshold'] !== null) {
            $updates['min_stock_threshold'] = max(0, round((float) $args['min_stock_threshold'], 2));
        }
        if (array_key_exists('is_active', $args) && $args['is_active'] !== null) {
            $updates['is_active'] = (bool) $args['is_active'];
        }

        if (empty($updates)) {
            throw new RuntimeException('Sebutkan minimal satu perubahan produk (mis. harga, nama, satuan, atau batas minimum stok).');
        }

        $product->update($updates);
        $product->refresh();

        return [
            'updated' => true,
            'product_id' => $product->id,
            'sku' => $product->sku,
            'name' => $product->name,
            'unit' => $product->unit,
            'price_rp' => (float) $product->price,
            'min_stock_threshold' => (float) $product->min_stock_threshold,
            'is_active' => (bool) $product->is_active,
        ];
    }

    private function updateBranch(array $args): array
    {
        $keyword = trim((string) ($args['branch'] ?? ''));
        $branch = Branch::query()
            ->where(fn ($q) => $q->where('code', $keyword)->orWhere('name', 'like', "%{$keyword}%")->orWhere('city', 'like', "%{$keyword}%"))
            ->first();

        if (!$branch) {
            throw new RuntimeException("Cabang '{$keyword}' tidak ditemukan.");
        }

        $updates = [];
        if (!empty($args['new_name'])) {
            $updates['name'] = substr(trim((string) $args['new_name']), 0, 120);
        }
        if (!empty($args['city'])) {
            $updates['city'] = substr(trim((string) $args['city']), 0, 80);
        }
        if (!empty($args['region'])) {
            $updates['region'] = substr(trim((string) $args['region']), 0, 80);
        }
        if (array_key_exists('address', $args) && $args['address'] !== null) {
            $updates['address'] = substr(trim((string) $args['address']), 0, 255);
        }
        if (array_key_exists('is_active', $args) && $args['is_active'] !== null) {
            $updates['is_active'] = (bool) $args['is_active'];
        }

        if (empty($updates)) {
            throw new RuntimeException('Sebutkan minimal satu perubahan cabang.');
        }

        $branch->update($updates);
        $branch->refresh();

        return [
            'updated' => true,
            'branch_id' => $branch->id,
            'code' => $branch->code,
            'name' => $branch->name,
            'city' => $branch->city,
            'region' => $branch->region,
            'is_active' => (bool) $branch->is_active,
        ];
    }

    private function updateAppBranding(array $args): array
    {
        $updates = [];
        if (!empty($args['app_name'])) {
            $updates['app_name'] = mb_substr(trim((string) $args['app_name']), 0, 60);
        }
        if (!empty($args['app_tagline'])) {
            $updates['app_tagline'] = mb_substr(trim((string) $args['app_tagline']), 0, 120);
        }
        if (empty($updates)) {
            throw new RuntimeException('Sebutkan app_name atau app_tagline baru yang ingin diubah.');
        }

        $this->settingService->setMany($updates);
        $branding = $this->settingService->branding();

        return [
            'updated' => true,
            'app_name' => $branding['app_name'],
            'app_tagline' => $branding['app_tagline'],
            'message' => "Identitas web berhasil diubah menjadi '{$branding['app_name']}' ({$branding['app_tagline']}).",
        ];
    }

    private function updatePaymentSettings(array $args): array
    {
        $updates = [];
        if (array_key_exists('bank_name', $args) && $args['bank_name'] !== null) {
            $updates['payment_bank_name'] = mb_substr(trim((string) $args['bank_name']), 0, 80);
        }
        if (array_key_exists('bank_account', $args) && $args['bank_account'] !== null) {
            $updates['payment_bank_account'] = mb_substr(trim((string) $args['bank_account']), 0, 60);
        }
        if (array_key_exists('bank_holder', $args) && $args['bank_holder'] !== null) {
            $updates['payment_bank_holder'] = mb_substr(trim((string) $args['bank_holder']), 0, 120);
        }
        if (array_key_exists('instructions', $args) && $args['instructions'] !== null) {
            $updates['payment_instructions'] = mb_substr(trim((string) $args['instructions']), 0, 500);
        }
        if (empty($updates)) {
            throw new RuntimeException('Sebutkan minimal satu info pembayaran (bank, rekening, atas nama, atau instruksi).');
        }

        $this->settingService->setMany($updates);
        return [
            'updated' => true,
            ...$this->settingService->paymentInfo(),
            'message' => 'Pengaturan pembayaran QRIS/rekening berhasil diperbarui dan langsung aktif di halaman bayar pembeli.',
        ];
    }

    private function findSingleBranch(string $keyword): ?Branch
    {
        $k = trim($keyword);
        if ($k === '') {
            return null;
        }
        return Branch::query()
            ->where('is_active', true)
            ->where(function ($q) use ($k) {
                $q->where('code', $k)
                    ->orWhere('name', 'like', "%{$k}%")
                    ->orWhere('city', 'like', "%{$k}%");
            })
            ->first();
    }

    private function schema(string $name, string $description, array $properties, array $required = []): array
    {
        return [
            'type' => 'function',
            'function' => [
                'name' => $name,
                'description' => $description,
                'parameters' => [
                    'type' => 'object',
                    'properties' => (object) $properties,
                    'required' => $required,
                ],
            ],
        ];
    }
}
