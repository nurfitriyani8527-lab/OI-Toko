import { useEffect, useRef, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import { Toaster, toast } from 'sonner';
import {
    Menu,
    X,
    LogOut,
    ExternalLink,
    ChevronRight,
    ShieldCheck,
    Sparkles,
    BellRing,
} from 'lucide-react';
import BrandLogo from '../Components/BrandLogo';
import AdminAiBubble from '../Components/AdminAiBubble';

const NAV_GROUPS = [
    {
        title: 'Menu Utama',
        items: [
            {
                key: 'dashboard',
                label: 'Beranda Ringkasan',
                mobileLabel: 'Beranda',
                href: '/dashboard',
                mascot: '/assets/mascot/oi-43-nav-dashboard.svg',
                subtitle: 'Pantau omzet, cabang & performa harian',
                accentBar: 'from-[#F59E0B] via-[#FCD34D] to-[#10B981]',
                podBg: 'bg-[#FEF3C7] border-[#F59E0B]/35',
                cheers: [
                    'Halo Owner! Semua cabang aman terpantau!',
                    'Omzet & performa harian siap dicek cepat!',
                    'Pindah menu buat lihat pose baru Oi ya!',
                ],
            },
            {
                key: 'orders',
                label: 'Pesanan & Bayar',
                mobileLabel: 'Pesanan',
                href: '/orders',
                badgeKey: 'awaitingVerification',
                badgeAmber: true,
                mascot: '/assets/mascot/oi-44-nav-orders.svg',
                subtitle: 'Verifikasi bukti bayar & kelola invoice',
                accentBar: 'from-[#F59E0B] via-[#FB923C] to-[#FBBF24]',
                podBg: 'bg-[#FFFBEB] border-[#F59E0B]/35',
                cheers: [
                    'Siap cek bukti transfer & ACC kilat!',
                    'Invoice rapi, kas cabang makin lancar!',
                    'Klik Ctrl+K untuk cari invoice langsung.',
                ],
            },
            {
                key: 'whatsapp',
                label: 'Agen WhatsApp AI',
                mobileLabel: 'Chat AI',
                href: '/whatsapp',
                badgeKey: 'activeChats',
                mascot: '/assets/mascot/oi-45-nav-whatsapp.svg',
                subtitle: 'Kelola bot WhatsApp, QR & CS AI 24/7',
                accentBar: 'from-[#10B981] via-[#34D399] to-[#0EA5E9]',
                podBg: 'bg-[#ECFDF5] border-[#10B981]/35',
                cheers: [
                    'Bot WhatsApp & CS AI siaga 24 jam!',
                    'Coba simulator chat + suara TTS di bawah!',
                    'Koneksi bot selalu terpantau real-time.',
                ],
            },
            {
                key: 'inventory',
                label: 'Stok Multi-Cabang',
                mobileLabel: 'Stok',
                href: '/inventory',
                mascot: '/assets/mascot/oi-46-nav-inventory.svg',
                subtitle: 'Kontrol stok multi-cabang & mutasi cepat',
                accentBar: 'from-[#F59E0B] via-[#0EA5E9] to-[#10B981]',
                podBg: 'bg-[#FEF3C7] border-[#F59E0B]/35',
                cheers: [
                    'Stok seluruh cabang siap dicek & di-restock!',
                    'Klik kolom cari untuk Spotlight Search produk!',
                    'Ubah stok langsung sinkron ke Dashboard.',
                ],
            },
        ],
    },
    {
        title: 'Analitik & Sistem',
        items: [
            {
                key: 'reports',
                label: 'Laporan & Prediksi',
                mobileLabel: 'Laporan',
                href: '/reports',
                mascot: '/assets/mascot/oi-47-nav-reports.svg',
                subtitle: 'Analitik omzet & proyeksi kebutuhan stok',
                accentBar: 'from-[#0EA5E9] via-[#38BDF8] to-[#F59E0B]',
                podBg: 'bg-[#F0F9FF] border-[#0EA5E9]/35',
                cheers: [
                    'Grafik & prediksi stok siap dianalisis!',
                    'Unduh laporan PDF resmi kapan saja!',
                    'Data lintas cabang terhitung otomatis.',
                ],
            },
            {
                key: 'audit',
                label: 'Log Aktivitas AI',
                mobileLabel: 'Log',
                href: '/audit-logs',
                mascot: '/assets/mascot/oi-48-nav-audit.svg',
                subtitle: 'Jejak aktivitas AI & validasi keamanan',
                accentBar: 'from-[#6366F1] via-[#38BDF8] to-[#10B981]',
                podBg: 'bg-[#EEF2FF] border-[#6366F1]/30',
                cheers: [
                    'Semua aksi AI tercatat transparan & aman!',
                    'Radar audit aktif memantau setiap mutasi.',
                    'Validasi owner selalu jadi kunci utama.',
                ],
            },
            {
                key: 'settings',
                label: 'Pengaturan Sistem',
                mobileLabel: 'Atur',
                href: '/settings',
                ownerOnly: true,
                mascot: '/assets/mascot/oi-49-nav-settings.svg',
                subtitle: 'Atur branding toko, logo & preferensi',
                accentBar: 'from-[#64748B] via-[#0EA5E9] to-[#F59E0B]',
                podBg: 'bg-[#F1F5F9] border-[#94A3B8]/40',
                cheers: [
                    'Logo & nama toko langsung sinkron ke web!',
                    'Atur preferensi sistem dalam satu layar.',
                    'Semua pengaturan siap dikustomisasi.',
                ],
            },
        ],
    },
];

const FOOTER_QUICK_LINKS = [
    { key: 'dashboard', label: 'Beranda', href: '/dashboard' },
    { key: 'orders', label: 'Pesanan', href: '/orders' },
    { key: 'whatsapp', label: 'Agen WA', href: '/whatsapp' },
    { key: 'inventory', label: 'Stok', href: '/inventory' },
    { key: 'reports', label: 'Laporan', href: '/reports' },
];

export default function AppLayout({ children, active = 'dashboard', breadcrumb = 'Beranda' }) {
    const { auth, navBadges, flash, branding } = usePage().props;
    const user = auth?.user;
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [cheering, setCheering] = useState(false);
    const [cheerText, setCheerText] = useState('');
    const cheerIndexRef = useRef(0);
    const cheerTimerRef = useRef(null);

    useEffect(() => {
        if (flash?.success) toast.success(flash.success);
        if (flash?.error) toast.error(flash.error);
    }, [flash?.success, flash?.error]);

    useEffect(() => {
        setCheerText('');
        setCheering(false);
        cheerIndexRef.current = 0;
        return () => {
            if (cheerTimerRef.current) clearTimeout(cheerTimerRef.current);
        };
    }, [active]);

    const visibleGroups = NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) => !item.ownerOnly || user?.role === 'owner'),
    })).filter((g) => g.items.length > 0);

    const flatVisible = visibleGroups.flatMap((g) => g.items);
    const activeFeature = flatVisible.find((i) => i.key === active) || flatVisible[0];
    const mobileBottomNav = flatVisible.slice(0, 5);
    const roleLabel = user?.role === 'owner' ? 'Pemilik · Semua Cabang' : user?.branch?.name || 'Admin Cabang';
    const userInitial = (user?.name || 'U').slice(0, 1).toUpperCase();
    const pendingAcc = Number(navBadges?.awaitingVerification || 0);

    const appName = branding?.app_name || 'Oi AI';
    const brandParts = appName.trim().split(/\s+/);
    const brandLast = brandParts.length > 1 ? brandParts.pop() : '';
    const brandFirst = brandParts.join(' ');

    const triggerMascotCheer = () => {
        const list = activeFeature?.cheers || ['Oi AI siap membantu operasional toko!'];
        const msg = list[cheerIndexRef.current % list.length];
        cheerIndexRef.current += 1;
        setCheerText(msg);
        setCheering(false);
        requestAnimationFrame(() => setCheering(true));
        if (cheerTimerRef.current) clearTimeout(cheerTimerRef.current);
        cheerTimerRef.current = setTimeout(() => {
            setCheering(false);
            setCheerText('');
        }, 3200);
    };

    const handleLogout = () => {
        router.post('/logout');
    };

    const renderSidebarContent = () => (
        <div className="flex flex-col h-full bg-[#121A26] text-[#CBD5E1] border-r border-white/[0.07] relative overflow-hidden">
            {/* Subtle Ambient Top Glow */}
            <div
                className="pointer-events-none absolute -top-20 -right-16 w-48 h-48 rounded-full bg-[#E89D2C]/12 blur-3xl"
                aria-hidden="true"
            />

            {/* Sidebar Header + Live Companion Mascot */}
            <div className="relative px-4 pt-5 pb-4 border-b border-white/[0.07]">
                <Link href="/dashboard" onClick={() => setDrawerOpen(false)} className="block px-1">
                    <BrandLogo tagline="Panel Admin & Pemilik" />
                </Link>

                {/* Active Feature Mini Companion Strip */}
                <button
                    type="button"
                    onClick={triggerMascotCheer}
                    className="mt-3.5 w-full text-left flex items-center gap-2.5 p-2 rounded-xl bg-gradient-to-r from-[#1A2637] via-[#172232] to-[#131D2B] border border-white/[0.08] hover:border-[#E89D2C]/45 transition group cursor-pointer"
                    title="Klik maskot Oi untuk sapaan cepat"
                >
                    <div
                        key={`sb-mascot-${active}`}
                        className={`w-10 h-10 rounded-xl p-0.5 bg-gradient-to-br from-[#FDE68A]/25 to-[#E89D2C]/15 border border-[#E89D2C]/35 flex items-center justify-center shrink-0 overflow-hidden oi-nav-mascot-pop ${
                            cheering ? 'oi-nav-cheer' : ''
                        }`}
                    >
                        <img
                            src={activeFeature.mascot}
                            alt={`Maskot ${activeFeature.label}`}
                            width={36}
                            height={36}
                            className="w-9 h-9 object-contain"
                        />
                    </div>
                    <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#FCD34D]">
                            <Sparkles className="w-3 h-3 shrink-0" />
                            <span className="truncate">Mode Aktif</span>
                        </div>
                        <div className="text-[12.5px] font-bold text-white truncate leading-tight mt-0.5">
                            {activeFeature.label}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1 text-[10px] text-[#94A3B8]">
                            <ShieldCheck className="w-3 h-3 text-[#10B981] shrink-0" />
                            <span className="truncate">Validasi via WA Owner</span>
                        </div>
                    </div>
                </button>
            </div>

            {/* Navigation Menu */}
            <nav className="relative flex-1 px-3 py-4 space-y-5 overflow-y-auto" aria-label="Navigasi utama">
                {visibleGroups.map((group) => (
                    <div key={group.title}>
                        <div className="px-3 mb-2 flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase tracking-[0.11em] text-[#64748B]">
                                {group.title}
                            </span>
                        </div>
                        <div className="space-y-1.5">
                            {group.items.map((item) => {
                                const isActive = active === item.key;
                                const badgeVal = item.badgeKey ? navBadges?.[item.badgeKey] : 0;

                                return (
                                    <Link
                                        key={item.key}
                                        href={item.href}
                                        onClick={() => setDrawerOpen(false)}
                                        className={`group relative flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-2xl text-[13.5px] transition-all duration-200 ${
                                            isActive
                                                ? 'oi-nav-active-pill font-bold bg-gradient-to-r from-[#E89D2C]/24 via-[#E89D2C]/12 to-[#182334]/80 text-[#FCD34D] border border-[#E89D2C]/45 shadow-[0_8px_22px_-8px_rgba(232,157,44,0.55)]'
                                                : 'font-medium text-[#94A3B8] hover:text-white hover:bg-white/[0.06] hover:translate-x-0.5 border border-transparent'
                                        }`}
                                    >
                                        {isActive && (
                                            <span
                                                className="oi-rail-glow absolute left-0 top-2.5 bottom-2.5 w-[3.5px] rounded-r-full bg-gradient-to-b from-[#FDE68A] via-[#F59E0B] to-[#D97706]"
                                                aria-hidden="true"
                                            />
                                        )}

                                        <span className="flex items-center gap-3 min-w-0">
                                            <span
                                                key={isActive ? `nav-mascot-active-${item.key}` : `nav-mascot-${item.key}`}
                                                className={`rounded-xl flex items-center justify-center shrink-0 overflow-hidden transition-all duration-200 ${
                                                    isActive
                                                        ? 'oi-nav-mascot-pop w-9 h-9 bg-[#FFFBEB] p-0.5 border-2 border-[#FCD34D] shadow-[0_0_16px_rgba(252,211,77,0.45)]'
                                                        : 'w-8 h-8 bg-white/[0.08] p-0.5 border border-white/[0.1] opacity-85 group-hover:opacity-100 group-hover:scale-110 group-hover:-rotate-3 group-hover:border-[#E89D2C]/45 group-hover:bg-[#FFFBEB]/95'
                                                }`}
                                            >
                                                <img
                                                    src={item.mascot}
                                                    alt=""
                                                    width={32}
                                                    height={32}
                                                    className="w-full h-full object-contain"
                                                />
                                            </span>
                                            <span className="truncate">{item.label}</span>
                                        </span>

                                        <span className="flex items-center gap-1.5 shrink-0 pr-0.5">
                                            {badgeVal > 0 && (
                                                <span
                                                    className={`px-2 py-0.5 text-[10px] font-extrabold rounded-full tabular-nums ${
                                                        item.badgeAmber
                                                            ? 'bg-[#F59E0B] text-[#121A26] shadow-sm'
                                                            : isActive
                                                                ? 'bg-[#FCD34D]/20 text-[#FDE68A] border border-[#FCD34D]/35'
                                                                : 'bg-[#263447] text-[#E2E8F0]'
                                                    }`}
                                                >
                                                    {item.badgeAmber ? `${badgeVal} ACC` : badgeVal}
                                                </span>
                                            )}

                                            {isActive && (
                                                <span
                                                    className="w-2 h-2 rounded-full bg-[#FCD34D] shadow-[0_0_8px_#FCD34D]"
                                                    aria-hidden="true"
                                                />
                                            )}
                                        </span>
                                    </Link>
                                );
                            })}
                        </div>
                    </div>
                ))}

                {/* Link Cepat Website Publik */}
                <div className="pt-3 border-t border-white/[0.07]">
                    <a
                        href="/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-[#182334] to-[#1B2A40] border border-white/[0.09] text-[12.5px] font-semibold text-[#CBD5E1] hover:text-white hover:border-[#E89D2C]/55 transition"
                    >
                        <span>Lihat Website Publik</span>
                        <ExternalLink className="w-3.5 h-3.5 text-[#E89D2C] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                    </a>
                </div>
            </nav>

            {/* Sidebar Footer Account Card */}
            <div className="relative p-3.5 border-t border-white/[0.07] bg-[#0F1621]/75">
                <div className="p-3 rounded-xl bg-[#182334]/95 border border-white/[0.09] flex items-center gap-3 shadow-inner">
                    <div className="relative shrink-0">
                        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#FCD34D] via-[#E89D2C] to-[#B87110] text-[#121A26] font-extrabold text-sm flex items-center justify-center ring-2 ring-[#E89D2C]/30">
                            {userInitial}
                        </div>
                        <span
                            className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#182334] ${
                                navBadges?.waOnline ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                            }`}
                            aria-hidden="true"
                        />
                    </div>
                    <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-bold text-white truncate">{user?.name}</div>
                        <div className="text-[11px] text-[#94A3B8] truncate">{roleLabel}</div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] font-semibold">
                            <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                    navBadges?.waOnline ? 'bg-[#10B981] oi-pulse-dot' : 'bg-[#F59E0B]'
                                }`}
                            />
                            <span className={navBadges?.waOnline ? 'text-[#34D399]' : 'text-[#FBBF24]'}>
                                {navBadges?.waOnline ? 'WA Terhubung' : 'Bot Siaga'}
                            </span>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={handleLogout}
                        className="p-2 rounded-lg text-[#94A3B8] hover:text-rose-300 hover:bg-rose-500/15 transition-colors cursor-pointer"
                        title="Keluar"
                        aria-label="Keluar dari dashboard"
                    >
                        <LogOut className="w-4 h-4" />
                    </button>
                </div>
            </div>
        </div>
    );

    return (
        <div className="min-h-screen flex bg-[#F4F6F9]">
            <Toaster position="top-right" richColors closeButton />

            {/* Desktop Sidebar */}
            <aside className="hidden lg:block w-[274px] shrink-0 sticky top-0 h-screen">
                {renderSidebarContent()}
            </aside>

            {/* Mobile Off-Canvas Drawer */}
            {drawerOpen && (
                <div className="fixed inset-0 z-50 lg:hidden flex">
                    <div className="fixed inset-0 bg-[#121A26]/65 backdrop-blur-sm" onClick={() => setDrawerOpen(false)} />
                    <div className="relative w-[284px] max-w-[86vw] h-full shadow-2xl">
                        <button
                            type="button"
                            onClick={() => setDrawerOpen(false)}
                            className="absolute right-3 top-4 z-10 p-1.5 rounded-lg text-slate-300 hover:bg-white/10"
                            aria-label="Tutup menu"
                        >
                            <X className="w-5 h-5" />
                        </button>
                        {renderSidebarContent()}
                    </div>
                </div>
            )}

            {/* Main Content Column */}
            <div className="flex-1 min-w-0 flex flex-col min-h-screen pb-24 lg:pb-0">
                {/* Desktop Sticky Glass Header with Reactive Feature Mascot */}
                <header className="hidden lg:block sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-[#E2E8F0] shadow-[0_4px_20px_-14px_rgba(15,23,42,0.16)]">
                    <div className={`h-[2.5px] w-full bg-gradient-to-r ${activeFeature.accentBar}`} aria-hidden="true" />
                    <div className="h-[66px] px-8 flex items-center justify-between gap-4">
                        {/* Left: Reactive Mascot Pod + Breadcrumb & Context */}
                        <div className="flex items-center gap-3.5 min-w-0 relative">
                            <button
                                type="button"
                                onClick={triggerMascotCheer}
                                title="Klik maskot Oi!"
                                className={`group relative w-11 h-11 rounded-2xl border ${activeFeature.podBg} flex items-center justify-center shrink-0 shadow-sm hover:shadow-md hover:scale-105 active:scale-95 transition cursor-pointer`}
                            >
                                <img
                                    key={`hd-mascot-${active}`}
                                    src={activeFeature.mascot}
                                    alt={`Maskot ${breadcrumb}`}
                                    width={38}
                                    height={38}
                                    className={`w-9 h-9 object-contain oi-nav-mascot-pop ${cheering ? 'oi-nav-cheer' : ''}`}
                                />
                                <span
                                    className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#10B981] border-2 border-white oi-pulse-dot"
                                    aria-hidden="true"
                                />
                            </button>

                            <div className="min-w-0">
                                <div className="flex items-center gap-1.5 text-[12.5px]">
                                    <Link
                                        href="/dashboard"
                                        className="font-medium text-slate-400 hover:text-[#121A26] transition"
                                    >
                                        Panel Admin
                                    </Link>
                                    <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                                    <span className="font-extrabold text-[#121A26] truncate">{breadcrumb}</span>
                                    <span className="ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] shrink-0">
                                        <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B]" />
                                        Aktif
                                    </span>
                                </div>
                                <div className="text-[11.5px] text-slate-500 truncate mt-0.5">
                                    {activeFeature.subtitle}
                                </div>
                            </div>

                            {/* Interactive Mascot Speech Bubble on Click */}
                            {cheerText && (
                                <div className="oi-speech-pop absolute left-0 top-[54px] z-40 px-3.5 py-2 rounded-xl bg-[#121A26] text-white text-[12px] font-semibold shadow-xl border border-[#E89D2C]/40 flex items-center gap-2 whitespace-nowrap">
                                    <Sparkles className="w-3.5 h-3.5 text-[#FCD34D] shrink-0" />
                                    <span>{cheerText}</span>
                                </div>
                            )}
                        </div>

                        {/* Right: Quick Status, Pending ACC Alert & Owner Profile */}
                        <div className="flex items-center gap-2.5 shrink-0">
                            {pendingAcc > 0 && (
                                <Link
                                    href="/orders?status=awaiting_verification"
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11.5px] font-bold bg-[#FEF3C7] text-[#92400E] border border-[#F59E0B]/40 hover:bg-[#FDE68A] transition"
                                >
                                    <BellRing className="w-3.5 h-3.5 text-[#D97706]" />
                                    <span>{pendingAcc} Perlu ACC</span>
                                </Link>
                            )}

                            <Link
                                href="/whatsapp"
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11.5px] font-semibold border transition hover:shadow-sm ${
                                    navBadges?.waOnline
                                        ? 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0] hover:border-[#10B981]'
                                        : 'bg-[#FDF3E3] text-[#8A5308] border-[#F5D099] hover:border-[#D98A1C]'
                                }`}
                            >
                                <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                        navBadges?.waOnline ? 'bg-[#10B981] oi-pulse-dot' : 'bg-[#D98A1C]'
                                    }`}
                                />
                                {navBadges?.waOnline ? 'WhatsApp AI Aktif' : 'Bot Siaga'}
                            </Link>

                            <a
                                href="/"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#E2E8F0] bg-white hover:border-[#D98A1C] hover:bg-[#FFFBEB] text-[12px] font-semibold text-slate-700 transition"
                            >
                                Lihat Website
                                <ExternalLink className="w-3.5 h-3.5 text-[#B87110]" />
                            </a>

                            <div className="h-5 w-px bg-[#E2E8F0] mx-0.5" aria-hidden="true" />

                            <div className="flex items-center gap-2.5 pl-1">
                                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#182334] to-[#0F172A] text-[#FCD34D] font-bold text-xs flex items-center justify-center shrink-0 ring-2 ring-[#E89D2C]/25">
                                    {userInitial}
                                </div>
                                <div className="leading-tight hidden xl:block">
                                    <div className="text-[12.5px] font-bold text-[#0F172A] max-w-[140px] truncate">
                                        {user?.name}
                                    </div>
                                    <div className="text-[10.5px] text-slate-500">
                                        {user?.role === 'owner' ? 'Pemilik' : 'Admin Cabang'}
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={handleLogout}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-semibold text-slate-600 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                                    title="Keluar dari dashboard"
                                >
                                    <LogOut className="w-3.5 h-3.5" />
                                    <span className="hidden xl:inline">Keluar</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </header>

                {/* Mobile Topbar with Animated Active Mascot */}
                <header className="lg:hidden sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E2E8F0] shadow-xs">
                    <div className={`h-[2px] w-full bg-gradient-to-r ${activeFeature.accentBar}`} aria-hidden="true" />
                    <div className="px-3.5 h-14 flex items-center justify-between gap-2 relative">
                        <button
                            type="button"
                            onClick={() => setDrawerOpen(true)}
                            className="relative p-2 -ml-1 rounded-xl text-slate-700 hover:bg-slate-100 active:scale-95 transition"
                            aria-label="Buka menu navigasi"
                        >
                            <Menu className="w-5 h-5" />
                            {pendingAcc > 0 && (
                                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#F59E0B] ring-2 ring-white" />
                            )}
                        </button>

                        <button
                            type="button"
                            onClick={triggerMascotCheer}
                            className="flex items-center gap-2 min-w-0 px-2 py-1 rounded-xl hover:bg-slate-50 active:scale-95 transition cursor-pointer"
                        >
                            <span
                                key={`mob-mascot-${active}`}
                                className={`w-8 h-8 rounded-xl border ${activeFeature.podBg} flex items-center justify-center shrink-0 oi-nav-mascot-pop ${
                                    cheering ? 'oi-nav-cheer' : ''
                                }`}
                            >
                                <img
                                    src={activeFeature.mascot}
                                    alt={`Maskot ${breadcrumb}`}
                                    width={28}
                                    height={28}
                                    className="w-7 h-7 object-contain"
                                />
                            </span>
                            <div className="min-w-0 text-left">
                                <div className="font-extrabold text-[13.5px] text-[#121A26] leading-tight truncate">
                                    {brandFirst}{' '}
                                    {brandLast && <span className="text-[#D98A1C]">{brandLast}</span>}
                                </div>
                                <div className="text-[10.5px] font-semibold text-slate-500 truncate max-w-[155px]">
                                    {breadcrumb}
                                </div>
                            </div>
                        </button>

                        <Link
                            href="/whatsapp"
                            className={`inline-flex items-center gap-1 text-[10.5px] font-bold px-2.5 py-1 rounded-full border shrink-0 ${
                                navBadges?.waOnline
                                    ? 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]'
                                    : 'bg-[#FDF3E3] text-[#8A5308] border-[#F5D099]'
                            }`}
                        >
                            <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                    navBadges?.waOnline ? 'bg-[#10B981] oi-pulse-dot' : 'bg-[#D98A1C]'
                                }`}
                            />
                            {navBadges?.waOnline ? 'Aktif' : 'Siaga'}
                        </Link>

                        {cheerText && (
                            <div className="oi-speech-pop absolute left-1/2 -translate-x-1/2 top-[54px] z-40 px-3 py-1.5 rounded-xl bg-[#121A26] text-white text-[11px] font-semibold shadow-xl border border-[#E89D2C]/40 flex items-center gap-1.5 max-w-[92vw] truncate">
                                <Sparkles className="w-3 h-3 text-[#FCD34D] shrink-0" />
                                <span className="truncate">{cheerText}</span>
                            </div>
                        )}
                    </div>
                </header>

                {/* Workspace Content */}
                <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-5 lg:pt-6 pb-8">
                    {children}
                </main>

                {/* Redesigned Reactive Executive Admin Footer */}
                <footer className="mt-auto bg-white/90 backdrop-blur-sm border-t border-[#E2E8F0] relative">
                    <div
                        className={`h-[2px] w-full bg-gradient-to-r ${activeFeature.accentBar} opacity-75`}
                        aria-hidden="true"
                    />
                    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 lg:pr-60 py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3.5 text-[12px] text-slate-500">
                        {/* Left: Synced Active Mascot + Copyright & Active Module */}
                        <div className="flex items-center gap-3 min-w-0">
                            <button
                                type="button"
                                onClick={triggerMascotCheer}
                                title="Maskot aktif halaman ini"
                                className={`w-9 h-9 rounded-xl border ${activeFeature.podBg} flex items-center justify-center shrink-0 shadow-xs hover:scale-105 transition cursor-pointer`}
                            >
                                <img
                                    key={`ft-mascot-${active}`}
                                    src={activeFeature.mascot}
                                    alt=""
                                    width={30}
                                    height={30}
                                    className="w-7 h-7 object-contain oi-nav-mascot-pop"
                                />
                            </button>
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                    <span className="font-extrabold text-[#121A26]">
                                        &copy; {new Date().getFullYear()} {appName}
                                    </span>
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]">
                                        <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B]" />
                                        {activeFeature.label}
                                    </span>
                                </div>
                                <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                                    Operasional multi-cabang · Validasi langsung via WhatsApp Owner
                                </div>
                            </div>
                        </div>

                        {/* Right: Reactive Active-Highlighted Footer Quick Nav */}
                        <div className="flex flex-wrap items-center gap-1.5">
                            {FOOTER_QUICK_LINKS.map((link) => {
                                const isCurrent = active === link.key;
                                return (
                                    <Link
                                        key={link.key}
                                        href={link.href}
                                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] transition ${
                                            isCurrent
                                                ? 'bg-[#FEF3C7] text-[#92400E] border border-[#F59E0B]/40 font-bold shadow-xs'
                                                : 'text-slate-600 hover:text-[#121A26] hover:bg-slate-100 border border-transparent font-medium'
                                        }`}
                                    >
                                        {isCurrent && (
                                            <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B] oi-pulse-dot" />
                                        )}
                                        {link.label}
                                    </Link>
                                );
                            })}
                            <a
                                href="/"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold text-[#121A26] bg-slate-100 hover:bg-[#FEF3C7] hover:text-[#92400E] border border-slate-200 transition"
                            >
                                Website Publik
                                <ExternalLink className="w-3 h-3 text-[#D98A1C]" />
                            </a>
                        </div>
                    </div>
                </footer>
            </div>

            {/* Mobile Floating Capsule Bottom Dock with Active Feature Mascot */}
            <nav
                className="lg:hidden fixed bottom-2.5 inset-x-2.5 z-40 bg-[#121A26]/95 backdrop-blur-xl border border-white/12 rounded-[22px] shadow-[0_14px_34px_-8px_rgba(15,23,42,0.58)] px-1.5 py-1.5 flex items-center justify-around"
                style={{ paddingBottom: 'max(0.375rem, env(safe-area-inset-bottom))' }}
                aria-label="Navigasi bawah mobile"
            >
                {mobileBottomNav.map((item) => {
                    const isActive = active === item.key;
                    const badgeVal = item.badgeKey ? navBadges?.[item.badgeKey] : 0;

                    return (
                        <Link
                            key={item.key}
                            href={item.href}
                            className={`relative flex flex-col items-center justify-center min-w-[58px] min-h-[54px] rounded-2xl px-2 py-1 transition-all duration-200 ${
                                isActive
                                    ? 'bg-gradient-to-b from-[#E89D2C]/28 to-[#E89D2C]/12 text-[#FCD34D] border border-[#E89D2C]/50 shadow-[0_6px_18px_-6px_rgba(232,157,44,0.6)] -translate-y-0.5'
                                    : 'text-[#94A3B8] hover:text-white border border-transparent'
                            }`}
                        >
                            {badgeVal > 0 && !isActive && (
                                <span
                                    className={`absolute top-0.5 right-1.5 z-10 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-extrabold flex items-center justify-center ${
                                        item.badgeAmber ? 'bg-[#F59E0B] text-[#121A26]' : 'bg-[#334155] text-white'
                                    }`}
                                >
                                    {badgeVal > 9 ? '9+' : badgeVal}
                                </span>
                            )}

                            <span
                                key={isActive ? `dock-mascot-active-${item.key}` : `dock-mascot-${item.key}`}
                                className={`rounded-lg flex items-center justify-center overflow-hidden transition-all duration-200 ${
                                    isActive
                                        ? 'oi-nav-mascot-pop w-7 h-7 bg-[#FFFBEB] p-0.5 border-2 border-[#FCD34D] shadow-[0_0_12px_rgba(252,211,77,0.5)]'
                                        : 'w-6 h-6 bg-white/[0.1] p-0.5 border border-white/[0.1] opacity-80'
                                }`}
                            >
                                <img
                                    src={item.mascot}
                                    alt=""
                                    width={24}
                                    height={24}
                                    className="w-full h-full object-contain"
                                />
                            </span>

                            <span
                                className={`text-[10px] mt-0.5 truncate max-w-[62px] ${
                                    isActive ? 'font-extrabold text-[#FCD34D]' : 'font-semibold'
                                }`}
                            >
                                {item.mobileLabel}
                            </span>

                            {isActive && (
                                <span
                                    className="absolute -bottom-0.5 w-5 h-[2.5px] rounded-full bg-[#FCD34D]"
                                    aria-hidden="true"
                                />
                            )}
                        </Link>
                    );
                })}
            </nav>

            {/* Floating DeepSeek AI Assistant Bubble (all Admin pages) */}
            <AdminAiBubble user={user} branding={branding} />
        </div>
    );
}
