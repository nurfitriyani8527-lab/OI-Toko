<?php

namespace App\Http\Controllers;

use App\Models\Branch;
use App\Models\Product;
use App\Models\Stock;
use App\Models\User;
use App\Services\AppSettingService;
use App\Support\PhoneNormalizer;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class SettingsController extends Controller
{
    public function __construct(private readonly AppSettingService $settings)
    {
    }

    public function index()
    {
        return Inertia::render('Settings/Index', [
            'users' => User::with('branch:id,code,name')
                ->orderByRaw("CASE WHEN role = 'owner' THEN 0 ELSE 1 END")
                ->orderBy('name')
                ->get(['id', 'name', 'email', 'phone', 'role', 'branch_id', 'is_active']),
            'branches' => Branch::orderBy('region')->orderBy('name')->get(['id', 'code', 'name', 'region', 'city', 'is_active']),
            'products' => Product::orderBy('name')->get(['id', 'sku', 'name', 'category', 'unit', 'price', 'min_stock_threshold', 'is_active']),
            'branding' => $this->settings->branding(),
            'paymentInfo' => $this->settings->paymentInfo(),
            'system' => [
                'deepseek_configured' => (string) config('oi_ai.deepseek_api_key', '') !== '',
                'deepseek_model' => config('oi_ai.deepseek_model', 'deepseek-chat'),
                'budget_limit_usd' => config('oi_ai.budget_limit_usd', 4.00),
                'internal_key_configured' => (string) config('oi_ai.internal_api_key', '') !== '',
            ],
        ]);
    }

    public function storeUser(Request $request)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:150', 'unique:users,email'],
            'phone' => ['required', 'string', 'max:32'],
            'role' => ['required', 'string', 'in:owner,branch_admin'],
            'branch_id' => ['nullable', 'integer', 'exists:branches,id'],
            'password' => ['required', 'string', 'min:6', 'max:72'],
        ]);

        $phone = PhoneNormalizer::normalize($data['phone']);
        if (!$phone) {
            return back()->withErrors(['phone' => 'Format nomor WhatsApp tidak valid (contoh: 081234567890).']);
        }
        if (User::where('phone', $phone)->exists()) {
            return back()->withErrors(['phone' => 'Nomor WhatsApp sudah dipakai oleh akun staff lain.']);
        }

        User::create([
            'name' => trim($data['name']),
            'email' => strtolower(trim($data['email'])),
            'phone' => $phone,
            'role' => $data['role'],
            'branch_id' => $data['role'] === 'branch_admin' ? $data['branch_id'] : null,
            'is_active' => true,
            'password' => Hash::make($data['password']),
        ]);

        return back()->with('success', "Akun {$data['role']} berhasil ditambahkan. Bot WA otomatis mengenali nomor +{$phone}.");
    }

    public function updateUser(Request $request, User $user)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:32'],
            'role' => ['required', 'string', 'in:owner,branch_admin'],
            'branch_id' => ['nullable', 'integer', 'exists:branches,id'],
            'is_active' => ['boolean'],
        ]);

        $phone = null;
        if (!empty($data['phone'])) {
            $phone = PhoneNormalizer::normalize($data['phone']);
            if (!$phone) {
                return back()->withErrors(['phone' => 'Format nomor WhatsApp tidak valid.']);
            }
            $exists = User::where('phone', $phone)->where('id', '!=', $user->id)->exists();
            if ($exists) {
                return back()->withErrors(['phone' => 'Nomor WhatsApp sudah dipakai akun lain.']);
            }
        }

        $user->update([
            'name' => trim($data['name']),
            'phone' => $phone,
            'role' => $data['role'],
            'branch_id' => $data['role'] === 'branch_admin' ? $data['branch_id'] : null,
            'is_active' => (bool) ($data['is_active'] ?? $user->is_active),
        ]);

        return back()->with('success', "Nomor WA & akses akun {$user->name} diperbarui. Langsung aktif di bot WhatsApp!");
    }

    public function storeBranch(Request $request)
    {
        $data = $request->validate([
            'code' => ['required', 'string', 'max:32', 'unique:branches,code'],
            'name' => ['required', 'string', 'max:120'],
            'region' => ['required', 'string', 'max:80'],
            'city' => ['required', 'string', 'max:80'],
        ]);

        $branch = Branch::create([
            'code' => strtoupper(trim($data['code'])),
            'name' => trim($data['name']),
            'region' => trim($data['region']),
            'city' => trim($data['city']),
            'is_active' => true,
        ]);

        // Inisialisasi stok 0 untuk produk aktif
        $productIds = Product::where('is_active', true)->pluck('id');
        foreach ($productIds as $pid) {
            Stock::firstOrCreate(['branch_id' => $branch->id, 'product_id' => $pid], ['quantity' => 0]);
        }

        return back()->with('success', "Cabang {$branch->name} ({$branch->code}) ditambahkan.");
    }

    public function storeProduct(Request $request)
    {
        $data = $request->validate([
            'sku' => ['required', 'string', 'max:40', Rule::unique('products', 'sku')],
            'name' => ['required', 'string', 'max:150'],
            'category' => ['required', 'string', 'max:80'],
            'unit' => ['required', 'string', 'max:24'],
            'price' => ['required', 'numeric', 'min:0'],
            'min_stock_threshold' => ['required', 'numeric', 'min:0'],
        ]);

        $product = Product::create([...$data, 'sku' => strtoupper(trim($data['sku'])), 'is_active' => true]);

        foreach (Branch::where('is_active', true)->pluck('id') as $bid) {
            Stock::firstOrCreate(['branch_id' => $bid, 'product_id' => $product->id], ['quantity' => 0]);
        }

        return back()->with('success', "Produk {$product->name} ditambahkan ke seluruh cabang.");
    }

    public function updateBranding(Request $request)
    {
        $data = $request->validate([
            'app_name' => ['required', 'string', 'min:2', 'max:60'],
            'app_tagline' => ['required', 'string', 'min:2', 'max:120'],
            'logo' => ['nullable', 'file', 'image', 'mimes:png,jpg,jpeg,webp', 'max:2048'],
            'reset_logo' => ['nullable', 'boolean'],
        ]);

        $updates = [
            'app_name' => trim($data['app_name']),
            'app_tagline' => trim($data['app_tagline']),
        ];

        $oldLogo = $this->settings->get('logo_path');
        $newLogoPath = null;
        $shouldDeleteOld = false;

        if (!empty($data['reset_logo'])) {
            $updates['logo_path'] = '';
            $shouldDeleteOld = true;
        } elseif ($request->hasFile('logo')) {
            $ext = $this->detectSafeImageExt($request->file('logo')->getRealPath());
            if (!$ext) {
                return back()->withErrors(['logo' => 'File logo wajib berformat gambar PNG, JPG, atau WEBP asli.']);
            }
            $newLogoPath = $request->file('logo')->storeAs('branding', 'logo_' . bin2hex(random_bytes(12)) . '.' . $ext, 'public');
            if (!$newLogoPath) {
                return back()->withErrors(['logo' => 'Gagal menyimpan file logo. Silakan coba lagi.']);
            }
            $updates['logo_path'] = $newLogoPath;
            $shouldDeleteOld = true;
        }

        // Urutan aman: upload file baru -> simpan ke DB -> baru hapus file lama
        try {
            $this->settings->setMany($updates);
        } catch (\Throwable $e) {
            if ($newLogoPath && Storage::disk('public')->exists($newLogoPath)) {
                Storage::disk('public')->delete($newLogoPath);
            }
            throw $e;
        }

        if (
            $shouldDeleteOld &&
            $oldLogo &&
            $oldLogo !== $newLogoPath &&
            str_starts_with($oldLogo, 'branding/') &&
            Storage::disk('public')->exists($oldLogo)
        ) {
            Storage::disk('public')->delete($oldLogo);
        }

        return back()->with('success', 'Identitas aplikasi & logo berhasil diperbarui di seluruh halaman!');
    }

    public function updatePayment(Request $request)
    {
        $data = $request->validate([
            'payment_bank_name' => ['nullable', 'string', 'max:80'],
            'payment_bank_account' => ['nullable', 'string', 'max:60'],
            'payment_bank_holder' => ['nullable', 'string', 'max:120'],
            'payment_instructions' => ['nullable', 'string', 'max:500'],
            'qris_image' => ['nullable', 'file', 'image', 'mimes:png,jpg,jpeg,webp', 'max:3072'],
            'reset_qris' => ['nullable', 'boolean'],
        ]);

        $updates = [
            'payment_bank_name' => trim((string) ($data['payment_bank_name'] ?? '')),
            'payment_bank_account' => trim((string) ($data['payment_bank_account'] ?? '')),
            'payment_bank_holder' => trim((string) ($data['payment_bank_holder'] ?? '')),
            'payment_instructions' => trim((string) ($data['payment_instructions'] ?? '')),
        ];

        $oldQris = $this->settings->get('payment_qris_path');
        $newQrisPath = null;
        $shouldDeleteOld = false;

        if (!empty($data['reset_qris'])) {
            $updates['payment_qris_path'] = '';
            $shouldDeleteOld = true;
        } elseif ($request->hasFile('qris_image')) {
            $ext = $this->detectSafeImageExt($request->file('qris_image')->getRealPath());
            if (!$ext) {
                return back()->withErrors(['qris_image' => 'Gambar QRIS wajib berformat PNG, JPG, atau WEBP asli.']);
            }
            $newQrisPath = $request->file('qris_image')->storeAs('payment', 'qris_' . bin2hex(random_bytes(12)) . '.' . $ext, 'public');
            if (!$newQrisPath) {
                return back()->withErrors(['qris_image' => 'Gagal menyimpan gambar QRIS. Silakan coba lagi.']);
            }
            $updates['payment_qris_path'] = $newQrisPath;
            $shouldDeleteOld = true;
        }

        // Urutan aman: upload file baru -> simpan ke DB -> baru hapus file lama
        try {
            $this->settings->setMany($updates);
        } catch (\Throwable $e) {
            if ($newQrisPath && Storage::disk('public')->exists($newQrisPath)) {
                Storage::disk('public')->delete($newQrisPath);
            }
            throw $e;
        }

        if (
            $shouldDeleteOld &&
            $oldQris &&
            $oldQris !== $newQrisPath &&
            str_starts_with($oldQris, 'payment/') &&
            Storage::disk('public')->exists($oldQris)
        ) {
            Storage::disk('public')->delete($oldQris);
        }

        return back()->with('success', 'Pengaturan QRIS & rekening pembayaran berhasil disimpan!');
    }

    private function detectSafeImageExt(string $realPath): ?string
    {
        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        $mime = $finfo ? finfo_file($finfo, $realPath) : null;
        if ($finfo) {
            finfo_close($finfo);
        }
        return match ($mime) {
            'image/png' => 'png',
            'image/jpeg' => 'jpg',
            'image/webp' => 'webp',
            default => null,
        };
    }
}
