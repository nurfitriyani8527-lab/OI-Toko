import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { toast } from 'sonner';
import {
    AlertTriangle,
    CheckCircle2,
    Clock,
    Copy,
    ExternalLink,
    History,
    KeyRound,
    LogOut,
    MessageSquare,
    QrCode,
    RefreshCw,
    RotateCcw,
    Search,
    Send,
    Smartphone,
    Sparkles,
    Terminal,
    Trash2,
    Volume2,
    VolumeX,
    WifiOff,
    X,
} from 'lucide-react';
import AppLayout from '../../Layouts/AppLayout';
import { formatDateTime, formatNumber } from '../../lib/format';

const POLL_INTERVAL_MS = 3000;
const SIM_CACHE_PREFIX = 'oi_wa_sim_v1_';

const STATUS_META = {
    connected: {
        label: 'Terhubung · Aktif',
        short: 'Online',
        cls: 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]',
        dot: 'bg-[#10B981] oi-pulse-dot',
    },
    waiting_pairing: {
        label: 'Menunggu Kode Tautan',
        short: 'Pairing',
        cls: 'bg-[#FDF3E3] text-[#8A5308] border border-[#F5D099]',
        dot: 'bg-[#D98A1C] oi-pulse-dot',
    },
    waiting_qr: {
        label: 'Menunggu Pindai QR',
        short: 'Scan QR',
        cls: 'bg-[#FDF3E3] text-[#8A5308] border border-[#F5D099]',
        dot: 'bg-[#D98A1C] oi-pulse-dot',
    },
    connecting: {
        label: 'Menghubungkan...',
        short: 'Proses',
        cls: 'bg-sky-50 text-sky-800 border border-sky-200',
        dot: 'bg-sky-500 oi-pulse-dot',
    },
    reconnecting: {
        label: 'Menyambungkan Ulang...',
        short: 'Sambung',
        cls: 'bg-sky-50 text-sky-800 border border-sky-200',
        dot: 'bg-sky-500 oi-pulse-dot',
    },
    disconnected: {
        label: 'Terputus',
        short: 'Putus',
        cls: 'bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]',
        dot: 'bg-[#DC2626]',
    },
    offline: {
        label: 'Bot Nonaktif',
        short: 'Offline',
        cls: 'bg-slate-100 text-slate-600 border border-slate-200',
        dot: 'bg-slate-400',
    },
};

const COMMAND_LABELS = {
    request_pairing: 'Meminta Kode Tautan dari WhatsApp...',
    request_qr: 'Membuat QR Code terbaru...',
    reconnect: 'Menyambungkan ulang sesi WhatsApp...',
    logout: 'Memutuskan perangkat tertaut...',
};

const QUICK_PROMPTS = [
    'Cek stok bawang merah',
    'Cek restock sekarang',
    'Produk terlaris bulan ini',
    'Daftar cabang aktif',
];

function getStatusMascot(status, pendingCommand) {
    if (
        pendingCommand ||
        status === 'connecting' ||
        status === 'reconnecting' ||
        status === 'waiting_pairing' ||
        status === 'waiting_qr'
    ) {
        return {
            src: '/assets/mascot/oi-36-wa-reconnect.svg',
            alt: 'Maskot Oi menyambungkan koneksi WhatsApp',
            ring: 'ring-[#38BDF8]/80',
            bg: 'from-[#F0F9FF] via-[#E0F2FE] to-[#BAE6FD]',
        };
    }
    if (status === 'connected') {
        return {
            src: '/assets/mascot/oi-35-wa-online.svg',
            alt: 'Maskot Oi WhatsApp terhubung online',
            ring: 'ring-[#10B981]/80',
            bg: 'from-[#ECFDF5] via-[#D1FAE5] to-[#A7F3D0]/70',
        };
    }
    return {
        src: '/assets/mascot/oi-37-wa-offline.svg',
        alt: 'Maskot Oi WhatsApp sedang terputus',
        ring: 'ring-[#F59E0B]/75',
        bg: 'from-[#FFFBEB] via-[#FEF3C7] to-[#FECACA]/50',
    };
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

function stripForSpeech(text) {
    return String(text || '')
        .replace(/https?:\/\/\S+/gi, 'tautan')
        .replace(/[*_`#•]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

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
                <code key={idx} className="px-1 py-0.5 rounded bg-[#F1F5F9] text-[#1E2E42] font-mono text-[11.5px]">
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

function renderSafeMessage(text) {
    const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
    const blocks = [];
    let list = [];
    const flush = () => {
        if (list.length) {
            blocks.push({ type: 'list', items: list });
            list = [];
        }
    };
    for (const line of lines) {
        const m = line.match(/^\s*[-•*]\s+(.+)$/);
        if (m) list.push(m[1]);
        else {
            flush();
            blocks.push({ type: 'line', content: line });
        }
    }
    flush();

    return (
        <div className="space-y-1">
            {blocks.map((b, i) =>
                b.type === 'list' ? (
                    <ul key={i} className="space-y-1 my-1">
                        {b.items.map((item, j) => (
                            <li key={j} className="flex items-start gap-2">
                                <span aria-hidden="true" className="mt-2 w-1.5 h-1.5 rounded-full bg-[#D98A1C] shrink-0" />
                                <span className="flex-1 min-w-0">{renderSafeInline(item)}</span>
                            </li>
                        ))}
                    </ul>
                ) : !b.content.trim() ? (
                    <div key={i} className="h-1" />
                ) : (
                    <p key={i}>{renderSafeInline(b.content)}</p>
                )
            )}
        </div>
    );
}

function ChannelBadge({ channel }) {
    const normalized = String(channel || '').toLowerCase();
    if (normalized === 'whatsapp') {
        return (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-[10px] font-bold uppercase tracking-wide shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" aria-hidden="true" />
                WHATSAPP
            </span>
        );
    }
    return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FDF3E3] border border-[#F5D099] text-[#8A5308] text-[10px] font-bold uppercase tracking-wide shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-[#D98A1C]" aria-hidden="true" />
            {normalized ? normalized.toUpperCase() : 'WEB'}
        </span>
    );
}

function QrSkeleton() {
    return (
        <div
            className="inline-flex flex-col items-center justify-center p-4 rounded-2xl border border-[#BAE6FD] bg-gradient-to-b from-[#F0F9FF] to-white"
            aria-label="Memuat QR Code"
        >
            <img
                src="/assets/mascot/oi-36-wa-reconnect.svg"
                alt=""
                width={68}
                height={68}
                className="w-16 h-16 object-contain mb-2"
            />
            <div className="oi-skeleton w-48 h-48 rounded-xl" />
            <div className="oi-skeleton h-3 w-36 mt-3" />
        </div>
    );
}

function PairingSkeleton() {
    return (
        <div
            className="p-5 rounded-2xl bg-[#121A26] border border-white/10 text-center space-y-3"
            aria-label="Memuat Pairing Code"
        >
            <img
                src="/assets/mascot/oi-36-wa-reconnect.svg"
                alt=""
                width={64}
                height={64}
                className="w-16 h-16 mx-auto object-contain"
            />
            <div className="mx-auto h-3 w-36 rounded bg-white/10 animate-pulse" />
            <div className="mx-auto h-9 w-48 rounded-lg bg-white/15 animate-pulse" />
            <div className="mx-auto h-7 w-28 rounded-lg bg-white/10 animate-pulse" />
        </div>
    );
}

function ConversationSkeleton() {
    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4" aria-label="Memuat riwayat percakapan">
            <div className="lg:col-span-4 space-y-2.5">
                {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="p-3.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] space-y-2">
                        <div className="flex justify-between">
                            <div className="oi-skeleton h-3.5 w-28" />
                            <div className="oi-skeleton h-4 w-16 rounded-full" />
                        </div>
                        <div className="oi-skeleton h-3 w-full" />
                        <div className="oi-skeleton h-2.5 w-24" />
                    </div>
                ))}
            </div>
            <div className="hidden lg:block lg:col-span-8 p-5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] space-y-3.5">
                <div className="flex items-center gap-3 pb-3 border-b border-[#E2E8F0]">
                    <div className="oi-skeleton w-9 h-9 rounded-full" />
                    <div className="oi-skeleton h-4 w-44" />
                </div>
                <div className="oi-skeleton h-12 w-2/3 rounded-2xl" />
                <div className="oi-skeleton h-14 w-3/4 rounded-2xl ml-auto" />
                <div className="oi-skeleton h-10 w-1/2 rounded-2xl" />
            </div>
        </div>
    );
}

function TypingSkeletonBubble() {
    return (
        <div className="flex justify-start items-end gap-2.5" aria-live="polite" aria-label="CS Oi AI sedang mengetik">
            <div className="w-9 h-9 rounded-full bg-[#FFFBEB] ring-2 ring-[#38BDF8]/70 flex items-center justify-center overflow-hidden shrink-0 shadow-xs">
                <img
                    src="/assets/mascot/oi-16-cs-avatar.svg"
                    alt=""
                    width={36}
                    height={36}
                    className="w-full h-full object-cover"
                />
            </div>
            <div className="px-4 py-3 rounded-2xl rounded-bl-md bg-white border border-[#E2E8F0] shadow-sm space-y-2 min-w-[200px] max-w-[280px]">
                <div className="inline-flex items-center gap-2">
                    <div className="flex items-center gap-1" aria-hidden="true">
                        <span className="w-2 h-2 rounded-full bg-[#D98A1C] animate-bounce [animation-delay:0ms]" />
                        <span className="w-2 h-2 rounded-full bg-[#0EA5E9] animate-bounce [animation-delay:150ms]" />
                        <span className="w-2 h-2 rounded-full bg-[#10B981] animate-bounce [animation-delay:300ms]" />
                    </div>
                    <span className="text-[11.5px] font-bold text-slate-500">
                        CS Oi AI memproses...
                    </span>
                </div>
                <div className="oi-skeleton h-3 w-full" />
                <div className="oi-skeleton h-3 w-3/4" />
            </div>
        </div>
    );
}

function AudioWaveIcon() {
    return (
        <span className="inline-flex items-end gap-0.5 h-3.5" aria-hidden="true">
            <span className="oi-wave-bar w-[2.5px] h-2 bg-current rounded-full" style={{ animationDelay: '0ms' }} />
            <span className="oi-wave-bar w-[2.5px] h-3.5 bg-current rounded-full" style={{ animationDelay: '180ms' }} />
            <span className="oi-wave-bar w-[2.5px] h-2.5 bg-current rounded-full" style={{ animationDelay: '340ms' }} />
        </span>
    );
}

export default function WhatsAppIndex({
    session: initialSession,
    conversations = [],
    aiConfigured,
    model,
}) {
    const { auth } = usePage().props;
    const user = auth?.user;
    const isOwner = user?.role === 'owner';
    const simCacheKey = `${SIM_CACHE_PREFIX}${user?.id || 'guest'}`;

    const [workspaceTab, setWorkspaceTab] = useState('console'); // console | history
    const [session, setSession] = useState(initialSession);
    const [pairTab, setPairTab] = useState('pairing'); // pairing | qr
    const [pairPhone, setPairPhone] = useState(user?.phone || '');
    const [phoneError, setPhoneError] = useState('');
    const [cmdBusy, setCmdBusy] = useState(false);
    const [confirmLogout, setConfirmLogout] = useState(false);
    const [isPolling, setIsPolling] = useState(false);
    const [lastSync, setLastSync] = useState(() => formatTimeHMS(new Date()));
    const [pollError, setPollError] = useState(false);

    // History inbox state
    const [isRefreshingConv, setIsRefreshingConv] = useState(false);
    const [convSearch, setConvSearch] = useState('');
    const [convChannel, setConvChannel] = useState('all'); // all | whatsapp | web
    const [selectedConvId, setSelectedConvId] = useState(conversations[0]?.id ?? null);

    // Interactive CS AI Simulator + TTS (Suara!) state
    const defaultGreeting = useMemo(
        () => [
            {
                id: 'welcome',
                role: 'assistant',
                text: `Halo! Saya **CS Oi AI** (${model}). Pilih pertanyaan cepat di bawah atau ketik pesanmu sendiri — aktifkan tombol **Suara TTS** kalau mau balasannya langsung dibacakan!`,
            },
        ],
        [model]
    );

    const [simPhone, setSimPhone] = useState(user?.phone || '6281234567890');
    const [simText, setSimText] = useState('');
    const [simBusy, setSimBusy] = useState(false);
    const [ttsAutoSpeak, setTtsAutoSpeak] = useState(false);
    const [speakingMsgId, setSpeakingMsgId] = useState(null);
    const [simMessages, setSimMessages] = useState(() => {
        if (typeof window === 'undefined') return defaultGreeting;
        try {
            const raw = window.localStorage.getItem(simCacheKey);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed) && parsed.length > 0) return parsed;
            }
        } catch {
            // ignore
        }
        return defaultGreeting;
    });

    const chatBottomRef = useRef(null);
    const pollingInFlightRef = useRef(false);
    const activeAbortRef = useRef(null);

    const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

    const stopSpeech = useCallback(() => {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
            window.speechSynthesis.cancel();
        }
        setSpeakingMsgId(null);
    }, []);

    const speakMessage = useCallback(
        (msgId, rawText) => {
            if (!ttsSupported) {
                toast.info('Browser ini belum mendukung suara TTS otomatis.');
                return;
            }
            if (speakingMsgId === msgId) {
                stopSpeech();
                return;
            }
            window.speechSynthesis.cancel();
            const clean = stripForSpeech(rawText);
            if (!clean) return;

            const utter = new window.SpeechSynthesisUtterance(clean);
            utter.lang = 'id-ID';
            utter.rate = 1.06;
            utter.pitch = 1.02;

            const voices = window.speechSynthesis.getVoices?.() || [];
            const idVoice = voices.find((v) => /id[-_]ID/i.test(v.lang)) || voices.find((v) => /indones/i.test(v.name));
            if (idVoice) utter.voice = idVoice;

            utter.onstart = () => setSpeakingMsgId(msgId);
            utter.onend = () => setSpeakingMsgId(null);
            utter.onerror = () => setSpeakingMsgId(null);

            setSpeakingMsgId(msgId);
            window.speechSynthesis.speak(utter);
        },
        [ttsSupported, speakingMsgId, stopSpeech]
    );

    useEffect(() => () => stopSpeech(), [stopSpeech]);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        try {
            window.localStorage.setItem(simCacheKey, JSON.stringify(simMessages.slice(-24)));
        } catch {
            // ignore
        }
    }, [simMessages, simCacheKey]);

    // Preload maskot koneksi & CS agar transisi state 0ms tanpa kedip
    useEffect(() => {
        if (typeof window === 'undefined') return;
        [
            '/assets/mascot/oi-35-wa-online.svg',
            '/assets/mascot/oi-36-wa-reconnect.svg',
            '/assets/mascot/oi-37-wa-offline.svg',
            '/assets/mascot/oi-38-wa-hero-command.svg',
            '/assets/mascot/oi-39-kpi-signal.svg',
            '/assets/mascot/oi-15-cs-water-hero.svg',
            '/assets/mascot/oi-16-cs-avatar.svg',
        ].forEach((src) => {
            const im = new window.Image();
            im.src = src;
        });
    }, []);

    const totalMessages = useMemo(
        () => conversations.reduce((sum, c) => sum + (c.messages?.length ?? 0), 0),
        [conversations]
    );

    const filteredConversations = useMemo(() => {
        const q = convSearch.trim().toLowerCase();
        return conversations.filter((c) => {
            const matchChannel =
                convChannel === 'all' || String(c.channel || '').toLowerCase() === convChannel;
            const lastText = String(c.messages?.[c.messages.length - 1]?.content || '').toLowerCase();
            const matchQuery =
                !q ||
                String(c.phone || '').toLowerCase().includes(q) ||
                lastText.includes(q);
            return matchChannel && matchQuery;
        });
    }, [conversations, convSearch, convChannel]);

    const activeConversation = useMemo(() => {
        if (!filteredConversations.length) return null;
        return (
            filteredConversations.find((c) => c.id === selectedConvId) ||
            filteredConversations[0]
        );
    }, [filteredConversations, selectedConvId]);

    useEffect(() => {
        if (workspaceTab === 'console') {
            chatBottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
        }
    }, [simMessages, simBusy, workspaceTab]);

    const fetchWaState = useCallback(async ({ manual = false } = {}) => {
        if (pollingInFlightRef.current) return;
        pollingInFlightRef.current = true;
        setIsPolling(true);

        const controller = new AbortController();
        activeAbortRef.current = controller;

        try {
            const res = await fetch('/whatsapp/state', {
                headers: { Accept: 'application/json' },
                signal: controller.signal,
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const json = await res.json();
            if (json?.session) {
                setSession(json.session);
                setPollError(false);
                setLastSync(formatTimeHMS(new Date()));
                if (manual) toast.success('Status koneksi diperbarui.');
            }
        } catch (err) {
            if (err?.name !== 'AbortError') {
                setPollError(true);
                if (manual) toast.error('Gagal memperbarui status WhatsApp.');
            }
        } finally {
            pollingInFlightRef.current = false;
            setIsPolling(false);
            if (activeAbortRef.current === controller) {
                activeAbortRef.current = null;
            }
        }
    }, []);

    useEffect(() => {
        const intervalId = window.setInterval(() => {
            if (document.hidden) return;
            fetchWaState();
        }, POLL_INTERVAL_MS);

        const handleVisibilityChange = () => {
            if (!document.hidden) {
                fetchWaState();
            } else if (activeAbortRef.current) {
                activeAbortRef.current.abort();
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);
        return () => {
            window.clearInterval(intervalId);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            if (activeAbortRef.current) activeAbortRef.current.abort();
        };
    }, [fetchWaState]);

    const pendingCommand = session?.bot_reachable ? session?.pending_command : null;
    const isActionLocked = cmdBusy || Boolean(pendingCommand);

    const sendCommand = (command, phone = null) => {
        if (isActionLocked) return;
        setConfirmLogout(false);
        setCmdBusy(true);

        router.post(
            '/whatsapp/command',
            { command, phone },
            {
                preserveScroll: true,
                onSuccess: () => {
                    fetchWaState();
                },
                onError: (errors) => {
                    const msg = errors?.phone || errors?.command || 'Gagal mengirim perintah ke gateway.';
                    toast.error(msg);
                },
                onFinish: () => {
                    setCmdBusy(false);
                },
            }
        );
    };

    const handlePairingSubmit = (e) => {
        e.preventDefault();
        if (isActionLocked) return;
        const cleaned = pairPhone.replace(/\D/g, '');
        if (cleaned.length < 9 || cleaned.length > 15) {
            setPhoneError('Masukkan nomor WhatsApp valid (contoh: 081234567890).');
            return;
        }
        setPhoneError('');
        sendCommand('request_pairing', pairPhone);
    };

    const copyCode = async (code) => {
        try {
            await navigator.clipboard.writeText(code);
            toast.success('Pairing code disalin!');
        } catch {
            toast.error('Gagal menyalin kode.');
        }
    };

    const handleRefreshAll = () => {
        fetchWaState({ manual: true });
        if (!isRefreshingConv) {
            setIsRefreshingConv(true);
            router.reload({
                only: ['conversations'],
                preserveScroll: true,
                preserveState: true,
                onFinish: () => setIsRefreshingConv(false),
            });
        }
    };

    const handleRefreshConversations = () => {
        if (isRefreshingConv) return;
        setIsRefreshingConv(true);
        router.reload({
            only: ['conversations'],
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => toast.success('Riwayat percakapan diperbarui.'),
            onError: () => toast.error('Gagal memperbarui riwayat percakapan.'),
            onFinish: () => setIsRefreshingConv(false),
        });
    };

    const submitSimulation = async (rawText) => {
        const userText = String(rawText ?? '').trim();
        if (!userText || simBusy) return;

        setSimText('');
        const userIdMsg = `u-${Date.now()}`;
        setSimMessages((prev) => [...prev, { id: userIdMsg, role: 'user', text: userText }]);
        setSimBusy(true);

        try {
            const xsrfMatch = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
            const xsrfToken = xsrfMatch ? decodeURIComponent(xsrfMatch[1]) : '';
            const csrfMeta = document.querySelector('meta[name="csrf-token"]')?.content || '';
            const headers = {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
            };
            if (xsrfToken) {
                headers['X-XSRF-TOKEN'] = xsrfToken;
            } else if (csrfMeta) {
                headers['X-CSRF-TOKEN'] = csrfMeta;
            }

            const res = await fetch('/whatsapp/simulate', {
                method: 'POST',
                credentials: 'same-origin',
                headers,
                body: JSON.stringify({ phone: simPhone, text: userText }),
            });

            let json = null;
            try {
                json = await res.json();
            } catch {
                throw new Error('Respons server tidak dapat dibaca. Coba ulangi beberapa saat lagi.');
            }

            if (!res.ok || !json?.ok) {
                throw new Error(json?.message || 'Oi AI belum berhasil memproses pesan ini.');
            }

            const replyId = `a-${Date.now()}`;
            setSimMessages((prev) => [
                ...prev,
                {
                    id: replyId,
                    role: 'assistant',
                    text: json.reply_text,
                    meta: `${json.actor?.role || 'user'} · ${json.mode || 'ai'} · ${json.latency_ms ?? 0}ms`,
                },
            ]);

            if (ttsAutoSpeak && json.reply_text) {
                speakMessage(replyId, json.reply_text);
            }
        } catch (err) {
            setSimMessages((prev) => [
                ...prev,
                {
                    id: `e-${Date.now()}`,
                    role: 'error',
                    text: err?.message || 'Terjadi kendala jaringan saat menghubungi Oi AI. Silakan coba lagi.',
                },
            ]);
        } finally {
            setSimBusy(false);
        }
    };

    const handleSimulateSubmit = (e) => {
        e.preventDefault();
        submitSimulation(simText);
    };

    const handleSimKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            submitSimulation(simText);
        }
    };

    const resetSimulator = () => {
        stopSpeech();
        setSimMessages(defaultGreeting);
        toast.success('Obrolan simulator dibersihkan.');
    };

    const meta = STATUS_META[session?.status] || STATUS_META.offline;
    const statusMascot = getStatusMascot(session?.status, pendingCommand);
    const isPairingLoading = pendingCommand === 'request_pairing' || (cmdBusy && pairTab === 'pairing');
    const isQrLoading = pendingCommand === 'request_qr' || (cmdBusy && pairTab === 'qr');
    const isTransitioningSession =
        pendingCommand === 'reconnect' ||
        pendingCommand === 'logout' ||
        session?.status === 'connecting' ||
        session?.status === 'reconnecting';
    const isScopedAdminSim = simPhone === '6281234567891';
    const hasConvFilter = Boolean(convSearch.trim() || convChannel !== 'all');

    return (
        <AppLayout active="whatsapp" breadcrumb="Agen WhatsApp AI">
            <Head title="Agen WhatsApp AI — Oi AI" />

            <div className="space-y-5 overflow-x-clip">
                {/* 1. EXECUTIVE HERO BANNER + DYNAMIC CONNECTION MASCOT */}
                <section className="oi-hero-enter relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0E1622] via-[#152438] to-[#0E3642] text-white p-5 sm:p-6 shadow-[0_18px_44px_rgba(18,26,38,0.18)] border border-white/[0.08]">
                    {(isPolling || isRefreshingConv || isActionLocked) && (
                        <div className="absolute top-0 inset-x-0 h-[3px] bg-white/10 overflow-hidden z-20">
                            <div className="h-full w-1/2 oi-loader-bar" />
                        </div>
                    )}
                    <div
                        className="oi-orb-1 pointer-events-none absolute -top-20 -right-12 w-64 h-64 rounded-full bg-[#10B981]/20 blur-3xl"
                        aria-hidden="true"
                    />
                    <div
                        className="oi-orb-2 pointer-events-none absolute -bottom-24 left-12 w-56 h-56 rounded-full bg-[#F59E0B]/16 blur-3xl"
                        aria-hidden="true"
                    />
                    <div className="oi-hero-grid pointer-events-none absolute inset-0 opacity-45" aria-hidden="true" />

                    <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                        <div className="flex items-center gap-4 min-w-0">
                            <div className="relative shrink-0">
                                <div className="w-[70px] h-[70px] sm:w-[86px] sm:h-[86px] rounded-full bg-gradient-to-b from-[#FFFBEB] via-[#E0F2FE] to-[#A7F3D0] ring-[3px] ring-[#F59E0B]/80 flex items-center justify-center p-1 shadow-[0_12px_28px_rgba(16,185,129,0.24)] transition-all duration-300">
                                    <img
                                        src="/assets/mascot/oi-38-wa-hero-command.svg"
                                        alt="Maskot Oi terbang dengan pesawat pesan WhatsApp"
                                        width={82}
                                        height={82}
                                        className="w-full h-full object-contain select-none"
                                    />
                                </div>
                                <span
                                    className={`absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full ring-[3px] ring-[#152438] ${meta.dot}`}
                                    title={meta.label}
                                />
                            </div>
                            <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${meta.cls}`}>
                                        <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} aria-hidden="true" />
                                        {meta.label}
                                    </span>
                                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#CBD5E1] tabular-nums">
                                        <Clock className="w-3 h-3 text-[#FCD34D]" />
                                        Sinkron {lastSync}
                                    </span>
                                </div>
                                <h1 className="text-[21px] sm:text-[26px] font-extrabold tracking-tight leading-tight">
                                    Agen <span className="oi-text-shimmer">WhatsApp AI</span>
                                </h1>
                                <p className="text-[12.5px] sm:text-[13.5px] text-[#CBD5E1] leading-snug max-w-2xl">
                                    Tautkan nomor via Kode Tautan / QR, uji CS AI lengkap dengan suara TTS, dan pantau semua obrolan cabang real-time.
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                            <button
                                type="button"
                                disabled={isPolling || isRefreshingConv}
                                onClick={handleRefreshAll}
                                className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-[13px] font-semibold transition disabled:opacity-55 cursor-pointer"
                            >
                                <RefreshCw className={`w-4 h-4 text-[#FCD34D] ${isPolling || isRefreshingConv ? 'animate-spin' : ''}`} />
                                Perbarui
                            </button>
                            <button
                                type="button"
                                onClick={() => setWorkspaceTab(workspaceTab === 'console' ? 'history' : 'console')}
                                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 oi-btn-primary text-[13px] shadow-lg shadow-[#D98A1C]/25 cursor-pointer"
                            >
                                {workspaceTab === 'console' ? (
                                    <>
                                        <History className="w-4 h-4" />
                                        Lihat Riwayat ({conversations.length})
                                    </>
                                ) : (
                                    <>
                                        <MessageSquare className="w-4 h-4" />
                                        Kembali ke Konsol
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </section>

                {/* 2. 4 KPI OVERVIEW CARDS DENGAN IKON MASKOT ANIMASI */}
                <section aria-label="Ringkasan WhatsApp AI" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <button
                        type="button"
                        onClick={() => setWorkspaceTab('console')}
                        className="group text-left oi-card overflow-hidden flex flex-col justify-between transition-all duration-300 hover:-translate-y-1 hover:border-[#10B981]/60 hover:shadow-lg cursor-pointer"
                    >
                        <div
                            className={`h-1 w-full bg-gradient-to-r ${
                                session?.status === 'connected'
                                    ? 'from-[#10B981] to-[#34D399]'
                                    : session?.bot_reachable
                                      ? 'from-[#0EA5E9] to-[#38BDF8]'
                                      : 'from-[#F59E0B] to-[#FB7185]'
                            }`}
                        />
                        <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[12px] font-semibold text-slate-500">Status Saluran</span>
                                <span className="w-11 h-11 rounded-2xl overflow-hidden bg-[#ECFDF5] ring-1 ring-[#A7F3D0] flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3">
                                    <img
                                        src="/assets/mascot/oi-39-kpi-signal.svg"
                                        alt="Maskot Sinyal Saluran WhatsApp"
                                        width={44}
                                        height={44}
                                        className="w-full h-full object-cover select-none"
                                    />
                                </span>
                            </div>
                            <div
                                className={`mt-2.5 text-[21px] sm:text-[23px] font-extrabold leading-none ${
                                    session?.status === 'connected'
                                        ? 'text-[#065F46]'
                                        : session?.bot_reachable
                                          ? 'text-[#0369A1]'
                                          : 'text-[#8A5308]'
                                }`}
                            >
                                {meta.short}
                            </div>
                            <div className="mt-2 text-[11.5px] text-slate-500 truncate tabular-nums">
                                {session?.connected_phone ? `+${session.connected_phone}` : meta.label}
                            </div>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={() => setWorkspaceTab('console')}
                        className="group text-left oi-card overflow-hidden flex flex-col justify-between transition-all duration-300 hover:-translate-y-1 hover:border-[#D98A1C]/60 hover:shadow-lg cursor-pointer"
                    >
                        <div className="h-1 w-full bg-gradient-to-r from-[#D98A1C] to-[#FCD34D]" />
                        <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[12px] font-semibold text-slate-500">CS AI Engine</span>
                                <span className="w-11 h-11 rounded-2xl bg-[#FFFBEB] ring-1 ring-[#FDE68A] flex items-center justify-center p-0.5 shrink-0 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3">
                                    <img
                                        src="/assets/mascot/oi-17-cs-launcher.svg"
                                        alt=""
                                        width={42}
                                        height={42}
                                        className="w-full h-full object-contain select-none"
                                    />
                                </span>
                            </div>
                            <div className="mt-2.5 text-[21px] sm:text-[23px] font-extrabold text-[#121A26] leading-none">
                                {aiConfigured ? 'Aktif' : 'Demo'}
                            </div>
                            <div className="mt-2 text-[11.5px] text-slate-500 truncate">
                                {aiConfigured ? model : 'Fallback lokal'}
                            </div>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={() => setWorkspaceTab('history')}
                        className={`group text-left oi-card overflow-hidden flex flex-col justify-between transition-all duration-300 hover:-translate-y-1 hover:shadow-lg cursor-pointer ${
                            workspaceTab === 'history' ? 'ring-2 ring-[#D98A1C]' : 'hover:border-[#121A26]/40'
                        }`}
                    >
                        <div className="h-1 w-full bg-gradient-to-r from-[#121A26] to-[#3B5B82]" />
                        <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[12px] font-semibold text-slate-500">Percakapan</span>
                                <span className="w-11 h-11 rounded-2xl bg-[#F0F9FF] ring-1 ring-[#BAE6FD] flex items-center justify-center p-0.5 shrink-0 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3">
                                    <img
                                        src="/assets/mascot/oi-16-cs-avatar.svg"
                                        alt=""
                                        width={42}
                                        height={42}
                                        className="w-full h-full object-contain select-none"
                                    />
                                </span>
                            </div>
                            <div className="mt-2.5 text-[23px] font-extrabold text-[#121A26] tabular-nums leading-none">
                                {formatNumber(conversations.length)}
                            </div>
                            <div className="mt-2 text-[11.5px] text-slate-500">
                                WhatsApp &amp; Web
                            </div>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={() => setWorkspaceTab('history')}
                        className="group text-left oi-card overflow-hidden flex flex-col justify-between transition-all duration-300 hover:-translate-y-1 hover:border-[#10B981]/60 hover:shadow-lg cursor-pointer"
                    >
                        <div className="h-1 w-full bg-gradient-to-r from-[#10B981] to-[#34D399]" />
                        <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[12px] font-semibold text-slate-500">Pesan Tercatat</span>
                                <span className="w-11 h-11 rounded-2xl bg-[#ECFDF5] ring-1 ring-[#A7F3D0] flex items-center justify-center p-0.5 shrink-0 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3">
                                    <img
                                        src="/assets/mascot/oi-14-bubble-float.svg"
                                        alt=""
                                        width={42}
                                        height={42}
                                        className="w-full h-full object-contain select-none"
                                    />
                                </span>
                            </div>
                            <div className="mt-2.5 text-[23px] font-extrabold text-[#121A26] tabular-nums leading-none">
                                {formatNumber(totalMessages)}
                            </div>
                            <div className="mt-2 text-[11.5px] text-[#059669] font-semibold">
                                Dari {conversations.length} sesi terbaru
                            </div>
                        </div>
                    </button>
                </section>

                {/* 3. WORKSPACE CARD (Koneksi + Simulator CS AI TTS | Riwayat Inbox) */}
                <section className="oi-card overflow-hidden relative">
                    <div
                        className="absolute top-0 left-0 right-0 h-[3px] bg-transparent overflow-hidden z-10"
                        aria-hidden="true"
                    >
                        <div
                            className={`h-full w-1/2 rounded-full transition-opacity duration-200 ${
                                isPolling || isActionLocked || simBusy ? 'opacity-100 oi-loader-bar' : 'opacity-0'
                            }`}
                        />
                    </div>

                    {/* Top Tab Bar */}
                    <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="inline-flex p-1 rounded-xl bg-slate-200/70 self-start">
                            <button
                                type="button"
                                onClick={() => setWorkspaceTab('console')}
                                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-[12.5px] font-bold transition cursor-pointer ${
                                    workspaceTab === 'console'
                                        ? 'bg-[#121A26] text-[#FCD34D] shadow-sm'
                                        : 'text-slate-600 hover:text-[#121A26]'
                                }`}
                            >
                                <Smartphone className="w-3.5 h-3.5" />
                                Koneksi &amp; Simulator CS AI
                            </button>
                            <button
                                type="button"
                                onClick={() => setWorkspaceTab('history')}
                                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-[12.5px] font-bold transition cursor-pointer ${
                                    workspaceTab === 'history'
                                        ? 'bg-[#121A26] text-[#FCD34D] shadow-sm'
                                        : 'text-slate-600 hover:text-[#121A26]'
                                }`}
                            >
                                <History className="w-3.5 h-3.5" />
                                Riwayat Percakapan ({conversations.length})
                            </button>
                        </div>

                        <div className="inline-flex items-center gap-2 text-[11.5px] font-semibold text-slate-500">
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full ${meta.cls}`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} aria-hidden="true" />
                                {meta.label}
                            </span>
                        </div>
                    </div>

                    {/* TAB 1: KONEKSI & SIMULATOR CS AI + TTS */}
                    {workspaceTab === 'console' ? (
                        <div className="grid grid-cols-1 xl:grid-cols-12 divide-y xl:divide-y-0 xl:divide-x divide-[#E2E8F0]">
                            {/* Left: Kontrol Koneksi + Dedicated State Mascots! */}
                            <div className="p-5 sm:p-6 xl:col-span-5 flex flex-col justify-between gap-4 bg-white">
                                <div className="space-y-4">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                        <div>
                                            <h2 className="text-[15.5px] font-extrabold text-[#121A26]">
                                                Kontrol Koneksi
                                            </h2>
                                            <p className="text-[11.5px] text-slate-500 mt-0.5">
                                                {session?.bot_version
                                                    ? `Gateway Baileys v${session.bot_version}`
                                                    : 'Polling 3 dtk · jeda otomatis saat tab ditutup'}
                                            </p>
                                        </div>

                                        {isOwner && (
                                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                                <button
                                                    type="button"
                                                    disabled={isActionLocked}
                                                    onClick={() => sendCommand('reconnect')}
                                                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[#E2E8F0] bg-white hover:border-[#0EA5E9] hover:bg-[#F0F9FF] text-[11.5px] font-bold text-[#121A26] transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                                                    title="Sambung ulang tanpa menghapus sesi"
                                                >
                                                    <RefreshCw
                                                        className={`w-3.5 h-3.5 text-[#0284C7] ${
                                                            pendingCommand === 'reconnect' ? 'animate-spin' : ''
                                                        }`}
                                                    />
                                                    Sambung Ulang
                                                </button>

                                                {!confirmLogout ? (
                                                    <button
                                                        type="button"
                                                        disabled={isActionLocked}
                                                        onClick={() => setConfirmLogout(true)}
                                                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[11.5px] font-bold text-[#991B1B] transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                                                    >
                                                        <LogOut className="w-3.5 h-3.5" />
                                                        Putuskan
                                                    </button>
                                                ) : (
                                                    <div className="inline-flex items-center gap-1.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-2 py-1">
                                                        <button
                                                            type="button"
                                                            disabled={isActionLocked}
                                                            onClick={() => sendCommand('logout')}
                                                            className="px-2 py-0.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                                                        >
                                                            Yakin Putus
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setConfirmLogout(false)}
                                                            className="px-1 py-0.5 text-[11px] font-semibold text-slate-600 hover:text-[#121A26] cursor-pointer"
                                                        >
                                                            Batal
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    {pendingCommand && (
                                        <div className="p-3 rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] text-[12px] text-[#0369A1] flex items-center gap-2.5">
                                            <RefreshCw className="w-4 h-4 shrink-0 animate-spin text-[#0284C7]" />
                                            <span className="font-semibold">
                                                {COMMAND_LABELS[pendingCommand] || `Menjalankan: ${pendingCommand}...`}
                                            </span>
                                        </div>
                                    )}

                                    {/* State 1: Sambung Ulang / Transisi Koneksi (Maskot Colok Kabel + Skeleton Shimmer!) */}
                                    {isTransitioningSession ? (
                                        <div className="p-6 rounded-2xl border border-[#BAE6FD] bg-gradient-to-b from-[#F0F9FF] to-white text-center space-y-3">
                                            <img
                                                src="/assets/mascot/oi-36-wa-reconnect.svg"
                                                alt="Maskot Oi sedang menyambungkan ulang"
                                                width={116}
                                                height={116}
                                                className="w-28 h-28 mx-auto object-contain select-none"
                                            />
                                            <div className="text-[15px] font-extrabold text-[#0369A1]">
                                                {pendingCommand === 'logout'
                                                    ? 'Memutuskan Perangkat...'
                                                    : 'Menyambungkan Ulang Sesi...'}
                                            </div>
                                            <p className="text-[12px] text-slate-500">
                                                Oi sedang menautkan ulang jalur WhatsApp Gateway.
                                            </p>
                                            <div className="max-w-[220px] mx-auto space-y-2 pt-1">
                                                <div className="oi-skeleton h-2.5 w-full rounded-full" />
                                                <div className="oi-skeleton h-2.5 w-3/4 mx-auto rounded-full" />
                                            </div>
                                        </div>
                                    ) : session?.status === 'connected' ? (
                                        /* State 2: Terhubung Online (Maskot WA Online + Sinyal Hijau!) */
                                        <div className="p-6 rounded-2xl bg-gradient-to-b from-[#ECFDF5] via-white to-[#ECFDF5]/60 border border-[#A7F3D0] text-center flex flex-col items-center justify-center shadow-2xs">
                                            <img
                                                src="/assets/mascot/oi-35-wa-online.svg"
                                                alt="WhatsApp Oi AI Terhubung Online"
                                                width={120}
                                                height={120}
                                                className="w-28 h-28 object-contain mb-1 select-none"
                                            />
                                            <div className="inline-flex items-center gap-1.5 text-[17px] font-extrabold text-[#065F46]">
                                                <CheckCircle2 className="w-5 h-5 text-[#10B981]" />
                                                WhatsApp Terhubung!
                                            </div>
                                            <div className="mt-1.5 px-3 py-1 rounded-full bg-white border border-[#A7F3D0] text-[13px] font-bold text-[#065F46] tabular-nums shadow-2xs">
                                                Nomor Bot: +{session.connected_phone}
                                            </div>
                                            <p className="text-[12px] text-emerald-700/90 mt-2.5 max-w-xs leading-relaxed">
                                                Siap melayani chat pelanggan, voice note, Admin Cabang, dan Pemilik 24/7.
                                            </p>
                                        </div>
                                    ) : (
                                        /* State 3: Offline / Putus / Menunggu Pairing / QR */
                                        <div className="space-y-4">
                                            <div className="rounded-2xl border border-[#F5D099]/70 bg-gradient-to-r from-[#FFFBF2] via-white to-[#F0F9FF]/60 p-3.5 flex items-center gap-3.5">
                                                <img
                                                    src={statusMascot.src}
                                                    alt={statusMascot.alt}
                                                    width={66}
                                                    height={66}
                                                    className="w-16 h-16 object-contain shrink-0 select-none"
                                                />
                                                <div className="min-w-0">
                                                    <div className="text-[13.5px] font-extrabold text-[#121A26]">
                                                        {session?.status === 'waiting_pairing' || session?.status === 'waiting_qr'
                                                            ? 'Siap Ditautkan ke HP!'
                                                            : 'Sesi WhatsApp Belum Terhubung'}
                                                    </div>
                                                    <p className="text-[11.5px] text-slate-600 mt-0.5 leading-snug">
                                                        Pilih <strong>Kode Tautan</strong> atau <strong>Kode QR</strong> di bawah, atau klik <strong>Sambung Ulang</strong>.
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100">
                                                <button
                                                    type="button"
                                                    disabled={isActionLocked}
                                                    onClick={() => setPairTab('pairing')}
                                                    className={`flex items-center justify-center gap-2 py-2 rounded-lg text-[12.5px] font-bold transition cursor-pointer disabled:opacity-60 ${
                                                        pairTab === 'pairing'
                                                            ? 'bg-white text-[#121A26] shadow-sm'
                                                            : 'text-slate-500 hover:text-slate-700'
                                                    }`}
                                                >
                                                    <KeyRound className="w-4 h-4 text-[#D98A1C]" />
                                                    Kode Tautan
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={isActionLocked}
                                                    onClick={() => setPairTab('qr')}
                                                    className={`flex items-center justify-center gap-2 py-2 rounded-lg text-[12.5px] font-bold transition cursor-pointer disabled:opacity-60 ${
                                                        pairTab === 'qr'
                                                            ? 'bg-white text-[#121A26] shadow-sm'
                                                            : 'text-slate-500 hover:text-slate-700'
                                                    }`}
                                                >
                                                    <QrCode className="w-4 h-4 text-[#2A4365]" />
                                                    Kode QR
                                                </button>
                                            </div>

                                            {pairTab === 'pairing' ? (
                                                <form onSubmit={handlePairingSubmit} noValidate className="space-y-3">
                                                    <div>
                                                        <label
                                                            htmlFor="pair-phone"
                                                            className="block text-[12px] font-semibold text-slate-700 mb-1.5"
                                                        >
                                                            Nomor WhatsApp Bot (kode 8 karakter)
                                                        </label>
                                                        <input
                                                            id="pair-phone"
                                                            type="tel"
                                                            inputMode="numeric"
                                                            value={pairPhone}
                                                            disabled={isActionLocked}
                                                            onChange={(e) => {
                                                                setPairPhone(e.target.value);
                                                                if (phoneError) setPhoneError('');
                                                            }}
                                                            placeholder="081234567890"
                                                            className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 transition disabled:opacity-60 ${
                                                                phoneError
                                                                    ? 'border-red-500 focus:ring-red-200'
                                                                    : 'border-[#CBD5E1] focus:border-[#D98A1C] focus:ring-[#FDF3E3]'
                                                            }`}
                                                        />
                                                        {phoneError && (
                                                            <p className="mt-1 text-[12px] font-medium text-red-600">
                                                                {phoneError}
                                                            </p>
                                                        )}
                                                    </div>

                                                    <button
                                                        type="submit"
                                                        disabled={!isOwner || isActionLocked}
                                                        className="w-full py-2.5 oi-btn-primary text-[13.5px] cursor-pointer inline-flex items-center justify-center gap-2"
                                                    >
                                                        {isPairingLoading && <RefreshCw className="w-4 h-4 animate-spin" />}
                                                        {isPairingLoading
                                                            ? 'Membuat Kode Tautan...'
                                                            : 'Sambungkan dengan Kode Tautan'}
                                                    </button>

                                                    {isPairingLoading && !session?.pairing_code ? (
                                                        <PairingSkeleton />
                                                    ) : session?.pairing_code ? (
                                                        <div className="oi-enter p-5 rounded-2xl bg-[#121A26] text-white text-center shadow-md">
                                                            <div className="text-[10.5px] uppercase tracking-wider text-slate-400">
                                                                Kode Pairing WhatsApp
                                                            </div>
                                                            <div className="mt-1.5 text-[28px] font-extrabold tracking-[0.18em] text-[#E89D2C] tabular-nums">
                                                                {session.pairing_code}
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={() => copyCode(session.pairing_code)}
                                                                className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[12px] font-semibold transition cursor-pointer"
                                                            >
                                                                <Copy className="w-3.5 h-3.5" />
                                                                Salin Kode
                                                            </button>
                                                            <p className="mt-2.5 text-[11.5px] text-slate-300">
                                                                WhatsApp HP → Perangkat Tertaut → Tautkan dengan nomor telepon.
                                                            </p>
                                                        </div>
                                                    ) : null}
                                                </form>
                                            ) : (
                                                <div className="text-center space-y-3.5">
                                                    {isQrLoading && !session?.qr_code ? (
                                                        <QrSkeleton />
                                                    ) : session?.qr_code ? (
                                                        <div className="oi-enter inline-block p-3.5 rounded-2xl border border-[#E2E8F0] bg-white shadow-sm">
                                                            <img
                                                                src={session.qr_code}
                                                                alt="QR Code WhatsApp Oi AI"
                                                                loading="lazy"
                                                                decoding="async"
                                                                className="w-52 h-52 mx-auto"
                                                            />
                                                        </div>
                                                    ) : (
                                                        <div className="p-5 rounded-2xl border border-dashed border-slate-300 bg-[#F8FAFC] flex flex-col items-center">
                                                            <img
                                                                src="/assets/mascot/oi-36-wa-reconnect.svg"
                                                                alt="Menunggu QR Code"
                                                                width={84}
                                                                height={84}
                                                                className="w-20 h-20 object-contain"
                                                            />
                                                            <p className="text-[12px] text-slate-500 mt-1.5 max-w-[260px] leading-relaxed">
                                                                QR belum tersedia. Pastikan <code>oi-ai-bot</code> aktif lalu klik tombol di bawah.
                                                            </p>
                                                        </div>
                                                    )}

                                                    {isOwner && (
                                                        <button
                                                            type="button"
                                                            disabled={isActionLocked}
                                                            onClick={() => sendCommand('request_qr')}
                                                            className="w-full py-2.5 rounded-xl bg-[#121A26] hover:bg-[#1E2E42] text-white font-bold text-[13.5px] transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
                                                        >
                                                            <QrCode className="w-4 h-4 text-[#E89D2C]" />
                                                            {isQrLoading ? 'Memuat QR Code...' : 'Muat / Segarkan QR Code'}
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>

                                {/* Compact status & guide footer */}
                                <div className="space-y-2.5">
                                    {session?.status !== 'connected' && (
                                        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 flex items-center gap-3">
                                            <img
                                                src="/assets/mascot/oi-10-steps-guide.svg"
                                                alt=""
                                                aria-hidden="true"
                                                className="w-11 h-11 object-contain shrink-0 oi-float"
                                            />
                                            <ol className="text-[11.5px] text-slate-600 space-y-1 leading-snug">
                                                <li>
                                                    <strong className="text-[#121A26]">1.</strong> Jalankan{' '}
                                                    <code className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-[#E2E8F0] text-[10.5px] font-semibold">
                                                        <Terminal className="w-2.5 h-2.5 text-[#D98A1C]" />
                                                        npm start
                                                    </code>{' '}
                                                    di <code>oi-ai-bot</code>.
                                                </li>
                                                <li>
                                                    <strong className="text-[#121A26]">2.</strong> Pilih Kode Tautan atau QR di atas.
                                                </li>
                                                <li>
                                                    <strong className="text-[#121A26]">3.</strong> Konfirmasi di HP bot cadangan.
                                                </li>
                                            </ol>
                                        </div>
                                    )}

                                    {session?.last_command_result && (
                                        <div className="px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-[12px] text-slate-600">
                                            <strong className="text-[#121A26]">Status perintah:</strong>{' '}
                                            {session.last_command_result}
                                        </div>
                                    )}

                                    {session?.last_error && (
                                        <div className="px-3.5 py-2.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[12px] text-[#991B1B] flex items-start gap-2">
                                            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#DC2626]" />
                                            <span>{session.last_error}</span>
                                        </div>
                                    )}

                                    {!session?.bot_reachable && (
                                        <div className="px-3.5 py-2.5 rounded-xl bg-[#FDF3E3] border border-[#F5D099] text-[11.5px] text-[#8A5308] flex items-center gap-2">
                                            <WifiOff className="w-4 h-4 shrink-0 text-[#D98A1C]" />
                                            <span>Gateway offline — simulator CS AI di sebelah kanan tetap aktif digunakan.</span>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Right: Live CS AI Chat Simulator + Suara TTS! */}
                            <div className="xl:col-span-7 flex flex-col min-h-[540px] bg-white">
                                <div className="relative px-5 py-4 bg-gradient-to-r from-[#0F172A] via-[#16273E] to-[#0E3A4A] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 overflow-hidden">
                                    <div
                                        aria-hidden="true"
                                        className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] oi-forecast-ribbon"
                                    />
                                    <div className="relative flex items-center gap-3 min-w-0">
                                        <div className="w-12 h-12 rounded-full bg-gradient-to-b from-[#FFFBEB] via-[#E0F2FE] to-[#BAE6FD] ring-2 ring-[#F59E0B]/80 flex items-center justify-center p-0.5 shrink-0 shadow-md">
                                            <img
                                                src="/assets/mascot/oi-15-cs-water-hero.svg"
                                                alt="Maskot CS Oi AI"
                                                width={44}
                                                height={44}
                                                className="w-full h-full object-contain select-none"
                                            />
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <h2 className="text-[15.5px] font-extrabold tracking-tight truncate">
                                                    Uji Coba Chat CS Oi AI
                                                </h2>
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#10B981]/20 border border-[#10B981]/40 text-[#6EE7B7] text-[10px] font-bold">
                                                    <Sparkles className="w-2.5 h-2.5" />
                                                    CS + TTS
                                                </span>
                                            </div>
                                            <p className="text-[11.5px] text-[#CBD5E1]/90 truncate mt-0.5">
                                                {isScopedAdminSim
                                                    ? 'Identitas Admin Palembang — akses terkunci ke PLM-01'
                                                    : 'Otak DeepSeek AI asli · aman tanpa kirim WA keluar'}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="relative flex items-center gap-2 shrink-0 flex-wrap">
                                        {ttsSupported && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const next = !ttsAutoSpeak;
                                                    setTtsAutoSpeak(next);
                                                    if (!next) stopSpeech();
                                                    toast.success(
                                                        next
                                                            ? 'Suara TTS CS AI aktif (otomatis bacakan balasan)!'
                                                            : 'Suara TTS otomatis dimatikan.'
                                                    );
                                                }}
                                                title="Bacakan balasan CS AI otomatis dengan suara"
                                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11.5px] font-bold border transition cursor-pointer ${
                                                    ttsAutoSpeak
                                                        ? 'bg-[#10B981] text-white border-[#34D399] shadow-sm'
                                                        : 'bg-white/10 hover:bg-white/15 text-[#E2E8F0] border-white/15'
                                                }`}
                                            >
                                                {ttsAutoSpeak ? (
                                                    <Volume2 className="w-3.5 h-3.5" />
                                                ) : (
                                                    <VolumeX className="w-3.5 h-3.5" />
                                                )}
                                                <span>{ttsAutoSpeak ? 'TTS Aktif' : 'Suara TTS'}</span>
                                            </button>
                                        )}

                                        <select
                                            value={simPhone}
                                            onChange={(e) => setSimPhone(e.target.value)}
                                            disabled={simBusy}
                                            aria-label="Pilih identitas pengirim uji"
                                            className="px-2.5 py-1.5 rounded-xl border border-white/15 bg-white/10 hover:bg-white/15 text-[11.5px] font-bold text-white focus:outline-none focus:border-[#F59E0B] disabled:opacity-60 cursor-pointer"
                                        >
                                            <option value="6281234567890" className="text-[#0F172A]">
                                                Pemilik (+628123...)
                                            </option>
                                            <option value="6281234567891" className="text-[#0F172A]">
                                                Admin Palembang (PLM-01)
                                            </option>
                                            <option value="6285199998888" className="text-[#0F172A]">
                                                Pelanggan Baru
                                            </option>
                                        </select>

                                        <button
                                            type="button"
                                            onClick={resetSimulator}
                                            title="Bersihkan obrolan simulator"
                                            aria-label="Bersihkan obrolan simulator"
                                            className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[#CBD5E1] hover:text-white transition cursor-pointer"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                </div>

                                {/* Quick Question Chips */}
                                <div className="px-4 py-2.5 border-b border-[#F1F5F9] bg-[#F8FAFC] flex items-center gap-2 overflow-x-auto">
                                    <span className="text-[11px] font-bold text-slate-400 whitespace-nowrap shrink-0">
                                        Tanya cepat:
                                    </span>
                                    {QUICK_PROMPTS.map((prompt) => (
                                        <button
                                            key={prompt}
                                            type="button"
                                            disabled={simBusy}
                                            onClick={() => submitSimulation(prompt)}
                                            className="px-3 py-1 rounded-full bg-white hover:bg-[#FDF3E3] border border-[#E2E8F0] hover:border-[#D98A1C] text-[11.5px] font-semibold text-[#121A26] whitespace-nowrap transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shrink-0 shadow-2xs"
                                        >
                                            {prompt}
                                        </button>
                                    ))}
                                </div>

                                {/* Messages Feed */}
                                <div className="flex-1 p-4 sm:p-5 space-y-3.5 overflow-y-auto max-h-[395px] bg-[#F4F6F9]">
                                    {simMessages.map((m, i) => {
                                        const msgId = m.id || `m-${i}`;
                                        const isSpeaking = speakingMsgId === msgId;
                                        return (
                                            <div
                                                key={msgId}
                                                className={`oi-enter flex items-end gap-2.5 ${
                                                    m.role === 'user' ? 'justify-end' : 'justify-start'
                                                }`}
                                            >
                                                {m.role === 'assistant' && (
                                                    <div className="w-9 h-9 rounded-full bg-[#FFFBEB] ring-2 ring-[#E89D2C]/60 flex items-center justify-center overflow-hidden shrink-0 shadow-xs">
                                                        <img
                                                            src="/assets/mascot/oi-16-cs-avatar.svg"
                                                            alt="CS Oi AI"
                                                            width={36}
                                                            height={36}
                                                            className="w-full h-full object-cover"
                                                        />
                                                    </div>
                                                )}
                                                <div
                                                    className={`max-w-[88%] sm:max-w-[80%] px-4 py-2.5 rounded-2xl text-[13px] leading-relaxed break-words ${
                                                        m.role === 'user'
                                                            ? 'bg-[#121A26] text-white rounded-br-md shadow-sm whitespace-pre-line'
                                                            : m.role === 'error'
                                                              ? 'bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] rounded-bl-md'
                                                              : 'bg-white text-[#121A26] border border-[#E2E8F0] rounded-bl-md shadow-sm'
                                                    }`}
                                                >
                                                    <div>
                                                        {m.role === 'assistant' ? renderSafeMessage(m.text) : m.text}
                                                    </div>

                                                    {m.role === 'assistant' && (
                                                        <div className="mt-2 pt-1.5 border-t border-slate-100 flex items-center justify-between gap-2 text-[10.5px] text-slate-400">
                                                            <span className="tabular-nums truncate">
                                                                {m.meta || 'CS Oi AI · Siap bantu'}
                                                            </span>
                                                            {ttsSupported && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => speakMessage(msgId, m.text)}
                                                                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full font-bold transition cursor-pointer shrink-0 ${
                                                                        isSpeaking
                                                                            ? 'bg-[#ECFDF5] text-[#059669] border border-[#A7F3D0]'
                                                                            : 'bg-slate-100 hover:bg-[#FDF3E3] text-slate-600 hover:text-[#B87110]'
                                                                    }`}
                                                                >
                                                                    {isSpeaking ? (
                                                                        <>
                                                                            <AudioWaveIcon />
                                                                            <span>Berhenti</span>
                                                                        </>
                                                                    ) : (
                                                                        <>
                                                                            <Volume2 className="w-3 h-3" />
                                                                            <span>Dengar</span>
                                                                        </>
                                                                    )}
                                                                </button>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                    {simBusy && <TypingSkeletonBubble />}
                                    <div ref={chatBottomRef} />
                                </div>

                                {/* Input Form */}
                                <form
                                    onSubmit={handleSimulateSubmit}
                                    className="p-3.5 border-t border-[#E2E8F0] bg-white flex items-end gap-2.5"
                                >
                                    <textarea
                                        rows={1}
                                        value={simText}
                                        disabled={simBusy}
                                        onChange={(e) => setSimText(e.target.value)}
                                        onKeyDown={handleSimKeyDown}
                                        placeholder="Ketik pesan uji untuk CS Oi AI (Enter kirim)..."
                                        maxLength={2000}
                                        className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FDF3E3] focus:border-[#D98A1C] resize-none max-h-28 disabled:opacity-60"
                                    />
                                    <button
                                        type="submit"
                                        disabled={simBusy || !simText.trim()}
                                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 oi-btn-primary text-[13px] cursor-pointer shrink-0 h-[42px]"
                                    >
                                        <Send className="w-4 h-4" />
                                        <span className="hidden sm:inline">Kirim</span>
                                    </button>
                                </form>
                            </div>
                        </div>
                    ) : (
                        /* TAB 2: RIWAYAT PERCAKAPAN (Split Inbox + Skeleton Shimmer) */
                        <div className="p-4 sm:p-5 space-y-4">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
                                    <div className="relative flex-1 max-w-sm">
                                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                        <input
                                            type="text"
                                            value={convSearch}
                                            onChange={(e) => setConvSearch(e.target.value)}
                                            placeholder="Cari nomor atau isi pesan..."
                                            className="w-full pl-9 pr-8 py-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-[13px] focus:outline-none focus:ring-2 focus:ring-[#FDF3E3] focus:border-[#D98A1C]"
                                        />
                                        {convSearch && (
                                            <button
                                                type="button"
                                                onClick={() => setConvSearch('')}
                                                aria-label="Hapus pencarian"
                                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                                            >
                                                <X className="w-4 h-4" />
                                            </button>
                                        )}
                                    </div>

                                    <div className="flex items-center gap-1.5">
                                        {[
                                            { key: 'all', label: 'Semua' },
                                            { key: 'whatsapp', label: 'WhatsApp' },
                                            { key: 'web', label: 'Web' },
                                        ].map((ch) => (
                                            <button
                                                key={ch.key}
                                                type="button"
                                                onClick={() => setConvChannel(ch.key)}
                                                className={`px-3 py-1.5 rounded-full text-[12px] font-bold transition cursor-pointer ${
                                                    convChannel === ch.key
                                                        ? ch.key === 'whatsapp'
                                                            ? 'bg-[#10B981] text-white'
                                                            : ch.key === 'web'
                                                              ? 'bg-[#D98A1C] text-[#121A26]'
                                                              : 'bg-[#121A26] text-white'
                                                        : 'bg-[#F4F6F9] text-slate-600 hover:bg-[#E2E8F0]'
                                                }`}
                                            >
                                                {ch.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                    {hasConvFilter && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setConvSearch('');
                                                setConvChannel('all');
                                            }}
                                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] font-semibold text-[#B87110] hover:bg-[#FDF3E3] cursor-pointer"
                                        >
                                            <RotateCcw className="w-3.5 h-3.5" />
                                            Reset
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={handleRefreshConversations}
                                        disabled={isRefreshingConv}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E2E8F0] bg-white hover:border-[#D98A1C] text-[12px] font-bold text-[#121A26] transition disabled:opacity-60 cursor-pointer"
                                    >
                                        <RefreshCw
                                            className={`w-3.5 h-3.5 text-[#D98A1C] ${isRefreshingConv ? 'animate-spin' : ''}`}
                                        />
                                        {isRefreshingConv ? 'Memuat...' : 'Segarkan'}
                                    </button>
                                </div>
                            </div>

                            {isRefreshingConv ? (
                                <ConversationSkeleton />
                            ) : filteredConversations.length === 0 ? (
                                <div className="py-12 px-4 text-center flex flex-col items-center">
                                    <img
                                        src={
                                            hasConvFilter
                                                ? '/assets/mascot/oi-34-mascot-searching.svg'
                                                : '/assets/mascot/oi-14-bubble-float.svg'
                                        }
                                        alt="Riwayat kosong"
                                        width={116}
                                        height={104}
                                        className="w-28 h-24 object-contain mb-2 select-none"
                                    />
                                    <h3 className="text-[15.5px] font-extrabold text-[#121A26]">
                                        {hasConvFilter
                                            ? 'Percakapan tidak ditemukan'
                                            : 'Belum ada riwayat percakapan'}
                                    </h3>
                                    <p className="text-[12.5px] text-slate-500 mt-1 max-w-sm">
                                        {hasConvFilter
                                            ? 'Coba ubah kata kunci pencarian atau reset filter saluran.'
                                            : 'Percakapan dari WhatsApp maupun simulator Web akan otomatis muncul di sini.'}
                                    </p>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                                    <div className="lg:col-span-4 space-y-2 max-h-[440px] overflow-y-auto pr-1">
                                        {filteredConversations.map((c) => {
                                            const lastMsg = c.messages?.[c.messages.length - 1];
                                            const isActive = activeConversation?.id === c.id;
                                            return (
                                                <button
                                                    key={c.id}
                                                    type="button"
                                                    onClick={() => setSelectedConvId(c.id)}
                                                    className={`w-full text-left p-3.5 rounded-xl border transition cursor-pointer ${
                                                        isActive
                                                            ? 'bg-[#FDF3E3]/75 border-[#D98A1C] shadow-sm'
                                                            : 'bg-[#F8FAFC] border-[#E2E8F0] hover:border-slate-300'
                                                    }`}
                                                >
                                                    <div className="flex items-center justify-between gap-2 mb-1.5">
                                                        <span className="font-bold text-[12.5px] text-[#121A26] tabular-nums truncate">
                                                            +{c.phone}
                                                        </span>
                                                        <ChannelBadge channel={c.channel} />
                                                    </div>
                                                    <p className="text-[12px] text-slate-600 line-clamp-2 leading-snug break-words">
                                                        {lastMsg?.content || 'Belum ada pesan.'}
                                                    </p>
                                                    <div className="mt-2 flex items-center justify-between text-[10.5px] text-slate-400 tabular-nums">
                                                        <span>{formatDateTime(c.last_active_at)}</span>
                                                        <span>{c.messages?.length ?? 0} pesan</span>
                                                    </div>
                                                </button>
                                            );
                                        })}
                                    </div>

                                    <div className="lg:col-span-8 rounded-2xl border border-[#E2E8F0] bg-[#F4F6F9] flex flex-col overflow-hidden min-h-[320px] max-h-[440px]">
                                        {activeConversation && (
                                            <>
                                                <div className="px-4 py-3 bg-white border-b border-[#E2E8F0] flex items-center justify-between gap-2">
                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                        <div className="w-8 h-8 rounded-full bg-[#FFFBEB] ring-1 ring-[#E89D2C]/50 overflow-hidden shrink-0">
                                                            <img
                                                                src="/assets/mascot/oi-16-cs-avatar.svg"
                                                                alt=""
                                                                width={32}
                                                                height={32}
                                                                className="w-full h-full object-cover"
                                                            />
                                                        </div>
                                                        <span className="font-bold text-[13.5px] text-[#121A26] tabular-nums truncate">
                                                            +{activeConversation.phone}
                                                        </span>
                                                        <ChannelBadge channel={activeConversation.channel} />
                                                    </div>
                                                    <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                                                        {formatDateTime(activeConversation.last_active_at)}
                                                    </span>
                                                </div>

                                                <div className="flex-1 p-4 space-y-2.5 overflow-y-auto">
                                                    {(activeConversation.messages ?? []).map((msg) => (
                                                        <div
                                                            key={msg.id}
                                                            className={`flex items-end gap-2 ${
                                                                msg.direction === 'in' ? 'justify-start' : 'justify-end'
                                                            }`}
                                                        >
                                                            <div
                                                                className={`max-w-[88%] px-3.5 py-2.5 rounded-2xl text-[12.5px] leading-relaxed break-words shadow-sm ${
                                                                    msg.direction === 'in'
                                                                        ? 'bg-white border border-[#E2E8F0] text-[#121A26] rounded-bl-sm whitespace-pre-line'
                                                                        : 'bg-[#121A26] text-white rounded-br-sm whitespace-pre-line'
                                                                }`}
                                                            >
                                                                {msg.content}
                                                                <div
                                                                    className={`mt-1 text-[10px] tabular-nums ${
                                                                        msg.direction === 'in'
                                                                            ? 'text-slate-400'
                                                                            : 'text-slate-300'
                                                                    }`}
                                                                >
                                                                    {msg.direction === 'in' ? 'Masuk' : 'Oi AI'} · {msg.created_at}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </section>
            </div>
        </AppLayout>
    );
}
