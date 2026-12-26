import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { toast } from 'sonner';
import {
    AlertTriangle,
    ArrowRight,
    ArrowUpRight,
    Award,
    BarChart3,
    Boxes,
    Building2,
    CalendarDays,
    CheckCircle2,
    Clock,
    LineChart,
    MapPin,
    MessageSquareCode,
    PackageCheck,
    PackageSearch,
    PackageX,
    PieChart,
    RefreshCw,
    RotateCcw,
    ShoppingBag,
    Sparkles,
    TrendingDown,
    TrendingUp,
    Trophy,
    Wallet,
    XCircle,
} from 'lucide-react';
import AppLayout from '../Layouts/AppLayout';
import {
    BranchRevenueChart,
    DemandForecastChart,
    StockHealthDoughnutChart,
} from '../Components/Charts';
import { formatDateTime, formatNumber, formatRp } from '../lib/format';

const POLL_INTERVAL_MS = 25000;

const CAVALRY_SCENES = [
    {
        id: 'full-squad',
        label: 'Konvoi Kavaleri Lengkap',
        duration: 14,
        units: [
            { src: '/assets/mascot/oi-24-horse-guard.svg', alt: 'Pengawal pedang mengejar', cls: 'w-[66px] h-[53px] sm:w-[76px] sm:h-[61px] -mr-1.5 drop-shadow-[0_5px_10px_rgba(0,0,0,0.42)]' },
            { src: '/assets/mascot/oi-23-horse-merchant.svg', alt: 'Gerobak dagangan stok', cls: 'w-[92px] h-[61px] sm:w-[106px] sm:h-[70px] drop-shadow-[0_6px_12px_rgba(0,0,0,0.44)]' },
            { src: '/assets/mascot/oi-18-horse-stroll.svg', alt: 'Pengibar bendera Oi', cls: 'w-[64px] h-[54px] sm:w-[74px] sm:h-[62px] -mr-2 drop-shadow-[0_5px_10px_rgba(0,0,0,0.4)]' },
            { src: '/assets/mascot/oi-22-horse-knight.svg', alt: 'Komandan kuda putih pedang', cls: 'w-[72px] h-[58px] sm:w-[82px] sm:h-[66px] drop-shadow-[0_6px_14px_rgba(251,191,36,0.28)]' },
        ],
    },
    {
        id: 'solo-crate',
        label: 'Kurir Kilat Bawa Peti!',
        duration: 9.5,
        units: [
            { src: '/assets/mascot/oi-27-horse-crate.svg', alt: 'Kurir kuda lari bawa peti stok', cls: 'w-[74px] h-[60px] sm:w-[84px] sm:h-[68px] drop-shadow-[0_6px_12px_rgba(251,191,36,0.26)]' },
        ],
    },
    {
        id: 'solo-knight',
        label: 'Komandan Patroli Sendirian',
        duration: 10,
        units: [
            { src: '/assets/mascot/oi-22-horse-knight.svg', alt: 'Komandan kuda putih patroli', cls: 'w-[74px] h-[60px] sm:w-[84px] sm:h-[68px] drop-shadow-[0_6px_14px_rgba(251,191,36,0.3)]' },
        ],
    },
    {
        id: 'escort-merchant',
        label: 'Kawal Gerobak Dagangan!',
        duration: 12,
        units: [
            { src: '/assets/mascot/oi-24-horse-guard.svg', alt: 'Pengawal pedang mengejar', cls: 'w-[66px] h-[53px] sm:w-[76px] sm:h-[61px] -mr-1 drop-shadow-[0_5px_10px_rgba(0,0,0,0.42)]' },
            { src: '/assets/mascot/oi-23-horse-merchant.svg', alt: 'Gerobak dagangan stok', cls: 'w-[94px] h-[62px] sm:w-[108px] sm:h-[71px] drop-shadow-[0_6px_12px_rgba(0,0,0,0.44)]' },
        ],
    },
    {
        id: 'scout-crate',
        label: 'Pengintai & Kurir Peti Ngebut!',
        duration: 11,
        units: [
            { src: '/assets/mascot/oi-27-horse-crate.svg', alt: 'Kurir peti ngebut', cls: 'w-[72px] h-[58px] sm:w-[82px] sm:h-[66px] -mr-1 drop-shadow-[0_5px_10px_rgba(0,0,0,0.4)]' },
            { src: '/assets/mascot/oi-18-horse-stroll.svg', alt: 'Pengintai bendera', cls: 'w-[66px] h-[55px] sm:w-[76px] sm:h-[63px] drop-shadow-[0_5px_10px_rgba(0,0,0,0.4)]' },
        ],
    },
];

function getGreeting() {
    const hour = new Date().getHours();
    if (hour >= 4 && hour < 11) return 'Selamat pagi';
    if (hour >= 11 && hour < 15) return 'Selamat siang';
    if (hour >= 15 && hour < 18) return 'Selamat sore';
    return 'Selamat malam';
}

function getDisplayName(fullName) {
    if (!fullName) return 'Owner';
    return fullName.replace(/\s*\([^)]*\)\s*/g, '').trim().split(/\s+/)[0] || 'Owner';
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

function StockStatusBadge({ quantity, status }) {
    const qty = Number(quantity ?? 0);
    if (qty <= 0) {
        return (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] shrink-0">
                <XCircle className="w-3 h-3 text-[#DC2626]" />
                Habis
            </span>
        );
    }
    if (status !== 'safe') {
        return (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FDF3E3] text-[#8A5308] border border-[#F5D099] shrink-0">
                <AlertTriangle className="w-3 h-3 text-[#D98A1C]" />
                Menipis
            </span>
        );
    }
    return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] shrink-0">
            <CheckCircle2 className="w-3 h-3 text-[#10B981]" />
            Aman
        </span>
    );
}

function IconTile({ icon: Icon, tone = 'amber', size = 'md', className = '' }) {
    const toneMap = {
        amber: 'bg-gradient-to-br from-[#FDE6B8] to-[#FDF3E3] text-[#B87110] ring-1 ring-[#F5D099]/70',
        emerald: 'bg-gradient-to-br from-[#D1FAE5] to-[#ECFDF5] text-[#059669] ring-1 ring-[#A7F3D0]/80',
        navy: 'bg-gradient-to-br from-[#1E2E42] to-[#121A26] text-[#FCD34D] ring-1 ring-white/10',
        rose: 'bg-gradient-to-br from-[#FEE2E2] to-[#FEF2F2] text-[#DC2626] ring-1 ring-[#FECACA]/80',
        sky: 'bg-gradient-to-br from-[#E0F2FE] to-[#F0F9FF] text-[#0284C7] ring-1 ring-[#BAE6FD]/80',
    };
    const sizeMap = {
        sm: 'w-8 h-8 rounded-lg',
        md: 'w-10 h-10 rounded-xl',
        lg: 'w-11 h-11 rounded-2xl',
    };
    const iconSizeMap = {
        sm: 'w-4 h-4',
        md: 'w-[19px] h-[19px]',
        lg: 'w-5 h-5',
    };
    return (
        <span
            className={`inline-flex items-center justify-center shrink-0 transition-transform duration-300 ease-out group-hover:scale-110 group-hover:-rotate-3 ${toneMap[tone] || toneMap.amber} ${sizeMap[size] || sizeMap.md} ${className}`}
        >
            <Icon className={iconSizeMap[size] || iconSizeMap.md} />
        </span>
    );
}

function KpiSkeletonGrid() {
    return (
        <div className="space-y-4" aria-hidden="true">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="oi-card overflow-hidden">
                        <div className="h-1 w-full oi-skeleton rounded-none" />
                        <div className="p-5 space-y-3.5">
                            <div className="flex items-center justify-between gap-2">
                                <div className="oi-skeleton h-3.5 w-28" />
                                <div className="oi-skeleton h-10 w-10 rounded-xl" />
                            </div>
                            <div className="oi-skeleton h-7 w-36" />
                            <div className="oi-skeleton h-1.5 w-full rounded-full" />
                            <div className="pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between">
                                <div className="oi-skeleton h-3 w-24" />
                                <div className="oi-skeleton h-3 w-14" />
                            </div>
                        </div>
                    </div>
                ))}
            </div>
            <div className="oi-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                    <div className="oi-skeleton h-12 w-12 rounded-2xl shrink-0" />
                    <div className="space-y-2">
                        <div className="oi-skeleton h-3 w-28" />
                        <div className="oi-skeleton h-5 w-48" />
                    </div>
                </div>
                <div className="oi-skeleton h-9 w-40 rounded-xl" />
            </div>
        </div>
    );
}

function ChartSkeleton() {
    return (
        <div className="h-[268px] w-full flex flex-col justify-between p-2" aria-hidden="true">
            <div className="flex gap-3">
                <div className="oi-skeleton h-3 w-24" />
                <div className="oi-skeleton h-3 w-20" />
                <div className="oi-skeleton h-3 w-16" />
            </div>
            <div className="flex-1 flex items-end gap-3 pt-6">
                {[38, 66, 52, 84, 58, 76, 44, 90].map((h, i) => (
                    <div key={i} className="oi-skeleton flex-1 rounded-t-lg" style={{ height: `${h}%` }} />
                ))}
            </div>
            <div className="flex justify-between pt-3">
                {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="oi-skeleton h-2.5 w-14" />
                ))}
            </div>
        </div>
    );
}

function ListSkeleton({ rows = 4 }) {
    return (
        <div className="space-y-2.5" aria-hidden="true">
            {Array.from({ length: rows }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 p-3 rounded-xl border border-[#F1F5F9]">
                    <div className="oi-skeleton h-8 w-8 rounded-lg shrink-0" />
                    <div className="space-y-2 flex-1">
                        <div className="oi-skeleton h-3.5 w-2/3" />
                        <div className="oi-skeleton h-2.5 w-1/2" />
                    </div>
                    <div className="oi-skeleton h-5 w-16 rounded-full shrink-0" />
                </div>
            ))}
        </div>
    );
}

function MascotEmptyState({ src = '/assets/mascot/oi-07-confused.svg', title, description }) {
    return (
        <div className="py-7 px-4 text-center flex flex-col items-center justify-center">
            <img
                src={src}
                alt={title}
                loading="lazy"
                decoding="async"
                className="w-24 h-24 object-contain mb-2 select-none"
            />
            <p className="text-[13.5px] font-bold text-[#121A26]">{title}</p>
            {description && (
                <p className="text-[12px] text-slate-500 mt-0.5 max-w-xs">{description}</p>
            )}
        </div>
    );
}

function RankBadge({ rank }) {
    const styles = [
        'bg-gradient-to-br from-[#FCD34D] to-[#D98A1C] text-[#121A26] shadow-sm shadow-[#D98A1C]/30',
        'bg-[#121A26] text-[#FCD34D]',
        'bg-[#FDF3E3] text-[#8A5308] border border-[#F5D099]',
        'bg-slate-100 text-slate-600',
        'bg-slate-100 text-slate-500',
    ];
    return (
        <span
            className={`w-7 h-7 rounded-lg inline-flex items-center justify-center text-[11.5px] font-extrabold tabular-nums shrink-0 ${styles[rank] || styles[4]}`}
        >
            #{rank + 1}
        </span>
    );
}

export default function Dashboard({
    overview,
    branches = [],
    selectedBranchId,
    pendingOrders: pendingOrderRows = [],
}) {
    const { auth } = usePage().props;
    const user = auth?.user;
    const isOwner = user?.role === 'owner';

    const [isRefreshing, setIsRefreshing] = useState(false);
    const [isFiltering, setIsFiltering] = useState(false);
    const [loadError, setLoadError] = useState(null);
    const [lastUpdated, setLastUpdated] = useState(() => formatTimeHMS(new Date()));
    const [patrolState, setPatrolState] = useState({ sceneIdx: 0, lap: 0 });

    const activePatrolScene = CAVALRY_SCENES[patrolState.sceneIdx] || CAVALRY_SCENES[0];

    const advanceRandomPatrol = useCallback(() => {
        setPatrolState((prev) => {
            const candidates = CAVALRY_SCENES.map((_, i) => i).filter((i) => i !== prev.sceneIdx);
            const nextIdx = candidates[Math.floor(Math.random() * candidates.length)] ?? 0;
            return { sceneIdx: nextIdx, lap: prev.lap + 1 };
        });
    }, []);

    const inFlightRef = useRef(false);

    const kpis = overview?.kpis ?? {};
    const topProducts = overview?.top_products ?? [];
    const stockStatus = overview?.stock_status ?? [];
    const health = overview?.stock_composition?.health ?? {};
    const branchRevenue = overview?.branch_revenue ?? {};
    const forecast = overview?.forecast ?? {};

    const hasRevenueChartData = useMemo(() => {
        const series = branchRevenue?.series ?? [];
        return series.length > 0 && series.some((s) => (s.data ?? []).some((v) => Number(v) > 0));
    }, [branchRevenue]);

    const hasForecastChartData = useMemo(() => {
        const actual = forecast?.actual_weeks ?? [];
        const projected = forecast?.forecast_weeks ?? [];
        return actual.length > 0 || projected.length > 0;
    }, [forecast]);

    const bestSeller = topProducts[0] ?? null;
    const priorityStocks = useMemo(
        () => stockStatus.filter((item) => item.status !== 'safe' || Number(item.quantity) <= 0),
        [stockStatus]
    );

    const hasAnyOverviewData = Boolean(overview && overview.kpis);
    const isBusy = isFiltering;

    const performReload = useCallback(({ manual = false } = {}) => {
        if (inFlightRef.current) return;
        inFlightRef.current = true;
        if (manual) setIsRefreshing(true);

        router.reload({
            only: ['overview', 'pendingOrders'],
            data: manual ? { fresh: 1 } : {},
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => {
                setLoadError(null);
                setLastUpdated(formatTimeHMS(new Date()));
                if (manual) {
                    toast.success('Data dashboard berhasil diperbarui.');
                }
            },
            onError: () => {
                setLoadError('Gagal memuat data terbaru. Periksa koneksi lalu coba lagi.');
                if (manual) {
                    toast.error('Gagal memperbarui data dashboard.');
                }
            },
            onFinish: () => {
                inFlightRef.current = false;
                if (manual) setIsRefreshing(false);
            },
        });
    }, []);

    // Polling ringan otomatis tiap 25 detik — senyap tanpa popup modal, berhenti saat tab tidak aktif
    useEffect(() => {
        const intervalId = window.setInterval(() => {
            if (document.hidden || inFlightRef.current) return;
            performReload({ manual: false });
        }, POLL_INTERVAL_MS);

        const handleVisibilityChange = () => {
            if (!document.hidden && !inFlightRef.current) {
                performReload({ manual: false });
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);
        return () => {
            window.clearInterval(intervalId);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, [performReload]);

    const handleBranchChange = (e) => {
        const val = e.target.value;
        setIsFiltering(true);
        setLoadError(null);

        router.get('/dashboard', val ? { branch_id: val } : {}, {
            only: ['overview', 'pendingOrders', 'selectedBranchId'],
            preserveState: true,
            preserveScroll: true,
            onSuccess: () => setLastUpdated(formatTimeHMS(new Date())),
            onError: () => {
                setLoadError('Gagal memfilter cabang. Silakan coba lagi.');
                toast.error('Gagal memuat data cabang terpilih.');
            },
            onFinish: () => setIsFiltering(false),
        });
    };

    const handleResetBranch = () => {
        if (!selectedBranchId) return;
        setIsFiltering(true);
        setLoadError(null);
        router.get(
            '/dashboard',
            {},
            {
                only: ['overview', 'pendingOrders', 'selectedBranchId'],
                preserveState: true,
                preserveScroll: true,
                onSuccess: () => setLastUpdated(formatTimeHMS(new Date())),
                onError: () => {
                    setLoadError('Gagal mereset filter cabang.');
                    toast.error('Gagal mereset filter cabang.');
                },
                onFinish: () => setIsFiltering(false),
            }
        );
    };

    const greeting = getGreeting();
    const displayName = getDisplayName(user?.name);
    const totalBranches = kpis.total_branches ?? branches.length;
    const growthPct = typeof kpis.revenue_growth_pct === 'number' ? kpis.revenue_growth_pct : null;
    const totalOrders = Number(kpis.total_orders ?? 0);
    const completedOrders = Number(kpis.completed_orders ?? 0);
    const pendingOrders = Number(kpis.pending_orders ?? 0);
    const completionRate = totalOrders > 0 ? Math.round((completedOrders / totalOrders) * 100) : 0;

    const totalStockItems = Number(health.total_items ?? 0);
    const safeCount = Number(health.safe_count ?? 0);
    const lowCount = Number(health.low_count ?? 0);
    const emptyCount = Number(health.empty_count ?? 0);
    const totalAlertStockCount = lowCount + emptyCount;
    const kpiLowStockCount = Number(kpis.low_stock_count ?? totalAlertStockCount);
    const safeRatio = totalStockItems > 0 ? Math.round((safeCount / totalStockItems) * 100) : 100;
    const scopeLabel = overview?.scope_label || 'Seluruh Cabang';
    const periodDays = Number(overview?.days ?? 30);

    const weeklyTrendPct = useMemo(() => {
        const series = branchRevenue?.series ?? [];
        const weekCount = branchRevenue?.labels?.length ?? 0;
        if (series.length === 0 || weekCount < 3) return null;
        const sumAt = (idx) => series.reduce((acc, s) => acc + Number(s.data?.[idx] ?? 0), 0);
        const lastFullWeek = sumAt(weekCount - 2);
        const prevFullWeek = sumAt(weekCount - 3);
        if (prevFullWeek <= 0) return null;
        return Math.round(((lastFullWeek - prevFullWeek) / prevFullWeek) * 1000) / 10;
    }, [branchRevenue]);

    const forecastW5Delta = Number(forecast?.w5_delta_pct ?? 0);

    const emptyStockRows = useMemo(
        () => priorityStocks.filter((item) => Number(item.quantity ?? 0) <= 0),
        [priorityStocks]
    );
    const lowStockRows = useMemo(
        () => priorityStocks.filter((item) => Number(item.quantity ?? 0) > 0),
        [priorityStocks]
    );

    const actionableIssues = useMemo(() => {
        const items = [];
        if (emptyCount > 0) {
            items.push({
                key: 'stock-empty',
                severity: 'critical',
                icon: PackageX,
                badgeLabel: 'Kritis',
                title: `${emptyCount} item stok habis`,
                detail: `Stok di ${scopeLabel} sudah mencapai 0 dan perlu segera diisi ulang.`,
                rows: emptyStockRows.slice(0, 3).map((item) => ({
                    id: `empty-${item.id}`,
                    primary: `${item.product_name} — tersisa 0 ${item.unit}`,
                    secondary: `Min. ${formatNumber(item.min_stock_threshold)} ${item.unit} · ${item.branch_name}`,
                })),
                actionLabel: 'Isi Stok Sekarang',
                href: '/inventory',
            });
        }
        if (lowCount > 0) {
            items.push({
                key: 'stock-low',
                severity: 'warning',
                icon: AlertTriangle,
                badgeLabel: 'Urgensi Sedang',
                title: `${lowCount} item stok menipis`,
                detail: `Berada di bawah batas minimum untuk cakupan ${scopeLabel}.`,
                rows: lowStockRows.slice(0, 3).map((item) => ({
                    id: `low-${item.id}`,
                    primary: `${item.product_name} — tersisa ${formatNumber(item.quantity)} ${item.unit}`,
                    secondary: `Min. ${formatNumber(item.min_stock_threshold)} ${item.unit} · ${item.branch_name}`,
                })),
                actionLabel: 'Kelola Stok',
                href: '/inventory',
            });
        }
        if (pendingOrders > 0) {
            items.push({
                key: 'pending-orders',
                severity: 'info',
                icon: Clock,
                badgeLabel: 'Menunggu Konfirmasi',
                title: `${pendingOrders} pesanan menunggu konfirmasi`,
                detail: 'Perlu tindak lanjut agar segera diproses oleh cabang terkait.',
                rows: (pendingOrderRows ?? []).slice(0, 3).map((order) => ({
                    id: `ord-${order.id}`,
                    primary: `${order.order_code} · ${order.customer_name}`,
                    secondary: `${order.branch_name} · ${formatRp(order.total)} · ${formatDateTime(order.created_at)}`,
                })),
                actionLabel: 'Lihat Pesanan',
                href: '/whatsapp',
            });
        }
        return items;
    }, [emptyCount, lowCount, pendingOrders, scopeLabel, emptyStockRows, lowStockRows, pendingOrderRows]);

    const issueGridCols =
        actionableIssues.length === 1
            ? 'grid-cols-1'
            : actionableIssues.length === 2
              ? 'grid-cols-1 md:grid-cols-2'
              : 'grid-cols-1 md:grid-cols-3';

    return (
        <AppLayout active="dashboard" breadcrumb="Ringkasan">
            <Head title="Ringkasan Bisnis" />

            <div className="space-y-5">
                {/* A. HERO BANNER HEADER (Executive Navy + Working Mascot + Scenic Horse Patrol Track!) */}
                <section className="oi-hero-enter relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0E1622] via-[#152438] to-[#1A3348] text-white shadow-[0_18px_44px_rgba(18,26,38,0.18)] border border-white/[0.08]">
                    {/* Animated shimmer loading line (tampil halus saat refresh/filter tanpa memblok layar!) */}
                    {(isRefreshing || isFiltering) && (
                        <div className="absolute top-0 inset-x-0 h-[3px] bg-white/10 overflow-hidden z-20">
                            <div className="h-full w-1/2 oi-loader-bar" />
                        </div>
                    )}

                    {/* Subtle warm + aqua ambient glows */}
                    <div
                        className="oi-orb-1 pointer-events-none absolute -top-20 -right-12 w-72 h-72 rounded-full bg-[#F59E0B]/18 blur-3xl"
                        aria-hidden="true"
                    />
                    <div
                        className="oi-orb-2 pointer-events-none absolute -bottom-24 left-12 w-60 h-60 rounded-full bg-[#38BDF8]/15 blur-3xl"
                        aria-hidden="true"
                    />
                    <div className="oi-hero-grid pointer-events-none absolute inset-0 opacity-45" aria-hidden="true" />

                    <div className="relative p-5 sm:p-6 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-5">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
                            <div className="flex items-center gap-3 sm:block shrink-0">
                                <div className="relative shrink-0">
                                    <div className="w-[70px] h-[70px] sm:w-[88px] sm:h-[88px] rounded-full bg-gradient-to-b from-[#FFFBEB] via-[#FEF3C7] to-[#E0F2FE] ring-[3px] ring-[#F59E0B]/75 flex items-center justify-center p-1 shadow-[0_12px_28px_rgba(245,158,11,0.28)]">
                                        <img
                                            src="/assets/mascot/oi-19-office-work.svg"
                                            alt="Maskot Oi bekerja ceria di meja kantor"
                                            width={84}
                                            height={84}
                                            className="w-full h-full object-contain select-none"
                                        />
                                    </div>
                                    <span
                                        className="oi-pulse-dot absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full bg-[#10B981] ring-[3px] ring-[#152438]"
                                        title="Sinkron real-time aktif"
                                    />
                                </div>
                                <div className="flex flex-col gap-1 sm:hidden">
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#10B981]/20 border border-[#10B981]/35 text-[11px] font-bold text-[#6EE7B7] w-fit">
                                        <Sparkles className="w-3 h-3" />
                                        Live Real-Time
                                    </span>
                                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#CBD5E1] tabular-nums">
                                        <Clock className="w-3 h-3 text-[#FCD34D]" />
                                        Diperbarui {lastUpdated}
                                    </span>
                                </div>
                            </div>

                            <div className="min-w-0 space-y-1.5">
                                <div className="hidden sm:flex flex-wrap items-center gap-2">
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#10B981]/20 border border-[#10B981]/35 text-[11px] font-bold text-[#6EE7B7]">
                                        <Sparkles className="w-3 h-3" />
                                        Live Real-Time
                                    </span>
                                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#CBD5E1] tabular-nums">
                                        <Clock className="w-3 h-3 text-[#FCD34D]" />
                                        Diperbarui {lastUpdated}
                                    </span>
                                </div>

                                <h1 className="text-[22px] sm:text-[27px] font-extrabold tracking-tight leading-tight text-white">
                                    {`${greeting}, `}
                                    <span className="oi-text-shimmer">{displayName}!</span>
                                </h1>

                                <p className="text-[12.5px] sm:text-[13.5px] text-[#CBD5E1] leading-snug max-w-2xl">
                                    Pantau omzet, pesanan, kesehatan stok cabang, dan tindak lanjut penting dalam satu layar.
                                </p>

                                <div className="pt-1 flex flex-wrap items-center gap-2 text-[11px] font-semibold tabular-nums">
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.08] border border-white/10 text-[#FCD34D]">
                                        <Building2 className="w-3 h-3" />
                                        {isOwner
                                            ? `${scopeLabel}${selectedBranchId ? '' : ` (${totalBranches})`}`
                                            : user?.branch?.name || scopeLabel}
                                    </span>
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.08] border border-white/10 text-[#E2E8F0]">
                                        <CalendarDays className="w-3 h-3 text-[#34D399]" />
                                        {periodDays} hari terakhir
                                        {overview?.period_start && overview?.period_end
                                            ? ` · ${overview.period_start} – ${overview.period_end}`
                                            : ''}
                                    </span>
                                    {isOwner && selectedBranchId && (
                                        <button
                                            type="button"
                                            onClick={handleResetBranch}
                                            disabled={isFiltering}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#D98A1C]/20 hover:bg-[#D98A1C]/35 border border-[#E89D2C]/40 text-[#FCD34D] transition cursor-pointer disabled:opacity-60"
                                        >
                                            <RotateCcw className="w-3 h-3" />
                                            Reset Cabang
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Action controls */}
                        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                            {isOwner && branches.length > 0 && (
                                <div className="relative flex-1 sm:flex-initial min-w-[165px] xl:w-[210px]">
                                    <Building2 className="w-4 h-4 text-[#FCD34D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                    <select
                                        value={selectedBranchId || ''}
                                        onChange={handleBranchChange}
                                        disabled={isFiltering}
                                        aria-label="Filter cabang"
                                        className="w-full pl-9 pr-8 py-2.5 rounded-xl bg-white/[0.1] hover:bg-white/[0.15] border border-white/15 text-[13px] font-semibold text-white focus:outline-none focus:ring-2 focus:ring-[#E89D2C]/50 focus:border-[#E89D2C] disabled:opacity-60 transition cursor-pointer"
                                    >
                                        <option value="" className="text-[#0F172A]">
                                            Semua Cabang ({totalBranches})
                                        </option>
                                        {branches.map((b) => (
                                            <option key={b.id} value={b.id} className="text-[#0F172A]">
                                                {b.name} ({b.region})
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            <button
                                type="button"
                                onClick={() => performReload({ manual: true })}
                                disabled={isRefreshing || isFiltering}
                                className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/[0.1] hover:bg-white/[0.18] border border-white/15 text-[13px] font-semibold text-white transition disabled:opacity-60 cursor-pointer"
                            >
                                <RefreshCw className={`w-4 h-4 text-[#FCD34D] ${isRefreshing ? 'animate-spin' : ''}`} />
                                <span>{isRefreshing ? 'Memuat...' : 'Perbarui'}</span>
                            </button>

                            <Link
                                href="/reports"
                                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#E89D2C] hover:bg-[#F5B041] text-[#121A26] text-[13px] font-extrabold shadow-lg shadow-[#D98A1C]/25 transition hover:-translate-y-0.5 active:scale-[0.98]"
                            >
                                Laporan Lengkap
                                <ArrowRight className="w-4 h-4" />
                            </Link>
                        </div>
                    </div>

                    {/* Scenic Cavalry Convoy Strip: Random Patroli Kavaleri (Konvoi Penuh / Kurir Peti / Komandan Solo / Kawal Gerobak) */}
                    <div
                        className="oi-patrol-track relative border-t border-white/[0.08] bg-[#0B1220]/45 px-4 sm:px-6 pt-2.5 pb-2 overflow-hidden"
                        title="Arahkan kursor untuk menjeda, otomatis acak formasi setiap putaran"
                    >
                        <div className="flex items-center justify-between text-[10.5px] font-semibold text-[#94A3B8]/90 select-none">
                            <span className="inline-flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] oi-pulse-dot" />
                                <span>{activePatrolScene.label}</span>
                            </span>
                            <div className="hidden md:flex items-center gap-4 text-[10.5px] text-[#CBD5E1]/75">
                                {(branches.slice(0, 5).length > 0
                                    ? branches.slice(0, 5).map((b) => b.name)
                                    : ['Palembang Pusat', 'Jakarta Selatan', 'Bandung Dago', 'Surabaya Timur', 'Medan Kesawan']
                                ).map((branchName) => (
                                    <span key={branchName} className="inline-flex items-center gap-1">
                                        <MapPin className="w-2.5 h-2.5 text-[#FBBF24]" />
                                        {branchName}
                                    </span>
                                ))}
                            </div>
                            <span className="text-[#FCD34D]/95 tabular-nums">
                                {totalBranches} cabang terkawal
                            </span>
                        </div>

                        {/* Track jalan + Formasi Acak Tiap Putaran */}
                        <div className="oi-patrol-stage relative h-[64px] sm:h-[72px] mt-1 overflow-hidden">
                            <div
                                aria-hidden="true"
                                className="absolute inset-x-0 bottom-2 border-b border-dashed border-[#38BDF8]/35"
                            />
                            <div
                                key={patrolState.lap}
                                onAnimationEnd={advanceRandomPatrol}
                                style={{ animationDuration: `${activePatrolScene.duration}s` }}
                                className="oi-patrol-runner absolute left-0 bottom-0 flex items-end gap-1 sm:gap-2.5 pointer-events-none select-none"
                            >
                                {activePatrolScene.units.map((unit, idx) => (
                                    <img
                                        key={`${activePatrolScene.id}-${idx}`}
                                        src={unit.src}
                                        alt={unit.alt}
                                        className={`${unit.cls} object-contain`}
                                    />
                                ))}
                            </div>
                        </div>
                    </div>
                </section>

                {/* ERROR STATE BANNER */}
                {loadError && (
                    <div
                        role="alert"
                        className="oi-enter rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                        <div className="flex items-center gap-2.5 text-[13px] font-medium text-[#991B1B]">
                            <XCircle className="w-4.5 h-4.5 shrink-0 text-[#DC2626]" />
                            <span>{loadError}</span>
                        </div>
                        <button
                            type="button"
                            onClick={() => performReload({ manual: true })}
                            disabled={isRefreshing}
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[12.5px] font-semibold transition shrink-0 disabled:opacity-60"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                            Coba Lagi
                        </button>
                    </div>
                )}

                {/* B. 4-CARD KPI GRID + SPOTLIGHT BEST SELLER */}
                {isBusy || !hasAnyOverviewData ? (
                    <KpiSkeletonGrid />
                ) : (
                    <div className="space-y-4">
                        <section
                            aria-label="Ringkasan KPI Bisnis"
                            className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
                        >
                            {/* KPI 1: Total Omzet */}
                            <div className="group oi-hero-enter oi-card overflow-hidden flex flex-col justify-between hover:-translate-y-1 hover:border-[#10B981]/60 hover:shadow-lg hover:shadow-[#10B981]/10 transition-all duration-300">
                                <div className="h-1 w-full bg-gradient-to-r from-[#10B981] to-[#34D399]" />
                                <div className="p-5 flex-1 flex flex-col justify-between gap-3.5">
                                    <div>
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-[12.5px] font-semibold text-slate-500">
                                                Total Omzet ({periodDays} Hari)
                                            </span>
                                            <span className="w-12 h-12 rounded-2xl overflow-hidden ring-1 ring-[#A7F3D0] shadow-xs shrink-0 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3">
                                                <img
                                                    src="/assets/mascot/oi-28-kpi-omzet.svg"
                                                    alt="Maskot Total Omzet"
                                                    width={48}
                                                    height={48}
                                                    className="w-full h-full object-cover select-none"
                                                />
                                            </span>
                                        </div>
                                        <div className="mt-3 text-[23px] xl:text-[24px] font-extrabold text-[#121A26] tabular-nums tracking-tight">
                                            {formatRp(kpis.total_revenue)}
                                        </div>
                                    </div>
                                    <div className="space-y-2.5">
                                        <div className="h-1.5 rounded-full bg-[#ECFDF5] overflow-hidden">
                                            <div
                                                className="h-full rounded-full bg-gradient-to-r from-[#10B981] to-[#34D399] transition-all duration-700"
                                                style={{ width: `${Math.min(100, Math.max(18, Math.abs(growthPct ?? 45)))}%` }}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between gap-2 text-[11.5px]">
                                            {growthPct !== null ? (
                                                <span
                                                    className={`inline-flex items-center gap-1 font-bold tabular-nums ${growthPct >= 0 ? 'text-[#059669]' : 'text-[#DC2626]'}`}
                                                >
                                                    {growthPct >= 0 ? (
                                                        <TrendingUp className="w-3.5 h-3.5" />
                                                    ) : (
                                                        <TrendingDown className="w-3.5 h-3.5" />
                                                    )}
                                                    {growthPct >= 0 ? '+' : ''}
                                                    {growthPct}% vs lalu
                                                </span>
                                            ) : (
                                                <span className="text-slate-400">Periode berjalan</span>
                                            )}
                                            <Link
                                                href="/reports"
                                                className="font-bold text-[#059669] hover:text-[#047857] inline-flex items-center gap-0.5"
                                            >
                                                Laporan <ArrowUpRight className="w-3 h-3" />
                                            </Link>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* KPI 2: Total Pesanan */}
                            <div className="group oi-hero-enter oi-hero-delay-1 oi-card overflow-hidden flex flex-col justify-between hover:-translate-y-1 hover:border-[#2A4365]/40 hover:shadow-lg hover:shadow-[#121A26]/10 transition-all duration-300">
                                <div className="h-1 w-full bg-gradient-to-r from-[#121A26] to-[#3B5B82]" />
                                <div className="p-5 flex-1 flex flex-col justify-between gap-3.5">
                                    <div>
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-[12.5px] font-semibold text-slate-500">
                                                Total Pesanan
                                            </span>
                                            <span className="w-12 h-12 rounded-2xl overflow-hidden ring-1 ring-[#1E2E42]/20 shadow-xs shrink-0 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3">
                                                <img
                                                    src="/assets/mascot/oi-29-kpi-orders.svg"
                                                    alt="Maskot Total Pesanan"
                                                    width={48}
                                                    height={48}
                                                    className="w-full h-full object-cover select-none"
                                                />
                                            </span>
                                        </div>
                                        <div className="mt-3 text-[23px] xl:text-[24px] font-extrabold text-[#121A26] tabular-nums tracking-tight">
                                            {formatNumber(totalOrders)}{' '}
                                            <span className="text-[13px] font-semibold text-slate-400">pesanan</span>
                                        </div>
                                    </div>
                                    <div className="space-y-2.5">
                                        <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                            <div
                                                className="h-full rounded-full bg-gradient-to-r from-[#121A26] to-[#2A4365] transition-all duration-700"
                                                style={{ width: `${Math.max(6, completionRate)}%` }}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between gap-2 text-[11.5px] tabular-nums">
                                            <span className="inline-flex items-center gap-1 text-slate-600">
                                                <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
                                                <strong className="text-[#121A26]">{formatNumber(completedOrders)}</strong> selesai
                                            </span>
                                            <span className="font-bold text-[#1E2E42]">{completionRate}% tuntas</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* KPI 3: Pesanan Menunggu */}
                            <div className="group oi-hero-enter oi-hero-delay-2 oi-card overflow-hidden flex flex-col justify-between hover:-translate-y-1 hover:border-[#D98A1C]/60 hover:shadow-lg hover:shadow-[#D98A1C]/10 transition-all duration-300">
                                <div className="h-1 w-full bg-gradient-to-r from-[#D98A1C] to-[#FCD34D]" />
                                <div className="p-5 flex-1 flex flex-col justify-between gap-3.5">
                                    <div>
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-[12.5px] font-semibold text-slate-500">
                                                Pesanan Menunggu
                                            </span>
                                            <span className="w-12 h-12 rounded-2xl overflow-hidden ring-1 ring-[#FDE68A] shadow-xs shrink-0 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3">
                                                <img
                                                    src="/assets/mascot/oi-30-kpi-queue.svg"
                                                    alt="Maskot Pesanan Menunggu"
                                                    width={48}
                                                    height={48}
                                                    className="w-full h-full object-cover select-none"
                                                />
                                            </span>
                                        </div>
                                        <div className="mt-3 text-[23px] xl:text-[24px] font-extrabold text-[#121A26] tabular-nums tracking-tight">
                                            {formatNumber(pendingOrders)}{' '}
                                            <span className="text-[13px] font-semibold text-slate-400">antrean</span>
                                        </div>
                                    </div>
                                    <div className="space-y-2.5">
                                        <div className="h-1.5 rounded-full bg-[#FDF3E3] overflow-hidden">
                                            <div
                                                className={`h-full rounded-full transition-all duration-700 ${pendingOrders > 0 ? 'bg-gradient-to-r from-[#D98A1C] to-[#F5B041]' : 'bg-[#10B981]'}`}
                                                style={{
                                                    width: `${pendingOrders > 0 ? Math.min(100, Math.max(12, Math.round((pendingOrders / Math.max(1, totalOrders)) * 100))) : 100}%`,
                                                }}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between gap-2 text-[11.5px]">
                                            <span
                                                className={`font-bold ${pendingOrders > 0 ? 'text-[#B87110]' : 'text-[#059669]'}`}
                                            >
                                                {pendingOrders > 0 ? 'Perlu tindak lanjut' : 'Semua beres!'}
                                            </span>
                                            <Link
                                                href="/whatsapp"
                                                className="font-bold text-[#B87110] hover:text-[#D98A1C] inline-flex items-center gap-0.5"
                                            >
                                                Agen WA <ArrowUpRight className="w-3 h-3" />
                                            </Link>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* KPI 4: Stok Perlu Restock */}
                            <div className="group oi-hero-enter oi-hero-delay-3 oi-card overflow-hidden flex flex-col justify-between hover:-translate-y-1 hover:border-[#DC2626]/40 hover:shadow-lg hover:shadow-[#DC2626]/10 transition-all duration-300">
                                <div
                                    className={`h-1 w-full bg-gradient-to-r ${emptyCount > 0 ? 'from-[#DC2626] to-[#FB7185]' : kpiLowStockCount > 0 ? 'from-[#D98A1C] to-[#FBBF24]' : 'from-[#10B981] to-[#34D399]'}`}
                                />
                                <div className="p-5 flex-1 flex flex-col justify-between gap-3.5">
                                    <div>
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-[12.5px] font-semibold text-slate-500">
                                                Stok Perlu Restock
                                            </span>
                                            <span className="w-12 h-12 rounded-2xl overflow-hidden ring-1 ring-[#FECACA] shadow-xs shrink-0 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3">
                                                <img
                                                    src="/assets/mascot/oi-31-kpi-restock.svg"
                                                    alt="Maskot Stok Perlu Restock"
                                                    width={48}
                                                    height={48}
                                                    className="w-full h-full object-cover select-none"
                                                />
                                            </span>
                                        </div>
                                        <div className="mt-3 text-[23px] xl:text-[24px] font-extrabold text-[#121A26] tabular-nums tracking-tight">
                                            {formatNumber(kpiLowStockCount)}{' '}
                                            <span className="text-[13px] font-semibold text-slate-400">item</span>
                                        </div>
                                    </div>
                                    <div className="space-y-2.5">
                                        <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                            <div
                                                className={`h-full rounded-full transition-all duration-700 ${emptyCount > 0 ? 'bg-[#DC2626]' : kpiLowStockCount > 0 ? 'bg-[#D98A1C]' : 'bg-[#10B981]'}`}
                                                style={{ width: `${safeRatio}%` }}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between gap-2 text-[11.5px] tabular-nums">
                                            <span
                                                className={`font-bold ${emptyCount > 0 ? 'text-[#DC2626]' : kpiLowStockCount > 0 ? 'text-[#B87110]' : 'text-[#059669]'}`}
                                            >
                                                {emptyCount > 0
                                                    ? `${lowCount} menipis · ${emptyCount} habis`
                                                    : kpiLowStockCount > 0
                                                      ? `${kpiLowStockCount} menipis`
                                                      : `${safeRatio}% stok aman`}
                                            </span>
                                            <Link
                                                href="/inventory"
                                                className="font-bold text-[#B87110] hover:text-[#D98A1C] inline-flex items-center gap-0.5"
                                            >
                                                Stok <ArrowUpRight className="w-3 h-3" />
                                            </Link>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </section>

                        {/* BEST SELLER CHAMPION SPOTLIGHT + QUICK ACTIONS RIBBON */}
                        <section className="oi-hero-enter oi-hero-delay-4 rounded-2xl border border-[#F5D099] bg-gradient-to-r from-[#FFFBF2] via-white to-[#ECFDF5]/60 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm">
                            <div className="group flex items-center gap-4 min-w-0">
                                <div className="w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-2xl bg-gradient-to-br from-[#FFFBEB] via-[#FEF3C7] to-[#FDE68A]/80 border border-[#F5D099] flex items-center justify-center p-1 shrink-0 shadow-md shadow-[#D98A1C]/15 transition-transform duration-300 group-hover:scale-105 group-hover:-rotate-2">
                                    <img
                                        src="/assets/mascot/oi-25-champion-trophy.svg"
                                        alt="Maskot Juara Produk Terlaris #1"
                                        width={64}
                                        height={64}
                                        className="w-full h-full object-contain select-none"
                                    />
                                </div>
                                <div className="min-w-0">
                                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#B87110]">
                                        <Award className="w-3.5 h-3.5" />
                                        Produk Terlaris #1 ({scopeLabel})
                                    </div>
                                    <div className="mt-0.5 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                                        <span className="text-[18px] sm:text-[20px] font-extrabold text-[#121A26] truncate">
                                            {bestSeller ? bestSeller.name : 'Belum ada data penjualan'}
                                        </span>
                                        {bestSeller && (
                                            <span className="text-[16px] font-extrabold text-[#B87110] tabular-nums">
                                                {formatRp(bestSeller.total_sales)}
                                            </span>
                                        )}
                                    </div>
                                    {bestSeller && (
                                        <div className="text-[12px] text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 tabular-nums">
                                            <span>{formatNumber(bestSeller.total_qty)} {bestSeller.unit} terjual</span>
                                            <span className="text-slate-300">·</span>
                                            <span className="inline-flex items-center gap-1 font-semibold text-[#059669]">
                                                <MapPin className="w-3 h-3" />
                                                Teratas di {bestSeller.top_branch_name}
                                            </span>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <Link
                                    href="/inventory"
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#D98A1C] text-[12.5px] font-bold text-[#121A26] transition"
                                >
                                    <Boxes className="w-3.5 h-3.5 text-[#D98A1C]" />
                                    Kelola Stok
                                </Link>
                                <Link
                                    href="/whatsapp"
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#ECFDF5] border border-[#A7F3D0] text-[12.5px] font-bold text-[#065F46] transition"
                                >
                                    <MessageSquareCode className="w-3.5 h-3.5 text-[#10B981]" />
                                    Agen WA AI
                                </Link>
                                <Link
                                    href="/reports"
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#121A26] hover:bg-[#1E2E42] text-white text-[12.5px] font-bold transition"
                                >
                                    <BarChart3 className="w-3.5 h-3.5 text-[#FCD34D]" />
                                    Unduh Laporan
                                </Link>
                            </div>
                        </section>
                    </div>
                )}

                {/* B2. PANEL PERLU PERHATIAN SEGERA */}
                {!isBusy && hasAnyOverviewData && actionableIssues.length > 0 && (
                    <section
                        aria-label="Perlu Perhatian"
                        className="oi-hero-enter rounded-2xl border border-[#F5D099] bg-gradient-to-br from-[#FFFBF2] to-white p-4 sm:p-5 shadow-sm"
                    >
                        <div className="flex items-center justify-between gap-2 mb-3.5">
                            <div className="group flex items-center gap-3.5">
                                <span className="relative w-14 h-14 rounded-2xl bg-gradient-to-br from-[#FFFBEB] via-[#FEF3C7] to-[#FED7AA]/70 border border-[#F5D099] flex items-center justify-center p-1 shrink-0 shadow-sm transition-transform duration-300 group-hover:scale-105">
                                    <img
                                        src="/assets/mascot/oi-26-alert-patrol.svg"
                                        alt="Maskot Pengingat Perlu Perhatian Segera"
                                        width={50}
                                        height={50}
                                        className="w-full h-full object-contain select-none"
                                    />
                                    <span className="oi-pulse-dot absolute -top-1 -right-1 w-3 h-3 rounded-full bg-[#EF4444] ring-2 ring-[#FFFBF2]" />
                                </span>
                                <div>
                                    <h2 className="text-[15.5px] font-extrabold text-[#121A26]">
                                        Perlu Perhatian Segera
                                    </h2>
                                    <p className="text-[12px] text-slate-600">
                                        {actionableIssues.length} hal penting untuk cakupan{' '}
                                        <span className="font-bold text-[#121A26]">{scopeLabel}</span>
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className={`grid ${issueGridCols} gap-4`}>
                            {actionableIssues.map((issue) => {
                                const IssueIcon = issue.icon;
                                const isCrit = issue.severity === 'critical';
                                const isInfo = issue.severity === 'info';
                                return (
                                    <div
                                        key={issue.key}
                                        className={`group rounded-xl border p-4 bg-white flex flex-col justify-between gap-3.5 hover:shadow-md transition-all duration-300 ${
                                            isCrit
                                                ? 'border-[#FECACA]'
                                                : isInfo
                                                  ? 'border-[#BAE6FD]'
                                                  : 'border-[#F5D099]'
                                        }`}
                                    >
                                        <div className="space-y-2.5">
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <IconTile
                                                        icon={IssueIcon}
                                                        tone={isCrit ? 'rose' : isInfo ? 'sky' : 'amber'}
                                                        size="sm"
                                                    />
                                                    <span className="text-[13.5px] font-bold text-[#121A26] leading-snug">
                                                        {issue.title}
                                                    </span>
                                                </div>
                                                <span
                                                    className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold shrink-0 ${
                                                        isCrit
                                                            ? 'bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]'
                                                            : isInfo
                                                              ? 'bg-[#F0F9FF] text-[#0369A1] border border-[#BAE6FD]'
                                                              : 'bg-[#FDF3E3] text-[#8A5308] border border-[#F5D099]'
                                                    }`}
                                                >
                                                    {issue.badgeLabel}
                                                </span>
                                            </div>

                                            <p className="text-[12px] text-slate-500 leading-relaxed">
                                                {issue.detail}
                                            </p>

                                            {issue.rows?.length > 0 && (
                                                <ul className="space-y-2 pt-0.5">
                                                    {issue.rows.map((row) => (
                                                        <li
                                                            key={row.id}
                                                            className={`rounded-lg px-3 py-2 border text-[12px] ${
                                                                isCrit
                                                                    ? 'bg-[#FEF2F2]/60 border-[#FEE2E2]'
                                                                    : isInfo
                                                                      ? 'bg-[#F0F9FF]/60 border-[#E0F2FE]'
                                                                      : 'bg-[#FFFBF2] border-[#F5D099]/60'
                                                            }`}
                                                        >
                                                            <div className="font-semibold text-[#121A26] leading-snug">
                                                                {row.primary}
                                                            </div>
                                                            <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                                                                {row.secondary}
                                                            </div>
                                                        </li>
                                                    ))}
                                                </ul>
                                            )}
                                        </div>

                                        <div className="pt-1">
                                            <Link
                                                href={issue.href}
                                                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[12px] font-bold transition ${
                                                    isCrit
                                                        ? 'bg-[#FEF2F2] text-[#991B1B] hover:bg-[#FEE2E2]'
                                                        : isInfo
                                                          ? 'bg-[#E0F2FE] text-[#0369A1] hover:bg-[#BAE6FD]'
                                                          : 'bg-[#FDF3E3] text-[#8A5308] hover:bg-[#FDE6C0]'
                                                }`}
                                            >
                                                {issue.actionLabel}
                                                <ArrowRight className="w-3.5 h-3.5" />
                                            </Link>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                )}

                {/* C & D. CHARTS ROW — Dengan Panggung Maskot Interaktif di Atas Masing-Masing Grafik! */}
                <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                    {/* Chart 1: Omzet Antar Cabang + Maskot Oi Naik Tangga Grafik */}
                    <div className="group oi-hero-enter oi-card overflow-hidden xl:col-span-6 hover:border-[#0EA5E9]/50 hover:shadow-lg hover:shadow-[#0EA5E9]/10 transition-all duration-300">
                        <div className="h-1.5 w-full bg-gradient-to-r from-[#1E2E42] via-[#0EA5E9] to-[#F59E0B]" />
                        <div className="p-5 sm:p-6">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 pb-4 border-b border-[#F1F5F9]">
                                <div className="flex items-center gap-3.5 min-w-0">
                                    <div className="oi-mascot-perch w-16 h-14 sm:w-[74px] sm:h-[62px] rounded-2xl bg-gradient-to-br from-[#F0F9FF] via-[#E0F2FE] to-[#FEF3C7]/70 border border-[#BAE6FD] flex items-center justify-center p-1 shrink-0 shadow-xs">
                                        <img
                                            src="/assets/mascot/oi-20-chart-revenue.svg"
                                            alt="Maskot grafik omzet cabang"
                                            width={68}
                                            height={56}
                                            loading="lazy"
                                            decoding="async"
                                            className="w-full h-full object-contain select-none"
                                        />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-[#0284C7]">
                                            <BarChart3 className="w-3 h-3" />
                                            Performa Cabang
                                        </div>
                                        <h2 className="text-[16.5px] font-extrabold text-[#121A26] leading-tight mt-0.5">
                                            Omzet Antar Cabang
                                        </h2>
                                        <p className="text-[12px] text-slate-500 mt-0.5">
                                            {selectedBranchId
                                                ? 'Cabang terpilih vs 2 cabang teratas'
                                                : 'Tren mingguan 3 cabang teratas (4 minggu)'}
                                        </p>
                                    </div>
                                </div>
                                {weeklyTrendPct !== null && (
                                    <span
                                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums shrink-0 self-start sm:self-auto ${
                                            weeklyTrendPct >= 0
                                                ? 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]'
                                                : 'bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]'
                                        }`}
                                    >
                                        {weeklyTrendPct >= 0 ? (
                                            <TrendingUp className="w-3 h-3" />
                                        ) : (
                                            <TrendingDown className="w-3 h-3" />
                                        )}
                                        M3 vs M2: {weeklyTrendPct >= 0 ? '+' : ''}
                                        {weeklyTrendPct}%
                                    </span>
                                )}
                            </div>
                            {isBusy ? (
                                <ChartSkeleton />
                            ) : hasRevenueChartData ? (
                                <BranchRevenueChart branchRevenue={branchRevenue} />
                            ) : (
                                <MascotEmptyState
                                    title="Belum ada grafik omzet"
                                    description="Data penjualan selesai pada periode ini belum tersedia."
                                />
                            )}
                        </div>
                    </div>

                    {/* Chart 2: Prediksi Permintaan 4 Minggu + Maskot Oi Berselancar Gelombang Warna */}
                    <div className="group oi-hero-enter oi-hero-delay-1 oi-card overflow-hidden xl:col-span-6 hover:border-[#F59E0B]/55 hover:shadow-lg hover:shadow-[#F59E0B]/10 transition-all duration-300">
                        <div className="h-1.5 w-full oi-forecast-ribbon" />
                        <div className="p-5 sm:p-6">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 pb-4 border-b border-[#F1F5F9]">
                                <div className="flex items-center gap-3.5 min-w-0">
                                    <div className="oi-mascot-perch w-16 h-14 sm:w-[74px] sm:h-[62px] rounded-2xl bg-gradient-to-br from-[#FFFBEB] via-[#FEF3C7]/80 to-[#FFE4E6]/60 border border-[#FDE68A] flex items-center justify-center p-1 shrink-0 shadow-xs">
                                        <img
                                            src="/assets/mascot/oi-21-chart-forecast.svg"
                                            alt="Maskot prediksi permintaan mingguan"
                                            width={68}
                                            height={56}
                                            loading="lazy"
                                            decoding="async"
                                            className="w-full h-full object-contain select-none"
                                        />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-[#D97706]">
                                            <LineChart className="w-3 h-3" />
                                            Proyeksi Mingguan
                                        </div>
                                        <h2 className="text-[16.5px] font-extrabold text-[#121A26] leading-tight mt-0.5">
                                            Prediksi Permintaan 4 Minggu
                                        </h2>
                                        <p className="text-[12px] text-slate-500 mt-0.5 tabular-nums">
                                            Estimasi <strong className="text-[#121A26]">{formatNumber(kpis.projected_4w_qty ?? 0)} unit</strong> · {formatRp(kpis.projected_4w_revenue ?? 0)}
                                        </p>
                                    </div>
                                </div>
                                <span
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums shrink-0 self-start sm:self-auto ${
                                        forecastW5Delta >= 0
                                            ? 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]'
                                            : 'bg-[#FDF3E3] text-[#8A5308] border border-[#F5D099]'
                                    }`}
                                >
                                    {forecastW5Delta >= 0 ? (
                                        <TrendingUp className="w-3 h-3" />
                                    ) : (
                                        <TrendingDown className="w-3 h-3" />
                                    )}
                                    M5: {forecastW5Delta >= 0 ? '+' : ''}
                                    {forecastW5Delta}%
                                </span>
                            </div>
                            {isBusy ? (
                                <ChartSkeleton />
                            ) : hasForecastChartData ? (
                                <DemandForecastChart forecast={forecast} />
                            ) : (
                                <MascotEmptyState
                                    title="Data prediksi belum tersedia"
                                    description="Riwayat penjualan mingguan belum cukup untuk estimasi."
                                />
                            )}
                        </div>
                    </div>
                </section>

                {/* E, F & G. BOTTOM 3-COL BENTO GRID — Masing-Masing Kartu Ditemani Maskot Spesifik */}
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* E. Ringkasan Kesehatan Stok */}
                    <div className="group oi-card p-5 lg:col-span-4 flex flex-col hover:border-[#10B981]/50 hover:shadow-md transition-all duration-300">
                        <div className="flex items-center justify-between gap-2 pb-3 mb-2 border-b border-[#F1F5F9]">
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#ECFDF5] to-[#D1FAE5]/80 border border-[#A7F3D0] flex items-center justify-center p-1 shrink-0 transition-transform duration-300 group-hover:scale-105">
                                    <img
                                        src="/assets/mascot/oi-05-carry-stock.svg"
                                        alt="Maskot stok barang"
                                        width={44}
                                        height={44}
                                        loading="lazy"
                                        decoding="async"
                                        className="w-full h-full object-contain select-none"
                                    />
                                </div>
                                <div className="min-w-0">
                                    <h2 className="text-[15.5px] font-extrabold text-[#121A26]">
                                        Kesehatan Stok
                                    </h2>
                                    <p className="text-[11.5px] text-slate-500 tabular-nums">
                                        {formatNumber(kpis.total_stock_units ?? 0)} unit · {totalStockItems} item
                                    </p>
                                </div>
                            </div>
                            <Link
                                href="/inventory"
                                className="inline-flex items-center gap-0.5 text-[12px] font-bold text-[#059669] hover:text-[#047857] shrink-0"
                            >
                                Kelola <ArrowUpRight className="w-3.5 h-3.5" />
                            </Link>
                        </div>

                        {isBusy ? (
                            <ChartSkeleton />
                        ) : totalStockItems === 0 ? (
                            <MascotEmptyState
                                src="/assets/mascot/oi-05-carry-stock.svg"
                                title="Belum ada data stok"
                                description="Tambahkan stok cabang di halaman Stok Multi-Cabang."
                            />
                        ) : (
                            <>
                                <StockHealthDoughnutChart health={health} />
                                <div className="mt-3 grid grid-cols-3 gap-2 pt-3 border-t border-[#F1F5F9]">
                                    <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0]/70 px-2 py-2.5 text-center">
                                        <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981] mx-auto mb-0.5" />
                                        <div className="text-[16px] font-extrabold text-[#065F46] tabular-nums leading-tight">
                                            {safeCount}
                                        </div>
                                        <div className="text-[10.5px] font-semibold text-[#059669]">Aman</div>
                                    </div>
                                    <div className="rounded-xl bg-[#FDF3E3] border border-[#F5D099]/70 px-2 py-2.5 text-center">
                                        <AlertTriangle className="w-3.5 h-3.5 text-[#D98A1C] mx-auto mb-0.5" />
                                        <div className="text-[16px] font-extrabold text-[#8A5308] tabular-nums leading-tight">
                                            {lowCount}
                                        </div>
                                        <div className="text-[10.5px] font-semibold text-[#B87110]">Menipis</div>
                                    </div>
                                    <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA]/70 px-2 py-2.5 text-center">
                                        <XCircle className="w-3.5 h-3.5 text-[#DC2626] mx-auto mb-0.5" />
                                        <div className="text-[16px] font-extrabold text-[#991B1B] tabular-nums leading-tight">
                                            {emptyCount}
                                        </div>
                                        <div className="text-[10.5px] font-semibold text-[#DC2626]">Habis</div>
                                    </div>
                                </div>
                            </>
                        )}
                    </div>

                    {/* F. Top 5 Produk Terlaris */}
                    <div className="group oi-card p-5 lg:col-span-4 flex flex-col hover:border-[#D98A1C]/50 hover:shadow-md transition-all duration-300">
                        <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-[#F1F5F9]">
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#FFFBEB] to-[#FEF3C7] border border-[#FDE68A] flex items-center justify-center p-1 shrink-0 transition-transform duration-300 group-hover:scale-105">
                                    <img
                                        src="/assets/mascot/oi-08-shop-cart.svg"
                                        alt="Maskot produk terlaris"
                                        width={44}
                                        height={44}
                                        loading="lazy"
                                        decoding="async"
                                        className="w-full h-full object-contain select-none"
                                    />
                                </div>
                                <div className="min-w-0">
                                    <h2 className="text-[15.5px] font-extrabold text-[#121A26]">
                                        Top 5 Produk Terlaris
                                    </h2>
                                    <p className="text-[11.5px] text-slate-500">
                                        {scopeLabel} · {periodDays} hari terakhir
                                    </p>
                                </div>
                            </div>
                            <Link
                                href="/reports"
                                className="inline-flex items-center gap-0.5 text-[12px] font-bold text-[#B87110] hover:text-[#D98A1C] shrink-0"
                            >
                                Detail <ArrowUpRight className="w-3.5 h-3.5" />
                            </Link>
                        </div>

                        {isBusy ? (
                            <ListSkeleton rows={5} />
                        ) : topProducts.length === 0 ? (
                            <MascotEmptyState
                                title="Belum ada produk terlaris"
                                description="Produk dengan transaksi selesai akan tampil otomatis di sini."
                            />
                        ) : (
                            <div className="space-y-3 flex-1">
                                {topProducts.map((product, idx) => (
                                    <div
                                        key={product.id}
                                        className="p-2.5 rounded-xl hover:bg-[#F8FAFC] transition space-y-2"
                                    >
                                        <div className="flex items-center justify-between gap-2.5">
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <RankBadge rank={idx} />
                                                <div className="min-w-0">
                                                    <div className="text-[13px] font-bold text-[#121A26] truncate">
                                                        {product.name}
                                                    </div>
                                                    <div className="text-[11px] text-slate-500 truncate inline-flex items-center gap-1">
                                                        <MapPin className="w-3 h-3 text-[#D98A1C] shrink-0" />
                                                        {product.top_branch_name}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="text-right shrink-0 tabular-nums">
                                                <div className="text-[12.5px] font-extrabold text-[#121A26]">
                                                    {formatRp(product.total_sales)}
                                                </div>
                                                <div className="text-[11px] text-slate-500">
                                                    {formatNumber(product.total_qty)} {product.unit}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                            <div
                                                className={`h-full rounded-full transition-all duration-700 ${
                                                    idx === 0
                                                        ? 'bg-gradient-to-r from-[#D98A1C] to-[#FCD34D]'
                                                        : 'bg-gradient-to-r from-[#121A26] to-[#3B5B82]'
                                                }`}
                                                style={{ width: `${Math.max(5, product.share_pct ?? 0)}%` }}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* G. Stok Perlu Perhatian */}
                    <div className="group oi-card p-5 lg:col-span-4 flex flex-col hover:border-[#DC2626]/35 hover:shadow-md transition-all duration-300">
                        <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-[#F1F5F9]">
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#FEF2F2] to-[#FDF3E3] border border-[#F5D099] flex items-center justify-center p-1 shrink-0 transition-transform duration-300 group-hover:scale-105">
                                    <img
                                        src="/assets/mascot/oi-09-map-pin.svg"
                                        alt="Maskot lokasi stok cabang"
                                        width={44}
                                        height={44}
                                        loading="lazy"
                                        decoding="async"
                                        className="w-full h-full object-contain select-none"
                                    />
                                </div>
                                <div className="min-w-0">
                                    <h2 className="text-[15.5px] font-extrabold text-[#121A26]">
                                        Stok Perlu Perhatian
                                    </h2>
                                    <p className="text-[11.5px] text-slate-500">
                                        Prioritas pengisian ulang antar cabang
                                    </p>
                                </div>
                            </div>
                            <Link
                                href="/inventory"
                                className="inline-flex items-center gap-0.5 text-[12px] font-bold text-[#B87110] hover:text-[#D98A1C] shrink-0"
                            >
                                Semua <ArrowUpRight className="w-3.5 h-3.5" />
                            </Link>
                        </div>

                        {isBusy ? (
                            <ListSkeleton rows={4} />
                        ) : priorityStocks.length === 0 ? (
                            <MascotEmptyState
                                src="/assets/mascot/oi-05-carry-stock.svg"
                                title="Semua stok aman terkendali"
                                description="Tidak ada cabang di bawah batas minimum saat ini."
                            />
                        ) : (
                            <div className="space-y-2.5 flex-1">
                                {priorityStocks.slice(0, 4).map((item, idx) => {
                                    const minVal = Math.max(1, Number(item.min_stock_threshold ?? 1));
                                    const qtyVal = Math.max(0, Number(item.quantity ?? 0));
                                    const pct = Math.min(100, Math.round((qtyVal / minVal) * 100));
                                    return (
                                        <Link
                                            key={`${item.id ?? idx}-${item.branch_name ?? ''}`}
                                            href="/inventory"
                                            className="block p-3 rounded-xl border border-[#E2E8F0] hover:border-[#D98A1C]/70 hover:bg-[#FFFBF2] transition space-y-2"
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <div className="text-[13px] font-bold text-[#121A26] truncate">
                                                        {item.product_name}
                                                    </div>
                                                    <div className="text-[11.5px] text-slate-500 truncate mt-0.5 inline-flex items-center gap-1">
                                                        <MapPin className="w-3 h-3 text-[#D98A1C] shrink-0" />
                                                        {item.branch_name}
                                                        {item.region ? ` · ${item.region}` : ''}
                                                    </div>
                                                </div>
                                                <StockStatusBadge quantity={item.quantity} status={item.status} />
                                            </div>
                                            <div className="space-y-1">
                                                <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                                    <div
                                                        className={`h-full rounded-full transition-all duration-700 ${
                                                            qtyVal <= 0 ? 'bg-[#DC2626]' : 'bg-gradient-to-r from-[#D98A1C] to-[#F5B041]'
                                                        }`}
                                                        style={{ width: `${Math.max(qtyVal <= 0 ? 4 : 8, pct)}%` }}
                                                    />
                                                </div>
                                                <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                                                    <span>
                                                        Sisa <strong className="text-[#121A26]">{formatNumber(item.quantity)} {item.unit}</strong>
                                                    </span>
                                                    <span>Min. {formatNumber(item.min_stock_threshold)} {item.unit}</span>
                                                </div>
                                            </div>
                                        </Link>
                                    );
                                })}
                            </div>
                        )}

                        <div className="mt-4 pt-3 border-t border-[#F1F5F9] flex items-center justify-between text-[11.5px] text-slate-500">
                            <span className="inline-flex items-center gap-1.5">
                                <PackageCheck className="w-3.5 h-3.5 text-[#10B981]" />
                                Sinkron langsung dengan halaman Stok
                            </span>
                        </div>
                    </div>
                </section>
            </div>
        </AppLayout>
    );
}
