// ==============================================================================
// CAUVERY INSTITUTE OF TECHNOLOGY (Affiliated to VTU)
// COLLEGE NO-DUE CLEARANCE MANAGEMENT SYSTEM
// PaymentUploadModal Component (Department QR Payment & Evidence Submission)
// ==============================================================================

import React, { useState, useEffect } from 'react';
import { ClearanceItem, PaymentQrConfig, formatPaymentStatusLabel } from '../types/database';
import {
  Upload,
  X,
  QrCode,
  Copy,
  Check,
  AlertCircle,
  FileCheck,
  ShieldAlert,
  Building2,
} from 'lucide-react';

export interface PaymentUploadTarget {
  clearanceItemId: string;
  requestId?: string;
  requestCode?: string;
  rejectionId?: string;
  subjectRecordId?: string;
  subjectName?: string;
  facultyName?: string;
  authorityLabel: string;
  departmentName?: string;
  paymentAmount?: number;
  paymentQr?: PaymentQrConfig;
  paymentInstructions?: string;
  paymentStatus?: string;
  rejectionReason?: string;
}

interface PaymentUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  item?: ClearanceItem | null;
  target?: PaymentUploadTarget | null;
  studentId: string;
  onSuccess: () => void;
  onSubmit: (params: {
    clearanceItemId: string;
    requestId?: string;
    rejectionId?: string;
    subjectRecordId?: string;
    studentId: string;
    amount?: number;
    screenshotUrl: string;
    transactionReference?: string;
    notes?: string;
  }) => Promise<any>;
}

export const PaymentUploadModal: React.FC<PaymentUploadModalProps> = ({
  isOpen,
  onClose,
  item,
  target,
  studentId,
  onSuccess,
  onSubmit,
}) => {
  const [screenshotDataUrl, setScreenshotDataUrl] = useState<string>('');
  const [transactionRef, setTransactionRef] = useState('');
  const [notes, setNotes] = useState('');
  const [copied, setCopied] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setScreenshotDataUrl('');
      setTransactionRef('');
      setNotes('');
      setError(null);
    }
  }, [isOpen, item?.id, target?.clearanceItemId]);

  if (!isOpen || (!item && !target)) return null;

  const resolvedId = target?.clearanceItemId || item!.id;
  const resolvedRequestId = target?.requestId || item?.request_id;
  const qr = target?.paymentQr || item?.payment_qr;
  const rawConfiguredAmount = target?.paymentAmount ?? item?.payment_amount;
  const hasConfiguredAmount =
    typeof rawConfiguredAmount === 'number' && Number.isFinite(rawConfiguredAmount) && rawConfiguredAmount > 0;
  const amount = hasConfiguredAmount ? rawConfiguredAmount : undefined;
  const instructions =
    target?.paymentInstructions ||
    item?.payment_instructions ||
    qr?.instructions ||
    'Scan the institutional UPI QR code, complete the payment, and upload a screenshot with the UTR / Transaction Reference visible.';
  const authorityLabel = target?.authorityLabel || `${(item?.authority || 'department').toUpperCase()} CLEARANCE`;
  const departmentName = target?.departmentName || item?.payment_department || qr?.department_name;
  const paymentStatus = target?.paymentStatus || item?.payment_status;
  const rejectionReason =
    target?.rejectionReason || item?.latest_submission?.rejection_reason || item?.latest_submission?.reviewer_remarks;
  const isResubmission = (paymentStatus || '').toUpperCase() === 'REJECTED';
  const qrDisabledOrMissing = !qr || !qr.is_active || !qr.qr_image_url?.trim();

  const handleCopyUpi = () => {
    if (qr?.upi_id) {
      navigator.clipboard.writeText(qr.upi_id);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      setError('Invalid file format. Please upload a JPEG, PNG, or WebP screenshot.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError('File size exceeds 5MB limit. Please compress or choose a smaller image.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setScreenshotDataUrl(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (qrDisabledOrMissing) {
      setError('This department payment option is currently disabled by Administrator.');
      return;
    }

    if (!screenshotDataUrl) {
      setError('Please upload a payment confirmation screenshot before submitting.');
      return;
    }

    if (!transactionRef.trim()) {
      setError('Please enter your UPI / UTR Transaction Reference number.');
      return;
    }

    try {
      setIsSubmitting(true);
      await onSubmit({
        clearanceItemId: resolvedId,
        requestId: resolvedRequestId,
        rejectionId: target?.rejectionId,
        subjectRecordId: target?.subjectRecordId,
        studentId,
        amount,
        screenshotUrl: screenshotDataUrl,
        transactionReference: transactionRef.trim(),
        notes: notes.trim() || undefined,
      });
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to submit payment evidence.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div className="relative w-full max-w-2xl glass-panel rounded-2xl border border-slate-700/80 p-6 shadow-2xl overflow-y-auto max-h-[92vh]">
        <div className="flex items-center justify-between pb-4 border-b border-slate-700/60 mb-5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-100">
                {isResubmission ? 'Resubmit Payment Evidence' : 'Department Payment & Receipt Upload'}
              </h3>
              <p className="text-xs text-slate-400">
                {authorityLabel}
                {target?.subjectName ? ` • Subject: ${target.subjectName}` : ''}
                {target?.facultyName ? ` (${target.facultyName})` : ''}
                {departmentName ? ` • ${departmentName}` : ''}
                {paymentStatus ? ` • Status: ${formatPaymentStatusLabel(paymentStatus)}` : ''}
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

        {isResubmission && rejectionReason && (
          <div className="mb-4 p-3 rounded-xl bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200 space-y-1">
            <p className="font-bold text-rose-300">Previous Payment Submission Rejected</p>
            <p>Reason: &quot;{rejectionReason}&quot; — Please upload corrected payment evidence below. Your original Request ID and prior payment history will be preserved.</p>
          </div>
        )}

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-950/50 border border-rose-500/50 text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Left Side: Department QR & Payment Instructions */}
          <div className="p-5 rounded-xl bg-slate-900/90 border border-slate-700/80 flex flex-col items-center text-center space-y-3">
            {departmentName && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-500/15 border border-blue-500/30 text-[10px] font-bold text-blue-300">
                <Building2 className="w-3 h-3" /> Responsible Department: {departmentName}
              </span>
            )}
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {qr?.is_common ? 'Common Institutional Payment QR' : qr?.title || 'Institutional Payment QR'}
            </span>

            {!qr || !qr.is_active ? (
              <div className="p-6 rounded-xl bg-rose-950/30 border border-rose-500/40 text-xs text-rose-300 space-y-2">
                <AlertCircle className="w-6 h-6 mx-auto text-rose-400" />
                <p className="font-bold">Payment Option Disabled or Not Configured</p>
                <p className="text-[11px] text-rose-200/80">
                  The active institutional payment QR code has not been enabled yet. Please contact your Head of Department or Administration.
                </p>
              </div>
            ) : qr.qr_image_url && qr.qr_image_url.trim() ? (
              <div className="space-y-2 flex flex-col items-center">
                {(qr.is_demo || qr.upi_id?.toLowerCase().endsWith('@test.invalid')) && (
                  <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-extrabold tracking-wide">
                    {qr.demo_banner || 'TEST QR – NOT VALID FOR PAYMENT'}
                  </span>
                )}
                <div className="p-3 bg-white rounded-xl shadow-lg">
                  <img
                    src={qr.qr_image_url}
                    alt="Institutional Payment QR Code"
                    className="w-44 h-44 object-contain"
                  />
                </div>
              </div>
            ) : (
              <div className="p-5 rounded-xl bg-slate-950 border border-amber-500/40 text-xs text-amber-200 space-y-1.5">
                <QrCode className="w-8 h-8 mx-auto text-amber-400" />
                <p className="font-bold">QR Code Not Yet Configured</p>
                <p className="text-[11px] text-slate-400">
                  The Head of Department has not uploaded the common institutional UPI QR code image yet.
                </p>
              </div>
            )}

            <div className="w-full p-2.5 rounded-lg bg-slate-800/80 border border-slate-700 text-xs space-y-1">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Applicable Department</span>
                <span className="font-semibold text-slate-200">{departmentName || authorityLabel}</span>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-slate-700/70">
                <span className="text-slate-400 text-[11px]">
                  {amount ? 'Applicable Amount' : 'Payment Evidence'}
                </span>
                <span className="text-sm sm:text-base font-bold text-emerald-400 font-mono">
                  {amount ? `₹ ${amount.toFixed(2)}` : 'Upload Receipt & UTR'}
                </span>
              </div>
            </div>

            {qr?.upi_id && (
              <div className="w-full flex items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-800/80 border border-slate-700 text-xs">
                <span className="font-mono text-slate-200 truncate">{qr.upi_id}</span>
                <button
                  type="button"
                  onClick={handleCopyUpi}
                  className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-700 transition"
                  title="Copy UPI ID"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            )}

            {qr?.account_details && (
              <p className="text-[10px] text-slate-400 font-mono leading-relaxed">
                {qr.account_details}
              </p>
            )}

            <p className="text-[11px] text-slate-300 leading-relaxed text-left bg-slate-950/60 p-3 rounded-lg border border-slate-800 w-full">
              {instructions}
            </p>
          </div>

          {/* Right Side: Screenshot Upload Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Upload Payment Screenshot *
              </label>
              <label className="flex flex-col items-center justify-center w-full h-36 border-2 border-dashed border-slate-700 rounded-xl hover:border-blue-500/60 bg-slate-900/50 cursor-pointer transition overflow-hidden">
                {screenshotDataUrl ? (
                  <img
                    src={screenshotDataUrl}
                    alt="Uploaded receipt preview"
                    className="h-full w-full object-contain p-1"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center pt-5 pb-6 text-slate-400">
                    <Upload className="w-7 h-7 mb-2 text-blue-400" />
                    <p className="text-xs font-medium text-slate-300">Click to select screenshot</p>
                    <p className="text-[10px] text-slate-500 mt-1">JPEG, PNG or WebP (Max 5MB)</p>
                  </div>
                )}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
              {screenshotDataUrl && (
                <div className="mt-1.5 flex items-center gap-1 text-[11px] text-emerald-400">
                  <FileCheck className="w-3.5 h-3.5" />
                  <span>Screenshot attached and ready to submit</span>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                UTR / Transaction Reference No. *
              </label>
              <input
                type="text"
                required
                value={transactionRef}
                onChange={(e) => setTransactionRef(e.target.value)}
                placeholder="e.g. UPI419283746102 / UTR123456"
                className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-blue-500 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Payment Remarks (Optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional note (e.g., paid via GPay / PhonePe)..."
                className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="p-3 rounded-xl bg-blue-950/30 border border-blue-800/40 flex items-start gap-2 text-[11px] text-blue-300">
              <ShieldAlert className="w-4 h-4 text-blue-400 flex-shrink-0 mt-0.5" />
              <span>
                Evidence is submitted for verification by the authorized department reviewer. Uploading does not automatically verify payment or approve clearance.
              </span>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !screenshotDataUrl || qrDisabledOrMissing}
                className="px-5 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 rounded-xl shadow-lg disabled:opacity-50 transition"
              >
                {isSubmitting ? 'Submitting...' : isResubmission ? 'Resubmit Payment Evidence' : 'Submit Payment Evidence'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
