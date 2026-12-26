import { useEffect, useState } from 'react';
import {
    CheckCheck,
    MessageCircle,
    Mic,
    PhoneCall,
    PhoneOff,
    Sparkles,
    Volume2,
} from 'lucide-react';
import { formatRp } from '../lib/format';

const SCENES = [
    { id: 'halo', labelId: 'Sapaan', labelEn: 'Hello', durationMs: 3000 },
    { id: 'chat', labelId: 'Chat WA', labelEn: 'WA Chat', durationMs: 8200 },
    { id: 'call', labelId: 'Telepon AI', labelEn: 'Voice AI', durationMs: 5200 },
];

export default function HeroPhoneShowcase({
    products = [],
    branches = [],
    lang = 'id',
    onOpenChat,
}) {
    const [sceneIdx, setSceneIdx] = useState(0);
    const [chatStep, setChatStep] = useState(0);
    const [callSec, setCallSec] = useState(4);
    const [paused, setPaused] = useState(false);

    const sampleProduct = products[0] || { name: 'Bawang Merah', price: 35000, unit: 'kg' };
    const sampleProduct2 = products[1] || { name: 'Bawang Putih', price: 30000, unit: 'kg' };
    const sampleBranch = branches.find((b) => /palembang|jakarta|bekasi/i.test(b.city || b.name)) ||
        branches[0] || { name: 'Palembang Pusat', city: 'Palembang' };

    const chatMessages =
        lang === 'en'
            ? [
                  { side: 'right', text: `Hi Oi, is ${sampleProduct.name} in ${sampleBranch.city} ready?`, time: '14:20' },
                  {
                      side: 'left',
                      text: `Hi! Yes, ready at ${sampleBranch.name} — official price ${formatRp(sampleProduct.price)}/${sampleProduct.unit}.`,
                      time: '14:20',
                  },
                  { side: 'right', text: `Order 5 ${sampleProduct.unit} please, how much total?`, time: '14:21' },
                  {
                      side: 'left',
                      text: `Total is ${formatRp(sampleProduct.price * 5)}. Ready to create your QRIS checkout link?`,
                      time: '14:21',
                  },
                  { side: 'right', text: 'Yes please, go ahead!', time: '14:21' },
                  {
                      side: 'left',
                      isInvoice: true,
                      invoiceCode: 'OI-2026-08A',
                      total: formatRp(sampleProduct.price * 5),
                      text: 'Done! Tap the payment link above & your branch will prepare it right away.',
                      time: '14:21',
                  },
              ]
            : [
                  { side: 'right', text: `Halo Oi, ${sampleProduct.name} di ${sampleBranch.city} ready?`, time: '14:20' },
                  {
                      side: 'left',
                      text: `Halo Kak! Ready stok di ${sampleBranch.name}, harga resmi ${formatRp(sampleProduct.price)}/${sampleProduct.unit}.`,
                      time: '14:20',
                  },
                  { side: 'right', text: `Mau pesan 5 ${sampleProduct.unit} dong, total berapa?`, time: '14:21' },
                  {
                      side: 'left',
                      text: `Totalnya ${formatRp(sampleProduct.price * 5)} ya Kak. Langsung saya buatin link QRIS-nya?`,
                      time: '14:21',
                  },
                  { side: 'right', text: 'Oke gas buatin ya!', time: '14:21' },
                  {
                      side: 'left',
                      isInvoice: true,
                      invoiceCode: 'OI-2026-08A',
                      total: formatRp(sampleProduct.price * 5),
                      text: 'Siap Kak! Invoice & QRIS sudah jadi, cabang langsung proses pesananmu!',
                      time: '14:21',
                  },
              ];

    const activeScene = SCENES[sceneIdx] || SCENES[0];

    // Auto-advance scenes smoothly (unless hovered/paused or reduced-motion)
    useEffect(() => {
        if (paused) return undefined;
        const reduced =
            typeof window !== 'undefined' &&
            window.matchMedia &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (reduced) return undefined;

        const timer = window.setTimeout(() => {
            setSceneIdx((prev) => (prev + 1) % SCENES.length);
        }, activeScene.durationMs);

        return () => window.clearTimeout(timer);
    }, [sceneIdx, paused, activeScene.durationMs]);

    // Step-by-step kanan-kiri WhatsApp chat reveal when on 'chat' scene
    useEffect(() => {
        if (activeScene.id !== 'chat') {
            setChatStep(0);
            return undefined;
        }
        setChatStep(1);
        const timers = [
            window.setTimeout(() => setChatStep(2), 1150),
            window.setTimeout(() => setChatStep(3), 2450),
            window.setTimeout(() => setChatStep(4), 3750),
            window.setTimeout(() => setChatStep(5), 5000),
            window.setTimeout(() => setChatStep(6), 6200),
        ];
        return () => timers.forEach((t) => window.clearTimeout(t));
    }, [activeScene.id]);

    // Live call timer when on 'call' scene
    useEffect(() => {
        if (activeScene.id !== 'call') {
            setCallSec(4);
            return undefined;
        }
        const iv = window.setInterval(() => setCallSec((s) => s + 1), 1000);
        return () => window.clearInterval(iv);
    }, [activeScene.id]);

    const visibleMessages = chatMessages.slice(0, Math.max(1, chatStep));
    const showTyping = activeScene.id === 'chat' && (chatStep === 1 || chatStep === 3 || chatStep === 5);

    return (
        <div
            className="relative flex flex-col items-center select-none"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
        >
            {/* Ambient Spotlight Glow behind Phone */}
            <div
                className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[310px] h-[310px] sm:w-[370px] sm:h-[370px] rounded-full bg-gradient-to-tr from-[#F59E0B]/20 via-[#10B981]/18 to-[#38BDF8]/18 blur-3xl"
                aria-hidden="true"
            />

            {/* Floating Mascot Companion peeking beside top-left of phone (Desktop & Tablet) */}
            <div className="hidden sm:flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-[#0F1826]/92 backdrop-blur-md border border-[#FCD34D]/35 shadow-xl absolute -left-2 xl:-left-8 top-10 z-20 oi-float">
                <img
                    src="/assets/mascot/oi-59-landing-phone-helper.svg"
                    alt="Maskot HP Oi AI"
                    width={42}
                    height={42}
                    className="w-10 h-10 object-contain shrink-0"
                />
                <div className="leading-tight pr-1">
                    <div className="text-[11px] font-extrabold text-[#FCD34D]">
                        {lang === 'en' ? 'Oi Phone Helper' : 'Asisten HP Oi'}
                    </div>
                    <div className="text-[10px] font-medium text-[#CBD5E1]">
                        {lang === 'en' ? 'Chat & Call 24/7' : 'Chat & Telepon 24/7'}
                    </div>
                </div>
            </div>

            {/* Floating Live Stock Chip on right side (Desktop) */}
            <div className="hidden xl:flex items-center gap-2 px-3 py-2 rounded-2xl bg-[#0F1826]/92 backdrop-blur-md border border-[#10B981]/35 shadow-xl absolute -right-7 bottom-24 z-20 oi-mascot-perch">
                <span className="w-2.5 h-2.5 rounded-full bg-[#10B981] oi-pulse-dot" />
                <div className="leading-tight">
                    <div className="text-[11px] font-extrabold text-white">
                        {branches.length || 11} {lang === 'en' ? 'Branches Live' : 'Cabang Aktif'}
                    </div>
                    <div className="text-[10px] text-[#6EE7B7]">
                        {lang === 'en' ? 'Instant WA reply' : 'Balas WA < 2 detik'}
                    </div>
                </div>
            </div>

            {/* REALISTIC TITANIUM SMARTPHONE FRAME */}
            <div className="relative z-10 w-full max-w-[348px] rounded-[40px] p-[9px] bg-gradient-to-b from-[#334155] via-[#1E293B] to-[#0F172A] shadow-[0_28px_70px_-14px_rgba(0,0,0,0.68)] border border-white/18">
                {/* Inner Phone Screen */}
                <div className="relative rounded-[32px] overflow-hidden bg-[#0B141A] border border-white/10 h-[500px] sm:h-[520px] flex flex-col">
                    {/* Top Phone Status Bar & Dynamic Notch */}
                    <div className="relative px-5 pt-2.5 pb-2 bg-[#0F1B24] flex items-center justify-between text-[10.5px] font-bold text-slate-300 shrink-0">
                        <span className="tabular-nums">14:21</span>
                        <div className="w-20 h-4 rounded-full bg-black/90 border border-white/10 flex items-center justify-end pr-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                        </div>
                        <span className="text-[#34D399]">5G · 98%</span>
                    </div>

                    {/* SCENE 1: HALO! ANIMATED MASCOT GREETING */}
                    {activeScene.id === 'halo' && (
                        <div
                            key="scene-halo"
                            className="oi-enter flex-1 relative flex flex-col items-center justify-between px-5 py-6 text-center bg-gradient-to-b from-[#112031] via-[#0F1A28] to-[#0B141A]"
                        >
                            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F59E0B]/20 border border-[#F59E0B]/40 text-[#FCD34D] text-[11px] font-extrabold">
                                <Sparkles className="w-3.5 h-3.5" />
                                {lang === 'en' ? 'Welcome to Oi Toko!' : 'Selamat Datang di Oi Toko!'}
                            </div>

                            <div className="relative flex flex-col items-center">
                                {/* Animated Speech Bubble "Halo!" */}
                                <div className="oi-speech-pop mb-3 px-4 py-2 rounded-2xl rounded-bl-sm bg-white text-[#121A26] shadow-xl border-2 border-[#FCD34D]">
                                    <div className="text-[16px] font-extrabold tracking-tight">
                                        {lang === 'en' ? 'Hello Shopper! 👋' : 'Halo Pembeli! 👋'}
                                    </div>
                                    <div className="text-[11px] font-semibold text-slate-500">
                                        {lang === 'en'
                                            ? 'Let me help you shop via WhatsApp!'
                                            : 'Yuk belanja cepat lewat WhatsApp Oi!'}
                                    </div>
                                </div>

                                <div className="relative w-36 h-36 rounded-full bg-gradient-to-br from-[#FEF3C7]/25 via-[#F59E0B]/20 to-[#10B981]/20 border border-[#FCD34D]/40 flex items-center justify-center">
                                    <span
                                        className="oi-ripple-burst absolute inset-0 rounded-full border-2 border-[#FCD34D]/60"
                                        aria-hidden="true"
                                    />
                                    <img
                                        src="/assets/mascot/oi-01-wave.svg"
                                        alt="Oi Bot Melambai Halo"
                                        width={126}
                                        height={126}
                                        className="w-32 h-32 object-contain relative z-10"
                                    />
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={() => setSceneIdx(1)}
                                className="w-full py-2.5 px-4 rounded-2xl bg-gradient-to-r from-[#10B981] to-[#059669] text-white text-[12.5px] font-extrabold shadow-lg shadow-[#10B981]/30 flex items-center justify-center gap-2 cursor-pointer"
                            >
                                <MessageCircle className="w-4 h-4" />
                                {lang === 'en' ? 'Opening WhatsApp Chat...' : 'Membuka Chat WhatsApp Oi...'}
                            </button>
                        </div>
                    )}

                    {/* SCENE 2: LIVE WHATSAPP CHAT (KANAN - KIRI - KANAN - KIRI) */}
                    {activeScene.id === 'chat' && (
                        <div key="scene-chat" className="oi-enter flex-1 flex flex-col min-h-0 bg-[#0B141A]">
                            {/* Authentic WhatsApp Header */}
                            <div className="px-3.5 py-2.5 bg-[#1F2C34] border-b border-white/[0.06] flex items-center justify-between gap-2 shrink-0">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-9 h-9 rounded-full bg-[#FEF3C7] p-0.5 border border-[#10B981] flex items-center justify-center shrink-0">
                                        <img
                                            src="/assets/mascot/oi-16-cs-avatar.svg"
                                            alt="Oi WhatsApp"
                                            width={32}
                                            height={32}
                                            className="w-8 h-8 object-contain"
                                        />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="text-[13px] font-extrabold text-white truncate">
                                            Oi Toko AI
                                        </div>
                                        <div className="text-[10.5px] font-semibold text-[#34D399] flex items-center gap-1">
                                            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                                            {showTyping
                                                ? lang === 'en'
                                                    ? 'typing...'
                                                    : 'sedang mengetik...'
                                                : 'Online · WhatsApp Resmi'}
                                        </div>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setSceneIdx(2)}
                                    title={lang === 'en' ? 'Switch to Voice Call' : 'Lihat simulasi Telepon AI'}
                                    className="w-8 h-8 rounded-full bg-[#10B981]/20 hover:bg-[#10B981]/30 text-[#34D399] flex items-center justify-center shrink-0 cursor-pointer"
                                >
                                    <PhoneCall className="w-4 h-4" />
                                </button>
                            </div>

                            {/* Chat Stream (Kanan-Kiri animated!) */}
                            <div className="flex-1 px-3 py-3 space-y-2 overflow-hidden flex flex-col justify-end">
                                {visibleMessages.map((msg, idx) => (
                                    <div
                                        key={idx}
                                        className={`oi-wa-pop flex ${msg.side === 'right' ? 'justify-end' : 'justify-start'}`}
                                    >
                                        <div
                                            className={`max-w-[85%] rounded-2xl px-3 py-2 text-[11.5px] leading-snug shadow-sm ${
                                                msg.side === 'right'
                                                    ? 'bg-[#005C4B] text-[#E9EDEF] rounded-tr-xs'
                                                    : 'bg-[#1F2C34] text-[#E9EDEF] border border-white/[0.06] rounded-tl-xs'
                                            }`}
                                        >
                                            {msg.isInvoice && (
                                                <div className="mb-1.5 p-2 rounded-xl bg-[#0F1B24] border border-[#10B981]/35 flex items-center justify-between gap-2">
                                                    <div>
                                                        <div className="text-[10px] font-bold text-[#34D399]">
                                                            #{msg.invoiceCode} · QRIS
                                                        </div>
                                                        <div className="text-[12px] font-extrabold text-[#FCD34D] tabular-nums">
                                                            {msg.total}
                                                        </div>
                                                    </div>
                                                    <span className="px-2 py-0.5 rounded-md bg-[#10B981] text-[#062E22] text-[9.5px] font-extrabold">
                                                        BAYAR
                                                    </span>
                                                </div>
                                            )}
                                            <div>{msg.text}</div>
                                            <div className="mt-0.5 flex items-center justify-end gap-1 text-[9.5px] text-white/55 tabular-nums">
                                                <span>{msg.time}</span>
                                                {msg.side === 'right' && (
                                                    <CheckCheck className="w-3 h-3 text-[#53BDEB]" />
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                ))}

                                {showTyping && (
                                    <div className="oi-wa-pop flex justify-start">
                                        <div className="px-3 py-2 rounded-2xl rounded-tl-xs bg-[#1F2C34] border border-white/[0.06] inline-flex items-center gap-1">
                                            <span className="w-1.5 h-1.5 rounded-full bg-[#34D399] animate-bounce" />
                                            <span
                                                className="w-1.5 h-1.5 rounded-full bg-[#34D399] animate-bounce"
                                                style={{ animationDelay: '140ms' }}
                                            />
                                            <span
                                                className="w-1.5 h-1.5 rounded-full bg-[#34D399] animate-bounce"
                                                style={{ animationDelay: '280ms' }}
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Fake WhatsApp Bottom Input Bar (clicks open real chat!) */}
                            <button
                                type="button"
                                onClick={() => onOpenChat && onOpenChat()}
                                className="px-3 py-2 bg-[#1F2C34] border-t border-white/[0.06] flex items-center gap-2 shrink-0 cursor-pointer hover:bg-[#24343E] transition"
                            >
                                <div className="flex-1 text-left px-3 py-1.5 rounded-full bg-[#2A3942] text-[11px] text-[#8696A0]">
                                    {lang === 'en' ? 'Tap to try live chat...' : 'Ketuk untuk coba chat asli...'}
                                </div>
                                <span className="w-7 h-7 rounded-full bg-[#10B981] text-[#062E22] flex items-center justify-center shrink-0">
                                    <MessageCircle className="w-3.5 h-3.5" />
                                </span>
                            </button>
                        </div>
                    )}

                    {/* SCENE 3: LIVE WHATSAPP VOICE CALL AI */}
                    {activeScene.id === 'call' && (
                        <div
                            key="scene-call"
                            className="oi-enter flex-1 flex flex-col items-center justify-between px-5 py-5 text-center bg-gradient-to-b from-[#0E2428] via-[#101D2B] to-[#0B141A]"
                        >
                            <div>
                                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#10B981]/20 border border-[#10B981]/35 text-[#6EE7B7] text-[10.5px] font-bold">
                                    <PhoneCall className="w-3 h-3" />
                                    {lang === 'en' ? 'WhatsApp Voice AI Active' : 'Telepon Suara AI Aktif'}
                                </div>
                                <div className="mt-2 text-[17px] font-extrabold text-white">Oi Toko AI</div>
                                <div className="text-[12px] font-bold text-[#34D399] tabular-nums">
                                    00:{String(callSec).padStart(2, '0')} · HD Audio
                                </div>
                            </div>

                            {/* Center Mascot with pulsing voice halo & equalizer */}
                            <div className="flex flex-col items-center">
                                <div className="relative w-28 h-28 rounded-full bg-gradient-to-br from-[#FEF3C7]/25 to-[#10B981]/25 border-2 border-[#34D399]/60 flex items-center justify-center">
                                    <span
                                        className="oi-ripple-burst absolute inset-0 rounded-full border-2 border-[#10B981]"
                                        aria-hidden="true"
                                    />
                                    <img
                                        src="/assets/mascot/oi-02-call.svg"
                                        alt="Oi AI Menjawab Telepon"
                                        width={96}
                                        height={96}
                                        className="w-24 h-24 object-contain relative z-10"
                                    />
                                </div>

                                {/* Voice Equalizer Bars */}
                                <div className="mt-3 flex items-center justify-center gap-1 h-6" aria-hidden="true">
                                    {[0, 140, 280, 90, 220, 340, 120].map((d, idx) => (
                                        <span
                                            key={idx}
                                            className="oi-wave-bar w-1 h-5 rounded-full bg-gradient-to-t from-[#10B981] to-[#FCD34D]"
                                            style={{ animationDelay: `${d}ms` }}
                                        />
                                    ))}
                                </div>

                                {/* Live Voice Transcript Bubble */}
                                <div className="mt-3 p-2.5 rounded-2xl bg-white/[0.08] border border-white/12 text-left text-[11px] text-[#E2E8F0] space-y-1 max-w-[270px]">
                                    <div className="text-[#FCD34D] font-bold">
                                        {lang === 'en'
                                            ? `"Hi Oi, how much is ${sampleProduct2.name}?"`
                                            : `"Halo Oi, ${sampleProduct2.name} sekilo berapa?"`}
                                    </div>
                                    <div className="text-[#A7F3D0]">
                                        {lang === 'en'
                                            ? `"Ready! ${formatRp(sampleProduct2.price)}/${sampleProduct2.unit}, want me to send the link?"`
                                            : `"Ready Kak! ${formatRp(sampleProduct2.price)}/${sampleProduct2.unit}, langsung kirim link bayar ya?"`}
                                    </div>
                                </div>
                            </div>

                            {/* Call Controls */}
                            <div className="w-full flex items-center justify-center gap-5 pt-1">
                                <span className="w-10 h-10 rounded-full bg-white/10 text-white flex items-center justify-center">
                                    <Volume2 className="w-4.5 h-4.5" />
                                </span>
                                <span className="w-10 h-10 rounded-full bg-white/10 text-white flex items-center justify-center">
                                    <Mic className="w-4.5 h-4.5" />
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setSceneIdx(0)}
                                    title={lang === 'en' ? 'Replay animation' : 'Ulangi dari Halo'}
                                    className="w-11 h-11 rounded-full bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center shadow-lg cursor-pointer"
                                >
                                    <PhoneOff className="w-4.5 h-4.5" />
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Interactive Scene Switcher Pills below Phone */}
            <div className="relative z-20 mt-4 inline-flex items-center gap-1.5 p-1.5 rounded-2xl bg-[#0F1826]/90 border border-white/12 shadow-lg">
                {SCENES.map((sc, idx) => {
                    const isAct = sceneIdx === idx;
                    return (
                        <button
                            key={sc.id}
                            type="button"
                            onClick={() => setSceneIdx(idx)}
                            className={`px-3 py-1.5 rounded-xl text-[11.5px] font-bold transition cursor-pointer ${
                                isAct
                                    ? 'bg-[#F59E0B] text-[#121A26] shadow-xs'
                                    : 'text-[#CBD5E1] hover:text-white hover:bg-white/[0.08]'
                            }`}
                        >
                            {lang === 'en' ? sc.labelEn : sc.labelId}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
