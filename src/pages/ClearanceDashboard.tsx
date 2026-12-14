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
  PaymentQrConfig,
  PaymentSubmission,
  AuthorityType,
  RejectionCategoryType,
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
} from 'lucide-react';

interface ClearanceDashboardProps {
  authority: 'library' | 'accounts' | 'lab';
}

export const ClearanceDashboard: React.FC<ClearanceDashboardProps> = ({ authority }) => {
  const { user } = useAuth();

  const [items, setItems] = useState<ClearanceItem[]>([]);
  const [activeQr, setActiveQr] = useState<PaymentQrConfig | null>(null);
  const [availableQrs, setAvailableQrs] = useState<PaymentQrConfig[]>([]);
  const [pendingPayments, setPendingPayments] = useState<PaymentSubmission[]>([]);
  const [paymentHistory, setPaymentHistory] = useState<PaymentSubmission[]>([]);
  const [activeTab, setActiveTab] = useState<'clearances' | 'payments'>('clearances');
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
    setPendingPayments([]);
    setPaymentHistory([]);
  }, [authority]);

  useEffect(() => {
    if (user && (user.role === meta.role || user.role === 'admin')) {
      loadData();
    } else {
      setIsLoading(false);
    }
  }, [authority, user]);

  const loadData = async () => {
    try {
      setIsLoading(true);
      const data = await api.getAuthorityClearanceData(authority, user?.id);
      const safeItems = Array.isArray(data?.items)
        ? data.items.filter((i: ClearanceItem) => i.authority === authority)
        : [];
      const safePending = Array.isArray((data as any)?.pendingPayments)
        ? (data as any).pendingPayments.filter((p: PaymentSubmission) => p.authority === authority)
        : [];
      const safeHistory = Array.isArray((data as any)?.paymentHistory)
        ? (data as any).paymentHistory.filter((p: PaymentSubmission) => p.authority === authority)
        : [];

      setItems(safeItems);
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
      setIsLoading(false);
    }
  };

  const handleApprove = async (item: ClearanceItem) => {
    if (!user) return;
    try {
      setNotificationMsg(null);
      setProcessingItemId(item.id);
      await api.processClearanceDecision({
        itemId: item.id,
        reviewerId: user.id,
        decision: 'approve',
        remarks: 'Clearance verified. All dues and departmental requirements satisfied.',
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
    await api.processClearanceDecision({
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

  // Filtered items
  const filteredItems = scopedItems.filter((item) => {
    const req = (item as any).request;
    const student = req?.student;
    const matchesSearch =
      student?.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      student?.student_id?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.id.toLowerCase().includes(searchQuery.toLowerCase());

    if (statusFilter === 'all') return matchesSearch;
    if (statusFilter === 'payment_required') return matchesSearch && item.payment_required;
    return matchesSearch && item.status?.toLowerCase() === statusFilter.toLowerCase();
  });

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

          {/* Active Institutional Payment QR Quick Card (Read-Only View for Staff) */}
          {activeQr ? (
            <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-950/75 border border-slate-700/70 shadow-inner max-w-sm">
              {activeQr.qr_image_url ? (
                <img
                  src={activeQr.qr_image_url}
                  alt="QR Code"
                  className="w-14 h-14 rounded-lg bg-white p-1 flex-shrink-0 object-contain"
                />
              ) : (
                <div className="w-14 h-14 rounded-lg bg-slate-900 border border-slate-700 flex items-center justify-center flex-shrink-0">
                  <QrCode className="w-6 h-6 text-slate-400" />
                </div>
              )}
              <div className="truncate">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  {activeQr.is_common ? 'Common Institutional QR (Read-Only)' : 'Active Payment QR (Read-Only)'}
                </span>
                <p className="text-xs font-bold text-slate-200 truncate">{activeQr.title}</p>
                <p className="text-[11px] font-mono text-blue-400 truncate">{activeQr.upi_id}</p>
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-2xl bg-slate-950/75 border border-slate-800 text-[11px] text-slate-400 max-w-xs">
              Institutional Payment QR not yet configured by HOD.
            </div>
          )}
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
      </div>

      {activeTab === 'payments' && (
        <div className="space-y-6">
          <div className="p-4 rounded-2xl bg-amber-950/20 border border-amber-900/40 text-xs text-amber-200 flex items-start gap-3">
            <CreditCard className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Authorized Department Payment Verification ({meta.name})</p>
              <p className="mt-0.5 leading-relaxed text-slate-300">
                Inspect student payment screenshots and UTR references submitted for {authority.toUpperCase()} dues or fines. Confirming payment marks only the payment as verified and returns the clearance to Pending for your separate clearance approval action.
              </p>
            </div>
          </div>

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
                          ₹ {sub.amount.toFixed(2)}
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

      {/* Clearance Items Table */}
      <div className="glass-panel rounded-3xl border border-slate-700/80 shadow-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/80 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
              <tr>
                <th className="p-4">Student</th>
                <th className="p-4">Period</th>
                <th className="p-4">Faculty Prereq</th>
                <th className="p-4">Clearance Status</th>
                <th className="p-4">Payment Requirements</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500">
                    No clearance records found for this authority matching criteria.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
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
                  const canApprove = isFacultyApproved && !hasUnconfirmedPayment && processingItemId !== item.id;

                  return (
                    <tr key={item.id} className="hover:bg-slate-800/30 transition">
                      <td className="p-4">
                        <p className="font-bold text-slate-200">{student?.full_name || 'Student'}</p>
                        <p className="font-mono text-slate-400 text-[11px]">{student?.student_id}</p>
                      </td>
                      <td className="p-4">
                        <p className="text-slate-300 font-semibold">{req?.academic_year}</p>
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
                      </td>
                      <td className="p-4">
                        {item.payment_required ? (
                          <div className="space-y-0.5">
                            <span className="font-mono font-bold text-amber-400 text-xs">
                              ₹ {item.payment_amount?.toFixed(2)}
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

                              {!isRejected && (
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
                              )}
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
          onSubmit={api.verifyPaymentEvidence}
        />
      )}
    </div>
  );
};
