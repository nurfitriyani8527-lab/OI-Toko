import { useMemo, useState } from 'react';
import { MapPin } from 'lucide-react';

// Accurate approximate [lat, lng] fallback for Indonesian cities/regions
const CITY_COORDS = [
    { match: ['aceh', 'banda aceh'], lat: 5.55, lng: 95.32 },
    { match: ['medan', 'kesawan', 'sumatera utara'], lat: 3.59, lng: 98.67 },
    { match: ['pekanbaru', 'riau'], lat: 0.51, lng: 101.45 },
    { match: ['padang', 'sumatera barat'], lat: -0.95, lng: 100.35 },
    { match: ['batam', 'kepulauan riau'], lat: 1.05, lng: 104.03 },
    { match: ['jambi'], lat: -1.61, lng: 103.61 },
    { match: ['palembang', 'sumatera selatan', 'sumatera'], lat: -2.99, lng: 104.76 },
    { match: ['bengkulu'], lat: -3.8, lng: 102.27 },
    { match: ['lampung', 'bandar lampung'], lat: -5.43, lng: 105.26 },
    { match: ['jakarta barat'], lat: -6.16, lng: 106.75 },
    { match: ['jakarta selatan', 'jakarta', 'dki'], lat: -6.26, lng: 106.84 },
    { match: ['bogor', 'pajajaran'], lat: -6.6, lng: 106.8 },
    { match: ['bekasi', 'jabodetabek', 'tangerang', 'depok'], lat: -6.24, lng: 107.02 },
    { match: ['bandung', 'dago', 'jawa barat'], lat: -6.91, lng: 107.61 },
    { match: ['semarang', 'simpang', 'jawa tengah'], lat: -6.99, lng: 110.42 },
    { match: ['yogyakarta', 'jogja', 'malioboro', 'sleman'], lat: -7.79, lng: 110.37 },
    { match: ['solo', 'surakarta'], lat: -7.57, lng: 110.82 },
    { match: ['surabaya', 'sidoarjo', 'jawa timur'], lat: -7.27, lng: 112.75 },
    { match: ['malang'], lat: -7.98, lng: 112.63 },
    { match: ['denpasar', 'bali'], lat: -8.65, lng: 115.22 },
    { match: ['pontianak', 'kalimantan barat'], lat: -0.02, lng: 109.34 },
    { match: ['banjarmasin', 'kalimantan selatan'], lat: -3.32, lng: 114.59 },
    { match: ['balikpapan', 'samarinda', 'kalimantan'], lat: -1.26, lng: 116.83 },
    { match: ['makassar', 'sulawesi selatan', 'sulawesi'], lat: -5.14, lng: 119.43 },
    { match: ['manado', 'sulawesi utara'], lat: 1.48, lng: 124.84 },
    { match: ['jayapura', 'papua'], lat: -2.53, lng: 140.72 },
];

// Project Indonesia [lat, lng] into SVG viewBox 820 x 340
function projectIndonesia(lat, lng) {
    const minLng = 94.5;
    const maxLng = 141.5;
    const maxLat = 6.5;
    const minLat = -11.5;

    const x = 36 + ((lng - minLng) / (maxLng - minLng)) * 748;
    const y = 26 + ((maxLat - lat) / (maxLat - minLat)) * 286;
    return {
        x: Math.max(46, Math.min(776, Number(x.toFixed(1)))),
        y: Math.max(34, Math.min(306, Number(y.toFixed(1)))),
    };
}

function resolveBranchPoint(branch, index) {
    if (
        typeof branch?.latitude === 'number' &&
        typeof branch?.longitude === 'number' &&
        branch.latitude >= -12 &&
        branch.latitude <= 7 &&
        branch.longitude >= 94 &&
        branch.longitude <= 142
    ) {
        return projectIndonesia(branch.latitude, branch.longitude);
    }

    const haystack = `${branch?.name || ''} ${branch?.city || ''} ${branch?.region || ''}`.toLowerCase();
    const found = CITY_COORDS.find((c) => c.match.some((k) => haystack.includes(k)));
    if (found) {
        // Tiny deterministic offset so neighboring Jabodetabek branches don't stack on top of each other
        const jitterX = ((index % 3) - 1) * 5;
        const jitterY = (((index + 1) % 3) - 1) * 4;
        const pt = projectIndonesia(found.lat, found.lng);
        return { x: Number((pt.x + jitterX).toFixed(1)), y: Number((pt.y + jitterY).toFixed(1)) };
    }

    // Default central Nusantara spread
    return projectIndonesia(-6.2, 106.8 + (index % 5) * 1.4);
}

// Lightweight stylized mini Oi Bot head SVG placed directly on the map
function MiniOiPin({ x, y, delay = '0s' }) {
    return (
        <g transform={`translate(${x - 13}, ${y - 34})`} className="pointer-events-none">
            <g className="oi-map-hop" style={{ animationDelay: delay }}>
                <rect x="0" y="3" width="26" height="23" rx="8" fill="#F59E0B" stroke="#0F172A" strokeWidth="2.2" />
                <line x1="13" y1="3" x2="13" y2="-2" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" />
                <circle cx="13" cy="-3" r="2.6" fill="#10B981" stroke="#0F172A" strokeWidth="1.5" />
                <rect x="4" y="7.5" width="18" height="12" rx="4.5" fill="#FFF8EB" stroke="#0F172A" strokeWidth="1.6" />
                <circle cx="9.5" cy="13" r="1.8" fill="#0F172A" />
                <circle cx="16.5" cy="13" r="1.8" fill="#0F172A" />
                <path d="M10.5 16.5 Q13 18.8 15.5 16.5" fill="none" stroke="#0F172A" strokeWidth="1.6" strokeLinecap="round" />
            </g>
        </g>
    );
}

export default function IndonesiaArchipelagoMap({
    branches = [],
    activeBranchId = null,
    onSelectBranch = null,
    compact = false,
    lang = 'id',
}) {
    const [hoveredId, setHoveredId] = useState(null);

    const plotted = useMemo(() => {
        const list = (branches.length > 0
            ? branches
            : [
                  { id: 'f1', name: 'Medan Kesawan', city: 'Medan', region: 'Sumatera' },
                  { id: 'f2', name: 'Palembang Pusat', city: 'Palembang', region: 'Sumatera' },
                  { id: 'f3', name: 'Jakarta Selatan', city: 'Jakarta', region: 'Jabodetabek' },
                  { id: 'f4', name: 'Bandung Dago', city: 'Bandung', region: 'Jawa Barat' },
                  { id: 'f5', name: 'Semarang Simpang', city: 'Semarang', region: 'Jawa Tengah' },
                  { id: 'f6', name: 'Surabaya Timur', city: 'Surabaya', region: 'Jawa Timur' },
              ]
        ).map((b, i) => ({
            ...b,
            ...resolveBranchPoint(b, i),
        }));

        // Sort west-to-east so jumping arcs flow naturally across the archipelago
        return list.sort((a, b) => a.x - b.x);
    }, [branches]);

    // Build hopping arcs connecting distinct hubs west -> east (max 7 clean arcs so it stays crisp & ultra-light)
    const arcs = useMemo(() => {
        if (plotted.length < 2) return [];
        // Pick spatially separated hubs (> 22px apart) for clean hopping curves
        const hubs = [];
        for (const p of plotted) {
            const last = hubs[hubs.length - 1];
            if (!last || Math.hypot(p.x - last.x, p.y - last.y) >= 24) {
                hubs.push(p);
            }
        }
        const links = [];
        for (let i = 0; i < hubs.length - 1 && links.length < 7; i++) {
            const a = hubs[i];
            const b = hubs[i + 1];
            const mx = (a.x + b.x) / 2;
            const dist = Math.hypot(b.x - a.x, b.y - a.y);
            const lift = Math.min(72, Math.max(28, dist * 0.42));
            const my = Math.min(a.y, b.y) - lift;
            links.push({
                id: `${a.id}-${b.id}`,
                d: `M ${a.x} ${a.y} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${b.x} ${b.y}`,
                dur: `${(2.6 + (i % 3) * 0.55).toFixed(2)}s`,
                begin: `${(i * 0.45).toFixed(2)}s`,
            });
        }
        return links;
    }, [plotted]);

    // Pick up to 3 evenly spaced hubs for cute hopping mini Oi mascots
    const mascotHubs = useMemo(() => {
        if (plotted.length === 0) return [];
        const picks = [];
        const indices =
            plotted.length >= 3
                ? [0, Math.floor(plotted.length / 2), plotted.length - 1]
                : [0];
        const seen = new Set();
        for (const idx of indices) {
            const p = plotted[idx];
            if (p && !seen.has(p.id)) {
                seen.add(p.id);
                picks.push(p);
            }
        }
        return picks;
    }, [plotted]);

    const highlighted =
        plotted.find((b) => b.id === hoveredId) ||
        plotted.find((b) => b.id === activeBranchId) ||
        plotted[Math.min(1, plotted.length - 1)] ||
        null;

    return (
        <div className="relative w-full select-none">
            <svg
                viewBox="0 0 820 340"
                className={`w-full h-auto block ${compact ? 'max-h-[220px]' : 'max-h-[300px]'}`}
                role="img"
                aria-label={
                    lang === 'en'
                        ? 'Interactive Indonesia archipelago branch network map'
                        : 'Peta interaktif jaringan cabang se-Indonesia'
                }
            >
                <defs>
                    <linearGradient id="idLandGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#2C4968" />
                        <stop offset="100%" stopColor="#1D334D" />
                    </linearGradient>
                    <linearGradient id="idArcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#10B981" />
                        <stop offset="50%" stopColor="#FCD34D" />
                        <stop offset="100%" stopColor="#F59E0B" />
                    </linearGradient>
                    <radialGradient id="idGlow" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.2" />
                        <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
                    </radialGradient>
                </defs>

                {/* Subtle Ocean Radar Glow & Latitude Lines */}
                <ellipse cx="360" cy="185" rx="340" ry="135" fill="url(#idGlow)" />
                <g stroke="#FFFFFF" strokeOpacity="0.06" strokeDasharray="4 8" strokeWidth="1">
                    <line x1="28" y1="95" x2="792" y2="95" />
                    <line x1="28" y1="180" x2="792" y2="180" />
                    <line x1="28" y1="265" x2="792" y2="265" />
                </g>

                {/* INDONESIA ARCHIPELAGO SILHOUETTE (Clean, Recognizable, Ultra-Light) */}
                <g fill="url(#idLandGrad)" stroke="#5B89B8" strokeWidth="1.8" strokeLinejoin="round">
                    {/* Sumatera */}
                    <path d="M52,44 L76,46 L108,74 L138,108 L164,132 L190,156 L210,186 L218,214 L196,219 L174,194 L148,164 L118,136 L88,102 L60,68 Z" />
                    {/* Bangka & Belitung */}
                    <path d="M196,158 L208,162 L206,174 L194,170 Z" />
                    <path d="M214,172 L224,175 L222,184 L213,181 Z" />
                    {/* Jawa */}
                    <path d="M222,226 L262,228 L308,236 L352,240 L398,244 L426,252 L422,264 L388,264 L344,262 L298,256 L252,248 L220,240 Z" />
                    {/* Madura */}
                    <path d="M398,236 L422,238 L420,245 L396,243 Z" />
                    {/* Bali, Lombok, Sumbawa, Flores, Sumba, Timor */}
                    <path d="M432,256 L448,258 L446,267 L430,264 Z" />
                    <path d="M454,259 L468,261 L466,269 L453,267 Z" />
                    <path d="M474,262 L498,264 L496,272 L473,270 Z" />
                    <path d="M506,264 L544,266 L542,274 L504,272 Z" />
                    <path d="M494,280 L516,284 L512,292 L490,287 Z" />
                    <path d="M542,286 L576,278 L578,288 L544,296 Z" />
                    {/* Kalimantan */}
                    <path d="M308,116 L342,96 L382,78 L422,74 L446,96 L450,132 L434,166 L418,196 L382,202 L346,192 L318,176 L302,148 Z" />
                    {/* Sulawesi (K-shape) */}
                    <path d="M484,126 L516,118 L556,112 L564,120 L534,130 L512,136 L514,154 L538,152 L542,162 L512,168 L528,196 L520,210 L504,192 L496,214 L484,218 L478,196 L484,164 L478,144 Z" />
                    {/* Halmahera & Seram (Maluku) */}
                    <path d="M590,118 L606,112 L614,128 L602,144 L592,138 Z" />
                    <path d="M598,174 L636,178 L634,190 L596,186 Z" />
                    {/* Papua */}
                    <path d="M648,140 L674,134 L692,150 L718,148 L758,158 L792,166 L792,246 L762,238 L732,216 L706,198 L684,192 L666,174 L650,162 Z" />
                </g>

                {/* Island Name Labels (subtle, clean) */}
                <g fill="#94A3B8" fillOpacity="0.45" fontSize="9.5" fontWeight="700" letterSpacing="1.4">
                    <text x="86" y="168">SUMATERA</text>
                    <text x="292" y="282">JAWA</text>
                    <text x="352" y="148">KALIMANTAN</text>
                    <text x="488" y="236">SULAWESI</text>
                    <text x="712" y="196">PAPUA</text>
                </g>

                {/* Animated Hopping Arcs ("Lompat-lompat antar cabang") */}
                <g fill="none">
                    {arcs.map((arc) => (
                        <g key={arc.id}>
                            <path
                                d={arc.d}
                                stroke="url(#idArcGrad)"
                                strokeWidth="2.2"
                                strokeOpacity="0.32"
                                strokeLinecap="round"
                            />
                            <path
                                d={arc.d}
                                stroke="url(#idArcGrad)"
                                strokeWidth="2.2"
                                strokeDasharray="6 9"
                                strokeLinecap="round"
                                className="oi-map-arc-flow"
                            />
                            {/* Hopping glowing packet dot */}
                            <circle r="3.8" fill="#FCD34D" stroke="#121A26" strokeWidth="1.2">
                                <animateMotion
                                    dur={arc.dur}
                                    begin={arc.begin}
                                    repeatCount="indefinite"
                                    path={arc.d}
                                />
                            </circle>
                        </g>
                    ))}
                </g>

                {/* Active Branch Pins + Crisp City Badges */}
                {plotted.map((branch, idx) => {
                    const isFocused = highlighted?.id === branch.id;
                    const showLabel =
                        isFocused ||
                        idx === 0 ||
                        idx === plotted.length - 1 ||
                        /palembang|bandung|semarang|surabaya|medan|jakarta/i.test(branch.city || '');
                    return (
                        <g
                            key={branch.id}
                            transform={`translate(${branch.x}, ${branch.y})`}
                            onMouseEnter={() => setHoveredId(branch.id)}
                            onMouseLeave={() => setHoveredId(null)}
                            onClick={() => onSelectBranch && onSelectBranch(branch)}
                            className="cursor-pointer"
                            role="button"
                            tabIndex={0}
                            aria-label={`${branch.name} (${branch.city})`}
                            onKeyDown={(e) => {
                                if ((e.key === 'Enter' || e.key === ' ') && onSelectBranch) {
                                    e.preventDefault();
                                    onSelectBranch(branch);
                                }
                            }}
                        >
                            {/* Halo Ring */}
                            <circle
                                r={isFocused ? 13 : 8}
                                fill={isFocused ? '#F59E0B' : '#10B981'}
                                opacity={isFocused ? 0.3 : 0.2}
                                className={isFocused ? 'oi-map-ping' : ''}
                            />
                            {/* Core Pin */}
                            <circle
                                r={isFocused ? 6.2 : 4.5}
                                fill={isFocused ? '#FCD34D' : '#34D399'}
                                stroke="#0F172A"
                                strokeWidth="2"
                            />
                            {showLabel && (
                                <text
                                    x="0"
                                    y={idx % 2 === 0 ? 18 : -11}
                                    textAnchor="middle"
                                    fill={isFocused ? '#FCD34D' : '#E2E8F0'}
                                    fontSize={isFocused ? '10.5' : '9'}
                                    fontWeight="800"
                                    style={{ paintOrder: 'stroke', stroke: '#0F172A', strokeWidth: '3px' }}
                                >
                                    {branch.city || branch.name}
                                </text>
                            )}
                        </g>
                    );
                })}

                {/* Cute Hopping Mini Oi Mascots across key islands */}
                {mascotHubs.map((hub, idx) => (
                    <MiniOiPin
                        key={`oi-hub-${hub.id}`}
                        x={hub.x}
                        y={hub.y}
                        delay={`${idx * 0.45}s`}
                    />
                ))}
            </svg>

            {/* Active / Hovered Branch Floating Pill */}
            {highlighted && (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#0F172A]/85 border border-white/12 text-[12px]">
                    <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2 h-2 rounded-full bg-[#10B981] oi-pulse-dot shrink-0" />
                        <MapPin className="w-3.5 h-3.5 text-[#FCD34D] shrink-0" />
                        <span className="font-bold text-white truncate">{highlighted.name}</span>
                        <span className="text-[#94A3B8] truncate hidden sm:inline">
                            · {highlighted.city} ({highlighted.region})
                        </span>
                    </div>
                    <span className="text-[11px] font-semibold text-[#FCD34D] shrink-0">
                        {plotted.length} {lang === 'en' ? 'Active Branches' : 'Cabang Aktif'}
                    </span>
                </div>
            )}
        </div>
    );
}
