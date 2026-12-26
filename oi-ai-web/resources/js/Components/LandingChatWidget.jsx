import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import {
    Send,
    X,
    ExternalLink,
    Sparkles,
} from 'lucide-react';
import { LANDING_COPY } from '../lib/landingCopy';

function renderFormattedInline(text) {
    const parts = String(text || '').split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
    return parts.map((part, idx) => {
        if (part.startsWith('**') && part.endsWith('**')) {
            return (
                <strong key={idx} className="font-semibold text-[#121A26]">
                    {part.slice(2, -2)}
                </strong>
            );
        }
        if (part.startsWith('`') && part.endsWith('`')) {
            return (
                <code key={idx} className="px-1 py-0.5 rounded bg-[#F1F5F9] text-[#1E2E42] font-mono text-[12px]">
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

function renderFormattedText(text) {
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
                                <span className="flex-1 min-w-0">{renderFormattedInline(item)}</span>
                            </li>
                        ))}
                    </ul>
                ) : !b.content.trim() ? (
                    <div key={i} className="h-1" />
                ) : (
                    <p key={i}>{renderFormattedInline(b.content)}</p>
                )
            )}
        </div>
    );
}

export default function LandingChatWidget({
    waUrl,
    stats,
    open,
    setOpen,
    initialPrompt = '',
    lang = 'id',
    copy = LANDING_COPY.id.chat,
}) {
    // animStage: 'closed' | 'flying' | 'open' | 'closing'
    const [animStage, setAnimStage] = useState(open ? 'open' : 'closed');
    const [originOffset, setOriginOffset] = useState({ dx: '38vw', dy: '38vh' });
    const [input, setInput] = useState('');
    const [loading, setLoading] = useState(false);
    const [hasUserSent, setHasUserSent] = useState(false);
    const [messages, setMessages] = useState(() => [
        {
            role: 'bot',
            text: copy.greeting(stats?.totalProducts ?? 0, stats?.totalBranches ?? 0),
            suggestions: copy.suggestions,
        },
    ]);

    const launcherRef = useRef(null);
    const bottomRef = useRef(null);
    const timersRef = useRef([]);

    const clearTimers = () => {
        timersRef.current.forEach((t) => clearTimeout(t));
        timersRef.current = [];
    };

    useEffect(() => () => clearTimers(), []);

    const measureOffset = useCallback(() => {
        if (!launcherRef.current || typeof window === 'undefined') {
            return { dx: '38vw', dy: '38vh' };
        }
        const rect = launcherRef.current.getBoundingClientRect();
        return {
            dx: `${Math.round(rect.left + rect.width / 2 - window.innerWidth / 2)}px`,
            dy: `${Math.round(rect.top + rect.height / 2 - window.innerHeight / 2)}px`,
        };
    }, []);

    // Sinkronkan state animasi saat `open` diubah dari tombol Hero / CTA di Landing.jsx
    useEffect(() => {
        const reduced =
            typeof window !== 'undefined' &&
            window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

        if (open && animStage === 'closed') {
            clearTimers();
            setOriginOffset(measureOffset());
            if (reduced) {
                setAnimStage('open');
                return;
            }
            setAnimStage('flying');
            timersRef.current.push(setTimeout(() => setAnimStage('open'), 760));
        } else if (!open && (animStage === 'open' || animStage === 'flying')) {
            clearTimers();
            setOriginOffset(measureOffset());
            if (reduced) {
                setAnimStage('closed');
                return;
            }
            setAnimStage('closing');
            timersRef.current.push(setTimeout(() => setAnimStage('closed'), 280));
        }
    }, [open, animStage, measureOffset]);

    useEffect(() => {
        if (!hasUserSent) {
            setMessages([
                {
                    role: 'bot',
                    text: copy.greeting(stats?.totalProducts ?? 0, stats?.totalBranches ?? 0),
                    suggestions: copy.suggestions,
                },
            ]);
        }
    }, [lang, hasUserSent, copy, stats?.totalProducts, stats?.totalBranches]);

    useEffect(() => {
        if (animStage === 'open') {
            bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
        }
    }, [messages, animStage, loading]);

    useEffect(() => {
        if (open && initialPrompt) {
            setInput(initialPrompt);
        }
    }, [open, initialPrompt]);

    useEffect(() => {
        if (animStage !== 'open') return;
        const onKey = (e) => {
            if (e.key === 'Escape') setOpen(false);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [animStage, setOpen]);

    const sendMessage = async (textToSend) => {
        const clean = (textToSend ?? input).trim();
        if (!clean || loading) return;

        setHasUserSent(true);
        setInput('');
        setMessages((prev) => [...prev, { role: 'user', text: clean }]);
        setLoading(true);

        try {
            const { data } = await axios.post('/tanya-ai', { message: clean });
            setMessages((prev) => [
                ...prev,
                {
                    role: 'bot',
                    text: data.reply || copy.defaultReply,
                    suggestions: data.suggestions || [],
                },
            ]);
        } catch {
            setMessages((prev) => [
                ...prev,
                {
                    role: 'bot',
                    text: copy.errorFallback,
                    suggestions: [],
                },
            ]);
        } finally {
            setLoading(false);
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
            {/* Floating Launcher Bubble (Bottom-Right) */}
            <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40">
                <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute -inset-1.5 rounded-full bg-gradient-to-tr from-[#38BDF8]/40 via-[#E89D2C]/45 to-[#10B981]/40 blur-sm ${
                        animStage === 'closed' ? 'oi-bubble-halo' : 'opacity-0'
                    }`}
                />
                <button
                    ref={launcherRef}
                    type="button"
                    onClick={() => setOpen(true)}
                    aria-label={copy.btnOpenAria}
                    className={`relative group flex items-center gap-2.5 pl-1.5 pr-4 py-1.5 rounded-full bg-[#121A26] hover:bg-[#1E2E42] text-white shadow-xl border border-white/15 transition-all hover:-translate-y-0.5 active:scale-95 cursor-pointer ${
                        animStage !== 'closed' ? 'opacity-0 scale-75 pointer-events-none' : 'opacity-100 scale-100'
                    }`}
                >
                    <span className="relative flex items-center justify-center w-11 h-11 rounded-full bg-[#FFFBEB] ring-2 ring-[#E89D2C]/80 overflow-hidden shadow-md">
                        <img
                            src="/assets/mascot/oi-17-cs-launcher.svg"
                            alt=""
                            width={44}
                            height={44}
                            className="w-full h-full object-cover"
                        />
                        <span className="oi-pulse-dot absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-[#10B981] ring-2 ring-[#121A26]" />
                    </span>
                    <span className="text-[13.5px] font-bold tracking-tight pr-0.5">
                        {copy.btnOpenLabel}
                    </span>
                </button>
            </div>

            {/* Fly-to-Center Mascot -> Morph Open Modal */}
            {animStage !== 'closed' && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6" style={cssVars}>
                    <div
                        className={`fixed inset-0 bg-[#0B1220]/55 backdrop-blur-sm transition-opacity duration-300 ${
                            animStage === 'closing' ? 'opacity-0' : 'oi-backdrop-in'
                        }`}
                        onClick={() => setOpen(false)}
                        aria-hidden="true"
                    />

                    {(animStage === 'flying' || animStage === 'closing') && (
                        <div
                            className={`relative z-10 flex flex-col items-center pointer-events-none ${
                                animStage === 'flying' ? 'oi-fly-to-center' : 'oi-fly-back'
                            }`}
                        >
                            <div className="relative flex items-center justify-center">
                                {animStage === 'flying' && (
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
                                <div className="w-40 h-40 rounded-full bg-gradient-to-b from-[#FFFBEB] via-[#E0F2FE] to-[#BAE6FD] ring-4 ring-[#E89D2C]/80 shadow-2xl flex items-center justify-center p-1.5">
                                    <img
                                        src="/assets/mascot/oi-15-cs-water-hero.svg"
                                        alt="Oi CS AI berjalan di atas air sambil melambai"
                                        width={156}
                                        height={156}
                                        className="w-full h-full object-contain"
                                    />
                                </div>
                            </div>
                            {animStage === 'flying' && (
                                <div className="oi-greeting-pill mt-3.5 px-4 py-1.5 rounded-full bg-[#121A26]/95 border border-[#38BDF8]/40 text-[12.5px] font-bold text-white shadow-xl flex items-center gap-1.5">
                                    <Sparkles className="w-3.5 h-3.5 text-[#FCD34D]" />
                                    <span>{lang === 'en' ? 'Hi! Oi CS AI is ready to help' : 'Halo! Oi CS AI siap membantu'}</span>
                                </div>
                            )}
                        </div>
                    )}

                    {animStage === 'open' && (
                        <div
                            role="dialog"
                            aria-modal="true"
                            aria-label={copy.dialogLabel}
                            className="oi-chat-morph relative z-10 w-full max-w-[490px] max-h-[min(83dvh,610px)] flex flex-col rounded-3xl bg-white border border-[#E2E8F0] shadow-2xl overflow-hidden"
                        >
                            <div className="relative px-4 pt-3 pb-3.5 bg-gradient-to-r from-[#0F172A] via-[#15253B] to-[#0E3A4A] text-white flex items-center justify-between gap-3 overflow-hidden">
                                <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-gradient-to-r from-[#0EA5E9] via-[#10B981] to-[#FBBF24]" />
                                <div className="relative flex items-center gap-3 min-w-0">
                                    <div className="relative w-13 h-13 rounded-full bg-gradient-to-b from-[#FFFBEB] via-[#E0F2FE] to-[#BAE6FD] ring-2 ring-[#E89D2C]/80 flex items-center justify-center shrink-0">
                                        <img
                                            src="/assets/mascot/oi-15-cs-water-hero.svg"
                                            alt="Oi CS AI"
                                            width={50}
                                            height={50}
                                            className="w-12 h-12 object-contain"
                                        />
                                        <span className="oi-pulse-dot absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-[#10B981] ring-2 ring-[#0F172A]" />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="text-[14.5px] font-bold flex items-center gap-1.5">
                                            {copy.title}
                                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#10B981]/20 text-[#6EE7B7] text-[10px] font-semibold">
                                                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                                                {copy.online}
                                            </span>
                                        </div>
                                        <div className="text-[11px] text-[#CBD5E1]/90 truncate">
                                            {copy.subtitle}
                                        </div>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setOpen(false)}
                                    aria-label={copy.closeAria}
                                    className="relative p-2 rounded-xl text-[#CBD5E1] hover:text-white hover:bg-white/10 transition cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F4F6F9]">
                                {messages.map((msg, i) => (
                                    <div
                                        key={i}
                                        className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                                    >
                                        <div className={`flex items-end gap-2 max-w-full ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                                            {msg.role === 'bot' && (
                                                <div className="w-8 h-8 rounded-full bg-[#FFFBEB] ring-2 ring-[#E89D2C]/55 flex items-center justify-center overflow-hidden shrink-0 shadow-xs">
                                                    <img
                                                        src="/assets/mascot/oi-16-cs-avatar.svg"
                                                        alt="Oi CS AI"
                                                        width={32}
                                                        height={32}
                                                        className="w-full h-full object-cover"
                                                    />
                                                </div>
                                            )}
                                            <div
                                                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed shadow-sm ${
                                                    msg.role === 'user'
                                                        ? 'bg-[#121A26] text-white rounded-br-md whitespace-pre-line'
                                                        : 'bg-white text-[#334155] border border-[#E2E8F0] rounded-bl-md'
                                                }`}
                                            >
                                                {msg.role === 'bot' ? renderFormattedText(msg.text) : msg.text}
                                            </div>
                                        </div>

                                        {msg.role === 'bot' && msg.suggestions?.length > 0 && i === messages.length - 1 && !loading && (
                                            <div className="mt-2 ml-10 flex flex-wrap gap-1.5">
                                                {msg.suggestions.map((sug) => (
                                                    <button
                                                        key={sug}
                                                        type="button"
                                                        onClick={() => sendMessage(sug)}
                                                        className="px-2.5 py-1 rounded-full bg-white border border-[#E2E8F0] text-[11.5px] font-medium text-[#1E2E42] hover:border-[#D98A1C] hover:bg-[#FDF3E3] transition cursor-pointer"
                                                    >
                                                        {sug}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                ))}

                                {loading && (
                                    <div className="flex items-start">
                                        <div className="px-3.5 py-2.5 rounded-2xl rounded-bl-md bg-white border border-[#E2E8F0] text-[12.5px] text-[#64748B] flex items-center gap-2">
                                            <Sparkles className="w-3.5 h-3.5 text-[#D98A1C] animate-pulse" />
                                            {copy.thinking}
                                        </div>
                                    </div>
                                )}
                                <div ref={bottomRef} />
                            </div>

                            <div className="p-3 bg-white border-t border-[#E2E8F0]">
                                <form onSubmit={handleSubmit} className="flex items-center gap-2">
                                    <input
                                        type="text"
                                        value={input}
                                        onChange={(e) => setInput(e.target.value)}
                                        placeholder={copy.placeholder}
                                        maxLength={300}
                                        className="flex-1 px-3 py-2.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] text-[16px] sm:text-[13.5px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#D98A1C]/40 focus:border-[#D98A1C]"
                                    />
                                    <button
                                        type="submit"
                                        disabled={loading || !input.trim()}
                                        aria-label={copy.sendAria}
                                        className="w-10 h-10 rounded-xl bg-[#D98A1C] hover:bg-[#E89D2C] text-[#121A26] flex items-center justify-center shrink-0 disabled:opacity-50 transition cursor-pointer"
                                    >
                                        <Send className="w-4 h-4" />
                                    </button>
                                </form>
                                <div className="mt-2 flex items-center justify-between text-[11px] text-[#64748B]">
                                    <span>{copy.needDirect}</span>
                                    <a
                                        href={waUrl(copy.waMsg)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 font-semibold text-[#059669] hover:text-[#047857]"
                                    >
                                        {copy.continueWa}
                                        <ExternalLink className="w-3 h-3" />
                                    </a>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </>
    );
}
