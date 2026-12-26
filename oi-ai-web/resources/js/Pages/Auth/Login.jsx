import { useState } from 'react';
import { Head, useForm } from '@inertiajs/react';
import { Eye, EyeOff, ShieldCheck, PhoneCall, MessageSquareCode, Globe } from 'lucide-react';
import BrandLogo from '../../Components/BrandLogo';
import WorldNetworkCanvas from '../../Components/WorldNetworkCanvas';

function readInitialLang() {
    if (typeof window === 'undefined') return 'id';
    try {
        const stored = window.localStorage.getItem('oi_lang');
        return stored === 'en' ? 'en' : 'id';
    } catch {
        return 'id';
    }
}

const LOGIN_COPY = {
    id: {
        headTitle: 'Masuk Dashboard',
        langAria: 'Pilih bahasa',
        mascotAlt: 'Maskot Oi Bot menyapa',
        greeting: 'Selamat datang lagi, Bos! 👋',
        greetingSub: 'Semua cabang siap dipantau real-time.',
        eyebrow: 'Ekonomi Digital · AI Operasional Multi-Cabang',
        heroPrefix: 'Kelola',
        heroHighlight: '100+ cabang',
        heroSuffix: 'cukup lewat obrolan WhatsApp.',
        heroDesc:
            'Cek stok real-time, perbarui stok massal lintas region dengan konfirmasi aman via WhatsApp, serta terima estimasi kebutuhan stok berbasis Moving Average 4 minggu.',
        feature1: 'DeepSeek AI Bertahap (hemat kuota ~$4 USD)',
        feature2: 'Tanpa Akses Langsung DB + Validasi Transaksi Aman',
        feature3: 'Terintegrasi dengan WhatsApp & Telepon Suara AI 24/7',
        footer: 'Oi AI Platform · Tech League GDGOC IPB',
        formTitle: 'Masuk ke Dashboard Oi AI',
        formSub: 'Gunakan akun Pemilik atau Admin Cabang Anda.',
        emailLabel: 'Email Akun',
        emailPlaceholder: 'owner@oiai.test',
        emailRequired: 'Email wajib diisi.',
        emailInvalid: 'Format email tidak valid.',
        pwdLabel: 'Password',
        pwdPlaceholder: 'Minimal 6 karakter',
        pwdMin: 'Password minimal 6 karakter.',
        showPwd: 'Lihat password',
        hidePwd: 'Sembunyikan password',
        remember: 'Ingat sesi di perangkat ini',
        submit: 'Masuk ke Oi AI',
        submitting: 'Memverifikasi...',
        demoTitle: 'Akses Cepat Demo Lokal (password:',
        demoOwner: 'Pemilik (10 Cabang)',
        demoAdmin: 'Admin Palembang',
    },
    en: {
        headTitle: 'Dashboard Sign In',
        langAria: 'Choose language',
        mascotAlt: 'Oi Bot mascot waving',
        greeting: 'Welcome back, Boss! 👋',
        greetingSub: 'All branches are ready to monitor in real time.',
        eyebrow: 'Digital Economy · Multi-Branch AI Operations',
        heroPrefix: 'Manage',
        heroHighlight: '100+ branches',
        heroSuffix: 'right from WhatsApp chat.',
        heroDesc:
            'Check real-time stock, update inventory across regions with secure WhatsApp confirmation, and receive 4-week Moving Average restock estimates.',
        feature1: 'Staged DeepSeek AI (budget-friendly ~$4 USD)',
        feature2: 'No Direct DB Access + Secure Transaction Validation',
        feature3: 'Integrated with WhatsApp & 24/7 AI Voice Calls',
        footer: 'Oi AI Platform · Tech League GDGOC IPB',
        formTitle: 'Sign in to Oi AI Dashboard',
        formSub: 'Use your Owner or Branch Admin account.',
        emailLabel: 'Account Email',
        emailPlaceholder: 'owner@oiai.test',
        emailRequired: 'Email is required.',
        emailInvalid: 'Please enter a valid email address.',
        pwdLabel: 'Password',
        pwdPlaceholder: 'Minimum 6 characters',
        pwdMin: 'Password must be at least 6 characters.',
        showPwd: 'Show password',
        hidePwd: 'Hide password',
        remember: 'Keep me signed in on this device',
        submit: 'Sign in to Oi AI',
        submitting: 'Verifying...',
        demoTitle: 'Quick Local Demo Access (password:',
        demoOwner: 'Owner (10 Branches)',
        demoAdmin: 'Palembang Admin',
    },
};

function LoginLanguageToggle({ lang, onChange, ariaLabel }) {
    return (
        <div
            role="group"
            aria-label={ariaLabel}
            className="inline-flex items-center gap-0.5 p-0.5 rounded-full bg-[#F1F5F9] border border-[#E2E8F0] shrink-0"
        >
            <Globe className="w-3.5 h-3.5 text-slate-400 ml-1.5 mr-0.5" aria-hidden="true" />
            {['id', 'en'].map((code) => {
                const active = lang === code;
                return (
                    <button
                        key={code}
                        type="button"
                        onClick={() => onChange(code)}
                        aria-pressed={active}
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold tracking-wide transition motion-reduce:transition-none cursor-pointer ${active
                            ? 'bg-[#121A26] text-white shadow-sm'
                            : 'text-slate-600 hover:text-[#121A26]'
                            }`}
                    >
                        {code.toUpperCase()}
                    </button>
                );
            })}
        </div>
    );
}

export default function Login({ demoHint = false }) {
    const [lang, setLang] = useState(readInitialLang);
    const [showPwd, setShowPwd] = useState(false);
    const [clientErrors, setClientErrors] = useState({});

    const copy = LOGIN_COPY[lang] || LOGIN_COPY.id;

    const handleLangChange = (next) => {
        setLang(next);
        try {
            window.localStorage.setItem('oi_lang', next);
        } catch {
            // ignore storage errors
        }
    };

    const { data, setData, post, processing, errors } = useForm({
        email: '',
        password: '',
        remember: false,
    });

    const handleSubmit = (e) => {
        e.preventDefault();
        const nextErrors = {};
        if (!data.email.trim()) {
            nextErrors.email = 'emailRequired';
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) {
            nextErrors.email = 'emailInvalid';
        }
        if (!data.password || data.password.length < 6) {
            nextErrors.password = 'pwdMin';
        }
        setClientErrors(nextErrors);
        if (Object.keys(nextErrors).length > 0) return;

        post('/login');
    };

    const fillDemo = (email) => {
        setData({ email, password: 'password123', remember: false });
        setClientErrors({});
    };

    const emailErr = (clientErrors.email ? copy[clientErrors.email] : null) || errors.email;
    const pwdErr = (clientErrors.password ? copy[clientErrors.password] : null) || errors.password;

    return (
        <>
            <Head title={copy.headTitle} />
            <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F4F6F9] overflow-x-clip">
                {/* Left Obsidian Navy Showcase with Animated Indonesia Network Map + Oi Bot */}
                <div className="hidden lg:flex lg:col-span-6 relative bg-[#121A26] text-white flex-col justify-between p-12 overflow-hidden">
                    <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
                        <WorldNetworkCanvas compact opacity={0.85} />
                    </div>
                    <div
                        className="absolute inset-0 bg-gradient-to-t from-[#121A26]/90 via-[#121A26]/40 to-[#121A26]/70 pointer-events-none"
                        aria-hidden="true"
                    />
                    <div className="relative z-10">
                        <BrandLogo />
                    </div>
                    <div className="relative z-10 max-w-md space-y-5">
                        <div className="flex items-center gap-4">
                            <img
                                src="/assets/mascot/oi-01-wave.svg"
                                alt={copy.mascotAlt}
                                width={104}
                                height={104}
                                className="w-[96px] h-[96px] drop-shadow-xl shrink-0 select-none"
                            />
                            <div className="rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 px-4 py-2.5 text-[13px] font-bold text-white shadow-lg">
                                {copy.greeting}
                                <div className="text-[11.5px] font-medium text-[#E89D2C] mt-0.5">
                                    {copy.greetingSub}
                                </div>
                            </div>
                        </div>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/10 text-[12px] font-semibold text-[#E89D2C]">
                            {copy.eyebrow}
                        </div>
                        <h1 className="text-[36px] font-extrabold leading-[1.12] tracking-tight">
                            {copy.heroPrefix} <span className="text-[#E89D2C]">{copy.heroHighlight}</span> {copy.heroSuffix}
                        </h1>
                        <p className="text-[14.5px] text-[#CBD5E1] leading-relaxed">
                            {copy.heroDesc}
                        </p>
                        <div className="grid grid-cols-1 gap-3 pt-2">
                            <div className="flex items-center gap-3 text-[13px] text-[#E2E8F0]">
                                <div className="w-8 h-8 rounded-lg bg-[#1E2E42] flex items-center justify-center text-[#E89D2C] shrink-0">
                                    <MessageSquareCode className="w-4 h-4" />
                                </div>
                                {copy.feature1}
                            </div>
                            <div className="flex items-center gap-3 text-[13px] text-[#E2E8F0]">
                                <div className="w-8 h-8 rounded-lg bg-[#1E2E42] flex items-center justify-center text-[#E89D2C] shrink-0">
                                    <ShieldCheck className="w-4 h-4" />
                                </div>
                                {copy.feature2}
                            </div>
                            <div className="flex items-center gap-3 text-[13px] text-[#E2E8F0]">
                                <div className="w-8 h-8 rounded-lg bg-[#1E2E42] flex items-center justify-center text-[#E89D2C] shrink-0">
                                    <PhoneCall className="w-4 h-4" />
                                </div>
                                {copy.feature3}
                            </div>
                        </div>
                    </div>
                    <div className="relative z-10 text-[12px] text-[#64748B]">
                        {copy.footer}
                    </div>
                </div>

                {/* Right Login Form */}
                <div className="lg:col-span-6 flex items-center justify-center p-4 sm:p-10">
                    <div className="w-full max-w-[420px] oi-card p-6 sm:p-8">
                        <div className="lg:hidden mb-6 p-3 rounded-xl bg-[#121A26]">
                            <BrandLogo />
                        </div>

                        <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <h2 className="text-[20px] sm:text-[22px] font-extrabold text-[#0F172A] tracking-tight">
                                    {copy.formTitle}
                                </h2>
                                <p className="text-[13.5px] text-slate-500 mt-1">
                                    {copy.formSub}
                                </p>
                            </div>
                            <LoginLanguageToggle
                                lang={lang}
                                onChange={handleLangChange}
                                ariaLabel={copy.langAria}
                            />
                        </div>

                        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
                            <div>
                                <label htmlFor="email" className="block text-[13px] font-semibold text-slate-700 mb-1.5">
                                    {copy.emailLabel}
                                </label>
                                <input
                                    id="email"
                                    type="email"
                                    autoComplete="email"
                                    value={data.email}
                                    onChange={(e) => setData('email', e.target.value)}
                                    aria-invalid={Boolean(emailErr)}
                                    aria-describedby={emailErr ? 'email-error' : undefined}
                                    placeholder={copy.emailPlaceholder}
                                    className={`w-full px-3.5 py-2.5 rounded-lg border bg-white focus:outline-none focus:ring-2 transition motion-reduce:transition-none ${emailErr
                                        ? 'border-red-500 focus:ring-red-200'
                                        : 'border-[#CBD5E1] focus:border-[#D98A1C] focus:ring-[#FDF3E3]'
                                        }`}
                                />
                                {emailErr && (
                                    <p id="email-error" className="mt-1.5 text-[12px] font-medium text-red-600">
                                        {emailErr}
                                    </p>
                                )}
                            </div>

                            <div>
                                <label htmlFor="password" className="block text-[13px] font-semibold text-slate-700 mb-1.5">
                                    {copy.pwdLabel}
                                </label>
                                <div className="relative">
                                    <input
                                        id="password"
                                        type={showPwd ? 'text' : 'password'}
                                        autoComplete="current-password"
                                        value={data.password}
                                        onChange={(e) => setData('password', e.target.value)}
                                        aria-invalid={Boolean(pwdErr)}
                                        aria-describedby={pwdErr ? 'password-error' : undefined}
                                        placeholder={copy.pwdPlaceholder}
                                        className={`w-full px-3.5 py-2.5 pr-11 rounded-lg border bg-white focus:outline-none focus:ring-2 transition motion-reduce:transition-none ${pwdErr
                                            ? 'border-red-500 focus:ring-red-200'
                                            : 'border-[#CBD5E1] focus:border-[#D98A1C] focus:ring-[#FDF3E3]'
                                            }`}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPwd((v) => !v)}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                                        aria-label={showPwd ? copy.hidePwd : copy.showPwd}
                                    >
                                        {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                    </button>
                                </div>
                                {pwdErr && (
                                    <p id="password-error" className="mt-1.5 text-[12px] font-medium text-red-600">
                                        {pwdErr}
                                    </p>
                                )}
                            </div>

                            <label className="flex items-center gap-2 text-[13px] text-slate-600 cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    checked={data.remember}
                                    onChange={(e) => setData('remember', e.target.checked)}
                                    className="rounded border-slate-300 text-[#D98A1C] focus:ring-[#D98A1C]"
                                />
                                {copy.remember}
                            </label>

                            <button
                                type="submit"
                                disabled={processing}
                                className="w-full py-3 oi-btn-primary text-[14px] cursor-pointer"
                            >
                                {processing ? copy.submitting : copy.submit}
                            </button>
                        </form>

                        {/* {demoHint && (
                            <div className="mt-6 pt-5 border-t border-[#E2E8F0]">
                                <div className="text-[11.5px] font-semibold text-slate-500 mb-2.5">
                                    {copy.demoTitle} <code>password123</code>)
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => fillDemo('owner@oiai.test')}
                                        className="px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#D98A1C] text-[12px] font-semibold text-[#121A26] cursor-pointer transition motion-reduce:transition-none"
                                    >
                                        {copy.demoOwner}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => fillDemo('admin.plm@oiai.test')}
                                        className="px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#D98A1C] text-[12px] font-semibold text-[#121A26] cursor-pointer transition motion-reduce:transition-none"
                                    >
                                        {copy.demoAdmin}
                                    </button>
                                </div>
                            </div>
                        )} */}
                    </div>
                </div>
            </div>
        </>
    );
}
