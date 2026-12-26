<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class WaSession extends Model
{
    protected $fillable = [
        'instance_key',
        'status',
        'connected_phone',
        'qr_code',
        'pairing_code',
        'pending_command_id',
        'pending_command',
        'command_payload',
        'last_command_result',
        'last_error',
        'bot_version',
        'last_seen_at',
    ];

    protected function casts(): array
    {
        return [
            'command_payload' => 'array',
            'last_seen_at' => 'datetime',
        ];
    }

    public static function primary(): self
    {
        return self::firstOrCreate(
            ['instance_key' => 'primary'],
            ['status' => 'offline']
        );
    }
}
