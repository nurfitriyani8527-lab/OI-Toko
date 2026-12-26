import { usePage } from '@inertiajs/react';

export default function BrandLogo({
    compact = false,
    tagline = null,
    hideTaglineOnMobile = false,
}) {
    let branding = null;
    try {
        branding = usePage()?.props?.branding;
    } catch {
        branding = null;
    }

    const appName = branding?.app_name || 'Oi AI';
    const resolvedTagline = tagline || branding?.app_tagline || 'Asisten AI WhatsApp Multi-Cabang';
    const logoUrl = branding?.logo_url || null;

    // Pecah kata terakhir agar warna aksen amber tetap elegan untuk nama kustom apa pun
    const parts = appName.trim().split(/\s+/);
    const lastWord = parts.length > 1 ? parts.pop() : '';
    const firstPart = parts.join(' ');

    return (
        <div className="flex items-center gap-2.5 sm:gap-3 select-none min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#1A2637] border border-[#2C3E55] flex items-center justify-center shrink-0 shadow-sm overflow-hidden">
                {logoUrl ? (
                    <img
                        src={logoUrl}
                        alt={appName}
                        className="w-full h-full object-cover"
                    />
                ) : (
                    <svg width="24" height="24" viewBox="0 0 32 32" fill="none" aria-hidden="true">
                        <path d="M9 11L16 7L23 11L16 15L9 11Z" stroke="#E89D2C" strokeWidth="2.2" strokeLinejoin="round" />
                        <path d="M9 16L16 20L23 16" stroke="#E89D2C" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M9 21L16 25L23 21" stroke="#5C7FA8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                        <circle cx="16" cy="7" r="2.2" fill="#E89D2C" />
                        <circle cx="9" cy="16" r="1.9" fill="#E89D2C" />
                        <circle cx="23" cy="16" r="1.9" fill="#E89D2C" />
                    </svg>
                )}
            </div>
            {!compact && (
                <div className="min-w-0 leading-tight">
                    <div className="text-[16px] sm:text-[17px] font-extrabold tracking-tight text-white truncate">
                        {firstPart}{' '}
                        {lastWord && <span className="text-[#E89D2C]">{lastWord}</span>}
                    </div>
                    <div
                        className={`text-[11px] font-medium text-[#94A3B8] truncate ${
                            hideTaglineOnMobile ? 'hidden sm:block' : ''
                        }`}
                    >
                        {resolvedTagline}
                    </div>
                </div>
            )}
        </div>
    );
}
