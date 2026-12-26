import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    BarElement,
    LineElement,
    PointElement,
    ArcElement,
    Filler,
    Tooltip,
    Legend,
} from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import { formatRp, formatRpCompact } from '../lib/format';

ChartJS.register(
    CategoryScale,
    LinearScale,
    BarElement,
    LineElement,
    PointElement,
    ArcElement,
    Filler,
    Tooltip,
    Legend
);

const BRANCH_COLORS = ['#1E2E42', '#0EA5E9', '#F59E0B'];
const BRANCH_HOVER_COLORS = ['#2A4365', '#38BDF8', '#FBBF24'];

const SHARED_LEGEND_STYLE = {
    boxWidth: 10,
    boxHeight: 10,
    usePointStyle: true,
    pointStyle: 'rectRounded',
    padding: 18,
    font: { family: 'Plus Jakarta Sans', size: 12, weight: '600' },
    color: '#334155',
};

function formatCompactWeekLabel(raw) {
    if (typeof raw !== 'string') return raw;
    const match = raw.match(/Minggu\s*(\d+)\s*\(([^)]+)\)/i);
    if (match) {
        return [`M${match[1]}`, match[2]];
    }
    return raw;
}

function SquareLegend({ items }) {
    return (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3.5 mb-1">
            {items.map((item) => (
                <div key={item.label} className="inline-flex items-center gap-2 text-[12px] font-semibold text-[#334155]">
                    <span
                        className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                        style={{ backgroundColor: item.color }}
                        aria-hidden="true"
                    />
                    <span>{item.label}</span>
                </div>
            ))}
        </div>
    );
}

export function BranchRevenueChart({ branchRevenue }) {
    const labels = (branchRevenue?.labels ?? []).map(formatCompactWeekLabel);
    const series = branchRevenue?.series ?? [];
    const legendItems = series.map((s, idx) => ({
        label: s.name,
        color: BRANCH_COLORS[idx % BRANCH_COLORS.length],
    }));

    const data = {
        labels,
        datasets: series.map((s, idx) => ({
            label: s.name,
            data: s.data,
            backgroundColor: BRANCH_COLORS[idx % BRANCH_COLORS.length],
            hoverBackgroundColor: BRANCH_HOVER_COLORS[idx % BRANCH_HOVER_COLORS.length],
            borderRadius: 8,
            borderSkipped: 'bottom',
            maxBarThickness: 24,
            barPercentage: 0.74,
            categoryPercentage: 0.64,
        })),
    };

    const options = {
        responsive: true,
        maintainAspectRatio: false,
        animation: {
            duration: 900,
            easing: 'easeOutQuart',
        },
        interaction: { mode: 'index', intersect: false },
        layout: {
            padding: { top: 8, right: 8, bottom: 2, left: 0 },
        },
        plugins: {
            legend: { display: false },
            tooltip: {
                backgroundColor: '#121A26',
                titleColor: '#F8FAFC',
                bodyColor: '#E2E8F0',
                padding: 12,
                cornerRadius: 10,
                displayColors: true,
                boxWidth: 9,
                boxHeight: 9,
                usePointStyle: true,
                pointStyle: 'rectRounded',
                callbacks: {
                    title: (items) => {
                        const raw = branchRevenue?.labels?.[items[0]?.dataIndex] ?? '';
                        return raw;
                    },
                    label: (ctx) => ` ${ctx.dataset.label}: ${formatRp(ctx.parsed.y)}`,
                },
            },
        },
        scales: {
            x: {
                grid: { display: false },
                border: { color: '#E2E8F0' },
                ticks: {
                    color: '#64748B',
                    padding: 8,
                    maxRotation: 0,
                    autoSkip: false,
                    font: { family: 'Plus Jakarta Sans', size: 11.5, weight: '600' },
                },
            },
            y: {
                border: { display: false, dash: [4, 4] },
                grid: { color: '#F1F5F9', tickLength: 0 },
                ticks: {
                    maxTicksLimit: 5,
                    padding: 10,
                    color: '#64748B',
                    font: { family: 'Plus Jakarta Sans', size: 11 },
                    callback: (v) => formatRpCompact(v),
                },
            },
        },
    };

    return (
        <div className="w-full">
            <SquareLegend items={legendItems} />
            <div className="h-[248px] w-full">
                <Bar data={data} options={options} />
            </div>
        </div>
    );
}

export function DemandForecastChart({ forecast }) {
    const actual = forecast?.actual_weeks ?? [];
    const projected = forecast?.forecast_weeks ?? [];

    const labels = [
        ...actual.map((w) => w.label.replace(/^W/, 'M')),
        ...projected.map((w) => w.label.replace(/^W/, 'M')),
    ];

    const actualSeries = [
        ...actual.map((w) => w.actual_revenue),
        ...projected.map(() => null),
    ];

    // Sambung titik W4 ke W5 agar garis tren mulus
    const lastActual = actual.length > 0 ? actual[actual.length - 1].actual_revenue : null;
    const forecastSeries = [
        ...actual.map((_, i) => (i === actual.length - 1 ? lastActual : null)),
        ...projected.map((w) => w.estimated_revenue),
    ];
    const upperBand = [
        ...actual.map((_, i) => (i === actual.length - 1 ? lastActual : null)),
        ...projected.map((w) => w.upper_revenue),
    ];
    const lowerBand = [
        ...actual.map((_, i) => (i === actual.length - 1 ? lastActual : null)),
        ...projected.map((w) => w.lower_revenue),
    ];

    const data = {
        labels,
        datasets: [
            {
                label: 'Batas Atas Estimasi',
                data: upperBand,
                borderColor: 'transparent',
                backgroundColor: 'rgba(251, 146, 60, 0.16)',
                fill: '+1',
                pointRadius: 0,
                tension: 0.36,
            },
            {
                label: 'Batas Bawah Estimasi',
                data: lowerBand,
                borderColor: 'transparent',
                backgroundColor: 'transparent',
                pointRadius: 0,
                tension: 0.36,
            },
            {
                label: 'Penjualan Aktual (M1–M4)',
                data: actualSeries,
                borderColor: '#0284C7',
                backgroundColor: 'rgba(14, 165, 233, 0.13)',
                fill: 'origin',
                borderWidth: 2.8,
                pointRadius: 4.5,
                pointHoverRadius: 7,
                pointBackgroundColor: '#0284C7',
                pointBorderColor: '#FFFFFF',
                pointBorderWidth: 2,
                tension: 0.32,
            },
            {
                label: 'Prediksi Mingguan (M5–M8)',
                data: forecastSeries,
                borderColor: '#F59E0B',
                backgroundColor: '#FB7185',
                borderWidth: 2.8,
                borderDash: [6, 5],
                pointRadius: 4.8,
                pointHoverRadius: 7.5,
                pointBackgroundColor: '#FB7185',
                pointBorderColor: '#FFFFFF',
                pointBorderWidth: 2,
                tension: 0.34,
            },
        ],
    };

    const options = {
        responsive: true,
        maintainAspectRatio: false,
        animation: {
            duration: 1050,
            easing: 'easeOutQuart',
        },
        interaction: { mode: 'index', intersect: false },
        layout: {
            padding: { top: 8, right: 10, bottom: 2, left: 0 },
        },
        plugins: {
            legend: { display: false },
            tooltip: {
                backgroundColor: '#121A26',
                padding: 12,
                cornerRadius: 10,
                displayColors: true,
                boxWidth: 9,
                boxHeight: 9,
                usePointStyle: true,
                pointStyle: 'rectRounded',
                filter: (item) => !item.dataset.label.startsWith('Batas ') && item.parsed.y !== null,
                callbacks: {
                    label: (ctx) => ` ${ctx.dataset.label}: ${formatRp(ctx.parsed.y)}`,
                },
            },
        },
        scales: {
            x: {
                grid: { display: false },
                border: { color: '#E2E8F0' },
                ticks: {
                    color: '#64748B',
                    padding: 8,
                    font: { family: 'Plus Jakarta Sans', size: 11.5, weight: '600' },
                },
            },
            y: {
                border: { display: false },
                grid: { color: '#F1F5F9', tickLength: 0 },
                ticks: {
                    maxTicksLimit: 5,
                    padding: 10,
                    color: '#64748B',
                    font: { family: 'Plus Jakarta Sans', size: 11 },
                    callback: (v) => formatRpCompact(v),
                },
            },
        },
    };

    return (
        <div className="w-full">
            <SquareLegend
                items={[
                    { label: 'Penjualan Aktual (M1–M4)', color: '#0284C7' },
                    { label: 'Prediksi Mingguan (M5–M8)', color: '#F59E0B' },
                    { label: 'Rentang Estimasi', color: '#FDBA74' },
                ]}
            />
            <div className="h-[248px] w-full">
                <Line data={data} options={options} />
            </div>
        </div>
    );
}

export function StockHealthDoughnutChart({ health }) {
    const safe = health?.safe_count ?? 0;
    const low = health?.low_count ?? 0;
    const empty = health?.empty_count ?? 0;
    const total = safe + low + empty;
    const safePct = total > 0 ? Math.round((safe / total) * 100) : 100;

    const data = {
        labels: ['Stok Aman', 'Menipis', 'Kosong (0)'],
        datasets: [
            {
                data: total > 0 ? [safe, low, empty] : [1, 0, 0],
                backgroundColor: ['#10B981', '#F59E0B', '#F43F5E'],
                hoverBackgroundColor: ['#059669', '#D97706', '#E11D48'],
                borderWidth: 3,
                borderColor: '#FFFFFF',
                hoverOffset: 6,
            },
        ],
    };

    const options = {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '68%',
        animation: {
            duration: 900,
            easing: 'easeOutQuart',
        },
        plugins: {
            legend: {
                position: 'bottom',
                labels: {
                    ...SHARED_LEGEND_STYLE,
                    padding: 14,
                    font: { family: 'Plus Jakarta Sans', size: 11.5, weight: '600' },
                },
            },
            tooltip: {
                backgroundColor: '#121A26',
                padding: 10,
                cornerRadius: 8,
                callbacks: {
                    label: (ctx) => `${ctx.label}: ${ctx.parsed} item stok`,
                },
            },
        },
    };

    return (
        <div className="relative h-[220px] w-full">
            <Doughnut data={data} options={options} />
            <div className="pointer-events-none absolute inset-x-0 top-[41%] -translate-y-1/2 flex flex-col items-center justify-center">
                <span className="text-[22px] font-extrabold text-[#121A26] tabular-nums leading-none">
                    {safePct}%
                </span>
                <span className="text-[10.5px] font-bold text-[#059669] mt-0.5">
                    Stok Aman
                </span>
            </div>
        </div>
    );
}

export function BranchAssetBarChart({ branches }) {
    const rows = Array.isArray(branches) ? branches.slice(0, 8) : [];
    const palette = ['#0EA5E9', '#10B981', '#6366F1', '#1E2E42', '#38BDF8', '#14B8A6', '#818CF8', '#334155'];
    const hoverPalette = ['#38BDF8', '#34D399', '#818CF8', '#2A4365', '#7DD3FC', '#2DD4BF', '#A5B4FC', '#475569'];

    const data = {
        labels: rows.map((b) => b.branch_name),
        datasets: [
            {
                label: 'Nilai Aset Stok',
                data: rows.map((b) => b.asset_value),
                backgroundColor: rows.map((b, i) => (b.is_selected ? '#F59E0B' : palette[i % palette.length])),
                hoverBackgroundColor: rows.map((b, i) => (b.is_selected ? '#FBBF24' : hoverPalette[i % hoverPalette.length])),
                borderRadius: 7,
                maxBarThickness: 24,
            },
        ],
    };

    const options = {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        animation: {
            duration: 920,
            easing: 'easeOutQuart',
        },
        plugins: {
            legend: { display: false },
            tooltip: {
                backgroundColor: '#121A26',
                padding: 10,
                cornerRadius: 8,
                callbacks: {
                    label: (ctx) => {
                        const row = rows[ctx.dataIndex];
                        return ` ${formatRp(ctx.parsed.x)} (${row?.share_pct ?? 0}% total)`;
                    },
                },
            },
        },
        scales: {
            x: {
                border: { display: false },
                grid: { color: '#EEF2F6' },
                ticks: {
                    color: '#64748B',
                    font: { family: 'Plus Jakarta Sans', size: 10.5 },
                    callback: (v) => formatRpCompact(v),
                },
            },
            y: {
                grid: { display: false },
                ticks: {
                    color: '#0F172A',
                    font: { family: 'Plus Jakarta Sans', size: 11, weight: '600' },
                },
            },
        },
    };

    return (
        <div className="h-[258px] w-full">
            <Bar data={data} options={options} />
        </div>
    );
}
