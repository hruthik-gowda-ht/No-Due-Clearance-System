// ==============================================================================
// COLLEGE NO-DUE CLEARANCE MANAGEMENT SYSTEM
// Independent Clearance Dashboard (Section 8 & 11)
// Specialized view for Library, Accounts, and Laboratory staff
// ==============================================================================

import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';
import {
  ClearanceItem,
  ClearanceDecisionRecord,
  PaymentQrConfig,
  PaymentSubmission,
  RejectionCategoryType,
  RejectionReasonOption,
  getRejectionReasonOptionsForAuthority,
  formatRejectionCategoryLabel,
} from '../types/database';
import { StatusBadge } from '../components/StatusBadge';
import { RejectionModal } from '../components/RejectionModal';
import { PaymentEvidenceModal } from '../components/PaymentEvidenceModal';
import {
  BookOpen,
  Wallet,
  FlaskConical,
  CheckCircle2,
  XCircle,
  Clock,
  CreditCard,
  QrCode,
  AlertTriangle,
  Search,
  Filter,
  Check,
  X,
  Lock,
  ShieldAlert,
  History,
} from 'lucide-react';

interface ClearanceDashboardProps {
  authority: 'library' | 'accounts' | 'lab';
  reasonOptions?: RejectionReasonOption[];
  loadDepartmentData?: (userId?: string) => Promise<any>;
  submitDepartmentDecision?: (params: {
    itemId: string;
    reviewerId: string;
    decision: 'approve' | 'reject';
    remarks: string;
    rejectionCategory?: RejectionCategoryType;
    paymentRequired?: boolean;
    paymentAmount?: number;
    paymentQrId?: string;
    paymentInstructions?: string;
  }) => Promise<any>;
  submitPaymentReview?: (params: {
    submissionId: string;
    facultyId: string;
    confirm: boolean;
    remarks?: string;
  }) => Promise<any>;
}

export const ClearanceDashboard: React.FC<ClearanceDashboardProps> = ({
  authority,
  reasonOptions,
  loadDepartmentData,
  submitDepartmentDecision,
  submitPaymentReview,
}) => {
  const { user } = useAuth();

  const [items, setItems] = useState<ClearanceItem[]>([]);
  const [decisions, setDecisions] = useState<ClearanceDecisionRecord[]>([]);
  const [activeQr, setActiveQr] = useState<PaymentQrConfig | null>(null);
  const [availableQrs, setAvailableQrs] = useState<PaymentQrConfig[]>([]);
  const [pendingPayments, setPendingPayments] = useState<PaymentSubmission[]>([]);
  const [paymentHistory, setPaymentHistory] = useState<PaymentSubmission[]>([]);
  const [activeTab, setActiveTab] = useState<'clearances' | 'payments' | 'history'>('clearances');
  const [reviewingPayment, setReviewingPayment] = useState<PaymentSubmission | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Filters
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected' | 'payment_required'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Rejection modal & action lock
  const [rejectingItem, setRejectingItem] = useState<ClearanceItem | null>(null);
  const [processingItemId, setProcessingItemId] = useState<string | null>(null);
  const [notificationMsg, setNotificationMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const meta = {
    library: {
      name: 'Central Library Clearance Desk',
      icon: BookOpen,
      role: 'library_staff',
      color: 'blue',
      badgeColor: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
      description: 'Book return verification, catalog tracking, and library dues administration.',
    },
    accounts: {
      name: 'Finance & Student Accounts Desk',
      icon: Wallet,
      role: 'accounts_staff',
      color: 'emerald',
      badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
      description: 'Semester tuition fees, examination dues, institutional reconciliations, and academic ledger audit.',
    },
    lab: {
      name: user?.department ? `${user.department} Laboratory Desk` : 'Department Laboratory Clearance Desk',
      icon: FlaskConical,
      role: 'lab_staff',
      color: 'amber',
      badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
      description: user?.department
        ? `Laboratory clearance and apparatus inspections strictly isolated to ${user.department}.`
        : 'Workstation hardware, apparatus inspection, consumables, and breakage fee settlement.',
    },
  }[authority];

  const Icon = meta.icon;

  useEffect(() => {
    setActiveTab('clearances');
    setStatusFilter('all');
    setSearchQuery('');
    setRejectingItem(null);
    setReviewingPayment(null);
    setNotificationMsg(null);
    setItems([]);
    setDecisions([]);
    setPendingPayments([]);
    setPaymentHistory([]);
  }, [authority]);

  useEffect(() => {
    if (user && (user.role === meta.role || user.role === 'admin')) {
      loadData();
      const handleSync = () => {
        loadData(true);
      };
      window.addEventListener('storage', handleSync);
      window.addEventListener('focus', handleSync);
      return () => {
        window.removeEventListener('storage', handleSync);
        window.removeEventListener('focus', handleSync);
      };
    } else {
      setIsLoading(false);
    }
  }, [authority, user]);

  const effectiveReasonOptions = reasonOptions || getRejectionReasonOptionsForAuthority(authority);

  const loadByAuthority = (userId?: string) => {
    if (loadDepartmentData) return loadDepartmentData(userId);
    if (authority === 'library') return api.getLibraryClearanceData(userId);
    if (authority === 'accounts') return api.getAccountsClearanceData(userId);
    return api.getLabClearanceData(userId);
  };

  const submitByAuthority = (params: {
    itemId: string;
    reviewerId: string;
    decision: 'approve' | 'reject';
    remarks: string;
    rejectionCategory?: RejectionCategoryType;
    paymentRequired?: boolean;
    paymentAmount?: number;
    paymentQrId?: string;
    paymentInstructions?: string;
  }) => {
    if (submitDepartmentDecision) return submitDepartmentDecision(params);
    if (authority === 'library') return api.processLibraryDecision(params);
    if (authority === 'accounts') return api.processAccountsDecision(params);
    return api.processLabDecision(params);
  };

  const loadData = async (silent = false) => {
    try {
      if (!silent) setIsLoading(true);
      const data = await loadByAuthority(user?.id);
      const safeItems = Array.isArray(data?.items)
        ? data.items.filter((i: ClearanceItem) => i.authority === authority)
        : [];
      const safeDecisions = Array.isArray((data as any)?.decisions)
        ? (data as any).decisions.filter((d: ClearanceDecisionRecord) => d.authority === authority)
        : [];
      const safePending = Array.isArray((data as any)?.pendingPayments)
        ? (data as any).pendingPayments.filter((p: PaymentSubmission) => p.authority === authority)
        : [];
      const safeHistory = Array.isArray((data as any)?.paymentHistory)
        ? (data as any).paymentHistory.filter((p: PaymentSubmission) => p.authority === authority)
        : [];

      setItems(safeItems);
      setDecisions(safeDecisions);
      setActiveQr(data?.activeQr || null);
      setPendingPayments(safePending);
      setPaymentHistory(safeHistory);

      if ((data as any)?.availableQrs && (data as any).availableQrs.length > 0) {
        setAvailableQrs((data as any).availableQrs);
      } else {
        const qrs = await api.getPaymentQrs();
        const authorityQrs = qrs.filter((q) => q.authority === authority && q.is_active);
        setAvailableQrs(authorityQrs);
      }
    } catch (err) {
      console.error('Failed to load clearance data:', err);
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  const handleApprove = async (item: ClearanceItem) => {
    if (!user) return;
    try {
      setNotificationMsg(null);
      setProcessingItemId(item.id);
      await submitByAuthority({
        itemId: item.id,
        reviewerId: user.id,
        decision: 'approve',
        remarks: `${authority.toUpperCase()} clearance verified. All requirements satisfied.`,
      });
      setNotificationMsg({ type: 'success', text: `Clearance marked as Approved / Completed.` });
      await loadData();
    } catch (err: any) {
      setNotificationMsg({ type: 'error', text: err.message || 'Approval blocked.' });
    } finally {
      setProcessingItemId(null);
    }
  };

  const handleRejectSubmit = async (data: {
    category: RejectionCategoryType;
    explanation: string;
    paymentRequired: boolean;
    paymentAmount?: number;
    paymentQrId?: string;
    paymentInstructions?: string;
  }) => {
    if (!rejectingItem || !user) return;
    await submitByAuthority({
      itemId: rejectingItem.id,
      reviewerId: user.id,
      decision: 'reject',
      remarks: data.explanation,
      rejectionCategory: data.category,
      paymentRequired: data.paymentRequired,
      paymentAmount: data.paymentAmount,
      paymentQrId: data.paymentQrId,
      paymentInstructions: data.paymentInstructions,
    });
    setNotificationMsg({ type: 'success', text: 'Clearance rejection recorded. Student notified.' });
    await loadData();
  };

  if (!user || (user.role !== meta.role && user.role !== 'admin')) {
    return (
      <div className="max-w-4xl mx-auto py-12 px-4 text-center">
        <p className="text-slate-400">
          Unauthorized: Only {authority.toUpperCase()} clearance staff can access this desk.
        </p>
      </div>
    );
  }

  const scopedItems = items.filter((i) => i.authority === authority);
  const scopedDecisions = decisions.filter((d) => d.authority === authority);
  const scopedPendingPayments = pendingPayments.filter((p) => p.authority === authority);
  const scopedPaymentHistory = paymentHistory.filter((p) => p.authority === authority);

  // Section 8.3 Clearance Metrics derived strictly from this authority's records
  const metrics = {
    total: scopedItems.length,
    pending: scopedItems.filter((i) => i.status?.toUpperCase() === 'PENDING').length,
    approved: scopedItems.filter((i) => i.status?.toUpperCase() === 'APPROVED').length,
    rejected: scopedItems.filter((i) => i.status?.toUpperCase() === 'REJECTED').length,
    paymentRequired: scopedItems.filter((i) => i.payment_required && (i.payment_status?.toUpperCase() === 'PENDING_PAYMENT' || (i.payment_status as string) === 'required')).length,
    evidenceUploaded: scopedItems.filter((i) => i.payment_status?.toUpperCase() === 'PENDING_REVIEW' || (i.payment_status as string) === 'screenshot_uploaded').length,
    paymentConfirmed: scopedItems.filter((i) => i.payment_status?.toUpperCase() === 'CONFIRMED' || (i.payment_status as string) === 'verified_by_faculty').length,
  };

  // Search & status partitions (Pending, Approved/Completed, Rejected kept cleanly separate)
  const searchFilteredItems = scopedItems.filter((item) => {
    if (!searchQuery) return true;
    const req = (item as any).request;
    const student = req?.student;
    const q = searchQuery.toLowerCase();
    return (
      Boolean(student?.full_name?.toLowerCase().includes(q)) ||
      Boolean(student?.student_id?.toLowerCase().includes(q)) ||
      Boolean(req?.request_code?.toLowerCase().includes(q)) ||
      item.id.toLowerCase().includes(q)
    );
  });

  const pendingQueueItems = searchFilteredItems.filter((i) => i.status?.toUpperCase() === 'PENDING');
  const approvedQueueItems = searchFilteredItems.filter((i) => i.status?.toUpperCase() === 'APPROVED');
  const rejectedQueueItems = searchFilteredItems.filter((i) => i.status?.toUpperCase() === 'REJECTED');
  const filteredItems = searchFilteredItems.filter((item) => {
    if (statusFilter === 'all') return true;
    if (statusFilter === 'payment_required') return item.payment_required;
    return item.status?.toLowerCase() === statusFilter.toLowerCase();
  });

  const filteredDecisions = scopedDecisions.filter((d) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      Boolean(d.student_name?.toLowerCase().includes(q)) ||
      Boolean(d.student_code?.toLowerCase().includes(q)) ||
      Boolean(d.request_code?.toLowerCase().includes(q)) ||
      Boolean(d.reviewer_name?.toLowerCase().includes(q)) ||
      d.request_id.toLowerCase().includes(q)
    );
  });

  const renderClearanceSection = (
    sectionItems: ClearanceItem[],
    heading: string,
    badgeTone: 'amber' | 'emerald' | 'rose' | 'blue',
    emptyMessage: string
  ) => {
    const toneClasses = {
      amber: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
      rose: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
      blue: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
    }[badgeTone];

    return (
      <div className="glass-panel rounded-3xl border border-slate-700/80 shadow-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-800 bg-slate-900/60 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-100">{heading}</h3>
          <span className={`text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full border ${toneClasses}`}>
            {sectionItems.length} record{sectionItems.length === 1 ? '' : 's'}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/80 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
              <tr>
                <th className="p-4">Student &amp; Request ID</th>
                <th className="p-4">Period</th>
                <th className="p-4">Faculty Prereq</th>
                <th className="p-4">Clearance Status</th>
                <th className="p-4">Payment Requirements</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {sectionItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500">
                    {emptyMessage}
                  </td>
                </tr>
              ) : (
                sectionItems.map((item) => {
                  const req = (item as any).request;
                  const student = req?.student;
                  const isFacultyApproved = req?.faculty_status?.toUpperCase() === 'APPROVED';
                  const isApproved = item.status?.toUpperCase() === 'APPROVED';
                  const isRejected = item.status?.toUpperCase() === 'REJECTED';
                  const payNorm = (item.payment_status || '').toUpperCase();
                  const hasUnconfirmedPayment = Boolean(
                    item.payment_required &&
                      !['CONFIRMED', 'VERIFIED_BY_FACULTY', 'NOT_REQUIRED'].includes(payNorm)
                  );
                  const canApprove =
                    isFacultyApproved &&
                    !isApproved &&
                    !isRejected &&
                    !hasUnconfirmedPayment &&
                    processingItemId !== item.id;

                  return (
                    <tr key={item.id} className="hover:bg-slate-800/30 transition">
                      <td className="p-4">
                        <p className="font-bold text-slate-200">{student?.full_name || 'Student'}</p>
                        <p className="font-mono text-slate-400 text-[11px]">{student?.student_id || 'N/A'}</p>
                        <p className="font-mono text-blue-300 text-[10px]">{req?.request_code || item.request_id}</p>
                      </td>
                      <td className="p-4">
                        <p className="text-slate-300 font-semibold">{req?.academic_year}</p>
                        <p className="text-slate-400 text-[11px]">{req?.department || '—'}</p>
                        <p className="text-slate-500 text-[11px]">Semester {req?.semester}</p>
                      </td>
                      <td className="p-4">
                        {isFacultyApproved ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Faculty Approved
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-400">
                            <Clock className="w-3.5 h-3.5" /> Awaiting Faculty
                          </span>
                        )}
                      </td>
                      <td className="p-4">
                        <StatusBadge status={item.status} type="stage" size="sm" />
                        {item.remarks && (
                          <p className="text-[10px] text-slate-400 italic mt-1 line-clamp-1">
                            "{item.remarks}"
                          </p>
                        )}
                        {item.reviewed_by_name && (
                          <p className="text-[10px] text-slate-500 mt-0.5">
                            By: {item.reviewed_by_name}
                          </p>
                        )}
                      </td>
                      <td className="p-4">
                        {item.payment_required ? (
                          <div className="space-y-0.5">
                            <span className="font-mono font-bold text-amber-400 text-xs">
                              {typeof item.payment_amount === 'number' && item.payment_amount > 0
                                ? `₹ ${item.payment_amount.toFixed(2)}`
                                : 'Receipt & UTR Required'}
                            </span>
                            <div className="text-[10px]">
                              <StatusBadge status={item.payment_status} type="payment" size="sm" />
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-500">No payment dues</span>
                        )}
                      </td>
                      <td className="p-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {isApproved ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold">
                              <Lock className="w-3 h-3" />
                              Approved / Completed
                            </span>
                          ) : isRejected ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[11px] font-bold">
                              <Lock className="w-3 h-3" />
                              {hasUnconfirmedPayment
                                ? 'Rejected (Awaiting Payment Verification)'
                                : 'Rejected (Awaiting Resubmission)'}
                            </span>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleApprove(item)}
                                disabled={!canApprove}
                                title={
                                  !isFacultyApproved
                                    ? 'Blocked: Faculty academic verification must be approved first.'
                                    : hasUnconfirmedPayment
                                    ? 'Blocked: Required payment evidence must be verified first.'
                                    : 'Approve clearance directly'
                                }
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1 ${
                                  canApprove
                                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm'
                                    : 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700'
                                }`}
                              >
                                <Check className="w-3.5 h-3.5" />
                                {processingItemId === item.id ? 'Approving...' : 'Approve'}
                              </button>

                              <button
                                type="button"
                                onClick={() => setRejectingItem(item)}
                                disabled={!isFacultyApproved || processingItemId === item.id}
                                title={
                                  !isFacultyApproved
                                    ? 'Blocked: Faculty academic verification must be approved first.'
                                    : 'Reject clearance with reason'
                                }
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1 ${
                                  isFacultyApproved && processingItemId !== item.id
                                    ? 'bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border border-rose-800/50'
                                    : 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700'
                                }`}
                              >
                                <X className="w-3.5 h-3.5" />
                                Reject
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-8 animate-in fade-in">
      {/* Header Banner */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 border border-slate-700/70 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 left-8 right-8 h-px bg-gradient-to-r from-transparent via-blue-400/50 to-transparent pointer-events-none" />
        <div className="absolute -top-16 right-0 w-96 h-96 bg-blue-600/15 rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-600 flex items-center justify-center text-white text-2xl font-black shadow-xl shadow-blue-500/25 border border-white/20 flex-shrink-0">
              <Icon className="w-8 h-8" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-black text-white tracking-tight">{meta.name}</h1>
                <span className={`px-2.5 py-0.5 rounded-full border text-xs font-bold uppercase ${meta.badgeColor}`}>
                  {authority} Authority
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-400 mt-1">{meta.description}</p>
            </div>
          </div>
        </div>

        {/* Section 8.3 Real Metrics Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 mt-8 pt-6 border-t border-slate-800">
          <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800">
            <span className="text-[10px] font-bold uppercase text-slate-400 block">Total Items</span>
            <span className="text-xl font-black text-slate-100 font-mono">{metrics.total}</span>
          </div>
          <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800">
            <span className="text-[10px] font-bold uppercase text-slate-400 block">Pending</span>
            <span className="text-xl font-black text-blue-400 font-mono">{metrics.pending}</span>
          </div>
          <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800">
            <span className="text-[10px] font-bold uppercase text-slate-400 block">Approved / Completed</span>
            <span className="text-xl font-black text-emerald-400 font-mono">{metrics.approved}</span>
          </div>
          <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800">
            <span className="text-[10px] font-bold uppercase text-slate-400 block">Rejected</span>
            <span className="text-xl font-black text-rose-400 font-mono">{metrics.rejected}</span>
          </div>
          <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800">
            <span className="text-[10px] font-bold uppercase text-slate-400 block">Payment Req.</span>
            <span className="text-xl font-black text-amber-400 font-mono">{metrics.paymentRequired}</span>
          </div>
          <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800">
            <span className="text-[10px] font-bold uppercase text-slate-400 block">Evidence Uploaded</span>
            <span className="text-xl font-black text-purple-400 font-mono">{metrics.evidenceUploaded}</span>
          </div>
          <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800">
            <span className="text-[10px] font-bold uppercase text-slate-400 block">Payment Confirmed</span>
            <span className="text-xl font-black text-emerald-400 font-mono">{metrics.paymentConfirmed}</span>
          </div>
        </div>
      </div>

      {notificationMsg && (
        <div
          className={`p-4 rounded-2xl border text-xs flex items-center justify-between animate-in fade-in ${
            notificationMsg.type === 'success'
              ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-300'
              : 'bg-rose-950/40 border-rose-500/50 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {notificationMsg.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-400" />
            )}
            <span>{notificationMsg.text}</span>
          </div>
          <button onClick={() => setNotificationMsg(null)} className="text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Read-Only Active Payment QR View (Central Accounts/Library managed by Admin; Lab managed by Department HOD / Admin) */}
      {(activeQr || availableQrs[0]) && (() => {
        const displayQr = activeQr || availableQrs[0];
        const isDemo = Boolean(displayQr.is_demo || (displayQr.upi_id && displayQr.upi_id.toLowerCase().endsWith('@test.invalid')));
        const managerLabel =
          authority === 'lab'
            ? 'Managed by Department HOD / Admin (Read-Only)'
            : 'Managed by System Admin (Read-Only)';
        return (
          <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="p-2 bg-white rounded-xl flex-shrink-0">
                {displayQr.qr_image_url ? (
                  <img
                    src={displayQr.qr_image_url}
                    alt={`${authority} QR`}
                    className="w-16 h-16 object-contain"
                  />
                ) : (
                  <QrCode className="w-10 h-10 text-slate-400" />
                )}
              </div>
              <div className="space-y-1 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-100">{displayQr.title}</span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[10px] font-semibold text-slate-300 inline-flex items-center gap-1">
                    <Lock className="w-3 h-3 text-slate-400" />
                    {managerLabel}
                  </span>
                  {isDemo && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-[10px] font-extrabold text-amber-300">
                      {displayQr.demo_banner || 'TEST QR – NOT VALID FOR PAYMENT'}
                    </span>
                  )}
                </div>
                <p className="font-mono text-[11px] text-blue-300">UPI / Desk ID: {displayQr.upi_id}</p>
                <p className="text-[11px] text-slate-400 line-clamp-2">{displayQr.instructions}</p>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Tabs: Clearance Queue vs Payment Verification Review */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('clearances')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
            activeTab === 'clearances'
              ? 'bg-blue-600 text-white shadow-md'
              : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
          }`}
        >
          <ShieldAlert className="w-4 h-4" />
          Clearance Queue ({scopedItems.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('payments')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
            activeTab === 'payments'
              ? 'bg-amber-600 text-white shadow-md'
              : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
          }`}
        >
          <CreditCard className="w-4 h-4" />
          Payment Verification Queue
          {scopedPendingPayments.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">
              {scopedPendingPayments.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
            activeTab === 'history'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
          }`}
        >
          <History className="w-4 h-4" />
          Approval History ({scopedDecisions.length})
        </button>
      </div>

      {activeTab === 'history' && (
        <div className="space-y-6">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search history by student, USN, request ID, or reviewer..."
              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="glass-panel rounded-3xl border border-slate-700/80 shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-800 bg-slate-900/60 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-indigo-400" />
                <h3 className="text-sm font-bold text-slate-100">
                  {meta.name} — Staff Activity &amp; Approval History
                </h3>
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                {filteredDecisions.length} recorded decision{filteredDecisions.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/80 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
                  <tr>
                    <th className="p-4">Student &amp; USN</th>
                    <th className="p-4">Request ID &amp; Dept</th>
                    <th className="p-4">Staff Responsible</th>
                    <th className="p-4">Decision</th>
                    <th className="p-4">Rejection Reason / Remarks</th>
                    <th className="p-4">Current Task Status</th>
                    <th className="p-4 text-right">Decided At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {filteredDecisions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-500">
                        No approval or rejection decisions recorded for {authority.toUpperCase()} yet.
                      </td>
                    </tr>
                  ) : (
                    filteredDecisions.map((d) => {
                      const isDecApprove = d.decision === 'APPROVED';
                      const liveStatus = (d.current_task_status || d.decision).toUpperCase();
                      const reasonLabel = d.rejection_category
                        ? formatRejectionCategoryLabel(d.rejection_category)
                        : null;

                      return (
                        <tr key={d.id} className="hover:bg-slate-800/30 transition">
                          <td className="p-4">
                            <p className="font-bold text-slate-200">{d.student_name || 'Student'}</p>
                            <p className="font-mono text-slate-400 text-[11px]">{d.student_code || 'N/A'}</p>
                          </td>
                          <td className="p-4">
                            <p className="font-mono font-bold text-blue-300">{d.request_code || d.request_id}</p>
                            <p className="text-slate-400 text-[11px] uppercase">
                              {d.authority}{d.department ? ` • ${d.department}` : ''}
                            </p>
                          </td>
                          <td className="p-4 text-slate-200 font-semibold">{d.reviewer_name}</td>
                          <td className="p-4">
                            {isDecApprove ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold">
                                Approved
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[10px] font-bold">
                                Rejected
                              </span>
                            )}
                          </td>
                          <td className="p-4 text-slate-400">
                            {reasonLabel && (
                              <span className="inline-block px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[10px] font-bold mr-1.5">
                                {reasonLabel}
                              </span>
                            )}
                            <span className="italic">{d.remarks || '—'}</span>
                          </td>
                          <td className="p-4">
                            <StatusBadge status={liveStatus} type="stage" size="sm" />
                          </td>
                          <td className="p-4 text-right font-mono text-slate-400 text-[11px]">
                            {new Date(d.decided_at).toLocaleString()}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'payments' && (
        <div className="space-y-6">
          {activeQr && (
            <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-900/80 border border-slate-700/70 w-fit">
              {activeQr.qr_image_url ? (
                <img
                  src={activeQr.qr_image_url}
                  alt="Active Payment QR"
                  className="w-12 h-12 rounded-lg bg-white p-1 flex-shrink-0 object-contain"
                />
              ) : (
                <div className="w-12 h-12 rounded-lg bg-slate-900 border border-slate-700 flex items-center justify-center flex-shrink-0">
                  <QrCode className="w-5 h-5 text-slate-400" />
                </div>
              )}
              <div className="truncate text-[11px]">
                <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider block">
                  {activeQr.is_common ? 'Common Institutional QR (Read-Only)' : `${authority.toUpperCase()} Payment QR (Read-Only)`}
                </span>
                <p className="text-xs font-bold text-slate-200 truncate">{activeQr.title}</p>
                <p className="font-mono text-blue-400 truncate">{activeQr.upi_id}</p>
              </div>
            </div>
          )}

          <div className="glass-panel rounded-3xl border border-slate-700/80 shadow-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/80 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
                  <tr>
                    <th className="p-4">Student &amp; USN</th>
                    <th className="p-4">Request ID &amp; Dept</th>
                    <th className="p-4">Amount</th>
                    <th className="p-4">UTR / Ref</th>
                    <th className="p-4">Status</th>
                    <th className="p-4 text-right">Review</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {scopedPaymentHistory.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-500">
                        No payment submissions recorded for this desk yet.
                      </td>
                    </tr>
                  ) : (
                    scopedPaymentHistory.map((sub) => (
                      <tr key={sub.id} className="hover:bg-slate-800/30 transition">
                        <td className="p-4">
                          <p className="font-bold text-slate-200">{sub.student_name}</p>
                          <p className="font-mono text-slate-400 text-[11px]">{sub.student_usn || 'N/A'}</p>
                        </td>
                        <td className="p-4">
                          <p className="font-mono font-bold text-blue-300">{sub.request_code || sub.request_id}</p>
                          <p className="text-slate-400 text-[11px]">{sub.department || authority.toUpperCase()}</p>
                        </td>
                        <td className="p-4 font-mono font-bold text-emerald-400 text-sm">
                          {typeof sub.amount === 'number' && sub.amount > 0 ? `₹ ${sub.amount.toFixed(2)}` : 'Receipt Uploaded'}
                        </td>
                        <td className="p-4 font-mono text-slate-300">
                          {sub.transaction_reference || 'N/A'}
                        </td>
                        <td className="p-4">
                          <StatusBadge status={sub.verification_status} type="payment" size="sm" />
                          {sub.rejection_reason && (
                            <p className="text-[10px] text-rose-300 mt-1 line-clamp-1">&quot;{sub.rejection_reason}&quot;</p>
                          )}
                        </td>
                        <td className="p-4 text-right">
                          {sub.verification_status === 'PENDING_REVIEW' ? (
                            <button
                              type="button"
                              onClick={() => setReviewingPayment(sub)}
                              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs shadow-md transition flex items-center gap-1.5 ml-auto"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              Inspect &amp; Verify
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setReviewingPayment(sub)}
                              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition ml-auto"
                            >
                              View Evidence
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'clearances' && (
      <>
      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by student name, ID..."
            className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Filter className="w-4 h-4 text-slate-400" />
          {(['all', 'pending', 'approved', 'rejected', 'payment_required'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition ${
                statusFilter === st
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 bg-slate-900 border border-slate-800'
              }`}
            >
              {st === 'approved' ? 'Approved / Completed' : st.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Separated Pending, Approved/Completed & Rejected Clearance Tables */}
      {statusFilter === 'all' ? (
        <div className="space-y-6">
          {renderClearanceSection(
            pendingQueueItems,
            'Pending Clearance Tasks',
            'amber',
            'No pending clearance tasks right now.'
          )}
          {renderClearanceSection(
            approvedQueueItems,
            'Approved / Completed Clearances',
            'emerald',
            'No approved clearances recorded yet.'
          )}
          {renderClearanceSection(
            rejectedQueueItems,
            'Rejected Clearances (Awaiting Resubmission / Payment)',
            'rose',
            'No rejected clearance tasks.'
          )}
        </div>
      ) : (
        renderClearanceSection(
          filteredItems,
          statusFilter === 'pending'
            ? 'Pending Clearance Tasks'
            : statusFilter === 'approved'
            ? 'Approved / Completed Clearances'
            : statusFilter === 'rejected'
            ? 'Rejected Clearances (Awaiting Resubmission / Payment)'
            : 'Payment Required Clearances',
          statusFilter === 'approved'
            ? 'emerald'
            : statusFilter === 'rejected'
            ? 'rose'
            : statusFilter === 'pending'
            ? 'amber'
            : 'blue',
          'No clearance records found for this authority matching criteria.'
        )
      )}
      </>
      )}

      {/* Rejection / Payment Requirement Modal */}
      {rejectingItem && (
        <RejectionModal
          isOpen={Boolean(rejectingItem)}
          onClose={() => setRejectingItem(null)}
          title={`Reject ${authority.toUpperCase()} Clearance`}
          stageName={`${meta.name}`}
          departmentName={(rejectingItem as any).request?.department || user?.department}
          isClearanceAuthority={true}
          availableQrs={availableQrs}
          reasonOptions={effectiveReasonOptions}
          onSubmit={handleRejectSubmit}
        />
      )}

      {/* Payment Verification Modal */}
      {reviewingPayment && user && (
        <PaymentEvidenceModal
          isOpen={Boolean(reviewingPayment)}
          onClose={() => setReviewingPayment(null)}
          submission={reviewingPayment}
          reviewerId={user.id}
          reviewerLabel={`${meta.name} — Payment Verification`}
          onSuccess={loadData}
          onSubmit={
            submitPaymentReview ||
            (authority === 'library'
              ? api.reviewLibraryPayment
              : authority === 'accounts'
              ? api.reviewAccountsPayment
              : api.reviewLabPayment)
          }
        />
      )}
    </div>
  );
};
