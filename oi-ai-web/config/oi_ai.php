<?php

return [
    'internal_api_key' => env('INTERNAL_API_KEY', ''),
    'deepseek_api_key' => env('DEEPSEEK_API_KEY', ''),
    'deepseek_base_url' => rtrim(env('DEEPSEEK_BASE_URL', 'https://api.deepseek.com'), '/'),
    'deepseek_model' => env('DEEPSEEK_MODEL', 'deepseek-chat'),
    'max_agent_iterations' => 4,
    'history_limit' => 8,
    'approval_ttl_minutes' => 15,
    'report_ttl_hours' => 24,
    'budget_limit_usd' => (float) env('AI_BUDGET_LIMIT_USD', 4.00),
    'demo_login_hint' => filter_var(env('DEMO_LOGIN_HINT', true), FILTER_VALIDATE_BOOLEAN),
    // Estimasi tarif DeepSeek Chat (USD per 1M token) untuk monitoring biaya di agent_logs
    'pricing' => [
        'input_per_million' => 0.27,
        'output_per_million' => 1.10,
    ],
    // Speech-to-Text (STT) untuk Voice Note WhatsApp & fallback rekaman browser
    // Mendukung Groq Whisper (gratis/cepat) atau OpenAI Whisper (whisper-1)
    'stt' => [
        'api_key' => env('STT_API_KEY', ''),
        'base_url' => rtrim(env('STT_BASE_URL', 'https://api.groq.com/openai/v1'), '/'),
        'model' => env('STT_MODEL', 'whisper-large-v3-turbo'),
        'language' => env('STT_LANGUAGE', 'id'),
        'max_kb' => 15360,
    ],
];
