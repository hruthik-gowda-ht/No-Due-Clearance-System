// ==============================================================================
// COLLEGE NO-DUE CLEARANCE MANAGEMENT SYSTEM
// HOD Dashboard (Section 4 & 14)
// Final Clearance Review, 4-Stage Prerequisite Validation & Verification ID Issuance
// ==============================================================================

import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';
import { NoDueRequest, PaymentQrConfig, PaymentSubmission, RejectionCategoryType } from '../types/database';
import { StatusBadge } from '../components/StatusBadge';
import { RejectionModal } from '../components/RejectionModal';
import { PaymentEvidenceModal } from '../components/PaymentEvidenceModal';
import { FacultyDashboard } from './FacultyDashboard';
import confetti from 'canvas-confetti';
import {
  Building2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Award,
  Search,
  Filter,
  Check,
  X,
  Lock,
  Ticket,
  GraduationCap,
  BookOpen,
  Wallet,
  FlaskConical,
  CreditCard,
  QrCode,
  Upload,
  CheckCircle,
  Edit2,
  Trash2,
} from 'lucide-react';

export const HodDashboard: React.FC = () => {
  const { user } = useAuth();

  const [requests, setRequests] = useState<NoDueRequest[]>([]);
  const [pendingPayments, setPendingPayments] = useState<PaymentSubmission[]>([]);
  const [reviewedPayments, setReviewedPayments] = useState<PaymentSubmission[]>([]);
  const [departmentQr, setDepartmentQr] = useState<PaymentQrConfig | null>(null);
  const [deptLabQr, setDeptLabQr] = useState<PaymentQrConfig | null>(null);
  const [editingDeptQr, setEditingDeptQr] = useState<Partial<PaymentQrConfig> | null>(null);
  const [isSavingDeptQr, setIsSavingDeptQr] = useState(false);
  const [commonQr, setCommonQr] = useState<PaymentQrConfig | null>(null);
  const [commonQrTitle, setCommonQrTitle] = useState('Institutional Common UPI Payment QR');
  const [commonQrUpi, setCommonQrUpi] = useState('');
  const [commonQrAccount, setCommonQrAccount] = useState('');
  const [commonQrImage, setCommonQrImage] = useState('');
  const [commonQrInstructions, setCommonQrInstructions] = useState('');
  const [commonQrActive, setCommonQrActive] = useState(true);
  const [isSavingCommonQr, setIsSavingCommonQr] = useState(false);

  const [workspaceMode, setWorkspaceMode] = useState<'hod_final' | 'teaching'>('hod_final');
  const [teachingPendingCount, setTeachingPendingCount] = useState<number>(0);
  const [teachingSubjectCount, setTeachingSubjectCount] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<'clearances' | 'payments' | 'common_qr'>('clearances');
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'hod_review' | 'cleared' | 'in_review'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [rejectingRequest, setRejectingRequest] = useState<NoDueRequest | null>(null);
  const [reviewingPayment, setReviewingPayment] = useState<PaymentSubmission | null>(null);
  const [notificationMsg, setNotificationMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!user) return;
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
  }, [user]);

  const loadData = async (silent = false) => {
    try {
      if (!silent) setIsLoading(true);
      const [data, payQueue, allQrs, deptQr, instCommonQr, teachingData] = await Promise.all([
        api.getHodDashboardData(user?.id),
        user?.id ? api.getDepartmentPaymentQueue(user.id) : Promise.resolve({ pendingPayments: [], reviewedPayments: [], allPayments: [] }),
        api.getPaymentQrs(),
        api.getActiveQrForDepartment(user?.department_id || user?.department),
        api.getCommonPaymentQr(),
        user?.id ? api.getFacultyDashboardData(user.id) : Promise.resolve({ pendingSubjectTasks: [], assignedSubjects: [] }),
      ]);
      const matchMyDept = (q: PaymentQrConfig) =>
        Boolean(
          (user?.department_id && q.department_id === user.department_id) ||
            (user?.department &&
              (q.department_name?.toLowerCase() === user.department.toLowerCase() ||
                q.department_id?.toLowerCase() === user.department.toLowerCase()))
        );
      const myDeptQr =
        allQrs.find((q) => (q.authority === 'department' || q.authority === 'academic') && matchMyDept(q)) ||
        deptQr;
      const myLabQr = allQrs.find((q) => q.authority === 'lab' && matchMyDept(q)) || null;
      setRequests(data);
      setPendingPayments(payQueue.pendingPayments);
      setReviewedPayments(payQueue.reviewedPayments);
      setDepartmentQr(myDeptQr);
      setDeptLabQr(myLabQr);
      setCommonQr(instCommonQr);
      setTeachingPendingCount((teachingData as any).pendingSubjectTasks?.length || 0);
      setTeachingSubjectCount((teachingData as any).assignedSubjects?.length || 0);
      if (instCommonQr) {
        setCommonQrTitle(instCommonQr.title || 'Institutional Common UPI Payment QR');
        setCommonQrUpi(instCommonQr.upi_id || '');
        setCommonQrAccount(instCommonQr.account_details || '');
        setCommonQrImage(instCommonQr.qr_image_url || '');
        setCommonQrInstructions(instCommonQr.instructions || '');
        setCommonQrActive(instCommonQr.is_active ?? true);
      }
    } catch (err) {
      console.error('Failed to load HOD requests:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGrantFinalClearance = async (req: NoDueRequest) => {
    if (!user) return;
    try {
      setNotificationMsg(null);
      const res = await api.processHodFinalClearance({
        requestId: req.id,
        hodId: user.id,
        decision: 'approve',
        remarks: 'All 4 clearances verified. Official No-Due Clearance granted.',
      });

      // Confetti celebration
      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 },
      });

      setNotificationMsg({
        type: 'success',
        text: `🎉 Official No-Due Clearance Granted! Verification ID: ${res.verification_id}`,
      });
      await loadData();
    } catch (err: any) {
      setNotificationMsg({ type: 'error', text: err.message || 'HOD approval blocked.' });
    }
  };

  const handleCommonQrFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const validTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
    if (!validTypes.includes(file.type)) {
      setNotificationMsg({ type: 'error', text: 'Please upload a valid QR image (PNG, JPEG, WebP, or SVG).' });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setNotificationMsg({ type: 'error', text: 'QR image size must be 5MB or smaller.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setCommonQrImage(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveCommonQr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    try {
      setIsSavingCommonQr(true);
      setNotificationMsg(null);
      await api.saveCommonPaymentQr(
        {
          title: commonQrTitle,
          upi_id: commonQrUpi,
          account_details: commonQrAccount,
          qr_image_url: commonQrImage,
          instructions: commonQrInstructions,
          is_active: commonQrActive,
        },
        user.id
      );
      setNotificationMsg({
        type: 'success',
        text: commonQr
          ? 'Institutional Common Payment QR updated successfully and shared across all departments.'
          : 'Institutional Common Payment QR uploaded and published across all departments.',
      });
      await loadData();
    } catch (err: any) {
      setNotificationMsg({ type: 'error', text: err.message || 'Failed to save Common Payment QR.' });
    } finally {
      setIsSavingCommonQr(false);
    }
  };

  const handleDeptQrImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingDeptQr) return;
    const validTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
    if (!validTypes.includes(file.type)) {
      setNotificationMsg({ type: 'error', text: 'Please upload a valid QR image (PNG, JPEG, WebP, or SVG).' });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setNotificationMsg({ type: 'error', text: 'QR image size must be 5MB or smaller.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setEditingDeptQr((prev) => (prev ? { ...prev, qr_image_url: reader.result as string, is_demo: false } : prev));
    };
    reader.readAsDataURL(file);
  };

  const handleSaveDeptScopedQr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !editingDeptQr || !editingDeptQr.authority) return;
    try {
      setIsSavingDeptQr(true);
      setNotificationMsg(null);
      await api.savePaymentQr(
        {
          id: editingDeptQr.id,
          authority: editingDeptQr.authority,
          department_id: user.department_id || user.department,
          department_name: user.department,
          title: editingDeptQr.title || `${user.department} Payment QR`,
          upi_id: editingDeptQr.upi_id || '',
          account_details: editingDeptQr.account_details || '',
          qr_image_url: editingDeptQr.qr_image_url || '',
          payment_amount:
            editingDeptQr.payment_amount !== undefined && String(editingDeptQr.payment_amount) !== ''
              ? Number(editingDeptQr.payment_amount)
              : undefined,
          instructions: editingDeptQr.instructions || '',
          is_active: editingDeptQr.is_active ?? true,
        },
        user.id
      );
      setEditingDeptQr(null);
      setNotificationMsg({
        type: 'success',
        text: `${user.department} ${editingDeptQr.authority === 'lab' ? 'Lab' : 'Department'} QR saved successfully.`,
      });
      await loadData();
    } catch (err: any) {
      setNotificationMsg({ type: 'error', text: err.message || 'Failed to save department QR.' });
    } finally {
      setIsSavingDeptQr(false);
    }
  };

  const handleRemoveDeptScopedQr = async (qr: PaymentQrConfig) => {
    if (!user) return;
    try {
      setNotificationMsg(null);
      await api.removePaymentQr(qr.id, user.id);
      setNotificationMsg({
        type: 'success',
        text: `Removed uploaded QR for "${qr.title}". Temporary Demo placeholder ("TEST QR – NOT VALID FOR PAYMENT") restored.`,
      });
      await loadData();
    } catch (err: any) {
      setNotificationMsg({ type: 'error', text: err.message || 'Failed to remove QR.' });
    }
  };

  const handleRejectClearance = async (data: {
    category: RejectionCategoryType;
    explanation: string;
  }) => {
    if (!rejectingRequest || !user) return;
    await api.processHodFinalClearance({
      requestId: rejectingRequest.id,
      hodId: user.id,
      decision: 'reject',
      remarks: data.explanation,
      rejectionCategory: data.category,
    });
    setNotificationMsg({ type: 'success', text: 'Clearance rejected by HOD. Student notified.' });
    await loadData();
  };

  if (!user || (user.role !== 'hod' && user.role !== 'admin')) {
    return (
      <div className="max-w-4xl mx-auto py-12 px-4 text-center">
        <p className="text-slate-400">Please sign in as the Head of Department to view this dashboard.</p>
      </div>
    );
  }

  // Metrics
  const metrics = {
    total: requests.length,
    readyForHod: requests.filter((r) => r.status?.toUpperCase() === 'HOD_REVIEW').length,
    cleared: requests.filter((r) => r.status?.toUpperCase() === 'CLEARED').length,
    inReview: requests.filter((r) => r.status?.toUpperCase() === 'IN_REVIEW' || r.status?.toUpperCase() === 'SUBMITTED').length,
  };

  const filteredRequests = requests.filter((req) => {
    const student = req.student;
    const matchesSearch =
      student?.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      student?.student_id?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      req.verification_id?.toLowerCase().includes(searchQuery.toLowerCase());

    if (statusFilter === 'all') return matchesSearch;
    return matchesSearch && req.status?.toLowerCase() === statusFilter.toLowerCase();
  });

  return (
    <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-8 animate-in fade-in">
      {/* Header Banner */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 border border-slate-700/70 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 left-8 right-8 h-px bg-gradient-to-r from-transparent via-purple-400/50 to-transparent pointer-events-none" />
        <div className="absolute -top-16 right-0 w-96 h-96 bg-purple-600/15 rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-600 via-indigo-600 to-blue-600 flex items-center justify-center text-white text-2xl font-black shadow-xl shadow-purple-500/25 border border-white/20 flex-shrink-0">
              <Building2 className="w-8 h-8" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-black text-white tracking-tight">{user.full_name}</h1>
                <span className="px-2.5 py-0.5 rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/30 text-xs font-bold">
                  Head of Department
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-400 mt-1">
                {user.department} • Final Clearance Review &amp; Verification Authority
              </p>
            </div>
          </div>
        </div>

        {/* Metrics Row (Only shown in Dashboard B: HOD Final Clearance) */}
        {workspaceMode === 'hod_final' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-8 pt-6 border-t border-slate-800">
            <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
              <span className="text-xs font-bold uppercase text-slate-400 block">Total Requests</span>
              <span className="text-2xl font-black text-slate-100 font-mono mt-1">{metrics.total}</span>
            </div>
            <div className="p-4 rounded-xl bg-purple-950/30 border border-purple-500/30">
              <span className="text-xs font-bold uppercase text-purple-300 block">Awaiting HOD Review</span>
              <span className="text-2xl font-black text-purple-400 font-mono mt-1">{metrics.readyForHod}</span>
            </div>
            <div className="p-4 rounded-xl bg-emerald-950/30 border border-emerald-500/30">
              <span className="text-xs font-bold uppercase text-emerald-300 block">No-Due Cleared</span>
              <span className="text-2xl font-black text-emerald-400 font-mono mt-1">{metrics.cleared}</span>
            </div>
            <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800">
              <span className="text-xs font-bold uppercase text-slate-400 block">In Preceding Review</span>
              <span className="text-2xl font-black text-blue-400 font-mono mt-1">{metrics.inReview}</span>
            </div>
          </div>
        )}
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

      {/* Separate Dashboards Switcher: Dashboard B (HOD Final Clearance) vs Dashboard A (Teaching / Subject Approval) */}
      <div className="glass-panel rounded-2xl p-2 border border-slate-700/80 flex flex-col sm:flex-row gap-2">
        <button
          type="button"
          onClick={() => setWorkspaceMode('hod_final')}
          className={`flex-1 px-4 py-3 rounded-xl text-xs font-bold transition flex items-center justify-between gap-2 ${
            workspaceMode === 'hod_final'
              ? 'bg-purple-600 text-white shadow-lg shadow-purple-900/30'
              : 'bg-slate-900/70 text-slate-300 hover:bg-slate-800 border border-slate-800'
          }`}
        >
          <span className="flex items-center gap-2">
            <Award className="w-4 h-4" />
            <span>Dashboard B: HOD Final Clearance</span>
          </span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-black/25">
            {metrics.readyForHod} ready for HOD
          </span>
        </button>

        <button
          type="button"
          onClick={() => setWorkspaceMode('teaching')}
          className={`flex-1 px-4 py-3 rounded-xl text-xs font-bold transition flex items-center justify-between gap-2 ${
            workspaceMode === 'teaching'
              ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-900/30'
              : 'bg-slate-900/70 text-slate-300 hover:bg-slate-800 border border-slate-800'
          }`}
        >
          <span className="flex items-center gap-2">
            <GraduationCap className="w-4 h-4" />
            <span>Dashboard A: Teaching / Subject Approval</span>
          </span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-black/25">
            {teachingSubjectCount} Subject{teachingSubjectCount === 1 ? '' : 's'} • {teachingPendingCount} Pending
          </span>
        </button>
      </div>

      {workspaceMode === 'teaching' ? (
        <FacultyDashboard
          embeddedTeachingMode={true}
          onTeachingDataChanged={() => {
            if (user?.id) {
              Promise.all([api.getHodDashboardData(user.id), api.getFacultyDashboardData(user.id)])
                .then(([hodReqs, teachData]) => {
                  setRequests(hodReqs);
                  setTeachingPendingCount((teachData as any).pendingSubjectTasks?.length || 0);
                  setTeachingSubjectCount((teachData as any).assignedSubjects?.length || 0);
                })
                .catch(() => {});
            }
          }}
        />
      ) : (
        <>
          {/* Tabs: Final Clearance vs Department Payment Review */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('clearances')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
            activeTab === 'clearances'
              ? 'bg-purple-600 text-white shadow-lg shadow-purple-900/30'
              : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
          }`}
        >
          <Award className="w-4 h-4" />
          Final Clearance Review Queue
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('payments')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
            activeTab === 'payments'
              ? 'bg-amber-600 text-white shadow-lg shadow-amber-900/30'
              : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
          }`}
        >
          <CreditCard className="w-4 h-4" />
          Department Payment Verification
          {pendingPayments.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px]">
              {pendingPayments.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('common_qr')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
            activeTab === 'common_qr'
              ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-900/30'
              : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
          }`}
        >
          <QrCode className="w-4 h-4" />
          Common Payment QR Management
        </button>
      </div>

      {activeTab === 'common_qr' && (
        <div className="space-y-6">
          {/* Department & Department Lab QR Management (Strictly Scoped to This HOD's Department) */}
          <div className="glass-panel rounded-3xl p-6 border border-purple-500/30 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
                  <QrCode className="w-5 h-5 text-purple-400" />
                  {user.department} — Department &amp; Lab Payment QRs
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Upload, replace, or remove your own department&apos;s QR code and Department Lab QR code. Central Accounts, Central Library, and other departments remain isolated.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                { label: `${user.department} Department QR`, authority: 'department' as const, qr: departmentQr },
                { label: `${user.department} Lab QR`, authority: 'lab' as const, qr: deptLabQr },
              ].map((slot) => {
                const q = slot.qr;
                const isDemo = Boolean(q && (q.is_demo || q.upi_id?.toLowerCase().endsWith('@test.invalid')));
                const amt = q ? (q.payment_amount ?? q.default_amount) : undefined;
                return (
                  <div
                    key={slot.authority}
                    className={`p-4 rounded-2xl bg-slate-900/80 border flex flex-col justify-between space-y-3 ${
                      isDemo ? 'border-amber-500/40' : 'border-slate-700/80'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-100">{slot.label}</span>
                        {q && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              q.is_active
                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                            }`}
                          >
                            {q.is_active ? 'ENABLED' : 'DISABLED'}
                          </span>
                        )}
                      </div>
                      {isDemo && (
                        <div className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[10px] font-extrabold text-center">
                          {q?.demo_banner || 'TEST QR – NOT VALID FOR PAYMENT'}
                        </div>
                      )}
                      {q ? (
                        <div className="flex items-center gap-3">
                          <div className="p-1.5 bg-white rounded-xl flex-shrink-0">
                            {q.qr_image_url ? (
                              <img src={q.qr_image_url} alt={slot.label} className="w-20 h-20 object-contain" />
                            ) : (
                              <QrCode className="w-12 h-12 text-slate-400" />
                            )}
                          </div>
                          <div className="text-xs space-y-1 min-w-0">
                            <p className="font-semibold text-slate-200 truncate">{q.title}</p>
                            <p className="font-mono text-[11px] text-blue-300 truncate">{q.upi_id}</p>
                            {amt !== undefined && amt > 0 && (
                              <p className="font-mono text-[11px] text-emerald-400">
                                Fine Amount: ₹ {Number(amt).toFixed(2)}
                              </p>
                            )}
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400">Not configured yet.</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-800">
                      {q && !isDemo && (
                        <button
                          type="button"
                          onClick={() => handleRemoveDeptScopedQr(q)}
                          className="px-3 py-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/50 text-rose-300 border border-rose-700/50 text-[11px] font-bold flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" />
                          Remove QR
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setEditingDeptQr(
                            q && !isDemo
                              ? q
                              : {
                                  id: q?.id,
                                  authority: slot.authority,
                                  department_id: user.department_id || user.department,
                                  department_name: user.department,
                                  title: `${user.department} ${slot.authority === 'lab' ? 'Lab' : 'Department'} Fee Desk`,
                                  upi_id: '',
                                  account_details: '',
                                  qr_image_url: '',
                                  payment_amount: q?.payment_amount,
                                  instructions: '',
                                  is_active: true,
                                }
                          )
                        }
                        className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-bold flex items-center gap-1"
                      >
                        <Edit2 className="w-3 h-3" />
                        {q && !isDemo ? 'Replace / Edit QR' : 'Upload Actual QR'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {editingDeptQr && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
              <div className="w-full max-w-lg glass-panel rounded-2xl border border-purple-500/40 p-6 shadow-2xl space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-700">
                  <h3 className="text-base font-bold text-slate-100">
                    Manage {user.department} {editingDeptQr.authority === 'lab' ? 'Lab' : 'Department'} QR
                  </h3>
                  <button
                    type="button"
                    onClick={() => setEditingDeptQr(null)}
                    className="text-slate-400 hover:text-white"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={handleSaveDeptScopedQr} className="space-y-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">Display Title *</label>
                    <input
                      type="text"
                      required
                      value={editingDeptQr.title || ''}
                      onChange={(e) => setEditingDeptQr({ ...editingDeptQr, title: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">UPI ID / VPA *</label>
                    <input
                      type="text"
                      required
                      value={editingDeptQr.upi_id || ''}
                      onChange={(e) => setEditingDeptQr({ ...editingDeptQr, upi_id: e.target.value })}
                      placeholder="e.g. cit.dept@upi"
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">Upload QR Image File</label>
                    <div className="p-3 rounded-xl bg-slate-900 border border-slate-700 space-y-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600/20 text-purple-300 border border-purple-500/40 font-bold cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Choose QR Image</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/svg+xml"
                          onChange={handleDeptQrImageUpload}
                          className="hidden"
                        />
                      </label>
                      <input
                        type="text"
                        value={editingDeptQr.qr_image_url || ''}
                        onChange={(e) => setEditingDeptQr({ ...editingDeptQr, qr_image_url: e.target.value })}
                        placeholder="Uploaded image data URL..."
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 font-mono text-[11px]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">Instructions *</label>
                    <textarea
                      rows={2}
                      required
                      value={editingDeptQr.instructions || ''}
                      onChange={(e) => setEditingDeptQr({ ...editingDeptQr, instructions: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100"
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => setEditingDeptQr(null)}
                      className="px-4 py-2 text-slate-400 hover:text-white font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingDeptQr}
                      className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold disabled:opacity-50"
                    >
                      {isSavingDeptQr ? 'Saving...' : 'Save Department QR'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          <div className="p-4 rounded-2xl bg-emerald-950/20 border border-emerald-900/40 text-xs text-emerald-200 flex items-start gap-3">
            <QrCode className="w-5 h-5 text-emerald-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Institutional Common UPI Payment QR Code (HOD Managed)</p>
              <p className="mt-0.5 leading-relaxed text-slate-300">
                Upload one common institutional UPI QR code shared across all departments. Applicable payment amounts and responsible department details are displayed separately on student requests. Only authorized HOD accounts can upload or replace this QR code; staff and Admin have read-only visibility.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            {/* Left: Current Preview */}
            <div className="lg:col-span-2 glass-panel rounded-3xl p-6 border border-slate-700/80 flex flex-col items-center text-center space-y-4">
              <div className="w-full flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Live QR Preview
                </span>
                {commonQr ? (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      commonQr.is_active
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                        : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                    }`}
                  >
                    {commonQr.is_active ? 'ACTIVE INSTITUTIONAL QR' : 'DISABLED'}
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-bold">
                    NOT CONFIGURED
                  </span>
                )}
              </div>

              {commonQrImage ? (
                <div className="p-4 bg-white rounded-2xl shadow-xl">
                  <img
                    src={commonQrImage}
                    alt="Institutional Common UPI QR Code"
                    className="w-52 h-52 object-contain"
                  />
                </div>
              ) : (
                <div className="w-full p-8 rounded-2xl bg-slate-900/90 border border-dashed border-slate-700 text-center space-y-2">
                  <QrCode className="w-10 h-10 mx-auto text-slate-500" />
                  <p className="text-sm font-bold text-slate-200">
                    Common Payment QR Not Yet Configured
                  </p>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Upload the institutional UPI QR code image on the right to make it active across all departments and student payment prompts.
                  </p>
                </div>
              )}

              {commonQr && (
                <div className="w-full text-left p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1 text-[11px] text-slate-400">
                  <p>
                    Saved UPI ID: <span className="font-mono text-blue-300 font-semibold">{commonQr.upi_id}</span>
                  </p>
                  <p>
                    Last Updated By: <span className="text-slate-200 font-semibold">{commonQr.updated_by_name || user.full_name}</span>
                  </p>
                  <p>
                    Updated At: <span className="font-mono text-slate-300">{new Date(commonQr.updated_at).toLocaleString()}</span>
                  </p>
                </div>
              )}
            </div>

            {/* Right: Upload / Replace Form */}
            <div className="lg:col-span-3 glass-panel rounded-3xl p-6 border border-slate-700/80">
              <h3 className="text-base font-bold text-slate-100 mb-4 flex items-center gap-2">
                <Upload className="w-4 h-4 text-emerald-400" />
                {commonQr ? 'Replace or Update Common Institutional QR Code' : 'Upload Common Institutional QR Code'}
              </h3>

              <form onSubmit={handleSaveCommonQr} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    QR Code Display Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={commonQrTitle}
                    onChange={(e) => setCommonQrTitle(e.target.value)}
                    placeholder="Institutional Common UPI Payment QR"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Upload QR Code Image (PNG / JPEG / WebP / SVG) *
                  </label>
                  <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-700 space-y-2">
                    <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 text-xs font-bold cursor-pointer transition">
                      <Upload className="w-4 h-4" />
                      <span>{commonQrImage ? 'Replace QR Image File' : 'Choose QR Image File'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        onChange={handleCommonQrFileUpload}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="text"
                      value={commonQrImage}
                      onChange={(e) => setCommonQrImage(e.target.value)}
                      placeholder="Uploaded QR image data URL or image path..."
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 text-[11px] font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Institutional UPI ID / VPA *
                    </label>
                    <input
                      type="text"
                      required
                      value={commonQrUpi}
                      onChange={(e) => setCommonQrUpi(e.target.value)}
                      placeholder="e.g. cit.institutional@upi"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Account / Bank Reference (Optional)
                    </label>
                    <input
                      type="text"
                      value={commonQrAccount}
                      onChange={(e) => setCommonQrAccount(e.target.value)}
                      placeholder="Optional institutional A/C & IFSC note"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Common Payment Instructions *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={commonQrInstructions}
                    onChange={(e) => setCommonQrInstructions(e.target.value)}
                    placeholder="Enter instructions shown to students across all departments (e.g., scan QR using any UPI app, enter USN & department in remarks, upload payment screenshot with UTR number)."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="flex items-center justify-between pt-2">
                  <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={commonQrActive}
                      onChange={(e) => setCommonQrActive(e.target.checked)}
                      className="rounded bg-slate-900 border-slate-700 text-emerald-500"
                    />
                    <span>Active across all departments</span>
                  </label>

                  <button
                    type="submit"
                    disabled={isSavingCommonQr || !commonQrImage.trim()}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold shadow-lg disabled:opacity-50 transition flex items-center gap-1.5"
                  >
                    <CheckCircle className="w-4 h-4" />
                    {isSavingCommonQr ? 'Saving...' : commonQr ? 'Save & Update Common QR' : 'Save Common Payment QR'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'payments' && (
        <div className="space-y-6">
          <div className="p-4 rounded-2xl bg-amber-950/20 border border-amber-900/40 text-xs text-amber-200 flex items-start gap-3">
            <CreditCard className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Department Payment Evidence Review ({user.department})</p>
              <p className="mt-0.5 leading-relaxed text-slate-300">
                Inspect student payment screenshots and UTR references for your department. Confirming payment verifies only the payment submission — it does not automatically approve clearance or bypass attendance eligibility rules.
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
                    <th className="p-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {pendingPayments.length === 0 && reviewedPayments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-500">
                        No department payment submissions recorded yet.
                      </td>
                    </tr>
                  ) : (
                    [...pendingPayments, ...reviewedPayments].map((sub) => (
                      <tr key={sub.id} className="hover:bg-slate-800/30 transition">
                        <td className="p-4">
                          <p className="font-bold text-slate-200">{sub.student_name}</p>
                          <p className="font-mono text-slate-400 text-[11px]">{sub.student_usn || 'N/A'}</p>
                        </td>
                        <td className="p-4">
                          <p className="font-mono font-bold text-blue-300">{sub.request_code || sub.request_id}</p>
                          <p className="text-slate-400 text-[11px]">{sub.department || user.department}</p>
                          {sub.subject_name && (
                            <p className="text-[11px] text-amber-300 font-semibold mt-0.5">
                              Subject: {sub.subject_name}
                              {sub.faculty_name ? ` (${sub.faculty_name})` : ''}
                            </p>
                          )}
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
                              className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs shadow-md transition flex items-center gap-1.5 ml-auto"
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
                              View Screenshot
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
            placeholder="Search student name, ID or Verification ID..."
            className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-purple-500"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400" />
          {(['all', 'hod_review', 'cleared', 'in_review'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition ${
                statusFilter === st
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 bg-slate-900 border border-slate-800'
              }`}
            >
              {st === 'hod_review' ? 'Ready for HOD' : st.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Requests Table */}
      <div className="glass-panel rounded-3xl border border-slate-700/80 shadow-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/80 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
              <tr>
                <th className="p-4">Student</th>
                <th className="p-4">Period</th>
                <th className="p-4">4-Stage Prerequisite Status</th>
                <th className="p-4">Verification ID &amp; Hall Ticket</th>
                <th className="p-4 text-right">HOD Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {filteredRequests.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-500">
                    No requests found matching criteria.
                  </td>
                </tr>
              ) : (
                filteredRequests.map((req) => {
                  const student = req.student;
                  const isFacultyOk = req.faculty_status?.toUpperCase() === 'APPROVED';
                  const isLibOk = req.library_status?.toUpperCase() === 'APPROVED';
                  const isAccOk = req.accounts_status?.toUpperCase() === 'APPROVED';
                  const isLabOk = req.lab_status?.toUpperCase() === 'APPROVED';

                  const canApprove = isFacultyOk && isLibOk && isAccOk && isLabOk;
                  const isCleared = req.status?.toUpperCase() === 'CLEARED';

                  return (
                    <tr key={req.id} className="hover:bg-slate-800/30 transition">
                      <td className="p-4">
                        <p className="font-bold text-slate-200">{student?.full_name || 'Student'}</p>
                        <p className="font-mono text-slate-400 text-[11px]">{student?.student_id}</p>
                      </td>
                      <td className="p-4">
                        <p className="text-slate-300 font-semibold">{req.academic_year}</p>
                        <p className="text-slate-500 text-[11px]">Semester {req.semester}</p>
                      </td>
                      <td className="p-4">
                        {/* 4-Way Verification Mini Pills */}
                        <div className="grid grid-cols-2 gap-1.5 min-w-[200px]">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] flex items-center gap-1 ${
                              isFacultyOk
                                ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                                : 'bg-slate-900 text-slate-500 border border-slate-800'
                            }`}
                          >
                            <GraduationCap className="w-3 h-3" />
                            Faculty: {req.faculty_status}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] flex items-center gap-1 ${
                              isLibOk
                                ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                                : 'bg-slate-900 text-slate-500 border border-slate-800'
                            }`}
                          >
                            <BookOpen className="w-3 h-3" />
                            Library: {req.library_status}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] flex items-center gap-1 ${
                              isAccOk
                                ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                                : 'bg-slate-900 text-slate-500 border border-slate-800'
                            }`}
                          >
                            <Wallet className="w-3 h-3" />
                            Accounts: {req.accounts_status}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] flex items-center gap-1 ${
                              isLabOk
                                ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                                : 'bg-slate-900 text-slate-500 border border-slate-800'
                            }`}
                          >
                            <FlaskConical className="w-3 h-3" />
                            Lab: {req.lab_status}
                          </span>
                        </div>
                      </td>
                      <td className="p-4 font-mono">
                        {isCleared ? (
                          <div className="space-y-1">
                            <span className="text-emerald-400 font-bold block text-xs">
                              {req.verification_id}
                            </span>
                            <span className="text-[10px] text-slate-400 flex items-center gap-1 font-sans">
                              <Ticket className="w-3 h-3 text-emerald-400" />
                              Hall Ticket: {req.hall_ticket_eligibility}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-500 text-[11px]">Not yet cleared</span>
                        )}
                      </td>
                      <td className="p-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {!isCleared && (
                            <button
                              type="button"
                              onClick={() => handleGrantFinalClearance(req)}
                              disabled={!canApprove}
                              title={
                                !canApprove
                                  ? 'Blocked: All 4 preceding clearances must be Approved before HOD final review.'
                                  : 'Grant Final No-Due Clearance'
                              }
                              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                                canApprove
                                  ? 'bg-purple-600 hover:bg-purple-500 text-white shadow-lg shadow-purple-900/30'
                                  : 'bg-slate-900 text-slate-500 cursor-not-allowed border border-slate-800'
                              }`}
                            >
                              <Award className="w-4 h-4" />
                              Grant Clearance
                            </button>
                          )}

                          {req.hod_status?.toUpperCase() !== 'REJECTED' && !isCleared && (
                            <button
                              type="button"
                              onClick={() => setRejectingRequest(req)}
                              className="px-3 py-2 rounded-xl text-xs font-bold bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border border-rose-800/50 transition flex items-center gap-1"
                            >
                              <X className="w-3.5 h-3.5" />
                              Reject
                            </button>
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
        </>
      )}

      {/* Rejection Modal for HOD */}
      {rejectingRequest && (
        <RejectionModal
          isOpen={Boolean(rejectingRequest)}
          onClose={() => setRejectingRequest(null)}
          title="Reject Final Clearance"
          stageName="HOD Final Review"
          departmentName={rejectingRequest.department}
          departmentQr={departmentQr}
          isClearanceAuthority={false}
          onSubmit={handleRejectClearance}
        />
      )}

      {/* Payment Verification Modal */}
      {reviewingPayment && (
        <PaymentEvidenceModal
          isOpen={Boolean(reviewingPayment)}
          onClose={() => setReviewingPayment(null)}
          submission={reviewingPayment}
          reviewerId={user.id}
          reviewerLabel="Department Payment Verification (HOD)"
          onSuccess={loadData}
          onSubmit={api.verifyPaymentEvidence}
        />
      )}
    </div>
  );
};
