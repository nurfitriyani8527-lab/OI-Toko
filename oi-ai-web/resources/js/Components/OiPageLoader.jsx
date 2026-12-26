import { useEffect, useRef, useState } from 'react';
import { router } from '@inertiajs/react';

/**
 * Maskot Oi Bot naik pelangi — di-inline langsung sebagai SVG JSX agar tampil 0ms
 * tanpa pernah flash kosong/putih saat transisi halaman Inertia!
 */
export function RainbowLoaderMascot({ className = 'w-[220px] h-[156px]' }) {
    return (
        <svg
            viewBox="0 0 280 200"
            width="280"
            height="200"
            role="img"
            aria-label="Oi Bot naik pelangi"
            className={`select-none ${className}`}
        >
            {/* Lengkungan pelangi berkilau dari kiri bawah ke kanan atas */}
            <g fill="none" strokeLinecap="round">
                <path d="M22 152 Q122 108 248 118" stroke="#FB7185" strokeWidth="11" opacity="0.92" />
                <path d="M24 160 Q124 116 248 126" stroke="#F0A42E" strokeWidth="10" opacity="0.95" />
                <path d="M26 168 Q126 124 248 134" stroke="#FCD34D" strokeWidth="10" opacity="0.95" />
                <path d="M28 176 Q128 132 248 142" stroke="#10B981" strokeWidth="10" opacity="0.92" />
                <path d="M30 184 Q130 140 248 150" stroke="#38BDF8" strokeWidth="9.5" opacity="0.92" />
                <path d="M34 156 Q124 114 236 122" stroke="#FFFFFF" strokeWidth="3" opacity="0.72" className="oild-trail" />
            </g>

            {/* Awan lembut kiri & kanan */}
            <g className="oild-cloud-l">
                <path
                    d="M18 178 A16 16 0 0 1 46 166 A18 18 0 0 1 78 170 A13 13 0 0 1 88 184 H22 A12 12 0 0 1 18 178 Z"
                    fill="#FFFFFF"
                    stroke="#CBD5E1"
                    strokeWidth="3"
                />
            </g>
            <g className="oild-cloud-r">
                <path
                    d="M206 156 A13 13 0 0 1 228 146 A16 16 0 0 1 258 150 A11 11 0 0 1 266 162 H208 A9 9 0 0 1 206 156 Z"
                    fill="#FFFFFF"
                    stroke="#CBD5E1"
                    strokeWidth="3"
                />
            </g>

            {/* Bintang & kilauan */}
            <g className="oild-sp1">
                <path
                    d="M72 52 Q72 60 80 60 Q72 60 72 68 Q72 60 64 60 Q72 60 72 52Z"
                    fill="#FCD34D"
                    stroke="#121A26"
                    strokeWidth="2"
                    strokeLinejoin="round"
                />
            </g>
            <g className="oild-sp2">
                <path
                    d="M228 46 Q228 55 237 55 Q228 55 228 64 Q228 55 219 55 Q228 55 228 46Z"
                    fill="#10B981"
                    stroke="#121A26"
                    strokeWidth="2"
                    strokeLinejoin="round"
                />
            </g>
            <g className="oild-sp3">
                <path
                    d="M206 86 Q206 91 211 91 Q206 91 206 96 Q206 91 201 91 Q206 91 206 86Z"
                    fill="#FB7185"
                    stroke="#121A26"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                />
            </g>

            {/* Oi Bot berselancar ceria di atas pelangi */}
            <g className="oild-surf">
                {/* Papan awan di bawah sepatu */}
                <ellipse cx="146" cy="134" rx="34" ry="8" fill="#FFFFFF" stroke="#121A26" strokeWidth="4" />

                {/* Jubah navy-emerald berkibar */}
                <g className="oild-cape">
                    <path
                        d="M122 86 C96 90, 74 102, 66 122 Q98 120 124 108 Z"
                        fill="#1E2E42"
                        stroke="#121A26"
                        strokeWidth="3.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                    <path d="M116 95 C98 100, 82 108, 76 116" fill="none" stroke="#10B981" strokeWidth="4" strokeLinecap="round" />
                </g>

                {/* Kaki selancar */}
                <rect x="128" y="114" width="11" height="17" rx="5.5" fill="#1E2E42" stroke="#121A26" strokeWidth="3.8" />
                <rect x="153" y="114" width="11" height="17" rx="5.5" fill="#1E2E42" stroke="#121A26" strokeWidth="3.8" />

                {/* Tangan kiri menyeimbangkan */}
                <path d="M114 96 Q96 92 88 80" fill="none" stroke="#121A26" strokeWidth="11" strokeLinecap="round" />
                <path d="M114 96 Q96 92 88 80" fill="none" stroke="#F0A42E" strokeWidth="4.5" strokeLinecap="round" />
                <circle cx="88" cy="79" r="7" fill="#FFF8EB" stroke="#121A26" strokeWidth="3.8" />

                {/* Tangan kanan melambai semangat */}
                <g className="oild-arm">
                    <path d="M174 96 Q192 82 196 64" fill="none" stroke="#121A26" strokeWidth="11" strokeLinecap="round" />
                    <path d="M174 96 Q192 82 196 64" fill="none" stroke="#F0A42E" strokeWidth="4.5" strokeLinecap="round" />
                    <circle cx="196" cy="63" r="7.5" fill="#FFF8EB" stroke="#121A26" strokeWidth="3.8" />
                </g>

                {/* Antena emerald */}
                <line x1="145" y1="50" x2="145" y2="36" stroke="#121A26" strokeWidth="5" strokeLinecap="round" />
                <circle cx="145" cy="31" r="7.5" fill="#10B981" stroke="#121A26" strokeWidth="3.8" />
                <circle cx="142.5" cy="28.5" r="2.2" fill="#FFFFFF" opacity="0.9" />

                {/* Badan rounded-square khas Oi Bot */}
                <rect x="110" y="50" width="70" height="72" rx="20" fill="#F0A42E" stroke="#121A26" strokeWidth="5" />
                <path d="M130 56 H160 Q171 56 173 68 H117 Q119 56 130 56Z" fill="#FCD58D" opacity="0.65" />
                <rect x="122" y="102" width="46" height="12" rx="6" fill="#1E2E42" stroke="#121A26" strokeWidth="3.8" />
                <circle cx="145" cy="108" r="3.4" fill="#10B981" />

                {/* Visor wajah krem */}
                <rect x="121" y="64" width="48" height="34" rx="13" fill="#FFF8EB" stroke="#121A26" strokeWidth="3.8" />
                <ellipse cx="129" cy="88" rx="4.5" ry="2.8" fill="#F59E92" opacity="0.75" />
                <ellipse cx="161" cy="88" rx="4.5" ry="2.8" fill="#F59E92" opacity="0.75" />

                {/* Mata berkedip ceria */}
                <g className="oild-eyes">
                    <ellipse cx="135" cy="79" rx="4.4" ry="5.5" fill="#121A26" />
                    <circle cx="136.5" cy="76.8" r="1.6" fill="#FFFFFF" />
                    <ellipse cx="155" cy="79" rx="4.4" ry="5.5" fill="#121A26" />
                    <circle cx="156.5" cy="76.8" r="1.6" fill="#FFFFFF" />
                </g>

                {/* Senyum lebar */}
                <path
                    d="M137 88 Q145 96 153 88"
                    fill="#121A26"
                    stroke="#121A26"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
                <path d="M140 90.5 Q145 94 150 90.5" fill="#F06B6B" />
            </g>
        </svg>
    );
}

/**
 * Global Inertia Loading Overlay memakai maskot inline Oi Bot naik pelangi + bar shimmer pelangi.
 * Muncul seketika 0ms tanpa blank image saat perpindahan halaman > 140ms!
 */
export default function OiPageLoader() {
    const [visible, setVisible] = useState(false);
    const [isEn, setIsEn] = useState(false);
    const delayTimerRef = useRef(null);

    useEffect(() => {
        const readLang = () => {
            try {
                setIsEn(window.localStorage.getItem('oi_lang') === 'en');
            } catch {
                setIsEn(false);
            }
        };

        const unbindStart = router.on('start', (event) => {
            const visit = event?.detail?.visit;
            const url = visit?.url?.pathname || '';
            const currentPath = typeof window !== 'undefined' ? window.location.pathname : '';
            const isPartialReload = Array.isArray(visit?.only) && visit.only.length > 0;
            const isSamePageFilter = Boolean(url && currentPath && url === currentPath);
            // Jangan blok layar dengan popup pelangi saat polling background, partial reload, atau filter/tab di halaman yang sama
            if (isPartialReload || isSamePageFilter || url.includes('/whatsapp/state') || url.includes('/inventory/data')) return;

            readLang();
            if (delayTimerRef.current) clearTimeout(delayTimerRef.current);
            delayTimerRef.current = setTimeout(() => {
                setVisible(true);
            }, 140);
        });

        const clearAll = () => {
            if (delayTimerRef.current) {
                clearTimeout(delayTimerRef.current);
                delayTimerRef.current = null;
            }
            setVisible(false);
        };

        const unbindFinish = router.on('finish', clearAll);
        const unbindCancel = router.on('cancel', clearAll);
        const unbindError = router.on('error', clearAll);

        return () => {
            clearAll();
            unbindStart();
            unbindFinish();
            unbindCancel();
            unbindError();
        };
    }, []);

    if (!visible) return null;

    return (
        <div
            role="status"
            aria-live="polite"
            className="fixed inset-0 z-[100] bg-[#121A26]/72 backdrop-blur-sm flex items-center justify-center p-4"
        >
            <div className="oi-enter bg-gradient-to-b from-[#F0F9FF] via-white to-[#FFFBEB] border border-white/80 rounded-3xl px-7 py-5 shadow-[0_24px_60px_rgba(12,18,28,0.45)] flex flex-col items-center text-center max-w-[310px] w-full">
                <RainbowLoaderMascot className="w-[228px] h-[162px] -mt-2" />
                <div className="-mt-1 text-[15px] font-extrabold text-[#121A26]">
                    {isEn ? 'Hang on, loading...' : 'Sebentar ya, lagi memuat...'}
                </div>
                <div className="text-[12px] text-slate-500 mt-0.5 leading-snug">
                    {isEn
                        ? 'Connecting Oi AI multi-branch data'
                        : 'Menghubungkan data multi-cabang Oi AI'}
                </div>
                <div className="mt-4 w-full h-2.5 rounded-full bg-slate-200/80 overflow-hidden">
                    <div className="h-full w-2/3 rounded-full oi-loader-bar" />
                </div>
            </div>
        </div>
    );
}
