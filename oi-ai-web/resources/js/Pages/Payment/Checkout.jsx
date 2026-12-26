import { useRef, useState } from 'react';
import { Head, Link, useForm } from '@inertiajs/react';
import { toast, Toaster } from 'sonner';
import {
    CheckCircle2,
    Clock,
    Copy,
    CreditCard,
    ImagePlus,
    MapPin,
    QrCode,
    Receipt,
    Search,
    ShieldCheck,
    Upload,
    XCircle,
} from 'lucide-react';
import BrandLogo from '../../Components/BrandLogo';
import { formatDateTime, formatRp } from '../../lib/format';

const STEPS = [
    { key: 'created', label: 'Pesanan Dibuat' },
    { key: 'uploaded', label: 'Bukti Diunggah' },
    { key: 'verified', label: 'ACC Pemilik' },
];

function getStepIndex(status) {
    if (status === 'completed' || status === 'approved') return 3;
    if (status === 'awaiting_verification') return 2;
    return 1;
}

export default function Checkout({ order, paymentInfo, token }) {
    const [method, setMethod] = useState(
        order.payment_method || (paymentInfo?.has_qris ? 'qris' : 'transfer')
    );
    const [previewUrl, setPreviewUrl] = useState(null);
    const [clientErr, setClientErr] = useState('');
    const fileInputRef = useRef(null);

    const { data, setData, post, processing, errors, reset } = useForm({
        payment_method: order.payment_method || (paymentInfo?.has_qris ? 'qris' : 'transfer'),
        proof: null,
        note: '',
    });

    const stepIdx = getStepIndex(order.status);
    const isPaid = order.status === 'completed' || order.status === 'approved';
    const isRejected = order.status === 'rejected';
    const isAwaitingAcc = order.status === 'awaiting_verification';

    const copyText = (val, label) => {
        navigator.clipboard?.writeText(val).then(
            () => toast.success(`${label} berhasil disalin!`),
            () => toast.error('Gagal menyalin teks.')
        );
    };

    const handleMethodChange = (next) => {
        setMethod(next);
        setData('payment_method', next);
    };

    const handleFileChange = (e) => {
        const file = e.target.files?.[0];
        setClientErr('');
        if (!file) return;
        const okTypes = ['image/jpeg', 'image/png', 'image/webp'];
        if (!okTypes.includes(file.type)) {
            setClientErr('File wajib berupa gambar JPG, PNG, atau WEBP.');
            return;
        }
        if (file.size > 4 * 1024 * 1024) {
            setClientErr('Ukuran foto bukti maksimal 4 MB.');
            return;
        }
        setData('proof', file);
        setPreviewUrl(URL.createObjectURL(file));
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        setClientErr('');
        if (!data.proof) {
            setClientErr('Pilih foto bukti pembayaran terlebih dahulu.');
            return;
        }
        post(`/bayar/${token}/upload`, {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                toast.success('Bukti pembayaran terkirim! Menunggu ACC Pemilik.');
                reset('proof', 'note');
                setPreviewUrl(null);
                if (fileInputRef.current) fileInputRef.current.value = '';
            },
            onError: () => {
                toast.error('Gagal mengunggah bukti pembayaran.');
            },
        });
    };

    return (
        <div className="min-h-screen bg-[#F4F6F9] text-[#0F172A]">
            <Head title={`Bayar Invoice ${order.invoice_code}`} />
            <Toaster position="top-right" richColors closeButton />

            {/* Top Bar */}
            <header className="bg-[#0E1622] text-white border-b border-white/[0.08]">
                <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
                    <Link href="/">
                        <BrandLogo hideTaglineOnMobile />
                    </Link>
                    <Link
                        href={`/cek-pesanan?invoice=${encodeURIComponent(order.invoice_code)}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-[12.5px] font-semibold text-[#E2E8F0] transition"
                    >
                        <Search className="w-3.5 h-3.5 text-[#E89D2C]" />
                        Cek Status Invoice
                    </Link>
                </div>
            </header>

            <main className="max-w-5xl mx-auto px-4 sm:px-6 py-7 space-y-6">
                {/* Invoice Status Hero */}
                <section className="rounded-2xl bg-gradient-to-br from-[#121A26] via-[#182334] to-[#1E2E42] text-white p-5 sm:p-7 shadow-lg">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1.5">
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 text-[11.5px] font-bold text-[#FCD34D]">
                                <Receipt className="w-3.5 h-3.5" />
                                Kode Invoice
                            </div>
                            <div className="flex items-center gap-2.5 flex-wrap">
                                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums">
                                    {order.invoice_code}
                                </h1>
                                <button
                                    type="button"
                                    onClick={() => copyText(order.invoice_code, 'Kode invoice')}
                                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition cursor-pointer"
                                    aria-label="Salin kode invoice"
                                >
                                    <Copy className="w-4 h-4 text-[#FCD34D]" />
                                </button>
                            </div>
                            <p className="text-[12.5px] text-[#CBD5E1] inline-flex items-center gap-1.5">
                                <MapPin className="w-3.5 h-3.5 text-[#34D399]" />
                                {order.branch.name} ({order.branch.city}) · a/n {order.customer_name}
                            </p>
                        </div>

                        <div className="sm:text-right space-y-1.5">
                            <div className="text-[11.5px] text-[#94A3B8]">Total Tagihan</div>
                            <div className="text-2xl sm:text-3xl font-extrabold text-[#FCD34D] tabular-nums">
                                {formatRp(order.total)}
                            </div>
                            <span
                                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11.5px] font-bold ${
                                    isPaid
                                        ? 'bg-[#10B981]/25 text-[#6EE7B7]'
                                        : isRejected
                                          ? 'bg-red-500/25 text-red-200'
                                          : isAwaitingAcc
                                            ? 'bg-sky-500/25 text-sky-200'
                                            : 'bg-[#D98A1C]/25 text-[#FCD34D]'
                                }`}
                            >
                                {isPaid ? <CheckCircle2 className="w-3.5 h-3.5" /> : isRejected ? <XCircle className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                                {order.status_label}
                            </span>
                        </div>
                    </div>

                    {/* Stepper */}
                    <div className="mt-6 pt-5 border-t border-white/10 grid grid-cols-3 gap-2">
                        {STEPS.map((s, idx) => {
                            const done = stepIdx > idx || isPaid;
                            const active = stepIdx === idx + 1 && !isPaid;
                            return (
                                <div key={s.key} className="flex flex-col items-center text-center gap-1.5">
                                    <div
                                        className={`w-8 h-8 rounded-full flex items-center justify-center text-[12px] font-extrabold ${
                                            done
                                                ? 'bg-[#10B981] text-[#052E16]'
                                                : active
                                                  ? 'bg-[#E89D2C] text-[#121A26]'
                                                  : 'bg-white/10 text-[#94A3B8]'
                                        }`}
                                    >
                                        {done ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
                                    </div>
                                    <span className={`text-[11px] sm:text-[12px] font-semibold ${done || active ? 'text-white' : 'text-[#94A3B8]'}`}>
                                        {s.label}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                </section>

                {isRejected && order.rejection_reason && (
                    <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 flex items-start gap-3 text-[13px] text-[#991B1B]">
                        <XCircle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
                        <div>
                            <div className="font-bold">Bukti pembayaran sebelumnya ditolak</div>
                            <p className="mt-0.5">{order.rejection_reason}. Silakan unggah ulang foto bukti yang sesuai.</p>
                        </div>
                    </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Left: Order Summary + Payment Methods */}
                    <div className="lg:col-span-6 space-y-5">
                        {/* Order Items */}
                        <section className="oi-card p-5 space-y-3">
                            <h2 className="text-[15.5px] font-bold text-[#121A26]">Rincian Barang</h2>
                            <div className="divide-y divide-[#F1F5F9]">
                                {order.items.map((item) => (
                                    <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-[13.5px]">
                                        <div>
                                            <div className="font-bold text-[#121A26]">{item.product_name}</div>
                                            <div className="text-[12px] text-slate-500 tabular-nums">
                                                {item.quantity} {item.unit} × {formatRp(item.price)}
                                            </div>
                                        </div>
                                        <div className="font-extrabold text-[#121A26] tabular-nums">
                                            {formatRp(item.subtotal)}
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between font-extrabold text-[15px]">
                                <span>Total Bayar</span>
                                <span className="text-[#B87110] tabular-nums">{formatRp(order.total)}</span>
                            </div>
                            {order.notes && (
                                <p className="text-[12px] text-slate-500 bg-[#F8FAFC] rounded-lg px-3 py-2 border border-[#E2E8F0]">
                                    Catatan: {order.notes}
                                </p>
                            )}
                        </section>

                        {/* Payment Method Selector */}
                        <section className="oi-card p-5 space-y-4">
                            <h2 className="text-[15.5px] font-bold text-[#121A26]">Pilih Metode Pembayaran</h2>

                            <div className="grid grid-cols-2 gap-2.5">
                                <button
                                    type="button"
                                    onClick={() => handleMethodChange('qris')}
                                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                                        method === 'qris'
                                            ? 'border-[#D98A1C] bg-[#FDF3E3]/70'
                                            : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#94A3B8]'
                                    }`}
                                >
                                    <QrCode className="w-5 h-5 text-[#B87110] mb-1" />
                                    <div className="text-[13px] font-bold text-[#121A26]">QRIS Statis</div>
                                    <div className="text-[11px] text-slate-500">Scan e-wallet / m-banking</div>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleMethodChange('transfer')}
                                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                                        method === 'transfer'
                                            ? 'border-[#D98A1C] bg-[#FDF3E3]/70'
                                            : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#94A3B8]'
                                    }`}
                                >
                                    <CreditCard className="w-5 h-5 text-[#1E2E42] mb-1" />
                                    <div className="text-[13px] font-bold text-[#121A26]">Transfer Bank</div>
                                    <div className="text-[11px] text-slate-500">ATM / m-banking</div>
                                </button>
                            </div>

                            {method === 'qris' ? (
                                <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 text-center space-y-2">
                                    {paymentInfo?.has_qris ? (
                                        <>
                                            <img
                                                src={paymentInfo.qris_url}
                                                alt="QRIS Statis Pembayaran"
                                                className="w-56 max-w-full mx-auto rounded-xl border border-[#E2E8F0] bg-white p-2 shadow-sm"
                                            />
                                            <p className="text-[12px] text-slate-600">
                                                Scan QRIS di atas &amp; bayar tepat <strong className="text-[#121A26]">{formatRp(order.total)}</strong>
                                            </p>
                                        </>
                                    ) : (
                                        <p className="text-[12.5px] text-slate-500 py-6">
                                            QRIS Statis belum diunggah oleh Pemilik. Silakan gunakan metode Transfer Bank atau konfirmasi via WhatsApp.
                                        </p>
                                    )}
                                </div>
                            ) : (
                                <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 space-y-2.5">
                                    {paymentInfo?.has_bank ? (
                                        <>
                                            <div className="text-[12px] font-semibold text-slate-500">
                                                Rekening {paymentInfo.bank_name}
                                            </div>
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-xl font-extrabold text-[#121A26] tabular-nums tracking-wide">
                                                    {paymentInfo.bank_account}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => copyText(paymentInfo.bank_account, 'Nomor rekening')}
                                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#121A26] text-white text-[12px] font-bold cursor-pointer"
                                                >
                                                    <Copy className="w-3.5 h-3.5" />
                                                    Salin
                                                </button>
                                            </div>
                                            {paymentInfo.bank_holder && (
                                                <div className="text-[12.5px] text-slate-600">
                                                    a/n <strong className="text-[#121A26]">{paymentInfo.bank_holder}</strong>
                                                </div>
                                            )}
                                        </>
                                    ) : (
                                        <p className="text-[12.5px] text-slate-500">
                                            Nomor rekening belum diatur oleh Pemilik. Silakan hubungi WhatsApp atau gunakan QRIS.
                                        </p>
                                    )}
                                </div>
                            )}

                            <p className="text-[12px] text-slate-500 leading-relaxed flex items-start gap-2">
                                <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                                <span>{paymentInfo?.instructions}</span>
                            </p>
                        </section>
                    </div>

                    {/* Right: Proof Upload Form / Status Card */}
                    <div className="lg:col-span-6 space-y-5">
                        {isPaid ? (
                            <section className="oi-card p-7 text-center space-y-3 bg-gradient-to-b from-white to-[#ECFDF5]/60 border-[#A7F3D0]">
                                <img
                                    src="/assets/mascot/oi-01-wave.svg"
                                    alt="Pembayaran lunas"
                                    className="w-28 h-28 mx-auto"
                                />
                                <h2 className="text-xl font-extrabold text-[#065F46]">
                                    Pembayaran Lunas &amp; Sudah Di-ACC!
                                </h2>
                                <p className="text-[13.5px] text-slate-600">
                                    Pesanan <strong>{order.invoice_code}</strong> telah diverifikasi pada{' '}
                                    {order.verified_at ? formatDateTime(order.verified_at) : '-'}. Stok di cabang{' '}
                                    <strong>{order.branch.name}</strong> sudah otomatis dipotong.
                                </p>
                            </section>
                        ) : (
                            <section className="oi-card p-5 sm:p-6 space-y-4">
                                <div>
                                    <h2 className="text-[16px] font-bold text-[#121A26]">
                                        {order.has_proof ? 'Bukti Pembayaran Terkirim' : 'Unggah Bukti Pembayaran'}
                                    </h2>
                                    <p className="text-[12.5px] text-slate-500 mt-0.5">
                                        Format JPG, PNG, atau WEBP (maksimal 4 MB). Setelah dikirim, status otomatis berubah ke <strong>Menunggu ACC Pemilik</strong>.
                                    </p>
                                </div>

                                {order.proof_url && !previewUrl && (
                                    <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2">
                                        <div className="text-[11.5px] font-bold text-slate-500 uppercase tracking-wide">
                                            Bukti Saat Ini ({order.payment_method?.toUpperCase()})
                                        </div>
                                        <img
                                            src={order.proof_url}
                                            alt="Bukti pembayaran terkirim"
                                            className="w-full max-h-64 object-contain rounded-lg bg-white border border-[#E2E8F0]"
                                        />
                                        {order.payment_uploaded_at && (
                                            <div className="text-[11.5px] text-slate-500">
                                                Diunggah {formatDateTime(order.payment_uploaded_at)}
                                            </div>
                                        )}
                                    </div>
                                )}

                                <form onSubmit={handleSubmit} noValidate className="space-y-4">
                                    <div>
                                        <label
                                            htmlFor="proof-file"
                                            className="flex flex-col items-center justify-center border-2 border-dashed border-[#CBD5E1] hover:border-[#D98A1C] rounded-2xl p-6 bg-[#F8FAFC] cursor-pointer transition text-center"
                                        >
                                            {previewUrl ? (
                                                <img
                                                    src={previewUrl}
                                                    alt="Preview bukti bayar"
                                                    className="max-h-56 rounded-xl object-contain"
                                                />
                                            ) : (
                                                <>
                                                    <ImagePlus className="w-9 h-9 text-[#D98A1C] mb-2" />
                                                    <span className="text-[13.5px] font-bold text-[#121A26]">
                                                        Klik untuk pilih foto bukti bayar
                                                    </span>
                                                    <span className="text-[12px] text-slate-500 mt-0.5">
                                                        JPG / PNG / WEBP · Maks 4 MB
                                                    </span>
                                                </>
                                            )}
                                            <input
                                                ref={fileInputRef}
                                                id="proof-file"
                                                type="file"
                                                accept="image/jpeg,image/png,image/webp"
                                                onChange={handleFileChange}
                                                className="sr-only"
                                            />
                                        </label>
                                        {(clientErr || errors.proof) && (
                                            <p className="mt-1.5 text-[12px] font-medium text-red-600">
                                                {clientErr || errors.proof}
                                            </p>
                                        )}
                                    </div>

                                    <div>
                                        <label htmlFor="proof-note" className="block text-[12.5px] font-semibold text-slate-700 mb-1">
                                            Catatan Pengirim (opsional)
                                        </label>
                                        <input
                                            id="proof-note"
                                            type="text"
                                            value={data.note}
                                            onChange={(e) => setData('note', e.target.value)}
                                            placeholder="Mis. Transfer dari BCA a/n Budi"
                                            maxLength={255}
                                            className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white focus:outline-none focus:ring-2 focus:ring-[#D98A1C]/40 focus:border-[#D98A1C]"
                                        />
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={processing}
                                        className="w-full py-3 oi-btn-primary text-[14px] inline-flex items-center justify-center gap-2 cursor-pointer"
                                    >
                                        <Upload className="w-4 h-4" />
                                        {processing
                                            ? 'Mengunggah...'
                                            : order.has_proof
                                              ? 'Unggah Ulang Bukti'
                                              : 'Kirim Bukti Pembayaran'}
                                    </button>
                                </form>
                            </section>
                        )}
                    </div>
                </div>
            </main>
        </div>
    );
}
