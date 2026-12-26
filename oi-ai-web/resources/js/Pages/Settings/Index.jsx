import { useEffect, useMemo, useState } from 'react';
import { Head, router, useForm } from '@inertiajs/react';
import { toast } from 'sonner';
import {
    Building2,
    CheckCircle2,
    Edit3,
    MapPin,
    Package,
    Palette,
    Plus,
    QrCode,
    RefreshCw,
    RotateCcw,
    Search,
    Settings,
    ShieldCheck,
    Upload,
    Users,
    X,
} from 'lucide-react';
import AppLayout from '../../Layouts/AppLayout';
import AppModal from '../../Components/AppModal';
import { formatRp } from '../../lib/format';

const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_QRIS_BYTES = 3 * 1024 * 1024; // 3 MB

const TABS = [
    { key: 'branding', label: 'Identitas Aplikasi', short: 'Identitas', icon: Palette },
    { key: 'accounts', label: 'Akun & Kontak', short: 'Akun', icon: Users },
    { key: 'branches', label: 'Kelola Cabang', short: 'Cabang', icon: MapPin },
    { key: 'products', label: 'Kelola Produk', short: 'Produk', icon: Package },
];

export default function SettingsIndex({
    users = [],
    branches = [],
    products = [],
    system = {},
    branding = {},
    paymentInfo = {},
}) {
    const [activeTab, setActiveTab] = useState('branding');

    // Modals & local search
    const [userModal, setUserModal] = useState(null); // null | { mode: 'create'|'edit', item }
    const [userForm, setUserForm] = useState({
        name: '',
        email: '',
        phone: '',
        role: 'branch_admin',
        branch_id: branches[0]?.id || '',
        password: '',
        is_active: true,
    });
    const [userErrors, setUserErrors] = useState({});
    const [userSaving, setUserSaving] = useState(false);

    const [branchModal, setBranchModal] = useState(false);
    const [branchForm, setBranchForm] = useState({ code: '', name: '', region: 'Jabodetabek', city: '' });
    const [branchErrors, setBranchErrors] = useState({});
    const [branchSaving, setBranchSaving] = useState(false);

    const [productModal, setProductModal] = useState(false);
    const [productForm, setProductForm] = useState({
        sku: '',
        name: '',
        category: 'Bumbu',
        unit: 'kg',
        price: '',
        min_stock_threshold: '50',
    });
    const [productErrors, setProductErrors] = useState({});
    const [productSaving, setProductSaving] = useState(false);

    const [branchSearch, setBranchSearch] = useState('');
    const [productSearch, setProductSearch] = useState('');
    const [logoDragging, setLogoDragging] = useState(false);
    const [logoClientError, setLogoClientError] = useState('');
    const [qrisClientError, setQrisClientError] = useState('');
    const [logoPreview, setLogoPreview] = useState(null);
    const [qrisPreview, setQrisPreview] = useState(null);

    const brandingForm = useForm({
        app_name: branding?.app_name || 'Oi AI',
        app_tagline: branding?.app_tagline || 'Asisten AI WhatsApp Multi-Cabang',
        logo: null,
        reset_logo: false,
    });

    const payForm = useForm({
        payment_bank_name: paymentInfo?.bank_name || '',
        payment_bank_account: paymentInfo?.bank_account || '',
        payment_bank_holder: paymentInfo?.bank_holder || '',
        payment_instructions: paymentInfo?.instructions || '',
        qris_image: null,
        reset_qris: false,
    });

    // Revoke object URLs to prevent memory leaks
    useEffect(() => {
        return () => {
            if (logoPreview) URL.revokeObjectURL(logoPreview);
        };
    }, [logoPreview]);

    useEffect(() => {
        return () => {
            if (qrisPreview) URL.revokeObjectURL(qrisPreview);
        };
    }, [qrisPreview]);

    const brandingHasChanges =
        brandingForm.data.app_name.trim() !== (branding?.app_name || 'Oi AI').trim() ||
        brandingForm.data.app_tagline.trim() !== (branding?.app_tagline || 'Asisten AI WhatsApp Multi-Cabang').trim() ||
        Boolean(brandingForm.data.logo) ||
        Boolean(brandingForm.data.reset_logo);

    const previewAppName = brandingForm.data.app_name.trim() || 'Oi AI';
    const previewTagline = brandingForm.data.app_tagline.trim() || 'Asisten AI WhatsApp Multi-Cabang';
    const previewLogoSrc = brandingForm.data.reset_logo
        ? null
        : (logoPreview || branding?.logo_url || null);

    const previewNameParts = previewAppName.split(/\s+/);
    const previewLastWord = previewNameParts.length > 1 ? previewNameParts.pop() : '';
    const previewFirstPart = previewNameParts.join(' ');

    const filteredBranches = useMemo(() => {
        const q = branchSearch.trim().toLowerCase();
        if (!q) return branches;
        return branches.filter(
            (b) =>
                String(b.name || '').toLowerCase().includes(q) ||
                String(b.code || '').toLowerCase().includes(q) ||
                String(b.region || '').toLowerCase().includes(q) ||
                String(b.city || '').toLowerCase().includes(q)
        );
    }, [branches, branchSearch]);

    const filteredProducts = useMemo(() => {
        const q = productSearch.trim().toLowerCase();
        if (!q) return products;
        return products.filter(
            (p) =>
                String(p.name || '').toLowerCase().includes(q) ||
                String(p.sku || '').toLowerCase().includes(q) ||
                String(p.category || '').toLowerCase().includes(q)
        );
    }, [products, productSearch]);

    const handleLogoFile = (file) => {
        if (!file) return;
        setLogoClientError('');
        if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
            setLogoClientError('Format tidak didukung. Hanya PNG, JPG/JPEG, atau WEBP (SVG tidak diizinkan).');
            return;
        }
        if (file.size > MAX_LOGO_BYTES) {
            setLogoClientError('Ukuran file maksimal 2 MB.');
            return;
        }
        if (logoPreview) URL.revokeObjectURL(logoPreview);
        setLogoPreview(URL.createObjectURL(file));
        brandingForm.setData((prev) => ({ ...prev, logo: file, reset_logo: false }));
    };

    const handleQrisFile = (file) => {
        if (!file) return;
        setQrisClientError('');
        if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
            setQrisClientError('Format tidak didukung. Gunakan PNG, JPG/JPEG, atau WEBP.');
            return;
        }
        if (file.size > MAX_QRIS_BYTES) {
            setQrisClientError('Ukuran gambar QRIS maksimal 3 MB.');
            return;
        }
        if (qrisPreview) URL.revokeObjectURL(qrisPreview);
        setQrisPreview(URL.createObjectURL(file));
        payForm.setData((prev) => ({ ...prev, qris_image: file, reset_qris: false }));
    };

    const submitBranding = (e) => {
        e.preventDefault();
        if (!brandingHasChanges || brandingForm.processing || logoClientError) return;
        brandingForm.post('/settings/branding', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                if (logoPreview) URL.revokeObjectURL(logoPreview);
                setLogoPreview(null);
                brandingForm.setData((prev) => ({
                    ...prev,
                    app_name: prev.app_name.trim(),
                    app_tagline: prev.app_tagline.trim(),
                    logo: null,
                    reset_logo: false,
                }));
            },
            onError: () => toast.error('Gagal menyimpan identitas aplikasi. Periksa kembali isian form.'),
        });
    };

    const submitPayment = (e) => {
        e.preventDefault();
        if (payForm.processing || qrisClientError) return;
        payForm.post('/settings/payment', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                if (qrisPreview) URL.revokeObjectURL(qrisPreview);
                setQrisPreview(null);
                payForm.setData((prev) => ({ ...prev, qris_image: null, reset_qris: false }));
            },
            onError: () => toast.error('Gagal menyimpan info pembayaran.'),
        });
    };

    const openCreateUser = () => {
        setUserErrors({});
        setUserForm({
            name: '',
            email: '',
            phone: '',
            role: 'branch_admin',
            branch_id: branches[0]?.id || '',
            password: '',
            is_active: true,
        });
        setUserModal({ mode: 'create' });
    };

    const openEditUser = (u) => {
        setUserErrors({});
        setUserForm({
            name: u.name,
            email: u.email,
            phone: u.phone || '',
            role: u.role,
            branch_id: u.branch_id || branches[0]?.id || '',
            password: '',
            is_active: Boolean(u.is_active),
        });
        setUserModal({ mode: 'edit', item: u });
    };

    const submitUser = (e) => {
        e.preventDefault();
        if (userSaving) return;
        const errs = {};
        if (!userForm.name.trim()) errs.name = 'Nama wajib diisi.';
        if (userModal?.mode === 'create') {
            if (!userForm.email.trim()) errs.email = 'Email wajib diisi.';
            if (!userForm.password || userForm.password.length < 6) errs.password = 'Password minimal 6 karakter.';
        }
        setUserErrors(errs);
        if (Object.keys(errs).length > 0) return;

        setUserSaving(true);
        const options = {
            preserveScroll: true,
            onSuccess: () => setUserModal(null),
            onError: (errors) => {
                setUserErrors(errors || {});
                const first = Object.values(errors || {})[0];
                if (first) toast.error(first);
            },
            onFinish: () => setUserSaving(false),
        };
        if (userModal?.mode === 'create') {
            router.post('/settings/users', userForm, options);
        } else {
            router.put(`/settings/users/${userModal.item.id}`, userForm, options);
        }
    };

    const submitBranch = (e) => {
        e.preventDefault();
        if (branchSaving) return;
        const errs = {};
        if (!branchForm.code.trim()) errs.code = 'Kode cabang wajib diisi.';
        if (!branchForm.name.trim()) errs.name = 'Nama cabang wajib diisi.';
        if (!branchForm.region.trim()) errs.region = 'Wilayah wajib diisi.';
        if (!branchForm.city.trim()) errs.city = 'Kota wajib diisi.';
        setBranchErrors(errs);
        if (Object.keys(errs).length > 0) return;

        setBranchSaving(true);
        router.post('/settings/branches', branchForm, {
            preserveScroll: true,
            onSuccess: () => {
                setBranchModal(false);
                setBranchForm({ code: '', name: '', region: 'Jabodetabek', city: '' });
            },
            onError: (errors) => {
                setBranchErrors(errors || {});
                const first = Object.values(errors || {})[0];
                if (first) toast.error(first);
            },
            onFinish: () => setBranchSaving(false),
        });
    };

    const submitProduct = (e) => {
        e.preventDefault();
        if (productSaving) return;
        const errs = {};
        if (!productForm.sku.trim()) errs.sku = 'SKU wajib diisi.';
        if (!productForm.name.trim()) errs.name = 'Nama produk wajib diisi.';
        if (productForm.price === '' || Number(productForm.price) < 0) errs.price = 'Harga wajib angka >= 0.';
        if (productForm.min_stock_threshold === '' || Number(productForm.min_stock_threshold) < 0) {
            errs.min_stock_threshold = 'Batas minimum wajib >= 0.';
        }
        setProductErrors(errs);
        if (Object.keys(errs).length > 0) return;

        setProductSaving(true);
        router.post('/settings/products', productForm, {
            preserveScroll: true,
            onSuccess: () => {
                setProductModal(false);
                setProductForm({ sku: '', name: '', category: 'Bumbu', unit: 'kg', price: '', min_stock_threshold: '50' });
            },
            onError: (errors) => {
                setProductErrors(errors || {});
                const first = Object.values(errors || {})[0];
                if (first) toast.error(first);
            },
            onFinish: () => setProductSaving(false),
        });
    };

    return (
        <AppLayout active="settings" breadcrumb="Pengaturan Sistem">
            <Head title={`System Settings — ${branding?.app_name || 'Oi AI'}`} />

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
                                <Settings className="w-3.5 h-3.5" />
                                System Control Center
                            </div>
                            <h1 className="text-[20px] sm:text-[24px] font-extrabold tracking-tight leading-tight">
                                System Settings
                            </h1>
                            <p className="text-[12.5px] sm:text-[13px] text-slate-300 mt-0.5 leading-relaxed max-w-2xl">
                                Kelola identitas aplikasi, akun, cabang, dan katalog produk{' '}
                                <strong className="text-white">{branding?.app_name || 'Oi AI'}</strong>.
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#10B981]/15 border border-[#10B981]/30 text-[#6EE7B7] text-[11.5px] font-semibold">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {branding?.logo_url ? 'Logo Kustom Aktif' : 'Logo Default Aktif'}
                            </span>
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 border border-white/15 text-slate-200 text-[11.5px] font-semibold">
                                Brand: <strong className="text-[#E89D2C]">{branding?.app_name || 'Oi AI'}</strong>
                            </span>
                        </div>
                    </div>

                    {/* System Readiness Strip */}
                    <div className="relative mt-4 pt-4 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[12px]">
                        <div className="px-3 py-2 rounded-xl bg-white/[0.06] border border-white/10 flex items-center gap-2.5">
                            <ShieldCheck className={`w-4 h-4 shrink-0 ${system?.deepseek_configured ? 'text-[#34D399]' : 'text-[#E89D2C]'}`} />
                            <div className="min-w-0 truncate">
                                <span className="font-bold text-white">DeepSeek:</span>{' '}
                                <span className="text-slate-300">{system?.deepseek_configured ? system.deepseek_model : 'Mode Demo Lokal'}</span>
                            </div>
                        </div>
                        <div className="px-3 py-2 rounded-xl bg-white/[0.06] border border-white/10 flex items-center gap-2.5">
                            <ShieldCheck className={`w-4 h-4 shrink-0 ${system?.internal_key_configured ? 'text-[#34D399]' : 'text-red-400'}`} />
                            <div className="min-w-0 truncate">
                                <span className="font-bold text-white">Bot Key:</span>{' '}
                                <span className="text-slate-300">{system?.internal_key_configured ? 'Tersambung Aman' : 'Belum Diisi'}</span>
                            </div>
                        </div>
                        <div className="px-3 py-2 rounded-xl bg-white/[0.06] border border-white/10 flex items-center gap-2.5">
                            <ShieldCheck className="w-4 h-4 shrink-0 text-[#E89D2C]" />
                            <div className="min-w-0 truncate">
                                <span className="font-bold text-white">Limit API:</span>{' '}
                                <span className="text-slate-300">${Number(system?.budget_limit_usd ?? 4).toFixed(2)} USD</span>
                            </div>
                        </div>
                    </div>
                </section>

                {/* 2. SETTINGS NAVIGATION TABS */}
                <div className="oi-card p-1.5 flex items-center gap-1 overflow-x-auto">
                    {TABS.map((t) => {
                        const Icon = t.icon;
                        const active = activeTab === t.key;
                        return (
                            <button
                                key={t.key}
                                type="button"
                                onClick={() => setActiveTab(t.key)}
                                className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-[13px] font-bold whitespace-nowrap transition cursor-pointer ${
                                    active
                                        ? 'bg-[#121A26] text-[#E89D2C] shadow-sm'
                                        : 'text-slate-600 hover:bg-[#F4F6F9] hover:text-[#121A26]'
                                }`}
                            >
                                <Icon className="w-4 h-4 shrink-0" />
                                <span className="hidden sm:inline">{t.label}</span>
                                <span className="sm:hidden">{t.short}</span>
                            </button>
                        );
                    })}
                </div>

                {/* 3. TAB CONTENT */}
                {activeTab === 'branding' && (
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                        {/* Dynamic Branding Form */}
                        <section className="oi-card p-5 sm:p-6 xl:col-span-7 space-y-5">
                            <div className="flex items-start gap-3 pb-4 border-b border-[#F1F5F9]">
                                <div className="w-10 h-10 rounded-xl bg-[#FDF3E3] text-[#D98A1C] flex items-center justify-center shrink-0">
                                    <Palette className="w-5 h-5" />
                                </div>
                                <div>
                                    <h2 className="text-[16px] font-bold text-[#121A26]">
                                        Identitas Aplikasi &amp; Dynamic Branding
                                    </h2>
                                    <p className="text-[12.5px] text-slate-500 mt-0.5">
                                        Perubahan nama, tagline, dan logo otomatis tersinkronisasi ke Landing, Login, Sidebar, Header, dan PDF Report.
                                    </p>
                                </div>
                            </div>

                            <form onSubmit={submitBranding} noValidate className="space-y-4">
                                {/* Live BrandLogo Preview inside Navy Mock Bar */}
                                <div>
                                    <div className="text-[12px] font-semibold text-slate-500 mb-2">
                                        Preview Langsung (sebelum disimpan)
                                    </div>
                                    <div className="rounded-xl bg-[#121A26] border border-[#1E2E42] p-4 flex items-center justify-between gap-4">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="w-10 h-10 rounded-xl bg-[#1A2637] border border-[#2C3E55] flex items-center justify-center shrink-0 overflow-hidden">
                                                {previewLogoSrc ? (
                                                    <img
                                                        src={previewLogoSrc}
                                                        alt={previewAppName}
                                                        className="w-full h-full object-cover"
                                                    />
                                                ) : (
                                                    <svg width="24" height="24" viewBox="0 0 32 32" fill="none" aria-hidden="true">
                                                        <path d="M9 11L16 7L23 11L16 15L9 11Z" stroke="#E89D2C" strokeWidth="2.2" strokeLinejoin="round" />
                                                        <path d="M9 16L16 20L23 16" stroke="#E89D2C" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                                                        <path d="M9 21L16 25L23 21" stroke="#5C7FA8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                                                        <circle cx="16" cy="7" r="2.2" fill="#E89D2C" />
                                                        <circle cx="9" cy="16" r="1.9" fill="#E89D2C" />
                                                        <circle cx="23" cy="16" r="1.9" fill="#E89D2C" />
                                                    </svg>
                                                )}
                                            </div>
                                            <div className="min-w-0 leading-tight">
                                                <div className="text-[16px] font-extrabold tracking-tight text-white truncate">
                                                    {previewFirstPart}{' '}
                                                    {previewLastWord && <span className="text-[#E89D2C]">{previewLastWord}</span>}
                                                </div>
                                                <div className="text-[11px] font-medium text-[#94A3B8] truncate">
                                                    {previewTagline}
                                                </div>
                                            </div>
                                        </div>
                                        <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-[10.5px] font-semibold text-slate-300 shrink-0 hidden sm:inline">
                                            Sidebar / Header
                                        </span>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label htmlFor="app-name" className="block text-[12.5px] font-semibold text-[#121A26] mb-1.5">
                                            Nama Aplikasi <span className="text-red-500">*</span>
                                        </label>
                                        <input
                                            id="app-name"
                                            type="text"
                                            maxLength={60}
                                            value={brandingForm.data.app_name}
                                            onChange={(e) => brandingForm.setData('app_name', e.target.value)}
                                            className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F8FAFC] focus:bg-white text-[13.5px] focus:outline-none focus:ring-2 transition ${
                                                brandingForm.errors.app_name
                                                    ? 'border-red-500 focus:ring-red-100'
                                                    : 'border-[#CBD5E1] focus:border-[#D98A1C] focus:ring-[#FDF3E3]'
                                            }`}
                                        />
                                        {brandingForm.errors.app_name && (
                                            <p className="mt-1 text-[11.5px] text-red-600">{brandingForm.errors.app_name}</p>
                                        )}
                                    </div>

                                    <div>
                                        <label htmlFor="app-tagline" className="block text-[12.5px] font-semibold text-[#121A26] mb-1.5">
                                            Tagline Aplikasi
                                        </label>
                                        <input
                                            id="app-tagline"
                                            type="text"
                                            maxLength={120}
                                            value={brandingForm.data.app_tagline}
                                            onChange={(e) => brandingForm.setData('app_tagline', e.target.value)}
                                            className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F8FAFC] focus:bg-white text-[13.5px] focus:outline-none focus:ring-2 transition ${
                                                brandingForm.errors.app_tagline
                                                    ? 'border-red-500 focus:ring-red-100'
                                                    : 'border-[#CBD5E1] focus:border-[#D98A1C] focus:ring-[#FDF3E3]'
                                            }`}
                                        />
                                        {brandingForm.errors.app_tagline && (
                                            <p className="mt-1 text-[11.5px] text-red-600">{brandingForm.errors.app_tagline}</p>
                                        )}
                                    </div>
                                </div>

                                {/* Drag & Drop Secure Logo Upload */}
                                <div>
                                    <label className="block text-[12.5px] font-semibold text-[#121A26] mb-1.5">
                                        Logo Aplikasi
                                    </label>
                                    <div
                                        onDragOver={(e) => {
                                            e.preventDefault();
                                            setLogoDragging(true);
                                        }}
                                        onDragLeave={() => setLogoDragging(false)}
                                        onDrop={(e) => {
                                            e.preventDefault();
                                            setLogoDragging(false);
                                            handleLogoFile(e.dataTransfer.files?.[0]);
                                        }}
                                        className={`rounded-2xl border-2 border-dashed p-5 text-center transition ${
                                            logoDragging
                                                ? 'border-[#D98A1C] bg-[#FDF3E3]/50'
                                                : 'border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#D98A1C]/60'
                                        }`}
                                    >
                                        <Upload className="w-6 h-6 text-[#D98A1C] mx-auto mb-2" />
                                        <p className="text-[12.5px] font-semibold text-[#121A26]">
                                            Tarik &amp; lepas file logo di sini, atau pilih dari perangkat
                                        </p>
                                        <p className="text-[11.5px] text-slate-500 mt-0.5">
                                            Format: PNG, JPG/JPEG, atau WEBP · Maksimal 2 MB · SVG ditolak demi keamanan.
                                        </p>
                                        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                                            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#121A26] hover:bg-[#1E2E42] text-white text-[12px] font-bold cursor-pointer transition">
                                                <Upload className="w-3.5 h-3.5 text-[#E89D2C]" />
                                                {previewLogoSrc ? 'Ganti Logo' : 'Pilih File Logo'}
                                                <input
                                                    type="file"
                                                    accept="image/png,image/jpeg,image/webp"
                                                    className="sr-only"
                                                    onChange={(e) => handleLogoFile(e.target.files?.[0])}
                                                />
                                            </label>
                                            {(branding?.logo_url || logoPreview) && !brandingForm.data.reset_logo && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        if (logoPreview) URL.revokeObjectURL(logoPreview);
                                                        setLogoPreview(null);
                                                        setLogoClientError('');
                                                        brandingForm.setData((prev) => ({
                                                            ...prev,
                                                            logo: null,
                                                            reset_logo: true,
                                                        }));
                                                    }}
                                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#991B1B] text-[12px] font-bold cursor-pointer transition"
                                                >
                                                    <RotateCcw className="w-3.5 h-3.5" />
                                                    Reset ke Logo Default
                                                </button>
                                            )}
                                        </div>
                                        {(logoClientError || brandingForm.errors.logo) && (
                                            <p className="mt-2.5 text-[12px] font-semibold text-red-600">
                                                {logoClientError || brandingForm.errors.logo}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                <div className="pt-2 flex flex-wrap items-center justify-end gap-2.5">
                                    <button
                                        type="submit"
                                        disabled={!brandingHasChanges || brandingForm.processing || Boolean(logoClientError)}
                                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 oi-btn-primary text-[13px] cursor-pointer disabled:opacity-50"
                                    >
                                        {brandingForm.processing && <RefreshCw className="w-4 h-4 animate-spin" />}
                                        {brandingForm.processing ? 'Menyimpan...' : 'Simpan Perubahan'}
                                    </button>
                                </div>
                            </form>
                        </section>

                        {/* Existing Payment / QRIS Settings (preserved cleanly) */}
                        <section className="oi-card p-5 sm:p-6 xl:col-span-5 space-y-4">
                            <div className="flex items-start gap-3 pb-4 border-b border-[#F1F5F9]">
                                <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] text-[#10B981] flex items-center justify-center shrink-0">
                                    <QrCode className="w-5 h-5" />
                                </div>
                                <div>
                                    <h2 className="text-[16px] font-bold text-[#121A26]">
                                        Pembayaran QRIS &amp; Rekening
                                    </h2>
                                    <p className="text-[12.5px] text-slate-500 mt-0.5">
                                        Ditampilkan otomatis di halaman invoice pembeli (`/bayar`).
                                    </p>
                                </div>
                            </div>

                            <form onSubmit={submitPayment} noValidate className="space-y-3.5">
                                <div className="flex items-center gap-3.5">
                                    <div className="w-16 h-16 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center overflow-hidden shrink-0">
                                        {!payForm.data.reset_qris && (qrisPreview || paymentInfo?.qris_url) ? (
                                            <img
                                                src={qrisPreview || paymentInfo?.qris_url}
                                                alt="Preview QRIS"
                                                className="w-full h-full object-contain p-0.5"
                                            />
                                        ) : (
                                            <QrCode className="w-7 h-7 text-slate-300" />
                                        )}
                                    </div>
                                    <div className="space-y-1.5 min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#10B981] text-[12px] font-semibold cursor-pointer">
                                                <Upload className="w-3.5 h-3.5 text-[#10B981]" />
                                                Upload QRIS
                                                <input
                                                    type="file"
                                                    accept="image/png,image/jpeg,image/webp"
                                                    className="sr-only"
                                                    onChange={(e) => handleQrisFile(e.target.files?.[0])}
                                                />
                                            </label>
                                            {(paymentInfo?.qris_url || qrisPreview) && !payForm.data.reset_qris && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        if (qrisPreview) URL.revokeObjectURL(qrisPreview);
                                                        setQrisPreview(null);
                                                        setQrisClientError('');
                                                        payForm.setData((prev) => ({ ...prev, qris_image: null, reset_qris: true }));
                                                    }}
                                                    className="text-[11.5px] font-semibold text-red-600 hover:underline cursor-pointer"
                                                >
                                                    Hapus QRIS
                                                </button>
                                            )}
                                        </div>
                                        {(qrisClientError || payForm.errors.qris_image) && (
                                            <p className="text-[11.5px] text-red-600">
                                                {qrisClientError || payForm.errors.qris_image}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-[12px] font-semibold text-[#121A26] mb-1">Nama Bank</label>
                                        <input
                                            type="text"
                                            value={payForm.data.payment_bank_name}
                                            onChange={(e) => payForm.setData('payment_bank_name', e.target.value)}
                                            placeholder="BCA / Mandiri / BRI"
                                            className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white text-[13px] focus:outline-none focus:border-[#D98A1C]"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[12px] font-semibold text-[#121A26] mb-1">No. Rekening</label>
                                        <input
                                            type="tel"
                                            inputMode="numeric"
                                            value={payForm.data.payment_bank_account}
                                            onChange={(e) => payForm.setData('payment_bank_account', e.target.value)}
                                            placeholder="1234567890"
                                            className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white text-[13px] tabular-nums focus:outline-none focus:border-[#D98A1C]"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-[12px] font-semibold text-[#121A26] mb-1">Atas Nama</label>
                                    <input
                                        type="text"
                                        value={payForm.data.payment_bank_holder}
                                        onChange={(e) => payForm.setData('payment_bank_holder', e.target.value)}
                                        placeholder="Nama pemilik rekening"
                                        className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white text-[13px] focus:outline-none focus:border-[#D98A1C]"
                                    />
                                </div>

                                <button
                                    type="submit"
                                    disabled={payForm.processing || Boolean(qrisClientError)}
                                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-[13px] font-bold cursor-pointer transition disabled:opacity-60 inline-flex items-center justify-center gap-2"
                                >
                                    {payForm.processing && <RefreshCw className="w-4 h-4 animate-spin" />}
                                    {payForm.processing ? 'Menyimpan...' : 'Simpan Info Pembayaran'}
                                </button>
                            </form>
                        </section>
                    </div>
                )}

                {activeTab === 'accounts' && (
                    <section className="oi-card overflow-hidden">
                        <div className="px-5 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <h2 className="text-[16px] font-bold text-[#121A26]">
                                    Akun &amp; Nomor WhatsApp Staff ({users.length})
                                </h2>
                                <p className="text-[12px] text-slate-500 mt-0.5">
                                    Nomor asing otomatis jadi pelanggan; nomor di tabel ini dikenali sebagai staff oleh bot Oi AI.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={openCreateUser}
                                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 oi-btn-primary text-[13px] cursor-pointer self-start sm:self-auto"
                            >
                                <Plus className="w-4 h-4" />
                                Tambah Akun
                            </button>
                        </div>

                        {/* Desktop Table */}
                        <div className="hidden md:block overflow-x-auto">
                            <table className="w-full text-left text-[13px]">
                                <thead className="bg-white border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                    <tr>
                                        <th className="py-3 pl-5 pr-3">Nama</th>
                                        <th className="py-3 px-3">Email Login</th>
                                        <th className="py-3 px-3">Nomor WA</th>
                                        <th className="py-3 px-3">Peran &amp; Cabang</th>
                                        <th className="py-3 px-3">Status</th>
                                        <th className="py-3 pl-3 pr-5 text-right">Aksi</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {users.map((u) => (
                                        <tr key={u.id} className="hover:bg-[#F8FAFC]">
                                            <td className="py-3.5 pl-5 pr-3 font-semibold text-[#121A26]">{u.name}</td>
                                            <td className="py-3.5 px-3 text-slate-600">{u.email}</td>
                                            <td className="py-3.5 px-3 font-bold text-[#1E2E42] tabular-nums">
                                                {u.phone ? `+${u.phone}` : '—'}
                                            </td>
                                            <td className="py-3.5 px-3">
                                                <span
                                                    className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold uppercase ${
                                                        u.role === 'owner'
                                                            ? 'bg-[#121A26] text-[#E89D2C]'
                                                            : 'bg-[#FDF3E3] text-[#8A5308]'
                                                    }`}
                                                >
                                                    {u.role === 'owner' ? 'Owner' : 'Admin Cabang'}
                                                </span>
                                                {u.branch && (
                                                    <span className="ml-2 text-[12px] text-slate-500">{u.branch.name}</span>
                                                )}
                                            </td>
                                            <td className="py-3.5 px-3">
                                                <span
                                                    className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                                                        u.is_active ? 'bg-[#ECFDF5] text-[#065F46]' : 'bg-red-50 text-red-700'
                                                    }`}
                                                >
                                                    {u.is_active ? 'Aktif' : 'Nonaktif'}
                                                </span>
                                            </td>
                                            <td className="py-3.5 pl-3 pr-5 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => openEditUser(u)}
                                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:border-[#D98A1C] text-[12px] font-semibold cursor-pointer"
                                                >
                                                    <Edit3 className="w-3.5 h-3.5 text-[#D98A1C]" />
                                                    Edit
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {/* Mobile Cards */}
                        <div className="md:hidden divide-y divide-slate-100">
                            {users.map((u) => (
                                <article key={u.id} className="p-4 space-y-2">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <div className="text-[14px] font-bold text-[#121A26] truncate">{u.name}</div>
                                            <div className="text-[12px] text-slate-500 truncate">{u.email}</div>
                                        </div>
                                        <span
                                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${
                                                u.role === 'owner'
                                                    ? 'bg-[#121A26] text-[#E89D2C]'
                                                    : 'bg-[#FDF3E3] text-[#8A5308]'
                                            }`}
                                        >
                                            {u.role === 'owner' ? 'Owner' : 'Admin'}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F1F5F9]">
                                        <div className="text-[12px] font-bold text-[#1E2E42] tabular-nums">
                                            {u.phone ? `+${u.phone}` : 'Belum ada WA'}
                                            {u.branch && <span className="block text-[11px] font-normal text-slate-500">{u.branch.name}</span>}
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => openEditUser(u)}
                                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#121A26] text-white text-[12px] font-bold cursor-pointer"
                                        >
                                            <Edit3 className="w-3.5 h-3.5 text-[#E89D2C]" />
                                            Edit
                                        </button>
                                    </div>
                                </article>
                            ))}
                        </div>
                    </section>
                )}

                {activeTab === 'branches' && (
                    <section className="oi-card overflow-hidden">
                        <div className="px-5 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <h2 className="text-[16px] font-bold text-[#121A26]">
                                    Kelola Cabang ({branches.length})
                                </h2>
                                <p className="text-[12px] text-slate-500 mt-0.5">
                                    Cabang baru otomatis mendapat baris stok awal 0 untuk seluruh produk aktif.
                                </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <div className="relative">
                                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                    <input
                                        type="text"
                                        value={branchSearch}
                                        onChange={(e) => setBranchSearch(e.target.value)}
                                        placeholder="Cari cabang..."
                                        className="pl-9 pr-7 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[12.5px] focus:outline-none focus:border-[#D98A1C] w-48 sm:w-56"
                                    />
                                    {branchSearch && (
                                        <button
                                            type="button"
                                            onClick={() => setBranchSearch('')}
                                            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                                        >
                                            <X className="w-3.5 h-3.5" />
                                        </button>
                                    )}
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setBranchErrors({});
                                        setBranchModal(true);
                                    }}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 oi-btn-primary text-[13px] cursor-pointer"
                                >
                                    <Plus className="w-4 h-4" />
                                    Tambah Cabang
                                </button>
                            </div>
                        </div>

                        <div className="hidden md:block overflow-x-auto">
                            <table className="w-full text-left text-[13px]">
                                <thead className="bg-white border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                    <tr>
                                        <th className="py-3 pl-5 pr-3">Kode</th>
                                        <th className="py-3 px-3">Nama Cabang</th>
                                        <th className="py-3 px-3">Kota</th>
                                        <th className="py-3 px-3">Wilayah</th>
                                        <th className="py-3 pl-3 pr-5 text-right">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredBranches.map((b) => (
                                        <tr key={b.id} className="hover:bg-[#F8FAFC]">
                                            <td className="py-3 pl-5 pr-3 font-bold text-[#1E2E42] tabular-nums">{b.code}</td>
                                            <td className="py-3 px-3 font-semibold text-[#121A26]">{b.name}</td>
                                            <td className="py-3 px-3 text-slate-600">{b.city}</td>
                                            <td className="py-3 px-3">
                                                <span className="px-2 py-0.5 rounded-md bg-[#F1F5F9] text-slate-700 text-[11px] font-semibold">
                                                    {b.region}
                                                </span>
                                            </td>
                                            <td className="py-3 pl-3 pr-5 text-right">
                                                <span
                                                    className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                                                        b.is_active ? 'bg-[#ECFDF5] text-[#065F46]' : 'bg-slate-100 text-slate-500'
                                                    }`}
                                                >
                                                    {b.is_active ? 'Aktif' : 'Nonaktif'}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        <div className="md:hidden divide-y divide-slate-100">
                            {filteredBranches.map((b) => (
                                <article key={b.id} className="p-4 flex items-center justify-between gap-3">
                                    <div className="min-w-0">
                                        <div className="text-[14px] font-bold text-[#121A26] truncate">{b.name}</div>
                                        <div className="text-[12px] text-slate-500">{b.code} · {b.city}</div>
                                    </div>
                                    <span className="px-2.5 py-0.5 rounded-md bg-[#F1F5F9] text-[11px] font-semibold text-slate-700 shrink-0">
                                        {b.region}
                                    </span>
                                </article>
                            ))}
                        </div>
                    </section>
                )}

                {activeTab === 'products' && (
                    <section className="oi-card overflow-hidden">
                        <div className="px-5 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <h2 className="text-[16px] font-bold text-[#121A26]">
                                    Kelola Produk ({products.length})
                                </h2>
                                <p className="text-[12px] text-slate-500 mt-0.5">
                                    Produk baru otomatis ditambahkan ke seluruh cabang dengan stok awal 0.
                                </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <div className="relative">
                                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                    <input
                                        type="text"
                                        value={productSearch}
                                        onChange={(e) => setProductSearch(e.target.value)}
                                        placeholder="Cari produk / SKU..."
                                        className="pl-9 pr-7 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[12.5px] focus:outline-none focus:border-[#D98A1C] w-48 sm:w-56"
                                    />
                                    {productSearch && (
                                        <button
                                            type="button"
                                            onClick={() => setProductSearch('')}
                                            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                                        >
                                            <X className="w-3.5 h-3.5" />
                                        </button>
                                    )}
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setProductErrors({});
                                        setProductModal(true);
                                    }}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 oi-btn-primary text-[13px] cursor-pointer"
                                >
                                    <Plus className="w-4 h-4" />
                                    Tambah Produk
                                </button>
                            </div>
                        </div>

                        <div className="hidden md:block overflow-x-auto">
                            <table className="w-full text-left text-[13px]">
                                <thead className="bg-white border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                    <tr>
                                        <th className="py-3 pl-5 pr-3">SKU</th>
                                        <th className="py-3 px-3">Nama Produk</th>
                                        <th className="py-3 px-3">Kategori</th>
                                        <th className="py-3 px-3 text-right">Harga Resmi</th>
                                        <th className="py-3 pl-3 pr-5 text-right">Min. Stok</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 tabular-nums">
                                    {filteredProducts.map((p) => (
                                        <tr key={p.id} className="hover:bg-[#F8FAFC]">
                                            <td className="py-3 pl-5 pr-3 font-bold text-[#1E2E42]">{p.sku}</td>
                                            <td className="py-3 px-3 font-semibold text-[#121A26]">{p.name}</td>
                                            <td className="py-3 px-3">
                                                <span className="px-2 py-0.5 rounded-md bg-[#F1F5F9] text-slate-700 text-[11px] font-semibold">
                                                    {p.category}
                                                </span>
                                            </td>
                                            <td className="py-3 px-3 text-right font-bold text-[#121A26]">
                                                {formatRp(p.price)} / {p.unit}
                                            </td>
                                            <td className="py-3 pl-3 pr-5 text-right text-slate-500">
                                                {p.min_stock_threshold} {p.unit}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        <div className="md:hidden divide-y divide-slate-100 tabular-nums">
                            {filteredProducts.map((p) => (
                                <article key={p.id} className="p-4 flex items-center justify-between gap-3">
                                    <div className="min-w-0">
                                        <div className="text-[14px] font-bold text-[#121A26] truncate">{p.name}</div>
                                        <div className="text-[11.5px] text-slate-500">{p.sku} · {p.category} · Min {p.min_stock_threshold} {p.unit}</div>
                                    </div>
                                    <div className="text-right shrink-0">
                                        <div className="text-[13.5px] font-extrabold text-[#121A26]">{formatRp(p.price)}</div>
                                        <div className="text-[11px] text-slate-400">per {p.unit}</div>
                                    </div>
                                </article>
                            ))}
                        </div>
                    </section>
                )}
            </div>

            {/* User Create/Edit Modal */}
            <AppModal
                open={Boolean(userModal)}
                onClose={() => !userSaving && setUserModal(null)}
                title={userModal?.mode === 'create' ? 'Tambah Akun & Nomor WA' : 'Edit Akun & Nomor WA'}
                subtitle="Bot WhatsApp langsung membaca nomor dari tabel users."
                icon={Users}
                footer={
                    <>
                        <button
                            type="button"
                            disabled={userSaving}
                            onClick={() => setUserModal(null)}
                            className="px-4 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[13px] font-semibold cursor-pointer"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            form="user-form"
                            disabled={userSaving}
                            className="inline-flex items-center gap-1.5 px-5 py-2 oi-btn-primary text-[13px] cursor-pointer"
                        >
                            {userSaving && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                            {userSaving ? 'Menyimpan...' : 'Simpan'}
                        </button>
                    </>
                }
            >
                <form id="user-form" onSubmit={submitUser} noValidate className="space-y-3">
                    <div>
                        <label className="block text-[12px] font-semibold text-[#121A26] mb-1">Nama Lengkap</label>
                        <input
                            value={userForm.name}
                            onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
                            className={`w-full px-3 py-2 rounded-xl border ${userErrors.name ? 'border-red-500' : 'border-[#CBD5E1]'}`}
                        />
                        {userErrors.name && <p className="text-[11.5px] text-red-600 mt-1">{userErrors.name}</p>}
                    </div>
                    {userModal?.mode === 'create' && (
                        <>
                            <div>
                                <label className="block text-[12px] font-semibold text-[#121A26] mb-1">Email Login</label>
                                <input
                                    type="email"
                                    value={userForm.email}
                                    onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                                    className={`w-full px-3 py-2 rounded-xl border ${userErrors.email ? 'border-red-500' : 'border-[#CBD5E1]'}`}
                                />
                                {userErrors.email && <p className="text-[11.5px] text-red-600 mt-1">{userErrors.email}</p>}
                            </div>
                            <div>
                                <label className="block text-[12px] font-semibold text-[#121A26] mb-1">Password Awal</label>
                                <input
                                    type="password"
                                    value={userForm.password}
                                    onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                                    className={`w-full px-3 py-2 rounded-xl border ${userErrors.password ? 'border-red-500' : 'border-[#CBD5E1]'}`}
                                />
                                {userErrors.password && <p className="text-[11.5px] text-red-600 mt-1">{userErrors.password}</p>}
                            </div>
                        </>
                    )}
                    <div>
                        <label className="block text-[12px] font-semibold text-[#121A26] mb-1">
                            Nomor WhatsApp (otomatis ke 628...)
                        </label>
                        <input
                            type="tel"
                            inputMode="numeric"
                            placeholder="081234567890"
                            value={userForm.phone}
                            onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })}
                            className={`w-full px-3 py-2 rounded-xl border ${userErrors.phone ? 'border-red-500' : 'border-[#CBD5E1]'}`}
                        />
                        {userErrors.phone && <p className="text-[11.5px] text-red-600 mt-1">{userErrors.phone}</p>}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-[12px] font-semibold text-[#121A26] mb-1">Peran</label>
                            <select
                                value={userForm.role}
                                onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white"
                            >
                                <option value="owner">Owner (Semua Cabang)</option>
                                <option value="branch_admin">Admin Cabang</option>
                            </select>
                        </div>
                        {userForm.role === 'branch_admin' && (
                            <div>
                                <label className="block text-[12px] font-semibold text-[#121A26] mb-1">Cabang</label>
                                <select
                                    value={userForm.branch_id}
                                    onChange={(e) => setUserForm({ ...userForm, branch_id: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white"
                                >
                                    {branches.map((b) => (
                                        <option key={b.id} value={b.id}>{b.name}</option>
                                    ))}
                                </select>
                            </div>
                        )}
                    </div>
                </form>
            </AppModal>

            {/* Branch Modal */}
            <AppModal
                open={branchModal}
                onClose={() => !branchSaving && setBranchModal(false)}
                title="Tambah Cabang Baru"
                icon={Building2}
                footer={
                    <>
                        <button
                            type="button"
                            disabled={branchSaving}
                            onClick={() => setBranchModal(false)}
                            className="px-4 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[13px] font-semibold cursor-pointer"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            form="branch-form"
                            disabled={branchSaving}
                            className="inline-flex items-center gap-1.5 px-5 py-2 oi-btn-primary text-[13px] cursor-pointer"
                        >
                            {branchSaving && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                            {branchSaving ? 'Menyimpan...' : 'Simpan Cabang'}
                        </button>
                    </>
                }
            >
                <form id="branch-form" onSubmit={submitBranch} noValidate className="space-y-3">
                    <div>
                        <label className="block text-[12px] font-semibold text-[#121A26] mb-1">Kode Cabang</label>
                        <input
                            placeholder="DPS-01"
                            value={branchForm.code}
                            onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value })}
                            className={`w-full px-3 py-2 rounded-xl border ${branchErrors.code ? 'border-red-500' : 'border-[#CBD5E1]'}`}
                        />
                        {branchErrors.code && <p className="text-[11.5px] text-red-600 mt-1">{branchErrors.code}</p>}
                    </div>
                    <div>
                        <label className="block text-[12px] font-semibold text-[#121A26] mb-1">Nama Cabang</label>
                        <input
                            placeholder="Denpasar Renon"
                            value={branchForm.name}
                            onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })}
                            className={`w-full px-3 py-2 rounded-xl border ${branchErrors.name ? 'border-red-500' : 'border-[#CBD5E1]'}`}
                        />
                        {branchErrors.name && <p className="text-[11.5px] text-red-600 mt-1">{branchErrors.name}</p>}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-[12px] font-semibold text-[#121A26] mb-1">Wilayah</label>
                            <input
                                placeholder="Bali & Nusa"
                                value={branchForm.region}
                                onChange={(e) => setBranchForm({ ...branchForm, region: e.target.value })}
                                className={`w-full px-3 py-2 rounded-xl border ${branchErrors.region ? 'border-red-500' : 'border-[#CBD5E1]'}`}
                            />
                            {branchErrors.region && <p className="text-[11.5px] text-red-600 mt-1">{branchErrors.region}</p>}
                        </div>
                        <div>
                            <label className="block text-[12px] font-semibold text-[#121A26] mb-1">Kota</label>
                            <input
                                placeholder="Denpasar"
                                value={branchForm.city}
                                onChange={(e) => setBranchForm({ ...branchForm, city: e.target.value })}
                                className={`w-full px-3 py-2 rounded-xl border ${branchErrors.city ? 'border-red-500' : 'border-[#CBD5E1]'}`}
                            />
                            {branchErrors.city && <p className="text-[11.5px] text-red-600 mt-1">{branchErrors.city}</p>}
                        </div>
                    </div>
                </form>
            </AppModal>

            {/* Product Modal */}
            <AppModal
                open={productModal}
                onClose={() => !productSaving && setProductModal(false)}
                title="Tambah Produk Baru"
                icon={Package}
                footer={
                    <>
                        <button
                            type="button"
                            disabled={productSaving}
                            onClick={() => setProductModal(false)}
                            className="px-4 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[13px] font-semibold cursor-pointer"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            form="product-form"
                            disabled={productSaving}
                            className="inline-flex items-center gap-1.5 px-5 py-2 oi-btn-primary text-[13px] cursor-pointer"
                        >
                            {productSaving && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                            {productSaving ? 'Menyimpan...' : 'Simpan Produk'}
                        </button>
                    </>
                }
            >
                <form id="product-form" onSubmit={submitProduct} noValidate className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-[12px] font-semibold text-[#121A26] mb-1">SKU</label>
                            <input
                                placeholder="KCP-01"
                                value={productForm.sku}
                                onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })}
                                className={`w-full px-3 py-2 rounded-xl border ${productErrors.sku ? 'border-red-500' : 'border-[#CBD5E1]'}`}
                            />
                            {productErrors.sku && <p className="text-[11.5px] text-red-600 mt-1">{productErrors.sku}</p>}
                        </div>
                        <div>
                            <label className="block text-[12px] font-semibold text-[#121A26] mb-1">Nama Produk</label>
                            <input
                                placeholder="Kecap Manis"
                                value={productForm.name}
                                onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                                className={`w-full px-3 py-2 rounded-xl border ${productErrors.name ? 'border-red-500' : 'border-[#CBD5E1]'}`}
                            />
                            {productErrors.name && <p className="text-[11.5px] text-red-600 mt-1">{productErrors.name}</p>}
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block text-[12px] font-semibold text-[#121A26] mb-1">Kategori</label>
                            <input
                                value={productForm.category}
                                onChange={(e) => setProductForm({ ...productForm, category: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1]"
                            />
                        </div>
                        <div>
                            <label className="block text-[12px] font-semibold text-[#121A26] mb-1">Satuan</label>
                            <input
                                placeholder="kg / liter / pcs"
                                value={productForm.unit}
                                onChange={(e) => setProductForm({ ...productForm, unit: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1]"
                            />
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block text-[12px] font-semibold text-[#121A26] mb-1">Harga (Rp)</label>
                            <input
                                type="number"
                                min="0"
                                value={productForm.price}
                                onChange={(e) => setProductForm({ ...productForm, price: e.target.value })}
                                className={`w-full px-3 py-2 rounded-xl border ${productErrors.price ? 'border-red-500' : 'border-[#CBD5E1]'}`}
                            />
                            {productErrors.price && <p className="text-[11.5px] text-red-600 mt-1">{productErrors.price}</p>}
                        </div>
                        <div>
                            <label className="block text-[12px] font-semibold text-[#121A26] mb-1">Batas Min. Stok</label>
                            <input
                                type="number"
                                min="0"
                                value={productForm.min_stock_threshold}
                                onChange={(e) => setProductForm({ ...productForm, min_stock_threshold: e.target.value })}
                                className={`w-full px-3 py-2 rounded-xl border ${productErrors.min_stock_threshold ? 'border-red-500' : 'border-[#CBD5E1]'}`}
                            />
                            {productErrors.min_stock_threshold && <p className="text-[11.5px] text-red-600 mt-1">{productErrors.min_stock_threshold}</p>}
                        </div>
                    </div>
                </form>
            </AppModal>
        </AppLayout>
    );
}
