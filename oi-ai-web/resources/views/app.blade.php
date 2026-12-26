<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    @php
        $oiBranding = app(\App\Services\AppSettingService::class)->branding();
        $oiAppName = $oiBranding['app_name'] ?? 'Oi AI';
        $oiAppTagline = $oiBranding['app_tagline'] ?? 'Asisten AI WhatsApp Multi-Cabang';
        $oiLogoUrl = $oiBranding['logo_url'] ?? null;
    @endphp
    <meta name="description" content="{{ $oiAppName }} — {{ $oiAppTagline }}">
    <title inertia>{{ $oiAppName }} — {{ $oiAppTagline }}</title>
    @if ($oiLogoUrl)
        <link rel="icon" href="{{ $oiLogoUrl }}">
    @endif
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
    @viteReactRefresh
    @vite(['resources/css/app.css', 'resources/js/app.jsx'])
    @inertiaHead
    <style>
        #app:empty {
            min-height: 100vh;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 14px;
            background: #121A26;
            color: #E2E8F0;
            font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
        }
        #app:empty::before {
            content: '';
            width: 38px;
            height: 38px;
            border-radius: 999px;
            border: 3px solid rgba(217, 138, 28, 0.25);
            border-top-color: #D98A1C;
            animation: oi-boot-spin 0.8s linear infinite;
        }
        #app:empty::after {
            content: 'Memuat {{ preg_replace("/[^a-zA-Z0-9 ._-]/", "", $oiAppName) ?: "Oi AI" }}...';
            font-size: 13.5px;
            font-weight: 600;
            letter-spacing: 0.01em;
            color: #CBD5E1;
        }
        @keyframes oi-boot-spin { to { transform: rotate(360deg); } }
    </style>
</head>
<body class="antialiased bg-[#F4F6F9] text-[#0F172A]">
    @inertia
</body>
</html>
