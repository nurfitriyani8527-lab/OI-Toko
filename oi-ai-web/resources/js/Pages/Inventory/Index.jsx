import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { toast } from 'sonner';
import {
    ArrowRight,
    Boxes,
    Building2,
    Clock,
    History,
    MapPin,
    Minus,
    Plus,
    RefreshCw,
    RotateCcw,
    Search,
    SlidersHorizontal,
    Sparkles,
    Tag,
    X,
    XCircle,
} from 'lucide-react';
import AppLayout from '../../Layouts/AppLayout';
import AppModal from '../../Components/AppModal';
import SearchableSelect from '../../Components/SearchableSelect';
import { formatDateTime, formatNumber, formatRp } from '../../lib/format';

const STATUS_OPTIONS = [
    { key: '', label: 'Semua' },
    { key: 'safe', label: 'Aman' },
    { key: 'low', label: 'Menipis' },
    { key: 'empty', label: 'Habis' },
];

const MOVEMENT_META = {
    in: { label: 'Masuk', cls: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]' },
    out: { label: 'Keluar', cls: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]' },
    order: { label: 'Pesanan', cls: 'bg-[#F1F5F9] text-[#1E2E42] border-[#CBD5E1]' },
    adjustment: { label: 'Penyesuaian', cls: 'bg-[#FDF3E3] text-[#8A5308] border-[#F5D099]' },
};

const QUICK_QTY_CHIPS = [10, 25, 50, 100];
const INV_CACHE_PREFIX = 'oi_inv_cache_v1_';
const INV_RECENT_Q_PREFIX = 'oi_inv_recent_q_v1_';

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
        // ignore storage quota errors
    }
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

function getStockStatus(quantity, minThreshold) {
    const qty = Number(quantity ?? 0);
    const min = Number(minThreshold ?? 0);
    if (qty <= 0) return 'empty';
    if (qty < min) return 'low';
    return 'safe';
}

function StatusBadge({ quantity, minThreshold }) {
    const status = getStockStatus(quantity, minThreshold);
    if (status === 'empty') {
        return (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-[#DC2626]" aria-hidden="true" />
                Habis
            </span>
        );
    }
    if (status === 'low') {
        return (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FDF3E3] text-[#8A5308] border border-[#F5D099] whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-[#D98A1C]" aria-hidden="true" />
                Menipis
            </span>
        );
    }
    return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" aria-hidden="true" />
            Aman
        </span>
    );
}

function dedupeById(prevRows, nextRows) {
    const map = new Map();
    for (const r of prevRows) map.set(r.id, r);
    for (const r of nextRows) map.set(r.id, r);
    return Array.from(map.values());
}

function TableSkeleton({ rows = 6 }) {
    return (
        <div className="p-5 space-y-3" aria-label="Memuat tabel stok">
            {Array.from({ length: rows }).map((_, i) => (
                <div key={i} className="grid grid-cols-12 gap-3 items-center">
                    <div className="oi-skeleton h-9 col-span-4 rounded-xl" />
                    <div className="oi-skeleton h-9 col-span-3 rounded-xl" />
                    <div className="oi-skeleton h-9 col-span-2 rounded-xl" />
                    <div className="oi-skeleton h-6 col-span-2 rounded-full" />
                    <div className="oi-skeleton h-8 col-span-1 rounded-xl" />
                </div>
            ))}
        </div>
    );
}

function MobileCardSkeleton({ cards = 4 }) {
    return (
        <div className="p-4 space-y-3" aria-label="Memuat daftar stok">
            {Array.from({ length: cards }).map((_, i) => (
                <div key={i} className="p-4 rounded-2xl border border-[#E2E8F0] space-y-3 bg-white">
                    <div className="flex justify-between gap-3">
                        <div className="oi-skeleton h-4 w-36" />
                        <div className="oi-skeleton h-5 w-16 rounded-full" />
                    </div>
                    <div className="oi-skeleton h-3 w-44" />
                    <div className="flex justify-between items-center pt-2 border-t border-[#F1F5F9]">
                        <div className="oi-skeleton h-6 w-24" />
                        <div className="oi-skeleton h-8 w-20 rounded-xl" />
                    </div>
                </div>
            ))}
        </div>
    );
}

export default function InventoryIndex({
    initialTab,
    branches = [],
    regions = [],
    categories = [],
    products = [],
    summary: initialSummary,
    initialStocks,
    initialMovements,
}) {
    const { auth } = usePage().props;
    const user = auth?.user;
    const isBranchAdmin = user?.role === 'branch_admin';

    const invCacheKey = `${INV_CACHE_PREFIX}${user?.id || 'guest'}`;
    const recentQKey = `${INV_RECENT_Q_PREFIX}${user?.id || 'guest'}`;

    const [tab, setTab] = useState(initialTab || 'stocks');
    const [summary, setSummary] = useState(initialSummary || {});
    const [stocks, setStocks] = useState(initialStocks || { data: [], current_page: 1, last_page: 1, total: 0 });
    const [movements, setMovements] = useState(initialMovements || { data: [], current_page: 1, last_page: 1, total: 0 });

    const [loading, setLoading] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [fetchError, setFetchError] = useState('');
    const [lastUpdated, setLastUpdated] = useState(() => formatTimeHMS(new Date()));

    // Filters
    const [search, setSearch] = useState('');
    const [region, setRegion] = useState('');
    const [branchId, setBranchId] = useState(isBranchAdmin && branches[0]?.id ? String(branches[0].id) : '');
    const [category, setCategory] = useState('');
    const [statusFilter, setStatusFilter] = useState('');

    // Center-Fly Spotlight Product Search State
    const [spotlightOpen, setSpotlightOpen] = useState(false);
    const [spotlightOrigin, setSpotlightOrigin] = useState({ dx: '-120px', dy: '-70px' });
    const [spotlightQuery, setSpotlightQuery] = useState('');
    const [spotlightResults, setSpotlightResults] = useState([]);
    const [spotlightLoading, setSpotlightLoading] = useState(false);
    const [recentQueries, setRecentQueries] = useState(() => readJsonStorage(recentQKey, []));

    // Animated "Ubah" / "Ubah Stok" launch stage -> Modal
    const [launchingAdjust, setLaunchingAdjust] = useState(null); // { title, subtitle } | null
    const [adjustOpen, setAdjustOpen] = useState(false);
    const [adjustForm, setAdjustForm] = useState({
        branch_id: branches[0]?.id || '',
        product_id: products[0]?.id || '',
        mode: 'add',
        quantity: '',
        note: '',
    });
    const [adjustRowPreview, setAdjustRowPreview] = useState(null);
    const [adjustErrors, setAdjustErrors] = useState({});
    const [saving, setSaving] = useState(false);

    const filterAbortRef = useRef(null);
    const appendAbortRef = useRef(null);
    const spotlightAbortRef = useRef(null);
    const launchTimerRef = useRef(null);
    const firstMountRef = useRef(true);
    const sentinelRef = useRef(null);
    const searchTriggerRef = useRef(null);
    const spotlightInputRef = useRef(null);

    const stockRows = useMemo(() => stocks?.data ?? [], [stocks]);
    const movementRows = useMemo(() => movements?.data ?? [], [movements]);

    // Sync props when Inertia updates summary or initialStocks after adjust()
    useEffect(() => {
        if (initialSummary) setSummary(initialSummary);
    }, [initialSummary]);

    // Cache daftar stok awal ke localStorage agar pencarian Spotlight 0ms instan!
    useEffect(() => {
        if (stockRows.length > 0 && !search && !region && !category && !statusFilter) {
            writeJsonStorage(invCacheKey, stockRows.slice(0, 36));
        }
    }, [stockRows, search, region, category, statusFilter, invCacheKey]);

    // Preload maskot Inventory agar animasi pertama 0ms tanpa kedip
    useEffect(() => {
        if (typeof window === 'undefined') return;
        [
            '/assets/mascot/oi-40-inv-warehouse.svg',
            '/assets/mascot/oi-41-inv-adjust.svg',
            '/assets/mascot/oi-42-kpi-safe.svg',
            '/assets/mascot/oi-34-mascot-searching.svg',
        ].forEach((src) => {
            const im = new window.Image();
            im.src = src;
        });
    }, []);

    useEffect(() => {
        return () => {
            if (filterAbortRef.current) filterAbortRef.current.abort();
            if (appendAbortRef.current) appendAbortRef.current.abort();
            if (spotlightAbortRef.current) spotlightAbortRef.current.abort();
            if (launchTimerRef.current) clearTimeout(launchTimerRef.current);
        };
    }, []);

    const branchOptions = useMemo(
        () =>
            branches
                .filter((b) => !region || b.region === region)
                .map((b) => ({
                    value: b.id,
                    label: b.name,
                    sublabel: `${b.code} · ${b.region}`,
                })),
        [branches, region]
    );

    const regionOptions = useMemo(() => regions.map((r) => ({ value: r, label: r })), [regions]);
    const categoryOptions = useMemo(() => categories.map((c) => ({ value: c, label: c })), [categories]);
    const productOptions = useMemo(
        () =>
            products.map((p) => ({
                value: p.id,
                label: p.name,
                sublabel: `${p.sku} · ${p.category} · ${p.unit}`,
            })),
        [products]
    );

    const activeFilterCount = useMemo(() => {
        let count = 0;
        if (search.trim()) count++;
        if (region) count++;
        if (branchId && !isBranchAdmin) count++;
        if (category) count++;
        if (statusFilter) count++;
        return count;
    }, [search, region, branchId, category, statusFilter, isBranchAdmin]);

    const fetchData = useCallback(
        async (targetTab, page = 1, { append = false, manual = false } = {}) => {
            const refBucket = append ? appendAbortRef : filterAbortRef;
            if (refBucket.current) refBucket.current.abort();
            // Jika filter baru masuk, batalkan juga append lama agar tidak menimpa hasil baru!
            if (!append && appendAbortRef.current) {
                appendAbortRef.current.abort();
                setLoadingMore(false);
            }

            const controller = new AbortController();
            refBucket.current = controller;

            if (append) {
                setLoadingMore(true);
            } else {
                setLoading(true);
                if (manual) setRefreshing(true);
            }
            setFetchError('');

            try {
                const params = new URLSearchParams({
                    type: targetTab,
                    page: String(page),
                });
                if (manual) params.set('fresh', '1');

                if (targetTab === 'stocks') {
                    if (search.trim()) params.set('search', search.trim());
                    if (region) params.set('region', region);
                    if (branchId) params.set('branch_id', String(branchId));
                    if (category) params.set('category', category);
                    if (statusFilter) params.set('status', statusFilter);
                } else {
                    if (branchId) params.set('branch_id', String(branchId));
                    if (search.trim()) params.set('search', search.trim());
                }

                const res = await fetch(`/inventory/data?${params.toString()}`, {
                    headers: { Accept: 'application/json' },
                    signal: controller.signal,
                });
                if (!res.ok) {
                    throw new Error('Gagal memuat data inventori dari server.');
                }
                const json = await res.json();

                if (targetTab === 'movements') {
                    setMovements((prev) =>
                        append ? { ...json, data: dedupeById(prev?.data ?? [], json?.data ?? []) } : json
                    );
                } else {
                    setStocks((prev) =>
                        append ? { ...json, data: dedupeById(prev?.data ?? [], json?.data ?? []) } : json
                    );
                }

                setLastUpdated(formatTimeHMS(new Date()));
                if (manual) {
                    router.reload({ only: ['summary'], preserveScroll: true, preserveState: true });
                    toast.success('Data stok berhasil diperbarui.');
                }
            } catch (err) {
                if (err?.name !== 'AbortError') {
                    const msg = err?.message || 'Terjadi gangguan jaringan saat memuat data.';
                    setFetchError(msg);
                    if (manual) toast.error(msg);
                }
            } finally {
                if (append) {
                    setLoadingMore(false);
                } else {
                    setLoading(false);
                    if (manual) setRefreshing(false);
                }
            }
        },
        [search, region, branchId, category, statusFilter]
    );

    // Debounced live filter (260ms)
    useEffect(() => {
        if (firstMountRef.current) {
            firstMountRef.current = false;
            return;
        }
        const timer = window.setTimeout(() => {
            fetchData(tab, 1, { append: false });
        }, 260);
        return () => window.clearTimeout(timer);
    }, [search, region, branchId, category, statusFilter, tab, fetchData]);

    // Infinite scroll via IntersectionObserver
    const currentPaginator = tab === 'movements' ? movements : stocks;
    const hasMore = (currentPaginator?.current_page ?? 1) < (currentPaginator?.last_page ?? 1);

    useEffect(() => {
        const el = sentinelRef.current;
        if (!el || !hasMore || loading || loadingMore || fetchError) return;

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0]?.isIntersecting && hasMore && !loading && !loadingMore) {
                    fetchData(tab, (currentPaginator?.current_page ?? 1) + 1, { append: true });
                }
            },
            { rootMargin: '200px 0px' }
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, [hasMore, loading, loadingMore, fetchError, tab, currentPaginator?.current_page, fetchData]);

    // Light summary polling when tab visible
    useEffect(() => {
        const intervalId = window.setInterval(() => {
            if (document.hidden || saving || loading || loadingMore) return;
            router.reload({
                only: ['summary'],
                preserveScroll: true,
                preserveState: true,
                onSuccess: () => setLastUpdated(formatTimeHMS(new Date())),
            });
        }, 30000);
        return () => window.clearInterval(intervalId);
    }, [saving, loading, loadingMore]);

    // Spotlight Search Open + Keyboard Shortcut (Ctrl+K)
    const openSpotlight = useCallback(() => {
        if (searchTriggerRef.current && typeof window !== 'undefined') {
            const rect = searchTriggerRef.current.getBoundingClientRect();
            const dx = Math.round(rect.left + rect.width / 2 - window.innerWidth / 2);
            const dy = Math.round(rect.top + rect.height / 2 - window.innerHeight * 0.36);
            setSpotlightOrigin({ dx: `${dx}px`, dy: `${dy}px` });
        }
        setSpotlightQuery(search);
        const cached = readJsonStorage(invCacheKey, stockRows);
        setSpotlightResults(Array.isArray(cached) && cached.length > 0 ? cached.slice(0, 8) : stockRows.slice(0, 8));
        setSpotlightOpen(true);
        setTimeout(() => spotlightInputRef.current?.focus(), 140);
    }, [search, invCacheKey, stockRows]);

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
    }, [openSpotlight, spotlightOpen]);

    // Debounced live Spotlight search + Instant localStorage pre-match
    useEffect(() => {
        if (!spotlightOpen) return;

        const q = spotlightQuery.trim();
        const cachedPool = readJsonStorage(invCacheKey, stockRows);
        if (Array.isArray(cachedPool) && cachedPool.length > 0) {
            const lower = q.toLowerCase();
            const instant = q
                ? cachedPool.filter(
                      (r) =>
                          String(r.product_name || '').toLowerCase().includes(lower) ||
                          String(r.sku || '').toLowerCase().includes(lower) ||
                          String(r.branch_name || '').toLowerCase().includes(lower) ||
                          String(r.branch_code || '').toLowerCase().includes(lower)
                  )
                : cachedPool.slice(0, 8);
            setSpotlightResults(instant.slice(0, 10));
        }

        const timer = setTimeout(async () => {
            if (spotlightAbortRef.current) spotlightAbortRef.current.abort();
            const controller = new AbortController();
            spotlightAbortRef.current = controller;
            setSpotlightLoading(true);

            try {
                const params = new URLSearchParams({ type: 'stocks', page: '1' });
                if (q) params.set('search', q);
                if (branchId) params.set('branch_id', String(branchId));
                const res = await fetch(`/inventory/data?${params.toString()}`, {
                    headers: { Accept: 'application/json' },
                    signal: controller.signal,
                });
                if (res.ok) {
                    const json = await res.json();
                    if (Array.isArray(json?.data)) {
                        setSpotlightResults(json.data.slice(0, 10));
                    }
                }
            } catch (err) {
                if (err?.name !== 'AbortError') {
                    // keep local cache results
                }
            } finally {
                setSpotlightLoading(false);
            }
        }, 240);

        return () => clearTimeout(timer);
    }, [spotlightQuery, spotlightOpen, invCacheKey, stockRows, branchId]);

    const saveRecentQuery = (q) => {
        const clean = q.trim();
        if (!clean) return;
        const next = [clean, ...recentQueries.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 5);
        setRecentQueries(next);
        writeJsonStorage(recentQKey, next);
    };

    const handleSpotlightSubmit = (e) => {
        e.preventDefault();
        const clean = spotlightQuery.trim();
        setSearch(clean);
        if (clean) saveRecentQuery(clean);
        setSpotlightOpen(false);
    };

    const handleResetFilters = () => {
        setSearch('');
        setSpotlightQuery('');
        setRegion('');
        if (!isBranchAdmin) setBranchId('');
        setCategory('');
        setStatusFilter('');
    };

    const handleRegionChange = (val) => {
        setRegion(val);
        if (!isBranchAdmin && val && branchId) {
            const match = branches.find((b) => String(b.id) === String(branchId));
            if (match && match.region !== val) setBranchId('');
        }
    };

    /**
     * Animasi peluncuran maskot (`oi-41-inv-adjust.svg`) saat klik "Ubah" di baris maupun tombol "Ubah Stok"!
     */
    const openAdjustFor = (row = null) => {
        setSpotlightOpen(false);
        setAdjustErrors({});
        setAdjustRowPreview(row);
        setAdjustForm({
            branch_id: row?.branch_id || (isBranchAdmin ? branches[0]?.id : '') || branches[0]?.id || '',
            product_id: row?.product_id || products[0]?.id || '',
            mode: 'add',
            quantity: '',
            note: '',
        });

        const reduced =
            typeof window !== 'undefined' &&
            window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

        if (reduced) {
            setAdjustOpen(true);
            return;
        }

        if (launchTimerRef.current) clearTimeout(launchTimerRef.current);
        setLaunchingAdjust({
            title: row ? `Menyiapkan ${row.product_name}` : 'Membuka Penyesuaian Stok',
            subtitle: row
                ? `${row.branch_name} · Stok saat ini ${formatNumber(row.quantity)} ${row.unit}`
                : 'Tambah, kurangi, atau set pasti stok cabang',
        });
        launchTimerRef.current = setTimeout(() => {
            setLaunchingAdjust(null);
            setAdjustOpen(true);
        }, 460);
    };

    // Auto-lookup stok saat ini meskipun dibuka lewat tombol "Ubah Stok" atas (Fix BUG #2!)
    const resolvedCurrentRow = useMemo(() => {
        if (
            adjustRowPreview &&
            String(adjustRowPreview.branch_id) === String(adjustForm.branch_id) &&
            String(adjustRowPreview.product_id) === String(adjustForm.product_id)
        ) {
            return adjustRowPreview;
        }
        const inMemory = stockRows.find(
            (r) =>
                String(r.branch_id) === String(adjustForm.branch_id) &&
                String(r.product_id) === String(adjustForm.product_id)
        );
        if (inMemory) return inMemory;
        const cached = readJsonStorage(invCacheKey, []);
        return (
            cached.find(
                (r) =>
                    String(r.branch_id) === String(adjustForm.branch_id) &&
                    String(r.product_id) === String(adjustForm.product_id)
            ) || null
        );
    }, [adjustRowPreview, adjustForm.branch_id, adjustForm.product_id, stockRows, invCacheKey]);

    const previewAfterQty = useMemo(() => {
        if (!resolvedCurrentRow || adjustForm.quantity === '') return null;
        const before = Number(resolvedCurrentRow.quantity ?? 0);
        const qty = Number(adjustForm.quantity);
        if (Number.isNaN(qty) || qty < 0) return null;
        if (adjustForm.mode === 'add') return before + qty;
        if (adjustForm.mode === 'subtract') return before - qty;
        return qty;
    }, [resolvedCurrentRow, adjustForm.mode, adjustForm.quantity]);

    const submitAdjust = (e) => {
        e.preventDefault();
        if (saving) return;

        const errs = {};
        if (!adjustForm.branch_id) errs.branch_id = 'Pilih cabang terlebih dahulu.';
        if (!adjustForm.product_id) errs.product_id = 'Pilih produk terlebih dahulu.';
        const qtyVal = Number(adjustForm.quantity);
        if (adjustForm.quantity === '' || Number.isNaN(qtyVal) || qtyVal < 0) {
            errs.quantity = 'Jumlah wajib berupa angka 0 atau lebih.';
        } else if (qtyVal > 1000000) {
            errs.quantity = 'Jumlah melebihi batas maksimum (1.000.000).';
        } else if (previewAfterQty !== null && previewAfterQty < 0) {
            errs.quantity = `Stok tidak mencukupi (tersisa ${formatNumber(resolvedCurrentRow?.quantity ?? 0)} ${resolvedCurrentRow?.unit || ''}).`;
        }
        if (!adjustForm.note.trim() || adjustForm.note.trim().length < 3) {
            errs.note = 'Catatan audit wajib diisi (minimal 3 karakter).';
        }
        setAdjustErrors(errs);
        if (Object.keys(errs).length > 0) return;

        setSaving(true);
        router.post('/inventory/adjust', adjustForm, {
            only: ['summary'],
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => {
                setAdjustOpen(false);
                fetchData(tab, 1, { append: false });
            },
            onError: (errors) => {
                setAdjustErrors(errors || {});
                const firstErr = Object.values(errors || {})[0];
                if (firstErr) toast.error(firstErr);
            },
            onFinish: () => setSaving(false),
        });
    };

    const totalItems = Number(summary?.total_items ?? 0);
    const safeCount = Number(summary?.safe_count ?? 0);
    const lowCount = Number(summary?.low_count ?? 0);
    const emptyCount = Number(summary?.empty_count ?? 0);

    return (
        <AppLayout active="inventory" breadcrumb="Stok Multi-Cabang">
            <Head title="Stok Multi-Cabang — Oi AI" />

            <div className="space-y-5 overflow-x-clip">
                {/* 1. EXECUTIVE NAVY HERO BANNER + MASKOT FORKLIFT GUDANG */}
                <section className="oi-hero-enter relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0E1622] via-[#152438] to-[#1A3348] text-white p-5 sm:p-6 shadow-[0_18px_44px_rgba(18,26,38,0.18)] border border-white/[0.08]">
                    {(loading || refreshing) && (
                        <div className="absolute top-0 inset-x-0 h-[3px] bg-white/10 overflow-hidden z-20">
                            <div className="h-full w-1/2 oi-loader-bar" />
                        </div>
                    )}
                    <div
                        className="oi-orb-1 pointer-events-none absolute -top-20 -right-12 w-64 h-64 rounded-full bg-[#F59E0B]/18 blur-3xl"
                        aria-hidden="true"
                    />
                    <div
                        className="oi-orb-2 pointer-events-none absolute -bottom-24 left-12 w-56 h-56 rounded-full bg-[#38BDF8]/15 blur-3xl"
                        aria-hidden="true"
                    />
                    <div className="oi-hero-grid pointer-events-none absolute inset-0 opacity-45" aria-hidden="true" />

                    <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                        <div className="flex items-center gap-4 min-w-0">
                            <div className="relative shrink-0">
                                <div className="w-[70px] h-[70px] sm:w-[86px] sm:h-[86px] rounded-full bg-gradient-to-b from-[#FFFBEB] via-[#FEF3C7] to-[#BAE6FD] ring-[3px] ring-[#F59E0B]/80 flex items-center justify-center p-1 shadow-[0_12px_28px_rgba(245,158,11,0.26)]">
                                    <img
                                        src="/assets/mascot/oi-40-inv-warehouse.svg"
                                        alt="Maskot Oi Gudang Mengemudi Forklift"
                                        width={82}
                                        height={82}
                                        className="w-full h-full object-contain select-none"
                                    />
                                </div>
                                <span className="oi-pulse-dot absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full bg-[#10B981] ring-[3px] ring-[#152438]" />
                            </div>
                            <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#10B981]/20 border border-[#10B981]/35 text-[11px] font-bold text-[#6EE7B7]">
                                        <Sparkles className="w-3 h-3" />
                                        Real-Time + Cache Instan
                                    </span>
                                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#CBD5E1] tabular-nums">
                                        <Clock className="w-3 h-3 text-[#FCD34D]" />
                                        Diperbarui {lastUpdated}
                                    </span>
                                </div>
                                <h1 className="text-[21px] sm:text-[26px] font-extrabold tracking-tight leading-tight">
                                    Stok <span className="oi-text-shimmer">Multi-Cabang</span>
                                </h1>
                                <p className="text-[12.5px] sm:text-[13.5px] text-[#CBD5E1] leading-snug max-w-2xl">
                                    {isBranchAdmin
                                        ? `Mengelola saldo stok & mutasi khusus cabang ${branches[0]?.name || 'Anda'}.`
                                        : `Pantau & sesuaikan saldo stok ${branches.length} cabang aktif dengan pencatatan mutasi atomik.`}
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                            <button
                                type="button"
                                onClick={openSpotlight}
                                className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-[13px] font-semibold transition cursor-pointer"
                            >
                                <Search className="w-4 h-4 text-[#38BDF8]" />
                                Cari Produk
                            </button>
                            <button
                                type="button"
                                disabled={refreshing || loading}
                                onClick={() => fetchData(tab, 1, { manual: true })}
                                className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-[13px] font-semibold transition disabled:opacity-55 cursor-pointer"
                            >
                                <RefreshCw className={`w-4 h-4 text-[#FCD34D] ${refreshing ? 'animate-spin' : ''}`} />
                                {refreshing ? 'Memuat...' : 'Perbarui'}
                            </button>
                            <button
                                type="button"
                                onClick={() => openAdjustFor()}
                                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#E89D2C] hover:bg-[#F5B041] text-[#121A26] text-[13px] font-extrabold shadow-lg shadow-[#D98A1C]/25 transition hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer"
                            >
                                <Plus className="w-4 h-4" />
                                Ubah Stok
                            </button>
                        </div>
                    </div>
                </section>

                {/* 2. 4 KPI OVERVIEW CARDS DENGAN 4 MASKOT UNIK */}
                <section aria-label="Ringkasan Stok" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <button
                        type="button"
                        onClick={() => {
                            setTab('stocks');
                            setStatusFilter('');
                        }}
                        className={`group text-left oi-card overflow-hidden flex flex-col justify-between transition-all duration-300 hover:-translate-y-1 hover:shadow-lg cursor-pointer ${
                            statusFilter === '' && tab === 'stocks'
                                ? 'ring-2 ring-[#121A26]/70 border-[#121A26]/50'
                                : 'hover:border-[#121A26]/40'
                        }`}
                    >
                        <div className="h-1 w-full bg-gradient-to-r from-[#121A26] to-[#3B5B82]" />
                        <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[12px] font-semibold text-slate-500">Total Item Stok</span>
                                <span className="w-11 h-11 rounded-2xl bg-[#F0F9FF] ring-1 ring-[#BAE6FD] flex items-center justify-center p-0.5 shrink-0 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3">
                                    <img
                                        src="/assets/mascot/oi-05-carry-stock.svg"
                                        alt=""
                                        width={42}
                                        height={42}
                                        className="w-full h-full object-contain select-none"
                                    />
                                </span>
                            </div>
                            <div className="mt-2.5 text-[24px] font-extrabold text-[#121A26] tabular-nums leading-none">
                                {formatNumber(totalItems)}
                            </div>
                            <div className="mt-2 text-[11.5px] text-slate-500">
                                {isBranchAdmin ? 'Cabang Anda' : `${branches.length} cabang aktif`}
                            </div>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={() => {
                            setTab('stocks');
                            setStatusFilter('safe');
                        }}
                        className={`group text-left oi-card overflow-hidden flex flex-col justify-between transition-all duration-300 hover:-translate-y-1 hover:shadow-lg cursor-pointer ${
                            statusFilter === 'safe'
                                ? 'ring-2 ring-[#10B981] border-[#10B981]'
                                : 'hover:border-[#10B981]/60'
                        }`}
                    >
                        <div className="h-1 w-full bg-gradient-to-r from-[#10B981] to-[#34D399]" />
                        <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[12px] font-semibold text-slate-500">Stok Aman</span>
                                <span className="w-11 h-11 rounded-2xl overflow-hidden bg-[#ECFDF5] ring-1 ring-[#A7F3D0] flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3">
                                    <img
                                        src="/assets/mascot/oi-42-kpi-safe.svg"
                                        alt=""
                                        width={44}
                                        height={44}
                                        className="w-full h-full object-cover select-none"
                                    />
                                </span>
                            </div>
                            <div className="mt-2.5 text-[24px] font-extrabold text-[#065F46] tabular-nums leading-none">
                                {formatNumber(safeCount)}
                            </div>
                            <div className="mt-2 text-[11.5px] text-[#059669] font-semibold">
                                {totalItems > 0 ? `${Math.round((safeCount / totalItems) * 100)}% dari total` : 'Di atas batas min.'}
                            </div>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={() => {
                            setTab('stocks');
                            setStatusFilter('low');
                        }}
                        className={`group text-left oi-card overflow-hidden flex flex-col justify-between transition-all duration-300 hover:-translate-y-1 hover:shadow-lg cursor-pointer ${
                            statusFilter === 'low'
                                ? 'ring-2 ring-[#D98A1C] border-[#D98A1C]'
                                : 'hover:border-[#D98A1C]/60'
                        }`}
                    >
                        <div className="h-1 w-full bg-gradient-to-r from-[#D98A1C] to-[#FCD34D]" />
                        <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[12px] font-semibold text-slate-500">Stok Menipis</span>
                                <span className="w-11 h-11 rounded-2xl overflow-hidden bg-[#FEF2F2] ring-1 ring-[#FECACA] flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3">
                                    <img
                                        src="/assets/mascot/oi-31-kpi-restock.svg"
                                        alt=""
                                        width={44}
                                        height={44}
                                        className="w-full h-full object-cover select-none"
                                    />
                                </span>
                            </div>
                            <div className="mt-2.5 text-[24px] font-extrabold text-[#8A5308] tabular-nums leading-none">
                                {formatNumber(lowCount)}
                            </div>
                            <div className="mt-2 text-[11.5px] text-[#B87110] font-semibold">
                                {lowCount > 0 ? 'Perlu segera restock' : 'Tidak ada peringatan'}
                            </div>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={() => {
                            setTab('stocks');
                            setStatusFilter('empty');
                        }}
                        className={`group text-left oi-card overflow-hidden flex flex-col justify-between transition-all duration-300 hover:-translate-y-1 hover:shadow-lg cursor-pointer ${
                            statusFilter === 'empty'
                                ? 'ring-2 ring-[#DC2626] border-[#DC2626]'
                                : 'hover:border-[#DC2626]/60'
                        }`}
                    >
                        <div className="h-1 w-full bg-gradient-to-r from-[#DC2626] to-[#FB7185]" />
                        <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[12px] font-semibold text-slate-500">Stok Habis</span>
                                <span className="w-11 h-11 rounded-2xl bg-[#FFFBEB] ring-1 ring-[#F5D099] flex items-center justify-center p-0.5 shrink-0 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3">
                                    <img
                                        src="/assets/mascot/oi-26-alert-patrol.svg"
                                        alt=""
                                        width={42}
                                        height={42}
                                        className="w-full h-full object-contain select-none"
                                    />
                                </span>
                            </div>
                            <div className="mt-2.5 text-[24px] font-extrabold text-[#991B1B] tabular-nums leading-none">
                                {formatNumber(emptyCount)}
                            </div>
                            <div className="mt-2 text-[11.5px] text-[#DC2626] font-semibold">
                                {emptyCount > 0 ? 'Kritis · stok nol' : 'Nol stok kosong'}
                            </div>
                        </div>
                    </button>
                </section>

                {/* 3. WORKSPACE TABS + FILTER TOOLBAR + SPOTLIGHT SEARCH */}
                <section className="oi-card overflow-hidden relative">
                    <div
                        className="absolute top-0 left-0 right-0 h-[3px] bg-transparent overflow-hidden z-10"
                        aria-hidden="true"
                    >
                        <div
                            className={`h-full w-1/2 rounded-full transition-opacity duration-200 ${
                                loading || loadingMore ? 'opacity-100 oi-loader-bar' : 'opacity-0'
                            }`}
                        />
                    </div>

                    <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="inline-flex p-1 rounded-xl bg-slate-200/70 self-start">
                            <button
                                type="button"
                                onClick={() => setTab('stocks')}
                                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-[12.5px] font-bold transition cursor-pointer ${
                                    tab === 'stocks'
                                        ? 'bg-[#121A26] text-[#FCD34D] shadow-sm'
                                        : 'text-slate-600 hover:text-[#121A26]'
                                }`}
                            >
                                <Boxes className="w-3.5 h-3.5" />
                                Saldo Stok
                            </button>
                            <button
                                type="button"
                                onClick={() => setTab('movements')}
                                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-[12.5px] font-bold transition cursor-pointer ${
                                    tab === 'movements'
                                        ? 'bg-[#121A26] text-[#FCD34D] shadow-sm'
                                        : 'text-slate-600 hover:text-[#121A26]'
                                }`}
                            >
                                <History className="w-3.5 h-3.5" />
                                Riwayat Mutasi
                            </button>
                        </div>

                        <div className="text-[12px] font-semibold text-slate-500 tabular-nums">
                            {tab === 'stocks' ? (
                                <>
                                    Menampilkan <span className="text-[#121A26]">{stockRows.length}</span> dari{' '}
                                    <span className="text-[#121A26]">{formatNumber(stocks?.total ?? 0)}</span> item
                                </>
                            ) : (
                                <>
                                    Menampilkan <span className="text-[#121A26]">{movementRows.length}</span> dari{' '}
                                    <span className="text-[#121A26]">{formatNumber(movements?.total ?? 0)}</span> mutasi
                                </>
                            )}
                        </div>
                    </div>

                    {/* Filter Toolbar (Aktif di Saldo Stok & versi ringkas di Riwayat Mutasi!) */}
                    <div className="p-4 border-b border-[#F1F5F9] space-y-3 bg-white">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
                            {/* Klik Kotak Cari Produk -> Terbang Animasi ke Tengah (Spotlight Search!) */}
                            <div className={`flex items-center gap-1.5 ${tab === 'stocks' ? 'lg:col-span-4' : 'lg:col-span-6'}`}>
                                <button
                                    ref={searchTriggerRef}
                                    type="button"
                                    onClick={openSpotlight}
                                    className="group flex-1 flex items-center justify-between gap-2 pl-3 pr-2.5 py-2 rounded-xl border border-[#CBD5E1] hover:border-[#D98A1C] bg-[#F8FAFC] hover:bg-[#FFFBF2] text-left transition cursor-pointer shadow-2xs min-w-0"
                                >
                                    <span className="flex items-center gap-2 min-w-0">
                                        <Search className="w-4 h-4 text-[#D98A1C] shrink-0 group-hover:scale-110 transition-transform" />
                                        <span className={`text-[13px] truncate ${search ? 'font-bold text-[#121A26]' : 'text-slate-400'}`}>
                                            {search
                                                ? `Filter: "${search}"`
                                                : tab === 'stocks'
                                                  ? 'Cari produk, SKU, atau cabang...'
                                                  : 'Cari produk, cabang, atau catatan...'}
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
                                        }}
                                        aria-label="Hapus pencarian"
                                        className="p-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 transition cursor-pointer shrink-0"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                )}
                            </div>

                            {tab === 'stocks' && (
                                <div className="lg:col-span-2">
                                    <SearchableSelect
                                        value={region}
                                        onChange={handleRegionChange}
                                        options={regionOptions}
                                        allLabel="Semua Wilayah"
                                        searchPlaceholder="Cari wilayah..."
                                        ariaLabel="Filter wilayah"
                                        icon={MapPin}
                                        disabled={isBranchAdmin && regions.length <= 1}
                                    />
                                </div>
                            )}

                            <div className={tab === 'stocks' ? 'lg:col-span-3' : 'lg:col-span-6'}>
                                <SearchableSelect
                                    value={branchId}
                                    onChange={setBranchId}
                                    options={branchOptions}
                                    allLabel={isBranchAdmin ? null : 'Semua Cabang'}
                                    placeholder="Cabang Anda"
                                    searchPlaceholder="Ketik nama / kode cabang..."
                                    ariaLabel="Filter cabang"
                                    icon={Building2}
                                    disabled={isBranchAdmin}
                                />
                            </div>

                            {tab === 'stocks' && (
                                <div className="lg:col-span-3">
                                    <SearchableSelect
                                        value={category}
                                        onChange={setCategory}
                                        options={categoryOptions}
                                        allLabel="Semua Kategori"
                                        searchPlaceholder="Cari kategori..."
                                        ariaLabel="Filter kategori"
                                        icon={Tag}
                                    />
                                </div>
                            )}
                        </div>

                        {tab === 'stocks' && (
                            <div className="flex flex-wrap items-center justify-between gap-2.5">
                                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                                    {STATUS_OPTIONS.map((opt) => {
                                        const isActive = statusFilter === opt.key;
                                        return (
                                            <button
                                                key={opt.key || 'all'}
                                                type="button"
                                                onClick={() => setStatusFilter(opt.key)}
                                                className={`px-3 py-1 rounded-full text-[12px] font-bold whitespace-nowrap transition cursor-pointer ${
                                                    isActive
                                                        ? opt.key === 'empty'
                                                            ? 'bg-[#DC2626] text-white'
                                                            : opt.key === 'low'
                                                              ? 'bg-[#D98A1C] text-[#121A26]'
                                                              : opt.key === 'safe'
                                                                ? 'bg-[#10B981] text-white'
                                                                : 'bg-[#121A26] text-white'
                                                        : 'bg-[#F4F6F9] text-slate-600 hover:bg-[#E2E8F0]'
                                                }`}
                                            >
                                                {opt.label}
                                            </button>
                                        );
                                    })}
                                </div>

                                {activeFilterCount > 0 && (
                                    <button
                                        type="button"
                                        onClick={handleResetFilters}
                                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[12px] font-bold text-[#B87110] hover:bg-[#FDF3E3] transition cursor-pointer"
                                    >
                                        <RotateCcw className="w-3.5 h-3.5" />
                                        Reset Filter ({activeFilterCount})
                                    </button>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Error Banner */}
                    {fetchError && (
                        <div className="m-4 p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-[13px] text-[#991B1B]">
                            <span className="inline-flex items-center gap-2 font-medium">
                                <XCircle className="w-4.5 h-4.5 text-[#DC2626] shrink-0" />
                                {fetchError}
                            </span>
                            <button
                                type="button"
                                onClick={() => fetchData(tab, 1)}
                                className="px-3 py-1.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[12px] font-bold cursor-pointer self-start sm:self-auto"
                            >
                                Coba Lagi
                            </button>
                        </div>
                    )}

                    {/* Content + Skeleton Loader */}
                    {loading ? (
                        <>
                            <div className="hidden md:block">
                                <TableSkeleton rows={7} />
                            </div>
                            <div className="md:hidden">
                                <MobileCardSkeleton cards={4} />
                            </div>
                        </>
                    ) : tab === 'stocks' ? (
                        stockRows.length === 0 ? (
                            <div className="py-12 px-4 text-center flex flex-col items-center">
                                <img
                                    src={
                                        activeFilterCount > 0
                                            ? '/assets/mascot/oi-34-mascot-searching.svg'
                                            : '/assets/mascot/oi-40-inv-warehouse.svg'
                                    }
                                    alt="Data stok tidak ditemukan"
                                    width={120}
                                    height={108}
                                    className="w-28 h-24 object-contain mb-2 select-none"
                                />
                                <h3 className="text-[15.5px] font-extrabold text-[#121A26]">
                                    {activeFilterCount > 0 ? 'Data stok tidak ditemukan' : 'Belum ada data stok'}
                                </h3>
                                <p className="text-[13px] text-slate-500 mt-1 max-w-sm">
                                    {activeFilterCount > 0
                                        ? 'Coba ubah kata kunci pencarian atau reset filter yang sedang aktif.'
                                        : 'Tambahkan stok cabang menggunakan tombol Ubah Stok di atas.'}
                                </p>
                                {activeFilterCount > 0 ? (
                                    <button
                                        type="button"
                                        onClick={handleResetFilters}
                                        className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#121A26] text-white text-[13px] font-bold cursor-pointer"
                                    >
                                        <RotateCcw className="w-3.5 h-3.5" />
                                        Reset Filter
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => openAdjustFor()}
                                        className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 oi-btn-primary text-[13px] cursor-pointer"
                                    >
                                        <Plus className="w-4 h-4" />
                                        Tambah Stok Pertama
                                    </button>
                                )}
                            </div>
                        ) : (
                            <>
                                {/* DESKTOP TABLE */}
                                <div className="hidden md:block">
                                    <table className="w-full text-left text-[13px] table-fixed">
                                        <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                            <tr>
                                                <th className="py-3 px-4 w-[24%]">Produk &amp; SKU</th>
                                                <th className="py-3 px-3 w-[12%]">Kategori</th>
                                                <th className="py-3 px-3 w-[20%]">Cabang &amp; Wilayah</th>
                                                <th className="py-3 px-3 w-[14%] text-right">Stok</th>
                                                <th className="py-3 px-3 w-[8%] text-right">Min.</th>
                                                <th className="py-3 px-3 w-[11%]">Status</th>
                                                <th className="py-3 px-4 w-[11%] text-right">Aksi</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 tabular-nums">
                                            {stockRows.map((row) => (
                                                <tr
                                                    key={row.id}
                                                    className="group hover:bg-[#FDF3E3]/35 transition-colors"
                                                >
                                                    <td className="py-3.5 px-4">
                                                        <div className="font-bold text-[#121A26] truncate">
                                                            {row.product_name}
                                                        </div>
                                                        <div className="text-[11px] text-slate-400 truncate mt-0.5">
                                                            {row.sku} · {formatRp(row.price)}
                                                        </div>
                                                    </td>
                                                    <td className="py-3.5 px-3">
                                                        <span className="inline-block px-2 py-0.5 rounded-md bg-[#F1F5F9] text-slate-700 text-[11px] font-semibold truncate max-w-full">
                                                            {row.category || 'Umum'}
                                                        </span>
                                                    </td>
                                                    <td className="py-3.5 px-3">
                                                        <div className="font-semibold text-[#1E2E42] truncate">
                                                            {row.branch_name}
                                                        </div>
                                                        <div className="text-[11px] text-slate-400 truncate mt-0.5">
                                                            {row.region} · {row.branch_code}
                                                        </div>
                                                    </td>
                                                    <td className="py-3.5 px-3 text-right">
                                                        <span className="font-extrabold text-[14px] text-[#121A26]">
                                                            {formatNumber(row.quantity)}
                                                        </span>{' '}
                                                        <span className="text-[11.5px] text-slate-500">
                                                            {row.unit}
                                                        </span>
                                                    </td>
                                                    <td className="py-3.5 px-3 text-right text-slate-500 text-[12.5px]">
                                                        {formatNumber(row.min_stock_threshold)}
                                                    </td>
                                                    <td className="py-3.5 px-3">
                                                        <StatusBadge
                                                            quantity={row.quantity}
                                                            minThreshold={row.min_stock_threshold}
                                                        />
                                                    </td>
                                                    <td className="py-3.5 px-4 text-right">
                                                        <button
                                                            type="button"
                                                            onClick={() => openAdjustFor(row)}
                                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#121A26] hover:border-[#121A26] hover:text-[#FCD34D] text-[12px] font-bold text-[#121A26] transition-all duration-200 active:scale-95 cursor-pointer shadow-2xs"
                                                        >
                                                            <SlidersHorizontal className="w-3.5 h-3.5" />
                                                            Ubah
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>

                                {/* MOBILE CARDS */}
                                <div className="md:hidden divide-y divide-slate-100">
                                    {stockRows.map((row) => (
                                        <article key={row.id} className="p-4 space-y-2.5">
                                            <div className="flex items-start justify-between gap-2.5">
                                                <div className="min-w-0">
                                                    <div className="text-[14.5px] font-extrabold text-[#121A26] leading-snug truncate">
                                                        {row.product_name}
                                                    </div>
                                                    <div className="text-[11.5px] text-slate-400 mt-0.5 truncate">
                                                        {row.sku} · {row.category || 'Umum'}
                                                    </div>
                                                </div>
                                                <StatusBadge
                                                    quantity={row.quantity}
                                                    minThreshold={row.min_stock_threshold}
                                                />
                                            </div>

                                            <div className="text-[12px] text-slate-600 flex items-center gap-1.5">
                                                <MapPin className="w-3.5 h-3.5 text-[#D98A1C] shrink-0" />
                                                <span className="truncate">
                                                    {row.branch_name} ({row.region})
                                                </span>
                                            </div>

                                            <div className="pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-3">
                                                <div className="tabular-nums">
                                                    <div className="text-[18px] font-extrabold text-[#121A26] leading-tight">
                                                        {formatNumber(row.quantity)}{' '}
                                                        <span className="text-[12px] font-semibold text-slate-500">
                                                            {row.unit}
                                                        </span>
                                                    </div>
                                                    <div className="text-[11px] text-slate-400">
                                                        Min. {formatNumber(row.min_stock_threshold)} {row.unit} · {formatDateTime(row.updated_at)}
                                                    </div>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => openAdjustFor(row)}
                                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#121A26] text-white text-[12.5px] font-bold shrink-0 active:scale-95 transition cursor-pointer"
                                                >
                                                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#E89D2C]" />
                                                    Ubah
                                                </button>
                                            </div>
                                        </article>
                                    ))}
                                </div>
                            </>
                        )
                    ) : movementRows.length === 0 ? (
                        <div className="py-12 px-4 text-center flex flex-col items-center">
                            <img
                                src="/assets/mascot/oi-41-inv-adjust.svg"
                                alt="Belum ada riwayat mutasi"
                                width={112}
                                height={112}
                                className="w-24 h-24 object-contain mb-2 select-none"
                            />
                            <h3 className="text-[15.5px] font-extrabold text-[#121A26]">
                                Belum ada riwayat mutasi stok
                            </h3>
                            <p className="text-[13px] text-slate-500 mt-1 max-w-sm">
                                Setiap penambahan, pengurangan, atau penyesuaian stok akan tercatat otomatis di sini.
                            </p>
                        </div>
                    ) : (
                        <>
                            {/* DESKTOP MOVEMENTS TABLE */}
                            <div className="hidden md:block">
                                <table className="w-full text-left text-[13px] table-fixed">
                                    <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                        <tr>
                                            <th className="py-3 px-4 w-[16%]">Waktu</th>
                                            <th className="py-3 px-3 w-[18%]">Produk</th>
                                            <th className="py-3 px-3 w-[16%]">Cabang</th>
                                            <th className="py-3 px-3 w-[12%]">Jenis</th>
                                            <th className="py-3 px-3 w-[10%] text-right">Perubahan</th>
                                            <th className="py-3 px-3 w-[13%] text-right">Sebelum → Sesudah</th>
                                            <th className="py-3 px-4 w-[15%]">Pelaku / Catatan</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 tabular-nums">
                                        {movementRows.map((m) => {
                                            const meta = MOVEMENT_META[m.type] || MOVEMENT_META.adjustment;
                                            const delta = Number(m.qty_delta ?? 0);
                                            return (
                                                <tr key={m.id} className="hover:bg-[#F8FAFC] transition-colors">
                                                    <td className="py-3.5 px-4 text-[12px] text-slate-500">
                                                        {formatDateTime(m.created_at)}
                                                    </td>
                                                    <td className="py-3.5 px-3 font-semibold text-[#121A26] truncate">
                                                        {m.product?.name || '-'}
                                                    </td>
                                                    <td className="py-3.5 px-3 text-slate-600 truncate">
                                                        {m.branch?.name || '-'}
                                                    </td>
                                                    <td className="py-3.5 px-3">
                                                        <span className={`inline-block px-2 py-0.5 rounded-full border text-[10.5px] font-bold ${meta.cls}`}>
                                                            {meta.label}
                                                        </span>
                                                    </td>
                                                    <td
                                                        className={`py-3.5 px-3 text-right font-extrabold ${
                                                            delta >= 0 ? 'text-[#059669]' : 'text-[#DC2626]'
                                                        }`}
                                                    >
                                                        {delta >= 0 ? '+' : ''}
                                                        {formatNumber(delta)}
                                                    </td>
                                                    <td className="py-3.5 px-3 text-right text-[12px] text-slate-600">
                                                        {formatNumber(m.qty_before)} →{' '}
                                                        <strong className="text-[#121A26]">
                                                            {formatNumber(m.qty_after)}
                                                        </strong>{' '}
                                                        {m.product?.unit}
                                                    </td>
                                                    <td className="py-3.5 px-4 text-[12px] text-slate-600">
                                                        <span className="inline-block px-1.5 py-0.5 mr-1 rounded bg-slate-100 text-[10px] font-bold uppercase text-slate-500">
                                                            {m.actor_type}
                                                        </span>
                                                        <span className="line-clamp-1">{m.note}</span>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>

                            {/* MOBILE MOVEMENTS CARDS */}
                            <div className="md:hidden divide-y divide-slate-100">
                                {movementRows.map((m) => {
                                    const meta = MOVEMENT_META[m.type] || MOVEMENT_META.adjustment;
                                    const delta = Number(m.qty_delta ?? 0);
                                    return (
                                        <article key={m.id} className="p-4 space-y-2">
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <div className="text-[13.5px] font-bold text-[#121A26] truncate">
                                                        {m.product?.name || '-'}
                                                    </div>
                                                    <div className="text-[11.5px] text-slate-500 truncate">
                                                        {m.branch?.name || '-'} · {formatDateTime(m.created_at)}
                                                    </div>
                                                </div>
                                                <span
                                                    className={`text-[14px] font-extrabold tabular-nums shrink-0 ${
                                                        delta >= 0 ? 'text-[#059669]' : 'text-[#DC2626]'
                                                    }`}
                                                >
                                                    {delta >= 0 ? '+' : ''}
                                                    {formatNumber(delta)}
                                                </span>
                                            </div>
                                            <div className="flex items-center justify-between gap-2 text-[12px]">
                                                <span className={`px-2 py-0.5 rounded-full border text-[10.5px] font-bold ${meta.cls}`}>
                                                    {meta.label}
                                                </span>
                                                <span className="text-slate-600 tabular-nums">
                                                    {formatNumber(m.qty_before)} →{' '}
                                                    <strong>{formatNumber(m.qty_after)}</strong> {m.product?.unit}
                                                </span>
                                            </div>
                                            {m.note && (
                                                <p className="text-[11.5px] text-slate-500 bg-[#F8FAFC] rounded-lg px-2.5 py-1.5">
                                                    <strong className="uppercase text-[10px] mr-1">{m.actor_type}:</strong>
                                                    {m.note}
                                                </p>
                                            )}
                                        </article>
                                    );
                                })}
                            </div>
                        </>
                    )}

                    {/* INFINITE SCROLL SENTINEL & SHIMMER FOOTER */}
                    <div
                        ref={sentinelRef}
                        className="px-4 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px] text-slate-500"
                    >
                        <span className="tabular-nums">
                            Halaman {currentPaginator?.current_page ?? 1} dari {currentPaginator?.last_page ?? 1}
                        </span>

                        {loadingMore ? (
                            <div className="inline-flex items-center gap-2.5 font-semibold text-[#121A26]">
                                <span className="w-24 h-2.5 rounded-full oi-skeleton inline-block" />
                                <span>Memuat data berikutnya...</span>
                            </div>
                        ) : hasMore ? (
                            <button
                                type="button"
                                onClick={() => fetchData(tab, (currentPaginator?.current_page ?? 1) + 1, { append: true })}
                                className="px-3.5 py-1.5 rounded-xl border border-[#E2E8F0] bg-white hover:border-[#D98A1C] text-[12px] font-bold text-[#121A26] transition cursor-pointer self-start sm:self-auto"
                            >
                                Muat Lebih Banyak
                            </button>
                        ) : (
                            <span className="text-[11.5px] text-slate-400">Semua data sudah ditampilkan</span>
                        )}
                    </div>
                </section>
            </div>

            {/* 4. CENTER-FLY SPOTLIGHT PRODUCT SEARCH MODAL (Maskot Detektif Lagi Searching!) */}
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
                        aria-label="Pencarian Cepat Produk, SKU, dan Cabang"
                        className="oi-spotlight-enter relative z-10 w-full max-w-[600px] rounded-3xl bg-white border border-[#E2E8F0] shadow-[0_32px_90px_rgba(11,18,32,0.45)] overflow-hidden"
                    >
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
                                            alt="Maskot detektif Oi mencari produk"
                                            width={72}
                                            height={60}
                                            className="w-full h-full object-contain select-none"
                                        />
                                    </div>
                                    <div className="min-w-0">
                                        <span className="inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wider text-[#FCD34D]">
                                            <Sparkles className="w-3 h-3 text-[#38BDF8]" />
                                            Pencarian Pintar Gudang
                                        </span>
                                        <h2 className="text-[16px] sm:text-[18px] font-extrabold leading-tight mt-0.5">
                                            Cari Produk, SKU, atau Cabang
                                        </h2>
                                        <p className="text-[11.5px] text-[#CBD5E1]/90 mt-0.5">
                                            {spotlightLoading
                                                ? 'Oi Detektif lagi mencari di rak cabang...'
                                                : 'Klik hasil untuk langsung ubah stok, atau tekan Enter untuk filter tabel!'}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setSpotlightOpen(false)}
                                    aria-label="Tutup pencarian produk"
                                    className="p-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.18] text-[#E2E8F0] hover:text-white transition cursor-pointer shrink-0"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            <form onSubmit={handleSpotlightSubmit} className="mt-4 flex items-center gap-2">
                                <div className="relative flex-1">
                                    <Search className="w-4.5 h-4.5 text-[#F59E0B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                    <input
                                        ref={spotlightInputRef}
                                        type="text"
                                        value={spotlightQuery}
                                        onChange={(e) => setSpotlightQuery(e.target.value)}
                                        placeholder="Contoh: Bawang Merah, BWM-01, Palembang..."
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
                                                <div className="oi-skeleton h-3.5 w-36" />
                                                <div className="oi-skeleton h-3 w-48" />
                                            </div>
                                            <div className="oi-skeleton h-7 w-20 rounded-xl" />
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
                                        Produk atau cabang "{spotlightQuery}" belum ditemukan
                                    </p>
                                    <p className="text-[12px] text-slate-500 mt-0.5">
                                        Coba cek ejaan nama barang, kode SKU, atau nama kota cabang.
                                    </p>
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 px-1">
                                        <span>
                                            {spotlightQuery.trim()
                                                ? `Hasil cocok (${spotlightResults.length})`
                                                : 'Stok Prioritas — Klik untuk langsung Ubah Stok'}
                                        </span>
                                        {spotlightLoading && (
                                            <span className="inline-flex items-center gap-1 text-[#0284C7]">
                                                <RefreshCw className="w-3 h-3 animate-spin" />
                                                Sinkron...
                                            </span>
                                        )}
                                    </div>
                                    {spotlightResults.map((row) => (
                                        <button
                                            key={row.id}
                                            type="button"
                                            onClick={() => {
                                                if (spotlightQuery.trim()) saveRecentQuery(spotlightQuery);
                                                openAdjustFor(row);
                                            }}
                                            className="w-full text-left rounded-2xl bg-white hover:bg-[#FFFBF2] border border-[#E2E8F0] hover:border-[#D98A1C] p-3.5 flex items-center justify-between gap-3 transition cursor-pointer shadow-2xs"
                                        >
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className="text-[13.5px] font-extrabold text-[#121A26] truncate">
                                                        {row.product_name}
                                                    </span>
                                                    <StatusBadge quantity={row.quantity} minThreshold={row.min_stock_threshold} />
                                                </div>
                                                <div className="text-[11.5px] text-slate-500 mt-0.5 truncate">
                                                    {row.sku} · {row.branch_name} ({row.region})
                                                </div>
                                            </div>
                                            <div className="text-right shrink-0">
                                                <div className="text-[14px] font-extrabold text-[#121A26] tabular-nums">
                                                    {formatNumber(row.quantity)} {row.unit}
                                                </div>
                                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#B87110] mt-0.5">
                                                    Ubah Stok <ArrowRight className="w-3 h-3" />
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

            {/* 5. ANIMATED LAUNCH STAGE SAAT KLIK "UBAH" / "UBAH STOK" (Maskot Oi Penyesuaian Stok!) */}
            {launchingAdjust && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div className="fixed inset-0 bg-[#0B1220]/55 backdrop-blur-sm oi-backdrop-in" aria-hidden="true" />
                    <div className="oi-inspect-pop relative z-10 flex flex-col items-center pointer-events-none">
                        <div className="relative flex items-center justify-center">
                            <span className="oi-ripple-burst absolute w-36 h-36 rounded-full border-2 border-[#10B981]/80" />
                            <span
                                className="oi-ripple-burst absolute w-36 h-36 rounded-full border-2 border-[#FBBF24]/75"
                                style={{ animationDelay: '0.15s' }}
                            />
                            <div className="w-40 h-40 rounded-full bg-gradient-to-b from-[#FFFFFF] via-[#FEF3C7] to-[#A7F3D0] ring-4 ring-[#F59E0B]/80 shadow-[0_24px_65px_rgba(16,185,129,0.38)] flex items-center justify-center p-2">
                                <img
                                    src="/assets/mascot/oi-41-inv-adjust.svg"
                                    alt="Maskot Oi menyesuaikan stok"
                                    width={150}
                                    height={150}
                                    className="w-full h-full object-contain"
                                />
                            </div>
                        </div>
                        <div className="mt-4 px-4 py-1.5 rounded-full bg-[#121A26]/95 border border-[#10B981]/40 text-[12.5px] font-bold text-white shadow-xl flex items-center gap-2">
                            <Sparkles className="w-3.5 h-3.5 text-[#FCD34D]" />
                            <span>{launchingAdjust.title}</span>
                        </div>
                        <span className="mt-1.5 text-[11.5px] font-semibold text-white/85 drop-shadow">
                            {launchingAdjust.subtitle}
                        </span>
                    </div>
                </div>
            )}

            {/* 6. STOCK ADJUSTMENT MODAL */}
            <AppModal
                open={adjustOpen}
                onClose={() => !saving && setAdjustOpen(false)}
                title="Penyesuaian Stok Cabang"
                subtitle="Setiap perubahan langsung tercatat di Riwayat Mutasi secara atomik."
                icon={Boxes}
                footer={
                    <>
                        <button
                            type="button"
                            disabled={saving}
                            onClick={() => setAdjustOpen(false)}
                            className="px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            form="adjust-stock-form"
                            disabled={saving}
                            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 oi-btn-primary text-[13px] cursor-pointer"
                        >
                            {saving && <RefreshCw className="w-4 h-4 animate-spin" />}
                            {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
                        </button>
                    </>
                }
            >
                <form id="adjust-stock-form" onSubmit={submitAdjust} noValidate className="space-y-4">
                    {/* Contextual animated mascot banner */}
                    <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-gradient-to-r from-[#FFFBF2] via-white to-[#ECFDF5]/70 border border-[#F5D099]/80">
                        <img
                            src="/assets/mascot/oi-41-inv-adjust.svg"
                            alt=""
                            aria-hidden="true"
                            width={52}
                            height={52}
                            className="w-13 h-13 object-contain shrink-0"
                        />
                        <div className="text-[12px] text-slate-600 leading-snug">
                            <div className="font-extrabold text-[#121A26] mb-0.5">
                                {resolvedCurrentRow
                                    ? `${resolvedCurrentRow.product_name} · ${resolvedCurrentRow.branch_name}`
                                    : 'Penyesuaian Stok Aman & Atomik'}
                            </div>
                            {resolvedCurrentRow ? (
                                <span className="tabular-nums">
                                    Saldo aktif saat ini:{' '}
                                    <strong className="text-[#059669]">
                                        {formatNumber(resolvedCurrentRow.quantity)} {resolvedCurrentRow.unit}
                                    </strong>{' '}
                                    (Min. {formatNumber(resolvedCurrentRow.min_stock_threshold)})
                                </span>
                            ) : (
                                <span>Perubahan stok diproses atomik &amp; otomatis mencegah stok negatif.</span>
                            )}
                        </div>
                    </div>

                    <div>
                        <label className="block text-[12.5px] font-semibold text-[#121A26] mb-1.5">
                            Cabang
                        </label>
                        <SearchableSelect
                            value={adjustForm.branch_id}
                            onChange={(val) => setAdjustForm((prev) => ({ ...prev, branch_id: val }))}
                            options={branches.map((b) => ({
                                value: b.id,
                                label: b.name,
                                sublabel: `${b.code} · ${b.region}`,
                            }))}
                            placeholder="Pilih cabang..."
                            searchPlaceholder="Ketik nama / kode cabang..."
                            disabled={isBranchAdmin || saving}
                        />
                        {adjustErrors.branch_id && (
                            <p className="text-[11.5px] text-red-600 mt-1">{adjustErrors.branch_id}</p>
                        )}
                    </div>

                    <div>
                        <label className="block text-[12.5px] font-semibold text-[#121A26] mb-1.5">
                            Produk
                        </label>
                        <SearchableSelect
                            value={adjustForm.product_id}
                            onChange={(val) => setAdjustForm((prev) => ({ ...prev, product_id: val }))}
                            options={productOptions}
                            placeholder="Pilih produk..."
                            searchPlaceholder="Ketik nama / SKU produk..."
                            disabled={saving}
                        />
                        {adjustErrors.product_id && (
                            <p className="text-[11.5px] text-red-600 mt-1">{adjustErrors.product_id}</p>
                        )}
                    </div>

                    <div>
                        <label className="block text-[12.5px] font-semibold text-[#121A26] mb-1.5">
                            Jenis Penyesuaian
                        </label>
                        <div className="grid grid-cols-3 gap-2">
                            {[
                                { key: 'add', label: 'Tambah', icon: Plus, activeCls: 'bg-[#10B981] border-[#10B981] text-white' },
                                { key: 'subtract', label: 'Kurangi', icon: Minus, activeCls: 'bg-[#F43F5E] border-[#F43F5E] text-white' },
                                { key: 'set', label: 'Set Pasti', icon: SlidersHorizontal, activeCls: 'bg-[#121A26] border-[#121A26] text-[#FCD34D]' },
                            ].map(({ key, label, icon: Icon, activeCls }) => {
                                const active = adjustForm.mode === key;
                                return (
                                    <button
                                        key={key}
                                        type="button"
                                        disabled={saving}
                                        onClick={() => setAdjustForm((prev) => ({ ...prev, mode: key }))}
                                        className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl border text-[12.5px] font-bold transition active:scale-95 cursor-pointer ${
                                            active
                                                ? `${activeCls} shadow-sm`
                                                : 'bg-white border-[#E2E8F0] text-slate-600 hover:border-slate-300'
                                        }`}
                                    >
                                        <Icon className="w-3.5 h-3.5" />
                                        {label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                            <label htmlFor="adjust-qty" className="block text-[12.5px] font-semibold text-[#121A26]">
                                Jumlah {resolvedCurrentRow?.unit ? `(${resolvedCurrentRow.unit})` : ''}
                            </label>
                            <div className="flex items-center gap-1">
                                {QUICK_QTY_CHIPS.map((val) => (
                                    <button
                                        key={val}
                                        type="button"
                                        disabled={saving}
                                        onClick={() => {
                                            setAdjustForm((prev) => ({ ...prev, quantity: String(val) }));
                                            if (adjustErrors.quantity) setAdjustErrors((prev) => ({ ...prev, quantity: undefined }));
                                        }}
                                        className="px-2 py-0.5 rounded-md bg-[#F1F5F9] hover:bg-[#FDF3E3] hover:text-[#B87110] text-[11px] font-bold text-slate-600 transition cursor-pointer"
                                    >
                                        {val}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <input
                            id="adjust-qty"
                            type="number"
                            min="0"
                            step="any"
                            disabled={saving}
                            value={adjustForm.quantity}
                            onChange={(e) => {
                                setAdjustForm((prev) => ({ ...prev, quantity: e.target.value }));
                                if (adjustErrors.quantity) setAdjustErrors((prev) => ({ ...prev, quantity: undefined }));
                            }}
                            placeholder="Contoh: 25"
                            className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 transition ${
                                adjustErrors.quantity
                                    ? 'border-red-500 focus:ring-red-100'
                                    : 'border-[#CBD5E1] focus:border-[#D98A1C] focus:ring-[#FDF3E3]'
                            }`}
                        />
                        {adjustErrors.quantity && (
                            <p className="text-[11.5px] text-red-600 mt-1">{adjustErrors.quantity}</p>
                        )}
                        {previewAfterQty !== null && resolvedCurrentRow && (
                            <div
                                className={`mt-2 px-3 py-2 rounded-xl text-[12px] font-semibold tabular-nums flex items-center justify-between ${
                                    previewAfterQty < 0
                                        ? 'bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]'
                                        : 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]'
                                }`}
                            >
                                <span>Estimasi setelah simpan:</span>
                                <span>
                                    {formatNumber(resolvedCurrentRow.quantity)} →{' '}
                                    <strong>{formatNumber(previewAfterQty)}</strong> {resolvedCurrentRow.unit}
                                    {previewAfterQty < 0 && ' (kurang!)'}
                                </span>
                            </div>
                        )}
                    </div>

                    <div>
                        <label htmlFor="adjust-note" className="block text-[12.5px] font-semibold text-[#121A26] mb-1.5">
                            Catatan Audit
                        </label>
                        <input
                            id="adjust-note"
                            type="text"
                            disabled={saving}
                            value={adjustForm.note}
                            onChange={(e) => {
                                setAdjustForm((prev) => ({ ...prev, note: e.target.value }));
                                if (adjustErrors.note) setAdjustErrors((prev) => ({ ...prev, note: undefined }));
                            }}
                            placeholder="Contoh: Restock supplier pagi / koreksi opname"
                            className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 transition ${
                                adjustErrors.note
                                    ? 'border-red-500 focus:ring-red-100'
                                    : 'border-[#CBD5E1] focus:border-[#D98A1C] focus:ring-[#FDF3E3]'
                            }`}
                        />
                        {adjustErrors.note && (
                            <p className="text-[11.5px] text-red-600 mt-1">{adjustErrors.note}</p>
                        )}
                    </div>
                </form>
            </AppModal>
        </AppLayout>
    );
}
