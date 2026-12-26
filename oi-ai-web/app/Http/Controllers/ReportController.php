<?php

namespace App\Http\Controllers;

use App\Models\Branch;
use App\Models\BusinessReport;
use App\Services\AppSettingService;
use App\Services\ReportService;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReportController extends Controller
{
    public function __construct(
        private readonly ReportService $reportService,
        private readonly AppSettingService $appSettingService
    ) {
    }

    public function index(Request $request)
    {
        $user = $request->user();
        $branchScope = $user->isBranchAdmin() ? $user->branch_id : null;
        $branchId = $branchScope ?: ($request->integer('branch_id') ?: null);
        $days = in_array($request->integer('days', 30), [7, 30, 60, 90], true) ? $request->integer('days', 30) : 30;
        $archiveSearch = trim((string) $request->query('archive_search', ''));
        $fresh = $request->boolean('fresh');

        $repVer = (int) Cache::get('oi_reports_cache_ver', 1);
        $invVer = (int) Cache::get('oi_inv_cache_ver', 1);
        $ordVer = (int) Cache::get('oi_orders_cache_ver', 1);
        $cacheKey = sprintf('oi_rep_ov_v%d_%d_%d_b%s_d%d', $repVer, $invVer, $ordVer, $branchId ?? 'all', $days);

        if ($fresh) {
            Cache::forget($cacheKey);
        }

        $overview = Cache::remember(
            $cacheKey,
            now()->addSeconds(30),
            fn () => $this->reportService->buildOverview($branchId, $days)
        );

        $archives = BusinessReport::query()
            ->when($branchId, fn ($q) => $q->where('report_data->branch_id', (int) $branchId))
            ->when($archiveSearch !== '', function ($q) use ($archiveSearch) {
                $like = '%' . $archiveSearch . '%';
                $q->where('title', 'like', $like);
            })
            ->latest('id')
            ->paginate(10, ['id', 'title', 'period_start', 'period_end', 'expires_at', 'created_at', 'report_data'], 'archive_page')
            ->withQueryString()
            ->through(fn (BusinessReport $r) => [
                'id' => $r->id,
                'title' => $r->title,
                'period_start' => $r->period_start?->toDateString(),
                'period_end' => $r->period_end?->toDateString(),
                'expires_at' => $r->expires_at?->toIso8601String(),
                'created_at' => $r->created_at?->toIso8601String(),
                'branch_id' => $r->report_data['branch_id'] ?? null,
                'scope_label' => $r->report_data['scope_label'] ?? 'Seluruh Cabang',
                'total_revenue' => $r->report_data['kpis']['total_revenue'] ?? null,
                'asset_value' => $r->report_data['kpis']['inventory_asset_value'] ?? null,
            ]);

        return Inertia::render('Reports/Index', [
            'overview' => $overview,
            'branches' => Branch::where('is_active', true)
                ->when($branchScope, fn ($q) => $q->where('id', $branchScope))
                ->orderBy('region')
                ->orderBy('name')
                ->get(['id', 'code', 'name', 'region']),
            'selectedBranchId' => $branchId,
            'selectedDays' => $days,
            'archiveSearch' => $archiveSearch,
            'archives' => $archives,
            'generatedLink' => session('generated_report_link'),
            'branding' => $this->appSettingService->branding(),
        ]);
    }

    public function generate(Request $request)
    {
        $branchId = $request->integer('branch_id') ?: null;
        $days = in_array($request->integer('days', 30), [7, 30, 60, 90], true) ? $request->integer('days', 30) : 30;

        $snapshot = $this->reportService->createPrivateSnapshot($request->user()->id, $branchId, $days);
        Cache::put('oi_reports_cache_ver', (int) Cache::get('oi_reports_cache_ver', 1) + 1, now()->addDays(7));

        return back()
            ->with('success', 'Laporan privat baru berhasil dibuat (berlaku 24 jam).')
            ->with('generated_report_link', [
                'id' => $snapshot['report']->id,
                'url' => $snapshot['url'],
                'archive_url' => route('reports.archive', $snapshot['report']),
                'expires_at' => $snapshot['expires_at'],
                'title' => $snapshot['report']->title,
            ]);
    }

    private function authorizeArchiveAccess(Request $request, BusinessReport $report): void
    {
        $user = $request->user();
        if ($user->isBranchAdmin()) {
            $reportBranchId = $report->report_data['branch_id'] ?? null;
            if (!$reportBranchId || (int) $reportBranchId !== (int) $user->branch_id) {
                abort(403, 'Anda hanya dapat mengakses arsip laporan cabang Anda sendiri.');
            }
        }
    }

    public function showArchive(Request $request, BusinessReport $report)
    {
        $this->authorizeArchiveAccess($request, $report);

        return Inertia::render('Reports/PrivateView', [
            'report' => [
                'id' => $report->id,
                'title' => $report->title,
                'period_start' => $report->period_start->toDateString(),
                'period_end' => $report->period_end->toDateString(),
                'created_at' => $report->created_at?->toIso8601String(),
                'expires_at' => $report->expires_at->toIso8601String(),
                'data' => $report->report_data,
            ],
            'token' => null,
            'pdfUrl' => route('reports.archive.pdf', $report),
            'csvUrl' => route('reports.archive.csv', $report),
            'backUrl' => route('reports.index'),
            'branding' => $this->appSettingService->branding(),
        ]);
    }

    public function exportArchivePdf(Request $request, BusinessReport $report)
    {
        $this->authorizeArchiveAccess($request, $report);

        $pdf = $this->renderBrandedPdf($report);

        return $pdf->download("oi-ai-report-{$report->id}.pdf");
    }

    public function exportArchiveCsv(Request $request, BusinessReport $report): StreamedResponse
    {
        $this->authorizeArchiveAccess($request, $report);

        return $this->streamReportCsv($report);
    }

    public function showPrivate(string $token)
    {
        $report = $this->reportService->findByRawToken($token);
        if (!$report) {
            abort(403, 'Tautan laporan tidak valid.');
        }
        if ($report->expires_at->isPast()) {
            abort(410, 'Tautan laporan telah kedaluwarsa (lebih dari 24 jam).');
        }

        return Inertia::render('Reports/PrivateView', [
            'report' => [
                'id' => $report->id,
                'title' => $report->title,
                'period_start' => $report->period_start->toDateString(),
                'period_end' => $report->period_end->toDateString(),
                'created_at' => $report->created_at?->toIso8601String(),
                'expires_at' => $report->expires_at->toIso8601String(),
                'data' => $report->report_data,
            ],
            'token' => $token,
            'pdfUrl' => url("/reports/{$token}/pdf"),
            'csvUrl' => url("/reports/{$token}/csv"),
            'backUrl' => null,
            'branding' => $this->appSettingService->branding(),
        ])->toResponse(request())->withHeaders([
            'Referrer-Policy' => 'no-referrer',
            'X-Robots-Tag' => 'noindex, nofollow',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    public function exportPdf(string $token)
    {
        $report = $this->reportService->findByRawToken($token);
        if (!$report) {
            abort(403, 'Tautan laporan tidak valid.');
        }
        if ($report->expires_at->isPast()) {
            abort(410, 'Tautan laporan kedaluwarsa.');
        }

        $pdf = $this->renderBrandedPdf($report);

        return $pdf->download("oi-ai-report-{$report->id}.pdf")
            ->withHeaders([
                'Referrer-Policy' => 'no-referrer',
                'X-Robots-Tag' => 'noindex',
            ]);
    }

    private function renderBrandedPdf(BusinessReport $report)
    {
        $branding = $this->appSettingService->branding();
        $logoPath = $this->appSettingService->get('logo_path');
        $logoDataUri = null;

        if ($logoPath !== '' && Storage::disk('public')->exists($logoPath)) {
            $fullPath = Storage::disk('public')->path($logoPath);
            $mime = @mime_content_type($fullPath) ?: 'image/png';
            $raw = @file_get_contents($fullPath);
            if ($raw !== false) {
                $logoDataUri = 'data:' . $mime . ';base64,' . base64_encode($raw);
            }
        }

        $pdf = Pdf::loadView('reports.pdf', [
            'report' => $report,
            'data' => $report->report_data,
            'branding' => [
                ...$branding,
                'logo_data_uri' => $logoDataUri,
            ],
            'printedAt' => now()->format('d M Y H:i') . ' WIB',
        ])->setPaper('a4', 'portrait');

        // Render dulu agar canvas memiliki total halaman akurat ("Halaman X dari Y") tanpa perlu enable_php
        $pdf->render();
        $dompdf = $pdf->getDomPDF();
        $canvas = $dompdf->getCanvas();
        $fontMetrics = $dompdf->getFontMetrics();
        $font = $fontMetrics->getFont('DejaVu Sans', 'normal');
        $canvas->page_text(
            470,
            815,
            'Halaman {PAGE_NUM} dari {PAGE_COUNT}',
            $font,
            8,
            [0.39, 0.45, 0.55]
        );

        return $pdf;
    }

    public function exportCsv(string $token): StreamedResponse
    {
        $report = $this->reportService->findByRawToken($token);
        if (!$report) {
            abort(403, 'Tautan laporan tidak valid.');
        }
        if ($report->expires_at->isPast()) {
            abort(410, 'Tautan laporan kedaluwarsa.');
        }

        return $this->streamReportCsv($report);
    }

    private function streamReportCsv(BusinessReport $report): StreamedResponse
    {
        $data = $report->report_data;
        $scopeLabel = $data['scope_label'] ?? 'Seluruh Cabang';
        $periodLabel = $report->period_start->format('d M Y') . ' - ' . $report->period_end->format('d M Y');
        $printedAt = now()->format('d M Y H:i') . ' WIB';

        return response()->streamDownload(function () use ($report, $data, $scopeLabel, $periodLabel, $printedAt) {
            $out = fopen('php://output', 'w');

            // UTF-8 BOM + sep=; agar Microsoft Excel (regional Indonesia maupun Inggris) otomatis memisah kolom rapi
            fwrite($out, "\xEF\xBB\xBFsep=;\r\n");

            $writeRow = function (array $cols) use ($out) {
                $clean = array_map(
                    fn ($val) => ReportService::sanitizeCsvCell((string) $val),
                    $cols
                );
                fputcsv($out, $clean, ';', '"', '\\');
            };

            $fmtNum = fn ($val) => number_format((float) $val, 0, ',', '.');

            // Metadata laporan
            $writeRow(['Laporan', $report->title]);
            $writeRow(['Cakupan', $scopeLabel]);
            $writeRow(['Periode', $periodLabel]);
            $writeRow(['Diekspor Pada', $printedAt]);
            fwrite($out, "\r\n");

            // Header tabel utama (terpisah kolom Kuantitas & Satuan agar rapi di Excel)
            $writeRow(['Bagian', 'Nama', 'Cabang / Wilayah', 'Kuantitas', 'Satuan', 'Nilai (Rp)', 'Status / Catatan']);

            // Ringkasan KPI
            $kpis = $data['kpis'] ?? [];
            $writeRow([
                'Ringkasan KPI',
                'Total Omzet Aktual',
                $scopeLabel,
                $fmtNum($kpis['total_orders'] ?? 0),
                'pesanan',
                $fmtNum($kpis['total_revenue'] ?? 0),
                (($kpis['revenue_growth_pct'] ?? 0) >= 0 ? '+' : '') . ($kpis['revenue_growth_pct'] ?? 0) . '% vs periode lalu',
            ]);
            if (isset($kpis['inventory_asset_value'])) {
                $writeRow([
                    'Ringkasan KPI',
                    'Total Nilai Aset Stok',
                    $scopeLabel,
                    $fmtNum($kpis['total_stock_units'] ?? 0),
                    'unit',
                    $fmtNum($kpis['inventory_asset_value']),
                    'Nilai stok x harga satuan',
                ]);
            }

            // Estimasi Penjualan (urut: Harian -> Mingguan -> Bulanan -> Tahunan)
            $horizons = $data['forecast']['horizons'] ?? [];
            foreach (['daily', 'weekly', 'monthly', 'yearly'] as $hKey) {
                if (empty($horizons[$hKey])) {
                    continue;
                }
                $h = $horizons[$hKey];
                $writeRow([
                    'Estimasi Penjualan',
                    $h['label'],
                    $scopeLabel,
                    $fmtNum($h['estimated_qty'] ?? 0),
                    'unit',
                    $fmtNum($h['estimated_revenue'] ?? 0),
                    'Estimasi Moving Average (bukan aktual)',
                ]);
            }

            foreach ($data['stock_composition']['by_category'] ?? [] as $cat) {
                $writeRow([
                    'Komposisi Kategori',
                    $cat['category'],
                    $scopeLabel,
                    $fmtNum($cat['total_qty'] ?? 0),
                    'unit (' . ($cat['sku_count'] ?? 0) . ' SKU)',
                    $fmtNum($cat['asset_value'] ?? 0),
                    ($cat['share_pct'] ?? 0) . '% dari total aset',
                ]);
            }

            foreach ($data['asset_summary']['top_products'] ?? [] as $a) {
                $writeRow([
                    'Aset Produk Terbesar',
                    $a['product_name'],
                    $scopeLabel,
                    $fmtNum($a['total_qty'] ?? 0),
                    $a['unit'] ?? 'unit',
                    $fmtNum($a['asset_value'] ?? 0),
                    ($a['share_pct'] ?? 0) . '% aset',
                ]);
            }

            foreach ($data['asset_summary']['by_branch'] ?? [] as $b) {
                $writeRow([
                    'Distribusi Aset Cabang',
                    $b['branch_name'],
                    $b['region'],
                    $fmtNum($b['total_units'] ?? 0),
                    'unit',
                    $fmtNum($b['asset_value'] ?? 0),
                    ($b['share_pct'] ?? 0) . '% global',
                ]);
            }

            foreach ($data['top_products'] ?? [] as $p) {
                $writeRow([
                    'Produk Terlaris',
                    $p['name'],
                    $p['top_branch_name'] ?? $scopeLabel,
                    $fmtNum($p['total_qty'] ?? 0),
                    $p['unit'] ?? 'unit',
                    $fmtNum($p['total_sales'] ?? 0),
                    ($p['share_pct'] ?? 0) . '% porsi',
                ]);
            }

            foreach ($data['stock_status'] ?? [] as $s) {
                $statusLabel = match ($s['status'] ?? '') {
                    'safe' => 'Aman',
                    'draft_created' => 'Draf Dibuat',
                    default => 'Perlu Aksi',
                };
                $writeRow([
                    'Status Stok',
                    $s['product_name'],
                    ($s['branch_name'] ?? '-') . ' (' . ($s['region'] ?? '-') . ')',
                    $fmtNum($s['quantity'] ?? 0),
                    $s['unit'] ?? 'unit',
                    ($s['recommended_restock'] ?? 0) > 0 ? '+' . $fmtNum($s['recommended_restock']) . ' ' . ($s['unit'] ?? 'unit') : '-',
                    $statusLabel . ' (min. ' . $fmtNum($s['min_stock_threshold'] ?? 0) . ')',
                ]);
            }

            fclose($out);
        }, "oi-ai-report-{$report->id}.csv", [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Referrer-Policy' => 'no-referrer',
            'X-Robots-Tag' => 'noindex',
        ]);
    }
}
