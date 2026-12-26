import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { Head, router, usePage } from '@inertiajs/react';
import { toast } from 'sonner';
import {
    ArrowRight,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Clock,
    ExternalLink,
    Eye,
    History,
    MapPin,
    Receipt,
    RefreshCw,
    Search,
    Sparkles,
    Wallet,
    X,
    XCircle,
} from 'lucide-react';
import AppLayout from '../../Layouts/AppLayout';
import AppModal from '../../Components/AppModal';
import { formatDateTime, formatNumber, formatRp } from '../../lib/format';

const TABS = [
    { key: 'all', label: 'Semua', tone: 'navy' },
    { key: 'awaiting_verification', label: 'Menunggu ACC', tone: 'sky' },
    { key: 'awaiting_payment', label: 'Belum Bayar', tone: 'amber' },
    { key: 'completed', label: 'Lunas / ACC', tone: 'emerald' },
    { key: 'rejected', label: 'Ditolak', tone: 'rose' },
];

const ORDERS_CACHE_PREFIX = 'oi_orders_cache_v1_';
const RECENT_SEARCH_PREFIX = 'oi_orders_recent_q_v1_';

function readJsonStorage(key, fallback) {
    if (typeof window === 'undefined' || !key) return fallback;
    try {
        const raw = window.localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
    } catch {
        return fallback;
    }
}

function writeJsonStorage(key, val) {
    if (typeof window === 'undefined' || !key) return;
    try {
        window.localStorage.setItem(key, JSON.stringify(val));
    } catch {
        // Ignore storage quota errors
    }
}

function StatusPill({ status, label }) {
    if (status === 'completed' || status === 'approved') {
        return (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] shrink-0">
                <CheckCircle2 className="w-3 h-3" /> {label}
            </span>
        );
    }
    if (status === 'rejected') {
        return (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] shrink-0">
                <XCircle className="w-3 h-3" /> {label}
            </span>
        );
    }
    if (status === 'awaiting_verification' || status === 'pending_approval') {
        return (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#F0F9FF] text-[#0369A1] border border-[#BAE6FD] shrink-0">
                <Clock className="w-3 h-3" /> {label}
            </span>
        );
    }
    return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FDF3E3] text-[#8A5308] border border-[#F5D099] shrink-0">
            <Clock className="w-3 h-3" /> {label}
        </span>
    );
}

/**
 * Shape-matched Skeleton Shimmer ("Scale Loader" / Scholader) untuk daftar kartu pesanan
 */
function OrderGridSkeleton({ count = 6 }) {
    return (
        <div
            aria-label="Memuat daftar pesanan"
            className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
        >
            {Array.from({ length: count }).map((_, idx) => (
                <div key={idx} className="oi-card overflow-hidden">
                    <div className="h-1 w-full oi-skeleton rounded-none" />
                    <div className="p-5 space-y-3.5">
                        <div className="flex items-start justify-between gap-3">
                            <div className="space-y-2 flex-1">
                                <div className="oi-skeleton h-3.5 w-28" />
                                <div className="oi-skeleton h-4 w-40" />
                                <div className="oi-skeleton h-3 w-32" />
                            </div>
                            <div className="oi-skeleton h-6 w-24 rounded-full shrink-0" />
                        </div>
                        <div className="oi-skeleton h-3.5 w-36" />
                        <div className="rounded-xl border border-[#F1F5F9] p-3 space-y-2 bg-[#F8FAFC]/60">
                            <div className="flex justify-between">
                                <div className="oi-skeleton h-3 w-36" />
                                <div className="oi-skeleton h-3 w-16" />
                            </div>
                            <div className="flex justify-between">
                                <div className="oi-skeleton h-3 w-28" />
                                <div className="oi-skeleton h-3 w-20" />
                            </div>
                            <div className="pt-2 border-t border-[#E2E8F0] flex justify-between">
                                <div className="oi-skeleton h-3.5 w-14" />
                                <div className="oi-skeleton h-4 w-24" />
                            </div>
                        </div>
                        <div className="oi-skeleton h-10 w-full rounded-xl" />
                    </div>
                </div>
            ))}
        </div>
    );
}

export default function OrdersIndex({ orders, counts, totals, filters }) {
    const { auth } = usePage().props;
    const user = auth?.user;
    const isOwner = user?.role === 'owner';

    const ordersCacheKey = `${ORDERS_CACHE_PREFIX}${user?.id || 'guest'}`;
    const recentQKey = `${RECENT_SEARCH_PREFIX}${user?.id || 'guest'}`;

    const [search, setSearch] = useState(filters?.q || '');
    const [isLoadingList, setIsLoadingList] = useState(false);
    const [isRefreshing, setIsRefreshing] = useState(false);

    // Order inspection animation stage: null -> 'inspecting' -> 'open'
    const [inspectingOrder, setInspectingOrder] = useState(null);
    const [selectedOrder, setSelectedOrder] = useState(null);
    const [proofImgLoaded, setProofImgLoaded] = useState(false);
    const [rejectReason, setRejectReason] = useState('');
    const [busy, setBusy] = useState(false);

    // Spotlight Center-Fly Search State
    const [spotlightOpen, setSpotlightOpen] = useState(false);
    const [spotlightOrigin, setSpotlightOrigin] = useState({ dx: '120px', dy: '-80px' });
    const [spotlightQuery, setSpotlightQuery] = useState(filters?.q || '');
    const [spotlightResults, setSpotlightResults] = useState([]);
    const [spotlightLoading, setSpotlightLoading] = useState(false);
    const [recentQueries, setRecentQueries] = useState(() => readJsonStorage(recentQKey, []));

    const searchTriggerRef = useRef(null);
    const spotlightInputRef = useRef(null);
    const abortRef = useRef(null);
    const inspectTimerRef = useRef(null);

    const rows = useMemo(() => orders?.data ?? [], [orders]);
    const activeStatus = filters?.status || 'all';

    // Simpan cache pesanan terbaru ke localStorage agar pencarian Spotlight langsung instan 0ms
    useEffect(() => {
        if (rows.length > 0 && !filters?.q && activeStatus === 'all') {
            writeJsonStorage(ordersCacheKey, rows.slice(0, 30));
        }
    }, [rows, filters?.q, activeStatus, ordersCacheKey]);

    // Preload 3 maskot Pesanan & Bayar agar animasi klik pertama 0ms tanpa kedip
    useEffect(() => {
        if (typeof window === 'undefined') return;
        [
            '/assets/mascot/oi-32-order-cashier.svg',
            '/assets/mascot/oi-33-order-inspect.svg',
            '/assets/mascot/oi-34-mascot-searching.svg',
        ].forEach((src) => {
            const im = new window.Image();
            im.src = src;
        });
    }, []);

    useEffect(() => {
        return () => {
            if (inspectTimerRef.current) clearTimeout(inspectTimerRef.current);
            if (abortRef.current) abortRef.current.abort();
        };
    }, []);

    // Shortcut Ctrl+K untuk buka Spotlight Search!
    useEffect(() => {
        const onKey = (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                openSpotlight();
            } else if (e.key === 'Escape' && spotlightOpen) {
                setSpotlightOpen(false);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });

    const openSpotlight = useCallback(() => {
        if (searchTriggerRef.current && typeof window !== 'undefined') {
            const rect = searchTriggerRef.current.getBoundingClientRect();
            const dx = Math.round(rect.left + rect.width / 2 - window.innerWidth / 2);
            const dy = Math.round(rect.top + rect.height / 2 - window.innerHeight * 0.36);
            setSpotlightOrigin({ dx: `${dx}px`, dy: `${dy}px` });
        }
        setSpotlightQuery(search);
        const cached = readJsonStorage(ordersCacheKey, rows);
        setSpotlightResults(Array.isArray(cached) && cached.length > 0 ? cached.slice(0, 6) : rows.slice(0, 6));
        setSpotlightOpen(true);
        setTimeout(() => spotlightInputRef.current?.focus(), 140);
    }, [search, ordersCacheKey, rows]);

    // Debounced live Spotlight search + AbortController + Instant localStorage pre-filter
    useEffect(() => {
        if (!spotlightOpen) return;

        const q = spotlightQuery.trim();
        const cachedPool = readJsonStorage(ordersCacheKey, rows);

        if (Array.isArray(cachedPool) && cachedPool.length > 0) {
            const lower = q.toLowerCase();
            const instantMatches = q
                ? cachedPool.filter(
                      (o) =>
                          String(o.invoice_code || '').toLowerCase().includes(lower) ||
                          String(o.customer?.name || '').toLowerCase().includes(lower) ||
                          String(o.customer?.phone || '').toLowerCase().includes(lower) ||
                          String(o.branch?.name || '').toLowerCase().includes(lower)
                  )
                : cachedPool.slice(0, 6);
            setSpotlightResults(instantMatches.slice(0, 8));
        }

        const timer = setTimeout(async () => {
            if (abortRef.current) abortRef.current.abort();
            const controller = new AbortController();
            abortRef.current = controller;
            setSpotlightLoading(true);
            try {
                const { data } = await axios.get('/orders/search', {
                    params: q ? { q } : {},
                    signal: controller.signal,
                });
                if (Array.isArray(data.results)) {
                    setSpotlightResults(data.results);
                }
            } catch (err) {
                if (err?.code !== 'ERR_CANCELED') {
                    // Tetap pertahankan hasil cache lokal jika offline
                }
            } finally {
                setSpotlightLoading(false);
            }
        }, 250);

        return () => clearTimeout(timer);
    }, [spotlightQuery, spotlightOpen, ordersCacheKey, rows]);

    const saveRecentQuery = (q) => {
        const clean = q.trim();
        if (!clean) return;
        const next = [clean, ...recentQueries.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, 5);
        setRecentQueries(next);
        writeJsonStorage(recentQKey, next);
    };

    const applyFilter = (status, q = search, extra = {}) => {
        setIsLoadingList(true);
        router.get(
            '/orders',
            {
                status: status !== 'all' ? status : undefined,
                q: q.trim() || undefined,
                ...extra,
            },
            {
                only: ['orders', 'counts', 'totals', 'filters'],
                preserveState: true,
                preserveScroll: true,
                onFinish: () => setIsLoadingList(false),
            }
        );
    };

    const handleRefresh = () => {
        setIsRefreshing(true);
        router.reload({
            only: ['orders', 'counts', 'totals'],
            data: { fresh: 1 },
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => toast.success('Data pesanan & pembayaran diperbarui.'),
            onError: () => toast.error('Gagal memperbarui data pesanan.'),
            onFinish: () => setIsRefreshing(false),
        });
    };

    const handleSpotlightSubmit = (e) => {
        e.preventDefault();
        const clean = spotlightQuery.trim();
        setSearch(clean);
        if (clean) saveRecentQuery(clean);
        setSpotlightOpen(false);
        applyFilter(activeStatus, clean);
    };

    /**
     * Animasi memuat transisi maskot detektif (`oi-33-order-inspect.svg`) -> buka detail & bukti pesanan!
     */
    const openOrderWithAnimation = (order) => {
        setSpotlightOpen(false);
        setRejectReason('');
        setProofImgLoaded(false);

        const reduced =
            typeof window !== 'undefined' &&
            window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

        if (reduced) {
            setSelectedOrder(order);
            return;
        }

        if (inspectTimerRef.current) clearTimeout(inspectTimerRef.current);
        setInspectingOrder(order);
        inspectTimerRef.current = setTimeout(() => {
            setInspectingOrder(null);
            setSelectedOrder(order);
        }, 520);
    };

    const handleApprove = (order) => {
        setBusy(true);
        router.post(
            `/orders/${order.id}/approve`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(`Invoice ${order.invoice_code} berhasil di-ACC!`);
                    setSelectedOrder(null);
                },
                onError: () => toast.error('Gagal melakukan ACC pembayaran.'),
                onFinish: () => setBusy(false),
            }
        );
    };

    const handleReject = (order) => {
        setBusy(true);
        router.post(
            `/orders/${order.id}/reject`,
            { reason: rejectReason.trim() || 'Bukti pembayaran belum sesuai.' },
            {
                preserveScroll: true,
                onSuccess: () => {
                    toast.success(`Invoice ${order.invoice_code} ditolak.`);
                    setSelectedOrder(null);
                    setRejectReason('');
                },
                onError: () => toast.error('Gagal menolak pembayaran.'),
                onFinish: () => setBusy(false),
            }
        );
    };

    const summaryCards = [
        {
            key: 'all',
            title: 'Total Semua Pesanan',
            count: counts?.all ?? 0,
            nominal: totals?.all ?? 0,
            mascot: '/assets/mascot/oi-29-kpi-orders.svg',
            bar: 'from-[#121A26] to-[#3B5B82]',
            ring: 'ring-[#1E2E42]/15',
            accentText: 'text-[#121A26]',
        },
        {
            key: 'awaiting_verification',
            title: 'Menunggu ACC Bukti',
            count: counts?.awaiting_verification ?? 0,
            nominal: totals?.awaiting_verification ?? 0,
            mascot: '/assets/mascot/oi-33-order-inspect.svg',
            bar: 'from-[#0EA5E9] to-[#38BDF8]',
            ring: 'ring-[#BAE6FD]',
            accentText: 'text-[#0284C7]',
        },
        {
            key: 'awaiting_payment',
            title: 'Belum Dibayar',
            count: counts?.awaiting_payment ?? 0,
            nominal: totals?.awaiting_payment ?? 0,
            mascot: '/assets/mascot/oi-30-kpi-queue.svg',
            bar: 'from-[#D98A1C] to-[#FCD34D]',
            ring: 'ring-[#FDE68A]',
            accentText: 'text-[#B87110]',
        },
        {
            key: 'completed',
            title: 'Lunas / Sudah ACC',
            count: counts?.completed ?? 0,
            nominal: totals?.completed ?? 0,
            mascot: '/assets/mascot/oi-28-kpi-omzet.svg',
            bar: 'from-[#10B981] to-[#34D399]',
            ring: 'ring-[#A7F3D0]',
            accentText: 'text-[#059669]',
        },
    ];

    const goToPage = (pageNum) => {
        if (!pageNum || pageNum < 1) return;
        applyFilter(activeStatus, search, { page: pageNum });
    };

    return (
        <AppLayout active="orders" breadcrumb="Pesanan & Pembayaran">
            <Head title="Pesanan & Verifikasi Pembayaran" />

            <div className="space-y-5">
                {/* A. HERO BANNER PESANAN & BAYAR (Executive Navy + Maskot Kasir Oi + Shimmer Line) */}
                <section className="oi-hero-enter relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0E1622] via-[#152438] to-[#1A3348] text-white shadow-[0_18px_44px_rgba(18,26,38,0.16)] border border-white/[0.08]">
                    {(isLoadingList || isRefreshing) && (
                        <div className="absolute top-0 inset-x-0 h-[3px] bg-white/10 overflow-hidden z-20">
                            <div className="h-full w-1/2 oi-loader-bar" />
                        </div>
                    )}
                    <div
                        className="oi-orb-1 pointer-events-none absolute -top-20 -right-12 w-64 h-64 rounded-full bg-[#F59E0B]/18 blur-3xl"
                        aria-hidden="true"
                    />
                    <div
                        className="oi-orb-2 pointer-events-none absolute -bottom-24 left-12 w-56 h-56 rounded-full bg-[#10B981]/15 blur-3xl"
                        aria-hidden="true"
                    />
                    <div className="oi-hero-grid pointer-events-none absolute inset-0 opacity-45" aria-hidden="true" />

                    <div className="relative p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
                        <div className="flex items-center gap-4 min-w-0">
                            <div className="relative shrink-0">
                                <div className="w-[68px] h-[68px] sm:w-[82px] sm:h-[82px] rounded-full bg-gradient-to-b from-[#FFFBEB] via-[#FEF3C7] to-[#BAE6FD] ring-[3px] ring-[#F59E0B]/75 flex items-center justify-center p-1 shadow-[0_12px_28px_rgba(245,158,11,0.26)]">
                                    <img
                                        src="/assets/mascot/oi-32-order-cashier.svg"
                                        alt="Maskot Oi Kasir Pesanan"
                                        width={78}
                                        height={78}
                                        className="w-full h-full object-contain select-none"
                                    />
                                </div>
                                <span className="oi-pulse-dot absolute bottom-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-[#10B981] ring-[3px] ring-[#152438]" />
                            </div>
                            <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#10B981]/20 border border-[#10B981]/35 text-[11px] font-bold text-[#6EE7B7]">
                                        <Sparkles className="w-3 h-3" />
                                        Verifikasi Cepat + Cache Instan
                                    </span>
                                </div>
                                <h1 className="text-[21px] sm:text-[26px] font-extrabold tracking-tight leading-tight text-white">
                                    Pesanan &amp; <span className="oi-text-shimmer">Pembayaran</span>
                                </h1>
                                <p className="text-[12.5px] sm:text-[13.5px] text-[#CBD5E1] leading-snug max-w-2xl">
                                    Pantau total nominal transaksi, cek foto bukti QRIS/transfer, dan lakukan ACC langsung — atau lewat chat &amp; telepon WA Owner.
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                            <button
                                type="button"
                                onClick={openSpotlight}
                                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#E89D2C] hover:bg-[#F5B041] text-[#121A26] text-[13px] font-extrabold shadow-lg shadow-[#D98A1C]/25 transition hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer"
                            >
                                <Search className="w-4 h-4" />
                                Cari Invoice / HP
                            </button>
                            <button
                                type="button"
                                onClick={handleRefresh}
                                disabled={isRefreshing || isLoadingList}
                                className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/[0.1] hover:bg-white/[0.18] border border-white/15 text-[13px] font-semibold text-white transition disabled:opacity-60 cursor-pointer"
                            >
                                <RefreshCw className={`w-4 h-4 text-[#FCD34D] ${isRefreshing ? 'animate-spin' : ''}`} />
                                <span>{isRefreshing ? 'Memuat...' : 'Perbarui'}</span>
                            </button>
                        </div>
                    </div>
                </section>

                {/* B. 4 KARTU RINGKASAN TOTAL NOMINAL & JUMLAH PESANAN (Klik langsung filter!) */}
                <section aria-label="Ringkasan Total Pembayaran" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    {summaryCards.map((card) => {
                        const isActive = activeStatus === card.key;
                        return (
                            <button
                                key={card.key}
                                type="button"
                                onClick={() => applyFilter(card.key)}
                                className={`group text-left oi-card overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:shadow-md cursor-pointer ${
                                    isActive ? 'ring-2 ring-[#D98A1C] border-[#D98A1C]/60' : ''
                                }`}
                            >
                                <div className={`h-1 w-full bg-gradient-to-r ${card.bar}`} />
                                <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
                                    <div className="min-w-0">
                                        <div className="text-[12px] font-semibold text-slate-500 truncate">
                                            {card.title}
                                        </div>
                                        <div className="mt-1.5 text-[19px] sm:text-[21px] font-extrabold text-[#121A26] tabular-nums tracking-tight truncate">
                                            {formatRp(card.nominal)}
                                        </div>
                                        <div className={`mt-1 text-[11.5px] font-bold tabular-nums ${card.accentText}`}>
                                            {formatNumber(card.count)} pesanan
                                        </div>
                                    </div>
                                    <span
                                        className={`w-12 h-12 rounded-2xl overflow-hidden bg-[#F8FAFC] ring-1 ${card.ring} shrink-0 flex items-center justify-center p-0.5 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3`}
                                    >
                                        <img
                                            src={card.mascot}
                                            alt=""
                                            width={46}
                                            height={46}
                                            className="w-full h-full object-contain select-none"
                                        />
                                    </span>
                                </div>
                            </button>
                        );
                    })}
                </section>

                {/* C. FILTER TABS + INTERACTIVE SPOTLIGHT SEARCH TRIGGER */}
                <div className="oi-card p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0 flex-1 min-w-0">
                        {TABS.map((t) => {
                            const active = activeStatus === t.key;
                            const count = counts?.[t.key] ?? 0;
                            return (
                                <button
                                    key={t.key}
                                    type="button"
                                    onClick={() => applyFilter(t.key)}
                                    className={`px-3.5 py-2 rounded-xl text-[12.5px] font-bold whitespace-nowrap transition cursor-pointer shrink-0 ${
                                        active
                                            ? 'bg-[#121A26] text-white shadow-sm'
                                            : 'bg-[#F1F5F9] text-slate-600 hover:bg-[#E2E8F0]'
                                    }`}
                                >
                                    {t.label}{' '}
                                    <span className={`ml-1 tabular-nums ${active ? 'text-[#FCD34D]' : 'text-slate-400'}`}>
                                        {count}
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    {/* Klik kotak pencarian -> Terbang animasi ke tengah layar dengan Maskot Detektif Searching! */}
                    <div className="flex items-center gap-2 w-full lg:w-auto shrink-0">
                        <button
                            ref={searchTriggerRef}
                            type="button"
                            onClick={openSpotlight}
                            className="group flex-1 lg:w-64 xl:w-72 flex items-center justify-between gap-2.5 pl-3 pr-2.5 py-2 rounded-xl border border-[#CBD5E1] hover:border-[#D98A1C] bg-[#F8FAFC] hover:bg-[#FFFBF2] text-left transition cursor-pointer shadow-2xs"
                        >
                            <span className="flex items-center gap-2 min-w-0">
                                <Search className="w-4 h-4 text-[#D98A1C] shrink-0 group-hover:scale-110 transition-transform" />
                                <span className={`text-[13px] truncate ${search ? 'font-bold text-[#121A26]' : 'text-slate-400'}`}>
                                    {search ? `Filter: "${search}"` : 'Cari invoice, nama, atau no HP...'}
                                </span>
                            </span>
                            <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md bg-white border border-[#E2E8F0] text-[10px] font-bold text-slate-400 shrink-0">
                                Ctrl K
                            </kbd>
                        </button>
                        {search && (
                            <button
                                type="button"
                                onClick={() => {
                                    setSearch('');
                                    setSpotlightQuery('');
                                    applyFilter(activeStatus, '');
                                }}
                                title="Hapus pencarian"
                                aria-label="Hapus filter pencarian"
                                className="p-2.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 transition cursor-pointer shrink-0"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        )}
                    </div>
                </div>

                {/* D. DAFTAR PESANAN (Dengan Shape-Matched Scale Loader / Skeleton Shimmer!) */}
                {isLoadingList ? (
                    <OrderGridSkeleton count={6} />
                ) : rows.length === 0 ? (
                    <div className="oi-card p-10 text-center flex flex-col items-center">
                        <img
                            src="/assets/mascot/oi-34-mascot-searching.svg"
                            alt="Tidak ada pesanan ditemukan"
                            width={128}
                            height={108}
                            className="w-32 h-28 object-contain mb-2 select-none"
                        />
                        <h3 className="text-[16px] font-extrabold text-[#121A26]">
                            {search ? `Tidak ditemukan pesanan untuk "${search}"` : 'Belum ada pesanan di filter ini'}
                        </h3>
                        <p className="text-[13px] text-slate-500 mt-1 max-w-sm">
                            {search
                                ? 'Coba kata kunci invoice, nama pembeli, atau nomor WhatsApp yang lain.'
                                : 'Pesanan dari WhatsApp atau Landing Page akan tampil otomatis di sini.'}
                        </p>
                        {search && (
                            <button
                                type="button"
                                onClick={() => {
                                    setSearch('');
                                    setSpotlightQuery('');
                                    applyFilter('all', '');
                                }}
                                className="mt-4 px-4 py-2 rounded-xl bg-[#121A26] hover:bg-[#1E2E42] text-white text-[12.5px] font-bold cursor-pointer transition"
                            >
                                Tampilkan Semua Pesanan
                            </button>
                        )}
                    </div>
                ) : (
                    <>
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                            {rows.map((order) => {
                                const accentBar =
                                    order.status === 'completed' || order.status === 'approved'
                                        ? 'from-[#10B981] to-[#34D399]'
                                        : order.status === 'rejected'
                                          ? 'from-[#DC2626] to-[#FB7185]'
                                          : order.status === 'awaiting_verification' || order.status === 'pending_approval'
                                            ? 'from-[#0EA5E9] to-[#38BDF8]'
                                            : 'from-[#D98A1C] to-[#FCD34D]';

                                return (
                                    <article
                                        key={order.id}
                                        className="group oi-hero-enter oi-card overflow-hidden flex flex-col justify-between hover:-translate-y-1 hover:border-[#D98A1C]/65 hover:shadow-lg transition-all duration-300"
                                    >
                                        <div className={`h-1 w-full bg-gradient-to-r ${accentBar}`} />
                                        <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                                            <div className="space-y-3">
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <div className="inline-flex items-center gap-1.5 text-[12px] font-extrabold text-[#B87110] font-mono">
                                                            <Receipt className="w-3.5 h-3.5 shrink-0" />
                                                            <span className="truncate">{order.invoice_code}</span>
                                                        </div>
                                                        <div className="text-[15px] font-extrabold text-[#121A26] mt-0.5 truncate">
                                                            {order.customer.name}
                                                        </div>
                                                        <div className="text-[12px] text-slate-500 tabular-nums">
                                                            +{order.customer.phone}
                                                        </div>
                                                    </div>
                                                    <StatusPill status={order.status} label={order.status_label} />
                                                </div>

                                                <div className="flex items-center justify-between gap-2 text-[12px] text-slate-600">
                                                    <span className="inline-flex items-center gap-1.5 truncate">
                                                        <MapPin className="w-3.5 h-3.5 text-[#D98A1C] shrink-0" />
                                                        <span className="truncate">
                                                            {order.branch.name} ({order.branch.city})
                                                        </span>
                                                    </span>
                                                    {order.has_proof && (
                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#059669] text-[10.5px] font-bold shrink-0">
                                                            Ada Bukti
                                                        </span>
                                                    )}
                                                </div>

                                                <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 space-y-1.5 text-[12.5px]">
                                                    {order.items.slice(0, 3).map((item, idx) => (
                                                        <div key={idx} className="flex justify-between gap-2">
                                                            <span className="truncate text-slate-700">
                                                                {item.product_name} × {item.quantity} {item.unit}
                                                            </span>
                                                            <span className="font-semibold text-[#121A26] tabular-nums shrink-0">
                                                                {formatRp(item.subtotal)}
                                                            </span>
                                                        </div>
                                                    ))}
                                                    {order.items.length > 3 && (
                                                        <div className="text-[11px] font-semibold text-slate-400">
                                                            +{order.items.length - 3} produk lainnya
                                                        </div>
                                                    )}
                                                    <div className="pt-2 mt-1 border-t border-[#E2E8F0] flex items-center justify-between font-extrabold text-[#121A26]">
                                                        <span className="inline-flex items-center gap-1 text-[12px] text-slate-500 font-bold">
                                                            <Wallet className="w-3.5 h-3.5 text-[#D98A1C]" />
                                                            Total Bayar
                                                        </span>
                                                        <span className="text-[14.5px] text-[#B87110] tabular-nums">
                                                            {formatRp(order.total)}
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>

                                            <button
                                                type="button"
                                                onClick={() => openOrderWithAnimation(order)}
                                                className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#121A26] hover:bg-[#1E2E42] text-white text-[12.5px] font-bold shadow-xs transition active:scale-[0.98] cursor-pointer"
                                            >
                                                <Eye className="w-4 h-4 text-[#FCD34D]" />
                                                <span>{order.has_proof ? 'Cek Bukti & Total ACC' : 'Lihat Detail & Total'}</span>
                                                <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                                            </button>
                                        </div>
                                    </article>
                                );
                            })}
                        </div>

                        {/* Pagination Bar (jika > 20 pesanan) */}
                        {(orders?.last_page ?? 1) > 1 && (
                            <div className="oi-card px-4 py-3 flex items-center justify-between gap-3">
                                <span className="text-[12px] text-slate-500 tabular-nums">
                                    Halaman <strong className="text-[#121A26]">{orders.current_page}</strong> dari{' '}
                                    <strong className="text-[#121A26]">{orders.last_page}</strong> ({orders.total} pesanan)
                                </span>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        disabled={!orders.prev_page_url || isLoadingList}
                                        onClick={() => goToPage(orders.current_page - 1)}
                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[12px] font-bold text-[#121A26] disabled:opacity-45 cursor-pointer"
                                    >
                                        <ChevronLeft className="w-3.5 h-3.5" />
                                        Sebelumnya
                                    </button>
                                    <button
                                        type="button"
                                        disabled={!orders.next_page_url || isLoadingList}
                                        onClick={() => goToPage(orders.current_page + 1)}
                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#121A26] hover:bg-[#1E2E42] text-white text-[12px] font-bold disabled:opacity-45 cursor-pointer"
                                    >
                                        Berikutnya
                                        <ChevronRight className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>

            {/* E. CENTER-FLY SPOTLIGHT SEARCH MODAL (Dengan Maskot Detektif Lagi Searching-Searching!) */}
            {spotlightOpen && (
                <div
                    className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-6 pt-10 sm:pt-6"
                    style={{ '--oi-sdx': spotlightOrigin.dx, '--oi-sdy': spotlightOrigin.dy }}
                >
                    <div
                        className="fixed inset-0 bg-[#0B1220]/55 backdrop-blur-sm oi-backdrop-in"
                        onClick={() => setSpotlightOpen(false)}
                        aria-hidden="true"
                    />
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-label="Pencarian Cepat Invoice, Nama, dan Nomor HP"
                        className="oi-spotlight-enter relative z-10 w-full max-w-[600px] rounded-3xl bg-white border border-[#E2E8F0] shadow-[0_32px_90px_rgba(11,18,32,0.45)] overflow-hidden"
                    >
                        {/* Header Spotlight dengan Maskot Detektif Oi Lagi Searching-Searching! */}
                        <div className="relative px-5 pt-5 pb-4 bg-gradient-to-r from-[#0F172A] via-[#15253B] to-[#0E3A4A] text-white overflow-hidden">
                            <div
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] oi-forecast-ribbon"
                            />
                            <div className="relative flex items-center justify-between gap-3">
                                <div className="flex items-center gap-3.5 min-w-0">
                                    <div className="w-16 h-14 sm:w-[76px] sm:h-[64px] rounded-2xl bg-gradient-to-b from-[#FFFBEB] via-[#E0F2FE] to-[#BAE6FD] ring-2 ring-[#F59E0B]/80 flex items-center justify-center p-1 shrink-0 shadow-md">
                                        <img
                                            src="/assets/mascot/oi-34-mascot-searching.svg"
                                            alt="Maskot detektif Oi sedang mencari pesanan"
                                            width={72}
                                            height={60}
                                            className="w-full h-full object-contain select-none"
                                        />
                                    </div>
                                    <div className="min-w-0">
                                        <span className="inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wider text-[#FCD34D]">
                                            <Sparkles className="w-3 h-3 text-[#38BDF8]" />
                                            Pencarian Pintar Pesanan
                                        </span>
                                        <h2 className="text-[16px] sm:text-[18px] font-extrabold leading-tight mt-0.5">
                                            Cari Invoice, Nama, atau No HP
                                        </h2>
                                        <p className="text-[11.5px] text-[#CBD5E1]/90 mt-0.5">
                                            {spotlightLoading
                                                ? 'Oi Detektif lagi mencari di server...'
                                                : 'Ketik kode INV, nama pembeli, atau nomor WA — hasil langsung muncul!'}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setSpotlightOpen(false)}
                                    aria-label="Tutup pencarian"
                                    className="p-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.18] text-[#E2E8F0] hover:text-white transition cursor-pointer shrink-0"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            {/* Input Spotlight Besar di Tengah */}
                            <form onSubmit={handleSpotlightSubmit} className="mt-4 flex items-center gap-2">
                                <div className="relative flex-1">
                                    <Search className="w-4.5 h-4.5 text-[#F59E0B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                    <input
                                        ref={spotlightInputRef}
                                        type="text"
                                        value={spotlightQuery}
                                        onChange={(e) => setSpotlightQuery(e.target.value)}
                                        placeholder="Contoh: INV-2026, Budi, atau 0812..."
                                        className="w-full pl-10 pr-9 py-3 rounded-2xl bg-white text-[#0F172A] placeholder:text-slate-400 text-[16px] sm:text-[14px] font-semibold focus:outline-none focus:ring-2 focus:ring-[#F59E0B]"
                                    />
                                    {spotlightQuery && (
                                        <button
                                            type="button"
                                            onClick={() => setSpotlightQuery('')}
                                            aria-label="Bersihkan kata kunci"
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>
                                    )}
                                </div>
                                <button
                                    type="submit"
                                    className="h-[46px] px-4 rounded-2xl bg-[#E89D2C] hover:bg-[#F5B041] text-[#121A26] font-extrabold text-[13px] shrink-0 transition cursor-pointer shadow-md"
                                >
                                    Terapkan
                                </button>
                            </form>
                        </div>

                        {/* Body Hasil Pencarian Real-Time + Riwayat Pencarian */}
                        <div className="max-h-[54dvh] overflow-y-auto p-4 bg-[#F4F6F9] space-y-3">
                            {recentQueries.length > 0 && !spotlightQuery.trim() && (
                                <div className="space-y-1.5">
                                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
                                        <History className="w-3.5 h-3.5" />
                                        Pencarian Terakhir
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                        {recentQueries.map((rq) => (
                                            <button
                                                key={rq}
                                                type="button"
                                                onClick={() => setSpotlightQuery(rq)}
                                                className="px-2.5 py-1 rounded-full bg-white border border-[#E2E8F0] hover:border-[#D98A1C] hover:bg-[#FDF3E3] text-[11.5px] font-semibold text-[#1E2E42] transition cursor-pointer"
                                            >
                                                {rq}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {spotlightLoading && spotlightResults.length === 0 ? (
                                <div className="space-y-2.5 py-2">
                                    {Array.from({ length: 3 }).map((_, i) => (
                                        <div key={i} className="rounded-xl bg-white p-3.5 border border-[#E2E8F0] flex items-center justify-between gap-3">
                                            <div className="space-y-2 flex-1">
                                                <div className="oi-skeleton h-3.5 w-28" />
                                                <div className="oi-skeleton h-3 w-44" />
                                            </div>
                                            <div className="oi-skeleton h-6 w-24 rounded-full" />
                                        </div>
                                    ))}
                                </div>
                            ) : spotlightResults.length === 0 ? (
                                <div className="py-6 text-center">
                                    <img
                                        src="/assets/mascot/oi-34-mascot-searching.svg"
                                        alt="Tidak ditemukan"
                                        width={96}
                                        height={80}
                                        className="w-24 h-20 mx-auto object-contain mb-1.5"
                                    />
                                    <p className="text-[13.5px] font-bold text-[#121A26]">
                                        Belum ketemu invoice atau pembeli "{spotlightQuery}"
                                    </p>
                                    <p className="text-[12px] text-slate-500 mt-0.5">
                                        Coba cek ejaan nomor invoice, nama, atau angka belakang nomor HP.
                                    </p>
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 px-1">
                                        <span>
                                            {spotlightQuery.trim()
                                                ? `Hasil cocok (${spotlightResults.length})`
                                                : 'Pesanan Terbaru — Klik untuk langsung cek bukti & total'}
                                        </span>
                                        {spotlightLoading && (
                                            <span className="inline-flex items-center gap-1 text-[#0284C7]">
                                                <RefreshCw className="w-3 h-3 animate-spin" />
                                                Sinkron...
                                            </span>
                                        )}
                                    </div>
                                    {spotlightResults.map((item) => (
                                        <button
                                            key={item.id}
                                            type="button"
                                            onClick={() => {
                                                if (spotlightQuery.trim()) saveRecentQuery(spotlightQuery);
                                                openOrderWithAnimation(item);
                                            }}
                                            className="w-full text-left rounded-2xl bg-white hover:bg-[#FFFBF2] border border-[#E2E8F0] hover:border-[#D98A1C] p-3.5 flex items-center justify-between gap-3 transition cursor-pointer shadow-2xs"
                                        >
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className="font-mono text-[12px] font-extrabold text-[#B87110]">
                                                        {item.invoice_code}
                                                    </span>
                                                    <StatusPill status={item.status} label={item.status_label} />
                                                </div>
                                                <div className="text-[13.5px] font-bold text-[#121A26] mt-0.5 truncate">
                                                    {item.customer.name}{' '}
                                                    <span className="font-normal text-slate-500">· +{item.customer.phone}</span>
                                                </div>
                                                <div className="text-[11.5px] text-slate-500 mt-0.5 truncate">
                                                    {item.branch.name} · {item.items?.length || 0} item
                                                </div>
                                            </div>
                                            <div className="text-right shrink-0">
                                                <div className="text-[14px] font-extrabold text-[#121A26] tabular-nums">
                                                    {formatRp(item.total)}
                                                </div>
                                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0284C7] mt-0.5">
                                                    Cek Bukti <ArrowRight className="w-3 h-3" />
                                                </span>
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* F. STAGE TRANSISI ANIMASI CEK BUKTI PESANAN (Maskot Detektif Scan Bukti -> Morph ke Modal!) */}
            {inspectingOrder && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div className="fixed inset-0 bg-[#0B1220]/55 backdrop-blur-sm oi-backdrop-in" aria-hidden="true" />
                    <div className="oi-inspect-pop relative z-10 flex flex-col items-center pointer-events-none">
                        <div className="relative flex items-center justify-center">
                            <span className="oi-ripple-burst absolute w-36 h-36 rounded-full border-2 border-[#38BDF8]/80" />
                            <span
                                className="oi-ripple-burst absolute w-36 h-36 rounded-full border-2 border-[#FBBF24]/75"
                                style={{ animationDelay: '0.16s' }}
                            />
                            <div className="w-40 h-40 rounded-full bg-gradient-to-b from-[#FFFFFF] via-[#E0F2FE] to-[#BAE6FD] ring-4 ring-[#F59E0B]/80 shadow-[0_24px_65px_rgba(14,165,233,0.4)] flex items-center justify-center p-2">
                                <img
                                    src="/assets/mascot/oi-33-order-inspect.svg"
                                    alt="Membuka bukti dan total pesanan"
                                    width={150}
                                    height={150}
                                    className="w-full h-full object-contain"
                                />
                            </div>
                        </div>
                        <div className="mt-4 px-4 py-1.5 rounded-full bg-[#121A26]/95 border border-[#38BDF8]/40 text-[12.5px] font-bold text-white shadow-xl flex items-center gap-2">
                            <Sparkles className="w-3.5 h-3.5 text-[#FCD34D]" />
                            <span>
                                Membuka berkas {inspectingOrder.invoice_code} · {formatRp(inspectingOrder.total)}
                            </span>
                        </div>
                    </div>
                </div>
            )}

            {/* G. PROOF, TOTAL BREAKDOWN & ACC MODAL (Desktop Glass Modal / Mobile Bottom Sheet) */}
            <AppModal
                open={Boolean(selectedOrder)}
                onClose={() => {
                    setSelectedOrder(null);
                    setRejectReason('');
                }}
                title={selectedOrder ? `Invoice ${selectedOrder.invoice_code}` : 'Detail Pesanan'}
                subtitle={selectedOrder ? `${selectedOrder.customer.name} (+${selectedOrder.customer.phone}) · ${selectedOrder.branch.name}` : ''}
                footer={
                    selectedOrder && isOwner && !['completed', 'approved'].includes(selectedOrder.status) ? (
                        <div className="flex flex-col sm:flex-row gap-2 w-full">
                            <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleReject(selectedOrder)}
                                className="flex-1 py-2.5 px-4 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-[13px] font-bold cursor-pointer disabled:opacity-60"
                            >
                                Tolak
                            </button>
                            <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleApprove(selectedOrder)}
                                className="flex-1 py-2.5 px-4 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-[13px] font-bold cursor-pointer disabled:opacity-60"
                            >
                                {busy ? 'Memproses...' : 'ACC Pembayaran & Potong Stok'}
                            </button>
                        </div>
                    ) : null
                }
            >
                {selectedOrder && (
                    <div className="space-y-4">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                            <StatusPill status={selectedOrder.status} label={selectedOrder.status_label} />
                            <span className="text-[12px] text-slate-500 tabular-nums">
                                {selectedOrder.created_at ? formatDateTime(selectedOrder.created_at) : ''}
                            </span>
                        </div>

                        {/* Kotak Rincian Total Pembayaran Super Jelas! */}
                        <div className="rounded-2xl border border-[#F5D099] bg-gradient-to-br from-[#FFFBF2] to-white p-4 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[11.5px] font-extrabold uppercase tracking-wider text-[#B87110]">
                                    Rincian &amp; Total Pembayaran
                                </span>
                                <span className="text-[11.5px] font-bold text-slate-500 uppercase">
                                    Metode: {selectedOrder.payment_method || 'Belum dipilih'}
                                </span>
                            </div>
                            <div className="space-y-1.5 text-[12.5px]">
                                {(selectedOrder.items ?? []).map((item, idx) => (
                                    <div key={idx} className="flex justify-between gap-2 text-slate-700">
                                        <span>
                                            {item.product_name} × {item.quantity} {item.unit}
                                        </span>
                                        <span className="font-semibold text-[#121A26] tabular-nums">
                                            {formatRp(item.subtotal)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                            <div className="pt-2.5 border-t border-[#F5D099]/70 flex items-center justify-between">
                                <span className="text-[13px] font-extrabold text-[#121A26]">Total Tagihan</span>
                                <span className="text-[19px] font-extrabold text-[#B87110] tabular-nums">
                                    {formatRp(selectedOrder.total)}
                                </span>
                            </div>
                        </div>

                        {/* Foto Bukti Pembayaran dengan Skeleton Shimmer saat memuat */}
                        {selectedOrder.proof_url ? (
                            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2.5">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="text-[11.5px] font-extrabold text-slate-600 uppercase">
                                        Bukti Pembayaran ({selectedOrder.payment_method?.toUpperCase() || 'TRANSFER'})
                                    </div>
                                    <a
                                        href={selectedOrder.proof_url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-[11.5px] font-bold text-[#0284C7] hover:underline"
                                    >
                                        Ukuran Penuh <ExternalLink className="w-3 h-3" />
                                    </a>
                                </div>
                                <div className="relative rounded-xl overflow-hidden bg-white border border-[#E2E8F0] min-h-[160px] flex items-center justify-center">
                                    {!proofImgLoaded && (
                                        <div className="absolute inset-0 oi-skeleton rounded-none" aria-label="Memuat foto bukti" />
                                    )}
                                    <img
                                        src={selectedOrder.proof_url}
                                        alt="Bukti pembayaran"
                                        onLoad={() => setProofImgLoaded(true)}
                                        onError={() => setProofImgLoaded(true)}
                                        className="w-full max-h-72 object-contain"
                                    />
                                </div>
                                {selectedOrder.payment_proof_note && (
                                    <p className="text-[12px] text-slate-600">
                                        Catatan pembeli: <strong>{selectedOrder.payment_proof_note}</strong>
                                    </p>
                                )}
                            </div>
                        ) : (
                            <div className="rounded-2xl bg-[#FDF3E3] border border-[#F5D099] p-4 flex items-center gap-3">
                                <img
                                    src="/assets/mascot/oi-33-order-inspect.svg"
                                    alt=""
                                    width={52}
                                    height={52}
                                    className="w-13 h-13 object-contain shrink-0"
                                />
                                <div className="text-[12.5px] text-[#8A5308]">
                                    <div className="font-bold">Belum ada foto bukti pembayaran</div>
                                    <div className="text-[11.5px] opacity-85 mt-0.5">
                                        Pembeli belum mengunggah bukti transfer/QRIS melalui link pembayaran.
                                    </div>
                                </div>
                            </div>
                        )}

                        {selectedOrder.verified_by_name && (
                            <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3.5 py-2.5 text-[12px] text-[#065F46] font-medium">
                                Diverifikasi oleh <strong>{selectedOrder.verified_by_name}</strong>
                                {selectedOrder.verified_at ? ` · ${formatDateTime(selectedOrder.verified_at)}` : ''}
                            </div>
                        )}

                        {selectedOrder.rejection_reason && (
                            <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-[12px] text-[#991B1B] font-medium">
                                Alasan penolakan: <strong>{selectedOrder.rejection_reason}</strong>
                            </div>
                        )}

                        {isOwner && !['completed', 'approved'].includes(selectedOrder.status) && (
                            <div>
                                <label className="block text-[12px] font-semibold text-slate-700 mb-1">
                                    Alasan jika menolak (opsional)
                                </label>
                                <input
                                    type="text"
                                    value={rejectReason}
                                    onChange={(e) => setRejectReason(e.target.value)}
                                    placeholder="Mis. Nominal transfer kurang / foto buram"
                                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-[13px] focus:outline-none focus:border-[#D98A1C]"
                                />
                            </div>
                        )}
                    </div>
                )}
            </AppModal>
        </AppLayout>
    );
}
