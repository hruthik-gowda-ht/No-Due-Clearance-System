// ==============================================================================
// CAUVERY INSTITUTE OF TECHNOLOGY (Affiliated to VTU)
// COLLEGE NO-DUE CLEARANCE MANAGEMENT SYSTEM
// PaymentEvidenceModal Component (Authorized Department Reviewer Inspection)
// ==============================================================================

import React, { useState } from 'react';
import { PaymentSubmission, formatPaymentStatusLabel } from '../types/database';
import {
  CheckCircle2,
  XCircle,
  X,
  ZoomIn,
  AlertTriangle,
  ShieldCheck,
  User,
  Building2,
  Hash,
} from 'lucide-react';

interface PaymentEvidenceModalProps {
  isOpen: boolean;
  onClose: () => void;
  submission: PaymentSubmission;
  facultyId?: string;
  reviewerId?: string;
  reviewerLabel?: string;
  onSuccess: () => void;
  onSubmit: (params: {
    submissionId: string;
    facultyId: string;
    confirm: boolean;
    remarks?: string;
  }) => Promise<any>;
}

export const PaymentEvidenceModal: React.FC<PaymentEvidenceModalProps> = ({
  isOpen,
  onClose,
  submission,
  facultyId,
  reviewerId,
  reviewerLabel = 'Authorized Department Payment Review',
  onSuccess,
  onSubmit,
}) => {
  const [remarks, setRemarks] = useState('');
  const [isZoomed, setIsZoomed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const effectiveReviewerId = reviewerId || facultyId || '';

  const handleAction = async (confirm: boolean) => {
    if (!confirm && (!remarks || !remarks.trim())) {
      setError('A rejection reason is mandatory when rejecting payment evidence.');
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);
      await onSubmit({
        submissionId: submission.id,
        facultyId: effectiveReviewerId,
        confirm,
        remarks: remarks.trim() || undefined,
      });
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Action failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-in fade-in">
      <div className="relative w-full max-w-3xl glass-panel rounded-2xl border border-slate-700 p-6 shadow-2xl overflow-y-auto max-h-[92vh]">
        <div className="flex items-center justify-between pb-4 border-b border-slate-700/60 mb-5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-purple-500/20 text-purple-400 border border-purple-500/30">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-100">{reviewerLabel}</h3>
              <p className="text-xs text-slate-400">
                Department: <strong className="text-slate-200">{submission.department || submission.authority.toUpperCase()}</strong> • Status:{' '}
                <strong className="text-blue-300">{formatPaymentStatusLabel(submission.verification_status)}</strong>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-950/50 border border-rose-500/50 text-rose-300 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Uploaded Payment Screenshot Viewer (Inline, No Download Required) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Uploaded Receipt Screenshot
              </span>
              <button
                type="button"
                onClick={() => setIsZoomed(!isZoomed)}
                className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1"
              >
                <ZoomIn className="w-3.5 h-3.5" />
                {isZoomed ? 'Reset Zoom' : 'Inspect Full Size'}
              </button>
            </div>

            <div
              className={`rounded-xl bg-slate-950 border border-slate-800 overflow-hidden flex items-center justify-center p-2 cursor-pointer ${
                isZoomed ? 'max-h-[75vh] overflow-auto' : 'h-72'
              }`}
              onClick={() => setIsZoomed(!isZoomed)}
              title="Click to toggle inline full-size inspection"
            >
              {submission.screenshot_url ? (
                <img
                  src={submission.screenshot_url}
                  alt="Uploaded Payment Screenshot"
                  className={isZoomed ? 'max-w-none w-auto max-h-[70vh] object-contain' : 'max-h-full max-w-full object-contain'}
                />
              ) : (
                <span className="text-xs text-slate-500">No image uploaded</span>
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              Uploaded on {new Date(submission.created_at).toLocaleString()}
              {submission.resubmission_of ? ' • Corrected Resubmission' : ''}
            </p>
          </div>

          {/* Payment Details & Reviewer Actions */}
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-700/80 space-y-2.5 text-xs">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-slate-400" /> Student:
                </span>
                <span className="font-bold text-slate-100">
                  {submission.student_name || 'Student'}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <span className="text-slate-400">USN:</span>
                <span className="font-mono font-bold text-blue-300">
                  {submission.student_usn || 'N/A'}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <span className="text-slate-400 flex items-center gap-1">
                  <Hash className="w-3.5 h-3.5 text-slate-400" /> Request ID:
                </span>
                <span className="font-mono font-bold text-slate-200">
                  {submission.request_code || submission.request_id}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <span className="text-slate-400 flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5 text-slate-400" /> Department:
                </span>
                <span className="font-semibold text-slate-200">
                  {submission.department || submission.authority.toUpperCase()}
                </span>
              </div>
              {submission.subject_name && (
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="text-slate-400">Rejected Subject:</span>
                  <span className="font-semibold text-amber-300">
                    {submission.subject_name}
                    {submission.faculty_name ? ` (${submission.faculty_name})` : ''}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <span className="text-slate-400">Submitted Amount:</span>
                <span className="font-mono text-base font-bold text-emerald-400">
                  {typeof submission.amount === 'number' && submission.amount > 0
                    ? `₹ ${submission.amount.toFixed(2)}`
                    : 'As per uploaded receipt'}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <span className="text-slate-400">UTR / Transaction Ref:</span>
                <span className="font-mono text-slate-100 font-semibold">
                  {submission.transaction_reference || 'Not provided'}
                </span>
              </div>
              {submission.student_notes && (
                <div className="pt-1">
                  <span className="text-slate-400 block mb-1">Student Notes:</span>
                  <p className="text-slate-300 italic bg-slate-800/60 p-2 rounded-lg">
                    &quot;{submission.student_notes}&quot;
                  </p>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Verification Remarks / Rejection Reason (Mandatory if Rejecting)
              </label>
              <textarea
                rows={3}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="e.g. UTR matched in institutional bank statement OR Screenshot does not match UTR / amount..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-blue-500 transition"
              />
            </div>

            <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/30 text-[11px] text-amber-200/90 leading-relaxed">
              {submission.rejection_id || submission.subject_record_id ? (
                <>
                  <strong>Per-Rejection Settlement Rule:</strong> Confirming this payment resolves ONLY the linked rejection for{' '}
                  <strong>{submission.subject_name || 'this subject'}</strong> and never affects other teachers&apos; subjects. Once every required subject task is approved or settled, Library, Accounts &amp; Lab open automatically.
                </>
              ) : (
                <>
                  <strong>Workflow Separation Rule:</strong> Confirming payment marks only the payment as verified. It does <strong>not</strong> automatically approve clearance or bypass attendance eligibility requirements.
                </>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => handleAction(false)}
                disabled={isSubmitting}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-rose-300 bg-rose-950/40 hover:bg-rose-900/60 border border-rose-500/40 flex items-center justify-center gap-1.5 transition"
              >
                <XCircle className="w-4 h-4 text-rose-400" />
                Reject Payment
              </button>
              <button
                type="button"
                onClick={() => handleAction(true)}
                disabled={isSubmitting}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 shadow-lg shadow-emerald-900/30 flex items-center justify-center gap-1.5 transition"
              >
                <CheckCircle2 className="w-4 h-4" />
                Confirm Payment
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
