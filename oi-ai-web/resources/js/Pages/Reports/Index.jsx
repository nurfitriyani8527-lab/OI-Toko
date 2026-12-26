import { useEffect, useMemo, useRef, useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { toast } from 'sonner';
import {
    Building2,
    CalendarDays,
    Clock,
    Copy,
    ExternalLink,
    FileDown,
    FileSpreadsheet,
    Link2,
    RefreshCw,
    RotateCcw,
    Search,
    ShieldCheck,
    SlidersHorizontal,
    Sparkles,
    X,
} from 'lucide-react';
import AppLayout from '../../Layouts/AppLayout';
import ReportBody from '../../Components/ReportBody';
import SearchableSelect from '../../Components/SearchableSelect';
import { formatDateTime, formatRpCompact } from '../../lib/format';

const PERIOD_OPTIONS = [
    { value: 7, label: '7 Hari Terakhir' },
    { value: 30, label: '30 Hari Terakhir' },
    { value: 60, label: '60 Hari Terakhir' },
    { value: 90, label: '90 Hari Terakhir' },
];

const HORIZON_OPTIONS = [
    { key: 'all', label: 'Semua Horizon' },
    { key: 'daily', label: 'Harian' },
    { key: 'weekly', label: 'Mingguan' },
    { key: 'monthly', label: 'Bulanan (4M)' },
    { key: 'yearly', label: 'Tahunan' },
];

function formatTimeHMS(date) {
    return date
        .toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false,
        })
        .replace(/\./g, ':');
}

function formatShortDate(raw) {
    if (!raw) return '-';
    const datePart = String(raw).slice(0, 10);
    const match = datePart.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (match) {
        const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
        return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
    }
    return datePart;
}

function ReportSkeleton() {
    return (
        <div className="space-y-7" aria-hidden="true">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="oi-card p-5 space-y-3">
                        <div className="flex items-center justify-between">
                            <div className="oi-skeleton h-3.5 w-24" />
                            <div className="oi-skeleton h-11 w-11 rounded-2xl" />
                        </div>
                        <div className="oi-skeleton h-7 w-36" />
                        <div className="oi-skeleton h-3 w-28" />
                    </div>
                ))}
            </div>
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                {Array.from({ length: 2 }).map((_, i) => (
                    <div key={i} className="oi-card p-6 space-y-4">
                        <div className="flex items-center gap-3">
                            <div className="oi-skeleton w-12 h-12 rounded-2xl" />
                            <div className="space-y-2 flex-1">
                                <div className="oi-skeleton h-4 w-44" />
                                <div className="oi-skeleton h-3 w-56" />
                            </div>
                        </div>
                        <div className="oi-skeleton h-[240px] w-full rounded-xl" />
                    </div>
                ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="oi-card p-5 space-y-3">
                        <div className="oi-skeleton h-4 w-24" />
                        <div className="oi-skeleton h-6 w-32" />
                        <div className="oi-skeleton h-3 w-40" />
                    </div>
                ))}
            </div>
        </div>
    );
}

function ArchiveSkeletonRows() {
    return (
        <div className="p-5 space-y-3" aria-hidden="true">
            {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-center justify-between gap-4 py-2 border-b border-slate-100 last:border-0">
                    <div className="space-y-2 flex-1">
                        <div className="oi-skeleton h-4 w-64 max-w-full" />
                        <div className="oi-skeleton h-3 w-44" />
                    </div>
                    <div className="oi-skeleton h-8 w-28 rounded-lg" />
                </div>
            ))}
        </div>
    );
}

export default function ReportsIndex({
    overview,
    branches = [],
    selectedBranchId,
    selectedDays = 30,
    archiveSearch = '',
    archives,
    generatedLink,
}) {
    const { auth } = usePage().props;
    const isOwner = auth?.user?.role === 'owner';
    const isBranchAdmin = auth?.user?.role === 'branch_admin';

    const [selectedHorizon, setSelectedHorizon] = useState('all');
    const [horizonHighlight, setHorizonHighlight] = useState(false);
    const highlightTimerRef = useRef(null);
    const searchTimerRef = useRef(null);
    const openTimerRef = useRef(null);

    const [loadingFilter, setLoadingFilter] = useState(false);
    const [loadingArchive, setLoadingArchive] = useState(false);
    const [generating, setGenerating] = useState(false);
    const [openingArchive, setOpeningArchive] = useState(null);
    const [refreshing, setRefreshing] = useState(false);
    const [archiveQuery, setArchiveQuery] = useState(archiveSearch || '');
    const [lastUpdated, setLastUpdated] = useState(() => formatTimeHMS(new Date()));

    useEffect(() => {
        setArchiveQuery(archiveSearch || '');
    }, [archiveSearch]);

    useEffect(() => {
        return () => {
            if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
            if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
            if (openTimerRef.current) window.clearTimeout(openTimerRef.current);
        };
    }, []);

    // Persist snapshot preference in localStorage for snappy UX
    useEffect(() => {
        try {
            const key = `oi_reports_pref_v1_${auth?.user?.id || 'guest'}`;
            window.localStorage.setItem(
                key,
                JSON.stringify({
                    branchId: selectedBranchId || null,
                    days: selectedDays,
                    updatedAt: Date.now(),
                })
            );
        } catch {
            // ignore storage quota errors
        }
    }, [auth?.user?.id, selectedBranchId, selectedDays]);

    const handleSelectHorizon = (key) => {
        setSelectedHorizon(key);
        setHorizonHighlight(true);

        if (highlightTimerRef.current) {
            window.clearTimeout(highlightTimerRef.current);
        }
        highlightTimerRef.current = window.setTimeout(() => {
            setHorizonHighlight(false);
        }, 1600);

        window.requestAnimationFrame(() => {
            const target = document.getElementById('report-horizon-section');
            if (!target) return;
            const prefersReduced =
                typeof window !== 'undefined' &&
                window.matchMedia &&
                window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            target.scrollIntoView({
                behavior: prefersReduced ? 'auto' : 'smooth',
                block: 'center',
            });
        });
    };

    const archiveRows = useMemo(() => {
        if (Array.isArray(archives)) return archives;
        return archives?.data ?? [];
    }, [archives]);
    const archiveCurrentPage = Array.isArray(archives) ? 1 : (archives?.current_page ?? 1);
    const archiveLastPage = Array.isArray(archives) ? 1 : (archives?.last_page ?? 1);
    const archiveTotal = Array.isArray(archives) ? archives.length : (archives?.total ?? archiveRows.length);

    const branchOptions = useMemo(
        () =>
            branches.map((b) => ({
                value: b.id,
                label: b.name,
                sublabel: `${b.code} · ${b.region}`,
            })),
        [branches]
    );

    const applyFilter = (nextBranch, nextDays, archivePage = null, nextArchiveSearch = archiveQuery, archiveOnly = false) => {
        const params = {};
        if (nextBranch) params.branch_id = nextBranch;
        if (nextDays) params.days = nextDays;
        if (archivePage) params.archive_page = archivePage;
        if (nextArchiveSearch && nextArchiveSearch.trim() !== '') {
            params.archive_search = nextArchiveSearch.trim();
        }

        if (archiveOnly) {
            setLoadingArchive(true);
        } else {
            setLoadingFilter(true);
        }

        router.get('/reports', params, {
            only: archiveOnly
                ? ['archives', 'archiveSearch']
                : ['overview', 'archives', 'selectedBranchId', 'selectedDays', 'archiveSearch'],
            preserveState: true,
            preserveScroll: true,
            replace: true,
            onSuccess: () => setLastUpdated(formatTimeHMS(new Date())),
            onError: () => toast.error('Gagal memuat laporan untuk filter terpilih.'),
            onFinish: () => {
                setLoadingFilter(false);
                setLoadingArchive(false);
            },
        });
    };

    const handleArchiveSearchChange = (value) => {
        setArchiveQuery(value);
        if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
        searchTimerRef.current = window.setTimeout(() => {
            applyFilter(selectedBranchId, selectedDays, 1, value, true);
        }, 320);
    };

    const handleRefresh = () => {
        if (refreshing || loadingFilter) return;
        setRefreshing(true);
        const params = { fresh: 1 };
        if (selectedBranchId) params.branch_id = selectedBranchId;
        if (selectedDays) params.days = selectedDays;
        if (archiveQuery.trim()) params.archive_search = archiveQuery.trim();

        router.get('/reports', params, {
            only: ['overview', 'archives'],
            preserveScroll: true,
            preserveState: true,
            replace: true,
            onSuccess: () => {
                setLastUpdated(formatTimeHMS(new Date()));
                toast.success('Data laporan diperbarui dari server.');
            },
            onError: () => toast.error('Gagal memperbarui data laporan.'),
            onFinish: () => setRefreshing(false),
        });
    };

    const generatePrivateLink = () => {
        if (generating) return;
        setGenerating(true);
        router.post(
            '/reports/generate',
            {
                branch_id: selectedBranchId || null,
                days: selectedDays || 30,
            },
            {
                preserveScroll: true,
                onError: () => toast.error('Gagal membuat tautan laporan privat.'),
                onFinish: () => setGenerating(false),
            }
        );
    };

    const handleOpenArchiveAnimated = (url, title) => {
        setOpeningArchive({ url, title });
        if (openTimerRef.current) window.clearTimeout(openTimerRef.current);
        openTimerRef.current = window.setTimeout(() => {
            router.visit(url, {
                onFinish: () => setOpeningArchive(null),
            });
        }, 360);
    };

    const copyUrl = async (url) => {
        try {
            await navigator.clipboard.writeText(url);
            toast.success('Tautan laporan privat disalin!');
        } catch {
            toast.error('Gagal menyalin tautan.');
        }
    };

    const hasActiveFilter = Boolean(
        (selectedBranchId && !isBranchAdmin) ||
            Number(selectedDays) !== 30 ||
            selectedHorizon !== 'all' ||
            archiveQuery.trim() !== ''
    );

    return (
        <AppLayout active="reports" breadcrumb="Laporan & Prediksi">
            <Head title="Laporan & Prediksi — Oi AI" />

            <div className="space-y-6 overflow-x-clip">
                {/* 1. EXECUTIVE BI COMMAND HERO WITH BESPOKE MASCOT */}
                <section className="oi-enter relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#121A26] via-[#182334] to-[#1E2E42] text-white p-5 sm:p-6 shadow-md border border-white/[0.08]">
                    <img
                        src="/assets/hero-mesh.svg"
                        alt=""
                        aria-hidden="true"
                        className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover opacity-20 mix-blend-screen"
                    />
                    <div
                        className="oi-orb-1 pointer-events-none absolute -top-20 -right-12 w-60 h-60 rounded-full bg-[#D98A1C]/22 blur-3xl"
                        aria-hidden="true"
                    />
                    <div
                        className="oi-orb-2 pointer-events-none absolute -bottom-24 left-1/3 w-56 h-56 rounded-full bg-[#0EA5E9]/16 blur-3xl"
                        aria-hidden="true"
                    />

                    <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                        <div className="flex items-start sm:items-center gap-4 min-w-0">
                            <div className="relative shrink-0">
                                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-br from-[#FEF3C7] via-[#FDE68A]/90 to-[#BAE6FD]/80 p-1.5 border-2 border-[#FCD34D]/65 shadow-[0_8px_28px_-6px_rgba(245,158,11,0.55)] flex items-center justify-center oi-float">
                                    <img
                                        src="/assets/mascot/oi-50-rep-bi-hero.svg"
                                        alt="Maskot Analitik Bisnis Oi AI"
                                        width={72}
                                        height={72}
                                        className="w-full h-full object-contain"
                                    />
                                </div>
                                <span
                                    className="absolute bottom-0 right-0 w-4 h-4 rounded-full bg-[#10B981] border-2 border-[#121A26] oi-pulse-dot"
                                    aria-hidden="true"
                                />
                            </div>

                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#10B981]/18 border border-[#10B981]/35 text-[#6EE7B7] text-[11px] font-bold">
                                        <Sparkles className="w-3 h-3" />
                                        Real-Time + Cache Instan
                                    </span>
                                    <span className="inline-flex items-center gap-1 text-[11.5px] text-slate-300 tabular-nums">
                                        <Clock className="w-3.5 h-3.5 text-[#FCD34D]" />
                                        Diperbarui {lastUpdated}
                                    </span>
                                </div>
                                <h1 className="text-[22px] sm:text-[26px] font-extrabold tracking-tight leading-tight">
                                    Laporan &amp; <span className="text-[#FCD34D]">Prediksi Bisnis</span>
                                </h1>
                                <p className="text-[12.5px] sm:text-[13.5px] text-slate-300 mt-1 leading-relaxed max-w-2xl">
                                    Analisis omzet antar cabang, kesehatan stok, distribusi aset, dan proyeksi kebutuhan multi-horizon secara otomatis.
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                            <button
                                type="button"
                                disabled={refreshing || loadingFilter}
                                onClick={handleRefresh}
                                className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-[13px] font-semibold transition disabled:opacity-55 cursor-pointer"
                            >
                                <RefreshCw className={`w-4 h-4 text-[#FCD34D] ${refreshing ? 'animate-spin' : ''}`} />
                                {refreshing ? 'Memuat...' : 'Perbarui'}
                            </button>
                            {isOwner && (
                                <button
                                    type="button"
                                    disabled={generating}
                                    onClick={generatePrivateLink}
                                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 oi-btn-primary text-[13px] shadow-md cursor-pointer"
                                >
                                    {generating ? (
                                        <RefreshCw className="w-4 h-4 animate-spin" />
                                    ) : (
                                        <Link2 className="w-4 h-4" />
                                    )}
                                    {generating ? 'Menyusun...' : 'Buat Laporan (24 Jam)'}
                                </button>
                            )}
                        </div>
                    </div>
                </section>

                {/* 2. CONFIGURATION PANEL */}
                <section className="oi-card p-4 sm:p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
                        <div className="inline-flex items-center gap-2 text-[13.5px] font-extrabold text-[#121A26]">
                            <SlidersHorizontal className="w-4 h-4 text-[#D98A1C]" />
                            Konfigurasi Cakupan &amp; Horizon
                        </div>
                        {hasActiveFilter && (
                            <button
                                type="button"
                                onClick={() => {
                                    setSelectedHorizon('all');
                                    setArchiveQuery('');
                                    applyFilter(isBranchAdmin ? selectedBranchId : '', 30, 1, '');
                                }}
                                className="inline-flex items-center gap-1 text-[12px] font-bold text-[#B87110] hover:underline self-start sm:self-auto cursor-pointer"
                            >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Reset Filter
                            </button>
                        )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
                        {/* Cabang */}
                        <div className="md:col-span-3">
                            <label className="block text-[11.5px] font-bold text-slate-500 mb-1.5">
                                Cakupan Cabang
                            </label>
                            <SearchableSelect
                                value={selectedBranchId || ''}
                                onChange={(val) => applyFilter(val, selectedDays, 1)}
                                options={branchOptions}
                                allLabel={isBranchAdmin ? null : `Semua Cabang (${branches.length})`}
                                placeholder="Cabang Anda"
                                searchPlaceholder="Ketik nama / kode cabang..."
                                ariaLabel="Filter cabang laporan"
                                icon={Building2}
                                disabled={isBranchAdmin || loadingFilter}
                            />
                        </div>

                        {/* Periode */}
                        <div className="md:col-span-3">
                            <label className="block text-[11.5px] font-bold text-slate-500 mb-1.5">
                                Periode Laporan
                            </label>
                            <div className="relative">
                                <CalendarDays className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <select
                                    value={selectedDays}
                                    disabled={loadingFilter}
                                    onChange={(e) => applyFilter(selectedBranchId, Number(e.target.value), 1)}
                                    aria-label="Filter periode laporan"
                                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-[#E2E8F0] text-[13px] font-semibold text-[#121A26] focus:outline-none focus:border-[#D98A1C] disabled:opacity-60"
                                >
                                    {PERIOD_OPTIONS.map((p) => (
                                        <option key={p.value} value={p.value}>
                                            {p.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        {/* Horizon Fokus */}
                        <div className="md:col-span-6">
                            <label className="block text-[11.5px] font-bold text-slate-500 mb-1.5">
                                Horizon Estimasi
                            </label>
                            <div className="flex flex-wrap items-center gap-1.5">
                                {HORIZON_OPTIONS.map((h) => {
                                    const isHActive = selectedHorizon === h.key;
                                    return (
                                        <button
                                            key={h.key}
                                            type="button"
                                            onClick={() => handleSelectHorizon(h.key)}
                                            className={`px-3 py-2 rounded-xl text-[12px] font-bold whitespace-nowrap transition cursor-pointer ${
                                                isHActive
                                                    ? 'bg-[#121A26] text-[#FCD34D] shadow-xs'
                                                    : 'bg-[#F4F6F9] text-slate-600 hover:bg-[#E2E8F0]'
                                            }`}
                                        >
                                            {h.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    {/* Generated Snapshot Ready Banner */}
                    {generatedLink && (
                        <div className="oi-enter pt-3.5 border-t border-[#F1F5F9]">
                            <div className="rounded-2xl bg-gradient-to-r from-[#ECFDF5] via-[#F0FDF4] to-[#FFFBEB] border border-[#A7F3D0] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                                <div className="flex items-center gap-3.5 min-w-0">
                                    <div className="w-12 h-12 rounded-2xl bg-white border border-[#A7F3D0] p-1 flex items-center justify-center shrink-0 shadow-xs">
                                        <img
                                            src="/assets/mascot/oi-58-rep-document-seal.svg"
                                            alt="Snapshot Laporan Siap"
                                            width={42}
                                            height={42}
                                            className="w-10 h-10 object-contain"
                                        />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="text-[12.5px] font-extrabold text-[#065F46] flex items-center gap-1.5">
                                            <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0" />
                                            <span className="truncate">{generatedLink.title} · Berlaku 24 Jam</span>
                                        </div>
                                        <a
                                            href={generatedLink.url}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="text-[12px] text-emerald-800 underline break-all"
                                        >
                                            {generatedLink.url}
                                        </a>
                                    </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                    {generatedLink.archive_url && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                handleOpenArchiveAnimated(
                                                    generatedLink.archive_url,
                                                    generatedLink.title
                                                )
                                            }
                                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#121A26] text-[#FCD34D] text-[12px] font-bold hover:bg-[#1E2E42] cursor-pointer"
                                        >
                                            <ExternalLink className="w-3.5 h-3.5" />
                                            Buka Pusat Laporan
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => copyUrl(generatedLink.url)}
                                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#A7F3D0] text-[12px] font-bold text-[#065F46] hover:bg-emerald-50 cursor-pointer"
                                    >
                                        <Copy className="w-3.5 h-3.5" />
                                        Salin Link
                                    </button>
                                    <a
                                        href={`${generatedLink.url}/pdf`}
                                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F59E0B] text-[#121A26] text-[12px] font-extrabold hover:bg-[#E89D2C]"
                                    >
                                        <FileDown className="w-3.5 h-3.5" />
                                        PDF
                                    </a>
                                    <a
                                        href={`${generatedLink.url}/csv`}
                                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#E2E8F0] text-[#121A26] text-[12px] font-bold hover:border-[#10B981]"
                                    >
                                        <FileSpreadsheet className="w-3.5 h-3.5 text-[#10B981]" />
                                        CSV
                                    </a>
                                </div>
                            </div>
                        </div>
                    )}
                </section>

                {/* 3. REPORT BODY OR SHAPE-MATCHED SKELETON */}
                {loadingFilter || refreshing ? (
                    <ReportSkeleton />
                ) : (
                    <ReportBody
                        overview={overview}
                        selectedHorizon={selectedHorizon}
                        highlightHorizon={horizonHighlight}
                    />
                )}

                {/* 4. REDESIGNED ARCHIVE SNAPSHOT CENTER */}
                <section className="oi-card overflow-hidden">
                    <div className="h-1 w-full bg-gradient-to-r from-[#121A26] via-[#F59E0B] to-[#10B981]" />
                    <div className="px-5 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="w-12 h-12 rounded-2xl bg-white border border-[#E2E8F0] p-0.5 flex items-center justify-center shrink-0 shadow-2xs oi-mascot-perch">
                                <img
                                    src="/assets/mascot/oi-57-rep-archive-vault.svg"
                                    alt="Maskot Arsip Snapshot Laporan"
                                    width={44}
                                    height={44}
                                    loading="lazy"
                                    decoding="async"
                                    className="w-11 h-11 object-contain"
                                />
                            </div>
                            <div className="min-w-0">
                                <h2 className="text-[16.5px] font-extrabold text-[#121A26]">
                                    Pusat Arsip Snapshot Laporan
                                </h2>
                                <p className="text-[12px] text-slate-500 mt-0.5">
                                    {archiveTotal} snapshot tersimpan{' '}
                                    {isBranchAdmin || selectedBranchId
                                        ? `untuk ${overview?.scope_label || 'cabang terpilih'}`
                                        : '(termasuk dari WhatsApp & Telepon AI)'}{' '}
                                    · klik <strong>Buka Laporan</strong> untuk masuk Pusat Laporan.
                                </p>
                            </div>
                        </div>

                        {/* Archive Search Box */}
                        <div className="relative w-full lg:w-[290px] shrink-0">
                            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                                type="text"
                                value={archiveQuery}
                                onChange={(e) => handleArchiveSearchChange(e.target.value)}
                                placeholder="Cari judul arsip laporan..."
                                aria-label="Cari arsip snapshot laporan"
                                className="w-full pl-9 pr-8 py-2 rounded-xl bg-white border border-[#E2E8F0] text-[13px] font-medium text-[#121A26] placeholder:text-slate-400 focus:outline-none focus:border-[#D98A1C]"
                            />
                            {archiveQuery && (
                                <button
                                    type="button"
                                    onClick={() => handleArchiveSearchChange('')}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
                                    aria-label="Hapus pencarian arsip"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>
                    </div>

                    {loadingArchive ? (
                        <ArchiveSkeletonRows />
                    ) : archiveRows.length === 0 ? (
                        <div className="py-12 px-4 text-center flex flex-col items-center">
                            <img
                                src="/assets/mascot/oi-57-rep-archive-vault.svg"
                                alt="Belum ada arsip laporan"
                                width={88}
                                height={88}
                                className="w-22 h-22 object-contain mb-3"
                            />
                            <p className="text-[15px] font-extrabold text-[#121A26]">
                                Belum ada arsip snapshot laporan
                            </p>
                            <p className="text-[12.5px] text-slate-500 mt-1 max-w-md">
                                {archiveQuery.trim() ? (
                                    <>
                                        Tidak ditemukan arsip dengan kata kunci <strong>&ldquo;{archiveQuery}&rdquo;</strong>.
                                    </>
                                ) : isOwner ? (
                                    <>
                                        Belum ada snapshot untuk <strong>{overview?.scope_label || 'cakupan ini'}</strong>. Klik{' '}
                                        <strong>Buat Laporan (24 Jam)</strong> di atas untuk menyimpan snapshot dan mengunduh PDF / CSV.
                                    </>
                                ) : (
                                    <>
                                        Belum ada arsip laporan yang dibuat untuk cabang <strong>{overview?.scope_label || 'Anda'}</strong>.
                                    </>
                                )}
                            </p>
                        </div>
                    ) : (
                        <>
                            {/* Desktop Table */}
                            <div className="hidden md:block overflow-x-auto">
                                <table className="w-full text-left text-[13px]">
                                    <thead className="bg-white border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                        <tr>
                                            <th className="py-3 pl-5 pr-4 w-full">Nama Snapshot Laporan</th>
                                            <th className="py-3 px-4 whitespace-nowrap">Periode</th>
                                            <th className="py-3 px-4 whitespace-nowrap">Ringkasan</th>
                                            <th className="py-3 px-4 whitespace-nowrap">Dibuat</th>
                                            <th className="py-3 px-4 whitespace-nowrap">Status</th>
                                            <th className="py-3 pl-4 pr-5 text-center whitespace-nowrap">Aksi</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 tabular-nums">
                                        {archiveRows.map((a) => {
                                            const isExpired = a.expires_at && new Date(a.expires_at) < new Date();
                                            return (
                                                <tr key={a.id} className="hover:bg-[#F8FAFC] transition-colors">
                                                    <td className="py-3.5 pl-5 pr-4 min-w-[220px]">
                                                        <div className="font-bold text-[#121A26] leading-snug">
                                                            {a.title}
                                                        </div>
                                                        <div className="text-[11px] text-slate-400 mt-0.5">
                                                            Cakupan: {a.scope_label || 'Seluruh Cabang'}
                                                        </div>
                                                    </td>
                                                    <td className="py-3.5 px-4 text-slate-600 text-[12px] whitespace-nowrap">
                                                        {formatShortDate(a.period_start)} – {formatShortDate(a.period_end)}
                                                    </td>
                                                    <td className="py-3.5 px-4 text-[12px] whitespace-nowrap">
                                                        {a.total_revenue !== null && a.total_revenue !== undefined ? (
                                                            <span className="font-bold text-[#059669]">
                                                                {formatRpCompact(a.total_revenue)}
                                                            </span>
                                                        ) : (
                                                            <span className="text-slate-400">—</span>
                                                        )}
                                                    </td>
                                                    <td className="py-3.5 px-4 text-slate-500 text-[12px] whitespace-nowrap">
                                                        {formatDateTime(a.created_at)}
                                                    </td>
                                                    <td className="py-3.5 px-4 whitespace-nowrap">
                                                        <span
                                                            className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold whitespace-nowrap ${
                                                                isExpired
                                                                    ? 'bg-slate-100 text-slate-500 border border-slate-200'
                                                                    : 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]'
                                                            }`}
                                                        >
                                                            {isExpired ? 'Arsip' : 'Aktif 24J'}
                                                        </span>
                                                    </td>
                                                    <td className="py-3.5 pl-4 pr-5 text-right whitespace-nowrap">
                                                        <div className="inline-flex items-center justify-end gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    handleOpenArchiveAnimated(
                                                                        `/reports/archive/${a.id}`,
                                                                        a.title
                                                                    )
                                                                }
                                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#121A26] hover:bg-[#1E2E42] text-white text-[11.5px] font-bold transition cursor-pointer"
                                                            >
                                                                <ExternalLink className="w-3.5 h-3.5 text-[#FCD34D]" />
                                                                Buka Laporan
                                                            </button>
                                                            <a
                                                                href={`/reports/archive/${a.id}/pdf`}
                                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] hover:border-[#D98A1C] text-[#121A26] text-[11.5px] font-semibold bg-white"
                                                            >
                                                                <FileDown className="w-3.5 h-3.5 text-[#D98A1C]" />
                                                                PDF
                                                            </a>
                                                            <a
                                                                href={`/reports/archive/${a.id}/csv`}
                                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] hover:border-[#10B981] text-[#121A26] text-[11.5px] font-semibold bg-white"
                                                            >
                                                                <FileSpreadsheet className="w-3.5 h-3.5 text-[#10B981]" />
                                                                CSV
                                                            </a>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>

                            {/* Mobile Cards */}
                            <div className="md:hidden divide-y divide-slate-100">
                                {archiveRows.map((a) => {
                                    const isExpired = a.expires_at && new Date(a.expires_at) < new Date();
                                    return (
                                        <article key={a.id} className="p-4 space-y-2.5">
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <div className="font-bold text-[13.5px] text-[#121A26] leading-snug">
                                                        {a.title}
                                                    </div>
                                                    <div className="text-[11px] text-slate-400 mt-0.5">
                                                        {a.scope_label || 'Seluruh Cabang'}
                                                        {a.total_revenue !== null && a.total_revenue !== undefined
                                                            ? ` · Omzet ${formatRpCompact(a.total_revenue)}`
                                                            : ''}
                                                    </div>
                                                </div>
                                                <span
                                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                                                        isExpired
                                                            ? 'bg-slate-100 text-slate-500'
                                                            : 'bg-[#ECFDF5] text-[#065F46]'
                                                    }`}
                                                >
                                                    {isExpired ? 'Arsip' : 'Aktif'}
                                                </span>
                                            </div>
                                            <div className="text-[11.5px] text-slate-500 tabular-nums">
                                                Periode {formatShortDate(a.period_start)} – {formatShortDate(a.period_end)} · {formatDateTime(a.created_at)}
                                            </div>
                                            <div className="flex flex-wrap gap-2 pt-1">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        handleOpenArchiveAnimated(
                                                            `/reports/archive/${a.id}`,
                                                            a.title
                                                        )
                                                    }
                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#121A26] text-white text-[12px] font-bold cursor-pointer"
                                                >
                                                    <ExternalLink className="w-3.5 h-3.5 text-[#FCD34D]" />
                                                    Buka Laporan
                                                </button>
                                                <a
                                                    href={`/reports/archive/${a.id}/pdf`}
                                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-[#121A26] text-[12px] font-semibold bg-white"
                                                >
                                                    <FileDown className="w-3.5 h-3.5 text-[#D98A1C]" />
                                                    PDF
                                                </a>
                                                <a
                                                    href={`/reports/archive/${a.id}/csv`}
                                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-[#121A26] text-[12px] font-semibold bg-white"
                                                >
                                                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#10B981]" />
                                                    CSV
                                                </a>
                                            </div>
                                        </article>
                                    );
                                })}
                            </div>

                            {archiveLastPage > 1 && (
                                <div className="px-5 py-3 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between text-[12px] text-slate-600 tabular-nums">
                                    <span>
                                        Halaman {archiveCurrentPage} dari {archiveLastPage}
                                    </span>
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            disabled={archiveCurrentPage <= 1 || loadingArchive}
                                            onClick={() =>
                                                applyFilter(
                                                    selectedBranchId,
                                                    selectedDays,
                                                    archiveCurrentPage - 1,
                                                    archiveQuery,
                                                    true
                                                )
                                            }
                                            className="px-3 py-1 rounded-lg border border-[#E2E8F0] bg-white disabled:opacity-40 cursor-pointer"
                                        >
                                            Sebelumnya
                                        </button>
                                        <button
                                            type="button"
                                            disabled={archiveCurrentPage >= archiveLastPage || loadingArchive}
                                            onClick={() =>
                                                applyFilter(
                                                    selectedBranchId,
                                                    selectedDays,
                                                    archiveCurrentPage + 1,
                                                    archiveQuery,
                                                    true
                                                )
                                            }
                                            className="px-3 py-1 rounded-lg border border-[#E2E8F0] bg-white disabled:opacity-40 cursor-pointer"
                                        >
                                            Berikutnya
                                        </button>
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </section>
            </div>

            {/* Animated Mascot Launch Overlay when Generating or Opening Archive Report */}
            {(generating || openingArchive) && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#121A26]/50 backdrop-blur-sm oi-backdrop-in">
                    <div className="oi-inspect-pop relative bg-white rounded-3xl px-7 py-6 shadow-2xl border border-[#FDE68A] flex flex-col items-center text-center max-w-xs w-full">
                        <div className="relative w-24 h-24 rounded-full bg-gradient-to-br from-[#FEF3C7] via-[#FDE68A]/70 to-[#ECFDF5] border-2 border-[#F59E0B]/40 flex items-center justify-center mb-3">
                            <span
                                className="oi-ripple-burst absolute inset-0 rounded-full border-2 border-[#F59E0B]"
                                aria-hidden="true"
                            />
                            <img
                                src="/assets/mascot/oi-58-rep-document-seal.svg"
                                alt="Menyiapkan Pusat Laporan"
                                width={82}
                                height={82}
                                className="w-20 h-20 object-contain relative z-10"
                            />
                        </div>
                        <div className="text-[15.5px] font-extrabold text-[#121A26]">
                            {generating ? 'Menyusun Snapshot Laporan...' : 'Membuka Pusat Laporan...'}
                        </div>
                        <p className="text-[12px] text-slate-500 mt-1 line-clamp-2">
                            {generating
                                ? 'Mengunci data omzet, aset stok & proyeksi 24 jam'
                                : openingArchive?.title || 'Memuat grafik & analitik lengkap'}
                        </p>
                    </div>
                </div>
            )}
        </AppLayout>
    );
}
