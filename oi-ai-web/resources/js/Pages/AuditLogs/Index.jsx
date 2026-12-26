import { useEffect, useMemo, useState } from 'react';
import { Head, router } from '@inertiajs/react';
import { toast } from 'sonner';
import {
    ArrowRightLeft,
    Clock,
    Code2,
    Copy,
    Cpu,
    PhoneCall,
    RefreshCw,
    RotateCcw,
    ScrollText,
    Search,
    Wallet,
    X,
    XCircle,
    Zap,
} from 'lucide-react';
import AppLayout from '../../Layouts/AppLayout';
import AppModal from '../../Components/AppModal';
import { formatDateTime, formatNumber } from '../../lib/format';

const CHANNEL_META = {
    whatsapp: {
        label: 'WHATSAPP',
        cls: 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]',
        dot: 'bg-[#10B981]',
    },
    voice: {
        label: 'VOICE',
        cls: 'bg-[#121A26] text-[#E89D2C] border border-[#1E2E42]',
        dot: 'bg-[#E89D2C]',
    },
    web: {
        label: 'WEB',
        cls: 'bg-sky-50 text-sky-800 border border-sky-200',
        dot: 'bg-sky-500',
    },
};

const ROLE_META = {
    owner: { label: 'Owner', cls: 'bg-[#FDF3E3] text-[#8A5308] border border-[#F5D099]' },
    branch_admin: { label: 'Admin Cabang', cls: 'bg-[#F1F5F9] text-[#1E2E42] border border-[#CBD5E1]' },
    customer: { label: 'Customer', cls: 'bg-slate-50 text-slate-600 border border-slate-200' },
};

const STATUS_META = {
    success: {
        label: 'Berhasil',
        cls: 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]',
        dot: 'bg-[#10B981]',
    },
    denied: {
        label: 'Ditolak',
        cls: 'bg-[#FDF3E3] text-[#8A5308] border border-[#F5D099]',
        dot: 'bg-[#D98A1C]',
    },
    error: {
        label: 'Gagal',
        cls: 'bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]',
        dot: 'bg-[#DC2626]',
    },
};

function ChannelBadge({ channel }) {
    const key = String(channel || '').toLowerCase();
    const meta = CHANNEL_META[key] || {
        label: key ? key.toUpperCase() : 'SYSTEM',
        cls: 'bg-slate-100 text-slate-600 border border-slate-200',
        dot: 'bg-slate-400',
    };
    return (
        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide whitespace-nowrap ${meta.cls}`}>
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${meta.dot}`} aria-hidden="true" />
            {meta.label}
        </span>
    );
}

function RoleBadge({ role }) {
    const key = String(role || '').toLowerCase();
    const meta = ROLE_META[key] || {
        label: role || '—',
        cls: 'bg-slate-50 text-slate-500 border border-slate-200',
    };
    return (
        <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10.5px] font-semibold whitespace-nowrap ${meta.cls}`}>
            {meta.label}
        </span>
    );
}

function StatusBadge({ status }) {
    const key = String(status || '').toLowerCase();
    const meta = STATUS_META[key] || {
        label: status || 'Tidak diketahui',
        cls: 'bg-slate-100 text-slate-600 border border-slate-200',
        dot: 'bg-slate-400',
    };
    return (
        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${meta.cls}`}>
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${meta.dot}`} aria-hidden="true" />
            {meta.label}
        </span>
    );
}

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

function TableSkeleton({ rows = 6 }) {
    return (
        <div className="p-5 space-y-3" aria-hidden="true">
            {Array.from({ length: rows }).map((_, i) => (
                <div key={i} className="grid grid-cols-12 gap-3 items-center">
                    <div className="oi-skeleton h-8 col-span-2" />
                    <div className="oi-skeleton h-8 col-span-3" />
                    <div className="oi-skeleton h-6 col-span-2 rounded-full" />
                    <div className="oi-skeleton h-6 col-span-2 rounded-full" />
                    <div className="oi-skeleton h-8 col-span-2" />
                    <div className="oi-skeleton h-8 col-span-1" />
                </div>
            ))}
        </div>
    );
}

function MobileCardSkeleton({ cards = 4 }) {
    return (
        <div className="p-4 space-y-3" aria-hidden="true">
            {Array.from({ length: cards }).map((_, i) => (
                <div key={i} className="p-4 rounded-xl border border-[#E2E8F0] space-y-2.5">
                    <div className="flex justify-between gap-2">
                        <div className="oi-skeleton h-5 w-20 rounded-full" />
                        <div className="oi-skeleton h-5 w-16 rounded-full" />
                    </div>
                    <div className="oi-skeleton h-4 w-3/4" />
                    <div className="oi-skeleton h-3 w-1/2" />
                </div>
            ))}
        </div>
    );
}

export default function AuditLogsIndex({ logs, filterStatus = 'all', filterChannel = 'all', metrics }) {
    const [selected, setSelected] = useState(null);
    const [searchInput, setSearchInput] = useState('');
    const [searchQuery, setSearchQuery] = useState('');
    const [roleFilter, setRoleFilter] = useState('all');
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [loadError, setLoadError] = useState('');
    const [lastUpdated, setLastUpdated] = useState(() => formatTimeHMS(new Date()));

    // Debounce search (280ms) untuk filter cepat di halaman yang sedang dimuat
    useEffect(() => {
        const timer = window.setTimeout(() => {
            setSearchQuery(searchInput.trim().toLowerCase());
        }, 280);
        return () => window.clearTimeout(timer);
    }, [searchInput]);

    const rawRows = logs?.data ?? [];

    const filteredRows = useMemo(() => {
        return rawRows.filter((log) => {
            const matchRole = roleFilter === 'all' || String(log.actor_role || '').toLowerCase() === roleFilter;
            const matchSearch =
                !searchQuery ||
                String(log.tool_name || '').toLowerCase().includes(searchQuery) ||
                String(log.actor_phone || '').toLowerCase().includes(searchQuery) ||
                String(log.actor_role || '').toLowerCase().includes(searchQuery) ||
                String(log.conversation?.channel || '').toLowerCase().includes(searchQuery);
            return matchRole && matchSearch;
        });
    }, [rawRows, roleFilter, searchQuery]);

    const budgetPct = metrics?.budget_limit_usd > 0
        ? Math.min(100, ((metrics?.total_cost_usd ?? 0) / metrics.budget_limit_usd) * 100)
        : 0;

    const currentPage = logs?.current_page ?? 1;
    const lastPage = logs?.last_page ?? 1;
    const totalLogs = logs?.total ?? rawRows.length;

    const applyServerFilter = (nextStatus, nextChannel, page = 1) => {
        const params = {};
        if (nextStatus && nextStatus !== 'all') params.status = nextStatus;
        if (nextChannel && nextChannel !== 'all') params.channel = nextChannel;
        if (page > 1) params.page = page;

        setLoading(true);
        setLoadError('');
        router.get('/audit-logs', params, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => setLastUpdated(formatTimeHMS(new Date())),
            onError: () => setLoadError('Gagal memuat log aktivitas. Silakan coba lagi.'),
            onFinish: () => setLoading(false),
        });
    };

    const handleRefresh = () => {
        if (refreshing || loading) return;
        setRefreshing(true);
        setLoadError('');
        router.reload({
            only: ['logs', 'metrics'],
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => {
                setLastUpdated(formatTimeHMS(new Date()));
                toast.success('Log aktivitas diperbarui.');
            },
            onError: () => {
                setLoadError('Gagal memperbarui log aktivitas.');
                toast.error('Gagal memperbarui log aktivitas.');
            },
            onFinish: () => setRefreshing(false),
        });
    };

    const handleResetFilters = () => {
        setSearchInput('');
        setSearchQuery('');
        setRoleFilter('all');
        if (filterStatus !== 'all' || filterChannel !== 'all' || currentPage > 1) {
            applyServerFilter('all', 'all', 1);
        }
    };

    const copyJson = async (label, value) => {
        try {
            await navigator.clipboard.writeText(JSON.stringify(value ?? {}, null, 2));
            toast.success(`${label} disalin!`);
        } catch {
            toast.error('Gagal menyalin JSON.');
        }
    };

    const hasAnyFilter = Boolean(
        filterStatus !== 'all' || filterChannel !== 'all' || roleFilter !== 'all' || searchInput.trim()
    );

    return (
        <AppLayout active="audit" breadcrumb="Log Aktivitas AI">
            <Head title="AI Activity & Audit Logs — Oi AI" />

            <div className="space-y-5 overflow-x-clip">
                {/* 1. COMPACT NAVY HEADER */}
                <section className="oi-enter relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#121A26] via-[#182334] to-[#1E2E42] text-white p-5 sm:p-6 shadow-md border border-white/[0.08]">
                    <img
                        src="/assets/hero-mesh.svg"
                        alt=""
                        aria-hidden="true"
                        className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover opacity-15 mix-blend-screen"
                    />
                    <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="min-w-0">
                            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#E89D2C] mb-1">
                                <ScrollText className="w-3.5 h-3.5" />
                                Activity Monitoring Center
                            </div>
                            <h1 className="text-[20px] sm:text-[24px] font-extrabold tracking-tight leading-tight">
                                AI Activity &amp; Audit Logs
                            </h1>
                            <p className="text-[12.5px] sm:text-[13px] text-slate-300 mt-0.5 leading-relaxed max-w-2xl">
                                Pantau jejak eksekusi tool AI, kerja sama Agent 1 (Suara) ⇄ Agent 2 (Operasi), latensi, dan estimasi biaya token.
                            </p>
                            <div className="mt-1.5 inline-flex items-center gap-2 text-[11.5px] text-slate-300 tabular-nums">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] oi-pulse-dot" aria-hidden="true" />
                                <Clock className="w-3.5 h-3.5 text-[#E89D2C]" />
                                <span>Terakhir diperbarui: {lastUpdated}</span>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                            <button
                                type="button"
                                disabled={refreshing || loading}
                                onClick={handleRefresh}
                                className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-[13px] font-semibold transition disabled:opacity-55 cursor-pointer"
                            >
                                <RefreshCw className={`w-4 h-4 text-[#E89D2C] ${refreshing ? 'animate-spin' : ''}`} />
                                {refreshing ? 'Memuat...' : 'Perbarui'}
                            </button>
                        </div>
                    </div>

                    {/* Compact 2-Agent Handoff Bar */}
                    <div className="relative mt-4 pt-4 border-t border-white/10 grid grid-cols-1 md:grid-cols-11 gap-2.5 items-center">
                        <div className="md:col-span-5 px-3.5 py-2.5 rounded-xl bg-white/[0.06] border border-white/10 flex items-center gap-2.5">
                            <span className="w-8 h-8 rounded-lg bg-[#D98A1C]/20 text-[#E89D2C] flex items-center justify-center shrink-0">
                                <PhoneCall className="w-4 h-4" />
                            </span>
                            <div className="min-w-0">
                                <div className="text-[12px] font-bold text-[#E89D2C] truncate">
                                    Agent 1 · Suara (Gemini Live)
                                </div>
                                <div className="text-[11px] text-slate-300 truncate tabular-nums">
                                    {formatNumber(metrics?.voice_handoffs ?? 0)} operan ke Agent 2
                                </div>
                            </div>
                        </div>

                        <div className="hidden md:flex md:col-span-1 items-center justify-center text-[#E89D2C]">
                            <ArrowRightLeft className="w-4 h-4" />
                        </div>

                        <div className="md:col-span-5 px-3.5 py-2.5 rounded-xl bg-white/[0.06] border border-white/10 flex items-center gap-2.5">
                            <span className="w-8 h-8 rounded-lg bg-[#10B981]/20 text-[#34D399] flex items-center justify-center shrink-0">
                                <Cpu className="w-4 h-4" />
                            </span>
                            <div className="min-w-0">
                                <div className="text-[12px] font-bold text-[#34D399] truncate">
                                    Agent 2 · Operasi (DeepSeek + SQL)
                                </div>
                                <div className="text-[11px] text-slate-300 truncate tabular-nums">
                                    {formatNumber(metrics?.whatsapp_calls ?? 0)} eksekusi chat WhatsApp
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* 2. COMPACT METRICS STRIP (matching Dashboard Beranda colored top stripe & smooth hover) */}
                <section aria-label="Ringkasan Aktivitas AI" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="group oi-card overflow-hidden flex flex-col justify-between transition-all duration-300 ease-out hover:-translate-y-1 hover:border-[#121A26]/40 hover:shadow-lg hover:shadow-[#121A26]/10 motion-reduce:hover:translate-y-0 motion-reduce:transition-none">
                        <div className="h-1 w-full bg-gradient-to-r from-[#121A26] to-[#2A4365]" />
                        <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[12px] font-semibold text-slate-500">Total Aktivitas</span>
                                <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#1E2E42] to-[#121A26] text-[#FCD34D] ring-1 ring-white/10 flex items-center justify-center shrink-0 transition-transform duration-300 ease-out group-hover:scale-110 group-hover:-rotate-3">
                                    <ScrollText className="w-4 h-4" />
                                </span>
                            </div>
                            <div className="mt-2.5 text-[22px] font-extrabold text-[#121A26] tabular-nums leading-none">
                                {formatNumber(metrics?.total_calls ?? 0)}
                            </div>
                        </div>
                    </div>

                    <div className="group oi-card overflow-hidden flex flex-col justify-between transition-all duration-300 ease-out hover:-translate-y-1 hover:border-[#0284C7]/50 hover:shadow-lg hover:shadow-[#0284C7]/10 motion-reduce:hover:translate-y-0 motion-reduce:transition-none">
                        <div className="h-1 w-full bg-gradient-to-r from-[#0284C7] to-[#38BDF8]" />
                        <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[12px] font-semibold text-slate-500">Total Token</span>
                                <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#E0F2FE] to-[#F0F9FF] text-[#0284C7] ring-1 ring-[#BAE6FD]/80 flex items-center justify-center shrink-0 transition-transform duration-300 ease-out group-hover:scale-110 group-hover:rotate-3">
                                    <Zap className="w-4 h-4" />
                                </span>
                            </div>
                            <div className="mt-2.5 text-[22px] font-extrabold text-[#121A26] tabular-nums leading-none">
                                {formatNumber((metrics?.total_prompt_tokens ?? 0) + (metrics?.total_completion_tokens ?? 0))}
                            </div>
                            <div className="mt-1.5 text-[10.5px] text-slate-400 tabular-nums truncate">
                                In {formatNumber(metrics?.total_prompt_tokens ?? 0)} · Out {formatNumber(metrics?.total_completion_tokens ?? 0)}
                            </div>
                        </div>
                    </div>

                    <div className="group oi-card overflow-hidden flex flex-col justify-between transition-all duration-300 ease-out hover:-translate-y-1 hover:border-[#10B981]/60 hover:shadow-lg hover:shadow-[#10B981]/10 motion-reduce:hover:translate-y-0 motion-reduce:transition-none">
                        <div className="h-1 w-full bg-gradient-to-r from-[#10B981] to-[#34D399]" />
                        <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[12px] font-semibold text-slate-500">Biaya DeepSeek</span>
                                <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#D1FAE5] to-[#ECFDF5] text-[#059669] ring-1 ring-[#A7F3D0]/80 flex items-center justify-center shrink-0 transition-transform duration-300 ease-out group-hover:scale-110 group-hover:-rotate-3">
                                    <Wallet className="w-4 h-4" />
                                </span>
                            </div>
                            <div className="mt-2.5 text-[22px] font-extrabold text-[#065F46] tabular-nums leading-none">
                                ${Number(metrics?.total_cost_usd ?? 0).toFixed(5)}
                            </div>
                            <div className="mt-2 h-1.5 rounded-full bg-[#ECFDF5] overflow-hidden">
                                <div className="h-full rounded-full bg-gradient-to-r from-[#10B981] to-[#34D399] transition-all duration-700" style={{ width: `${Math.max(2, budgetPct)}%` }} />
                            </div>
                        </div>
                    </div>

                    <div className="group oi-card overflow-hidden flex flex-col justify-between transition-all duration-300 ease-out hover:-translate-y-1 hover:border-[#D98A1C]/60 hover:shadow-lg hover:shadow-[#D98A1C]/10 motion-reduce:hover:translate-y-0 motion-reduce:transition-none">
                        <div className="h-1 w-full bg-gradient-to-r from-[#D98A1C] to-[#F5B041]" />
                        <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[12px] font-semibold text-slate-500">Rata-Rata Latensi</span>
                                <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#FDE6B8] to-[#FDF3E3] text-[#B87110] ring-1 ring-[#F5D099]/70 flex items-center justify-center shrink-0 transition-transform duration-300 ease-out group-hover:scale-110 group-hover:rotate-3">
                                    <Zap className="w-4 h-4" />
                                </span>
                            </div>
                            <div className="mt-2.5 text-[22px] font-extrabold text-[#121A26] tabular-nums leading-none">
                                {formatNumber(metrics?.avg_latency_ms ?? 0)} <span className="text-[12px] font-semibold text-slate-400">ms</span>
                            </div>
                        </div>
                    </div>
                </section>

                {/* 3. SEARCH, FILTER & LOG TABLE WORKSPACE */}
                <section className="oi-card overflow-hidden">
                    {/* Filter Workspace */}
                    <div className="p-4 border-b border-[#E2E8F0] bg-[#F8FAFC] space-y-3">
                        <div className="flex flex-col md:flex-row md:items-center gap-2.5">
                            <div className="relative flex-1">
                                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    type="text"
                                    value={searchInput}
                                    onChange={(e) => setSearchInput(e.target.value)}
                                    placeholder="Cari aksi/tool, nomor HP, atau peran di halaman ini..."
                                    className="w-full pl-9 pr-8 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[13px] focus:outline-none focus:ring-2 focus:ring-[#FDF3E3] focus:border-[#D98A1C]"
                                />
                                {searchInput && (
                                    <button
                                        type="button"
                                        onClick={() => setSearchInput('')}
                                        aria-label="Hapus pencarian"
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                )}
                            </div>

                            <select
                                value={roleFilter}
                                onChange={(e) => setRoleFilter(e.target.value)}
                                aria-label="Filter peran di halaman ini"
                                className="px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[12.5px] font-semibold text-[#121A26] focus:outline-none focus:border-[#D98A1C]"
                            >
                                <option value="all">Semua Peran</option>
                                <option value="owner">Owner</option>
                                <option value="branch_admin">Admin Cabang</option>
                                <option value="customer">Customer</option>
                            </select>

                            {hasAnyFilter && (
                                <button
                                    type="button"
                                    onClick={handleResetFilters}
                                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[#F5D099] bg-[#FDF3E3] text-[12px] font-bold text-[#8A5308] hover:bg-[#FDE6C0] transition cursor-pointer shrink-0"
                                >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    Reset
                                </button>
                            )}
                        </div>

                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                                {/* Status pills (server-side) */}
                                {[
                                    { key: 'all', label: 'Semua Status' },
                                    { key: 'success', label: 'Berhasil' },
                                    { key: 'denied', label: 'Ditolak' },
                                    { key: 'error', label: 'Gagal' },
                                ].map((st) => {
                                    const active = filterStatus === st.key;
                                    return (
                                        <button
                                            key={st.key}
                                            type="button"
                                            onClick={() => applyServerFilter(st.key, filterChannel, 1)}
                                            className={`px-3 py-1 rounded-full text-[12px] font-semibold whitespace-nowrap transition cursor-pointer ${
                                                active
                                                    ? st.key === 'success'
                                                        ? 'bg-[#10B981] text-white'
                                                        : st.key === 'denied'
                                                          ? 'bg-[#D98A1C] text-[#121A26]'
                                                          : st.key === 'error'
                                                            ? 'bg-[#DC2626] text-white'
                                                            : 'bg-[#121A26] text-white'
                                                    : 'bg-white border border-[#E2E8F0] text-slate-600 hover:bg-slate-50'
                                            }`}
                                        >
                                            {st.label}
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                                {/* Channel pills (server-side) */}
                                {[
                                    { key: 'all', label: 'Semua Saluran' },
                                    { key: 'whatsapp', label: 'WhatsApp' },
                                    { key: 'voice', label: 'Voice' },
                                    { key: 'web', label: 'Web' },
                                ].map((ch) => (
                                    <button
                                        key={ch.key}
                                        type="button"
                                        onClick={() => applyServerFilter(filterStatus, ch.key, 1)}
                                        className={`px-3 py-1 rounded-full text-[12px] font-semibold whitespace-nowrap transition cursor-pointer ${
                                            filterChannel === ch.key
                                                ? 'bg-[#121A26] text-[#E89D2C]'
                                                : 'bg-white border border-[#E2E8F0] text-slate-600 hover:bg-slate-50'
                                        }`}
                                    >
                                        {ch.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="flex items-center justify-between text-[11.5px] text-slate-500 tabular-nums">
                            <span>
                                Menampilkan <strong className="text-[#121A26]">{filteredRows.length}</strong> dari{' '}
                                <strong className="text-[#121A26]">{formatNumber(totalLogs)}</strong> log aktivitas
                            </span>
                            {(searchQuery || roleFilter !== 'all') && (
                                <span className="text-[11px] text-[#8A5308]">
                                    Pencarian &amp; peran memfilter halaman aktif ({rawRows.length} baris)
                                </span>
                            )}
                        </div>
                    </div>

                    {/* Error Banner */}
                    {loadError && (
                        <div className="m-4 p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[13px] text-[#991B1B]">
                            <span className="inline-flex items-center gap-2 font-medium">
                                <XCircle className="w-4 h-4 text-[#DC2626] shrink-0" />
                                {loadError}
                            </span>
                            <button
                                type="button"
                                onClick={() => applyServerFilter(filterStatus, filterChannel, currentPage)}
                                className="px-3 py-1.5 rounded-lg bg-[#DC2626] text-white text-[12px] font-bold cursor-pointer self-start sm:self-auto"
                            >
                                Coba Lagi
                            </button>
                        </div>
                    )}

                    {/* Loading / Empty / Data */}
                    {loading ? (
                        <>
                            <div className="hidden md:block">
                                <TableSkeleton rows={7} />
                            </div>
                            <div className="md:hidden">
                                <MobileCardSkeleton cards={4} />
                            </div>
                        </>
                    ) : filteredRows.length === 0 ? (
                        <div className="py-12 px-4 text-center flex flex-col items-center">
                            <img
                                src={hasAnyFilter ? '/assets/mascot/oi-07-confused.svg' : '/assets/empty-radar.svg'}
                                alt="Log aktivitas tidak ditemukan"
                                className="w-24 h-24 object-contain mb-3"
                            />
                            <h3 className="text-[15.5px] font-bold text-[#121A26]">
                                {hasAnyFilter ? 'Log tidak ditemukan' : 'Belum ada aktivitas AI'}
                            </h3>
                            <p className="text-[13px] text-slate-500 mt-1 max-w-sm">
                                {hasAnyFilter
                                    ? 'Tidak ada catatan log yang sesuai dengan pencarian atau filter yang dipilih.'
                                    : 'Setiap eksekusi tool dari WhatsApp, Telepon AI, dan Simulator Web akan tercatat otomatis di sini.'}
                            </p>
                            {hasAnyFilter && (
                                <button
                                    type="button"
                                    onClick={handleResetFilters}
                                    className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#121A26] text-white text-[13px] font-bold cursor-pointer"
                                >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    Reset Filter
                                </button>
                            )}
                        </div>
                    ) : (
                        <>
                            {/* DESKTOP TABLE */}
                            <div className="hidden md:block overflow-x-auto">
                                <table className="w-full text-left text-[13px]">
                                    <thead className="bg-white border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                        <tr>
                                            <th className="py-3 pl-5 pr-3 whitespace-nowrap">Waktu</th>
                                            <th className="py-3 px-3">Aktivitas (Tool)</th>
                                            <th className="py-3 px-3 whitespace-nowrap">Pengirim</th>
                                            <th className="py-3 px-3 whitespace-nowrap">Saluran</th>
                                            <th className="py-3 px-3 whitespace-nowrap">Status</th>
                                            <th className="py-3 px-3 text-right whitespace-nowrap">Token</th>
                                            <th className="py-3 px-3 text-right whitespace-nowrap">Biaya</th>
                                            <th className="py-3 px-3 text-right whitespace-nowrap">Latensi</th>
                                            <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Aksi</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 tabular-nums">
                                        {filteredRows.map((log) => (
                                            <tr key={log.id} className="hover:bg-[#FDF3E3]/25 transition-colors">
                                                <td className="py-3 pl-5 pr-3 text-[12px] text-slate-500 whitespace-nowrap">
                                                    {formatDateTime(log.created_at)}
                                                </td>
                                                <td className="py-3 px-3 min-w-[180px]">
                                                    <div className="font-bold text-[#121A26] truncate max-w-[260px]" title={log.tool_name}>
                                                        {log.tool_name}
                                                    </div>
                                                </td>
                                                <td className="py-3 px-3 whitespace-nowrap">
                                                    <div className="flex items-center gap-2">
                                                        <span className="font-medium text-slate-700 text-[12.5px]">
                                                            {log.actor_phone ? `+${log.actor_phone}` : '—'}
                                                        </span>
                                                        <RoleBadge role={log.actor_role} />
                                                    </div>
                                                </td>
                                                <td className="py-3 px-3 whitespace-nowrap">
                                                    <ChannelBadge channel={log.conversation?.channel} />
                                                </td>
                                                <td className="py-3 px-3 whitespace-nowrap">
                                                    <StatusBadge status={log.status} />
                                                </td>
                                                <td className="py-3 px-3 text-right text-[12.5px] text-slate-600 whitespace-nowrap">
                                                    {formatNumber((log.prompt_tokens || 0) + (log.completion_tokens || 0))}
                                                </td>
                                                <td className="py-3 px-3 text-right text-[12px] font-semibold text-[#065F46] whitespace-nowrap">
                                                    ${Number(log.estimated_cost_usd || 0).toFixed(6)}
                                                </td>
                                                <td className="py-3 px-3 text-right text-[12px] text-slate-600 whitespace-nowrap">
                                                    {formatNumber(log.latency_ms ?? 0)} ms
                                                </td>
                                                <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                                                    <button
                                                        type="button"
                                                        onClick={() => setSelected(log)}
                                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:border-[#D98A1C] text-[12px] font-semibold text-[#121A26] transition cursor-pointer"
                                                    >
                                                        <Code2 className="w-3.5 h-3.5 text-[#D98A1C]" />
                                                        Detail
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            {/* MOBILE CARDS (375px optimized) */}
                            <div className="md:hidden divide-y divide-slate-100">
                                {filteredRows.map((log) => (
                                    <article key={log.id} className="p-4 space-y-2.5">
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                <ChannelBadge channel={log.conversation?.channel} />
                                                <StatusBadge status={log.status} />
                                            </div>
                                            <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                                                {formatDateTime(log.created_at)}
                                            </span>
                                        </div>

                                        <div>
                                            <div className="text-[14px] font-bold text-[#121A26] break-words">
                                                {log.tool_name}
                                            </div>
                                            <div className="text-[12px] text-slate-500 mt-0.5 tabular-nums">
                                                {log.actor_phone ? `+${log.actor_phone}` : 'Sistem'} · {formatNumber(log.latency_ms ?? 0)} ms · {formatNumber((log.prompt_tokens || 0) + (log.completion_tokens || 0))} token
                                            </div>
                                        </div>

                                        <div className="pt-2 border-t border-[#F1F5F9] flex items-center justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <RoleBadge role={log.actor_role} />
                                                <span className="text-[11.5px] font-semibold text-[#065F46] tabular-nums">
                                                    ${Number(log.estimated_cost_usd || 0).toFixed(5)}
                                                </span>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => setSelected(log)}
                                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#121A26] text-white text-[12px] font-bold cursor-pointer"
                                            >
                                                <Code2 className="w-3.5 h-3.5 text-[#E89D2C]" />
                                                Detail
                                            </button>
                                        </div>
                                    </article>
                                ))}
                            </div>
                        </>
                    )}

                    {/* Server-side Pagination */}
                    <div className="px-5 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px] text-slate-600 tabular-nums">
                        <span>
                            Halaman <strong>{currentPage}</strong> dari <strong>{lastPage}</strong> ({formatNumber(totalLogs)} total log)
                        </span>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                disabled={currentPage <= 1 || loading}
                                onClick={() => applyServerFilter(filterStatus, filterChannel, currentPage - 1)}
                                className="px-3.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:border-[#D98A1C] font-semibold disabled:opacity-40 cursor-pointer"
                            >
                                Sebelumnya
                            </button>
                            <button
                                type="button"
                                disabled={currentPage >= lastPage || loading}
                                onClick={() => applyServerFilter(filterStatus, filterChannel, currentPage + 1)}
                                className="px-3.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:border-[#D98A1C] font-semibold disabled:opacity-40 cursor-pointer"
                            >
                                Berikutnya
                            </button>
                        </div>
                    </div>
                </section>
            </div>

            {/* Detail JSON Modal (reuses AppModal untouched) */}
            <AppModal
                open={Boolean(selected)}
                onClose={() => setSelected(null)}
                title={selected?.tool_name || 'Detail Log AI'}
                subtitle={`Pengirim: ${selected?.actor_phone ? `+${selected.actor_phone}` : '—'} · ${formatDateTime(selected?.created_at)}`}
                icon={Code2}
                maxWidth="max-w-2xl"
            >
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2">
                        <ChannelBadge channel={selected?.conversation?.channel} />
                        <RoleBadge role={selected?.actor_role} />
                        <StatusBadge status={selected?.status} />
                        <span className="text-[11.5px] text-slate-500 tabular-nums ml-auto">
                            {formatNumber(selected?.latency_ms ?? 0)} ms · ${Number(selected?.estimated_cost_usd ?? 0).toFixed(6)}
                        </span>
                    </div>

                    <div>
                        <div className="flex items-center justify-between mb-1.5">
                            <span className="text-[12px] font-bold text-[#121A26]">Argumen Masukan</span>
                            <button
                                type="button"
                                onClick={() => copyJson('Argumen masukan', selected?.input)}
                                className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#B87110] hover:underline cursor-pointer"
                            >
                                <Copy className="w-3 h-3" />
                                Salin
                            </button>
                        </div>
                        <pre className="p-3.5 rounded-xl bg-[#121A26] text-[#E2E8F0] text-[12px] overflow-x-auto leading-relaxed">
                            {JSON.stringify(selected?.input ?? {}, null, 2)}
                        </pre>
                    </div>

                    <div>
                        <div className="flex items-center justify-between mb-1.5">
                            <span className="text-[12px] font-bold text-[#121A26]">Hasil Terstruktur</span>
                            <button
                                type="button"
                                onClick={() => copyJson('Hasil terstruktur', selected?.output)}
                                className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#B87110] hover:underline cursor-pointer"
                            >
                                <Copy className="w-3 h-3" />
                                Salin
                            </button>
                        </div>
                        <pre className="p-3.5 rounded-xl bg-[#121A26] text-[#E89D2C] text-[12px] overflow-x-auto leading-relaxed">
                            {JSON.stringify(selected?.output ?? {}, null, 2)}
                        </pre>
                    </div>
                </div>
            </AppModal>
        </AppLayout>
    );
}
