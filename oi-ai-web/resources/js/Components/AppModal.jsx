import { useEffect } from 'react';
import { X } from 'lucide-react';

export default function AppModal({ open, onClose, title, subtitle, icon: Icon, children, footer, maxWidth = 'max-w-lg' }) {
    useEffect(() => {
        if (!open) return;
        const onKey = (e) => {
            if (e.key === 'Escape') onClose?.();
        };
        document.addEventListener('keydown', onKey);
        document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('keydown', onKey);
            document.body.style.overflow = '';
        };
    }, [open, onClose]);

    if (!open) return null;

    return (
        <div
            className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-0 md:p-4 bg-[#121A26]/60 backdrop-blur-[6px]"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose?.();
            }}
            role="dialog"
            aria-modal="true"
            aria-label={title}
        >
            <div
                className={`oi-enter w-full ${maxWidth} bg-white rounded-t-2xl md:rounded-2xl border border-[#E2E8F0] shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden`}
            >
                {/* Mobile bottom-sheet drag pill */}
                <div className="flex justify-center pt-2.5 pb-1 md:hidden">
                    <span className="w-10 h-1 rounded-full bg-slate-300" />
                </div>

                {/* Header */}
                <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#E2E8F0]">
                    <div className="flex items-start gap-3 min-w-0">
                        {Icon && (
                            <div className="w-9 h-9 rounded-lg bg-[#FDF3E3] text-[#9A5D0A] flex items-center justify-center shrink-0">
                                <Icon className="w-5 h-5" />
                            </div>
                        )}
                        <div className="min-w-0">
                            <h3 className="text-[16px] font-bold text-[#0F172A] truncate">{title}</h3>
                            {subtitle && <p className="text-[12.5px] text-slate-500 mt-0.5">{subtitle}</p>}
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                        aria-label="Tutup dialog"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Body */}
                <div className="px-5 py-4 overflow-y-auto flex-1">{children}</div>

                {/* Sticky Footer */}
                {footer && (
                    <div className="px-5 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
                        {footer}
                    </div>
                )}
            </div>
        </div>
    );
}
