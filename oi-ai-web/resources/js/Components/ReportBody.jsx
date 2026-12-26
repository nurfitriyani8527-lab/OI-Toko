import {
    Calendar,
    CalendarClock,
    CalendarDays,
    CalendarRange,
    Sparkles,
    TrendingDown,
    TrendingUp,
} from 'lucide-react';
import {
    BranchAssetBarChart,
    BranchRevenueChart,
    DemandForecastChart,
    StockHealthDoughnutChart,
} from './Charts';
import { formatNumber, formatRp, formatRpCompact } from '../lib/format';

function SectionHeading({ num, title, desc, mascot = null, mascotAlt = '', right = null }) {
    return (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 mb-4 border-b border-[#E2E8F0]">
            <div className="flex items-center gap-3 min-w-0">
                {mascot && (
                    <div className="w-11 h-11 rounded-2xl bg-white border border-[#E2E8F0] shadow-xs flex items-center justify-center shrink-0 p-0.5 oi-mascot-perch">
                        <img
                            src={mascot}
                            alt={mascotAlt}
                            width={40}
                            height={40}
                            loading="lazy"
                            decoding="async"
                            className="w-10 h-10 object-contain"
                        />
                    </div>
                )}
                <div className="min-w-0">
                    <div className="flex items-center gap-2">
                        <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-[#FEF3C7] text-[#B87110] text-[10.5px] font-extrabold tracking-widest tabular-nums">
                            {num}
                        </span>
                        <h2 className="text-[16.5px] sm:text-[18px] font-extrabold text-[#121A26] tracking-tight truncate">
                            {title}
                        </h2>
                    </div>
                    {desc && <p className="text-[12.5px] text-slate-500 mt-0.5 leading-relaxed">{desc}</p>}
                </div>
            </div>
            {right && <div className="shrink-0">{right}</div>}
        </div>
    );
}

export default function ReportBody({ overview, selectedHorizon = 'all', highlightHorizon = false }) {
    const kpis = overview?.kpis ?? {};
    const scopeLabel = overview?.scope_label ?? 'Seluruh Cabang';
    const isBranchScoped = Boolean(overview?.is_branch_scoped);
    const periodDays = overview?.days ?? 30;
    const growthPct = typeof kpis.revenue_growth_pct === 'number' ? kpis.revenue_growth_pct : null;
    const topProducts = overview?.top_products ?? [];
    const bestSeller = topProducts[0] ?? null;
    const stockStatus = overview?.stock_status ?? [];
    const topAssetProducts = overview?.asset_summary?.top_products ?? [];
    const assetByBranch = overview?.asset_summary?.by_branch ?? [];
    const branchSharePct = overview?.asset_summary?.branch_share_of_global_pct ?? 0;
    const health = overview?.stock_composition?.health ?? null;
    const byCategory = overview?.stock_composition?.by_category ?? [];
    const forecast = overview?.forecast ?? {};
    const horizons = forecast?.horizons ?? null;

    const horizonCards = horizons
        ? [
              {
                  key: 'daily',
                  icon: CalendarClock,
                  title: 'Harian',
                  sub: 'Rata-rata / hari',
                  bar: 'from-[#10B981] to-[#34D399]',
                  chip: 'bg-[#ECFDF5] text-[#059669]',
                  item: horizons.daily,
              },
              {
                  key: 'weekly',
                  icon: CalendarDays,
                  title: 'Mingguan',
                  sub: 'Estimasi / 7 hari',
                  bar: 'from-[#0EA5E9] to-[#38BDF8]',
                  chip: 'bg-[#F0F9FF] text-[#0284C7]',
                  item: horizons.weekly,
              },
              {
                  key: 'monthly',
                  icon: Calendar,
                  title: 'Bulanan (4M)',
                  sub: 'Proyeksi 4 minggu',
                  bar: 'from-[#F59E0B] to-[#FCD34D]',
                  chip: 'bg-[#FEF3C7] text-[#B87110]',
                  item: horizons.monthly,
              },
              {
                  key: 'yearly',
                  icon: CalendarRange,
                  title: 'Tahunan (365H)',
                  sub: 'Run-rate 365 hari',
                  bar: 'from-[#6366F1] to-[#818CF8]',
                  chip: 'bg-[#EEF2FF] text-[#4F46E5]',
                  item: horizons.yearly,
              },
          ]
        : [];

    const visibleHorizons =
        selectedHorizon && selectedHorizon !== 'all'
            ? horizonCards.filter((h) => h.key === selectedHorizon)
            : horizonCards;

    return (
        <div className="space-y-8">
            {/* 01. EXECUTIVE SUMMARY */}
            <section id="sec-summary" className="scroll-mt-24">
                <SectionHeading
                    num="01"
                    title="Ringkasan Eksekutif"
                    desc={`Snapshot indikator utama untuk cakupan ${scopeLabel} pada periode ${periodDays} hari terakhir.`}
                    right={
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#E2E8F0] text-[11.5px] font-bold text-slate-600 shadow-2xs">
                            <Sparkles className="w-3.5 h-3.5 text-[#D98A1C]" />
                            {isBranchScoped && kpis.global_asset_value > 0
                                ? `Porsi aset ${branchSharePct}% dari global`
                                : `Total ${kpis.total_branches ?? 0} cabang aktif`}
                        </span>
                    }
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    {/* KPI 1: Total Omzet */}
                    <div className="group oi-card overflow-hidden flex flex-col justify-between transition-all duration-300 ease-out hover:-translate-y-1 hover:border-[#10B981]/60 hover:shadow-lg hover:shadow-[#10B981]/10">
                        <div className="h-1.5 w-full bg-gradient-to-r from-[#10B981] to-[#34D399]" />
                        <div className="p-5 flex-1 flex flex-col justify-between">
                            <div className="flex items-start justify-between gap-2">
                                <span className="text-[12px] font-bold text-slate-500">
                                    Total Omzet ({periodDays}H)
                                </span>
                                <div className="w-12 h-12 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-0.5 flex items-center justify-center shrink-0 group-hover:scale-110 group-hover:-rotate-3 transition-transform">
                                    <img
                                        src="/assets/mascot/oi-28-kpi-omzet.svg"
                                        alt="Maskot Total Omzet"
                                        width={44}
                                        height={44}
                                        loading="lazy"
                                        decoding="async"
                                        className="w-11 h-11 object-contain"
                                    />
                                </div>
                            </div>
                            <div className="mt-2.5 text-[22px] font-extrabold text-[#121A26] tabular-nums tracking-tight">
                                {formatRp(kpis.total_revenue)}
                            </div>
                            <div className="mt-2.5 min-h-[20px]">
                                {growthPct !== null ? (
                                    <span
                                        className={`inline-flex items-center gap-1 text-[12px] font-bold tabular-nums ${
                                            growthPct >= 0 ? 'text-[#059669]' : 'text-[#DC2626]'
                                        }`}
                                    >
                                        {growthPct >= 0 ? (
                                            <TrendingUp className="w-3.5 h-3.5" />
                                        ) : (
                                            <TrendingDown className="w-3.5 h-3.5" />
                                        )}
                                        {growthPct >= 0 ? '+' : ''}
                                        {growthPct}% vs periode lalu
                                    </span>
                                ) : (
                                    <span className="text-[12px] text-slate-400">Periode berjalan</span>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* KPI 2: Nilai Aset Stok */}
                    <div className="group oi-card overflow-hidden flex flex-col justify-between transition-all duration-300 ease-out hover:-translate-y-1 hover:border-[#D98A1C]/60 hover:shadow-lg hover:shadow-[#D98A1C]/10">
                        <div className="h-1.5 w-full bg-gradient-to-r from-[#D98A1C] to-[#FCD34D]" />
                        <div className="p-5 flex-1 flex flex-col justify-between">
                            <div className="flex items-start justify-between gap-2">
                                <span className="text-[12px] font-bold text-slate-500">
                                    Nilai Aset Stok
                                </span>
                                <div className="w-12 h-12 rounded-2xl bg-[#FEF3C7] border border-[#FDE68A] p-0.5 flex items-center justify-center shrink-0 group-hover:scale-110 group-hover:rotate-3 transition-transform">
                                    <img
                                        src="/assets/mascot/oi-51-rep-asset-vault.svg"
                                        alt="Maskot Nilai Aset Stok"
                                        width={44}
                                        height={44}
                                        loading="lazy"
                                        decoding="async"
                                        className="w-11 h-11 object-contain"
                                    />
                                </div>
                            </div>
                            <div className="mt-2.5 text-[22px] font-extrabold text-[#121A26] tabular-nums tracking-tight">
                                {formatRp(kpis.inventory_asset_value)}
                            </div>
                            <div className="mt-2.5 text-[12px] font-medium text-slate-500 tabular-nums truncate">
                                {formatNumber(kpis.total_stock_units)} unit · {scopeLabel}
                            </div>
                        </div>
                    </div>

                    {/* KPI 3: Produk Terlaris */}
                    <div className="group oi-card overflow-hidden flex flex-col justify-between transition-all duration-300 ease-out hover:-translate-y-1 hover:border-[#121A26]/45 hover:shadow-lg hover:shadow-[#121A26]/10">
                        <div className="h-1.5 w-full bg-gradient-to-r from-[#121A26] via-[#1E2E42] to-[#38BDF8]" />
                        <div className="p-5 flex-1 flex flex-col justify-between">
                            <div className="flex items-start justify-between gap-2">
                                <span className="text-[12px] font-bold text-slate-500">
                                    Produk Terlaris #1
                                </span>
                                <div className="w-12 h-12 rounded-2xl bg-[#FFFBEB] border border-[#F5D099] p-0.5 flex items-center justify-center shrink-0 group-hover:scale-110 group-hover:-rotate-3 transition-transform">
                                    <img
                                        src="/assets/mascot/oi-25-champion-trophy.svg"
                                        alt="Maskot Produk Terlaris"
                                        width={44}
                                        height={44}
                                        loading="lazy"
                                        decoding="async"
                                        className="w-11 h-11 object-contain"
                                    />
                                </div>
                            </div>
                            <div
                                className="mt-2.5 text-[20px] font-extrabold text-[#121A26] leading-snug truncate"
                                title={bestSeller?.name || 'Belum ada penjualan'}
                            >
                                {bestSeller ? bestSeller.name : 'Belum ada data'}
                            </div>
                            <div className="mt-2.5 text-[12px] font-medium text-slate-500 tabular-nums truncate">
                                {bestSeller
                                    ? `${formatNumber(bestSeller.total_qty)} ${bestSeller.unit} · ${bestSeller.top_branch_name || scopeLabel}`
                                    : 'Menunggu transaksi selesai'}
                            </div>
                        </div>
                    </div>

                    {/* KPI 4: Kesehatan Stok */}
                    <div className="group oi-card overflow-hidden flex flex-col justify-between transition-all duration-300 ease-out hover:-translate-y-1 hover:border-[#10B981]/60 hover:shadow-lg hover:shadow-[#10B981]/10">
                        <div className="h-1.5 w-full bg-gradient-to-r from-[#10B981] via-[#34D399] to-[#0EA5E9]" />
                        <div className="p-5 flex-1 flex flex-col justify-between">
                            <div className="flex items-start justify-between gap-2">
                                <span className="text-[12px] font-bold text-slate-500">
                                    Kesehatan Stok
                                </span>
                                <div className="w-12 h-12 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-0.5 flex items-center justify-center shrink-0 group-hover:scale-110 group-hover:rotate-3 transition-transform">
                                    <img
                                        src="/assets/mascot/oi-42-kpi-safe.svg"
                                        alt="Maskot Kesehatan Stok"
                                        width={44}
                                        height={44}
                                        loading="lazy"
                                        decoding="async"
                                        className="w-11 h-11 object-contain"
                                    />
                                </div>
                            </div>
                            <div className="mt-2.5 text-[22px] font-extrabold text-[#121A26] tabular-nums tracking-tight">
                                {health?.safe_pct ?? 0}%{' '}
                                <span className="text-[13px] font-semibold text-slate-400">aman</span>
                            </div>
                            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11.5px] font-bold tabular-nums">
                                <span className="text-[#059669]">{health?.safe_count ?? 0} aman</span>
                                <span className="text-slate-300">·</span>
                                <span className="text-[#B87110]">{health?.low_count ?? 0} menipis</span>
                                <span className="text-slate-300">·</span>
                                <span className="text-[#DC2626]">{health?.empty_count ?? 0} habis</span>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* 02. REVENUE & FORECAST CHARTS */}
            <section id="sec-charts" className="scroll-mt-24">
                <SectionHeading
                    num="02"
                    title="Analitik Omzet & Tren Prediksi"
                    desc="Perbandingan omzet antar cabang (aktual) dan proyeksi kebutuhan 4 minggu ke depan (estimasi AI)."
                />
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                    {/* Omzet Antar Cabang */}
                    <div className="oi-card overflow-hidden xl:col-span-6">
                        <div className="h-1 w-full bg-gradient-to-r from-[#1E2E42] via-[#0EA5E9] to-[#F59E0B]" />
                        <div className="p-5 sm:p-6">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 mb-2 border-b border-[#F1F5F9]">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-12 h-12 rounded-2xl bg-[#F0F9FF] border border-[#BAE6FD] p-0.5 flex items-center justify-center shrink-0 oi-mascot-perch">
                                        <img
                                            src="/assets/mascot/oi-20-chart-revenue.svg"
                                            alt="Maskot Omzet Antar Cabang"
                                            width={44}
                                            height={44}
                                            loading="lazy"
                                            decoding="async"
                                            className="w-11 h-11 object-contain"
                                        />
                                    </div>
                                    <div className="min-w-0">
                                        <h3 className="text-[15.5px] font-extrabold text-[#121A26]">
                                            Omzet Antar Cabang
                                        </h3>
                                        <p className="text-[12px] text-slate-500 mt-0.5">
                                            {isBranchScoped
                                                ? `Membandingkan ${scopeLabel} vs 2 cabang omzet tertinggi`
                                                : 'Perbandingan mingguan 3 cabang utama'}
                                        </p>
                                    </div>
                                </div>
                                <span className="self-start sm:self-auto px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#F0F9FF] text-[#0369A1] border border-[#BAE6FD] shrink-0">
                                    Data Aktual
                                </span>
                            </div>
                            <BranchRevenueChart branchRevenue={overview?.branch_revenue} />
                        </div>
                    </div>

                    {/* Prediksi Permintaan 4 Minggu */}
                    <div className="oi-card overflow-hidden xl:col-span-6">
                        <div className="h-1 w-full oi-forecast-ribbon" />
                        <div className="p-5 sm:p-6">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 mb-2 border-b border-[#F1F5F9]">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-12 h-12 rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] p-0.5 flex items-center justify-center shrink-0 oi-mascot-perch">
                                        <img
                                            src="/assets/mascot/oi-21-chart-forecast.svg"
                                            alt="Maskot Prediksi Permintaan"
                                            width={44}
                                            height={44}
                                            loading="lazy"
                                            decoding="async"
                                            className="w-11 h-11 object-contain"
                                        />
                                    </div>
                                    <div className="min-w-0">
                                        <h3 className="text-[15.5px] font-extrabold text-[#121A26]">
                                            Prediksi Permintaan 4 Minggu
                                        </h3>
                                        <p className="text-[12px] text-slate-500 mt-0.5">
                                            Aktual (M1–M4) vs Estimasi AI (M5–M8)
                                        </p>
                                    </div>
                                </div>
                                <span
                                    className={`self-start sm:self-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${
                                        (forecast?.w5_delta_pct ?? 0) >= 0
                                            ? 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]'
                                            : 'bg-[#FDF3E3] text-[#8A5308] border border-[#F5D099]'
                                    }`}
                                >
                                    {(forecast?.w5_delta_pct ?? 0) >= 0 ? (
                                        <TrendingUp className="w-3 h-3" />
                                    ) : (
                                        <TrendingDown className="w-3 h-3" />
                                    )}
                                    M5: {(forecast?.w5_delta_pct ?? 0) >= 0 ? '+' : ''}
                                    {forecast?.w5_delta_pct ?? 0}%
                                </span>
                            </div>
                            <DemandForecastChart forecast={forecast} />
                        </div>
                    </div>
                </div>
            </section>

            {/* 03. STOCK FORECAST MULTI-HORIZON */}
            {visibleHorizons.length > 0 && (
                <section
                    id="report-horizon-section"
                    className={`scroll-mt-24 rounded-2xl transition-all duration-500 ease-out motion-reduce:transition-none ${
                        highlightHorizon
                            ? 'ring-2 ring-offset-8 ring-offset-[#F4F6F9] ring-[#D98A1C]/65 bg-[#FDF3E3]/35 shadow-md shadow-[#D98A1C]/10 p-1'
                            : 'ring-0 bg-transparent'
                    }`}
                >
                    <SectionHeading
                        num="03"
                        title="Proyeksi Kebutuhan Multi-Horizon"
                        desc={`Metode: ${forecast?.method || 'Moving Average 4 Minggu Kalender Penuh'} dengan rentang konservatif ±10%.`}
                        right={
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FDF3E3] border border-[#F5D099] text-[#8A5308] text-[11px] font-bold">
                                Angka Estimasi · Bukan Transaksi Aktual
                            </span>
                        }
                    />
                    <div
                        className={`grid gap-4 ${
                            visibleHorizons.length === 1
                                ? 'grid-cols-1 max-w-md'
                                : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
                        }`}
                    >
                        {visibleHorizons.map(({ key, icon: Icon, title, sub, bar, chip, item }) => (
                            <div
                                key={key}
                                className="group rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden hover:border-[#D98A1C]/60 hover:-translate-y-1 hover:shadow-md transition-all duration-200"
                            >
                                <div className={`h-1.5 w-full bg-gradient-to-r ${bar}`} />
                                <div className="p-5">
                                    <div className="flex items-center justify-between gap-2">
                                        <div>
                                            <div className="text-[13.5px] font-extrabold text-[#121A26]">{title}</div>
                                            <div className="text-[11px] text-slate-400">{sub}</div>
                                        </div>
                                        <span className={`w-9 h-9 rounded-xl ${chip} flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform`}>
                                            <Icon className="w-4 h-4" />
                                        </span>
                                    </div>
                                    <div className="mt-3 text-[20px] font-extrabold text-[#121A26] tabular-nums">
                                        {formatRp(item?.estimated_revenue)}
                                    </div>
                                    <div className="mt-1 text-[12px] font-semibold text-slate-600 tabular-nums">
                                        ± {formatNumber(item?.estimated_qty)} unit
                                    </div>
                                    <div className="mt-3 pt-2.5 border-t border-[#F1F5F9] text-[11px] text-slate-500 tabular-nums">
                                        Rentang: {formatRpCompact(item?.lower_revenue)} – {formatRpCompact(item?.upper_revenue)}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>
            )}

            {/* 04. STOCK COMPOSITION & ASSET DISTRIBUTION */}
            {(health || assetByBranch.length > 0) && (
                <section id="sec-distribution" className="scroll-mt-24">
                    <SectionHeading
                        num="04"
                        title="Komposisi Stok & Distribusi Aset Cabang"
                        desc="Proporsi kesehatan inventori per kategori serta sebaran nilai aset stok antar cabang."
                    />
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                        {/* Kesehatan Stok & Kategori */}
                        <div className="oi-card overflow-hidden xl:col-span-5 flex flex-col">
                            <div className="h-1 w-full bg-gradient-to-r from-[#10B981] via-[#34D399] to-[#0EA5E9]" />
                            <div className="p-5 sm:p-6 space-y-5 flex-1">
                                <div className="flex items-center gap-3 pb-3 border-b border-[#F1F5F9]">
                                    <div className="w-12 h-12 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-0.5 flex items-center justify-center shrink-0 oi-mascot-perch">
                                        <img
                                            src="/assets/mascot/oi-53-rep-stock-health.svg"
                                            alt="Maskot Kesehatan Stok"
                                            width={44}
                                            height={44}
                                            loading="lazy"
                                            decoding="async"
                                            className="w-11 h-11 object-contain"
                                        />
                                    </div>
                                    <div className="min-w-0">
                                        <h3 className="text-[15.5px] font-extrabold text-[#121A26] truncate">
                                            Kesehatan Stok ({scopeLabel})
                                        </h3>
                                        <p className="text-[12px] text-slate-500">
                                            Total {health?.total_items ?? 0} pasangan SKU / cabang
                                        </p>
                                    </div>
                                </div>

                                {health && (
                                    <>
                                        <StockHealthDoughnutChart health={health} />
                                        <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
                                            <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0]/70 py-2.5 px-2">
                                                <div className="text-[15.5px] font-extrabold text-[#065F46]">
                                                    {health.safe_count}
                                                </div>
                                                <div className="text-[10.5px] font-bold text-[#059669]">
                                                    Aman ({health.safe_pct}%)
                                                </div>
                                            </div>
                                            <div className="rounded-xl bg-[#FDF3E3] border border-[#F5D099]/70 py-2.5 px-2">
                                                <div className="text-[15.5px] font-extrabold text-[#8A5308]">
                                                    {health.low_count}
                                                </div>
                                                <div className="text-[10.5px] font-bold text-[#B87110]">
                                                    Menipis ({health.low_pct}%)
                                                </div>
                                            </div>
                                            <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA]/70 py-2.5 px-2">
                                                <div className="text-[15.5px] font-extrabold text-[#991B1B]">
                                                    {health.empty_count}
                                                </div>
                                                <div className="text-[10.5px] font-bold text-[#DC2626]">
                                                    Habis ({health.empty_pct}%)
                                                </div>
                                            </div>
                                        </div>
                                    </>
                                )}
                                {byCategory.length > 0 && (
                                    <div className="pt-4 border-t border-[#F1F5F9] space-y-2.5">
                                        <div className="text-[12px] font-extrabold text-[#121A26]">
                                            Nilai Aset per Kategori
                                        </div>
                                        {byCategory.map((cat, idx) => (
                                            <div key={cat.category} className="text-[12px]">
                                                <div className="flex justify-between gap-2 mb-1 tabular-nums">
                                                    <span className="font-semibold text-slate-700">
                                                        {cat.category} ({cat.sku_count} SKU)
                                                    </span>
                                                    <span className="font-bold text-[#121A26]">
                                                        {formatRpCompact(cat.asset_value)} · {cat.share_pct}%
                                                    </span>
                                                </div>
                                                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                                                    <div
                                                        className={`h-full rounded-full ${
                                                            idx === 0
                                                                ? 'bg-gradient-to-r from-[#F59E0B] to-[#FBBF24]'
                                                                : idx === 1
                                                                    ? 'bg-gradient-to-r from-[#0EA5E9] to-[#38BDF8]'
                                                                    : 'bg-gradient-to-r from-[#10B981] to-[#34D399]'
                                                        }`}
                                                        style={{ width: `${Math.min(100, cat.share_pct)}%` }}
                                                    />
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Distribusi Aset Antar Cabang */}
                        <div className="oi-card overflow-hidden xl:col-span-7 flex flex-col">
                            <div className="h-1 w-full bg-gradient-to-r from-[#0EA5E9] via-[#6366F1] to-[#F59E0B]" />
                            <div className="p-5 sm:p-6 flex-1">
                                <div className="flex items-center gap-3 pb-3 mb-3 border-b border-[#F1F5F9]">
                                    <div className="w-12 h-12 rounded-2xl bg-[#F0F9FF] border border-[#BAE6FD] p-0.5 flex items-center justify-center shrink-0 oi-mascot-perch">
                                        <img
                                            src="/assets/mascot/oi-54-rep-branch-dist.svg"
                                            alt="Maskot Distribusi Aset Cabang"
                                            width={44}
                                            height={44}
                                            loading="lazy"
                                            decoding="async"
                                            className="w-11 h-11 object-contain"
                                        />
                                    </div>
                                    <div className="min-w-0">
                                        <h3 className="text-[15.5px] font-extrabold text-[#121A26]">
                                            Distribusi Aset Antar Cabang
                                        </h3>
                                        <p className="text-[12px] text-slate-500">
                                            {isBranchScoped
                                                ? `Sorotan Amber = ${scopeLabel} · total global ${formatRp(kpis.global_asset_value)}`
                                                : `Sebaran nilai aset stok seluruh cabang (total ${formatRp(kpis.global_asset_value ?? kpis.inventory_asset_value)})`}
                                        </p>
                                    </div>
                                </div>
                                {assetByBranch.length > 0 ? (
                                    <>
                                        <BranchAssetBarChart branches={assetByBranch} />
                                        <div className="overflow-x-auto mt-4">
                                            <table className="w-full text-left text-[12.5px]">
                                                <thead className="border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                                    <tr>
                                                        <th className="py-2 pr-3">Cabang</th>
                                                        <th className="py-2 pr-3">Wilayah</th>
                                                        <th className="py-2 pr-3 text-right">Unit</th>
                                                        <th className="py-2 pr-3 text-right">Nilai Aset</th>
                                                        <th className="py-2 text-right">Porsi</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-100 tabular-nums">
                                                    {assetByBranch.map((b) => (
                                                        <tr
                                                            key={b.id}
                                                            className={b.is_selected ? 'bg-[#FDF3E3]/70' : 'hover:bg-[#F8FAFC]'}
                                                        >
                                                            <td className="py-2.5 pr-3 font-semibold text-[#121A26]">
                                                                {b.branch_name}
                                                                {b.is_selected && (
                                                                    <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-[#F59E0B] text-[#121A26] font-extrabold">
                                                                        Dipilih
                                                                    </span>
                                                                )}
                                                            </td>
                                                            <td className="py-2.5 pr-3 text-slate-500">{b.region}</td>
                                                            <td className="py-2.5 pr-3 text-right text-slate-700">
                                                                {formatNumber(b.total_units)}
                                                            </td>
                                                            <td className="py-2.5 pr-3 text-right font-bold text-[#121A26]">
                                                                {formatRp(b.asset_value)}
                                                            </td>
                                                            <td className="py-2.5 text-right font-bold text-[#0369A1]">
                                                                {b.share_pct ?? 0}%
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </>
                                ) : (
                                    <p className="text-[13px] text-slate-500 py-8 text-center">
                                        Data distribusi aset cabang belum tersedia.
                                    </p>
                                )}
                            </div>
                        </div>
                    </div>
                </section>
            )}

            {/* 05. TOP PRODUCTS & ASSET VALUATION */}
            <section id="sec-ranking" className="scroll-mt-24">
                <SectionHeading
                    num="05"
                    title="Produk Terlaris & Nilai Aset Terbesar"
                    desc={`Ranking performa produk berdasarkan volume penjualan dan nilai inventori untuk ${scopeLabel}.`}
                />
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                    {/* Top 5 Produk Terlaris */}
                    <div className="oi-card overflow-hidden xl:col-span-6">
                        <div className="h-1 w-full bg-gradient-to-r from-[#F59E0B] to-[#FCD34D]" />
                        <div className="p-5 sm:p-6 overflow-x-auto">
                            <div className="flex items-center gap-3 pb-3 mb-3 border-b border-[#F1F5F9]">
                                <div className="w-12 h-12 rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] p-0.5 flex items-center justify-center shrink-0 oi-mascot-perch">
                                    <img
                                        src="/assets/mascot/oi-55-rep-top-seller.svg"
                                        alt="Maskot Top 5 Produk Terlaris"
                                        width={44}
                                        height={44}
                                        loading="lazy"
                                        decoding="async"
                                        className="w-11 h-11 object-contain"
                                    />
                                </div>
                                <div>
                                    <h3 className="text-[15.5px] font-extrabold text-[#121A26]">
                                        Top 5 Produk Terlaris
                                    </h3>
                                    <p className="text-[12px] text-slate-500">
                                        Volume terjual, nominal omzet, dan cabang paling laris
                                    </p>
                                </div>
                            </div>
                            <table className="w-full text-left text-[13px]">
                                <thead className="border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                    <tr>
                                        <th className="py-2 pr-3">Produk</th>
                                        <th className="py-2 pr-3">Cabang</th>
                                        <th className="py-2 pr-3 text-right">Jumlah</th>
                                        <th className="py-2 text-right">Penjualan</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 tabular-nums">
                                    {topProducts.length > 0 ? (
                                        topProducts.map((p, idx) => (
                                            <tr key={p.id} className="hover:bg-[#F8FAFC]">
                                                <td className="py-2.5 pr-3">
                                                    <div className="font-bold text-[#121A26] flex items-center gap-1.5">
                                                        <span
                                                            className={`w-5 h-5 rounded-md text-[10.5px] font-extrabold inline-flex items-center justify-center shrink-0 ${
                                                                idx === 0
                                                                    ? 'bg-[#F59E0B] text-[#121A26]'
                                                                    : 'bg-slate-100 text-slate-600'
                                                            }`}
                                                        >
                                                            {idx + 1}
                                                        </span>
                                                        <span>{p.name}</span>
                                                    </div>
                                                    <div className="mt-1.5 ml-6.5 h-1.5 w-24 rounded-full bg-slate-100 overflow-hidden">
                                                        <div
                                                            className="h-full rounded-full"
                                                            style={{
                                                                width: `${p.share_pct}%`,
                                                                backgroundColor: idx === 0 ? '#F59E0B' : '#0EA5E9',
                                                            }}
                                                        />
                                                    </div>
                                                </td>
                                                <td className="py-2.5 pr-3 text-slate-600 text-[12px]">
                                                    {p.top_branch_name || scopeLabel}
                                                </td>
                                                <td className="py-2.5 pr-3 text-right text-slate-700 whitespace-nowrap">
                                                    {formatNumber(p.total_qty)} {p.unit}
                                                </td>
                                                <td className="py-2.5 text-right font-extrabold text-[#121A26] whitespace-nowrap">
                                                    {formatRp(p.total_sales)}
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td colSpan={4} className="py-8 text-center text-slate-500">
                                                Belum ada transaksi selesai pada cakupan ini.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Top 5 Nilai Aset Produk */}
                    <div className="oi-card overflow-hidden xl:col-span-6">
                        <div className="h-1 w-full bg-gradient-to-r from-[#10B981] to-[#0EA5E9]" />
                        <div className="p-5 sm:p-6 overflow-x-auto">
                            <div className="flex items-center gap-3 pb-3 mb-3 border-b border-[#F1F5F9]">
                                <div className="w-12 h-12 rounded-2xl bg-[#FEFCE8] border border-[#FEF08A] p-0.5 flex items-center justify-center shrink-0 oi-mascot-perch">
                                    <img
                                        src="/assets/mascot/oi-56-rep-top-asset.svg"
                                        alt="Maskot Top 5 Nilai Aset Produk"
                                        width={44}
                                        height={44}
                                        loading="lazy"
                                        decoding="async"
                                        className="w-11 h-11 object-contain"
                                    />
                                </div>
                                <div>
                                    <h3 className="text-[15.5px] font-extrabold text-[#121A26]">
                                        Top 5 Nilai Aset Produk
                                    </h3>
                                    <p className="text-[12px] text-slate-500">
                                        Produk dengan nilai stok terbesar (kuantitas × harga satuan)
                                    </p>
                                </div>
                            </div>
                            <table className="w-full text-left text-[13px]">
                                <thead className="border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                    <tr>
                                        <th className="py-2 pr-3">Produk</th>
                                        <th className="py-2 pr-3 text-right">Stok</th>
                                        <th className="py-2 pr-3 text-right">Nilai Aset</th>
                                        <th className="py-2 text-right">Porsi</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 tabular-nums">
                                    {topAssetProducts.length > 0 ? (
                                        topAssetProducts.map((a) => (
                                            <tr key={a.id} className="hover:bg-[#F8FAFC]">
                                                <td className="py-2.5 pr-3">
                                                    <div className="font-bold text-[#121A26]">
                                                        {a.product_name}
                                                    </div>
                                                    <div className="text-[11px] text-slate-400">
                                                        {formatRpCompact(a.unit_price)} / {a.unit}
                                                    </div>
                                                </td>
                                                <td className="py-2.5 pr-3 text-right text-slate-700 whitespace-nowrap">
                                                    {formatNumber(a.total_qty)} {a.unit}
                                                </td>
                                                <td className="py-2.5 pr-3 text-right font-extrabold text-[#121A26] whitespace-nowrap">
                                                    {formatRp(a.asset_value)}
                                                </td>
                                                <td className="py-2.5 text-right font-extrabold text-[#B87110]">
                                                    {a.share_pct ?? 0}%
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td colSpan={4} className="py-8 text-center text-slate-500">
                                                Belum ada data aset stok.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            </section>

            {/* 06. STOCK STATUS & RESTOCK */}
            <section id="sec-restock" className="scroll-mt-24">
                <SectionHeading
                    num="06"
                    title="Status Stok & Rekomendasi Restock"
                    desc={`Prioritas barang menipis, habis, atau sudah memiliki draf restock untuk ${scopeLabel}.`}
                    mascot="/assets/mascot/oi-26-alert-patrol.svg"
                    mascotAlt="Maskot Patroli Restock"
                    right={
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-[11px] font-bold">
                            {stockStatus.length} item dipantau
                        </span>
                    }
                />
                <div className="oi-card overflow-hidden">
                    {/* Desktop Table */}
                    <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-left text-[13px]">
                            <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                <tr>
                                    <th className="py-3 px-4">Cabang</th>
                                    <th className="py-3 px-4">Produk</th>
                                    <th className="py-3 px-4 text-right">Stok / Min.</th>
                                    <th className="py-3 px-4 text-right">Saran Restock</th>
                                    <th className="py-3 px-4">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 tabular-nums">
                                {stockStatus.length > 0 ? (
                                    stockStatus.map((s) => (
                                        <tr key={s.id} className="hover:bg-[#F8FAFC]">
                                            <td className="py-3 px-4 font-bold text-[#121A26]">
                                                {s.branch_name}
                                                <div className="text-[11px] font-normal text-slate-400">
                                                    {s.region}
                                                </div>
                                            </td>
                                            <td className="py-3 px-4 text-slate-700 font-semibold">
                                                {s.product_name}
                                            </td>
                                            <td className="py-3 px-4 text-right whitespace-nowrap">
                                                <span className="font-bold text-[#121A26]">{formatNumber(s.quantity)}</span> / {formatNumber(s.min_stock_threshold)} {s.unit}
                                            </td>
                                            <td className="py-3 px-4 text-right font-extrabold text-[#059669] whitespace-nowrap">
                                                {s.recommended_restock > 0
                                                    ? `+${formatNumber(s.recommended_restock)} ${s.unit}`
                                                    : '—'}
                                            </td>
                                            <td className="py-3 px-4">
                                                {s.status === 'safe' ? (
                                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]">
                                                        Aman
                                                    </span>
                                                ) : s.status === 'draft_created' ? (
                                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FDF3E3] text-[#8A5308] border border-[#F5D099]">
                                                        Draf Dibuat
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]">
                                                        Perlu Aksi
                                                    </span>
                                                )}
                                            </td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan={5} className="py-10 text-center text-slate-500">
                                            Semua stok pada cakupan ini dalam kondisi aman.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Mobile Cards */}
                    <div className="md:hidden divide-y divide-slate-100">
                        {stockStatus.length > 0 ? (
                            stockStatus.map((s) => (
                                <article key={s.id} className="p-4 space-y-2 tabular-nums">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <div className="font-bold text-[13.5px] text-[#121A26] truncate">
                                                {s.product_name}
                                            </div>
                                            <div className="text-[11.5px] text-slate-500">
                                                {s.branch_name} · {s.region}
                                            </div>
                                        </div>
                                        {s.status === 'safe' ? (
                                            <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] shrink-0">
                                                Aman
                                            </span>
                                        ) : s.status === 'draft_created' ? (
                                            <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-[#FDF3E3] text-[#8A5308] border border-[#F5D099] shrink-0">
                                                Draf Dibuat
                                            </span>
                                        ) : (
                                            <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] shrink-0">
                                                Perlu Aksi
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex items-center justify-between text-[12px] pt-1 border-t border-slate-100">
                                        <span className="text-slate-600">
                                            Stok: <strong className="text-[#121A26]">{formatNumber(s.quantity)}</strong> / {formatNumber(s.min_stock_threshold)} {s.unit}
                                        </span>
                                        <span className="font-extrabold text-[#059669]">
                                            {s.recommended_restock > 0
                                                ? `Saran +${formatNumber(s.recommended_restock)} ${s.unit}`
                                                : 'Aman'}
                                        </span>
                                    </div>
                                </article>
                            ))
                        ) : (
                            <div className="py-8 px-4 text-center text-[13px] text-slate-500">
                                Semua stok pada cakupan ini dalam kondisi aman.
                            </div>
                        )}
                    </div>
                </div>
            </section>
        </div>
    );
}
