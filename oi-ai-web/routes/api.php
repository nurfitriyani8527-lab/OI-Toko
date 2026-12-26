<?php

use App\Http\Controllers\Api\InternalWhatsAppController;
use Illuminate\Support\Facades\Route;

Route::prefix('internal/wa')
    ->middleware(['internal.key'])
    ->group(function () {
        Route::post('/incoming', [InternalWhatsAppController::class, 'incoming'])
            ->middleware('throttle:wa-incoming');
        Route::post('/incoming-audio', [InternalWhatsAppController::class, 'incomingAudio'])
            ->middleware('throttle:wa-incoming');
        Route::post('/status', [InternalWhatsAppController::class, 'updateStatus']);
        Route::get('/command', [InternalWhatsAppController::class, 'getCommand']);
        Route::post('/command/ack', [InternalWhatsAppController::class, 'ackCommand']);
    });
