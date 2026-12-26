<?php

namespace App\Http\Controllers;

use Illuminate\Http\Response;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Throwable;

class SystemMaintenanceController extends Controller
{
    /**
     * Endpoint khusus Owner untuk memastikan folder storage/cache tersedia
     * dan menghubungkan symlink public/storage -> storage/app/public di shared hosting cPanel.
     * Aman dipanggil berulang (tidak pernah menimpa atau menghapus file upload existing).
     */
    public function createStorageSymlink(): Response
    {
        $requiredDirs = [
            storage_path('app/public'),
            storage_path('app/public/branding'),
            storage_path('app/public/payment'),
            storage_path('app/private/payment-proofs'),
            storage_path('framework/cache/data'),
            storage_path('framework/sessions'),
            storage_path('framework/views'),
            storage_path('logs'),
            base_path('bootstrap/cache'),
        ];

        $createdDirs = [];
        foreach ($requiredDirs as $dir) {
            if (!is_dir($dir)) {
                File::ensureDirectoryExists($dir, 0775);
                $createdDirs[] = str_replace(base_path() . DIRECTORY_SEPARATOR, '', $dir);
            }
        }

        $target = storage_path('app/public');
        $link = public_path('storage');

        $mode = 'unknown';
        $message = '';
        $syncedFiles = 0;

        if (is_link($link)) {
            $mode = 'already_linked';
            $message = 'Symlink public/storage sudah aktif dan mengarah ke storage/app/public.';
        } elseif (file_exists($link)) {
            $mode = 'synced_directory';
            $syncedFiles = $this->copyMissingFiles($target, $link);
            $message = "public/storage berupa folder biasa (bukan symlink). {$syncedFiles} file media baru disalin tanpa menimpa file yang sudah ada.";
        } else {
            $linked = false;
            $errorDetail = null;

            try {
                if (function_exists('symlink')) {
                    $exit = Artisan::call('storage:link');
                    $linked = ($exit === 0) && (is_link($link) || is_dir($link));
                    if (!$linked) {
                        $errorDetail = trim(Artisan::output());
                    }
                } else {
                    $errorDetail = 'Fungsi PHP symlink() dinonaktifkan oleh hosting.';
                }
            } catch (Throwable $e) {
                $errorDetail = $e->getMessage();
            }

            if ($linked) {
                $mode = 'created_symlink';
                $message = 'Symlink public/storage berhasil dibuat ke storage/app/public!';
            } else {
                // Fallback aman untuk shared hosting yang memblokir symlink(): salin media tanpa menimpa existing
                File::ensureDirectoryExists($link, 0775);
                $syncedFiles = $this->copyMissingFiles($target, $link);
                $mode = 'copied_fallback';
                $message = 'Hosting membatasi symlink(), sehingga folder public/storage dibuat sebagai salinan aman'
                    . " ({$syncedFiles} file disalin)."
                    . ($errorDetail ? " Catatan: {$errorDetail}" : '');
            }
        }

        $badgeBg = in_array($mode, ['already_linked', 'created_symlink'], true) ? '#E7F6EF' : '#FDF3E3';
        $badgeText = in_array($mode, ['already_linked', 'created_symlink'], true) ? '#156E4B' : '#8A5308';
        $escMsg = htmlspecialchars($message, ENT_QUOTES, 'UTF-8');
        $escMode = htmlspecialchars($mode, ENT_QUOTES, 'UTF-8');
        $escTarget = htmlspecialchars($target, ENT_QUOTES, 'UTF-8');
        $escLink = htmlspecialchars($link, ENT_QUOTES, 'UTF-8');
        $dirsHtml = empty($createdDirs)
            ? '<li style="color:#64748B;">Semua folder wajib sudah tersedia.</li>'
            : implode('', array_map(fn ($d) => '<li><code>' . htmlspecialchars($d, ENT_QUOTES, 'UTF-8') . '</code> (dibuat)</li>', $createdDirs));

        $dashboardUrl = htmlspecialchars(url('/dashboard'), ENT_QUOTES, 'UTF-8');
        $settingsUrl = htmlspecialchars(url('/settings'), ENT_QUOTES, 'UTF-8');

        $html = <<<HTML
<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Storage Symlink — Oi AI</title>
<style>
  body { margin:0; font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; background:#F4F6F9; color:#0F172A; display:flex; align-items:center; justify-content:center; min-height:100vh; padding:20px; box-sizing:border-box; }
  .card { width:100%; max-width:560px; background:#fff; border:1px solid #E2E8F0; border-radius:16px; padding:28px; box-shadow:0 12px 30px rgba(15,23,42,0.06); }
  .badge { display:inline-block; padding:4px 12px; border-radius:999px; font-size:12px; font-weight:700; background:{$badgeBg}; color:{$badgeText}; margin-bottom:12px; }
  h1 { margin:0 0 8px; font-size:20px; }
  p { margin:0 0 16px; line-height:1.55; color:#334155; font-size:14px; }
  .meta { background:#F8FAFC; border:1px solid #E2E8F0; border-radius:10px; padding:12px 14px; font-size:12.5px; margin-bottom:16px; overflow-wrap:anywhere; }
  .meta div { margin-bottom:6px; }
  .meta div:last-child { margin-bottom:0; }
  code { background:#EEF2F6; padding:2px 6px; border-radius:5px; font-size:12px; }
  ul { margin:8px 0 18px; padding-left:18px; font-size:13px; color:#334155; }
  .actions { display:flex; gap:10px; flex-wrap:wrap; }
  a.btn { display:inline-block; text-decoration:none; padding:10px 16px; border-radius:10px; font-size:13px; font-weight:700; }
  .primary { background:#121A26; color:#fff; }
  .secondary { background:#F1F5F9; color:#0F172A; }
</style>
</head>
<body>
  <main class="card">
    <span class="badge">{$escMode}</span>
    <h1>Sinkronisasi Storage &amp; Symlink</h1>
    <p>{$escMsg}</p>
    <div class="meta">
      <div><strong>Target Media:</strong> <code>{$escTarget}</code></div>
      <div><strong>Link Publik:</strong> <code>{$escLink}</code></div>
      <div><strong>File Disalin:</strong> {$syncedFiles}</div>
    </div>
    <strong style="font-size:13px;">Status Folder Wajib:</strong>
    <ul>{$dirsHtml}</ul>
    <div class="actions">
      <a class="btn primary" href="{$dashboardUrl}">Kembali ke Dashboard</a>
      <a class="btn secondary" href="{$settingsUrl}">Buka Pengaturan</a>
    </div>
  </main>
</body>
</html>
HTML;

        return response($html, 200)->header('Content-Type', 'text/html; charset=UTF-8');
    }

    /**
     * Fallback aman penyajian file media publik (logo branding & gambar QRIS)
     * apabila shared hosting membatasi symlink Apache FollowSymLinks.
     * Hanya mengizinkan folder publik branding/ dan payment/ (tidak pernah akses private/).
     */
    public function servePublicStorage(string $folder, string $filename): BinaryFileResponse
    {
        if (!in_array($folder, ['branding', 'payment'], true)) {
            abort(404);
        }

        $safeName = basename($filename);
        if ($safeName !== $filename || !preg_match('/^[A-Za-z0-9._-]+$/', $safeName)) {
            abort(404);
        }

        $relativePath = "{$folder}/{$safeName}";
        $disk = Storage::disk('public');
        if (!$disk->exists($relativePath)) {
            abort(404);
        }

        $fullPath = $disk->path($relativePath);
        $mime = @mime_content_type($fullPath) ?: 'application/octet-stream';

        return response()->file($fullPath, [
            'Content-Type' => $mime,
            'Cache-Control' => 'public, max-age=86400',
        ]);
    }

    private function copyMissingFiles(string $sourceDir, string $destDir): int
    {
        if (!is_dir($sourceDir)) {
            return 0;
        }

        File::ensureDirectoryExists($destDir, 0775);
        $copied = 0;

        foreach (File::allFiles($sourceDir) as $file) {
            $rel = $file->getRelativePathname();
            if ($rel === '.gitignore' || str_ends_with($rel, '.gitignore')) {
                continue;
            }
            $destPath = $destDir . DIRECTORY_SEPARATOR . $rel;
            if (!file_exists($destPath)) {
                File::ensureDirectoryExists(dirname($destPath), 0775);
                File::copy($file->getPathname(), $destPath);
                $copied++;
            }
        }

        return $copied;
    }
}
