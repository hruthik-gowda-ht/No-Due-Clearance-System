// ==============================================================================
// COLLEGE NO-DUE CLEARANCE MANAGEMENT SYSTEM
// Student Dashboard (Section 6)
// Complete request tracking, payments, rejection history & hall ticket eligibility
// ==============================================================================

import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';
import { Engine } from '../services/store';
import {
  NoDueRequest,
  ClearanceItem,
  StudentAcademicRecord,
  RejectionHistoryItem,
  StudentTeacherOption,
  EligibleSubjectWithTeachers,
  SubjectTeacherSelection,
  formatRejectionCategoryLabel,
  formatPaymentStatusLabel,
} from '../types/database';
import { StatusBadge } from '../components/StatusBadge';
import { WorkflowTimeline } from '../components/WorkflowTimeline';
import { PaymentUploadModal, PaymentUploadTarget } from '../components/PaymentUploadModal';
import {
  GraduationCap,
  Calendar,
  Building,
  UserCheck,
  Percent,
  CheckCircle2,
  AlertTriangle,
  CreditCard,
  RotateCcw,
  ShieldCheck,
  ExternalLink,
  Copy,
  Check,
  BookOpen,
  Wallet,
  FlaskConical,
  Award,
  FileText,
  Clock,
  Ticket,
  Lock,
  History,
  User,
  X,
  XCircle,
} from 'lucide-react';

export const StudentDashboard: React.FC = () => {
  const { user } = useAuth();

  const [requests, setRequests] = useState<NoDueRequest[]>([]);
  const [academicRecord, setAcademicRecord] = useState<StudentAcademicRecord | null>(null);
  const [threshold, setThreshold] = useState<number>(85);
  const [isLoading, setIsLoading] = useState(true);

  // Payment upload modal state
  const [selectedPaymentItem, setSelectedPaymentItem] = useState<ClearanceItem | null>(null);
  const [selectedPaymentTarget, setSelectedPaymentTarget] = useState<PaymentUploadTarget | null>(null);

  // Resubmission modal state
  const [showResubmitModal, setShowResubmitModal] = useState(false);
  const [resubmitTargetAuthority, setResubmitTargetAuthority] = useState<
    'faculty' | 'library' | 'accounts' | 'lab' | 'hod' | undefined
  >(undefined);
  const [resubmitComments, setResubmitComments] = useState('');
  const [isResubmitting, setIsResubmitting] = useState(false);
  const [resubmitError, setResubmitError] = useState<string | null>(null);

  // Change Teacher modal state (allowed until first faculty review begins)
  const [showChangeTeacherModal, setShowChangeTeacherModal] = useState(false);
  const [departmentTeachers, setDepartmentTeachers] = useState<StudentTeacherOption[]>([]);
  const [eligibleSubjectEntries, setEligibleSubjectEntries] = useState<EligibleSubjectWithTeachers[]>([]);
  const [reassignSubjectTeacherMap, setReassignSubjectTeacherMap] = useState<Record<string, string[]>>({});
  const [selectedNewTeacherIds, setSelectedNewTeacherIds] = useState<string[]>([]);
  const [selectedNewTeacherId, setSelectedNewTeacherId] = useState<string>('');
  const [changeTeacherReason, setChangeTeacherReason] = useState<string>('');
  const [isChangingTeacher, setIsChangingTeacher] = useState(false);
  const [changeTeacherError, setChangeTeacherError] = useState<string | null>(null);
  const [changeTeacherSuccess, setChangeTeacherSuccess] = useState<string | null>(null);

  const [copiedId, setCopiedId] = useState(false);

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
    if (!user) return;
    try {
      if (!silent) setIsLoading(true);
      const [reqs, thresh] = await Promise.all([
        api.getRequestsForStudent(user.id),
        api.getAttendanceThreshold(),
      ]);

      setRequests(reqs);
      setThreshold(thresh);

      // Load academic record strictly scoped to the active request ID
      const latestReq = reqs[0];
      const activeYear = latestReq?.academic_year || user.academic_year || '2026-2027';
      const activeSem = latestReq?.semester || user.semester || 5;
      const acad = await api.getAcademicRecordForStudent(user.id, activeYear, activeSem, latestReq?.id);
      setAcademicRecord(acad);
    } catch (err) {
      console.error('Failed to load student data:', err);
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  const activeRequest = requests[0]; // Most recent request

  const handleCopyVerificationId = () => {
    if (activeRequest?.verification_id) {
      navigator.clipboard.writeText(activeRequest.verification_id);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    }
  };

  const openScopedResubmitModal = (
    target?: 'faculty' | 'library' | 'accounts' | 'lab' | 'hod'
  ) => {
    setResubmitTargetAuthority(target);
    setResubmitError(null);
    setResubmitComments('');
    setShowResubmitModal(true);
  };

  const handleResubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRequest || !user) return;
    try {
      setIsResubmitting(true);
      setResubmitError(null);
      await api.resubmitRequest(
        activeRequest.id,
        user.id,
        resubmitComments,
        resubmitTargetAuthority
      );
      setShowResubmitModal(false);
      setResubmitTargetAuthority(undefined);
      setResubmitComments('');
      await loadData();
    } catch (err: any) {
      setResubmitError(err.message || 'Resubmission failed');
    } finally {
      setIsResubmitting(false);
    }
  };

  const toggleNewTeacherSelection = (teacherId: string) => {
    setSelectedNewTeacherIds((prev) => {
      const next = prev.includes(teacherId)
        ? prev.filter((id) => id !== teacherId)
        : [...prev, teacherId];
      setSelectedNewTeacherId(next[0] || '');
      return next;
    });
  };

  const openChangeTeacherModal = async () => {
    if (!activeRequest || !user) return;
    try {
      setChangeTeacherError(null);
      setChangeTeacherSuccess(null);
      const [faculty, subjectEntries] = await Promise.all([
        api.getFacultyForDepartment(user.department_id || user.department, {
          academic_year: activeRequest.academic_year,
          semester: activeRequest.semester,
        }),
        api.getSubjectsWithEligibleTeachers(
          user.department_id || user.department,
          activeRequest.semester,
          activeRequest.academic_year
        ),
      ]);
      setDepartmentTeachers(faculty);
      setEligibleSubjectEntries(subjectEntries);

      if (activeRequest.subject_selections && activeRequest.subject_selections.length > 0 && subjectEntries.length > 0) {
        const initMap: Record<string, string[]> = {};
        subjectEntries.forEach((entry) => {
          const matchedIds = activeRequest.subject_selections!
            .filter(
              (s) =>
                (s.subject_id && s.subject_id === entry.subject.id) ||
                s.subject_name.toLowerCase() === entry.subject.name.toLowerCase()
            )
            .map((s) => s.faculty_id)
            .filter((fid): fid is string => Boolean(fid));
          if (matchedIds.length > 0) {
            initMap[entry.subject.id] = Array.from(new Set(matchedIds));
          }
        });
        setReassignSubjectTeacherMap(initMap);
        setSelectedNewTeacherIds(Array.from(new Set(Object.values(initMap).flat().filter(Boolean))));
      } else {
        setReassignSubjectTeacherMap({});
        const currentlyAssignedIds = (activeRequest.assigned_faculty_ids && activeRequest.assigned_faculty_ids.length > 0)
          ? activeRequest.assigned_faculty_ids
          : (activeRequest.assigned_faculty_id ? [activeRequest.assigned_faculty_id] : []);

        const eligibleOthers = faculty.filter((t) => !currentlyAssignedIds.includes(t.id));
        if (eligibleOthers.length > 0) {
          setSelectedNewTeacherIds([eligibleOthers[0].id]);
          setSelectedNewTeacherId(eligibleOthers[0].id);
        } else {
          setSelectedNewTeacherIds([]);
          setSelectedNewTeacherId('');
        }
      }
      setShowChangeTeacherModal(true);
    } catch (err: any) {
      console.error('Failed to load department faculty for change:', err);
      setChangeTeacherError(err.message || 'Failed to load faculty list.');
    }
  };

  const handleConfirmChangeTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRequest || !user) return;
    const isPerSubjectMode =
      Boolean(activeRequest.subject_selections && activeRequest.subject_selections.length > 0) &&
      eligibleSubjectEntries.length > 0;

    if (!isPerSubjectMode && selectedNewTeacherIds.length === 0) return;

    try {
      setIsChangingTeacher(true);
      setChangeTeacherError(null);

      let result;
      if (isPerSubjectMode) {
        const subjectAssignments: SubjectTeacherSelection[] = [];
        eligibleSubjectEntries.forEach((entry) => {
          const fids = Array.from(new Set(reassignSubjectTeacherMap[entry.subject.id] || []));
          fids.forEach((fid) => {
            const t = entry.teachers.find((teacher) => teacher.id === fid);
            subjectAssignments.push({
              subject_id: entry.subject.id,
              subject_code: entry.subject.code,
              subject_name: entry.subject.name,
              faculty_id: fid,
              faculty_name: t?.full_name,
            });
          });
        });
        const uniqueFacIds = Array.from(
          new Set(subjectAssignments.map((s) => s.faculty_id).filter(Boolean))
        );
        result = await api.reassignTeacher({
          requestId: activeRequest.id,
          newFacultyIds: uniqueFacIds,
          newFacultyId: uniqueFacIds[0],
          subjectAssignments,
          userId: user.id,
          role: 'student',
          reason: changeTeacherReason.trim() || undefined,
        });
      } else {
        result = await api.reassignTeacher({
          requestId: activeRequest.id,
          newFacultyIds: selectedNewTeacherIds,
          newFacultyId: selectedNewTeacherIds[0],
          userId: user.id,
          role: 'student',
          reason: changeTeacherReason.trim() || undefined,
        });
      }

      setShowChangeTeacherModal(false);
      setChangeTeacherReason('');
      const names = result.request.assigned_faculty_names?.join(', ') || result.request.assigned_faculty_name;
      setChangeTeacherSuccess(
        `Faculty assignment updated: Request ${activeRequest.request_code} has been successfully reassigned to ${names}.`
      );
      await loadData();
    } catch (err: any) {
      setChangeTeacherError(err.message || 'Faculty reassignment rejected.');
    } finally {
      setIsChangingTeacher(false);
    }
  };

  if (!user || user.role !== 'student') {
    return (
      <div className="max-w-4xl mx-auto py-12 px-4 text-center">
        <p className="text-slate-400">Please sign in as a student to view this dashboard.</p>
      </div>
    );
  }

  const hasAttendanceEntered =
    academicRecord?.attendance_percentage !== null &&
    academicRecord?.attendance_percentage !== undefined &&
    academicRecord?.attendance_status === 'ENTERED';

  const isAttendanceIncomplete =
    academicRecord?.attendance_status === 'ATTENDANCE_INCOMPLETE';

  const isEligibleForAcademic = hasAttendanceEntered
    ? (academicRecord!.attendance_percentage! >= threshold)
    : false;

  return (
    <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-8 animate-in fade-in">
      {/* 1. Student Identity & Attendance Banner */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 border border-slate-700/70 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 left-8 right-8 h-px bg-gradient-to-r from-transparent via-blue-400/50 to-transparent pointer-events-none" />
        <div className="absolute -top-12 right-0 w-96 h-96 bg-blue-600/15 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute -bottom-16 left-12 w-72 h-72 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none"></div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-600 via-blue-500 to-indigo-600 flex items-center justify-center text-white text-2xl font-black shadow-xl shadow-blue-500/30 border border-white/20 flex-shrink-0">
              {user.full_name.charAt(0)}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-black text-white tracking-tight">{user.full_name}</h1>
                <span className="px-2.5 py-0.5 rounded-full bg-blue-500/15 text-blue-300 border border-blue-500/30 font-mono text-xs font-bold">
                  {user.student_id}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-400 mt-1 flex flex-wrap items-center gap-3">
                <span className="flex items-center gap-1">
                  <Building className="w-3.5 h-3.5 text-blue-400" />
                  {user.department}
                </span>
                <span>•</span>
                <span className="flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-purple-400" />
                  Semester {user.semester || 5} ({user.batch || '2022-2026'})
                </span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Success banner for teacher change */}
      {changeTeacherSuccess && (
        <div className="p-4 rounded-2xl bg-emerald-950/40 border border-emerald-500/50 text-emerald-300 text-xs flex items-center justify-between gap-3 animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            <p className="font-semibold">{changeTeacherSuccess}</p>
          </div>
          <button
            onClick={() => setChangeTeacherSuccess(null)}
            className="text-emerald-400 hover:text-emerald-200 transition text-xs"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 2. Active Request Section */}
      {activeRequest ? (
        <div className="space-y-6">
          {/* Main Request Header Card */}
          <div className="glass-panel rounded-3xl p-6 border border-slate-700/80 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-700/60">
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-blue-500/20 text-blue-300 border border-blue-500/40">
                    {activeRequest.request_code || activeRequest.id}
                  </span>
                  <StatusBadge status={activeRequest.status} type="request" size="md" />
                </div>
                <h2 className="text-xl font-bold text-slate-100 mt-2">
                  Academic Year {activeRequest.academic_year} — Semester {activeRequest.semester}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Request Code: <span className="font-mono text-slate-300 font-semibold">{activeRequest.request_code || activeRequest.id}</span> • Submitted on {new Date(activeRequest.created_at).toLocaleDateString()}
                </p>
              </div>

              {/* Action Buttons: Resubmit or View Public Verify */}
              <div className="flex items-center gap-3">
                {activeRequest.status?.toUpperCase() === 'CLEARED' && activeRequest.verification_id && (
                  <Link
                    to={`/verify/${activeRequest.verification_id}`}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg shadow-emerald-900/30 transition flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Live Public Verification
                  </Link>
                )}

                {(['ACTION_REQUIRED', 'RESUBMISSION_REQUIRED', 'REJECTED'].includes(
                  activeRequest.status?.toUpperCase()
                ) ||
                  Boolean(
                    academicRecord?.subject_entries?.some(
                      (s) => s.approval_status === 'REJECTED'
                    )
                  )) && (
                  <button
                    type="button"
                    onClick={() => openScopedResubmitModal(undefined)}
                    className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold shadow-lg shadow-amber-900/30 transition flex items-center gap-1.5 animate-pulse"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Resubmit Request
                  </button>
                )}
              </div>
            </div>

            {/* Responsible Faculty Advisor & Pre-Review Change Teacher Row */}
            <div className="my-5 p-4 rounded-2xl bg-slate-900/80 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-500/30 text-blue-400 flex items-center justify-center flex-shrink-0">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Assigned Academic Faculty Advisor(s)
                  </span>
                  <p className="font-bold text-slate-100 text-sm">
                    {activeRequest.assigned_faculty_names && activeRequest.assigned_faculty_names.length > 0
                      ? activeRequest.assigned_faculty_names.join(', ')
                      : (activeRequest.assigned_faculty_name || user.assigned_faculty_name || 'Not Assigned')}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Status:{' '}
                    {activeRequest.faculty_status === 'APPROVED' ? (
                      <span className="text-emerald-400 font-semibold">Coursework & Attendance Approved</span>
                    ) : activeRequest.faculty_status === 'REJECTED' ? (
                      <span className="text-rose-400 font-semibold">Action Required / Shortage</span>
                    ) : activeRequest.faculty_review_started_at ? (
                      <span className="text-amber-400 font-semibold">Review In Progress by Faculty</span>
                    ) : (
                      <span className="text-blue-400 font-semibold">Awaiting First Review</span>
                    )}
                  </p>
                </div>
              </div>

              {/* Change Teacher Action or Locked Indicator */}
              <div>
                {activeRequest.faculty_status === 'PENDING' && !activeRequest.faculty_review_started_at ? (
                  <button
                    type="button"
                    onClick={openChangeTeacherModal}
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center gap-2 shadow-md shadow-blue-900/30 transition self-start sm:self-auto"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Change Teacher</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/80 border border-slate-700/80 text-[11px] font-medium text-slate-400">
                    <Lock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Review Commenced (Assignment Locked)</span>
                  </span>
                )}
              </div>
            </div>

            {/* Reassignment Audit History Block */}
            {activeRequest.reassignment_history && activeRequest.reassignment_history.length > 0 && (
              <div className="mb-5 p-4 rounded-2xl bg-slate-900/50 border border-slate-800 text-xs space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-300 text-[11px] uppercase tracking-wider">
                  <History className="w-4 h-4 text-blue-400" />
                  <span>Teacher Reassignment Audit History</span>
                </div>
                <div className="space-y-2 pt-1">
                  {activeRequest.reassignment_history.map((record, idx) => (
                    <div
                      key={record.id || idx}
                      className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px]"
                    >
                      <div>
                        <span className="font-semibold text-slate-200">
                          {record.previous_faculty_name}
                        </span>
                        <span className="text-slate-500 mx-2">➔</span>
                        <span className="font-semibold text-blue-300">
                          {record.new_faculty_name}
                        </span>
                        {record.reason && (
                          <span className="text-slate-400 italic block sm:inline sm:ml-2">
                            ({record.reason})
                          </span>
                        )}
                      </div>
                      <span className="text-slate-400 font-mono text-[10px]">
                        {new Date(record.created_at).toLocaleString()} • {record.initiated_by_role.toUpperCase()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Workflow Timeline Visualizer */}
            <div className="mt-6">
              <WorkflowTimeline request={activeRequest} />
            </div>

            {/* Subject-Wise Attendance Breakdown & Multi-Subject Approval Status (Section 35.7) */}
            {academicRecord?.subject_entries && academicRecord.subject_entries.length > 0 && (
              <div className="mt-6 p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400">
                      <GraduationCap className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-100">Subject Attendance & Teacher Approvals</h4>
                      <p className="text-[11px] text-slate-400">
                        Section 35: Each subject teacher enters and explicitly approves attendance before academic verification can proceed
                      </p>
                    </div>
                  </div>
                  {(() => {
                    const totalSubs = academicRecord.subject_entries.length;
                    const approvedSubs = academicRecord.subject_entries.filter((s) => s.approval_status === 'APPROVED').length;
                    const allApproved = totalSubs > 0 && approvedSubs === totalSubs;
                    return (
                      <span className={`text-[11px] font-bold px-3 py-1 rounded-xl border flex items-center gap-1.5 ${
                        allApproved
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                          : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      }`}>
                        {allApproved ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <Clock className="w-3.5 h-3.5 text-amber-400" />}
                        {approvedSubs} of {totalSubs} Teachers Approved
                      </span>
                    );
                  })()}
                </div>

                {/* Workflow Gating & Faculty Stage Progress Banner (Section 35.7) */}
                {(() => {
                  const unapproved = academicRecord.subject_entries.filter((s) => s.approval_status !== 'APPROVED');
                  if (unapproved.length === 0) return null;
                  const rejected = unapproved.find((s) => s.approval_status === 'REJECTED');
                  const correction = unapproved.find((s) => s.approval_status === 'CORRECTION_REQUIRED');
                  const obligations = activeRequest.rejection_payment_obligations || [];
                  const unpaidCount = obligations.filter(
                    (o) =>
                      !o.resolved &&
                      ['PENDING_PAYMENT', 'PAYMENT_REQUIRED', 'AWAITING_PAYMENT', 'REQUIRED', 'REJECTED'].includes(
                        String(o.payment_status || 'PENDING_PAYMENT').toUpperCase()
                      )
                  ).length;
                  const awaitingVerifyCount = obligations.filter(
                    (o) => !o.resolved && String(o.payment_status || '').toUpperCase() === 'PENDING_REVIEW'
                  ).length;

                  return (
                    <div className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                      rejected
                        ? unpaidCount > 0
                          ? 'bg-rose-950/30 border-rose-800/50 text-rose-300'
                          : awaitingVerifyCount > 0
                          ? 'bg-blue-950/30 border-blue-800/50 text-blue-300'
                          : 'bg-rose-950/30 border-rose-800/50 text-rose-300'
                        : correction
                        ? 'bg-purple-950/30 border-purple-800/50 text-purple-300'
                        : 'bg-amber-950/30 border-amber-800/50 text-amber-300'
                    }`}>
                      <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">
                          {unpaidCount > 0
                            ? `Pending Payment — ${unpaidCount} Rejected Subject Obligation${unpaidCount > 1 ? 's' : ''}`
                            : awaitingVerifyCount > 0
                            ? `Payment Verification Pending (${awaitingVerifyCount} Submitted)`
                            : 'Next Workflow Stage Paused'}
                        </p>
                        <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                          {unpaidCount > 0
                            ? `Each rejected subject requires its own separate fine payment upload below. Once verified and all subject tasks are completed, Library, Accounts & Lab unlock automatically.`
                            : awaitingVerifyCount > 0
                            ? `Payment evidence submitted for ${awaitingVerifyCount} rejected subject${awaitingVerifyCount > 1 ? 's' : ''} is awaiting authorized verification. Once verified and all remaining subjects approve, next clearance stages unlock automatically.`
                            : rejected
                            ? `Subject "${rejected.subject_name}" attendance was rejected by ${rejected.faculty_name}. Issue must be corrected and approved.`
                            : correction
                            ? `Subject "${correction.subject_name}" has corrections requested by ${correction.faculty_name}. Re-review is pending.`
                            : `Clearance progress is paused awaiting attendance approvals for: ${unapproved
                                .map((s) => `${s.subject_name} (${s.faculty_name})`)
                                .join(', ')}.`}
                        </p>
                      </div>
                    </div>
                  );
                })()}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {academicRecord.subject_entries.map((sub) => {
                    const isEntered = sub.status === 'ENTERED' && sub.attendance_percentage !== null;
                    const isApproved = sub.approval_status === 'APPROVED';
                    const isRejected = sub.approval_status === 'REJECTED';
                    const isCorrection = sub.approval_status === 'CORRECTION_REQUIRED';

                    return (
                      <div
                        key={sub.id}
                        className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800/80 space-y-2 hover:border-slate-700 transition"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-bold text-slate-200 line-clamp-1">{sub.subject_name}</p>
                          {isEntered ? (
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold font-mono ${
                              sub.attendance_percentage! >= threshold
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-rose-500/20 text-rose-300'
                            }`}>
                              {sub.attendance_percentage}%
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-400 text-[10px] font-bold">
                              Attendance Not Entered
                            </span>
                          )}
                        </div>

                        <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
                          <span className="text-slate-500">Teacher:</span>
                          <span className="text-slate-300 font-medium">{sub.faculty_name}</span>
                        </p>

                        {(typeof sub.classes_held === 'number' || typeof (sub as any).classes_conducted === 'number') && typeof sub.classes_attended === 'number' && (
                          <p className="text-[10px] text-slate-400 font-mono">
                            Attended: <span className="font-semibold text-slate-200">{sub.classes_attended}</span> / {sub.classes_held ?? (sub as any).classes_conducted} classes
                          </p>
                        )}

                        {/* Approval Status Badge */}
                        <div className="pt-1">
                          {isApproved ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                              {sub.resolution_type === 'PAYMENT_VERIFIED'
                                ? 'Payment Verified — Completed'
                                : `Approved by ${sub.approved_by_name || sub.faculty_name}`}
                            </span>
                          ) : isRejected ? (
                            <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[10px] font-bold inline-flex items-center gap-1">
                              <XCircle className="w-3 h-3 text-rose-400" />
                              Rejected
                            </span>
                          ) : isCorrection ? (
                            <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/40 text-[10px] font-bold inline-flex items-center gap-1">
                              <RotateCcw className="w-3 h-3 text-purple-400" />
                              Correction Required
                            </span>
                          ) : isEntered ? (
                            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-bold inline-flex items-center gap-1">
                              <Clock className="w-3 h-3 text-amber-400" />
                              Attendance Entered — Awaiting Approval
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700 text-[10px] font-bold inline-flex items-center gap-1">
                              <Clock className="w-3 h-3 text-slate-400" />
                              Waiting for Attendance
                            </span>
                          )}
                        </div>

                        {(sub.approval_remarks || sub.rejection_remarks || sub.remarks) && (
                          <p className="text-[10px] text-slate-400 italic line-clamp-1 border-t border-slate-800/60 pt-1">
                            "{sub.approval_remarks || sub.rejection_remarks || sub.remarks}"
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Attendance Shortage Department Payment Card */}
            {/* Per-Subject Teacher Rejection Payment Obligations (1-to-1 Independent) */}
            {activeRequest.rejection_payment_obligations && activeRequest.rejection_payment_obligations.length > 0 && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                      <CreditCard className="w-4 h-4 text-amber-400" />
                      Subject Rejection Payment Obligations ({activeRequest.rejection_payment_obligations.length})
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      Each teacher rejection creates an independent payment obligation. Upload separate payment proof for each rejected subject below.
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-slate-800 border border-slate-700 text-[11px] font-mono text-slate-300">
                    {activeRequest.rejection_payment_obligations.filter((o) => o.resolved || String(o.payment_status || '').toUpperCase() === 'CONFIRMED').length} /{' '}
                    {activeRequest.rejection_payment_obligations.length} Verified
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {activeRequest.rejection_payment_obligations.map((obl) => {
                    const oblTargetId = obl.payment_target_id || `rej-pay-${obl.id}`;
                    const oblStatusUp = String(obl.payment_status || 'PENDING_PAYMENT').toUpperCase();
                    const isVerified = Boolean(obl.resolved || oblStatusUp === 'CONFIRMED');
                    const isSubmitted = !isVerified && oblStatusUp === 'PENDING_REVIEW';
                    const isPayRejected = !isVerified && oblStatusUp === 'REJECTED';
                    const needsUpload = !isVerified && !isSubmitted;
                    const oblPayments = (activeRequest.payment_history || []).filter(
                      (p) => p.rejection_id === obl.id || p.clearance_item_id === oblTargetId
                    );
                    const latestSub = oblPayments[0];
                    const oblQr = obl.payment_qr || activeRequest.attendance_shortage_qr;

                    return (
                      <div
                        key={obl.id}
                        className={`p-4 rounded-2xl border space-y-3 ${
                          isVerified
                            ? 'bg-emerald-950/20 border-emerald-500/40'
                            : isSubmitted
                            ? 'bg-blue-950/20 border-blue-500/40'
                            : isPayRejected
                            ? 'bg-rose-950/25 border-rose-500/50'
                            : 'bg-amber-950/20 border-amber-500/40'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold text-slate-100">
                              {obl.subject_name || 'Subject Rejection'}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              Rejected by: <span className="text-slate-200 font-medium">{obl.faculty_name || obl.rejected_by_name || 'Faculty'}</span>
                            </p>
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                              isVerified
                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                : isSubmitted
                                ? 'bg-blue-500/20 text-blue-300 border-blue-500/40'
                                : isPayRejected
                                ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                                : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                            }`}
                          >
                            {isVerified
                              ? 'Payment Verified'
                              : isSubmitted
                              ? 'Payment Submitted'
                              : isPayRejected
                              ? 'Payment Rejected'
                              : 'Pending Payment'}
                          </span>
                        </div>

                        <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-[11px] space-y-1">
                          <p className="text-slate-300">
                            <span className="text-slate-500 font-semibold">Reason:</span>{' '}
                            {formatRejectionCategoryLabel(obl.rejection_category)} — {obl.explanation}
                          </p>
                          <p className="text-slate-400">
                            <span className="text-slate-500 font-semibold">Department:</span> {obl.department || activeRequest.department}
                            {typeof obl.payment_amount === 'number' && obl.payment_amount > 0 && (
                              <> • <span className="text-emerald-300 font-mono font-bold">₹{obl.payment_amount.toFixed(2)}</span></>
                            )}
                          </p>
                        </div>

                        {latestSub && (
                          <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 text-[11px] space-y-1">
                            <p className="text-slate-300 font-mono">
                              UTR: <strong className="text-slate-100">{latestSub.transaction_reference || 'N/A'}</strong>
                              {' • '}
                              {new Date(latestSub.created_at).toLocaleString()}
                            </p>
                            {isPayRejected && (latestSub.rejection_reason || latestSub.reviewer_remarks) && (
                              <p className="text-rose-300">
                                Verification Rejected: &quot;{latestSub.rejection_reason || latestSub.reviewer_remarks}&quot;
                              </p>
                            )}
                            {isVerified && obl.payment_verified_by_name && (
                              <p className="text-emerald-300">
                                Verified by {obl.payment_verified_by_name}
                                {obl.payment_verified_at ? ` on ${new Date(obl.payment_verified_at).toLocaleString()}` : ''} — Subject clearance resolved.
                              </p>
                            )}
                          </div>
                        )}

                        {needsUpload && (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <span className="text-[11px] text-amber-300">
                              {oblQr?.is_demo ? 'TEST QR active — upload separate receipt & UTR.' : 'Scan department QR and upload receipt.'}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedPaymentTarget({
                                  clearanceItemId: oblTargetId,
                                  requestId: activeRequest.id,
                                  requestCode: activeRequest.request_code,
                                  rejectionId: obl.id,
                                  subjectRecordId: obl.subject_record_id,
                                  subjectName: obl.subject_name,
                                  facultyName: obl.faculty_name || obl.rejected_by_name,
                                  authorityLabel: `Subject Rejection Payment (${obl.subject_name || 'Faculty'})`,
                                  departmentName: obl.department || activeRequest.department,
                                  paymentAmount: obl.payment_amount,
                                  paymentQr: oblQr,
                                  paymentInstructions: obl.payment_instructions,
                                  paymentStatus: obl.payment_status,
                                  rejectionReason: latestSub?.rejection_reason || latestSub?.reviewer_remarks,
                                })
                              }
                              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white text-xs font-bold flex items-center gap-1.5 shadow transition"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              {isPayRejected ? 'Resubmit Payment' : 'Upload Payment'}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {(!activeRequest.rejection_payment_obligations || activeRequest.rejection_payment_obligations.length === 0) && activeRequest.attendance_shortage_payment_required && (() => {
              const pStatus = (activeRequest.attendance_shortage_payment_status || 'PAYMENT_REQUIRED').toUpperCase();
              const isActionable = ['PAYMENT_REQUIRED', 'REQUIRED', 'PENDING_PAYMENT', 'AWAITING_PAYMENT', 'REJECTED'].includes(pStatus);
              const isRejected = pStatus === 'REJECTED';
              const isVerified = pStatus === 'CONFIRMED' || pStatus === 'VERIFIED_BY_FACULTY';
              const isSubmitted = pStatus === 'PENDING_REVIEW' || pStatus === 'SCREENSHOT_UPLOADED';
              const deptName = activeRequest.attendance_shortage_department || activeRequest.department;
              const targetId = activeRequest.attendance_shortage_target_id || `dept-shortage-${activeRequest.id}`;
              const deptSubmissions = (activeRequest.payment_history || []).filter(
                (p) => p.clearance_item_id === targetId || p.authority === 'department' || p.authority === 'academic'
              );
              const latestDeptSub = deptSubmissions[0];
              const qrConfig = activeRequest.attendance_shortage_qr;
              const qrEnabled = !qrConfig || qrConfig.is_active;

              return (
                <div className="mt-6 p-5 rounded-2xl bg-amber-950/20 border border-amber-500/40 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        <CreditCard className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-slate-100">
                          Attendance Shortage — Department Fine Payment ({deptName})
                        </h4>
                        <p className="text-[11px] text-slate-400">
                          Showing only {deptName}&apos;s configured UPI payment details for Request{' '}
                          <span className="font-mono text-slate-300">{activeRequest.request_code || activeRequest.id}</span>
                        </p>
                      </div>
                    </div>
                    <StatusBadge
                      status={activeRequest.attendance_shortage_payment_status || 'PAYMENT_REQUIRED'}
                      type="payment"
                      size="md"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center p-4 rounded-xl bg-slate-900/80 border border-slate-800">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Responsible Department
                      </span>
                      <p className="text-xs font-bold text-slate-200 mt-0.5">{deptName}</p>
                      {typeof activeRequest.attendance_shortage_amount === 'number' &&
                        activeRequest.attendance_shortage_amount > 0 && (
                          <span className="text-xl font-black font-mono text-emerald-400 block mt-1">
                            ₹ {activeRequest.attendance_shortage_amount.toFixed(2)}
                          </span>
                        )}
                      {qrConfig?.upi_id && (
                        <p className="text-[11px] font-mono text-blue-300 mt-1">UPI: {qrConfig.upi_id}</p>
                      )}
                    </div>

                    <div className="md:col-span-1 text-xs text-slate-300 leading-relaxed flex items-start gap-3">
                      {qrConfig?.is_active && qrConfig?.qr_image_url ? (
                        <div className="p-1.5 bg-white rounded-lg flex-shrink-0">
                          <img
                            src={qrConfig.qr_image_url}
                            alt="Institutional Payment QR"
                            className="w-16 h-16 object-contain"
                          />
                        </div>
                      ) : (
                        <div className="p-2 rounded-lg bg-slate-950 border border-slate-700 text-[10px] text-amber-300 flex-shrink-0 max-w-[90px] text-center">
                          QR Not Configured
                        </div>
                      )}
                      <div>
                        {qrConfig && (qrConfig.is_demo || qrConfig.upi_id?.toLowerCase().endsWith('@test.invalid')) && (
                          <span className="inline-block mb-1 px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-extrabold">
                            {qrConfig.demo_banner || 'TEST QR – NOT VALID FOR PAYMENT'}
                          </span>
                        )}
                        <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Instructions</span>
                        <p>{activeRequest.attendance_shortage_instructions || qrConfig?.instructions || 'Scan active institutional QR and upload screenshot + UTR.'}</p>
                      </div>
                    </div>

                    <div className="flex flex-col items-end justify-center gap-2">
                      {isActionable && qrEnabled && (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedPaymentTarget({
                              clearanceItemId: targetId,
                              requestId: activeRequest.id,
                              requestCode: activeRequest.request_code,
                              authorityLabel: 'Attendance Shortage Fine',
                              departmentName: deptName,
                              paymentAmount: activeRequest.attendance_shortage_amount,
                              paymentQr: qrConfig,
                              paymentInstructions: activeRequest.attendance_shortage_instructions,
                              paymentStatus: activeRequest.attendance_shortage_payment_status,
                              rejectionReason: latestDeptSub?.rejection_reason || latestDeptSub?.reviewer_remarks,
                            })
                          }
                          className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold shadow-md transition flex items-center justify-center gap-1.5"
                        >
                          <CreditCard className="w-4 h-4" />
                          {isRejected ? 'Resubmit Payment Evidence' : 'Scan QR & Upload Payment Screenshot'}
                        </button>
                      )}

                      {isActionable && !qrEnabled && (
                        <span className="text-xs text-rose-300 font-semibold">
                          Payment option currently disabled by Admin.
                        </span>
                      )}

                      {isSubmitted && (
                        <span className="text-xs text-blue-300 font-semibold">
                          Submitted for verification ({latestDeptSub?.transaction_reference || 'UTR recorded'}). Awaiting department reviewer.
                        </span>
                      )}

                      {isVerified && (
                        <span className="text-xs text-emerald-300 font-semibold">
                          Payment verified. Separate academic eligibility review remains required.
                        </span>
                      )}
                    </div>
                  </div>

                  {isRejected && (latestDeptSub?.rejection_reason || latestDeptSub?.reviewer_remarks) && (
                    <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200">
                      <strong>Payment Rejected:</strong> &quot;{latestDeptSub.rejection_reason || latestDeptSub.reviewer_remarks}&quot; — Please submit corrected screenshot and UTR above.
                    </div>
                  )}

                  {deptSubmissions.length > 0 && (
                    <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Payment Submission History (Request {activeRequest.request_code})
                      </span>
                      {deptSubmissions.map((sub) => (
                        <div
                          key={sub.id}
                          className="flex flex-wrap items-center justify-between gap-2 text-[11px] p-2 rounded-lg bg-slate-950/60 border border-slate-800"
                        >
                          <span className="font-mono text-slate-300">
                            {typeof sub.amount === 'number' && sub.amount > 0 ? `₹${sub.amount.toFixed(2)} • ` : ''}
                            UTR: {sub.transaction_reference || 'N/A'}
                          </span>
                          <span className="text-slate-400">{new Date(sub.created_at).toLocaleString()}</span>
                          <StatusBadge status={sub.verification_status} type="payment" size="sm" />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          {/* 3. Final Clearance & Hall Ticket Card (Sections 4 & 14) */}
          {activeRequest.status?.toUpperCase() === 'CLEARED' && (
            <div className="glass-panel rounded-3xl p-6 sm:p-8 border border-emerald-500/45 bg-gradient-to-br from-emerald-950/35 via-slate-900/75 to-teal-950/25 shadow-[0_20px_50px_-15px_rgba(16,185,129,0.25)] relative overflow-hidden animate-in fade-in">
              <div className="absolute top-0 left-8 right-8 h-px bg-gradient-to-r from-transparent via-emerald-400/50 to-transparent pointer-events-none" />
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    OFFICIALLY CLEARED & VERIFIED
                  </div>
                  <h3 className="text-2xl font-black text-slate-100">
                    No-Due Clearance Complete
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-300 max-w-xl">
                    All academic, library, accounts, laboratory, and departmental dues have been formally satisfied and verified by the Head of Department.
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <span className="text-xs text-slate-400">Official Verification ID:</span>
                    <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 border border-emerald-500/40 font-mono text-sm font-bold text-emerald-300 shadow-inner">
                      <span>{activeRequest.verification_id}</span>
                      <button
                        onClick={handleCopyVerificationId}
                        className="text-slate-400 hover:text-emerald-300 transition"
                        title="Copy Verification ID"
                      >
                        {copiedId ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Hall Ticket Eligibility & Release State (Section 6 Stage 6) */}
                <div className="p-5 rounded-2xl bg-slate-900/90 border border-emerald-500/30 flex flex-col justify-between space-y-3 min-w-[260px]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Ticket className="w-4 h-4 text-emerald-400" />
                      Hall Ticket Eligibility
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 text-[10px] font-bold">
                      {activeRequest.hall_ticket_eligibility}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">System State:</span>
                    <p className="text-sm font-black text-emerald-300 tracking-wide font-mono">
                      ELIGIBLE — NOT YET RELEASED
                    </p>
                  </div>
                  <p className="text-[10px] text-slate-400 italic">
                    Eligibility is distinct from Hall Ticket release. Institutional release will be enabled during the VTU examination schedule window.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* 4. Discrete Clearance Authorities Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Library Clearance Card */}
            {(() => {
              const item = activeRequest.clearance_items?.find((i) => i.authority === 'library');
              const payNorm = item?.payment_status?.toUpperCase();
              const isPaymentReq =
                item?.payment_required &&
                (payNorm === 'PENDING_PAYMENT' || payNorm === 'PAYMENT_REQUIRED' || payNorm === 'AWAITING_PAYMENT' || (item.payment_status as string) === 'required' || payNorm === 'REJECTED');
              return (
                <div className="glass-card rounded-2xl p-5 border border-slate-700/80 flex flex-col justify-between space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <div className="p-2 rounded-xl bg-blue-500/20 text-blue-400">
                          <BookOpen className="w-4 h-4" />
                        </div>
                        <h4 className="text-sm font-bold text-slate-100">Central Library</h4>
                      </div>
                      <StatusBadge status={item?.status || 'pending'} type="stage" size="sm" />
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      {item?.remarks ||
                        (activeRequest.faculty_status !== 'APPROVED' && !item
                          ? 'Routed automatically to Central Library once all required faculty subject approvals are completed.'
                          : 'Overdue books and library desk fine clearance.')}
                    </p>
                    {item?.payment_required && (
                      <div className="mt-2">
                        <StatusBadge status={item.payment_status} type="payment" size="sm" />
                      </div>
                    )}
                  </div>

                  {isPaymentReq && (
                    <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/40 space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold text-amber-300">
                        <span className="flex items-center gap-1">
                          <CreditCard className="w-3.5 h-3.5" /> {typeof item.payment_amount === 'number' && item.payment_amount > 0 ? 'Fine Due:' : 'Payment Required'}
                        </span>
                        {typeof item.payment_amount === 'number' && item.payment_amount > 0 && (
                          <span className="font-mono text-sm">₹ {item.payment_amount.toFixed(2)}</span>
                        )}
                      </div>
                      {payNorm === 'REJECTED' && (item.latest_submission?.rejection_reason || item.latest_submission?.reviewer_remarks) && (
                        <p className="text-[11px] text-rose-300">
                          Rejected: &quot;{item.latest_submission?.rejection_reason || item.latest_submission?.reviewer_remarks}&quot;
                        </p>
                      )}
                      <p className="text-[11px] text-slate-400 line-clamp-2">
                        {item.payment_instructions || 'Scan QR and pay to clear book dues.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setSelectedPaymentItem(item)}
                        className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold shadow-md transition flex items-center justify-center gap-1.5"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        {payNorm === 'REJECTED' ? 'Resubmit Payment Evidence' : 'Pay & Upload Screenshot'}
                      </button>
                    </div>
                  )}

                  {(payNorm === 'PENDING_REVIEW' || (item?.payment_status as string) === 'screenshot_uploaded') && (
                    <div className="p-2.5 rounded-xl bg-blue-950/40 border border-blue-500/30 text-xs text-blue-300 flex items-center gap-2">
                      <Clock className="w-4 h-4 text-blue-400 flex-shrink-0" />
                      <span>Payment submitted for verification. Awaiting Central Library confirmation.</span>
                    </div>
                  )}

                  {(payNorm === 'CONFIRMED' || (item?.payment_status as string) === 'verified_by_faculty') && (
                    <div className="p-2.5 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                      <span>Payment verified. Awaiting Central Library clearance sign-off.</span>
                    </div>
                  )}

                  {!isPaymentReq && item?.status?.toUpperCase() === 'REJECTED' && (
                    <button
                      type="button"
                      onClick={() => openScopedResubmitModal('library')}
                      className="w-full py-2 rounded-lg bg-amber-600/90 hover:bg-amber-500 text-white text-xs font-bold shadow-md transition flex items-center justify-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Resubmit Central Library Clearance
                    </button>
                  )}
                </div>
              );
            })()}

            {/* Accounts Clearance Card */}
            {(() => {
              const item = activeRequest.clearance_items?.find((i) => i.authority === 'accounts');
              const payNorm = item?.payment_status?.toUpperCase();
              const isPaymentReq =
                item?.payment_required &&
                (payNorm === 'PENDING_PAYMENT' || payNorm === 'PAYMENT_REQUIRED' || payNorm === 'AWAITING_PAYMENT' || (item.payment_status as string) === 'required' || payNorm === 'REJECTED');
              return (
                <div className="glass-card rounded-2xl p-5 border border-slate-700/80 flex flex-col justify-between space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400">
                          <Wallet className="w-4 h-4" />
                        </div>
                        <h4 className="text-sm font-bold text-slate-100">Accounts &amp; Finance</h4>
                      </div>
                      <StatusBadge status={item?.status || 'pending'} type="stage" size="sm" />
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      {item?.remarks ||
                        (activeRequest.faculty_status !== 'APPROVED' && !item
                          ? 'Routed automatically to Central Accounts once all required faculty subject approvals are completed.'
                          : 'Tuition fees, semester charges, and exam fee clearance.')}
                    </p>
                    {item?.payment_required && (
                      <div className="mt-2">
                        <StatusBadge status={item.payment_status} type="payment" size="sm" />
                      </div>
                    )}
                  </div>

                  {isPaymentReq && (
                    <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/40 space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold text-amber-300">
                        <span className="flex items-center gap-1">
                          <CreditCard className="w-3.5 h-3.5" /> {typeof item.payment_amount === 'number' && item.payment_amount > 0 ? 'Dues Amount:' : 'Payment Required'}
                        </span>
                        {typeof item.payment_amount === 'number' && item.payment_amount > 0 && (
                          <span className="font-mono text-sm">₹ {item.payment_amount.toFixed(2)}</span>
                        )}
                      </div>
                      {payNorm === 'REJECTED' && (item.latest_submission?.rejection_reason || item.latest_submission?.reviewer_remarks) && (
                        <p className="text-[11px] text-rose-300">
                          Rejected: &quot;{item.latest_submission?.rejection_reason || item.latest_submission?.reviewer_remarks}&quot;
                        </p>
                      )}
                      <p className="text-[11px] text-slate-400 line-clamp-2">
                        {item.payment_instructions || 'Scan QR and upload receipt.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setSelectedPaymentItem(item)}
                        className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold shadow-md transition flex items-center justify-center gap-1.5"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        {payNorm === 'REJECTED' ? 'Resubmit Payment Evidence' : 'Pay & Upload Screenshot'}
                      </button>
                    </div>
                  )}

                  {(payNorm === 'PENDING_REVIEW' || (item?.payment_status as string) === 'screenshot_uploaded') && (
                    <div className="p-2.5 rounded-xl bg-blue-950/40 border border-blue-500/30 text-xs text-blue-300 flex items-center gap-2">
                      <Clock className="w-4 h-4 text-blue-400 flex-shrink-0" />
                      <span>Payment submitted for verification. Awaiting Accounts department confirmation.</span>
                    </div>
                  )}

                  {(payNorm === 'CONFIRMED' || (item?.payment_status as string) === 'verified_by_faculty') && (
                    <div className="p-2.5 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                      <span>Payment verified. Awaiting Accounts clearance sign-off.</span>
                    </div>
                  )}

                  {!isPaymentReq && item?.status?.toUpperCase() === 'REJECTED' && (
                    <button
                      type="button"
                      onClick={() => openScopedResubmitModal('accounts')}
                      className="w-full py-2 rounded-lg bg-amber-600/90 hover:bg-amber-500 text-white text-xs font-bold shadow-md transition flex items-center justify-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Resubmit Central Accounts Clearance
                    </button>
                  )}
                </div>
              );
            })()}

            {/* Laboratory Clearance Card */}
            {(() => {
              const item = activeRequest.clearance_items?.find((i) => i.authority === 'lab');
              const payNorm = item?.payment_status?.toUpperCase();
              const isPaymentReq =
                item?.payment_required &&
                (payNorm === 'PENDING_PAYMENT' || payNorm === 'PAYMENT_REQUIRED' || payNorm === 'AWAITING_PAYMENT' || (item.payment_status as string) === 'required' || payNorm === 'REJECTED');
              return (
                <div className="glass-card rounded-2xl p-5 border border-slate-700/80 flex flex-col justify-between space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400">
                          <FlaskConical className="w-4 h-4" />
                        </div>
                        <h4 className="text-sm font-bold text-slate-100">Laboratories</h4>
                      </div>
                      <StatusBadge status={item?.status || 'pending'} type="stage" size="sm" />
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      {item?.remarks ||
                        (activeRequest.faculty_status !== 'APPROVED' && !item
                          ? 'Routed automatically to your department Laboratory desk once all required faculty subject approvals are completed.'
                          : 'Hardware workstation, apparatus, and lab consumables clearance.')}
                    </p>
                    {item?.payment_required && (
                      <div className="mt-2">
                        <StatusBadge status={item.payment_status} type="payment" size="sm" />
                      </div>
                    )}
                  </div>

                  {isPaymentReq && (
                    <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/40 space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold text-amber-300">
                        <span className="flex items-center gap-1">
                          <CreditCard className="w-3.5 h-3.5" /> {typeof item.payment_amount === 'number' && item.payment_amount > 0 ? 'Breakage Due:' : 'Payment Required'}
                        </span>
                        {typeof item.payment_amount === 'number' && item.payment_amount > 0 && (
                          <span className="font-mono text-sm">₹ {item.payment_amount.toFixed(2)}</span>
                        )}
                      </div>
                      {payNorm === 'REJECTED' && (item.latest_submission?.rejection_reason || item.latest_submission?.reviewer_remarks) && (
                        <p className="text-[11px] text-rose-300">
                          Rejected: &quot;{item.latest_submission?.rejection_reason || item.latest_submission?.reviewer_remarks}&quot;
                        </p>
                      )}
                      <p className="text-[11px] text-slate-400 line-clamp-2">
                        {item.payment_instructions || 'Scan Lab QR to settle equipment breakage fee.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setSelectedPaymentItem(item)}
                        className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold shadow-md transition flex items-center justify-center gap-1.5"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        {payNorm === 'REJECTED' ? 'Resubmit Payment Evidence' : 'Pay & Upload Screenshot'}
                      </button>
                    </div>
                  )}

                  {(payNorm === 'PENDING_REVIEW' || (item?.payment_status as string) === 'screenshot_uploaded') && (
                    <div className="p-2.5 rounded-xl bg-blue-950/40 border border-blue-500/30 text-xs text-blue-300 flex items-center gap-2">
                      <Clock className="w-4 h-4 text-blue-400 flex-shrink-0" />
                      <span>Payment submitted for verification. Awaiting Lab staff confirmation.</span>
                    </div>
                  )}

                  {(payNorm === 'CONFIRMED' || (item?.payment_status as string) === 'verified_by_faculty') && (
                    <div className="p-2.5 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                      <span>Payment verified. Awaiting Lab final sign-off.</span>
                    </div>
                  )}

                  {!isPaymentReq && item?.status?.toUpperCase() === 'REJECTED' && (
                    <button
                      type="button"
                      onClick={() => openScopedResubmitModal('lab')}
                      className="w-full py-2 rounded-lg bg-amber-600/90 hover:bg-amber-500 text-white text-xs font-bold shadow-md transition flex items-center justify-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Resubmit Lab Clearance
                    </button>
                  )}
                </div>
              );
            })()}
          </div>

          {/* 5. Rejection & Resubmission History (Section 10 & 12) */}
          {activeRequest.rejections && activeRequest.rejections.length > 0 && (
            <div className="glass-panel rounded-3xl p-6 border border-slate-700/80 shadow-xl space-y-4">
              <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-rose-400" />
                Rejection & Corrective Action History
              </h3>
              <p className="text-xs text-slate-400">
                Rule 2.12: Complete audit history of past decisions is permanently preserved.
              </p>

              <div className="divide-y divide-slate-800 border border-slate-800 rounded-2xl overflow-hidden bg-slate-950/50">
                {activeRequest.rejections.map((rej) => (
                  <div key={rej.id} className="p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[10px] font-bold uppercase">
                          {rej.authority_or_stage}
                        </span>
                        <span className="text-xs font-semibold text-slate-200">
                          Reason: {formatRejectionCategoryLabel(rej.rejection_category)}
                        </span>
                        {rej.department && (
                          <span className="text-[11px] text-slate-400">
                            • {rej.department}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {new Date(rej.created_at).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 bg-slate-900/60 p-3 rounded-xl border border-slate-800">
                      "{rej.explanation}"
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                      <span>Rejected by: {rej.rejected_by_name || 'Authority Reviewer'}</span>
                      {rej.payment_required && (
                        <span className="text-amber-400 font-semibold">
                          {typeof rej.payment_amount === 'number' && rej.payment_amount > 0
                            ? `Required Payment: ₹${rej.payment_amount}`
                            : 'Payment Screenshot & UTR Required'}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* No active request state */
        <div className="glass-panel rounded-3xl p-12 text-center border border-slate-700/80 shadow-2xl space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-blue-600/20 text-blue-400 border border-blue-500/30 flex items-center justify-center mx-auto">
            <Award className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-100">No Active No-Due Request</h2>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            You currently do not have an active No-Due Clearance request for Semester {user.semester || 5}. Click below to submit your request.
          </p>
          <Link
            to="/student/new-request"
            className="btn-shine inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-sm shadow-lg shadow-blue-900/40 border border-white/10 transition"
          >
            Submit No-Due Request
          </Link>
        </div>
      )}

      {/* Payment Upload Modal */}
      {(selectedPaymentItem || selectedPaymentTarget) && (
        <PaymentUploadModal
          isOpen={Boolean(selectedPaymentItem || selectedPaymentTarget)}
          onClose={() => {
            setSelectedPaymentItem(null);
            setSelectedPaymentTarget(null);
          }}
          item={selectedPaymentItem}
          target={selectedPaymentTarget}
          studentId={user.id}
          onSuccess={loadData}
          onSubmit={api.uploadPaymentScreenshot}
        />
      )}

      {/* Resubmission Modal */}
      {showResubmitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-lg glass-panel rounded-2xl border border-amber-500/30 p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-700 mb-4">
              <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-amber-400" />
                {resubmitTargetAuthority
                  ? `Resubmit ${resubmitTargetAuthority.toUpperCase()} Clearance`
                  : 'Resubmit Clearance Request'}
              </h3>
              <button
                onClick={() => setShowResubmitModal(false)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            {resubmitError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-950/40 border border-rose-500/50 text-rose-300 text-xs">
                {resubmitError}
              </div>
            )}

            <form onSubmit={handleResubmit} className="space-y-4">
              <p className="text-xs text-slate-300">
                State the corrective actions you have taken (e.g. books returned, assignment submitted, or fee settled).
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Student Comments / Explanation <span className="text-amber-400">*</span>
                </label>
                <textarea
                  required
                  rows={4}
                  value={resubmitComments}
                  onChange={(e) => setResubmitComments(e.target.value)}
                  placeholder="e.g. Submitted remaining lab reports to faculty advisor on Oct 26..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowResubmitModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isResubmitting || !resubmitComments.trim()}
                  className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold transition disabled:opacity-50"
                >
                  {isResubmitting ? 'Submitting...' : 'Confirm Resubmission'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Change Teacher Modal (Available before review begins) */}
      {showChangeTeacherModal && activeRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-lg glass-panel rounded-2xl border border-blue-500/40 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-700">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-blue-600/20 text-blue-400 border border-blue-500/30">
                  <UserCheck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-100">
                    Change Assigned Faculty Advisor
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Reassign clearance verification prior to faculty review commencement
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowChangeTeacherModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {changeTeacherError && (
              <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/50 text-rose-300 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <p>{changeTeacherError}</p>
              </div>
            )}

            <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs space-y-1.5">
              <span className="text-slate-400 text-[10px] uppercase font-bold tracking-wider">
                Currently Assigned Faculty Advisor(s)
              </span>
              <p className="font-bold text-slate-100 text-sm">
                {activeRequest.assigned_faculty_names && activeRequest.assigned_faculty_names.length > 0
                  ? activeRequest.assigned_faculty_names.join(', ')
                  : (activeRequest.assigned_faculty_name || 'Not Assigned')}
              </p>
              <p className="text-[11px] text-slate-400">
                Department: <span className="text-blue-300 font-medium">{user.department}</span> • Request: <span className="font-mono text-slate-300">{activeRequest.request_code}</span>
              </p>
            </div>

            <form onSubmit={handleConfirmChangeTeacher} className="space-y-4">
              {activeRequest.subject_selections &&
              activeRequest.subject_selections.length > 0 &&
              eligibleSubjectEntries.length > 0 ? (
                <div className="space-y-2.5">
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
                    Assign Eligible Teacher Per Subject <span className="text-blue-400">*</span>
                  </label>
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {eligibleSubjectEntries.map((entry) => (
                      <div
                        key={entry.subject.id}
                        className="p-3 rounded-xl bg-slate-900/70 border border-slate-700/80 space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-100">{entry.subject.name}</span>
                          <span className="font-mono text-[10px] text-blue-400">{entry.subject.code}</span>
                        </div>
                        <div className="space-y-1.5">
                          {entry.teachers.map((t) => {
                            const selectedForSub = reassignSubjectTeacherMap[entry.subject.id] || [];
                            const isChecked = selectedForSub.includes(t.id);
                            return (
                              <label
                                key={t.id}
                                className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer text-xs transition ${
                                  isChecked
                                    ? 'bg-emerald-950/35 border-emerald-500/60 text-slate-100'
                                    : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-slate-500'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => {
                                    const current = reassignSubjectTeacherMap[entry.subject.id] || [];
                                    const nextForSub = current.includes(t.id)
                                      ? current.filter((id) => id !== t.id)
                                      : [...current, t.id];
                                    const nextMap = {
                                      ...reassignSubjectTeacherMap,
                                      [entry.subject.id]: nextForSub,
                                    };
                                    setReassignSubjectTeacherMap(nextMap);
                                    setSelectedNewTeacherIds(
                                      Array.from(new Set(Object.values(nextMap).flat().filter(Boolean)))
                                    );
                                  }}
                                  className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 text-emerald-500"
                                />
                                <span className="font-semibold text-slate-100">{t.full_name}</span>
                                {t.designation && (
                                  <span className="text-[10px] text-slate-400">({t.designation})</span>
                                )}
                                {t.department && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/25">
                                    {t.department}
                                  </span>
                                )}
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
                      Select Replacement Faculty Advisor(s) <span className="text-blue-400">*</span>
                    </label>
                    <span className="text-[11px] font-mono text-blue-400 font-bold bg-blue-500/10 px-2 py-0.5 rounded border border-blue-500/20">
                      {selectedNewTeacherIds.length} Selected
                    </span>
                  </div>
                  {departmentTeachers.filter((t) => {
                    const assignedIds = activeRequest.assigned_faculty_ids && activeRequest.assigned_faculty_ids.length > 0
                      ? activeRequest.assigned_faculty_ids
                      : [activeRequest.assigned_faculty_id];
                    return !assignedIds.includes(t.id);
                  }).length === 0 ? (
                    <p className="text-xs text-amber-300 p-3 rounded-xl bg-amber-950/30 border border-amber-500/30">
                      No alternative active faculty members are currently available in your department.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                      {departmentTeachers
                        .filter((t) => {
                          const assignedIds = activeRequest.assigned_faculty_ids && activeRequest.assigned_faculty_ids.length > 0
                            ? activeRequest.assigned_faculty_ids
                            : [activeRequest.assigned_faculty_id];
                          return !assignedIds.includes(t.id);
                        })
                        .map((teacher) => {
                          const isSelected = selectedNewTeacherIds.includes(teacher.id);
                          return (
                            <div
                              key={teacher.id}
                              onClick={() => toggleNewTeacherSelection(teacher.id)}
                              className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition select-none ${
                                isSelected
                                  ? 'bg-blue-600/20 border-blue-500 text-white ring-1 ring-blue-500/40'
                                  : 'bg-slate-900/60 border-slate-700/80 text-slate-300 hover:border-slate-600'
                              }`}
                            >
                              <div className="flex items-center gap-3">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => {}}
                                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 bg-slate-950 border-slate-700 pointer-events-none"
                                />
                                <div>
                                  <p className="font-bold text-xs text-slate-100">{teacher.full_name}</p>
                                  <p className="text-[10px] text-blue-400">
                                    {teacher.designation || 'Faculty Advisor'}
                                  </p>
                                </div>
                              </div>
                              <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                                Active
                              </span>
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5 uppercase tracking-wider">
                  Reason for Reassignment <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={changeTeacherReason}
                  onChange={(e) => setChangeTeacherReason(e.target.value)}
                  placeholder="e.g. Assigned section mentor, batch transfer..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-blue-500 placeholder:text-slate-500"
                />
              </div>

              <div className="p-3 rounded-xl bg-blue-950/20 border border-blue-900/40 text-[11px] text-blue-300 space-y-1">
                <p className="font-bold">Workflow Continuity Protection:</p>
                <p className="text-slate-300 leading-relaxed">
                  Changing faculty preserves your request ID, submission date, all valid attendance records, and any completed clearance stages (such as Library, Accounts, or Lab). Only pending academic review tasks are routed to the newly assigned faculty.
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowChangeTeacherModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isChangingTeacher || selectedNewTeacherIds.length === 0}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-lg shadow-blue-900/30 disabled:opacity-50"
                >
                  {isChangingTeacher ? (
                    <span>Reassigning...</span>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Confirm & Reassign ({selectedNewTeacherIds.length} Selected)</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
