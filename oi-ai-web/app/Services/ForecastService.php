<?php

namespace App\Services;

use App\Models\Order;
use App\Models\Product;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class ForecastService
{
    /**
     * Hitung estimasi permintaan berbasis Moving Average 4 minggu kalender penuh terakhir
     * (mengecualikan minggu berjalan yang belum tutup).
     */
    public function computeWeeklyForecast(?int $branchId = null, ?int $productId = null): array
    {
        $endOfLastFullWeek = Carbon::now()->startOfWeek()->subSecond();
        $weeks = [];

        for ($i = 3; $i >= 0; $i--) {
            $start = Carbon::now()->startOfWeek()->subWeeks($i + 1);
            $end = $start->copy()->endOfWeek();

            $revenueQuery = Order::query()
                ->where('status', 'completed')
                ->whereBetween('completed_at', [$start, $end]);

            $qtyQuery = DB::table('order_items')
                ->join('orders', 'orders.id', '=', 'order_items.order_id')
                ->where('orders.status', 'completed')
                ->whereBetween('orders.completed_at', [$start, $end]);

            if ($branchId) {
                $revenueQuery->where('branch_id', $branchId);
                $qtyQuery->where('orders.branch_id', $branchId);
            }
            if ($productId) {
                $qtyQuery->where('order_items.product_id', $productId);
            }

            $rev = (float) $revenueQuery->sum('total');
            $qty = (float) $qtyQuery->sum('order_items.quantity');

            $weeks[] = [
                'label' => 'W' . (4 - $i),
                'range' => $start->format('d M') . ' - ' . $end->format('d M'),
                'actual_revenue' => round($rev, 2),
                'actual_qty' => round($qty, 2),
            ];
        }

        // Moving average 4 minggu + tren linear lembut untuk proyeksi W5-W8 (berlabel Estimasi)
        $revenues = array_column($weeks, 'actual_revenue');
        $qtys = array_column($weeks, 'actual_qty');

        $avgRevenue = count($revenues) > 0 ? array_sum($revenues) / count($revenues) : 0;
        $avgQty = count($qtys) > 0 ? array_sum($qtys) / count($qtys) : 0;

        $firstHalfRev = ($revenues[0] + $revenues[1]) / 2;
        $secondHalfRev = ($revenues[2] + $revenues[3]) / 2;
        $growthRatio = $firstHalfRev > 0 ? max(-0.12, min(0.18, ($secondHalfRev - $firstHalfRev) / $firstHalfRev / 2)) : 0.04;

        $forecast = [];
        $rollingRev = $revenues;
        $rollingQty = $qtys;

        for ($w = 5; $w <= 8; $w++) {
            $baseRev = array_sum(array_slice($rollingRev, -4)) / 4;
            $baseQty = array_sum(array_slice($rollingQty, -4)) / 4;
            $projRev = round($baseRev * (1 + $growthRatio), 2);
            $projQty = round($baseQty * (1 + $growthRatio), 2);

            $rollingRev[] = $projRev;
            $rollingQty[] = $projQty;

            $forecast[] = [
                'label' => 'W' . $w,
                'estimated_revenue' => $projRev,
                'estimated_qty' => $projQty,
                'lower_revenue' => round($projRev * 0.90, 2),
                'upper_revenue' => round($projRev * 1.10, 2),
            ];
        }

        $w5GrowthPct = $avgRevenue > 0
            ? round((($forecast[0]['estimated_revenue'] - ($revenues[3] ?: $avgRevenue)) / ($revenues[3] ?: $avgRevenue)) * 100, 1)
            : 0;

        $weeklyEstRev = (float) ($forecast[0]['estimated_revenue'] ?? $avgRevenue);
        $weeklyEstQty = (float) ($forecast[0]['estimated_qty'] ?? $avgQty);
        $dailyEstRev = round($weeklyEstRev / 7, 2);
        $dailyEstQty = round($weeklyEstQty / 7, 2);
        $monthlyEstRev = round(array_sum(array_column($forecast, 'estimated_revenue')), 2);
        $monthlyEstQty = round(array_sum(array_column($forecast, 'estimated_qty')), 2);
        $yearlyEstRev = round($dailyEstRev * 365, 2);
        $yearlyEstQty = round($dailyEstQty * 365, 2);

        return [
            'method' => 'Moving Average 4 Minggu Kalender Penuh',
            'is_estimate' => true,
            'period_end' => $endOfLastFullWeek->toDateString(),
            'actual_weeks' => $weeks,
            'forecast_weeks' => $forecast,
            'avg_weekly_revenue' => round($avgRevenue, 2),
            'avg_weekly_qty' => round($avgQty, 2),
            'projected_4w_qty' => $monthlyEstQty,
            'projected_4w_revenue' => $monthlyEstRev,
            'w5_delta_pct' => $w5GrowthPct,
            'horizons' => [
                'daily' => [
                    'label' => 'Per Hari',
                    'estimated_revenue' => $dailyEstRev,
                    'estimated_qty' => $dailyEstQty,
                    'lower_revenue' => round($dailyEstRev * 0.90, 2),
                    'upper_revenue' => round($dailyEstRev * 1.10, 2),
                ],
                'weekly' => [
                    'label' => 'Per Minggu',
                    'estimated_revenue' => round($weeklyEstRev, 2),
                    'estimated_qty' => round($weeklyEstQty, 2),
                    'lower_revenue' => round($weeklyEstRev * 0.90, 2),
                    'upper_revenue' => round($weeklyEstRev * 1.10, 2),
                ],
                'monthly' => [
                    'label' => 'Per Bulan (4 Minggu)',
                    'estimated_revenue' => $monthlyEstRev,
                    'estimated_qty' => $monthlyEstQty,
                    'lower_revenue' => round($monthlyEstRev * 0.90, 2),
                    'upper_revenue' => round($monthlyEstRev * 1.10, 2),
                ],
                'yearly' => [
                    'label' => 'Per Tahun (365 Hari)',
                    'estimated_revenue' => $yearlyEstRev,
                    'estimated_qty' => $yearlyEstQty,
                    'lower_revenue' => round($yearlyEstRev * 0.90, 2),
                    'upper_revenue' => round($yearlyEstRev * 1.10, 2),
                ],
            ],
        ];
    }

    public function forecastSingleProduct(string $productNameOrId, ?int $branchId = null): ?array
    {
        $product = is_numeric($productNameOrId)
            ? Product::find((int) $productNameOrId)
            : Product::where('name', 'like', '%' . trim($productNameOrId) . '%')->first();

        if (!$product) {
            return null;
        }

        $calc = $this->computeWeeklyForecast($branchId, $product->id);

        return [
            'product_id' => $product->id,
            'product_name' => $product->name,
            'unit' => $product->unit,
            'label' => 'Estimasi',
            'method' => $calc['method'],
            'last_4_weeks_qty' => array_column($calc['actual_weeks'], 'actual_qty'),
            'estimated_next_week_qty' => $calc['forecast_weeks'][0]['estimated_qty'] ?? 0,
            'estimated_next_4_weeks_qty' => $calc['projected_4w_qty'],
        ];
    }
}
