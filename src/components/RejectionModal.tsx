// ==============================================================================
// CAUVERY INSTITUTE OF TECHNOLOGY (Affiliated to VTU)
// COLLEGE NO-DUE CLEARANCE MANAGEMENT SYSTEM
// RejectionModal Component (Predefined Rejection Reasons & Attendance Payment)
// ==============================================================================

import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import {
  RejectionCategoryType,
  PaymentQrConfig,
  RejectionReasonOption,
  REJECTION_REASON_OPTIONS,
} from '../types/database';
import { AlertTriangle, X, DollarSign, QrCode, FileText, Building2, ShieldAlert } from 'lucide-react';

interface RejectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  stageName: string;
  departmentName?: string;
  departmentQr?: PaymentQrConfig | null;
  isClearanceAuthority?: boolean;
  availableQrs?: PaymentQrConfig[];
  reasonOptions?: RejectionReasonOption[];
  onSubmit: (data: {
    category: RejectionCategoryType;
    explanation: string;
    paymentRequired: boolean;
    paymentAmount?: number;
    paymentQrId?: string;
    paymentInstructions?: string;
  }) => Promise<void>;
}

export const RejectionModal: React.FC<RejectionModalProps> = ({
  isOpen,
  onClose,
  title,
  stageName,
  departmentName,
  departmentQr = null,
  isClearanceAuthority = false,
  availableQrs = [],
  reasonOptions = REJECTION_REASON_OPTIONS,
  onSubmit,
}) => {
  const [category, setCategory] = useState<RejectionCategoryType | ''>('');
  const [explanation, setExplanation] = useState('');
  const [paymentRequired, setPaymentRequired] = useState(false);
  const [amount, setAmount] = useState<string>('');
  const [selectedQrId, setSelectedQrId] = useState<string>(availableQrs[0]?.id || '');
  const [instructions, setInstructions] = useState('');
  const [commonQr, setCommonQr] = useState<PaymentQrConfig | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCategory('');
      setExplanation('');
      setPaymentRequired(false);
      setAmount('');
      setSelectedQrId(availableQrs[0]?.id || '');
      setInstructions('');
      setError(null);
      api.getCommonPaymentQr().then((cqr) => setCommonQr(cqr)).catch(() => setCommonQr(null));
    }
  }, [isOpen, availableQrs]);

  // Auto-resolve department QR, HOD Common Institutional QR & configured amount when "Attendance Shortage" is chosen
  const resolvedAttendanceQr = isClearanceAuthority
    ? availableQrs.find((q) => q.id === selectedQrId && q.is_active) || availableQrs.find((q) => q.is_active) || departmentQr
    : departmentQr;

  const activeCommonQr = commonQr && commonQr.is_active && commonQr.qr_image_url?.trim() ? commonQr : null;
  const effectiveQrImageUrl = activeCommonQr?.qr_image_url || resolvedAttendanceQr?.qr_image_url || '';
  const effectiveQrTitle = activeCommonQr?.title || resolvedAttendanceQr?.title || '';
  const effectiveQrInstructions = activeCommonQr?.instructions || resolvedAttendanceQr?.instructions || '';

  const configuredAttendanceAmount = resolvedAttendanceQr
    ? resolvedAttendanceQr.payment_amount ?? resolvedAttendanceQr.default_amount ?? 0
    : 0;

  useEffect(() => {
    if (category === 'attendance_shortage' && isClearanceAuthority && resolvedAttendanceQr) {
      setPaymentRequired(true);
      setSelectedQrId(resolvedAttendanceQr.id);
      if (configuredAttendanceAmount > 0) {
        setAmount(String(configuredAttendanceAmount));
      }
      if (resolvedAttendanceQr.instructions) {
        setInstructions(resolvedAttendanceQr.instructions);
      }
    }
  }, [category, isClearanceAuthority, resolvedAttendanceQr, configuredAttendanceAmount]);

  if (!isOpen) return null;

  const isOther = category === 'other';
  const isAttendanceShortage = category === 'attendance_shortage';

  const attendanceQrReady = Boolean(
    resolvedAttendanceQr &&
      resolvedAttendanceQr.is_active &&
      effectiveQrImageUrl.trim()
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!category) {
      setError('Please select a rejection reason from the dropdown.');
      return;
    }

    if (isOther && (!explanation || !explanation.trim())) {
      setError('Explanation is mandatory when "Other" is selected.');
      return;
    }

    if (isAttendanceShortage) {
      if (!resolvedAttendanceQr || !resolvedAttendanceQr.is_active) {
        setError(
          `Department payment option for ${departmentName || stageName} is disabled or not configured by Admin.`
        );
        return;
      }
      if (!effectiveQrImageUrl.trim()) {
        setError(
          `No payment QR code image has been configured. Upload the common institutional QR in HOD Dashboard or department QR in Admin.`
        );
        return;
      }
    }

    let finalPaymentRequired = paymentRequired;
    let parsedAmount: number | undefined;
    let finalQrId: string | undefined;
    let finalInstructions: string | undefined;

    if (isAttendanceShortage && resolvedAttendanceQr) {
      finalPaymentRequired = true;
      parsedAmount = configuredAttendanceAmount > 0 ? configuredAttendanceAmount : undefined;
      finalQrId = resolvedAttendanceQr.id;
      finalInstructions = instructions.trim() || resolvedAttendanceQr.instructions;
    } else if (isClearanceAuthority && paymentRequired) {
      if (amount.trim()) {
        const num = parseFloat(amount);
        if (isNaN(num) || num < 0) {
          setError('Please enter a valid non-negative payment amount.');
          return;
        }
        parsedAmount = num > 0 ? num : undefined;
      }
      if (!selectedQrId) {
        setError('Please select an active Payment QR.');
        return;
      }
      finalQrId = selectedQrId;
      finalInstructions = instructions.trim() || undefined;
    }

    try {
      setIsSubmitting(true);
      await onSubmit({
        category,
        explanation: explanation.trim(),
        paymentRequired: finalPaymentRequired,
        paymentAmount: parsedAmount,
        paymentQrId: finalQrId,
        paymentInstructions: finalInstructions,
      });
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to reject request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in">
      <div className="relative w-full max-w-lg glass-panel rounded-2xl border border-slate-700/80 p-6 shadow-2xl overflow-y-auto max-h-[90vh]">
        <div className="flex items-center justify-between pb-4 border-b border-slate-700/60 mb-5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-100">{title}</h3>
              <p className="text-xs text-slate-400">
                Stage: <span className="text-slate-300 font-medium">{stageName}</span>
                {departmentName ? ` • Department: ${departmentName}` : ''}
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

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 1. Predefined Rejection Reason Dropdown */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Rejection Reason *
            </label>
            <select
              value={category}
              onChange={(e) => {
                const nextCategory = e.target.value as RejectionCategoryType | '';
                setError(null);
                setCategory(nextCategory);
                if (nextCategory !== 'other') {
                  setExplanation('');
                }
                const matchedOpt = reasonOptions.find((opt) => opt.value === nextCategory);
                if (isClearanceAuthority && matchedOpt?.requiresFineDefault) {
                  setPaymentRequired(true);
                  const fallbackQr =
                    availableQrs.find((q) => q.is_active) ||
                    (activeCommonQr ? activeCommonQr : undefined);
                  if (fallbackQr && !selectedQrId) {
                    setSelectedQrId(fallbackQr.id);
                  }
                  const presetAmt = fallbackQr?.payment_amount ?? fallbackQr?.default_amount;
                  if (!amount && presetAmt && presetAmt > 0) {
                    setAmount(String(presetAmt));
                  }
                } else if (nextCategory !== 'attendance_shortage') {
                  setPaymentRequired(false);
                }
              }}
              required
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-rose-500 transition"
            >
              <option value="" disabled>
                -- Select Rejection Reason --
              </option>
              {reasonOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* 2. Conditional Mandatory Explanation Field ONLY when "Other" is Selected */}
          {isOther && (
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-rose-300 mb-1.5 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" />
                Explanation for Rejection * (Mandatory for "Other")
              </label>
              <textarea
                rows={3}
                required
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                placeholder="Enter a detailed explanation for this rejection..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-rose-500/60 text-slate-100 text-sm focus:outline-none focus:border-rose-400 transition"
              />
            </div>
          )}

          {/* 3. Auto-Identified Department Attendance Shortage Payment Workflow */}
          {isAttendanceShortage && (
            <div
              className={`p-4 rounded-xl border space-y-3 ${
                attendanceQrReady
                  ? 'bg-amber-950/30 border-amber-500/40'
                  : 'bg-rose-950/30 border-rose-500/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-amber-400" />
                  Department Payment Workflow
                </span>
                <span className="px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-[10px] font-bold text-slate-300">
                  {resolvedAttendanceQr?.department_name || departmentName || stageName}
                </span>
              </div>

              {attendanceQrReady && resolvedAttendanceQr ? (
                <div className="flex items-start gap-3">
                  <div className="p-1.5 bg-white rounded-lg flex-shrink-0">
                    <img
                      src={effectiveQrImageUrl}
                      alt="Institutional Payment QR"
                      className="w-16 h-16 object-contain"
                    />
                  </div>
                  <div className="space-y-1 text-xs">
                    {(resolvedAttendanceQr.is_demo || resolvedAttendanceQr.upi_id?.toLowerCase().endsWith('@test.invalid')) && !activeCommonQr && (
                      <p className="inline-block px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-extrabold">
                        {resolvedAttendanceQr.demo_banner || 'TEST QR – NOT VALID FOR PAYMENT'}
                      </p>
                    )}
                    <p className="font-bold text-slate-100">{effectiveQrTitle}</p>
                    {isClearanceAuthority && configuredAttendanceAmount > 0 && (
                      <p className="font-mono text-emerald-400 font-bold">
                        Configured Fine Amount: ₹ {configuredAttendanceAmount.toFixed(2)}
                      </p>
                    )}
                    <p className="text-[11px] text-slate-300 line-clamp-2">
                      {effectiveQrInstructions}
                    </p>
                    <p className="text-[10px] text-amber-300/90">
                      Student will see the active institutional QR code for {resolvedAttendanceQr.department_name || departmentName || stageName} payment evidence upload.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2 text-xs text-rose-300">
                  <ShieldAlert className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Payment QR Not Configured</p>
                    <p className="text-[11px] text-rose-200/80 mt-0.5">
                      Ensure HOD has uploaded the common institutional UPI QR code (or Admin/HOD enabled the department QR) for{' '}
                      <strong>{departmentName || stageName}</strong>.
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 4. Optional Fine / Dues Payment for Clearance Desks (when not Attendance Shortage) */}
          {isClearanceAuthority && !isAttendanceShortage && (
            <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-700/70 space-y-3">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={paymentRequired}
                  onChange={(e) => setPaymentRequired(e.target.checked)}
                  className="w-4 h-4 rounded bg-slate-800 border-slate-600 text-rose-500 focus:ring-rose-500"
                />
                <span className="text-sm font-semibold text-slate-200 flex items-center gap-1.5">
                  <DollarSign className="w-4 h-4 text-amber-400" />
                  Require Fine / Dues Settle Payment
                </span>
              </label>

              {paymentRequired && (
                <div className="space-y-3 pt-2 border-t border-slate-700/60">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1">
                        Fine Amount (₹ INR — Optional)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder="Optional amount"
                        className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-600 text-slate-100 text-sm focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1 flex items-center gap-1">
                        <QrCode className="w-3.5 h-3.5 text-blue-400" /> Select Active QR *
                      </label>
                      <select
                        value={selectedQrId}
                        onChange={(e) => setSelectedQrId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-600 text-slate-100 text-xs focus:outline-none focus:border-blue-500"
                      >
                        {availableQrs.length === 0 && !activeCommonQr ? (
                          <option value="">No active QR configured</option>
                        ) : (
                          <>
                            {activeCommonQr && (
                              <option value={activeCommonQr.id}>
                                {activeCommonQr.title} ({activeCommonQr.upi_id})
                              </option>
                            )}
                            {availableQrs.map((q) => (
                              <option key={q.id} value={q.id}>
                                {q.title} ({q.upi_id})
                              </option>
                            ))}
                          </>
                        )}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">
                      Payment Instructions for Student
                    </label>
                    <input
                      type="text"
                      value={instructions}
                      onChange={(e) => setInstructions(e.target.value)}
                      placeholder="Scan UPI QR, enter USN in remark, and upload receipt with UTR..."
                      className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-600 text-slate-100 text-xs focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-700/60">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                isSubmitting ||
                !category ||
                (isOther && !explanation.trim()) ||
                (isAttendanceShortage && !attendanceQrReady)
              }
              className="px-5 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 rounded-xl shadow-lg shadow-rose-900/30 disabled:opacity-50 disabled:cursor-not-allowed transition"
            >
              {isSubmitting ? 'Submitting...' : 'Confirm Rejection'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
