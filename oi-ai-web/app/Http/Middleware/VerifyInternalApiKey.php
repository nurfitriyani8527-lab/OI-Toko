<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class VerifyInternalApiKey
{
    public function handle(Request $request, Closure $next): Response
    {
        $expected = (string) config('oi_ai.internal_api_key', '');
        $provided = (string) $request->header('X-Internal-API-Key', '');

        if ($expected === '' || $provided === '' || !hash_equals($expected, $provided)) {
            return response()->json([
                'message' => 'Unauthorized internal API request.',
            ], 401);
        }

        return $next($request);
    }
}
