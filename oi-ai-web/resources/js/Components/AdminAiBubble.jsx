import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import {
    X,
    Send,
    RefreshCw,
    Sparkles,
    AlertCircle,
    ExternalLink,
    History,
    Bot,
    Headphones,
} from 'lucide-react';

/**
 * Render inline aman (**tebal**, *miring*, `kode`, dan link http/https) tanpa dangerouslySetInnerHTML.
 */
function renderSafeInline(text) {
    const tokens = String(text || '').split(/(https?:\/\/[^\s)]+|\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
    return tokens.map((part, idx) => {
        if (/^https?:\/\//i.test(part)) {
            return (
                <a
                    key={idx}
                    href={part}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 font-semibold text-[#B87110] underline decoration-[#D98A1C]/50 hover:text-[#121A26] break-all"
                >
                    <span>{part}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
            );
        }
        if (part.startsWith('**') && part.endsWith('**')) {
            return (
                <strong key={idx} className="font-semibold text-[#0F172A]">
                    {part.slice(2, -2)}
                </strong>
            );
        }
        if (part.startsWith('`') && part.endsWith('`')) {
            return (
                <code
                    key={idx}
                    className="px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#1E2E42] font-mono text-[12px]"
                >
                    {part.slice(1, -1)}
                </code>
            );
        }
        if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
            return (
                <em key={idx} className="italic">
                    {part.slice(1, -1)}
                </em>
            );
        }
        return <span key={idx}>{part}</span>;
    });
}

/**
 * Render blok aman pesan AI: daftar bullet `- / • / *` menjadi poin rapi dengan titik amber.
 */
function renderSafeMessageContent(text) {
    const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
    const blocks = [];
    let currentList = [];

    const flushList = () => {
        if (currentList.length === 0) return;
        blocks.push({ type: 'list', items: currentList });
        currentList = [];
    };

    for (const rawLine of lines) {
        const bulletMatch = rawLine.match(/^\s*[-•*]\s+(.+)$/);
        if (bulletMatch) {
            currentList.push(bulletMatch[1]);
        } else {
            flushList();
            blocks.push({ type: 'line', content: rawLine });
        }
    }
    flushList();

    return (
        <div className="space-y-1.5">
            {blocks.map((block, i) => {
                if (block.type === 'list') {
                    return (
                        <ul key={i} className="space-y-1 my-1">
                            {block.items.map((item, j) => (
                                <li key={j} className="flex items-start gap-2">
                                    <span
                                        aria-hidden="true"
                                        className="mt-2 w-1.5 h-1.5 rounded-full bg-[#D98A1C] shrink-0"
                                    />
                                    <span className="flex-1 min-w-0">{renderSafeInline(item)}</span>
                                </li>
                            ))}
                        </ul>
                    );
                }
                if (!block.content.trim()) {
                    return <div key={i} className="h-1" />;
                }
                return <p key={i} className="leading-relaxed">{renderSafeInline(block.content)}</p>;
            })}
        </div>
    );
}

function ChatHistorySkeleton() {
    return (
        <div className="space-y-3.5 py-2" aria-label="Memuat riwayat percakapan">
            <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-full oi-skeleton shrink-0" />
                <div className="space-y-2 flex-1 max-w-[78%]">
                    <div className="h-4 w-3/4 rounded-lg oi-skeleton" />
                    <div className="h-4 w-1/2 rounded-lg oi-skeleton" />
                </div>
            </div>
            <div className="flex justify-end">
                <div className="h-9 w-48 rounded-2xl oi-skeleton" />
            </div>
            <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-full oi-skeleton shrink-0" />
                <div className="space-y-2 flex-1 max-w-[72%]">
                    <div className="h-4 w-full rounded-lg oi-skeleton" />
                    <div className="h-4 w-2/3 rounded-lg oi-skeleton" />
                </div>
            </div>
        </div>
    );
}

const OWNER_PROMPTS = [
    'Ringkasan bisnis hari ini',
    'Cek pembayaran belum lunas',
    'Stok menipis sekarang',
    'Prediksi penjualan Palembang',
];

const ADMIN_PROMPTS = [
    'Cek stok cabang saya',
    'Pesanan menunggu cabang saya',
    'Mutasi stok 7 hari terakhir',
];

const CHAT_CACHE_PREFIX = 'oi_cs_chat_v2_';
const MASCOT_PRELOAD_URLS = [
    '/assets/mascot/oi-15-cs-water-hero.svg',
    '/assets/mascot/oi-16-cs-avatar.svg',
    '/assets/mascot/oi-17-cs-launcher.svg',
];

function readLocalChatCache(cacheKey) {
    if (typeof window === 'undefined' || !cacheKey) return null;
    try {
        const raw = window.localStorage.getItem(cacheKey);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || !Array.isArray(parsed.messages)) return null;
        return parsed;
    } catch {
        return null;
    }
}

function writeLocalChatCache(cacheKey, messages, aiMeta) {
    if (typeof window === 'undefined' || !cacheKey) return;
    try {
        const trimmed = Array.isArray(messages) ? messages.slice(-40) : [];
        window.localStorage.setItem(
            cacheKey,
            JSON.stringify({
                messages: trimmed,
                aiMeta,
                savedAt: Date.now(),
            })
        );
    } catch {
        // Abaikan jika private browsing / quota penuh
    }
}

/**
 * Floating DeepSeek CS AI Chat Bubble untuk seluruh halaman Panel Admin.
 * Menggunakan localStorage (0ms instant open) + Laravel Cache (Redis-ready) di server.
 */
export default function AdminAiBubble({ user, branding }) {
    const cacheKey = `${CHAT_CACHE_PREFIX}${user?.id || 'guest'}`;
    const initialCache = readLocalChatCache(cacheKey);

    // stage: 'closed' | 'flying' | 'open' | 'closing'
    const [stage, setStage] = useState('closed');
    const [originOffset, setOriginOffset] = useState({ dx: '38vw', dy: '38vh' });
    const [messages, setMessages] = useState(() => initialCache?.messages ?? []);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [historySyncing, setHistorySyncing] = useState(false);
    const [historyError, setHistoryError] = useState('');
    const [aiMeta, setAiMeta] = useState(
        () => initialCache?.aiMeta ?? { configured: true, model: 'deepseek-chat' }
    );
    const [input, setInput] = useState('');
    const [sending, setSending] = useState(false);
    const [sendError, setSendError] = useState('');

    const launcherRef = useRef(null);
    const bottomRef = useRef(null);
    const inputRef = useRef(null);
    const timersRef = useRef([]);
    const hasSyncedRef = useRef(false);
    const messagesRef = useRef(messages);
    const aiMetaRef = useRef(aiMeta);

    messagesRef.current = messages;
    aiMetaRef.current = aiMeta;

    const isOwner = user?.role === 'owner';
    const appName = branding?.app_name || 'Oi AI';
    const quickPrompts = isOwner ? OWNER_PROMPTS : ADMIN_PROMPTS;
    const firstName = (user?.name || 'Bos').split(' ')[0];

    const clearTimers = () => {
        timersRef.current.forEach((t) => clearTimeout(t));
        timersRef.current = [];
    };

    useEffect(() => () => clearTimers(), []);

    // Preload 3 maskot CS AI sekali saat mount agar klik pertama 0ms tanpa kedip putih!
    useEffect(() => {
        if (typeof window === 'undefined') return;
        MASCOT_PRELOAD_URLS.forEach((src) => {
            const img = new window.Image();
            img.src = src;
        });
    }, []);

    // Sinkronkan ulang jika user berganti
    useEffect(() => {
        const cached = readLocalChatCache(cacheKey);
        if (cached) {
            setMessages(cached.messages);
            if (cached.aiMeta) setAiMeta(cached.aiMeta);
        }
        hasSyncedRef.current = false;
    }, [cacheKey]);

    const measureOffsetFromCenter = useCallback(() => {
        if (!launcherRef.current || typeof window === 'undefined') {
            return { dx: '38vw', dy: '38vh' };
        }
        const rect = launcherRef.current.getBoundingClientRect();
        const cx = window.innerWidth / 2;
        const cy = window.innerHeight / 2;
        const bx = rect.left + rect.width / 2;
        const by = rect.top + rect.height / 2;
        return {
            dx: `${Math.round(bx - cx)}px`,
            dy: `${Math.round(by - cy)}px`,
        };
    }, []);

    const fetchHistory = useCallback(
        async ({ force = false, silent = false } = {}) => {
            if (hasSyncedRef.current && !force) return;
            const hasLocal = messagesRef.current.length > 0;
            if (!silent && !hasLocal) {
                setHistoryLoading(true);
            } else {
                setHistorySyncing(true);
            }
            setHistoryError('');
            try {
                const { data } = await axios.get(force ? '/assistant/history?fresh=1' : '/assistant/history');
                const nextMessages = Array.isArray(data.messages) ? data.messages : [];
                const nextMeta = {
                    configured: Boolean(data.ai_configured),
                    model: data.model || 'deepseek-chat',
                };
                setMessages(nextMessages);
                setAiMeta(nextMeta);
                writeLocalChatCache(cacheKey, nextMessages, nextMeta);
                hasSyncedRef.current = true;
            } catch {
                if (!hasLocal) {
                    setHistoryError('Riwayat chat gagal dimuat. Periksa koneksi lalu coba lagi.');
                }
            } finally {
                setHistoryLoading(false);
                setHistorySyncing(false);
            }
        },
        [cacheKey]
    );

    const openBubble = () => {
        if (stage !== 'closed') return;
        clearTimers();
        setOriginOffset(measureOffsetFromCenter());
        setSendError('');
        // Tampilkan cache localStorage 0ms + sinkron senyap di belakang layar
        fetchHistory({ force: false, silent: messagesRef.current.length > 0 });

        const reduced =
            typeof window !== 'undefined' &&
            window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

        if (reduced) {
            setStage('open');
            return;
        }

        setStage('flying');
        const t = setTimeout(() => {
            setStage('open');
        }, 760);
        timersRef.current.push(t);
    };

    const closeBubble = useCallback(() => {
        if (stage === 'closed' || stage === 'closing') return;
        clearTimers();
        setOriginOffset(measureOffsetFromCenter());

        const reduced =
            typeof window !== 'undefined' &&
            window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

        if (reduced) {
            setStage('closed');
            return;
        }

        setStage('closing');
        const t = setTimeout(() => {
            setStage('closed');
        }, 280);
        timersRef.current.push(t);
    }, [stage, measureOffsetFromCenter]);

    useEffect(() => {
        if (stage !== 'open') return;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') closeBubble();
        };
        window.addEventListener('keydown', onKeyDown);
        const focusTimer = setTimeout(() => inputRef.current?.focus(), 140);
        return () => {
            window.removeEventListener('keydown', onKeyDown);
            clearTimeout(focusTimer);
        };
    }, [stage, closeBubble]);

    useEffect(() => {
        if (stage === 'open') {
            bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
        }
    }, [messages, sending, stage]);

    const sendMessage = async (rawText) => {
        const text = String(rawText ?? input).trim();
        if (!text || sending) return;

        setSendError('');
        setInput('');
        const tempId = `tmp-${Date.now()}`;
        const timeNow = `${new Date().toLocaleTimeString('id-ID', {
            timeZone: 'Asia/Jakarta',
            hour: '2-digit',
            minute: '2-digit',
        })} WIB`;

        const optimisticMsg = {
            id: tempId,
            role: 'user',
            text,
            created_at: timeNow,
            date_label: 'Hari ini',
        };
        setMessages((prev) => {
            const next = [...prev, optimisticMsg];
            writeLocalChatCache(cacheKey, next, aiMetaRef.current);
            return next;
        });
        setSending(true);

        try {
            const { data } = await axios.post('/assistant/chat', { text });
            const botMsg = {
                id: `bot-${Date.now()}`,
                role: 'bot',
                text: data.reply_text || 'Permintaan sudah diproses.',
                latency_ms: data.latency_ms,
                mode: data.mode,
                created_at: data.created_at || timeNow,
                date_label: 'Hari ini',
            };
            setMessages((prev) => {
                const next = [...prev, botMsg];
                writeLocalChatCache(cacheKey, next, aiMetaRef.current);
                return next;
            });
        } catch (err) {
            const msg =
                err?.response?.data?.message ||
                'Gagal terhubung ke DeepSeek AI. Coba kirim ulang sebentar lagi.';
            setSendError(msg);
        } finally {
            setSending(false);
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        sendMessage();
    };

    const cssVars = {
        '--oi-dx': originOffset.dx,
        '--oi-dy': originOffset.dy,
    };

    return (
        <>
            {/* Floating Launcher Bubble (Kanan Bawah — mengambang rapi di atas bottom nav mobile) */}
            <div className="fixed bottom-[94px] right-4 lg:bottom-6 lg:right-6 z-40">
                <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute -inset-1.5 rounded-full bg-gradient-to-tr from-[#38BDF8]/45 via-[#FBBF24]/50 to-[#10B981]/45 blur-sm ${
                        stage === 'closed' ? 'oi-bubble-halo' : 'opacity-0'
                    }`}
                />
                <button
                    ref={launcherRef}
                    type="button"
                    onClick={openBubble}
                    aria-label={`Buka CS AI ${appName}`}
                    className={`relative group flex items-center gap-2.5 pl-1.5 pr-4 py-1.5 rounded-full bg-gradient-to-r from-[#121A26] via-[#18263A] to-[#1E2E42] hover:brightness-110 text-white shadow-[0_14px_34px_rgba(18,26,38,0.36)] border border-white/15 transition-all duration-200 hover:-translate-y-0.5 active:scale-95 cursor-pointer ${
                        stage !== 'closed' ? 'opacity-0 scale-75 pointer-events-none' : 'opacity-100 scale-100'
                    }`}
                >
                    <span className="relative w-12 h-12 rounded-full bg-[#FFFBEB] ring-2 ring-[#E89D2C]/80 flex items-center justify-center overflow-hidden shrink-0 shadow-md">
                        <img
                            src="/assets/mascot/oi-17-cs-launcher.svg"
                            alt=""
                            width={48}
                            height={48}
                            className="w-full h-full object-cover select-none transition-transform duration-200 group-hover:scale-105"
                        />
                        <span className="oi-pulse-dot absolute bottom-0 right-0 w-3 h-3 rounded-full bg-[#10B981] ring-2 ring-[#121A26]" />
                    </span>
                    <span className="text-left leading-tight hidden sm:block">
                        <span className="block text-[13px] font-extrabold tracking-tight text-white">
                            Tanya CS {appName}
                        </span>
                        <span className="flex items-center gap-1 text-[10.5px] font-semibold text-[#FCD34D]">
                            <Headphones className="w-3 h-3 text-[#38BDF8]" />
                            Siap Bantu 24/7
                        </span>
                    </span>
                    <span className="text-[12.5px] font-extrabold sm:hidden">
                        CS AI
                    </span>
                </button>
            </div>

            {/* Overlay Stage: Flying -> Greeting -> Open -> Closing */}
            {stage !== 'closed' && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
                    style={cssVars}
                >
                    {/* Backdrop blur */}
                    <div
                        className={`fixed inset-0 bg-[#0B1220]/55 backdrop-blur-sm transition-opacity duration-300 ${
                            stage === 'closing' ? 'opacity-0' : 'oi-backdrop-in'
                        }`}
                        onClick={closeBubble}
                        aria-hidden="true"
                    />

                    {/* Stage 2: Flying CS AI Water-Walk Mascot Hero (Kanan Bawah -> Tengah -> Sapa!) */}
                    {(stage === 'flying' || stage === 'closing') && (
                        <div
                            className={`relative z-10 flex flex-col items-center justify-center pointer-events-none ${
                                stage === 'flying' ? 'oi-fly-to-center' : 'oi-fly-back'
                            }`}
                        >
                            <div className="relative flex items-center justify-center">
                                {stage === 'flying' && (
                                    <>
                                        <span className="oi-ripple-burst absolute w-40 h-40 rounded-full border-2 border-[#38BDF8]/80" />
                                        <span
                                            className="oi-ripple-burst absolute w-40 h-40 rounded-full border-2 border-[#FBBF24]/75"
                                            style={{ animationDelay: '0.18s' }}
                                        />
                                        <span
                                            className="oi-ripple-burst absolute w-40 h-40 rounded-full border-2 border-[#10B981]/65"
                                            style={{ animationDelay: '0.36s' }}
                                        />
                                    </>
                                )}
                                <div className="w-40 h-40 sm:w-44 sm:h-44 rounded-full bg-gradient-to-b from-[#FFFBEB] via-[#E0F2FE] to-[#BAE6FD] ring-4 ring-[#E89D2C]/80 shadow-[0_26px_70px_rgba(14,165,233,0.38)] flex items-center justify-center p-1.5">
                                    <img
                                        src="/assets/mascot/oi-15-cs-water-hero.svg"
                                        alt="Oi CS AI berjalan di atas air sambil melambai"
                                        width={164}
                                        height={164}
                                        className="w-full h-full object-contain"
                                    />
                                </div>
                            </div>
                            {stage === 'flying' && (
                                <div className="oi-greeting-pill mt-4 px-4 py-1.5 rounded-full bg-[#121A26]/95 border border-[#38BDF8]/40 text-[12.5px] font-bold text-white shadow-xl flex items-center gap-2">
                                    <Sparkles className="w-3.5 h-3.5 text-[#FCD34D]" />
                                    <span>Halo, {firstName}! CS {appName} siap membantu</span>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Stage 3: Centered Morphing Chat Window + Persistent History */}
                    {stage === 'open' && (
                        <section
                            role="dialog"
                            aria-modal="true"
                            aria-label={`CS AI ${appName}`}
                            className="oi-chat-morph relative z-10 w-full max-w-[680px] h-[min(85dvh,660px)] flex flex-col rounded-3xl bg-white border border-[#E2E8F0] shadow-[0_32px_90px_rgba(11,18,32,0.44)] overflow-hidden"
                        >
                            {/* Header with Luminous Floating CS AI Mascot (Zero Box Clip!) */}
                            <header className="relative px-4 sm:px-5 pt-3.5 pb-4 bg-gradient-to-r from-[#0F172A] via-[#15253B] to-[#0E3A4A] text-white shrink-0 overflow-hidden">
                                <div
                                    aria-hidden="true"
                                    className="pointer-events-none absolute -right-8 -top-10 w-44 h-44 rounded-full bg-[#38BDF8]/20 blur-2xl"
                                />
                                <div
                                    aria-hidden="true"
                                    className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-gradient-to-r from-[#0EA5E9] via-[#10B981] to-[#FBBF24]"
                                />
                                <div className="relative flex items-center justify-between gap-3">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gradient-to-b from-[#FFFBEB] via-[#E0F2FE] to-[#BAE6FD] ring-2 ring-[#E89D2C]/80 shadow-[0_8px_22px_rgba(56,189,248,0.28)] flex items-center justify-center shrink-0">
                                            <img
                                                src="/assets/mascot/oi-15-cs-water-hero.svg"
                                                alt="Maskot Oi CS AI"
                                                width={60}
                                                height={60}
                                                className="w-[56px] h-[56px] sm:w-[62px] sm:h-[62px] object-contain"
                                            />
                                            <span className="oi-pulse-dot absolute bottom-0 right-0.5 w-3 h-3 rounded-full bg-[#10B981] ring-2 ring-[#0F172A]" />
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <h2 className="text-[15.5px] sm:text-[17.5px] font-extrabold tracking-tight truncate">
                                                    CS {appName}
                                                </h2>
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#10B981]/20 border border-[#10B981]/40 text-[#6EE7B7] text-[10.5px] font-bold">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] oi-pulse-dot" />
                                                    {aiMeta.configured ? aiMeta.model : 'Mode Demo'}
                                                </span>
                                            </div>
                                            <p className="text-[11.5px] text-[#CBD5E1]/90 truncate mt-0.5">
                                                {isOwner
                                                    ? 'Asisten Pemilik · Semua cabang, bayar, stok & prediksi'
                                                    : `Asisten Admin · ${user?.branch?.name || 'Cabang Anda'}`}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                        <button
                                            type="button"
                                            onClick={() => fetchHistory({ force: true, silent: false })}
                                            disabled={historyLoading || historySyncing}
                                            title="Muat ulang riwayat"
                                            aria-label="Muat ulang riwayat chat"
                                            className="p-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.18] text-[#E2E8F0] hover:text-white transition cursor-pointer disabled:opacity-50"
                                        >
                                            <RefreshCw className={`w-4 h-4 ${historyLoading || historySyncing ? 'animate-spin' : ''}`} />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={closeBubble}
                                            title="Tutup (Esc)"
                                            aria-label="Tutup jendela chat AI"
                                            className="p-2 rounded-xl bg-white/[0.08] hover:bg-[#E89D2C]/25 text-[#E2E8F0] hover:text-[#FCD34D] transition cursor-pointer"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                            </header>

                            {/* Persistent Chat History Feed */}
                            <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3.5 bg-[#F4F6F9]">
                                {historyLoading && <ChatHistorySkeleton />}

                                {!historyLoading && historyError && (
                                    <div className="rounded-2xl border border-red-200 bg-red-50 p-4 flex items-start gap-3">
                                        <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                                        <div className="flex-1 min-w-0">
                                            <div className="text-[13px] font-bold text-red-800">{historyError}</div>
                                            <button
                                                type="button"
                                                onClick={() => fetchHistory({ force: true, silent: false })}
                                                className="mt-2 px-3 py-1.5 rounded-lg bg-red-600 text-white text-[12px] font-bold hover:bg-red-700 transition cursor-pointer"
                                            >
                                                Coba Lagi
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {!historyLoading && !historyError && messages.length === 0 && (
                                    <div className="h-full flex flex-col items-center justify-center text-center py-6 px-4">
                                        <div className="w-32 h-32 rounded-full bg-gradient-to-b from-[#FFFBEB] via-[#E0F2FE] to-[#BAE6FD] ring-4 ring-white shadow-lg flex items-center justify-center p-1 mb-3">
                                            <img
                                                src="/assets/mascot/oi-15-cs-water-hero.svg"
                                                alt="Oi CS AI menyapa"
                                                width={120}
                                                height={120}
                                                className="w-full h-full object-contain"
                                            />
                                        </div>
                                        <h3 className="text-[16.5px] font-extrabold text-[#121A26]">
                                            Halo, {user?.name || 'Bos'}! Ada yang bisa saya bantu?
                                        </h3>
                                        <p className="text-[13px] text-slate-500 max-w-sm mt-1">
                                            Saya CS {appName} yang terhubung langsung ke DeepSeek AI &amp; data multi-cabang. Semua obrolanmu tersimpan rapi.
                                        </p>
                                        <div className="mt-4 flex flex-wrap justify-center gap-2 max-w-md">
                                            {quickPrompts.map((p) => (
                                                <button
                                                    key={p}
                                                    type="button"
                                                    onClick={() => sendMessage(p)}
                                                    className="px-3 py-1.5 rounded-full bg-white border border-[#E2E8F0] hover:border-[#D98A1C] hover:bg-[#FDF3E3] text-[12px] font-semibold text-[#1E2E42] transition cursor-pointer shadow-xs"
                                                >
                                                    {p}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {!historyLoading && !historyError && messages.length > 0 && (
                                    <>
                                        <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-slate-400 pb-1">
                                            <History className="w-3.5 h-3.5" />
                                            <span>Riwayat tersimpan ({messages.length} pesan terakhir)</span>
                                        </div>
                                        {messages.map((msg) => (
                                            <div
                                                key={msg.id}
                                                className={`flex items-end gap-2.5 ${
                                                    msg.role === 'user' ? 'justify-end' : 'justify-start'
                                                }`}
                                            >
                                                {msg.role === 'bot' && (
                                                    <div className="w-9 h-9 rounded-full bg-[#FFFBEB] ring-2 ring-[#E89D2C]/55 flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
                                                        <img
                                                            src="/assets/mascot/oi-16-cs-avatar.svg"
                                                            alt="Oi CS AI"
                                                            width={36}
                                                            height={36}
                                                            className="w-full h-full object-cover"
                                                        />
                                                    </div>
                                                )}
                                                <div
                                                    className={`max-w-[84%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-[13.5px] leading-relaxed shadow-sm ${
                                                        msg.role === 'user'
                                                            ? 'bg-[#121A26] text-white rounded-br-md whitespace-pre-line'
                                                            : 'bg-white text-[#1E293B] border border-[#E2E8F0] rounded-bl-md'
                                                    }`}
                                                >
                                                    <div>
                                                        {msg.role === 'bot'
                                                            ? renderSafeMessageContent(msg.text)
                                                            : msg.text}
                                                    </div>
                                                    <div
                                                        className={`mt-1.5 text-[10.5px] font-medium flex items-center gap-1.5 ${
                                                            msg.role === 'user'
                                                                ? 'text-slate-300/80 justify-end'
                                                                : 'text-slate-400'
                                                        }`}
                                                    >
                                                        <span>{msg.created_at || ''}</span>
                                                        {msg.latency_ms ? (
                                                            <span>· {(msg.latency_ms / 1000).toFixed(1)}s</span>
                                                        ) : null}
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </>
                                )}

                                {sending && (
                                    <div className="flex items-end gap-2.5">
                                        <div className="w-9 h-9 rounded-full bg-[#FFFBEB] ring-2 ring-[#38BDF8]/70 flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
                                            <img
                                                src="/assets/mascot/oi-16-cs-avatar.svg"
                                                alt="Oi CS AI sedang mengetik"
                                                width={36}
                                                height={36}
                                                className="w-full h-full object-cover"
                                            />
                                        </div>
                                        <div className="px-4 py-2.5 rounded-2xl rounded-bl-md bg-white border border-[#E2E8F0] shadow-sm text-[12.5px] font-medium text-slate-600 flex items-center gap-2">
                                            <Sparkles className="w-3.5 h-3.5 text-[#D98A1C] animate-pulse" />
                                            <span>CS {appName} sedang memeriksa data...</span>
                                        </div>
                                    </div>
                                )}

                                {sendError && (
                                    <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-[12px] text-red-700 font-medium flex items-center gap-2">
                                        <AlertCircle className="w-4 h-4 shrink-0" />
                                        <span>{sendError}</span>
                                    </div>
                                )}

                                <div ref={bottomRef} />
                            </div>

                            {/* Quick Prompts Strip + Input Footer */}
                            <div className="p-3 sm:p-4 bg-white border-t border-[#E2E8F0] shrink-0 space-y-2.5">
                                {messages.length > 0 && !sending && (
                                    <div className="flex gap-1.5 overflow-x-auto sm:flex-wrap pb-0.5 no-scrollbar">
                                        {quickPrompts.map((p) => (
                                            <button
                                                key={p}
                                                type="button"
                                                onClick={() => sendMessage(p)}
                                                className="px-2.5 py-1 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#D98A1C] hover:bg-[#FDF3E3] text-[11px] font-semibold text-[#1E2E42] whitespace-nowrap transition cursor-pointer shrink-0"
                                            >
                                                {p}
                                            </button>
                                        ))}
                                    </div>
                                )}
                                <form onSubmit={handleSubmit} className="flex items-center gap-2">
                                    <div className="relative flex-1">
                                        <Bot className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                        <input
                                            ref={inputRef}
                                            type="text"
                                            value={input}
                                            onChange={(e) => setInput(e.target.value)}
                                            placeholder="Ketik pesan untuk CS AI..."
                                            maxLength={2000}
                                            className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] text-[16px] sm:text-[13.5px] text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#D98A1C] focus:ring-2 focus:ring-[#FDF3E3] transition"
                                        />
                                    </div>
                                    <button
                                        type="submit"
                                        disabled={sending || !input.trim()}
                                        aria-label="Kirim pesan ke Oi AI"
                                        className="h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#D98A1C] to-[#E89D2C] hover:brightness-105 text-[#121A26] font-bold text-[13px] flex items-center gap-1.5 shrink-0 disabled:opacity-45 shadow-sm transition active:scale-95 cursor-pointer"
                                    >
                                        <Send className="w-4 h-4" />
                                        <span className="hidden sm:inline">Kirim</span>
                                    </button>
                                </form>
                            </div>
                        </section>
                    )}
                </div>
            )}
        </>
    );
}
