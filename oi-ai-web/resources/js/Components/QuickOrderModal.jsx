import { useEffect, useState } from 'react';
import axios from 'axios';
import { ShoppingBag, MapPin, ArrowRight } from 'lucide-react';
import AppModal from './AppModal';
import { formatRp } from '../lib/format';

export default function QuickOrderModal({ open, onClose, product, branches = [], lang = 'id' }) {
    const isEn = lang === 'en';
    const [customerName, setCustomerName] = useState('');
    const [phone, setPhone] = useState('');
    const [branchId, setBranchId] = useState(branches[0]?.id || '');
    const [quantity, setQuantity] = useState('1');
    const [notes, setNotes] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (open) {
            setError('');
            setQuantity('1');
            setNotes('');
            if (!branchId && branches[0]?.id) {
                setBranchId(String(branches[0].id));
            }
        }
    }, [open, branches, branchId]);

    const unitPrice = Number(product?.price || 0);
    const qtyNum = Math.max(0, Number(quantity || 0));
    const estTotal = unitPrice * qtyNum;

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        if (customerName.trim().length < 2) {
            setError(isEn ? 'Please enter your name.' : 'Nama pembeli wajib diisi.');
            return;
        }
        const digits = phone.replace(/\D+/g, '');
        if (digits.length < 8) {
            setError(isEn ? 'Enter a valid WhatsApp number.' : 'Masukkan nomor WhatsApp yang valid (contoh: 0812...).');
            return;
        }
        if (!branchId) {
            setError(isEn ? 'Please select a branch.' : 'Pilih cabang tujuan pesanan.');
            return;
        }
        if (!(qtyNum > 0)) {
            setError(isEn ? 'Quantity must be greater than 0.' : 'Jumlah pesanan harus lebih dari 0.');
            return;
        }

        setBusy(true);
        try {
            const { data } = await axios.post('/buat-pesanan', {
                customer_name: customerName.trim(),
                phone: digits,
                branch_id: Number(branchId),
                product_id: Number(product.id),
                quantity: qtyNum,
                notes: notes.trim() || null,
            });
            window.location.href = data.redirect_path || data.payment_url;
        } catch (err) {
            setError(
                err?.response?.data?.message ||
                    (isEn ? 'Could not create order. Please try again.' : 'Pesanan belum bisa dibuat. Cek stok atau coba lagi.')
            );
            setBusy(false);
        }
    };

    return (
        <AppModal
            open={open && Boolean(product)}
            onClose={onClose}
            icon={ShoppingBag}
            title={isEn ? `Order ${product?.name || ''}` : `Pesan ${product?.name || ''}`}
            subtitle={
                product
                    ? `${formatRp(product.price)} / ${product.unit} · ${isEn ? 'Official DB price' : 'Harga resmi dari database'}`
                    : ''
            }
        >
            <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
                <div>
                    <label className="block text-[12.5px] font-semibold text-slate-700 mb-1">
                        {isEn ? 'Full Name' : 'Nama Lengkap'}
                    </label>
                    <input
                        type="text"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder={isEn ? 'e.g. Budi Santoso' : 'Contoh: Budi Santoso'}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#D98A1C]/40 focus:border-[#D98A1C]"
                    />
                </div>

                <div>
                    <label className="block text-[12.5px] font-semibold text-slate-700 mb-1">
                        {isEn ? 'WhatsApp Number' : 'Nomor WhatsApp'}
                    </label>
                    <input
                        type="tel"
                        inputMode="numeric"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value.replace(/[^0-9+]/g, ''))}
                        placeholder="081234567890"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#D98A1C]/40 focus:border-[#D98A1C]"
                    />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                        <label className="block text-[12.5px] font-semibold text-slate-700 mb-1">
                            <MapPin className="w-3.5 h-3.5 inline mr-1 text-[#D98A1C]" />
                            {isEn ? 'Pickup / Delivery Branch' : 'Pilih Cabang'}
                        </label>
                        <select
                            value={branchId}
                            onChange={(e) => setBranchId(e.target.value)}
                            className="w-full px-3 py-2.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] text-[13.5px] focus:outline-none focus:border-[#D98A1C]"
                        >
                            {branches.map((b) => (
                                <option key={b.id} value={b.id}>
                                    {b.name} ({b.city})
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="block text-[12.5px] font-semibold text-slate-700 mb-1">
                            {isEn ? `Qty (${product?.unit || 'unit'})` : `Jumlah (${product?.unit || 'unit'})`}
                        </label>
                        <input
                            type="number"
                            min="1"
                            step="1"
                            value={quantity}
                            onChange={(e) => setQuantity(e.target.value)}
                            className="w-full px-3 py-2.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] tabular-nums focus:outline-none focus:border-[#D98A1C]"
                        />
                    </div>
                </div>

                <div>
                    <label className="block text-[12.5px] font-semibold text-slate-700 mb-1">
                        {isEn ? 'Notes (optional)' : 'Catatan (opsional)'}
                    </label>
                    <input
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder={isEn ? 'e.g. Pickup at 4 PM' : 'Mis. Ambil jam 4 sore'}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:outline-none focus:border-[#D98A1C]"
                    />
                </div>

                <div className="rounded-xl bg-[#FDF3E3] border border-[#F5D099] px-4 py-3 flex items-center justify-between">
                    <span className="text-[12.5px] font-semibold text-[#8A5308]">
                        {isEn ? 'Estimated Total' : 'Estimasi Total'}
                    </span>
                    <span className="text-[17px] font-extrabold text-[#121A26] tabular-nums">
                        {formatRp(estTotal)}
                    </span>
                </div>

                {error && (
                    <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-[12px] font-medium text-[#991B1B]">
                        {error}
                    </div>
                )}

                <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-3 oi-btn-primary text-[14px] inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                    {busy
                        ? isEn ? 'Creating Invoice...' : 'Membuat Invoice...'
                        : isEn ? 'Proceed to Payment' : 'Lanjut ke Pembayaran'}
                    <ArrowRight className="w-4 h-4" />
                </button>
            </form>
        </AppModal>
    );
}
