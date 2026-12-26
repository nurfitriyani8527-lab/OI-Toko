import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';

/**
 * Reusable searchable combobox for large option lists (100+ branches / regions / products).
 * Options shape: [{ value: string|number, label: string, sublabel?: string }]
 */
export default function SearchableSelect({
    value,
    onChange,
    options = [],
    placeholder = 'Pilih...',
    allLabel = null,
    searchPlaceholder = 'Ketik untuk mencari...',
    ariaLabel,
    disabled = false,
    className = '',
    icon: Icon = null,
}) {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const rootRef = useRef(null);
    const inputRef = useRef(null);

    const selected = useMemo(
        () => options.find((opt) => String(opt.value) === String(value)) ?? null,
        [options, value]
    );

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return options;
        return options.filter(
            (opt) =>
                String(opt.label || '').toLowerCase().includes(q) ||
                String(opt.sublabel || '').toLowerCase().includes(q)
        );
    }, [options, query]);

    useEffect(() => {
        if (!open) return;
        const onClickOutside = (e) => {
            if (rootRef.current && !rootRef.current.contains(e.target)) {
                setOpen(false);
                setQuery('');
            }
        };
        const onKeyDown = (e) => {
            if (e.key === 'Escape') {
                setOpen(false);
                setQuery('');
            }
        };
        document.addEventListener('mousedown', onClickOutside);
        document.addEventListener('keydown', onKeyDown);
        const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
        return () => {
            window.clearTimeout(timer);
            document.removeEventListener('mousedown', onClickOutside);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [open]);

    const handleSelect = (val) => {
        onChange?.(val);
        setOpen(false);
        setQuery('');
    };

    const hasValue = value !== '' && value !== null && value !== undefined;

    return (
        <div ref={rootRef} className={`relative ${className}`}>
            <button
                type="button"
                disabled={disabled}
                aria-label={ariaLabel || placeholder}
                aria-expanded={open}
                aria-haspopup="listbox"
                onClick={() => !disabled && setOpen((v) => !v)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border bg-white text-[13px] transition cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                    open
                        ? 'border-[#D98A1C] ring-2 ring-[#FDF3E3]'
                        : hasValue
                          ? 'border-[#D98A1C]/60 text-[#121A26]'
                          : 'border-[#E2E8F0] hover:border-slate-300 text-slate-600'
                }`}
            >
                <span className="flex items-center gap-2 min-w-0">
                    {Icon && <Icon className="w-4 h-4 text-slate-400 shrink-0" />}
                    <span className={`truncate font-semibold ${selected ? 'text-[#121A26]' : 'text-slate-600'}`}>
                        {selected ? selected.label : allLabel || placeholder}
                    </span>
                </span>
                <span className="flex items-center gap-1 shrink-0">
                    {allLabel && hasValue && !disabled && (
                        <span
                            role="button"
                            tabIndex={0}
                            aria-label="Hapus pilihan"
                            onClick={(e) => {
                                e.stopPropagation();
                                handleSelect('');
                            }}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    handleSelect('');
                                }
                            }}
                            className="p-0.5 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-700"
                        >
                            <X className="w-3.5 h-3.5" />
                        </span>
                    )}
                    <ChevronDown
                        className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                            open ? 'rotate-180 text-[#D98A1C]' : ''
                        }`}
                    />
                </span>
            </button>

            {open && (
                <div
                    role="listbox"
                    className="oi-enter absolute left-0 right-0 mt-1.5 z-40 rounded-xl border border-[#E2E8F0] bg-white shadow-xl overflow-hidden min-w-[230px]"
                >
                    <div className="p-2 border-b border-[#F1F5F9] bg-[#F8FAFC]">
                        <div className="relative">
                            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                                ref={inputRef}
                                type="text"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder={searchPlaceholder}
                                className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-[12.5px] text-[#121A26] placeholder:text-slate-400 focus:outline-none focus:border-[#D98A1C]"
                            />
                        </div>
                    </div>

                    <div className="max-h-60 overflow-y-auto p-1">
                        {allLabel && (
                            <button
                                type="button"
                                role="option"
                                aria-selected={!hasValue}
                                onClick={() => handleSelect('')}
                                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left text-[12.5px] transition cursor-pointer ${
                                    !hasValue
                                        ? 'bg-[#FDF3E3] text-[#8A5308] font-bold'
                                        : 'text-slate-700 hover:bg-[#F4F6F9] font-medium'
                                }`}
                            >
                                <span>{allLabel}</span>
                                {!hasValue && <Check className="w-3.5 h-3.5 text-[#D98A1C]" />}
                            </button>
                        )}

                        {filtered.length === 0 ? (
                            <div className="px-3 py-5 text-center text-[12px] text-slate-400">
                                Tidak ada pilihan yang cocok.
                            </div>
                        ) : (
                            filtered.map((opt) => {
                                const isActive = String(opt.value) === String(value);
                                return (
                                    <button
                                        key={String(opt.value)}
                                        type="button"
                                        role="option"
                                        aria-selected={isActive}
                                        onClick={() => handleSelect(opt.value)}
                                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left transition cursor-pointer ${
                                            isActive
                                                ? 'bg-[#FDF3E3] text-[#8A5308]'
                                                : 'text-[#121A26] hover:bg-[#F4F6F9]'
                                        }`}
                                    >
                                        <span className="min-w-0">
                                            <span className={`block text-[12.5px] truncate ${isActive ? 'font-bold' : 'font-semibold'}`}>
                                                {opt.label}
                                            </span>
                                            {opt.sublabel && (
                                                <span className="block text-[11px] text-slate-400 truncate">
                                                    {opt.sublabel}
                                                </span>
                                            )}
                                        </span>
                                        {isActive && <Check className="w-3.5 h-3.5 text-[#D98A1C] shrink-0" />}
                                    </button>
                                );
                            })
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
