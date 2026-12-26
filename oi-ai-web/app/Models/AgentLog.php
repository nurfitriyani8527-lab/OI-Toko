<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AgentLog extends Model
{
    protected $fillable = [
        'conversation_id',
        'message_id',
        'approval_request_id',
        'actor_phone',
        'actor_role',
        'tool_name',
        'input',
        'output',
        'prompt_tokens',
        'completion_tokens',
        'estimated_cost_usd',
        'latency_ms',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'input' => 'array',
            'output' => 'array',
            'estimated_cost_usd' => 'decimal:6',
        ];
    }

    public function conversation(): BelongsTo
    {
        return $this->belongsTo(Conversation::class);
    }

    public function approvalRequest(): BelongsTo
    {
        return $this->belongsTo(ApprovalRequest::class);
    }
}
