<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <title>{{ $report->title }}</title>
    <style>
        @page {
            size: A4 portrait;
            margin: 15mm 14mm 17mm 14mm;
        }
        * {
            box-sizing: border-box;
        }
        body {
            font-family: DejaVu Sans, sans-serif;
            color: #0F172A;
            font-size: 9.5px;
            line-height: 1.42;
            margin: 0;
            background: #FFFFFF;
        }
        .doc-header {
            border-bottom: 2.5px solid #121A26;
            padding-bottom: 10px;
            margin-bottom: 14px;
            page-break-inside: avoid;
        }
        .doc-header-table {
            width: 100%;
            border-collapse: collapse;
        }
        .brand-wrap {
            vertical-align: middle;
        }
        .brand-logo-img {
            height: 30px;
            max-width: 120px;
            vertical-align: middle;
            margin-right: 8px;
        }
        .brand-fallback {
            display: inline-block;
            width: 28px;
            height: 28px;
            line-height: 28px;
            text-align: center;
            background: #121A26;
            color: #E89D2C;
            font-weight: bold;
            font-size: 11px;
            border-radius: 5px;
            vertical-align: middle;
            margin-right: 8px;
        }
        .brand-name {
            display: inline-block;
            vertical-align: middle;
        }
        .brand-title {
            font-size: 14px;
            font-weight: bold;
            color: #121A26;
            line-height: 1.15;
        }
        .brand-sub {
            font-size: 8px;
            color: #64748B;
            margin-top: 1px;
        }
        .doc-meta-right {
            text-align: right;
            vertical-align: top;
            font-size: 8px;
            color: #475569;
            line-height: 1.5;
        }
        .doc-title-block {
            margin-top: 10px;
            background: #F8FAFC;
            border-left: 4px solid #D98A1C;
            padding: 8px 12px;
        }
        .doc-title {
            font-size: 13px;
            font-weight: bold;
            color: #121A26;
            margin: 0 0 2px;
        }
        .doc-subtitle {
            font-size: 8.5px;
            color: #475569;
            margin: 0;
        }

        /* KPI Summary */
        .kpi-table {
            width: 100%;
            border-collapse: separate;
            border-spacing: 6px 0;
            margin: 0 -6px 14px;
            page-break-inside: avoid;
            break-inside: avoid;
        }
        .kpi-cell {
            width: 25%;
            background: #FFFFFF;
            border: 1px solid #CBD5E1;
            border-top: 3px solid #121A26;
            border-radius: 4px;
            padding: 8px 9px;
            vertical-align: top;
        }
        .kpi-cell.amber { border-top-color: #D98A1C; }
        .kpi-cell.emerald { border-top-color: #10B981; }
        .kpi-label {
            font-size: 7.5px;
            color: #64748B;
            text-transform: uppercase;
            font-weight: bold;
            letter-spacing: 0.4px;
        }
        .kpi-value {
            font-size: 11.5px;
            font-weight: bold;
            color: #121A26;
            margin-top: 4px;
            line-height: 1.25;
        }
        .kpi-note {
            font-size: 7.5px;
            color: #64748B;
            margin-top: 3px;
        }

        /* Sections */
        .section {
            margin-bottom: 13px;
        }
        .section-head {
            border-bottom: 1.5px solid #D98A1C;
            padding-bottom: 3px;
            margin-bottom: 6px;
            page-break-after: avoid;
            break-after: avoid;
        }
        .section-num {
            color: #D98A1C;
            font-weight: bold;
            font-size: 9px;
            margin-right: 4px;
        }
        .section-title {
            color: #121A26;
            font-size: 10.5px;
            font-weight: bold;
        }
        .section-desc {
            font-size: 7.8px;
            color: #64748B;
            margin: 0 0 5px;
        }

        /* Data Tables */
        table.data {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 4px;
        }
        table.data thead {
            display: table-header-group;
        }
        table.data tr {
            page-break-inside: avoid;
            break-inside: avoid;
        }
        table.data th {
            background: #121A26;
            color: #FFFFFF;
            padding: 5px 6px;
            text-align: left;
            font-size: 7.8px;
            font-weight: bold;
            text-transform: uppercase;
            letter-spacing: 0.3px;
        }
        table.data th.num,
        table.data td.num {
            text-align: right;
            white-space: nowrap;
        }
        table.data td {
            border-bottom: 1px solid #E2E8F0;
            padding: 5px 6px;
            font-size: 8.6px;
            vertical-align: top;
        }
        table.data tbody tr:nth-child(even) {
            background: #F8FAFC;
        }
        table.data tbody tr.highlight {
            background: #FEF3C7;
            font-weight: bold;
        }

        /* Badges */
        .badge {
            display: inline-block;
            padding: 1.5px 5px;
            border-radius: 3px;
            font-size: 7.5px;
            font-weight: bold;
            white-space: nowrap;
        }
        .badge-ok { background: #ECFDF5; color: #065F46; border: 1px solid #A7F3D0; }
        .badge-warn { background: #FEF3C7; color: #92400E; border: 1px solid #FCD34D; }
        .badge-err { background: #FEE2E2; color: #991B1B; border: 1px solid #FCA5A5; }

        .estimate-note {
            margin-top: 4px;
            font-size: 7.8px;
            color: #8A5308;
            background: #FFFBF2;
            border: 1px solid #F5D099;
            padding: 5px 8px;
            border-radius: 3px;
        }

        .doc-footer {
            position: fixed;
            bottom: -10mm;
            left: 0;
            right: 110px;
            font-size: 7.5px;
            color: #64748B;
            border-top: 1px solid #E2E8F0;
            padding-top: 4px;
        }
    </style>
</head>
<body>
    @php
        $kpis = $data['kpis'] ?? [];
        $scope = $data['scope_label'] ?? 'Seluruh Cabang';
        $horizons = $data['forecast']['horizons'] ?? [];
        $health = $data['stock_composition']['health'] ?? [];
        $topProducts = $data['top_products'] ?? [];
        $bestSeller = $topProducts[0] ?? null;
        $appName = $branding['app_name'] ?? 'Oi AI';
        $appTagline = $branding['app_tagline'] ?? 'Asisten AI WhatsApp Multi-Cabang';
        $logoDataUri = $branding['logo_data_uri'] ?? null;
        $initials = strtoupper(mb_substr($appName, 0, 2));
        $growth = $kpis['revenue_growth_pct'] ?? null;
        $printedText = $printedAt ?? now()->format('d M Y H:i') . ' WIB';
    @endphp

    <div class="doc-footer">
        {{ $appName }} · Dokumen laporan privat &amp; rahasia · Dicetak {{ $printedText }}
    </div>

    <!-- Document Header -->
    <div class="doc-header">
        <table class="doc-header-table">
            <tr>
                <td class="brand-wrap">
                    @if ($logoDataUri)
                        <img src="{{ $logoDataUri }}" alt="{{ $appName }}" class="brand-logo-img">
                    @else
                        <span class="brand-fallback">{{ $initials }}</span>
                    @endif
                    <span class="brand-name">
                        <div class="brand-title">{{ $appName }}</div>
                        <div class="brand-sub">{{ $appTagline }}</div>
                    </span>
                </td>
                <td class="doc-meta-right">
                    <strong>Tanggal Cetak:</strong> {{ $printedText }}<br>
                    <strong>Cakupan:</strong> {{ $scope }}<br>
                    <strong>ID Laporan:</strong> #{{ $report->id }}
                </td>
            </tr>
        </table>

        <div class="doc-title-block">
            <div class="doc-title">{{ $report->title }}</div>
            <div class="doc-subtitle">
                Periode: {{ $report->period_start->format('d M Y') }} – {{ $report->period_end->format('d M Y') }}
                &nbsp;·&nbsp; Berlaku s.d.: {{ $report->expires_at->format('d M Y H:i') }}
            </div>
        </div>
    </div>

    <!-- KPI Summary -->
    <table class="kpi-table">
        <tr>
            <td class="kpi-cell emerald">
                <div class="kpi-label">Total Omzet</div>
                <div class="kpi-value">Rp {{ number_format($kpis['total_revenue'] ?? 0, 0, ',', '.') }}</div>
                <div class="kpi-note">
                    @if ($growth !== null)
                        {{ $growth >= 0 ? '+' : '' }}{{ $growth }}% vs periode lalu
                    @else
                        Periode {{ $data['days'] ?? 30 }} hari
                    @endif
                </div>
            </td>
            <td class="kpi-cell amber">
                <div class="kpi-label">Nilai Aset Stok</div>
                <div class="kpi-value">Rp {{ number_format($kpis['inventory_asset_value'] ?? 0, 0, ',', '.') }}</div>
                <div class="kpi-note">{{ number_format($kpis['total_stock_units'] ?? 0, 0, ',', '.') }} unit tersimpan</div>
            </td>
            <td class="kpi-cell">
                <div class="kpi-label">Produk Terlaris</div>
                <div class="kpi-value" style="font-size: 10.5px;">{{ $bestSeller['name'] ?? '-' }}</div>
                <div class="kpi-note">
                    @if ($bestSeller)
                        {{ number_format($bestSeller['total_qty'] ?? 0, 0, ',', '.') }} {{ $bestSeller['unit'] ?? '' }} terjual
                    @else
                        Belum ada transaksi
                    @endif
                </div>
            </td>
            <td class="kpi-cell">
                <div class="kpi-label">Kesehatan Stok</div>
                <div class="kpi-value" style="font-size: 10.5px;">
                    {{ $health['safe_count'] ?? 0 }} Aman · {{ $health['low_count'] ?? 0 }} Menipis
                </div>
                <div class="kpi-note">{{ $health['empty_count'] ?? 0 }} stok habis (nol)</div>
            </td>
        </tr>
    </table>

    <!-- 01. Stock Forecast -->
    @if (!empty($horizons))
    <div class="section">
        <div class="section-head">
            <span class="section-num">01</span>
            <span class="section-title">Estimasi Penjualan &amp; Kebutuhan Multi-Horizon</span>
        </div>
        <p class="section-desc">Metode: {{ $data['forecast']['method'] ?? 'Moving Average 4 Minggu Kalender Penuh' }} dengan rentang konservatif ±10%.</p>
        <table class="data">
            <thead>
                <tr>
                    <th>Horizon</th>
                    <th class="num">Estimasi Omzet</th>
                    <th class="num">Estimasi Unit</th>
                    <th class="num">Batas Bawah (−10%)</th>
                    <th class="num">Batas Atas (+10%)</th>
                </tr>
            </thead>
            <tbody>
                @foreach ($horizons as $h)
                <tr>
                    <td><strong>{{ $h['label'] }}</strong></td>
                    <td class="num">Rp {{ number_format($h['estimated_revenue'] ?? 0, 0, ',', '.') }}</td>
                    <td class="num">{{ number_format($h['estimated_qty'] ?? 0, 0, ',', '.') }} unit</td>
                    <td class="num">Rp {{ number_format($h['lower_revenue'] ?? 0, 0, ',', '.') }}</td>
                    <td class="num">Rp {{ number_format($h['upper_revenue'] ?? 0, 0, ',', '.') }}</td>
                </tr>
                @endforeach
            </tbody>
        </table>
        <div class="estimate-note">
            <strong>Catatan Prediksi:</strong> Seluruh angka di atas merupakan <em>hasil estimasi</em> berbasis rata-rata bergerak historis, bukan transaksi aktual yang sudah terjadi.
        </div>
    </div>
    @endif

    <!-- 02. Top 5 Products -->
    <div class="section">
        <div class="section-head">
            <span class="section-num">02</span>
            <span class="section-title">Top 5 Produk Paling Laris ({{ $scope }})</span>
        </div>
        <table class="data">
            <thead>
                <tr>
                    <th>Produk</th>
                    <th>Cabang Teratas</th>
                    <th class="num">Kuantitas</th>
                    <th class="num">Total Penjualan</th>
                    <th class="num">Porsi</th>
                </tr>
            </thead>
            <tbody>
                @forelse ($topProducts as $idx => $p)
                <tr>
                    <td><strong>{{ $idx + 1 }}. {{ $p['name'] }}</strong></td>
                    <td>{{ $p['top_branch_name'] ?? $scope }}</td>
                    <td class="num">{{ number_format($p['total_qty'], 0, ',', '.') }} {{ $p['unit'] }}</td>
                    <td class="num">Rp {{ number_format($p['total_sales'], 0, ',', '.') }}</td>
                    <td class="num">{{ $p['share_pct'] }}%</td>
                </tr>
                @empty
                <tr><td colspan="5" style="text-align:center; color:#64748B;">Belum ada data transaksi selesai pada periode ini.</td></tr>
                @endforelse
            </tbody>
        </table>
    </div>

    <!-- 03. Top Asset Products -->
    @if (!empty($data['asset_summary']['top_products']))
    <div class="section">
        <div class="section-head">
            <span class="section-num">03</span>
            <span class="section-title">Rincian Nilai Stok Terbesar ({{ $scope }})</span>
        </div>
        <table class="data">
            <thead>
                <tr>
                    <th>Produk</th>
                    <th class="num">Stok Tersimpan</th>
                    <th class="num">Harga Satuan</th>
                    <th class="num">Nilai Aset</th>
                    <th class="num">Porsi</th>
                </tr>
            </thead>
            <tbody>
                @foreach ($data['asset_summary']['top_products'] as $a)
                <tr>
                    <td>{{ $a['product_name'] }}</td>
                    <td class="num">{{ number_format($a['total_qty'], 0, ',', '.') }} {{ $a['unit'] }}</td>
                    <td class="num">Rp {{ number_format($a['unit_price'], 0, ',', '.') }}</td>
                    <td class="num">Rp {{ number_format($a['asset_value'], 0, ',', '.') }}</td>
                    <td class="num">{{ $a['share_pct'] ?? 0 }}%</td>
                </tr>
                @endforeach
            </tbody>
        </table>
    </div>
    @endif

    <!-- 04. Category Composition -->
    @if (!empty($data['stock_composition']['by_category']))
    <div class="section">
        <div class="section-head">
            <span class="section-num">04</span>
            <span class="section-title">Komposisi Stok per Kategori ({{ $scope }})</span>
        </div>
        <table class="data">
            <thead>
                <tr>
                    <th>Kategori</th>
                    <th class="num">Jumlah SKU</th>
                    <th class="num">Total Unit</th>
                    <th class="num">Nilai Aset</th>
                    <th class="num">Porsi</th>
                </tr>
            </thead>
            <tbody>
                @foreach ($data['stock_composition']['by_category'] as $cat)
                <tr>
                    <td>{{ $cat['category'] }}</td>
                    <td class="num">{{ $cat['sku_count'] }}</td>
                    <td class="num">{{ number_format($cat['total_qty'], 0, ',', '.') }}</td>
                    <td class="num">Rp {{ number_format($cat['asset_value'], 0, ',', '.') }}</td>
                    <td class="num">{{ $cat['share_pct'] }}%</td>
                </tr>
                @endforeach
            </tbody>
        </table>
    </div>
    @endif

    <!-- 05. Branch Asset Distribution -->
    @if (!empty($data['asset_summary']['by_branch']))
    <div class="section">
        <div class="section-head">
            <span class="section-num">05</span>
            <span class="section-title">Distribusi Nilai Aset per Cabang (Global)</span>
        </div>
        <table class="data">
            <thead>
                <tr>
                    <th>Cabang</th>
                    <th>Wilayah</th>
                    <th class="num">Total Unit</th>
                    <th class="num">Nilai Aset</th>
                    <th class="num">Porsi Global</th>
                </tr>
            </thead>
            <tbody>
                @foreach ($data['asset_summary']['by_branch'] as $b)
                <tr class="{{ !empty($b['is_selected']) ? 'highlight' : '' }}">
                    <td>{{ $b['branch_name'] }}</td>
                    <td>{{ $b['region'] }}</td>
                    <td class="num">{{ number_format($b['total_units'], 0, ',', '.') }}</td>
                    <td class="num">Rp {{ number_format($b['asset_value'], 0, ',', '.') }}</td>
                    <td class="num">{{ $b['share_pct'] ?? 0 }}%</td>
                </tr>
                @endforeach
            </tbody>
        </table>
    </div>
    @endif

    <!-- 06. Stock Alerts -->
    @if (!empty($data['stock_status']))
    <div class="section">
        <div class="section-head">
            <span class="section-num">06</span>
            <span class="section-title">Status Stok &amp; Rekomendasi Restock ({{ $scope }})</span>
        </div>
        <table class="data">
            <thead>
                <tr>
                    <th>Cabang</th>
                    <th>Produk</th>
                    <th class="num">Stok / Minimum</th>
                    <th class="num">Saran Restock</th>
                    <th>Status</th>
                </tr>
            </thead>
            <tbody>
                @foreach ($data['stock_status'] as $s)
                <tr>
                    <td>{{ $s['branch_name'] }} ({{ $s['region'] }})</td>
                    <td>{{ $s['product_name'] }}</td>
                    <td class="num">{{ number_format($s['quantity'], 0, ',', '.') }} / {{ number_format($s['min_stock_threshold'], 0, ',', '.') }} {{ $s['unit'] }}</td>
                    <td class="num">{{ $s['recommended_restock'] > 0 ? '+' . number_format($s['recommended_restock'], 0, ',', '.') . ' ' . $s['unit'] : '-' }}</td>
                    <td>
                        @if ($s['status'] === 'safe')
                            <span class="badge badge-ok">Aman</span>
                        @elseif ($s['status'] === 'draft_created')
                            <span class="badge badge-warn">Draf Dibuat</span>
                        @else
                            <span class="badge badge-err">Perlu Aksi</span>
                        @endif
                    </td>
                </tr>
                @endforeach
            </tbody>
        </table>
    </div>
    @endif
</body>
</html>
