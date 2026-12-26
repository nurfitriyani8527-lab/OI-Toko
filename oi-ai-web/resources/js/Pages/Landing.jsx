import { useEffect, useMemo, useRef, useState } from 'react';
import { Head, Link, usePage } from '@inertiajs/react';
import {
    ArrowRight,
    Bot,
    Building2,
    CheckCircle2,
    ChevronDown,
    Clock,
    ExternalLink,
    Globe,
    LifeBuoy,
    LogIn,
    MapPin,
    Menu,
    MessageCircle,
    Package,
    ReceiptText,
    Search,
    ShoppingBag,
    Sparkles,
    Store,
    X,
} from 'lucide-react';
import BrandLogo from '../Components/BrandLogo';
import HeroPhoneShowcase from '../Components/HeroPhoneShowcase';
import IndonesiaArchipelagoMap from '../Components/IndonesiaArchipelagoMap';
import LandingChatWidget from '../Components/LandingChatWidget';
import QuickOrderModal from '../Components/QuickOrderModal';
import { formatNumber, formatRp } from '../lib/format';
import { LANDING_COPY } from '../lib/landingCopy';

const STEP_ICONS = [ShoppingBag, MapPin, MessageCircle, CheckCircle2];
const TRIO_MASCOTS = [
    '/assets/mascot/oi-60-landing-catalog.svg',
    '/assets/mascot/oi-59-landing-phone-helper.svg',
    '/assets/mascot/oi-61-landing-branch-guide.svg',
];
const HELP_CATEGORIES = ['all', 'order', 'branch', 'ai', 'track'];

function readInitialLang() {
    if (typeof window === 'undefined') return 'id';
    try {
        const stored = window.localStorage.getItem('oi_lang');
        return stored === 'en' ? 'en' : 'id';
    } catch {
        return 'id';
    }
}

function AvailabilityBadge({ availability, labels }) {
    if (availability === 'out') {
        return (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#DC2626]" />
                {labels.out}
            </span>
        );
    }
    if (availability === 'low') {
        return (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#FDF3E3] text-[#8A5308] border border-[#F5D099]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#D98A1C]" />
                {labels.low}
            </span>
        );
    }
    return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
            {labels.in}
        </span>
    );
}

function ProductGridSkeleton() {
    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5" aria-hidden="true">
            {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="oi-card p-5 space-y-3.5">
                    <div className="flex items-center justify-between">
                        <div className="oi-skeleton h-5 w-20 rounded-lg" />
                        <div className="oi-skeleton h-5 w-24 rounded-full" />
                    </div>
                    <div className="oi-skeleton h-5 w-40" />
                    <div className="oi-skeleton h-3 w-28" />
                    <div className="pt-3 border-t border-slate-100 space-y-2">
                        <div className="oi-skeleton h-6 w-32" />
                        <div className="oi-skeleton h-3 w-36" />
                    </div>
                    <div className="oi-skeleton h-9 w-full rounded-xl" />
                </div>
            ))}
        </div>
    );
}

function LanguageSwitcher({ lang, onChange, ariaLabel }) {
    return (
        <div
            role="group"
            aria-label={ariaLabel}
            className="inline-flex items-center gap-0.5 p-1 rounded-full bg-white/[0.08] border border-white/15 shrink-0"
        >
            <Globe className="w-3.5 h-3.5 text-[#94A3B8] ml-1.5 mr-0.5 hidden sm:block" aria-hidden="true" />
            {['id', 'en'].map((code) => {
                const active = lang === code;
                return (
                    <button
                        key={code}
                        type="button"
                        onClick={() => onChange(code)}
                        aria-pressed={active}
                        className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[11px] sm:text-[11.5px] font-bold tracking-wide transition cursor-pointer ${
                            active
                                ? 'bg-[#F59E0B] text-[#121A26] shadow-xs'
                                : 'text-[#CBD5E1] hover:text-white'
                        }`}
                    >
                        {code.toUpperCase()}
                    </button>
                );
            })}
        </div>
    );
}

export default function Landing({
    products = [],
    categories = [],
    branches = [],
    regions = [],
    stats = {},
    contact = {},
    isAuthenticated = false,
}) {
    const { branding } = usePage().props;
    const appName = branding?.app_name || 'Oi Toko';

    const [lang, setLang] = useState(readInitialLang);
    const [scrolled, setScrolled] = useState(false);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [productSearch, setProductSearch] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('all');
    const [filteringProducts, setFilteringProducts] = useState(false);
    const [selectedRegion, setSelectedRegion] = useState('all');
    const [branchSearch, setBranchSearch] = useState('');
    const [activeBranchId, setActiveBranchId] = useState(branches[0]?.id ?? null);
    const [helpSearch, setHelpSearch] = useState('');
    const [helpCategory, setHelpCategory] = useState('all');
    const [openFaq, setOpenFaq] = useState(0);
    const [chatOpen, setChatOpen] = useState(false);
    const [chatPrompt, setChatPrompt] = useState('');
    const [orderProduct, setOrderProduct] = useState(null);
    const filterTimerRef = useRef(null);

    const copy = LANDING_COPY[lang] || LANDING_COPY.id;

    const handleLangChange = (next) => {
        setLang(next);
        try {
            window.localStorage.setItem('oi_lang', next);
        } catch {
            // ignore storage block
        }
    };

    const triggerCategorySwitch = (cat) => {
        setSelectedCategory(cat);
        setFilteringProducts(true);
        if (filterTimerRef.current) window.clearTimeout(filterTimerRef.current);
        filterTimerRef.current = window.setTimeout(() => setFilteringProducts(false), 180);
    };

    useEffect(() => {
        document.documentElement.lang = lang;
    }, [lang]);

    useEffect(() => {
        const onScroll = () => setScrolled(window.scrollY > 12);
        onScroll();
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => {
            window.removeEventListener('scroll', onScroll);
            if (filterTimerRef.current) window.clearTimeout(filterTimerRef.current);
        };
    }, []);

    useEffect(() => {
        const nodes = document.querySelectorAll('[data-reveal]');
        if (!nodes.length || typeof IntersectionObserver === 'undefined') {
            nodes.forEach((n) => n.classList.add('is-visible'));
            return undefined;
        }
        const obs = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        entry.target.classList.add('is-visible');
                        obs.unobserve(entry.target);
                    }
                });
            },
            { threshold: 0.08, rootMargin: '0px 0px -24px 0px' }
        );
        nodes.forEach((n) => obs.observe(n));
        return () => obs.disconnect();
    }, []);

    const waNumber = contact?.waNumber || '6281234567890';
    const buildWaUrl = (message = copy.tanyaAi.waMsg) =>
        `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`;

    const filteredProducts = useMemo(() => {
        const q = productSearch.trim().toLowerCase();
        return products.filter((p) => {
            const matchCategory = selectedCategory === 'all' || p.category === selectedCategory;
            const matchQuery =
                !q ||
                p.name.toLowerCase().includes(q) ||
                p.category.toLowerCase().includes(q) ||
                p.sku.toLowerCase().includes(q);
            return matchCategory && matchQuery;
        });
    }, [products, productSearch, selectedCategory]);

    const filteredBranches = useMemo(() => {
        const q = branchSearch.trim().toLowerCase();
        return branches.filter((b) => {
            const matchRegion = selectedRegion === 'all' || b.region === selectedRegion;
            const matchQuery =
                !q ||
                b.name.toLowerCase().includes(q) ||
                b.city.toLowerCase().includes(q) ||
                b.region.toLowerCase().includes(q) ||
                (b.address || '').toLowerCase().includes(q);
            return matchRegion && matchQuery;
        });
    }, [branches, selectedRegion, branchSearch]);

    const groupedBranches = useMemo(() => {
        return filteredBranches.reduce((acc, branch) => {
            const key = branch.region || (lang === 'en' ? 'Others' : 'Lainnya');
            if (!acc[key]) acc[key] = [];
            acc[key].push(branch);
            return acc;
        }, {});
    }, [filteredBranches, lang]);

    const activeBranch = useMemo(() => {
        return (
            branches.find((b) => b.id === activeBranchId) ||
            filteredBranches[0] ||
            branches[0] ||
            null
        );
    }, [branches, filteredBranches, activeBranchId]);

    const filteredHelpItems = useMemo(() => {
        const q = helpSearch.trim().toLowerCase();
        return copy.helpCenter.items.filter((item) => {
            const matchCategory = helpCategory === 'all' || item.category === helpCategory;
            const matchQuery =
                !q ||
                item.q.toLowerCase().includes(q) ||
                item.a.toLowerCase().includes(q) ||
                (copy.helpCenter.categories[item.category] || '').toLowerCase().includes(q);
            return matchCategory && matchQuery;
        });
    }, [copy.helpCenter, helpCategory, helpSearch]);

    const openChatWith = (prompt = '') => {
        setChatPrompt(prompt);
        setChatOpen(true);
    };

    const handleSelectMapBranch = (branch, scrollToSection = false) => {
        if (!branch?.id) return;
        setActiveBranchId(branch.id);
        setSelectedRegion('all');
        if (scrollToSection) {
            const el = document.getElementById('cabang');
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    };

    const navLinks = [
        { label: copy.nav.products, href: '#produk' },
        { label: copy.nav.branches, href: '#cabang' },
        { label: copy.nav.howItWorks, href: '#cara-kerja' },
        { label: copy.nav.helpCenter, href: '#bantuan' },
        { label: copy.nav.trackOrder, href: '/cek-pesanan', isRoute: true },
    ];

    const quickPrompts = copy.tanyaAi.quickPrompts(products, regions);

    return (
        <>
            <Head title={copy.metaTitle} />

            <div className="min-h-screen bg-[#F4F6F9] text-[#0F172A] overflow-x-clip">
                {/* 1. CLEAN CUSTOMER STICKY NAVBAR */}
                <header
                    className={`sticky top-0 z-40 transition-all duration-200 ${
                        scrolled
                            ? 'bg-[#0E1622]/95 backdrop-blur-xl border-b border-white/[0.12] shadow-[0_8px_30px_rgba(0,0,0,0.28)]'
                            : 'bg-[#0E1622]/88 backdrop-blur-md border-b border-white/[0.08]'
                    }`}
                >
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-[68px] flex items-center justify-between gap-2 sm:gap-3">
                        <a href="#" className="min-w-0 shrink" aria-label={copy.header.homeAria}>
                            <BrandLogo tagline={copy.header.tagline} hideTaglineOnMobile />
                        </a>

                        {/* Center Customer Nav */}
                        <nav
                            className="hidden lg:flex items-center gap-1 p-1 rounded-full bg-white/[0.05] border border-white/[0.08]"
                            aria-label="Navigasi pembeli"
                        >
                            {navLinks.map((item) =>
                                item.isRoute ? (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        className="px-4 py-1.5 rounded-full text-[13.5px] font-semibold text-[#FCD34D] hover:bg-white/[0.09] transition"
                                    >
                                        {item.label}
                                    </Link>
                                ) : (
                                    <a
                                        key={item.href}
                                        href={item.href}
                                        className="px-4 py-1.5 rounded-full text-[13.5px] font-medium text-[#CBD5E1] hover:text-white hover:bg-white/[0.09] transition"
                                    >
                                        {item.label}
                                    </a>
                                )
                            )}
                        </nav>

                        {/* Right Actions */}
                        <div className="flex items-center gap-2 shrink-0">
                            <LanguageSwitcher
                                lang={lang}
                                onChange={handleLangChange}
                                ariaLabel={copy.langSwitchAria}
                            />

                            <div className="hidden md:flex items-center gap-2">
                                <a
                                    href={buildWaUrl()}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#10B981]/18 hover:bg-[#10B981]/28 text-[#34D399] border border-[#10B981]/35 text-[13px] font-bold transition"
                                >
                                    <MessageCircle className="w-4 h-4" />
                                    {copy.header.chatWa}
                                </a>
                                <Link
                                    href={isAuthenticated ? '/dashboard' : '/login'}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-white border border-white/15 text-[12.5px] font-semibold transition"
                                >
                                    <LogIn className="w-3.5 h-3.5 text-[#FCD34D]" />
                                    {isAuthenticated ? copy.header.dashboard : copy.header.login}
                                </Link>
                            </div>

                            <button
                                type="button"
                                onClick={() => setMobileMenuOpen((v) => !v)}
                                aria-label={copy.header.openMenuAria}
                                className="lg:hidden p-2 rounded-xl text-[#CBD5E1] hover:text-white hover:bg-white/10 transition"
                            >
                                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                            </button>
                        </div>
                    </div>

                    {/* Mobile Nav Drawer */}
                    {mobileMenuOpen && (
                        <div className="lg:hidden border-t border-white/[0.08] bg-[#0E1622] px-4 py-4 space-y-1.5">
                            {navLinks.map((item) =>
                                item.isRoute ? (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        onClick={() => setMobileMenuOpen(false)}
                                        className="block px-3.5 py-2.5 rounded-xl text-[14px] font-bold text-[#FCD34D] hover:bg-white/[0.07]"
                                    >
                                        {item.label}
                                    </Link>
                                ) : (
                                    <a
                                        key={item.href}
                                        href={item.href}
                                        onClick={() => setMobileMenuOpen(false)}
                                        className="block px-3.5 py-2.5 rounded-xl text-[14px] font-medium text-[#CBD5E1] hover:bg-white/[0.07] hover:text-[#FCD34D]"
                                    >
                                        {item.label}
                                    </a>
                                )
                            )}
                            <div className="pt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <a
                                    href={buildWaUrl()}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#10B981]/18 text-[#34D399] border border-[#10B981]/30 text-[13.5px] font-bold"
                                >
                                    <MessageCircle className="w-4 h-4" />
                                    {copy.header.chatWaFull}
                                </a>
                                <Link
                                    href={isAuthenticated ? '/dashboard' : '/login'}
                                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 text-white border border-white/15 text-[13.5px] font-semibold"
                                >
                                    <LogIn className="w-4 h-4 text-[#FCD34D]" />
                                    {isAuthenticated ? copy.header.dashboard : copy.header.loginFull}
                                </Link>
                            </div>
                        </div>
                    )}
                </header>

                {/* 2. LIGHTWEIGHT CUSTOMER HERO + INTERACTIVE INDONESIA MAP + PHONE MASCOT */}
                <section className="relative bg-gradient-to-b from-[#0E1622] via-[#131F30] to-[#1A2A40] text-white overflow-hidden">
                    <div
                        className="pointer-events-none absolute -top-24 right-0 w-[340px] h-[340px] rounded-full bg-[#F59E0B]/14 blur-3xl"
                        aria-hidden="true"
                    />
                    <div
                        className="pointer-events-none absolute -bottom-24 -left-16 w-[300px] h-[300px] rounded-full bg-[#10B981]/14 blur-3xl"
                        aria-hidden="true"
                    />

                    <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-16 sm:pt-12 sm:pb-20">
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
                            {/* Left Customer Copy */}
                            <div className="min-w-0 lg:col-span-6 space-y-4 sm:space-y-5">
                                <div className="oi-hero-enter inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/[0.08] border border-white/12 text-[12px] font-bold text-[#FCD34D]">
                                    <span className="oi-pulse-dot w-2 h-2 rounded-full bg-[#10B981]" />
                                    {copy.hero.badge}
                                </div>

                                <h1 className="oi-hero-enter oi-hero-delay-1 text-[28px] sm:text-[38px] lg:text-[40px] font-extrabold tracking-tight leading-[1.14] text-balance">
                                    {copy.hero.titleStart}
                                    <span className="oi-text-shimmer">{copy.hero.titleAccent}</span>
                                </h1>

                                <p className="oi-hero-enter oi-hero-delay-2 text-[14.5px] sm:text-[15.5px] text-[#CBD5E1] leading-relaxed">
                                    {copy.hero.subtitle}
                                </p>

                                <div className="oi-hero-enter oi-hero-delay-3 flex flex-wrap gap-2.5 pt-1">
                                    <a
                                        href="#produk"
                                        className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#121A26] text-[14px] font-extrabold shadow-lg shadow-[#F59E0B]/25 transition hover:-translate-y-0.5 active:scale-[0.98]"
                                    >
                                        <ShoppingBag className="w-4.5 h-4.5" />
                                        {copy.hero.ctaPrimary}
                                    </a>
                                    <button
                                        type="button"
                                        onClick={() => openChatWith(quickPrompts[0])}
                                        className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white/[0.09] hover:bg-white/[0.15] text-white border border-white/15 text-[14px] font-bold transition hover:-translate-y-0.5 cursor-pointer"
                                    >
                                        <Bot className="w-4.5 h-4.5 text-[#34D399]" />
                                        {copy.hero.ctaSecondary}
                                    </button>
                                    <Link
                                        href="/cek-pesanan"
                                        className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-[#10B981]/15 hover:bg-[#10B981]/25 text-[#6EE7B7] border border-[#10B981]/30 text-[13.5px] font-bold transition"
                                    >
                                        <ReceiptText className="w-4 h-4" />
                                        {copy.hero.ctaTrack}
                                    </Link>
                                </div>

                                <div className="oi-hero-enter oi-hero-delay-4 pt-4 grid grid-cols-3 gap-4 border-t border-white/10">
                                    <div>
                                        <div className="text-2xl sm:text-[26px] font-extrabold tabular-nums text-white leading-tight">
                                            {stats.totalProducts ?? products.length}
                                        </div>
                                        <div className="text-[11.5px] text-[#94A3B8]">{copy.hero.stats.products}</div>
                                    </div>
                                    <div>
                                        <div className="text-2xl sm:text-[26px] font-extrabold tabular-nums text-[#FCD34D] leading-tight">
                                            {stats.totalBranches ?? branches.length}
                                        </div>
                                        <div className="text-[11.5px] text-[#94A3B8]">{copy.hero.stats.branches}</div>
                                    </div>
                                    <div>
                                        <div className="text-2xl sm:text-[26px] font-extrabold tabular-nums text-[#34D399] leading-tight">
                                            24/7
                                        </div>
                                        <div className="text-[11.5px] text-[#94A3B8]">{copy.hero.stats.response}</div>
                                    </div>
                                </div>
                            </div>

                            {/* Right Animated Smartphone + Mascot Storyboard (Halo -> WA Chat -> Voice AI) */}
                            <div className="min-w-0 lg:col-span-6 oi-hero-enter oi-hero-delay-2">
                                <HeroPhoneShowcase
                                    products={products}
                                    branches={branches}
                                    lang={lang}
                                    onOpenChat={() => openChatWith(quickPrompts[0])}
                                />
                            </div>
                        </div>
                    </div>
                </section>

                {/* 3. CUSTOMER BENEFITS TRIO STRIP */}
                <section className="relative z-10 -mt-8 sm:-mt-10 px-4 sm:px-6 lg:px-8">
                    <div className="max-w-5xl mx-auto rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_14px_40px_rgba(18,26,38,0.08)] p-4 sm:p-5 grid grid-cols-1 md:grid-cols-3 gap-4 divide-y md:divide-y-0 md:divide-x divide-[#F1F5F9]">
                        {copy.trio.map((item, idx) => (
                            <div
                                key={idx}
                                className={`flex items-center gap-3.5 ${idx > 0 ? 'pt-3 md:pt-0 md:pl-4' : ''}`}
                            >
                                <img
                                    src={TRIO_MASCOTS[idx]}
                                    alt={item.alt}
                                    width={68}
                                    height={68}
                                    loading="lazy"
                                    decoding="async"
                                    className="w-16 h-16 shrink-0 select-none"
                                />
                                <div>
                                    <div className="text-[14px] font-extrabold text-[#121A26]">{item.title}</div>
                                    <p className="text-[12px] text-[#64748B] leading-snug mt-0.5">{item.desc}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>

                {/* 4. CUSTOMER PRODUCT STOREFRONT ("PRODUK KAMI") */}
                <section id="produk" className="scroll-mt-20 py-14 sm:py-20" data-reveal>
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
                            <div className="max-w-xl">
                                <div className="inline-flex items-center gap-1.5 text-[12px] font-extrabold uppercase tracking-wider text-[#B87110]">
                                    <ShoppingBag className="w-3.5 h-3.5" />
                                    {copy.products.eyebrow}
                                </div>
                                <h2 className="mt-1.5 text-2xl sm:text-3xl font-extrabold text-[#121A26] tracking-tight">
                                    {copy.products.title}
                                </h2>
                                <p className="mt-1.5 text-[14.5px] text-[#475569]">{copy.products.subtitle}</p>
                            </div>

                            <div className="flex items-center justify-between md:justify-end gap-4 shrink-0">
                                <div className="text-left md:text-right space-y-1.5">
                                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#F5D099] text-[11.5px] font-bold text-[#8A5308] shadow-2xs">
                                        <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                                        {copy.products.mascotPill}
                                    </span>
                                    <div className="text-[13px] font-semibold text-[#64748B] tabular-nums">
                                        {copy.products.showingPrefix}{' '}
                                        <span className="text-[#121A26] font-extrabold">{filteredProducts.length}</span>{' '}
                                        {copy.products.showingMid} {products.length} {copy.products.showingSuffix}
                                    </div>
                                </div>
                                <img
                                    src="/assets/mascot/oi-60-landing-catalog.svg"
                                    alt={copy.products.mascotAlt}
                                    width={104}
                                    height={104}
                                    loading="lazy"
                                    decoding="async"
                                    className="w-[88px] h-[88px] sm:w-[104px] sm:h-[104px] shrink-0 select-none drop-shadow-[0_10px_18px_rgba(18,26,38,0.1)]"
                                />
                            </div>
                        </div>

                        {/* Search & Category Pills */}
                        <div className="oi-card p-4 mb-6 flex flex-col lg:flex-row lg:items-center gap-3">
                            <div className="relative flex-1">
                                <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    type="text"
                                    value={productSearch}
                                    onChange={(e) => setProductSearch(e.target.value)}
                                    placeholder={copy.products.searchPlaceholder}
                                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#F59E0B]/40 focus:border-[#F59E0B]"
                                />
                            </div>
                            <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
                                <button
                                    type="button"
                                    onClick={() => triggerCategorySwitch('all')}
                                    className={`px-3.5 py-2 rounded-xl text-[13px] font-bold whitespace-nowrap transition cursor-pointer ${
                                        selectedCategory === 'all'
                                            ? 'bg-[#121A26] text-[#FCD34D] shadow-xs'
                                            : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                                    }`}
                                >
                                    {copy.products.allCategory} ({products.length})
                                </button>
                                {categories.map((cat) => (
                                    <button
                                        key={cat}
                                        type="button"
                                        onClick={() => triggerCategorySwitch(cat)}
                                        className={`px-3.5 py-2 rounded-xl text-[13px] font-bold whitespace-nowrap transition cursor-pointer ${
                                            selectedCategory === cat
                                                ? 'bg-[#F59E0B] text-[#121A26] shadow-xs'
                                                : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                                        }`}
                                    >
                                        {cat}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {filteringProducts ? (
                            <ProductGridSkeleton />
                        ) : filteredProducts.length > 0 ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
                                {filteredProducts.map((product) => (
                                    <article
                                        key={product.id}
                                        className="group oi-card overflow-hidden flex flex-col justify-between hover:border-[#F59E0B]/70 hover:-translate-y-1 hover:shadow-lg transition-all duration-200"
                                    >
                                        <div
                                            className={`h-1 w-full ${
                                                product.availability === 'out'
                                                    ? 'bg-rose-400'
                                                    : product.availability === 'low'
                                                        ? 'bg-amber-400'
                                                        : 'bg-gradient-to-r from-[#10B981] to-[#34D399]'
                                            }`}
                                        />
                                        <div className="p-5 flex-1 flex flex-col justify-between">
                                            <div>
                                                <div className="flex items-start justify-between gap-2 mb-3">
                                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F1F5F9] text-[#1E2E42] text-[11px] font-bold">
                                                        <Package className="w-3 h-3 text-[#D98A1C]" />
                                                        {product.category}
                                                    </span>
                                                    <AvailabilityBadge
                                                        availability={product.availability}
                                                        labels={copy.products.availability}
                                                    />
                                                </div>

                                                <h3 className="text-[16px] font-extrabold text-[#121A26] leading-snug">
                                                    {product.name}
                                                </h3>
                                                <p className="mt-1 text-[12px] text-[#64748B]">
                                                    {lang === 'en' ? 'Unit' : 'Satuan'}: {product.unit} · SKU {product.sku}
                                                </p>

                                                <div className="mt-4 pt-3 border-t border-[#F1F5F9]">
                                                    <div className="text-[11px] font-semibold text-[#64748B]">
                                                        {copy.products.officialPrice}
                                                    </div>
                                                    <div className="text-[21px] font-extrabold text-[#121A26] tabular-nums">
                                                        {formatRp(product.price)}
                                                        <span className="text-[12.5px] font-medium text-[#64748B]">
                                                            {' '}
                                                            / {product.unit}
                                                        </span>
                                                    </div>
                                                    <div className="mt-1.5 flex items-center justify-between text-[11.5px] text-[#475569] tabular-nums">
                                                        <span>
                                                            {copy.products.totalStock}{' '}
                                                            <strong className="text-[#059669]">
                                                                {product.available_branches}/{product.total_branches}
                                                            </strong>{' '}
                                                            {copy.products.branchesWord}
                                                        </span>
                                                        <span className="text-slate-400">
                                                            {copy.products.stockUnitPrefix} {formatNumber(product.total_stock)} {product.unit}
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="mt-4 flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    disabled={product.availability === 'out'}
                                                    onClick={() => setOrderProduct(product)}
                                                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#121A26] text-[12px] font-extrabold whitespace-nowrap shadow-xs transition disabled:opacity-50 cursor-pointer"
                                                >
                                                    <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                                                    {copy.products.buyNow}
                                                </button>
                                                <a
                                                    href={buildWaUrl(
                                                        copy.products.waMessage(
                                                            product.name,
                                                            formatRp(product.price),
                                                            product.unit
                                                        )
                                                    )}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    title={copy.products.askWa}
                                                    className="inline-flex items-center justify-center gap-1 px-2.5 py-2.5 rounded-xl bg-[#121A26] hover:bg-[#1E2E42] text-white text-[12px] font-bold shrink-0 transition"
                                                >
                                                    <MessageCircle className="w-3.5 h-3.5 text-[#34D399]" />
                                                    WA
                                                </a>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        openChatWith(
                                                            lang === 'en'
                                                                ? `Check stock for ${product.name}`
                                                                : `Stok ${product.name} di cabang mana aja yang ready?`
                                                        )
                                                    }
                                                    title={copy.products.miniChatTitle}
                                                    className="px-2.5 py-2.5 rounded-xl bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] text-[12px] font-bold shrink-0 transition cursor-pointer"
                                                >
                                                    <Bot className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </div>
                                    </article>
                                ))}
                            </div>
                        ) : (
                            <div className="oi-card p-10 text-center">
                                <img
                                    src="/assets/mascot/oi-07-confused.svg"
                                    alt={copy.products.emptyAlt}
                                    width={104}
                                    height={104}
                                    loading="lazy"
                                    decoding="async"
                                    className="w-24 h-24 mx-auto mb-2 select-none"
                                />
                                <h3 className="text-[16px] font-extrabold text-[#121A26]">{copy.products.emptyTitle}</h3>
                                <p className="mt-1 text-[13.5px] text-[#64748B]">{copy.products.emptySub}</p>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setProductSearch('');
                                        setSelectedCategory('all');
                                    }}
                                    className="mt-4 px-4 py-2 rounded-xl bg-[#121A26] text-white text-[13px] font-bold cursor-pointer"
                                >
                                    {copy.products.emptyReset}
                                </button>
                            </div>
                        )}
                    </div>
                </section>

                {/* 5. INDONESIA BRANCH NETWORK & MAP SECTION */}
                <section id="cabang" className="scroll-mt-20 py-14 sm:py-20 bg-white border-y border-[#E2E8F0]" data-reveal>
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
                            <div className="max-w-xl">
                                <div className="inline-flex items-center gap-1.5 text-[12px] font-extrabold uppercase tracking-wider text-[#B87110]">
                                    <Store className="w-3.5 h-3.5" />
                                    {copy.branches.eyebrow}
                                </div>
                                <h2 className="mt-1.5 text-2xl sm:text-3xl font-extrabold text-[#121A26] tracking-tight">
                                    {copy.branches.title}
                                </h2>
                                <p className="mt-1.5 text-[14.5px] text-[#475569]">{copy.branches.subtitle}</p>
                            </div>
                            <div className="flex items-center justify-between md:justify-end gap-4 shrink-0">
                                <div className="text-left md:text-right space-y-1.5">
                                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[11.5px] font-bold text-[#065F46]">
                                        <MapPin className="w-3 h-3" />
                                        {copy.branches.mascotPill}
                                    </span>
                                    <div className="text-[13px] font-semibold text-[#64748B] tabular-nums">
                                        <span className="text-[#121A26] font-extrabold">{filteredBranches.length}</span>{' '}
                                        {copy.branches.countMid} {Object.keys(groupedBranches).length}{' '}
                                        {copy.branches.countSuffix}
                                    </div>
                                </div>
                                <img
                                    src="/assets/mascot/oi-61-landing-branch-guide.svg"
                                    alt={copy.branches.mascotAlt}
                                    width={104}
                                    height={104}
                                    loading="lazy"
                                    decoding="async"
                                    className="w-[88px] h-[88px] sm:w-[104px] sm:h-[104px] shrink-0 select-none"
                                />
                            </div>
                        </div>

                        {/* Interactive Indonesia Archipelago Branch Network Map */}
                        <div className="mb-6 rounded-3xl bg-gradient-to-br from-[#101A28] via-[#152236] to-[#1B2D45] p-4 sm:p-6 border border-slate-800 shadow-lg">
                            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-2 border-b border-white/[0.08]">
                                <div className="flex items-center gap-2">
                                    <span className="w-2.5 h-2.5 rounded-full bg-[#10B981] oi-pulse-dot" />
                                    <span className="text-[13px] font-extrabold text-white">
                                        {copy.hero.mapCard.eyebrow}
                                    </span>
                                </div>
                                <span className="text-[11.5px] font-semibold text-[#94A3B8]">
                                    {copy.hero.mapCard.hint}
                                </span>
                            </div>
                            <IndonesiaArchipelagoMap
                                branches={filteredBranches.length > 0 ? filteredBranches : branches}
                                activeBranchId={activeBranch?.id}
                                onSelectBranch={(b) => setActiveBranchId(b.id)}
                                lang={lang}
                            />
                        </div>

                        <div className="flex flex-col lg:flex-row lg:items-center gap-3 mb-6">
                            <div className="relative flex-1 max-w-md">
                                <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    type="text"
                                    value={branchSearch}
                                    onChange={(e) => setBranchSearch(e.target.value)}
                                    placeholder={copy.branches.searchPlaceholder}
                                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#F59E0B]/40 focus:border-[#F59E0B]"
                                />
                            </div>
                            <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
                                <button
                                    type="button"
                                    onClick={() => setSelectedRegion('all')}
                                    className={`px-3.5 py-2 rounded-xl text-[13px] font-bold whitespace-nowrap transition cursor-pointer ${
                                        selectedRegion === 'all'
                                            ? 'bg-[#121A26] text-[#FCD34D]'
                                            : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                                    }`}
                                >
                                    {copy.branches.allRegions}
                                </button>
                                {regions.map((region) => (
                                    <button
                                        key={region}
                                        type="button"
                                        onClick={() => setSelectedRegion(region)}
                                        className={`px-3.5 py-2 rounded-xl text-[13px] font-bold whitespace-nowrap transition cursor-pointer ${
                                            selectedRegion === region
                                                ? 'bg-[#F59E0B] text-[#121A26]'
                                                : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                                        }`}
                                    >
                                        {region}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                            <div className="lg:col-span-7 space-y-6 max-h-[560px] overflow-y-auto pr-1">
                                {Object.entries(groupedBranches).length > 0 ? (
                                    Object.entries(groupedBranches).map(([regionName, list]) => (
                                        <div key={regionName}>
                                            <div className="flex items-center justify-between mb-3">
                                                <h3 className="text-[14px] font-extrabold text-[#121A26] flex items-center gap-2">
                                                    <Building2 className="w-4 h-4 text-[#D98A1C]" />
                                                    {regionName}
                                                </h3>
                                                <span className="text-[11.5px] font-bold text-[#64748B] bg-[#F1F5F9] px-2.5 py-0.5 rounded-full">
                                                    {list.length} {copy.branches.branchCountWord}
                                                </span>
                                            </div>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                {list.map((branch) => {
                                                    const isSelected = activeBranch?.id === branch.id;
                                                    return (
                                                        <div
                                                            key={branch.id}
                                                            onClick={() => setActiveBranchId(branch.id)}
                                                            role="button"
                                                            tabIndex={0}
                                                            onKeyDown={(e) => {
                                                                if (e.key === 'Enter' || e.key === ' ') {
                                                                    e.preventDefault();
                                                                    setActiveBranchId(branch.id);
                                                                }
                                                            }}
                                                            className={`p-4 rounded-2xl border text-left transition cursor-pointer ${
                                                                isSelected
                                                                    ? 'bg-[#FFFBEB] border-[#F59E0B] shadow-sm'
                                                                    : 'bg-[#F8FAFC] border-[#E2E8F0] hover:border-[#94A3B8]'
                                                            }`}
                                                        >
                                                            <div className="flex items-start justify-between gap-2">
                                                                <div className="min-w-0">
                                                                    <div className="text-[14.5px] font-extrabold text-[#121A26] truncate">
                                                                        {branch.name}
                                                                    </div>
                                                                    <div className="text-[12px] font-medium text-[#475569]">
                                                                        {branch.city} · {branch.code}
                                                                    </div>
                                                                </div>
                                                                <span className="px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#065F46] text-[10.5px] font-bold shrink-0">
                                                                    {copy.branches.activeBadge}
                                                                </span>
                                                            </div>
                                                            <p className="mt-2.5 text-[12.5px] text-[#475569] leading-snug flex items-start gap-1.5">
                                                                <MapPin className="w-3.5 h-3.5 text-[#D98A1C] shrink-0 mt-0.5" />
                                                                <span>{branch.address || `${branch.city}, ${branch.region}`}</span>
                                                            </p>
                                                            <div className="mt-3 flex items-center gap-3 text-[12px]">
                                                                <a
                                                                    href={branch.maps_url}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    onClick={(e) => e.stopPropagation()}
                                                                    className="inline-flex items-center gap-1 font-bold text-[#1E2E42] hover:text-[#D98A1C]"
                                                                >
                                                                    {copy.branches.openMaps}
                                                                    <ExternalLink className="w-3 h-3" />
                                                                </a>
                                                                <a
                                                                    href={buildWaUrl(
                                                                        copy.branches.waMessage(branch.name, branch.city)
                                                                    )}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    onClick={(e) => e.stopPropagation()}
                                                                    className="inline-flex items-center gap-1 font-bold text-[#059669] hover:text-[#047857] ml-auto"
                                                                >
                                                                    {copy.branches.chatBtn}
                                                                </a>
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    ))
                                ) : (
                                    <div className="p-8 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] text-center">
                                        <img
                                            src="/assets/mascot/oi-07-confused.svg"
                                            alt={copy.branches.emptyAlt}
                                            width={88}
                                            height={88}
                                            loading="lazy"
                                            decoding="async"
                                            className="w-20 h-20 mx-auto mb-2 select-none"
                                        />
                                        <p className="text-[14px] font-bold text-[#121A26]">
                                            {copy.branches.emptyTitle}
                                        </p>
                                        <p className="text-[12.5px] text-[#64748B] mt-1">{copy.branches.emptySub}</p>
                                    </div>
                                )}
                            </div>

                            <div className="lg:col-span-5 lg:sticky lg:top-24">
                                <div className="rounded-2xl border border-[#E2E8F0] overflow-hidden bg-white shadow-sm">
                                    <div className="px-4 py-3.5 bg-[#121A26] text-white flex items-center justify-between gap-3">
                                        <div className="min-w-0">
                                            <div className="text-[11px] font-bold uppercase tracking-wide text-[#FCD34D]">
                                                {copy.branches.mapTitle}
                                            </div>
                                            <div className="text-[14.5px] font-extrabold truncate">
                                                {activeBranch
                                                    ? `${activeBranch.name} — ${activeBranch.city}`
                                                    : copy.branches.selectBranch}
                                            </div>
                                        </div>
                                        {activeBranch && (
                                            <a
                                                href={activeBranch.maps_url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#121A26] text-[12px] font-extrabold shrink-0 transition"
                                            >
                                                {copy.branches.mapsBtn}
                                                <ExternalLink className="w-3.5 h-3.5" />
                                            </a>
                                        )}
                                    </div>

                                    {activeBranch ? (
                                        <>
                                            <div className="aspect-[4/3] w-full bg-[#E2E8F0]">
                                                <iframe
                                                    title={`Peta lokasi ${activeBranch.name}`}
                                                    src={activeBranch.embed_url}
                                                    loading="lazy"
                                                    referrerPolicy="no-referrer-when-downgrade"
                                                    className="w-full h-full border-0"
                                                    allowFullScreen
                                                />
                                            </div>
                                            <div className="p-4 text-[13px] text-[#475569] space-y-1">
                                                <div className="font-bold text-[#121A26]">
                                                    {activeBranch.address || activeBranch.city}
                                                </div>
                                                <div>
                                                    {copy.branches.regionLabel}: {activeBranch.region} ·{' '}
                                                    {copy.branches.codeLabel}: {activeBranch.code}
                                                </div>
                                            </div>
                                        </>
                                    ) : (
                                        <div className="p-10 text-center text-[#64748B] text-[13.5px]">
                                            {copy.branches.noBranchDb}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* 6. PHONE-HELPER AI ASSISTANT BANNER (ZERO HEAVY CANVAS) */}
                <section id="tanya-ai" className="scroll-mt-20 py-14 sm:py-20" data-reveal>
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                        <div className="rounded-3xl bg-gradient-to-br from-[#121A26] via-[#18263A] to-[#1E324B] text-white p-6 sm:p-10 lg:p-12 shadow-xl overflow-hidden relative border border-white/10">
                            <div
                                className="pointer-events-none absolute -bottom-20 -right-20 w-72 h-72 rounded-full bg-[#F59E0B]/15 blur-3xl"
                                aria-hidden="true"
                            />
                            <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                                <div className="lg:col-span-7 space-y-4">
                                    <div className="flex items-center gap-4">
                                        <div className="p-2 rounded-2xl bg-white/[0.08] border border-white/15 shadow-lg shrink-0">
                                            <img
                                                src="/assets/mascot/oi-59-landing-phone-helper.svg"
                                                alt={copy.tanyaAi.mascotAlt}
                                                width={92}
                                                height={92}
                                                loading="lazy"
                                                decoding="async"
                                                className="w-[78px] h-[78px] sm:w-[92px] sm:h-[92px] select-none"
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F59E0B]/20 text-[#FCD34D] text-[12px] font-bold">
                                                <Sparkles className="w-3.5 h-3.5" />
                                                {copy.tanyaAi.eyebrow}
                                            </div>
                                            <p className="text-[12.5px] text-[#6EE7B7] font-semibold">
                                                {copy.tanyaAi.mascotGreeting}
                                            </p>
                                        </div>
                                    </div>

                                    <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight leading-tight">
                                        {copy.tanyaAi.titleStart}
                                        <span className="text-[#FCD34D]">{copy.tanyaAi.titleAccent}</span>
                                        {copy.tanyaAi.titleEnd}
                                    </h2>
                                    <p className="text-[14.5px] sm:text-[15.5px] text-[#CBD5E1] leading-relaxed max-w-2xl">
                                        {copy.tanyaAi.subtitle}
                                    </p>

                                    <div className="pt-2 flex flex-wrap gap-3">
                                        <a
                                            href={buildWaUrl(copy.tanyaAi.waMsg)}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-[14px] font-extrabold transition"
                                        >
                                            <MessageCircle className="w-4.5 h-4.5" />
                                            {copy.tanyaAi.btnWa}
                                        </a>
                                        <button
                                            type="button"
                                            onClick={() => openChatWith()}
                                            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#121A26] text-[14px] font-extrabold transition cursor-pointer"
                                        >
                                            <Bot className="w-4.5 h-4.5" />
                                            {copy.tanyaAi.btnMini}
                                        </button>
                                        <Link
                                            href="/cek-pesanan"
                                            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/[0.1] hover:bg-white/[0.18] text-white border border-white/15 text-[14px] font-semibold transition"
                                        >
                                            <ReceiptText className="w-4 h-4 text-[#FCD34D]" />
                                            {copy.tanyaAi.btnTrack}
                                        </Link>
                                    </div>
                                </div>

                                <div className="lg:col-span-5">
                                    <div className="p-5 rounded-2xl bg-white/[0.06] border border-white/12 space-y-2.5">
                                        <div className="text-[12px] font-extrabold text-[#FCD34D] uppercase tracking-wider mb-1">
                                            {copy.tanyaAi.quickTitle}
                                        </div>
                                        {quickPrompts.map((prompt) => (
                                            <button
                                                key={prompt}
                                                type="button"
                                                onClick={() => openChatWith(prompt)}
                                                className="w-full text-left px-3.5 py-2.5 rounded-xl bg-[#121A26]/75 hover:bg-[#121A26] border border-white/10 hover:border-[#FCD34D]/45 text-[13px] text-[#E2E8F0] flex items-center justify-between gap-2 transition cursor-pointer"
                                            >
                                                <span className="truncate">{prompt}</span>
                                                <ArrowRight className="w-3.5 h-3.5 text-[#FCD34D] shrink-0" />
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* 7. HOW TO SHOP (4 SIMPLE STEPS) */}
                <section id="cara-kerja" className="scroll-mt-20 py-14 sm:py-20 bg-white border-t border-[#E2E8F0]" data-reveal>
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
                            <div className="max-w-2xl">
                                <div className="text-[12px] font-extrabold uppercase tracking-wider text-[#B87110]">
                                    {copy.howItWorks.eyebrow}
                                </div>
                                <h2 className="mt-1.5 text-2xl sm:text-3xl font-extrabold text-[#121A26] tracking-tight">
                                    {copy.howItWorks.title}
                                </h2>
                                <p className="mt-2 text-[14.5px] text-[#475569]">{copy.howItWorks.subtitle}</p>
                            </div>
                            <div className="flex items-center justify-between md:justify-end gap-4 shrink-0">
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF3C7] border border-[#F5D099] text-[11.5px] font-bold text-[#8A5308]">
                                    {copy.howItWorks.mascotPill}
                                </span>
                                <img
                                    src="/assets/mascot/oi-62-landing-steps-cart.svg"
                                    alt={copy.howItWorks.mascotAlt}
                                    width={104}
                                    height={104}
                                    loading="lazy"
                                    decoding="async"
                                    className="w-[88px] h-[88px] sm:w-[104px] sm:h-[104px] shrink-0 select-none"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                            {copy.howItWorks.steps.map((item, idx) => {
                                const Icon = STEP_ICONS[idx] || CheckCircle2;
                                return (
                                    <div
                                        key={item.step}
                                        className="relative p-6 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#F59E0B]/60 hover:-translate-y-1 hover:shadow-md transition-all duration-200"
                                    >
                                        <div className="flex items-center justify-between mb-4">
                                            <div className="w-11 h-11 rounded-xl bg-[#121A26] text-[#FCD34D] flex items-center justify-center shadow-xs">
                                                <Icon className="w-5 h-5" />
                                            </div>
                                            <span className="text-[28px] font-extrabold text-[#CBD5E1] tabular-nums">
                                                {item.step}
                                            </span>
                                        </div>
                                        <h3 className="text-[16px] font-extrabold text-[#121A26]">{item.title}</h3>
                                        <p className="mt-2 text-[13.5px] text-[#475569] leading-relaxed">{item.desc}</p>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </section>

                {/* 8. CUSTOMER HELP CENTER / FAQ */}
                <section id="bantuan" className="scroll-mt-20 py-14 sm:py-20 bg-[#F4F6F9] border-t border-[#E2E8F0]" data-reveal>
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                            <div className="lg:col-span-4 lg:sticky lg:top-24">
                                <div className="rounded-3xl border border-[#E2E8F0] bg-gradient-to-b from-white via-[#FFFBF2] to-[#ECFDF5]/65 p-6 shadow-sm">
                                    <div className="text-center">
                                        <img
                                            src="/assets/mascot/oi-11-faq-think.svg"
                                            alt={copy.helpCenter.mascotAlt}
                                            width={136}
                                            height={136}
                                            loading="lazy"
                                            decoding="async"
                                            className="w-[120px] h-[120px] sm:w-[136px] sm:h-[136px] mx-auto select-none"
                                        />
                                        <h3 className="mt-2 text-[18px] font-extrabold text-[#121A26]">
                                            {copy.helpCenter.quickCardTitle}
                                        </h3>
                                        <p className="mt-1 text-[13px] text-[#475569] leading-relaxed">
                                            {copy.helpCenter.quickCardSub}
                                        </p>
                                    </div>

                                    <div className="mt-5 space-y-2.5">
                                        <button
                                            type="button"
                                            onClick={() => openChatWith(quickPrompts[0])}
                                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#121A26] hover:bg-[#1E2E42] text-white text-[13px] font-bold transition cursor-pointer"
                                        >
                                            <Bot className="w-4 h-4 text-[#FCD34D]" />
                                            {copy.helpCenter.btnAskAi}
                                        </button>
                                        <div className="grid grid-cols-2 gap-2">
                                            <a
                                                href={buildWaUrl(copy.footer.waHelpMsg)}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#065F46] border border-[#A7F3D0] text-[12.5px] font-bold transition"
                                            >
                                                <MessageCircle className="w-3.5 h-3.5" />
                                                {copy.helpCenter.btnChatWa}
                                            </a>
                                            <Link
                                                href="/cek-pesanan"
                                                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#FEF3C7] text-[#8A5308] border border-[#F5D099] text-[12.5px] font-bold transition"
                                            >
                                                <ReceiptText className="w-3.5 h-3.5" />
                                                {copy.helpCenter.btnTrack}
                                            </Link>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="lg:col-span-8 space-y-5">
                                <div>
                                    <div className="inline-flex items-center gap-1.5 text-[12px] font-extrabold uppercase tracking-wider text-[#B87110]">
                                        <LifeBuoy className="w-3.5 h-3.5" />
                                        {copy.helpCenter.eyebrow}
                                    </div>
                                    <h2 className="mt-1.5 text-2xl sm:text-3xl font-extrabold text-[#121A26] tracking-tight">
                                        {copy.helpCenter.title}
                                    </h2>
                                    <p className="mt-1.5 text-[14.5px] text-[#475569]">{copy.helpCenter.subtitle}</p>
                                </div>

                                <div className="oi-card p-3.5 space-y-3">
                                    <div className="relative">
                                        <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                        <input
                                            type="text"
                                            value={helpSearch}
                                            onChange={(e) => setHelpSearch(e.target.value)}
                                            placeholder={copy.helpCenter.searchPlaceholder}
                                            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#F59E0B]/40 focus:border-[#F59E0B]"
                                        />
                                    </div>
                                    <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                                        {HELP_CATEGORIES.map((cat) => {
                                            const active = helpCategory === cat;
                                            const label =
                                                cat === 'all'
                                                    ? copy.helpCenter.allCategory
                                                    : copy.helpCenter.categories[cat];
                                            return (
                                                <button
                                                    key={cat}
                                                    type="button"
                                                    onClick={() => {
                                                        setHelpCategory(cat);
                                                        setOpenFaq(0);
                                                    }}
                                                    className={`px-3.5 py-1.5 rounded-xl text-[12.5px] font-bold whitespace-nowrap transition cursor-pointer ${
                                                        active
                                                            ? 'bg-[#121A26] text-[#FCD34D]'
                                                            : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                                                    }`}
                                                >
                                                    {label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                {filteredHelpItems.length > 0 ? (
                                    <div className="space-y-3">
                                        {filteredHelpItems.map((faq, idx) => {
                                            const isOpen = openFaq === idx;
                                            return (
                                                <div
                                                    key={faq.q}
                                                    className={`oi-card overflow-hidden transition ${
                                                        isOpen ? 'border-[#F59E0B]/60 shadow-sm' : ''
                                                    }`}
                                                >
                                                    <button
                                                        type="button"
                                                        onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                                                        aria-expanded={isOpen}
                                                        className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-[#F8FAFC] transition cursor-pointer"
                                                    >
                                                        <div className="space-y-1 min-w-0">
                                                            <span className="inline-block px-2 py-0.5 rounded-md bg-[#FEF3C7] text-[#8A5308] text-[10.5px] font-bold">
                                                                {copy.helpCenter.categories[faq.category]}
                                                            </span>
                                                            <div className="text-[14.5px] font-extrabold text-[#121A26]">
                                                                {faq.q}
                                                            </div>
                                                        </div>
                                                        <ChevronDown
                                                            className={`w-4.5 h-4.5 text-[#64748B] shrink-0 transition-transform ${
                                                                isOpen ? 'rotate-180 text-[#D98A1C]' : ''
                                                            }`}
                                                        />
                                                    </button>
                                                    {isOpen && (
                                                        <div className="px-5 pb-4 text-[13.5px] text-[#475569] leading-relaxed border-t border-[#F1F5F9] pt-3">
                                                            {faq.a}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <div className="oi-card p-8 text-center">
                                        <img
                                            src="/assets/mascot/oi-07-confused.svg"
                                            alt={copy.helpCenter.mascotAlt}
                                            width={88}
                                            height={88}
                                            loading="lazy"
                                            decoding="async"
                                            className="w-20 h-20 mx-auto mb-1 select-none"
                                        />
                                        <h3 className="text-[15.5px] font-extrabold text-[#121A26]">
                                            {copy.helpCenter.emptyTitle}
                                        </h3>
                                        <p className="mt-1 text-[13px] text-[#64748B]">{copy.helpCenter.emptySub}</p>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setHelpSearch('');
                                                setHelpCategory('all');
                                            }}
                                            className="mt-4 px-4 py-2 rounded-xl bg-[#121A26] text-white text-[13px] font-bold cursor-pointer"
                                        >
                                            {copy.helpCenter.emptyReset}
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </section>

                {/* 9. CUSTOMER FOOTER */}
                <footer className="bg-[#121A26] text-[#CBD5E1] border-t border-white/[0.08]">
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
                        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-10 border-b border-white/[0.08]">
                            <div className="md:col-span-5 space-y-4">
                                <BrandLogo tagline={copy.header.tagline} />
                                <p className="text-[13.5px] text-[#94A3B8] leading-relaxed max-w-sm">
                                    {copy.footer.tagline}
                                </p>
                            </div>

                            <div className="md:col-span-3 space-y-2.5">
                                <h3 className="text-[13px] font-bold text-white uppercase tracking-wider">
                                    {copy.footer.navTitle}
                                </h3>
                                <ul className="space-y-2 text-[13.5px]">
                                    <li>
                                        <a href="#produk" className="text-[#94A3B8] hover:text-[#FCD34D] transition">
                                            {copy.footer.links.products}
                                        </a>
                                    </li>
                                    <li>
                                        <a href="#cabang" className="text-[#94A3B8] hover:text-[#FCD34D] transition">
                                            {copy.footer.links.branches}
                                        </a>
                                    </li>
                                    <li>
                                        <a href="#cara-kerja" className="text-[#94A3B8] hover:text-[#FCD34D] transition">
                                            {copy.footer.links.howItWorks}
                                        </a>
                                    </li>
                                    <li>
                                        <Link href="/cek-pesanan" className="text-[#94A3B8] hover:text-[#FCD34D] transition">
                                            {copy.footer.links.trackOrder}
                                        </Link>
                                    </li>
                                    <li>
                                        <a href="#bantuan" className="text-[#94A3B8] hover:text-[#FCD34D] transition">
                                            {copy.footer.links.helpCenter}
                                        </a>
                                    </li>
                                    <li>
                                        <Link
                                            href={isAuthenticated ? '/dashboard' : '/login'}
                                            className="text-[#64748B] hover:text-[#FCD34D] text-[12.5px] transition"
                                        >
                                            {copy.footer.links.login}
                                        </Link>
                                    </li>
                                </ul>
                            </div>

                            <div className="md:col-span-4 space-y-3">
                                <h3 className="text-[13px] font-bold text-white uppercase tracking-wider">
                                    {copy.footer.contactTitle}
                                </h3>
                                <div className="flex items-start gap-2.5 text-[13.5px] text-[#94A3B8]">
                                    <Clock className="w-4 h-4 text-[#FCD34D] shrink-0 mt-0.5" />
                                    <span>{contact?.businessHours || copy.footer.hoursFallback}</span>
                                </div>
                                <a
                                    href={buildWaUrl(copy.footer.waHelpMsg)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-2 text-[13.5px] font-bold text-[#34D399] hover:text-[#6EE7B7] transition"
                                >
                                    <MessageCircle className="w-4 h-4" />
                                    {copy.footer.waBusiness} (+{waNumber})
                                </a>
                            </div>
                        </div>

                        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-[12px] text-[#64748B]">
                            <span>{copy.footer.rights(new Date().getFullYear(), appName)}</span>
                            <span>{copy.footer.builtFor}</span>
                        </div>
                    </div>
                </footer>

                <LandingChatWidget
                    waUrl={buildWaUrl}
                    stats={stats}
                    open={chatOpen}
                    setOpen={setChatOpen}
                    initialPrompt={chatPrompt}
                    lang={lang}
                    copy={copy.chat}
                />

                <QuickOrderModal
                    open={Boolean(orderProduct)}
                    onClose={() => setOrderProduct(null)}
                    product={orderProduct}
                    branches={branches}
                    lang={lang}
                />
            </div>
        </>
    );
}
