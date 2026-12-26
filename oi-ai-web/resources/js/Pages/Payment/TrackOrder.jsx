import { useState } from 'react';
import { Head, Link } from '@inertiajs/react';
import axios from 'axios';
import {
    CheckCircle2,
    Clock,
    MapPin,
    Receipt,
    Search,
    XCircle,
} from 'lucide-react';
import BrandLogo from '../../Components/BrandLogo';
import { formatDateTime, formatRp } from '../../lib/format';

export default function TrackOrder({ prefillInvoice = '' }) {
    const [invoiceCode, setInvoiceCode] = useState(prefillInvoice);
    const [last4, setLast4] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [order, setOrder] = useState(null);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setOrder(null);
        const cleanCode = invoiceCode.trim().toUpperCase();
        const cleanLast4 = last4.replace(/\D+/g, '');

        if (!cleanCode) {
            setError('Masukkan kode invoice terlebih dahulu (contoh: OI-20261224-ABCD).');
            return;
        }
        if (cleanLast4.length < 4) {
            setError('Masukkan minimal 4 digit terakhir nomor WhatsApp saat memesan.');
            return;
        }

        setLoading(true);
        try {
            const { data } = await axios.post('/cek-pesanan', {
                invoice_code: cleanCode,
                phone_last4: cleanLast4,
            });
            setOrder(data.order);
        } catch (err) {
            setError(
                err?.response?.data?.message ||
                    'Invoice tidak ditemukan atau 4 digit terakhir nomor WA belum cocok.'
            );
        } finally {
            setLoading(false);
        }
    };

    const isPaid = order && (order.status === 'completed' || order.status === 'approved');
    const isRejected = order?.status === 'rejected';

    return (
        <div className="min-h-screen bg-[#F4F6F9] text-[#0F172A]">
            <Head title="Cek Status Invoice" />

            <header className="bg-[#0E1622] text-white border-b border-white/[0.08]">
                <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
                    <Link href="/">
                        <BrandLogo hideTaglineOnMobile />
                    </Link>
                    <Link
                        href="/"
                        className="px-3.5 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-[12.5px] font-semibold text-[#E2E8F0] transition"
                    >
                        Kembali ke Beranda
                    </Link>
                </div>
            </header>

            <main className="max-w-2xl mx-auto px-4 sm:px-6 py-10 space-y-6">
                <section className="text-center space-y-2">
                    <img
                        src="/assets/mascot/oi-10-steps-guide.svg"
                        alt="Cek status pesanan"
                        className="w-24 h-24 mx-auto"
                    />
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-[#121A26]">
                        Cek Status Invoice Pesanan
                    </h1>
                    <p className="text-[14px] text-slate-600">
                        Masukkan kode invoice dan 4 digit terakhir nomor WhatsApp untuk melihat apakah pembayaranmu sudah di-ACC Pemilik.
                    </p>
                </section>

                <form onSubmit={handleSubmit} noValidate className="oi-card p-5 sm:p-6 space-y-4">
                    <div>
                        <label htmlFor="invoice-code" className="block text-[13px] font-semibold text-slate-700 mb-1.5">
                            Kode Invoice
                        </label>
                        <input
                            id="invoice-code"
                            type="text"
                            value={invoiceCode}
                            onChange={(e) => setInvoiceCode(e.target.value.toUpperCase())}
                            placeholder="OI-20261224-ABCD"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#D98A1C]/40 focus:border-[#D98A1C]"
                        />
                    </div>

                    <div>
                        <label htmlFor="phone-last4" className="block text-[13px] font-semibold text-slate-700 mb-1.5">
                            4 Digit Terakhir Nomor WhatsApp
                        </label>
                        <input
                            id="phone-last4"
                            type="tel"
                            inputMode="numeric"
                            maxLength={15}
                            value={last4}
                            onChange={(e) => setLast4(e.target.value.replace(/\D+/g, ''))}
                            placeholder="Contoh: 6760"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#D98A1C]/40 focus:border-[#D98A1C]"
                        />
                    </div>

                    {error && (
                        <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-[12.5px] font-medium text-[#991B1B]">
                            {error}
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-3 oi-btn-primary text-[14px] inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                        <Search className="w-4 h-4" />
                        {loading ? 'Mencari Invoice...' : 'Cek Status Sekarang'}
                    </button>
                </form>

                {order && (
                    <section className="oi-card p-6 space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                                <div className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#B87110]">
                                    <Receipt className="w-3.5 h-3.5" />
                                    {order.invoice_code}
                                </div>
                                <div className="text-[14px] font-semibold text-slate-600 mt-0.5 inline-flex items-center gap-1.5">
                                    <MapPin className="w-3.5 h-3.5 text-[#D98A1C]" />
                                    {order.branch.name} ({order.branch.city})
                                </div>
                            </div>

                            <span
                                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-bold ${
                                    isPaid
                                        ? 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]'
                                        : isRejected
                                          ? 'bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]'
                                          : 'bg-[#FDF3E3] text-[#8A5308] border border-[#F5D099]'
                                }`}
                            >
                                {isPaid ? <CheckCircle2 className="w-3.5 h-3.5" /> : isRejected ? <XCircle className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                                {order.status_label}
                            </span>
                        </div>

                        {isRejected && order.rejection_reason && (
                            <p className="text-[12.5px] text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3.5 py-2.5">
                                Alasan ditolak: {order.rejection_reason}
                            </p>
                        )}

                        <div className="divide-y divide-[#F1F5F9] border-y border-[#E2E8F0]">
                            {order.items.map((item) => (
                                <div key={item.id} className="py-2.5 flex items-center justify-between text-[13.5px]">
                                    <span>
                                        <strong>{item.product_name}</strong> · {item.quantity} {item.unit}
                                    </span>
                                    <span className="font-bold tabular-nums">{formatRp(item.subtotal)}</span>
                                </div>
                            ))}
                        </div>

                        <div className="flex items-center justify-between text-[15px] font-extrabold">
                            <span>Total</span>
                            <span className="text-[#B87110] tabular-nums">{formatRp(order.total)}</span>
                        </div>

                        <div className="text-[12px] text-slate-500">
                            Dibuat: {order.created_at ? formatDateTime(order.created_at) : '-'}
                            {order.verified_at ? ` · Diverifikasi: ${formatDateTime(order.verified_at)}` : ''}
                        </div>
                    </section>
                )}
            </main>
        </div>
    );
}
