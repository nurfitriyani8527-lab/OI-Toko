<?php

namespace App\Http\Controllers;

use App\Models\ApprovalRequest;
use App\Services\ApprovalService;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Throwable;

class ApprovalController extends Controller
{
    public function __construct(private readonly ApprovalService $approvalService)
    {
    }

    public function index(Request $request)
    {
        $status = $request->string('status', 'all')->toString();
        $allowed = ['all', 'pending', 'approved', 'rejected', 'expired'];
        if (!in_array($status, $allowed, true)) {
            $status = 'all';
        }

        $query = ApprovalRequest::query()
            ->with('approver:id,name')
            ->when($status !== 'all', fn ($q) => $q->where('status', $status))
            ->orderByRaw("CASE WHEN status = 'pending' THEN 0 ELSE 1 END")
            ->latest('id');

        return Inertia::render('Approvals/Index', [
            'approvals' => $query->paginate(15)->withQueryString(),
            'filterStatus' => $status,
            'counts' => [
                'pending' => ApprovalRequest::where('status', 'pending')->count(),
                'approved' => ApprovalRequest::where('status', 'approved')->count(),
                'rejected' => ApprovalRequest::where('status', 'rejected')->count(),
            ],
        ]);
    }

    public function approve(Request $request, ApprovalRequest $approval)
    {
        $data = $request->validate([
            'note' => ['nullable', 'string', 'max:255'],
        ]);

        try {
            $this->approvalService->approve($approval->id, $request->user()->id, 'web', $data['note'] ?? null);
            return back()->with('success', "Permintaan \"{$approval->title}\" disetujui dan dieksekusi dengan DB row lock.");
        } catch (Throwable $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function reject(Request $request, ApprovalRequest $approval)
    {
        $data = $request->validate([
            'note' => ['nullable', 'string', 'max:255'],
        ]);

        try {
            $this->approvalService->reject($approval->id, $request->user()->id, 'web', $data['note'] ?? null);
            return back()->with('success', "Permintaan \"{$approval->title}\" ditolak. Stok tidak berubah.");
        } catch (Throwable $e) {
            return back()->with('error', $e->getMessage());
        }
    }
}
