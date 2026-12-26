import { useRef, useState } from 'react';
import { Head, Link } from '@inertiajs/react';
import { Toaster, toast } from 'sonner';
import {
    ArrowLeft,
    CalendarDays,
    Clock,
    Copy,
    FileDown,
    FileSpreadsheet,
    Printer,
    ShieldCheck,
    Sparkles,
} from 'lucide-react';
import BrandLogo from '../../Components/BrandLogo';
import ReportBody from '../../Components/ReportBody';
import { formatDateTime, formatRpCompact } from '../../lib/format';

const SECTION_LINKS = [
    { id: 'sec-summary', label: '01 Ringkasan' },
    { id: 'sec-charts', label: '02 Grafik' },
    { id: 'report-horizon-section', label: '03 Multi-Horizon' },
    { id: 'sec-distribution', label: '04 Distribusi' },
    { id: 'sec-ranking', label: '05 Top Produk' },
    { id: 'sec-restock', label: '06 Restock' },
];

const HORIZON_TABS = [
    { key: 'all', label: 'Semua' },
    { key: 'daily', label: 'Harian' },
    { key: 'weekly', label: 'Mingguan' },
    { key: 'monthly', label: 'Bulanan' },
    { key: 'yearly', label: 'Tahunan' },
];

const SEAL_CHEERS = [
    'Dokumen arsip ini tervalidasi & terkunci sesuai waktu pembuatan!',
    'Klik tombol PDF atau CSV di atas untuk simpan laporan resmi!',
    'Kamu bisa lompat cepat antar bagian lewat menu pintas di bawah!',
];

export default function PrivateView({ report, token, pdfUrl, csvUrl, backUrl, branding }) {
    const resolvedPdfUrl = pdfUrl || (token ? `/reports/${token}/pdf` : '#');
    const resolvedCsvUrl = csvUrl || (token ? `/reports/${token}/csv` : '#');
    const data = report?.data ?? {};
    const kpis = data?.kpis ?? {};
    const health = data?.stock_composition?.health ?? null;
    const appName = branding?.app_name || 'Oi AI';
    const isExpired = report?.expires_at && new Date(report.expires_at) < new Date();

    const [selectedHorizon, setSelectedHorizon] = useState('all');
    const [cheering, setCheering] = useState(false);
    const [cheerText, setCheerText] = useState('');
    const cheerIdxRef = useRef(0);
    const cheerTimerRef = useRef(null);

    const handleSealCheer = () => {
        const msg = SEAL_CHEERS[cheerIdxRef.current % SEAL_CHEERS.length];
        cheerIdxRef.current += 1;
        setCheerText(msg);
        setCheering(false);
        requestAnimationFrame(() => setCheering(true));
        if (cheerTimerRef.current) window.clearTimeout(cheerTimerRef.current);
        cheerTimerRef.current = window.setTimeout(() => {
            setCheering(false);
            setCheerText('');
        }, 3200);
    };

    const handleCopyCurrentLink = async () => {
        try {
            await navigator.clipboard.writeText(window.location.href);
            toast.success('Tautan laporan berhasil disalin!');
        } catch {
            toast.error('Gagal menyalin tautan.');
        }
    };

    const jumpToSection = (id) => {
        const el = document.getElementById(id);
        if (!el) return;
        const prefersReduced =
            typeof window !== 'undefined' &&
            window.matchMedia &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        el.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
    };

    return (
        <>
            <Head title={`${report?.title || 'Pusat Laporan Privat'} — ${appName}`} />
            <Toaster position="top-right" richColors closeButton />

            <div className="min-h-screen bg-[#F4F6F9] flex flex-col">
                {/* 1. EXECUTIVE DOCUMENT STICKY HEADER */}
                <header className="sticky top-0 z-30 bg-[#121A26]/95 backdrop-blur-md text-white border-b border-white/10 shadow-md print:hidden">
                    <div className="h-[2.5px] w-full oi-forecast-ribbon" aria-hidden="true" />
                    <div className="max-w-[1320px] mx-auto px-4 sm:px-8 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="flex items-center justify-between gap-3 min-w-0">
                            <div className="flex items-center gap-3 min-w-0">
                                {branding?.logo_url ? (
                                    <div className="flex items-center gap-3 min-w-0">
                                        <img
                                            src={branding.logo_url}
                                            alt={appName}
                                            className="h-9 w-auto max-w-[130px] object-contain rounded-lg bg-white/10 p-1 shrink-0"
                                        />
                                        <div className="leading-tight min-w-0">
                                            <div className="text-[15px] font-extrabold text-white truncate">
                                                {appName}
                                            </div>
                                            <div className="text-[11px] text-slate-300 truncate">
                                                Pusat Laporan &amp; Arsip BI
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <BrandLogo tagline="Pusat Laporan & Arsip BI" />
                                )}
                            </div>

                            {backUrl && (
                                <Link
                                    href={backUrl}
                                    className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-[12px] font-semibold shrink-0"
                                >
                                    <ArrowLeft className="w-3.5 h-3.5" />
                                    Kembali
                                </Link>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <span
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11.5px] font-bold border ${
                                    isExpired
                                        ? 'bg-slate-800/80 border-slate-600 text-slate-200'
                                        : 'bg-[#10B981]/18 border-[#10B981]/35 text-[#6EE7B7]'
                                }`}
                            >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                {isExpired ? 'Snapshot Arsip' : `Aktif s.d. ${formatDateTime(report?.expires_at)}`}
                            </span>

                            {backUrl && (
                                <Link
                                    href={backUrl}
                                    className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-[12px] font-semibold transition"
                                >
                                    <ArrowLeft className="w-3.5 h-3.5" />
                                    Kembali
                                </Link>
                            )}

                            <button
                                type="button"
                                onClick={handleCopyCurrentLink}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-[12px] font-semibold transition cursor-pointer"
                            >
                                <Copy className="w-3.5 h-3.5 text-[#FCD34D]" />
                                <span className="hidden sm:inline">Salin Link</span>
                            </button>

                            <button
                                type="button"
                                onClick={() => window.print()}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-[12px] font-semibold transition cursor-pointer"
                            >
                                <Printer className="w-3.5 h-3.5 text-[#38BDF8]" />
                                <span className="hidden sm:inline">Cetak</span>
                            </button>

                            <a
                                href={resolvedPdfUrl}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 oi-btn-primary text-[12px]"
                            >
                                <FileDown className="w-3.5 h-3.5" />
                                Unduh PDF
                            </a>

                            <a
                                href={resolvedCsvUrl}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-[12px] font-semibold transition"
                            >
                                <FileSpreadsheet className="w-3.5 h-3.5 text-[#34D399]" />
                                CSV
                            </a>
                        </div>
                    </div>
                </header>

                <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
                    {/* 2. REDESIGNED ARCHIVE DOCUMENT HERO WITH BESPOKE SEAL MASCOT */}
                    <section className="oi-enter relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#121A26] via-[#182334] to-[#1E2E42] text-white p-5 sm:p-7 shadow-lg border border-white/10">
                        <img
                            src="/assets/hero-mesh.svg"
                            alt=""
                            aria-hidden="true"
                            className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover opacity-20 mix-blend-screen"
                        />
                        <div
                            className="oi-orb-1 pointer-events-none absolute -top-24 -right-12 w-64 h-64 rounded-full bg-[#F59E0B]/20 blur-3xl"
                            aria-hidden="true"
                        />

                        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                            <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5 min-w-0">
                                {/* Interactive Seal Mascot */}
                                <div className="relative self-start sm:self-center shrink-0">
                                    <button
                                        type="button"
                                        onClick={handleSealCheer}
                                        title="Klik maskot Pusat Laporan Oi!"
                                        className={`w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-gradient-to-br from-[#FEF3C7] via-[#FFFBEB] to-[#ECFDF5] p-1.5 border-2 border-[#FCD34D]/75 shadow-[0_10px_30px_-8px_rgba(245,158,11,0.6)] flex items-center justify-center hover:scale-105 active:scale-95 transition cursor-pointer ${
                                            cheering ? 'oi-nav-cheer' : ''
                                        }`}
                                    >
                                        <img
                                            src="/assets/mascot/oi-58-rep-document-seal.svg"
                                            alt="Maskot Dokumen Resmi Oi AI"
                                            width={88}
                                            height={88}
                                            className="w-full h-full object-contain oi-float"
                                        />
                                    </button>
                                </div>

                                <div className="min-w-0">
                                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F59E0B]/20 border border-[#F59E0B]/40 text-[#FCD34D] text-[10.5px] font-extrabold uppercase tracking-wider mb-2">
                                        <Sparkles className="w-3 h-3" />
                                        Pusat Laporan Bisnis Resmi · Snapshot #{report?.id}
                                    </div>
                                    <h1 className="text-[20px] sm:text-[26px] font-extrabold tracking-tight leading-snug">
                                        {report?.title}
                                    </h1>
                                    <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-slate-300">
                                        <span className="inline-flex items-center gap-1.5">
                                            <CalendarDays className="w-3.5 h-3.5 text-[#FCD34D]" />
                                            Periode {report?.period_start} s.d. {report?.period_end}
                                        </span>
                                        <span>
                                            Cakupan: <strong className="text-white">{data?.scope_label || 'Seluruh Cabang'}</strong>
                                        </span>
                                        {report?.created_at && (
                                            <span className="inline-flex items-center gap-1">
                                                <Clock className="w-3.5 h-3.5 text-[#38BDF8]" />
                                                Dibuat {formatDateTime(report.created_at)}
                                            </span>
                                        )}
                                    </div>
                                    {cheerText && (
                                        <div className="oi-speech-pop mt-3 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#0F172A]/90 text-[#FEF3C7] text-[11.5px] font-semibold border border-[#FCD34D]/45 shadow-md">
                                            <Sparkles className="w-3.5 h-3.5 text-[#FCD34D] shrink-0" />
                                            <span>{cheerText}</span>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Quick Hero Metric Strip */}
                            <div className="grid grid-cols-3 gap-2 sm:gap-2.5 shrink-0 lg:min-w-[340px] tabular-nums">
                                <div className="rounded-2xl bg-white/[0.07] border border-white/10 px-2.5 py-3 sm:p-3">
                                    <div className="text-[10px] sm:text-[10.5px] font-semibold text-slate-300">Omzet</div>
                                    <div className="text-[13px] sm:text-[16px] font-extrabold text-[#34D399] mt-0.5 whitespace-nowrap">
                                        {formatRpCompact(kpis.total_revenue)}
                                    </div>
                                </div>
                                <div className="rounded-2xl bg-white/[0.07] border border-white/10 px-2.5 py-3 sm:p-3">
                                    <div className="text-[10px] sm:text-[10.5px] font-semibold text-slate-300">Aset Stok</div>
                                    <div className="text-[13px] sm:text-[16px] font-extrabold text-[#FCD34D] mt-0.5 whitespace-nowrap">
                                        {formatRpCompact(kpis.inventory_asset_value)}
                                    </div>
                                </div>
                                <div className="rounded-2xl bg-white/[0.07] border border-white/10 px-2.5 py-3 sm:p-3">
                                    <div className="text-[10px] sm:text-[10.5px] font-semibold text-slate-300">Stok Aman</div>
                                    <div className="text-[13px] sm:text-[16px] font-extrabold text-[#38BDF8] mt-0.5 whitespace-nowrap">
                                        {health?.safe_pct ?? 0}%
                                    </div>
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* 3. QUICK SECTION JUMP + HORIZON FILTER BAR */}
                    <section className="oi-card p-3 sm:p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3 print:hidden">
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                            {SECTION_LINKS.map((sec) => (
                                <button
                                    key={sec.id}
                                    type="button"
                                    onClick={() => jumpToSection(sec.id)}
                                    className="px-3 py-1.5 rounded-xl text-[12px] font-bold text-slate-600 bg-[#F4F6F9] hover:bg-[#121A26] hover:text-[#FCD34D] whitespace-nowrap transition cursor-pointer"
                                >
                                    {sec.label}
                                </button>
                            ))}
                        </div>

                        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 border-t xl:border-t-0 pt-2.5 xl:pt-0 border-slate-100">
                            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider pr-1 shrink-0">
                                Horizon:
                            </span>
                            {HORIZON_TABS.map((h) => (
                                <button
                                    key={h.key}
                                    type="button"
                                    onClick={() => setSelectedHorizon(h.key)}
                                    className={`px-2.5 py-1.5 rounded-lg text-[11.5px] font-bold whitespace-nowrap transition cursor-pointer ${
                                        selectedHorizon === h.key
                                            ? 'bg-[#FEF3C7] text-[#92400E] border border-[#F59E0B]/40'
                                            : 'text-slate-500 hover:bg-slate-100 border border-transparent'
                                    }`}
                                >
                                    {h.label}
                                </button>
                            ))}
                        </div>
                    </section>

                    {/* 4. FULL INTERACTIVE REPORT BODY WITH ALL CUSTOM MASCOTS */}
                    <ReportBody overview={data} selectedHorizon={selectedHorizon} />
                </main>

                {/* 5. EXECUTIVE ARCHIVE DOCUMENT FOOTER */}
                <footer className="mt-10 bg-white border-t border-[#E2E8F0] print:hidden">
                    <div className="h-[2px] w-full oi-forecast-ribbon opacity-75" aria-hidden="true" />
                    <div className="max-w-[1320px] mx-auto px-4 sm:px-8 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] p-0.5 flex items-center justify-center shrink-0">
                                <img
                                    src="/assets/mascot/oi-57-rep-archive-vault.svg"
                                    alt=""
                                    width={34}
                                    height={34}
                                    className="w-8 h-8 object-contain"
                                />
                            </div>
                            <div className="text-[12px] text-slate-500 min-w-0">
                                <div className="font-extrabold text-[#121A26]">
                                    Dokumen Pusat Laporan Privat · {appName}
                                </div>
                                <div className="text-[11px] text-slate-400">
                                    Snapshot data terkunci sesuai waktu pembuatan. Angka proyeksi bersifat estimasi.
                                </div>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {backUrl && (
                                <Link
                                    href={backUrl}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-[#121A26] hover:text-[#FCD34D] text-slate-700 text-[12px] font-bold transition"
                                >
                                    <ArrowLeft className="w-3.5 h-3.5" />
                                    Daftar Laporan
                                </Link>
                            )}
                            <a
                                href={resolvedPdfUrl}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FEF3C7] text-[#92400E] border border-[#F59E0B]/40 text-[12px] font-bold hover:bg-[#FDE68A] transition"
                            >
                                <FileDown className="w-3.5 h-3.5" />
                                Unduh PDF
                            </a>
                        </div>
                    </div>
                </footer>
            </div>
        </>
    );
}
