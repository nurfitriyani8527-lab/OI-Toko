import { useEffect, useRef } from 'react';

// 180x90 World Land Mask bitmap (diambil dari referensi dot-matrix index.php, 0 KB dependensi eksternal)
const WORLD_MASK =
    'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAfAP8HAAAAAAAAAAAAAAAAAAAAAADo//z//wcAAAAAAAACAAAAAAAAAAAAhvvw//8PAPABAAAAwAMAAAAAAAAAwADkw////wEABAAAAABgAAAAAAAAAADAUT8A/v8PAAAAAAwA/j8AuAEAAAAAcBHtDcD/fwAAAAAwAPz/fwMAABCAAQD5w/wD8P8FAAAcAIL7//9//xOAAP/ff0668QD/HwAA+A8At///////v3/w/////x8++B8AAOD/1//7////////jP////+/+AE/gAcAn9f//////////w/w/////wEs4AEAAHz+////////////gL////8HeAAcAADg5///////////9ADgAf7/f4AnAAAAAH78////////H0QAAAiA//8f8AcAAIBB4////////38ADwAQAOD//5//AQAAHAT/////////A3AAAAAA/v//+T8AAGDz//////////8DAQAAAMD/////AwAAsP//////////LwAAAAAA6P///2IAAAD+//////////8CAAAAAAD///8/CAAA4P//////////JwAAAAAA8P///wYAAAD+/unz/////z8AAAAAAAD///8HAAAA/pgPPP//////MQAAAAAA8P//PwAAAMBD9v7n/////wcBAAAAAAD///8AAAAAPkD7f/7///8hEAAAAAAA4P//DwAAAIDhAv/n////f8YAAAAAAAD8//8AAAAA+AdE//////8jDwAAAAAAgP//AwAAAMD/APD/////PxgAAAAAAADw/x8AAAAA/n/v//////8HAAAAAAAAAPwDAgAAAOD////7////fwAAAAAAAACgHyAAAACA//9/f/7///8DAAAAAAAAAPQBAAAAAPj//+cv+P//PwAAAAAAAAAAHjAAAADA/////g/+//8EAAAAAAAAAOBhCAAAAP7//99/4D//AAAAAAAAAAAAPAMEAADA////+Qf84BcAAAAAAAAAAAA/AAAAAPz//58fgAf+QAAAAAAAAAAAAA8AAADg////ewA4gA8EAAAAAAAAAADAAAAAAPz//38BgAP4QQAAAAAAAAAAAAgPAADA////zwAwgAwQAAAAAAAAAAAA9Q8AAPj///8HAAVIAAAAAAAAAAAAAID/AQAA////fwBAAAAQAAAAAAAAAAAA+P8AAGDh//8DAAA0GAAAAAAAAAAAAID/HwAAAPj/HwAAgMIBAAAAAAAAAAAA/P8BAACA//8AAAAYXgAAAAAAAAAAAMD/fwAAAPz/BwAAAOOBAQAAAAAAAAAA/P8/AACA/z8AAABgbtQBAAAAAAAAAOD//w8AAPD/AwAAAAQIeAAAAAAAAAAA/P//AQAA/z8AAACAA4APAQAAAAAAAID//w8AAPD/AwAAAAARsEAAAAAAAAAA+P9/AAAA/j8AAAAAAAAAAAAAAAAAAAD//wcAAPD/QwAAAACAIwAAAAAAAAAA8P9/AAAA/z8EAAAAAD8GIAAAAAAAAAD8/wMAAPD/cQAAAAD4ZwAAAAAAAAAAgP8/AAAA/w8HAAAAgP8HAAAAAAAAAAD4/wMAAOD/MAAAAAD//wEBAAAAAAAAgP8PAAAA/g8DAAAA+P8fAAAAAAAAAAD4PwAAAOB/EAAAAID//wMAAAAAAAAAgP8DAAAA/AMAAAAA+P9/AAAAAAAAAAD8HwAAAMA/AAAAAID//wcAAAAAAAAAwP8BAAAA+AEAAAAA8P9/AAAAAAAAAAD8DwAAAIAPAAAAAAAP/gMAAAAAAAAAwB8AAAAAAAAAAAAAEIAfAAEAAAAAAAD+AwAAAAAAAAAAAAAA8AEgAAAAAAAA4AcAAAAAAAAAAAAAAAAAAAYAAAAAAABeAAAAAAAAAAAAAAAAwAAwAAAAAAAAwAMAAAAAAAAAAAAAAAAIgAEAAAAAAAAeAAAAAAAAAAAAAAAAAAAMAAAAAAAA4AEAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAAAAAAAAAAABAAAAAAAAAAAAAAAAcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAAAAAAAB4AEDwn/8HAAAAAAAAAAAwAAAAAACA/P/h/////w8AAAAAAAAAwAcAAAD4////z///////PwAAAAAAHALwAACA//////////////8HAADw/y///wMAAP7/////////////HwAA+P///38AAID///////////////8AAPL/////BwAO////////////////DwAA8P////8HEPD//////////////z8AAOD/////////////////////////H/AfwP//////////////////////////////////////////////////////////////////////////////////////';

const HUBS = [
    { name: 'Jakarta', lat: -6.21, lon: 106.85, primary: true },
    { name: 'Palembang', lat: -2.97, lon: 104.77, primary: true },
    { name: 'Surabaya', lat: -7.25, lon: 112.75 },
    { name: 'Makassar', lat: -5.14, lon: 119.43 },
    { name: 'Singapura', lat: 1.35, lon: 103.82 },
    { name: 'Tokyo', lat: 35.68, lon: 139.69 },
    { name: 'Sydney', lat: -33.87, lon: 151.21 },
    { name: 'Dubai', lat: 25.2, lon: 55.27 },
    { name: 'London', lat: 51.51, lon: -0.13 },
    { name: 'New York', lat: 40.71, lon: -74.01 },
];

// Busur koneksi jaringan data AI memancar dari Indonesia ke berbagai titik dunia
const ARCS = [
    { from: 0, to: 1, color: '#10B981', speed: 0.24, offset: 0.0 },   // Jakarta -> Palembang
    { from: 0, to: 2, color: '#E89D2C', speed: 0.22, offset: 0.18 },  // Jakarta -> Surabaya
    { from: 0, to: 3, color: '#10B981', speed: 0.2, offset: 0.35 },   // Jakarta -> Makassar
    { from: 0, to: 4, color: '#10B981', speed: 0.26, offset: 0.12 },  // Jakarta -> Singapura
    { from: 0, to: 5, color: '#E89D2C', speed: 0.18, offset: 0.42 },  // Jakarta -> Tokyo
    { from: 0, to: 6, color: '#38BDF8', speed: 0.19, offset: 0.65 },  // Jakarta -> Sydney
    { from: 1, to: 7, color: '#E89D2C', speed: 0.16, offset: 0.28 },  // Palembang -> Dubai
    { from: 0, to: 8, color: '#10B981', speed: 0.13, offset: 0.52 },  // Jakarta -> London
    { from: 0, to: 9, color: '#E89D2C', speed: 0.11, offset: 0.78 },  // Jakarta -> New York
];

function createLandMask() {
    const bin = atob(WORLD_MASK);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return (lat, lon) => {
        const i = ((Math.floor((lon + 180) / 2) % 180) + 180) % 180;
        const j = Math.min(89, Math.max(0, Math.floor((90 - lat) / 2)));
        const k = j * 180 + i;
        return (bytes[k >> 3] >> (k & 7)) & 1;
    };
}

export default function WorldNetworkCanvas({ className = '', compact = false, opacity = 0.85 }) {
    const canvasRef = useRef(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return undefined;
        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;

        const isLand = createLandMask();
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const LAT0 = 76;
        const LAT1 = -56;
        // Geser bujur agar kepulauan Indonesia tampil di tengah celah hero & terhubung busur ke Asia, Australia, Timur Tengah, Eropa, dan Amerika
        const LON_SHIFT = compact ? -55 : -106;

        let W = 0;
        let H = 0;
        let dpr = 1;
        let pts = [];
        let hubCoords = [];
        let rafId = 0;
        const mouse = { x: -9999, y: -9999 };
        let tStart = performance.now();

        const project = (lat, lon, Wm, Hm, mx, my) => {
            const adjLon = (((lon + 180 + LON_SHIFT) % 360) + 360) % 360 - 180;
            return {
                x: mx + ((adjLon + 180) / 360) * Wm,
                y: my + ((LAT0 - lat) / (LAT0 - LAT1)) * Hm,
            };
        };

        const build = () => {
            W = canvas.clientWidth;
            H = canvas.clientHeight;
            if (!W || !H) return false;
            dpr = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width = Math.round(W * dpr);
            canvas.height = Math.round(H * dpr);

            const Wm = compact ? Math.max(W * 1.9, H * 2.5) : Math.max(W * 0.98, H * 2.02);
            const Hm = (Wm * (LAT0 - LAT1)) / 360;
            const mx = (W - Wm) / 2;
            const my = (H - Hm) / 2 + (compact ? 14 : -18);
            const gap = W < 640 ? 10 : compact ? 11 : 12;

            pts = [];
            for (let y = Math.max(0, my); y <= Math.min(H, my + Hm); y += gap) {
                const lat = LAT0 - ((y - my) / Hm) * (LAT0 - LAT1);
                if (lat > 80 || lat < -56) continue;
                for (let x = 0; x <= W; x += gap) {
                    const lonShiftRaw = -180 + ((x - mx) / Wm) * 360 - LON_SHIFT;
                    const lon = (((lonShiftRaw + 180) % 360) + 360) % 360 - 180;
                    if (isLand(lat, lon)) {
                        const isIndo = lat >= -12 && lat <= 8 && lon >= 94 && lon <= 142;
                        pts.push({ hx: x, hy: y, x, y, vx: 0, vy: 0, isIndo });
                    }
                }
            }

            hubCoords = HUBS.map((h) => ({ ...h, ...project(h.lat, h.lon, Wm, Hm, mx, my) }));
            return true;
        };

        const drawFrame = (now) => {
            if (!W || !H) return;
            const elapsed = Math.max(0, (now - tStart) / 1000);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, W, H);

            // Gelombang radar halus memancar dari Jakarta Indonesia
            const idn = hubCoords[0];
            if (idn && !reduced) {
                for (let w = 0; w < 2; w++) {
                    const phase = (((elapsed * 0.28 + w * 0.5) % 1) + 1) % 1;
                    const rad = phase * Math.min(W, H) * 0.78;
                    if (rad > 0.5) {
                        ctx.beginPath();
                        ctx.arc(idn.x, idn.y, rad, 0, Math.PI * 2);
                        ctx.strokeStyle = `rgba(16, 185, 129, ${(1 - phase) * 0.28})`;
                        ctx.lineWidth = 1.5;
                        ctx.stroke();
                    }
                }
            }

            // Gambar dot-matrix benua jelas tapi tetap elegan (tidak menutupi teks hero!)
            const rBase = W < 640 ? 1.7 : 2.0;
            const reach = 78;
            ctx.fillStyle = compact ? 'rgba(148, 163, 184, 0.26)' : 'rgba(148, 163, 184, 0.34)';
            ctx.beginPath();
            for (const p of pts) {
                if (p.isIndo) continue;
                if (!reduced) {
                    const dx = p.x - mouse.x;
                    const dy = p.y - mouse.y;
                    if (Math.abs(dx) < reach && Math.abs(dy) < reach) {
                        const d = Math.hypot(dx, dy);
                        if (d < reach && d > 0.01) {
                            const f = (1 - d / reach) * 0.9;
                            p.vx += (dx / d) * f;
                            p.vy += (dy / d) * f;
                        }
                    }
                    p.vx += (p.hx - p.x) * 0.06;
                    p.vy += (p.hy - p.y) * 0.06;
                    p.vx *= 0.84;
                    p.vy *= 0.84;
                    p.x += p.vx;
                    p.y += p.vy;
                }
                ctx.moveTo(p.x + rBase, p.y);
                ctx.arc(p.x, p.y, rBase, 0, Math.PI * 2);
            }
            ctx.fill();

            // Sorot kepulauan Indonesia dengan titik Emerald terang!
            const indoPulse = reduced ? 0.9 : 0.78 + 0.22 * Math.sin(elapsed * 2.2);
            ctx.fillStyle = `rgba(52, 211, 153, ${indoPulse.toFixed(3)})`;
            ctx.beginPath();
            for (const p of pts) {
                if (!p.isIndo) continue;
                ctx.moveTo(p.x + rBase + 0.8, p.y);
                ctx.arc(p.x, p.y, rBase + 0.8, 0, Math.PI * 2);
            }
            ctx.fill();

            // Gambar busur koneksi Indonesia -> kota dunia (animasi titik cahaya berjalan!)
            for (const arc of ARCS) {
                const a = hubCoords[arc.from];
                const b = hubCoords[arc.to];
                if (!a || !b) continue;
                const dist = Math.hypot(b.x - a.x, b.y - a.y);
                if (dist > W * 0.95) continue;
                const mxArc = (a.x + b.x) / 2;
                const myArc = (a.y + b.y) / 2 - Math.min(165, dist * 0.38);

                ctx.beginPath();
                ctx.moveTo(a.x, a.y);
                ctx.quadraticCurveTo(mxArc, myArc, b.x, b.y);
                ctx.strokeStyle = arc.color === '#10B981'
                    ? 'rgba(52, 211, 153, 0.55)'
                    : arc.color === '#38BDF8'
                        ? 'rgba(56, 189, 248, 0.48)'
                        : 'rgba(232, 157, 44, 0.56)';
                ctx.lineWidth = 1.8;
                ctx.stroke();

                if (!reduced) {
                    const t = (((elapsed * arc.speed + arc.offset) % 1) + 1) % 1;
                    const inv = 1 - t;
                    const px = inv * inv * a.x + 2 * inv * t * mxArc + t * t * b.x;
                    const py = inv * inv * a.y + 2 * inv * t * myArc + t * t * b.y;

                    const tPrev = Math.max(0, t - 0.16);
                    const invP = 1 - tPrev;
                    const qx = invP * invP * a.x + 2 * invP * tPrev * mxArc + tPrev * tPrev * b.x;
                    const qy = invP * invP * a.y + 2 * invP * tPrev * myArc + tPrev * tPrev * b.y;
                    const grad = ctx.createLinearGradient(qx, qy, px, py);
                    grad.addColorStop(0, 'rgba(255,255,255,0)');
                    grad.addColorStop(1, arc.color);
                    ctx.beginPath();
                    ctx.moveTo(qx, qy);
                    ctx.lineTo(px, py);
                    ctx.strokeStyle = grad;
                    ctx.lineWidth = 2.8;
                    ctx.lineCap = 'round';
                    ctx.stroke();

                    ctx.beginPath();
                    ctx.arc(px, py, 3.2, 0, Math.PI * 2);
                    ctx.fillStyle = '#FFFFFF';
                    ctx.fill();
                    ctx.beginPath();
                    ctx.arc(px, py, 8, 0, Math.PI * 2);
                    ctx.fillStyle = arc.color === '#10B981' ? 'rgba(16, 185, 129, 0.42)' : 'rgba(232, 157, 44, 0.42)';
                    ctx.fill();
                }
            }

            // Pin titik kota bercahaya tanpa teks koordinat/IP agar tampilan hero tetap bersih
            for (const h of hubCoords) {
                if (h.x < 10 || h.x > W - 10 || h.y < 14 || h.y > H - 14) continue;
                const pulse = reduced ? 1 : Math.max(0.2, 0.7 + 0.3 * Math.sin(elapsed * 3 + h.lon));
                if (h.primary) {
                    ctx.beginPath();
                    ctx.arc(h.x, h.y, 10 * pulse, 0, Math.PI * 2);
                    ctx.fillStyle = 'rgba(232, 157, 44, 0.28)';
                    ctx.fill();
                }
                ctx.beginPath();
                ctx.arc(h.x, h.y, h.primary ? 4.0 : 2.7, 0, Math.PI * 2);
                ctx.fillStyle = h.primary ? '#E89D2C' : '#34D399';
                ctx.fill();
            }
        };

        const loop = (now) => {
            if (!document.hidden) {
                drawFrame(now);
            }
            if (!reduced) {
                rafId = window.requestAnimationFrame(loop);
            }
        };

        const onPointerMove = (e) => {
            const rect = canvas.getBoundingClientRect();
            mouse.x = e.clientX - rect.left;
            mouse.y = e.clientY - rect.top;
        };
        const onPointerLeave = () => {
            mouse.x = -9999;
            mouse.y = -9999;
        };
        const onResize = () => {
            if (build() && reduced) {
                drawFrame(performance.now());
            }
        };

        if (build()) {
            drawFrame(performance.now());
            if (!reduced) {
                rafId = window.requestAnimationFrame(loop);
            }
        }

        window.addEventListener('resize', onResize, { passive: true });
        window.addEventListener('pointermove', onPointerMove, { passive: true });
        document.documentElement.addEventListener('pointerleave', onPointerLeave);

        return () => {
            if (rafId) window.cancelAnimationFrame(rafId);
            window.removeEventListener('resize', onResize);
            window.removeEventListener('pointermove', onPointerMove);
            document.documentElement.removeEventListener('pointerleave', onPointerLeave);
        };
    }, [compact]);

    return (
        <canvas
            ref={canvasRef}
            aria-hidden="true"
            style={{ opacity }}
            className={`pointer-events-none select-none w-full h-full block ${className}`}
        />
    );
}
