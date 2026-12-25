import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../services/api';
import {
  Department,
  Subject,
  SubjectCreationRequest,
  SubjectCreationRequestStatus,
} from '../types/database';
import {
  AlertTriangle,
  BookOpen,
  Building,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  FilePlus2,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';

interface NewSubjectRequestsPanelProps {
  adminId: string;
  requests: SubjectCreationRequest[];
  departments: Department[];
  onDataChanged: () => Promise<void> | void;
  onNotify: (msg: { type: 'success' | 'error'; text: string }) => void;
}

export const NewSubjectRequestsPanel: React.FC<NewSubjectRequestsPanelProps> = ({
  adminId,
  requests,
  departments,
  onDataChanged,
  onNotify,
}) => {
  const [catalogSubjects, setCatalogSubjects] = useState<Subject[]>([]);
  const [statusFilter, setStatusFilter] = useState<'ALL' | SubjectCreationRequestStatus>('PENDING_ADMIN_APPROVAL');
  const [processingId, setProcessingId] = useState<string | null>(null);

  const [rejectingRequest, setRejectingRequest] = useState<SubjectCreationRequest | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  useEffect(() => {
    loadCatalog();
  }, [requests.length]);

  const loadCatalog = async () => {
    try {
      const subs = await api.getSubjects();
      setCatalogSubjects(subs);
    } catch (err) {
      console.error('Failed to load catalog subjects for duplicate checks:', err);
    }
  };

  const normYear = (yr?: string) =>
    (yr || '').replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\s+/g, '');

  const resolveDeptName = (req: SubjectCreationRequest) => {
    const match = departments.find(
      (d) =>
        d.id.toLowerCase() === req.department_id.toLowerCase() ||
        d.name.toLowerCase() === req.department_name.toLowerCase()
    );
    return match ? `${match.code} — ${match.name}` : req.department_name;
  };

  const findDuplicateInCatalog = (req: SubjectCreationRequest): Subject | undefined => {
    return catalogSubjects.find(
      (s) =>
        (s.code.trim().toUpperCase() === req.subject_code.trim().toUpperCase() ||
          s.name.trim().toLowerCase() === req.subject_name.trim().toLowerCase()) &&
        (s.department_id.toLowerCase() === req.department_id.toLowerCase() ||
          s.department_name.toLowerCase() === req.department_name.toLowerCase()) &&
        s.semester === req.semester &&
        (!s.academic_year || normYear(s.academic_year) === normYear(req.academic_year))
    );
  };

  const counts = useMemo(
    () => ({
      PENDING_ADMIN_APPROVAL: requests.filter((r) => r.status === 'PENDING_ADMIN_APPROVAL').length,
      APPROVED: requests.filter((r) => r.status === 'APPROVED').length,
      REJECTED: requests.filter((r) => r.status === 'REJECTED').length,
      ALL: requests.length,
    }),
    [requests]
  );

  const filteredRequests = useMemo(() => {
    if (statusFilter === 'ALL') return requests;
    return requests.filter((r) => r.status === statusFilter);
  }, [requests, statusFilter]);

  const handleApprove = async (req: SubjectCreationRequest) => {
    try {
      setProcessingId(req.id);
      const res = await api.approveNewSubjectRequest({
        requestId: req.id,
        adminId,
      });
      await Promise.all([loadCatalog(), Promise.resolve(onDataChanged())]);
      onNotify({
        type: 'success',
        text: `Approved "${res.subject.name}" (${res.subject.code}) into Subject Catalog and auto-assigned ${req.requested_by_name} as Faculty-Created / Admin-Approved.`,
      });
    } catch (err: any) {
      onNotify({ type: 'error', text: err.message || 'Failed to approve subject request.' });
    } finally {
      setProcessingId(null);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingRequest) return;
    if (!rejectionReason.trim()) {
      setRejectError('Please provide a rejection reason.');
      return;
    }

    try {
      setProcessingId(rejectingRequest.id);
      setRejectError(null);
      await api.rejectNewSubjectRequest({
        requestId: rejectingRequest.id,
        adminId,
        reason: rejectionReason.trim(),
      });
      setRejectingRequest(null);
      setRejectionReason('');
      await Promise.resolve(onDataChanged());
      onNotify({
        type: 'success',
        text: `Rejected subject request "${rejectingRequest.subject_name}" (${rejectingRequest.subject_code}).`,
      });
    } catch (err: any) {
      const msg = err.message || 'Failed to reject subject request.';
      setRejectError(msg);
      onNotify({ type: 'error', text: msg });
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-3xl p-6 border border-slate-700/80 shadow-2xl space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h3 className="text-lg font-bold text-slate-100 flex items-center gap-2">
              <FilePlus2 className="w-5 h-5 text-indigo-400" />
              New Subject Requests
            </h3>
            <p className="text-xs text-slate-400 mt-1 max-w-3xl leading-relaxed">
              Review new catalog subjects requested by verified Faculty and teaching HOD accounts. Unapproved subjects are hidden from students until approved into the official Subject Catalog.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {(
              [
                { key: 'PENDING_ADMIN_APPROVAL', label: `Pending (${counts.PENDING_ADMIN_APPROVAL})` },
                { key: 'APPROVED', label: `Approved (${counts.APPROVED})` },
                { key: 'REJECTED', label: `Rejected (${counts.REJECTED})` },
                { key: 'ALL', label: `All (${counts.ALL})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  statusFilter === tab.key
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-slate-800">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-900/90 border-b border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <th className="py-3 px-4">Subject &amp; Code</th>
                <th className="py-3 px-4">Department, Year &amp; Sem</th>
                <th className="py-3 px-4">Requested By</th>
                <th className="py-3 px-4">Duplicate / Validation Check</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filteredRequests.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    No new subject requests matching the selected filter.
                  </td>
                </tr>
              ) : (
                filteredRequests.map((req) => {
                  const isPending = req.status === 'PENDING_ADMIN_APPROVAL';
                  const dupCatalog = isPending ? findDuplicateInCatalog(req) : undefined;
                  return (
                    <tr key={req.id} className="hover:bg-slate-900/50 transition">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <BookOpen className="w-3.5 h-3.5 text-indigo-400 flex-shrink-0" />
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 font-bold">
                            {req.subject_code}
                          </span>
                          <span className="font-bold text-slate-100">{req.subject_name}</span>
                        </div>
                        <p className="text-[10px] text-slate-500 font-mono mt-1">
                          Requested {new Date(req.created_at).toLocaleString()}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 space-y-1">
                        <p className="font-semibold text-slate-200 flex items-center gap-1">
                          <Building className="w-3 h-3 text-blue-400" />
                          {resolveDeptName(req)}
                        </p>
                        <p className="text-[11px] font-mono text-slate-400 flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-cyan-400" />
                          {req.academic_year} • Semester {req.semester}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-slate-100 flex items-center gap-1.5">
                          <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                          {req.requested_by_name}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-0.5 uppercase font-mono">
                          {req.requested_by_role === 'hod' ? 'HOD (Teaching)' : 'Faculty'}
                          {req.requested_by_staff_id ? ` • ${req.requested_by_staff_id}` : ''}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        {dupCatalog ? (
                          <div className="p-2 rounded-lg bg-amber-950/40 border border-amber-500/40 text-amber-200 text-[11px] flex items-start gap-1.5 max-w-xs">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
                            <span>
                              Duplicate detected in catalog: {dupCatalog.code} ({dupCatalog.name}). Reject to prevent duplicates.
                            </span>
                          </div>
                        ) : isPending ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-semibold">
                            <CheckCircle2 className="w-3 h-3" />
                            No Duplicate Detected
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-500">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        {isPending ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-bold">
                            <Clock className="w-3 h-3" />
                            Pending Admin Approval
                          </span>
                        ) : req.status === 'APPROVED' ? (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold">
                              <CheckCircle2 className="w-3 h-3" />
                              Approved &amp; Assigned
                            </span>
                            {req.reviewed_by_name && (
                              <p className="text-[10px] text-slate-500">By {req.reviewed_by_name}</p>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[10px] font-bold">
                              <XCircle className="w-3 h-3" />
                              Rejected
                            </span>
                            {req.rejection_reason && (
                              <p className="text-[10px] text-rose-300 italic max-w-xs line-clamp-2">
                                &quot;{req.rejection_reason}&quot;
                              </p>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-2">
                        {isPending ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleApprove(req)}
                              disabled={processingId === req.id || Boolean(dupCatalog)}
                              title={
                                dupCatalog
                                  ? 'Blocked: Duplicate subject code/name already exists in catalog.'
                                  : 'Approve into institutional Subject Catalog & auto-assign requester'
                              }
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center gap-1 transition disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              <Check className="w-3.5 h-3.5" />
                              {processingId === req.id ? 'Approving...' : 'Approve'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectingRequest(req);
                                setRejectionReason('');
                                setRejectError(null);
                              }}
                              disabled={processingId === req.id}
                              className="px-3 py-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 border border-rose-700/50 text-rose-300 text-[11px] font-bold inline-flex items-center gap-1 transition"
                            >
                              <X className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </>
                        ) : (
                          <span className="text-[11px] text-slate-500 font-mono">
                            {req.reviewed_at ? new Date(req.reviewed_at).toLocaleDateString() : 'Reviewed'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Reject New Subject Request Modal */}
      {rejectingRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
          <div className="glass-panel w-full max-w-md rounded-3xl p-6 border border-slate-700 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <XCircle className="w-5 h-5 text-rose-400" />
                <h3 className="font-bold text-slate-100 text-sm">Reject New Subject Request</h3>
              </div>
              <button
                type="button"
                onClick={() => setRejectingRequest(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {rejectError && (
              <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/50 text-rose-300 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0 text-rose-400" />
                <span>{rejectError}</span>
              </div>
            )}

            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs space-y-1">
              <p className="font-bold text-slate-100">
                {rejectingRequest.subject_code} — {rejectingRequest.subject_name}
              </p>
              <p className="text-slate-400">
                {rejectingRequest.department_name} • Sem {rejectingRequest.semester} ({rejectingRequest.academic_year})
              </p>
              <p className="text-slate-400">
                Requested by: <span className="text-slate-200">{rejectingRequest.requested_by_name}</span>
              </p>
            </div>

            <form onSubmit={handleConfirmReject} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-rose-300 mb-1.5">
                  Rejection Reason * (Mandatory)
                </label>
                <textarea
                  rows={3}
                  value={rejectionReason}
                  onChange={(e) => {
                    setRejectionReason(e.target.value);
                    setRejectError(null);
                  }}
                  required
                  placeholder="e.g. Subject code matches existing syllabus entry or belongs to another semester."
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setRejectingRequest(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!rejectionReason.trim() || processingId === rejectingRequest.id}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-50"
                >
                  Confirm Rejection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
