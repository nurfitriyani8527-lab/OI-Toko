<?php

namespace App\Http\Controllers;

use App\Models\AgentLog;
use Illuminate\Http\Request;
use Inertia\Inertia;

class AuditLogController extends Controller
{
    public function index(Request $request)
    {
        $status = $request->string('status', 'all')->toString();
        $allowedStatus = ['all', 'success', 'error', 'denied'];
        if (!in_array($status, $allowedStatus, true)) {
            $status = 'all';
        }

        $channel = $request->string('channel', 'all')->toString();
        $allowedChannels = ['all', 'voice', 'whatsapp', 'web'];
        if (!in_array($channel, $allowedChannels, true)) {
            $channel = 'all';
        }

        $logs = AgentLog::query()
            ->with('conversation:id,channel')
            ->when($status !== 'all', fn ($q) => $q->where('status', $status))
            ->when($channel !== 'all', fn ($q) => $q->whereHas('conversation', fn ($sub) => $sub->where('channel', $channel)))
            ->latest('id')
            ->paginate(25)
            ->withQueryString();

        $budgetLimit = (float) config('oi_ai.budget_limit_usd', 4.00);
        $totalSpent = (float) AgentLog::sum('estimated_cost_usd');

        $voiceHandoffs = AgentLog::whereHas('conversation', fn ($q) => $q->where('channel', 'voice'))->count();
        $whatsappCalls = AgentLog::whereHas('conversation', fn ($q) => $q->where('channel', 'whatsapp'))->count();

        return Inertia::render('AuditLogs/Index', [
            'logs' => $logs,
            'filterStatus' => $status,
            'filterChannel' => $channel,
            'metrics' => [
                'total_calls' => AgentLog::count(),
                'voice_handoffs' => $voiceHandoffs,
                'whatsapp_calls' => $whatsappCalls,
                'total_prompt_tokens' => (int) AgentLog::sum('prompt_tokens'),
                'total_completion_tokens' => (int) AgentLog::sum('completion_tokens'),
                'total_cost_usd' => round($totalSpent, 6),
                'budget_limit_usd' => $budgetLimit,
                'avg_latency_ms' => (int) round((float) AgentLog::avg('latency_ms')),
            ],
        ]);
    }
}
