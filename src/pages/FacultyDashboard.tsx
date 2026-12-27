// ==============================================================================
// COLLEGE NO-DUE CLEARANCE MANAGEMENT SYSTEM
// Faculty Dashboard (Section 7 & 13)
// Academic verification, dynamic attendance eligibility & payment confirmation
// ==============================================================================

import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';
import {
  NoDueRequest,
  StudentAcademicRecord,
  PaymentQrConfig,
  PaymentSubmission,
  UserProfile,
  RejectionCategoryType,
  REJECTION_REASON_OPTIONS,
  formatRejectionCategoryLabel,
  SubjectAttendanceRecord,
  TeacherApprovalDecision,
  IndependentTeacherRequestSummary,
  StaffSubjectAssignment,
} from '../types/database';
import { StatusBadge } from '../components/StatusBadge';
import { RejectionModal } from '../components/RejectionModal';
import { PaymentEvidenceModal } from '../components/PaymentEvidenceModal';
import { MyTeachingSubjectsPanel } from '../components/MyTeachingSubjectsPanel';
import {
  GraduationCap,
  Users,
  CheckCircle2,
  XCircle,
  CreditCard,
  AlertTriangle,
  Percent,
  Search,
  Filter,
  Check,
  Edit2,
  Save,
  X,
  Clock,
  BookOpen,
  Lock,
  Unlock,
  RotateCcw,
  History,
  Building2,
} from 'lucide-react';

interface FacultyDashboardProps {
  embeddedTeachingMode?: boolean;
  onTeachingDataChanged?: () => void;
}

export const FacultyDashboard: React.FC<FacultyDashboardProps> = ({
  embeddedTeachingMode = false,
  onTeachingDataChanged,
}) => {
  const { user } = useAuth();

  const [requests, setRequests] = useState<NoDueRequest[]>([]);
  const [subjectRequests, setSubjectRequests] = useState<NoDueRequest[]>([]);
  const [academicRecords, setAcademicRecords] = useState<StudentAcademicRecord[]>([]);
  const [pendingPayments, setPendingPayments] = useState<PaymentSubmission[]>([]);
  const [reviewedPayments, setReviewedPayments] = useState<PaymentSubmission[]>([]);
  const [departmentQr, setDepartmentQr] = useState<PaymentQrConfig | null>(null);
  const [commonQr, setCommonQr] = useState<PaymentQrConfig | null>(null);
  const [students, setStudents] = useState<UserProfile[]>([]);
  const [subjectAttendanceRecords, setSubjectAttendanceRecords] = useState<SubjectAttendanceRecord[]>([]);
  const [teacherDecisions, setTeacherDecisions] = useState<TeacherApprovalDecision[]>([]);
  const [assignedSubjects, setAssignedSubjects] = useState<StaffSubjectAssignment[]>([]);
  const [subjectFilter, setSubjectFilter] = useState<string>('ALL');
  const [independentStatuses, setIndependentStatuses] = useState<Record<string, IndependentTeacherRequestSummary>>({});
  const [threshold, setThreshold] = useState<number>(85);
  const [isLoading, setIsLoading] = useState(true);

  // Tab & Filter states
  const [activeTab, setActiveTab] = useState<'academic' | 'payments' | 'attendance' | 'teaching_subjects'>('academic');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals state
  const [rejectingRequest, setRejectingRequest] = useState<NoDueRequest | null>(null);
  const [reviewingPayment, setReviewingPayment] = useState<PaymentSubmission | null>(null);

  // Section 35: Subject Decision Modal state (Reject / Correction only — Approve is immediate)
  const [decisionModalSub, setDecisionModalSub] = useState<SubjectAttendanceRecord | null>(null);
  const [decisionType, setDecisionType] = useState<'REJECT' | 'CORRECTION_REQUIRED'>('REJECT');
  const [subjectRejectionCategory, setSubjectRejectionCategory] = useState<RejectionCategoryType | ''>('');
  const [decisionRemarks, setDecisionRemarks] = useState('');
  const [decisionModalError, setDecisionModalError] = useState<string | null>(null);
  const [processingSubjectId, setProcessingSubjectId] = useState<string | null>(null);
  const [isSubmittingDecision, setIsSubmittingDecision] = useState<boolean>(false);

  // Inline subject attendance edit state
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [editClassesHeld, setEditClassesHeld] = useState<number | string>('');
  const [editClassesAttended, setEditClassesAttended] = useState<number | string>('');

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
    if (!user) return;
    try {
      if (!silent) setIsLoading(true);
      const [data, thresh, deptQr] = await Promise.all([
        api.getFacultyDashboardData(user.id),
        api.getAttendanceThreshold(),
        api.getActiveQrForDepartment(user.department_id || user.department),
      ]);

      setRequests(data.requests);
      setSubjectRequests((data as any).subjectRequests || []);
      setAcademicRecords(data.academicRecords);
      setPendingPayments(data.pendingPayments);
      setReviewedPayments((data as any).reviewedPayments || []);
      setDepartmentQr(deptQr);
      setCommonQr((data as any).commonQr || null);
      setStudents((data as any).students || []);
      setSubjectAttendanceRecords((data as any).subjectAttendanceRecords || []);
      setTeacherDecisions((data as any).teacherDecisions || []);
      setAssignedSubjects((data as any).assignedSubjects || []);
      setIndependentStatuses((data as any).independentRequestStatuses || {});
      setThreshold(thresh);
      onTeachingDataChanged?.();
    } catch (err) {
      console.error('Failed to load faculty dashboard:', err);
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  const handleApproveAcademic = async (req: NoDueRequest) => {
    if (!user) return;
    try {
      setNotificationMsg(null);
      await api.startFacultyReview(req.id, user.id);
      await api.approveFacultyAcademic(req.id, user.id, 'Academic verification approved. Coursework complete.');
      setNotificationMsg({ type: 'success', text: `Academic verification approved for student.` });
      await loadData();
    } catch (err: any) {
      setNotificationMsg({ type: 'error', text: err.message || 'Approval blocked.' });
    }
  };

  const handleStartReject = async (req: NoDueRequest) => {
    if (!user) return;
    try {
      await api.startFacultyReview(req.id, user.id);
    } catch (e) {
      // Ignored if already started
    }
    setRejectingRequest(req);
  };

  const handleRejectAcademic = async (data: {
    category: RejectionCategoryType;
    explanation: string;
  }) => {
    if (!rejectingRequest || !user) return;
    await api.rejectFacultyAcademic(
      rejectingRequest.id,
      user.id,
      data.category,
      data.explanation
    );
    setNotificationMsg({ type: 'success', text: 'Academic verification rejected. Student notified.' });
    await loadData();
  };

  const validateSubjectClassCounts = (
    heldRaw: unknown,
    attendedRaw: unknown
  ): {
    valid: boolean;
    isEmpty?: boolean;
    shortError?: string;
    fullError?: string;
    held?: number;
    attended?: number;
    percentage?: number;
  } => {
    const heldStr = heldRaw === null || heldRaw === undefined ? '' : String(heldRaw).trim();
    const attStr = attendedRaw === null || attendedRaw === undefined ? '' : String(attendedRaw).trim();

    if (heldStr === '' || attStr === '') {
      return {
        valid: false,
        isEmpty: true,
        shortError: 'Enter both counts',
        fullError: 'Please enter both Total Classes Conducted and Classes Attended.',
      };
    }

    const held = Number(heldStr);
    const attended = Number(attStr);

    if (!Number.isInteger(held) || held <= 0) {
      return {
        valid: false,
        shortError: 'Conducted > 0',
        fullError: 'Total Classes Conducted must be a positive whole number greater than zero.',
      };
    }
    if (!Number.isInteger(attended) || attended < 0) {
      return {
        valid: false,
        shortError: 'Attended >= 0',
        fullError: 'Classes Attended must be a whole number greater than or equal to zero.',
      };
    }
    if (attended > held) {
      return {
        valid: false,
        shortError: 'Attended > Conducted!',
        fullError: 'Classes Attended cannot exceed Total Classes Conducted.',
      };
    }

    return {
      valid: true,
      held,
      attended,
      percentage: Math.round((attended / held) * 10000) / 100,
    };
  };

  const handleSaveSubjectAttendance = async (sub: SubjectAttendanceRecord) => {
    if (!user) return;
    try {
      setNotificationMsg(null);
      const check = validateSubjectClassCounts(editClassesHeld, editClassesAttended);
      if (!check.valid || check.held === undefined || check.attended === undefined) {
        throw new Error(check.fullError || 'Please enter valid attendance counts.');
      }

      await api.recordSubjectAttendance({
        subjectRecordId: sub.id,
        classesHeld: check.held,
        classesAttended: check.attended,
        facultyId: user.id,
      });

      setEditingSubjectId(null);
      setNotificationMsg({ type: 'success', text: `Attendance saved for ${sub.subject_name}. Percentage calculated automatically.` });
      await loadData();
    } catch (err: any) {
      setNotificationMsg({ type: 'error', text: err.message || 'Failed to save attendance.' });
    }
  };

  const handleDirectApproveSubject = async (sub: SubjectAttendanceRecord) => {
    if (!user) return;
    try {
      setNotificationMsg(null);
      setProcessingSubjectId(sub.id);
      const savedCountsCheck = validateSubjectClassCounts(
        sub.classes_held ?? (sub as any).classes_conducted,
        sub.classes_attended
      );
      if (sub.status !== 'ENTERED' || sub.attendance_percentage === null || !savedCountsCheck.valid) {
        throw new Error('Approval blocked: Enter and save valid attendance first.');
      }

      const res = await api.approveSubjectAttendance(sub.id, user.id);
      if (res?.request?.faculty_status === 'APPROVED') {
        setNotificationMsg({
          type: 'success',
          text: `Subject ${sub.subject_name} marked as Approved (Completed). All required faculty approvals are now complete — request automatically routed to Central Library, Central Accounts, and Department Lab.`,
        });
      } else {
        setNotificationMsg({
          type: 'success',
          text: `Subject ${sub.subject_name} marked as Approved (Completed). Remaining subject teachers must still approve before automatic department routing.`,
        });
      }
      await loadData();
    } catch (err: any) {
      setNotificationMsg({ type: 'error', text: err.message || 'Failed to approve subject.' });
    } finally {
      setProcessingSubjectId(null);
    }
  };

  const handleOpenSubjectDecision = (
    sub: SubjectAttendanceRecord,
    type: 'REJECT' | 'CORRECTION_REQUIRED'
  ) => {
    setDecisionModalSub(sub);
    setDecisionType(type);
    setSubjectRejectionCategory('');
    setDecisionRemarks('');
    setDecisionModalError(null);
  };

  const handleConfirmSubjectDecision = async () => {
    if (!user || !decisionModalSub || isSubmittingDecision) return;
    try {
      setIsSubmittingDecision(true);
      setNotificationMsg(null);
      setDecisionModalError(null);
      if (decisionType === 'REJECT') {
        if (!subjectRejectionCategory) {
          const msg = 'Please select a rejection reason (No Assignment, Attendance Shortage, or Other).';
          setDecisionModalError(msg);
          throw new Error(msg);
        }
        if (subjectRejectionCategory === 'other' && !decisionRemarks.trim()) {
          const msg = 'Explanation is mandatory when "Other" rejection reason is selected.';
          setDecisionModalError(msg);
          throw new Error(msg);
        }
      }
      if (decisionType === 'CORRECTION_REQUIRED' && !decisionRemarks.trim()) {
        const msg = 'Please provide instructions for the required correction.';
        setDecisionModalError(msg);
        throw new Error(msg);
      }

      const remarksPayload =
        decisionType === 'REJECT'
          ? subjectRejectionCategory === 'other'
            ? decisionRemarks.trim()
            : undefined
          : decisionRemarks.trim() || undefined;

      await api.processSubjectTeacherDecision({
        subjectRecordId: decisionModalSub.id,
        facultyId: user.id,
        decision: decisionType,
        remarks: remarksPayload,
        rejectionCategory: decisionType === 'REJECT' ? (subjectRejectionCategory as RejectionCategoryType) : undefined,
      });

      setDecisionModalSub(null);
      setNotificationMsg({
        type: 'success',
        text: `Subject ${decisionModalSub.subject_name} marked as ${
          decisionType === 'REJECT' ? 'Rejected' : 'Correction Required'
        }.`,
      });
      await loadData();
    } catch (err: any) {
      const msg = err.message || 'Operation failed.';
      setDecisionModalError(msg);
      setNotificationMsg({ type: 'error', text: msg });
      if (msg.includes('already Rejected') || msg.includes('already Approved')) {
        await loadData();
      }
    } finally {
      setIsSubmittingDecision(false);
    }
  };

  if (!user || (user.role !== 'faculty' && user.role !== 'hod' && user.role !== 'admin')) {
    return (
      <div className="max-w-4xl mx-auto py-12 px-4 text-center">
        <p className="text-slate-400">Please sign in as a Faculty Advisor or Teaching HOD to view this dashboard.</p>
      </div>
    );
  }

  const getMyStatusForRequest = (req: NoDueRequest): string => {
    const summary = independentStatuses[req.id];
    if (summary) return summary.teacher_status;
    return String(req.faculty_status || 'PENDING').toUpperCase();
  };

  // Filter requests based on THIS teacher's independent approval status
  const filteredRequests = requests.filter((req) => {
    const student = req.student || students.find((s) => s.id === req.student_id);
    const matchesSearch =
      student?.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      student?.student_id?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      req.id.toLowerCase().includes(searchQuery.toLowerCase());

    const myStatus = getMyStatusForRequest(req).toLowerCase();
    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'pending'
        ? myStatus === 'pending' || myStatus === 'correction_required'
        : myStatus === statusFilter.toLowerCase());

    return matchesSearch && matchesStatus;
  });

  // Independent teacher task partitions (Pending vs Completed) & Subject-Grouped Helpers
  const mySubjectRecords = subjectAttendanceRecords.filter(
    (s) => s.faculty_id === user.id || (!embeddedTeachingMode && user.role === 'admin')
  );
  const matchesSubjectSearch = (s: SubjectAttendanceRecord) => {
    if (subjectFilter !== 'ALL' && s.subject_name.toLowerCase() !== subjectFilter.toLowerCase()) {
      return false;
    }
    if (!searchQuery) return true;
    const student = students.find((st) => st.id === s.student_id);
    const q = searchQuery.toLowerCase();
    return (
      s.subject_name.toLowerCase().includes(q) ||
      Boolean(student?.full_name.toLowerCase().includes(q)) ||
      Boolean(student?.student_id?.toLowerCase().includes(q))
    );
  };
  const allPendingSubjectTasks = mySubjectRecords.filter(
    (s) => s.approval_status !== 'APPROVED' && s.approval_status !== 'REJECTED'
  );
  const allCompletedSubjectTasks = mySubjectRecords.filter((s) => s.approval_status === 'APPROVED');
  const allRejectedSubjectTasks = mySubjectRecords.filter((s) => s.approval_status === 'REJECTED');
  const pendingSubjectTasks = allPendingSubjectTasks.filter(matchesSubjectSearch);
  const completedSubjectTasks = allCompletedSubjectTasks.filter(matchesSubjectSearch);
  const rejectedSubjectTasks = allRejectedSubjectTasks.filter(matchesSubjectSearch);

  const uniqueSubjectFilterNames = Array.from(
    new Set([
      ...assignedSubjects.map((a) => a.subject_name),
      ...mySubjectRecords.map((r) => r.subject_name),
      ...teacherDecisions.map((d) => d.subject_name),
    ])
  ).sort((a, b) => a.localeCompare(b));

  const findParentRequest = (requestId: string): NoDueRequest | undefined =>
    requests.find((r) => r.id === requestId) || subjectRequests.find((r) => r.id === requestId);

  const groupItemsBySubject = <T extends { subject_name: string; semester?: number; request_id?: string }>(
    items: T[]
  ): { subjectName: string; semester?: number; items: T[] }[] => {
    const groups = new Map<string, { subjectName: string; semester?: number; items: T[] }>();
    items.forEach((item) => {
      const semFromAssign = assignedSubjects.find(
        (a) => a.subject_name.toLowerCase() === item.subject_name.toLowerCase()
      )?.semester;
      const sem = item.semester ?? findParentRequest(item.request_id || '')?.semester ?? semFromAssign;
      const key = `${item.subject_name.trim().toLowerCase()}::${sem ?? ''}`;
      if (!groups.has(key)) {
        groups.set(key, { subjectName: item.subject_name, semester: sem, items: [] });
      }
      groups.get(key)!.items.push(item);
    });
    return Array.from(groups.values()).sort(
      (a, b) => (a.semester || 0) - (b.semester || 0) || a.subjectName.localeCompare(b.subjectName)
    );
  };

  const pendingGroupedBySubject = groupItemsBySubject(pendingSubjectTasks);
  const completedGroupedBySubject = groupItemsBySubject(completedSubjectTasks);
  const rejectedGroupedBySubject = groupItemsBySubject(rejectedSubjectTasks);
  const filteredTeacherDecisions = teacherDecisions.filter((d) => {
    if (subjectFilter !== 'ALL' && d.subject_name.toLowerCase() !== subjectFilter.toLowerCase()) {
      return false;
    }
    if (!searchQuery) return true;
    const parentReq = findParentRequest(d.request_id);
    const student = students.find((st) => st.id === parentReq?.student_id);
    const q = searchQuery.toLowerCase();
    return (
      d.subject_name.toLowerCase().includes(q) ||
      Boolean(student?.full_name.toLowerCase().includes(q)) ||
      Boolean(student?.student_id?.toLowerCase().includes(q))
    );
  });
  const historyGroupedBySubject = groupItemsBySubject(filteredTeacherDecisions);

  const renderGroupedSubjectTaskSection = (
    groups: { subjectName: string; semester?: number; items: SubjectAttendanceRecord[] }[],
    mode: 'pending' | 'completed' | 'rejected',
    emptyMessage: string
  ) => {
    if (groups.length === 0) {
      return (
        <div className="p-8 text-center text-slate-400 text-xs">{emptyMessage}</div>
      );
    }

    return (
      <div className="divide-y divide-slate-800">
        {groups.map((grp) => (
          <div key={`${mode}-${grp.subjectName}-${grp.semester ?? 'all'}`}>
            <div className="px-4 py-2.5 bg-slate-900/90 border-b border-slate-800/80 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="w-3.5 h-3.5 text-indigo-400" />
                <span className="text-xs font-bold text-slate-100">{grp.subjectName}</span>
                {grp.semester && (
                  <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-mono text-blue-300">
                    Sem {grp.semester}
                  </span>
                )}
              </div>
              <span
                className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                  mode === 'completed'
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : mode === 'rejected'
                    ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                }`}
              >
                {grp.items.length} {mode === 'completed' ? 'approved' : mode === 'rejected' ? 'rejected' : 'pending'}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/60 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
                  <tr>
                    <th className="p-4 w-[18%]">Student</th>
                    <th className="p-4 w-[22%]">Subject &amp; Teacher</th>
                    <th className="p-4 w-[13%]">Entry Status</th>
                    <th className="p-4 w-[19%]">Attendance Value</th>
                    <th className="p-4 w-[14%]">Approval Status</th>
                    <th className="p-4 w-[14%] text-right">{mode === 'pending' ? 'Actions' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {grp.items.map((sub) => renderSubjectTaskRow(sub, mode))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
    );
  };

  const renderSubjectTaskRow = (sub: SubjectAttendanceRecord, mode: 'pending' | 'completed' | 'rejected') => {
    const isEditing = editingSubjectId === sub.id;
    const student = students.find((st) => st.id === sub.student_id);
    const savedCountsCheck = validateSubjectClassCounts(
      sub.classes_held ?? (sub as any).classes_conducted,
      sub.classes_attended
    );
    const isEntered = sub.status === 'ENTERED' && sub.attendance_percentage !== null && savedCountsCheck.valid;
    const inlineCountsCheck = isEditing ? validateSubjectClassCounts(editClassesHeld, editClassesAttended) : null;
    const isAssignedTeacher = sub.faculty_id === user.id || user.role === 'admin';
    const isApproved = sub.approval_status === 'APPROVED';
    const isRejected = sub.approval_status === 'REJECTED';
    const isCorrectionRequired = sub.approval_status === 'CORRECTION_REQUIRED';

    return (
      <tr key={sub.id} className="hover:bg-slate-800/30 transition">
        <td className="p-4 align-middle">
          <p className="font-bold text-slate-200">{student?.full_name || 'Student'}</p>
          <p className="font-mono text-slate-400 text-[11px]">{student?.student_id || sub.student_id}</p>
        </td>
        <td className="p-4 align-middle">
          <p className="font-semibold text-slate-200">{sub.subject_name}</p>
          <p className="text-slate-500 text-[11px]">Sem {sub.semester} ({sub.academic_year})</p>
          <p className="text-[10px] text-indigo-400 mt-0.5">Teacher: {sub.faculty_name}</p>
        </td>
        <td className="p-4 align-middle whitespace-nowrap">
          {isEntered ? (
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold">
              ENTERED
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-bold">
              AWAITING ENTRY
            </span>
          )}
        </td>
        <td className="p-4 font-mono font-bold align-middle">
          {isEditing ? (
            <div className="space-y-1.5 min-w-[220px]">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[9px] uppercase tracking-wider text-slate-400 font-bold mb-0.5">
                    Conducted <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    placeholder="e.g. 40"
                    value={editClassesHeld}
                    onChange={(e) => setEditClassesHeld(e.target.value)}
                    className="w-full px-2 py-1 rounded bg-slate-900 border border-indigo-500 text-slate-100 text-xs font-mono focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[9px] uppercase tracking-wider text-slate-400 font-bold mb-0.5">
                    Attended <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    placeholder="e.g. 34"
                    value={editClassesAttended}
                    onChange={(e) => setEditClassesAttended(e.target.value)}
                    className="w-full px-2 py-1 rounded bg-slate-900 border border-indigo-500 text-slate-100 text-xs font-mono focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] pt-0.5">
                <span className="text-slate-400 text-[10px]">Calculated:</span>
                {inlineCountsCheck?.valid ? (
                  <div className="text-right">
                    <span
                      className={`font-mono font-bold text-xs px-2 py-0.5 rounded ${
                        (inlineCountsCheck.percentage ?? 0) >= threshold
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                      }`}
                    >
                      {(inlineCountsCheck.percentage ?? 0).toFixed(2)}%
                    </span>
                    {(inlineCountsCheck.percentage ?? 0) < threshold && (
                      <span className="block text-[9px] text-amber-400 mt-0.5 font-medium">
                        Warning: &lt;{threshold}% (Approve/Reject allowed)
                      </span>
                    )}
                  </div>
                ) : (
                  <span
                    className={`text-[10px] ${
                      inlineCountsCheck?.isEmpty ? 'text-slate-500 italic' : 'text-rose-400'
                    }`}
                  >
                    {inlineCountsCheck?.shortError || 'Enter both counts'}
                  </span>
                )}
              </div>
            </div>
          ) : isEntered ? (
            <div>
              <span className={sub.attendance_percentage! >= threshold ? 'text-emerald-400 text-sm' : 'text-amber-400 text-sm'}>
                {sub.attendance_percentage}%
              </span>
              {(typeof sub.classes_held === 'number' || typeof (sub as any).classes_conducted === 'number') && typeof sub.classes_attended === 'number' && (
                <span className="text-[10px] text-slate-500 block font-normal">
                  {sub.classes_attended} / {sub.classes_held ?? (sub as any).classes_conducted} classes
                </span>
              )}
              {sub.attendance_percentage! < threshold && (
                <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[9px] font-semibold">
                  Warning: Below {threshold}% (Teacher may approve)
                </span>
              )}
            </div>
          ) : (
            <span className="text-slate-400 italic text-[11px] font-medium bg-slate-800/80 px-2 py-1 rounded border border-slate-700/60">
              Attendance Not Entered
            </span>
          )}
        </td>
        <td className="p-4 align-middle">
          {isApproved ? (
            <div className="space-y-1">
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold inline-flex items-center gap-1">
                <Check className="w-3 h-3 text-emerald-400" />
                Approved (Completed)
              </span>
              {sub.approved_at && (
                <p className="text-[10px] text-slate-500 font-mono">
                  {new Date(sub.approved_at).toLocaleString()}
                </p>
              )}
            </div>
          ) : isRejected ? (
            <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[10px] font-bold inline-flex items-center gap-1">
              <X className="w-3 h-3 text-rose-400" />
              Rejected
            </span>
          ) : isCorrectionRequired ? (
            <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/40 text-[10px] font-bold inline-flex items-center gap-1">
              <RotateCcw className="w-3 h-3 text-purple-400" />
              Correction Required
            </span>
          ) : isEntered ? (
            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-bold inline-flex items-center gap-1">
              <Clock className="w-3 h-3 text-amber-400" />
              Awaiting Approval
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700 text-[10px] font-bold inline-flex items-center gap-1">
              <Clock className="w-3 h-3 text-slate-400" />
              Waiting for Attendance
            </span>
          )}
        </td>
        <td className="p-4 text-right align-middle whitespace-nowrap">
          {isEditing ? (
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => handleSaveSubjectAttendance(sub)}
                disabled={!inlineCountsCheck?.valid}
                className={`p-1.5 rounded-lg shadow-sm transition ${
                  inlineCountsCheck?.valid
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                }`}
                title={
                  inlineCountsCheck?.valid
                    ? 'Save Attendance'
                    : inlineCountsCheck?.fullError || 'Enter valid attendance counts first.'
                }
              >
                <Save className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setEditingSubjectId(null)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white"
                title="Cancel"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-end gap-1.5">
              {isAssignedTeacher ? (
                mode === 'completed' || isApproved ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold">
                    <Lock className="w-3 h-3" />
                    Approved / Completed
                  </span>
                ) : mode === 'rejected' || isRejected ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[11px] font-bold">
                    <Lock className="w-3 h-3" />
                    Rejected (Awaiting Resubmission)
                  </span>
                ) : (
                  <>
                    {!sub.is_locked ? (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSubjectId(sub.id);
                          setEditClassesHeld(
                            sub.classes_held !== undefined
                              ? String(sub.classes_held)
                              : (sub as any).classes_conducted !== undefined
                              ? String((sub as any).classes_conducted)
                              : ''
                          );
                          setEditClassesAttended(sub.classes_attended !== undefined ? String(sub.classes_attended) : '');
                        }}
                        className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white hover:bg-indigo-600 transition"
                        title="Enter / Edit Attendance"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <span className="p-1.5 text-slate-500" title="Attendance locked after approval">
                        <Lock className="w-3.5 h-3.5" />
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDirectApproveSubject(sub)}
                      disabled={!isEntered || isApproved || processingSubjectId === sub.id}
                      title={
                        !isEntered
                          ? 'Approval blocked: Enter and save valid attendance first.'
                          : isApproved
                          ? 'Attendance already approved by subject teacher.'
                          : sub.attendance_percentage !== null && sub.attendance_percentage < threshold
                          ? `Below ${threshold}% warning — teacher decision is authoritative; click to approve without payment`
                          : 'Approve attendance directly for this subject'
                      }
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 ${
                        isEntered && !isApproved && processingSubjectId !== sub.id
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm'
                          : 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700'
                      }`}
                    >
                      <Check className="w-3 h-3" />
                      {processingSubjectId === sub.id ? 'Approving...' : 'Approve'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenSubjectDecision(sub, 'REJECT')}
                      disabled={!isEntered || isApproved || processingSubjectId === sub.id}
                      title={
                        !isEntered
                          ? 'Rejection blocked: Enter and save valid attendance first.'
                          : isApproved
                          ? 'Approved attendance is locked against ordinary changes.'
                          : 'Reject attendance for this subject'
                      }
                      className={`p-1.5 rounded-lg border transition ${
                        isEntered && !isApproved && processingSubjectId !== sub.id
                          ? 'text-rose-300 bg-rose-950/40 hover:bg-rose-900/60 border-rose-800/50'
                          : 'bg-slate-800 text-slate-500 cursor-not-allowed border-slate-700'
                      }`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenSubjectDecision(sub, 'CORRECTION_REQUIRED')}
                      disabled={!isEntered || isApproved || processingSubjectId === sub.id}
                      title={
                        !isEntered
                          ? 'Correction blocked: Enter and save valid attendance first.'
                          : isApproved
                          ? 'Approved attendance is locked against ordinary changes.'
                          : 'Request attendance correction'
                      }
                      className={`p-1.5 rounded-lg border transition ${
                        isEntered && !isApproved && processingSubjectId !== sub.id
                          ? 'text-purple-300 bg-purple-950/40 hover:bg-purple-900/60 border-purple-800/50'
                          : 'bg-slate-800 text-slate-500 cursor-not-allowed border-slate-700'
                      }`}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </>
                )
              ) : (
                <span className="text-[10px] text-slate-500 italic">
                  Assigned to {sub.faculty_name}
                </span>
              )}
            </div>
          )}
        </td>
      </tr>
    );
  };

  return (
    <div className={embeddedTeachingMode ? 'space-y-6 animate-in fade-in' : 'max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-8 animate-in fade-in'}>
      {/* Teaching Header & Navigation Tabs */}
      <div className={embeddedTeachingMode ? 'glass-panel rounded-3xl p-5 sm:p-6 border border-indigo-500/30 shadow-2xl relative overflow-hidden' : 'glass-panel rounded-3xl p-6 sm:p-8 border border-slate-700/70 shadow-2xl relative overflow-hidden'}>
        <div className="absolute top-0 left-8 right-8 h-px bg-gradient-to-r from-transparent via-indigo-400/50 to-transparent pointer-events-none" />
        <div className="absolute -top-16 right-0 w-96 h-96 bg-indigo-600/15 rounded-full blur-3xl pointer-events-none" />
        {!embeddedTeachingMode ? (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-600 via-blue-600 to-purple-600 flex items-center justify-center text-white text-2xl font-black shadow-xl shadow-indigo-500/25 border border-white/20 flex-shrink-0">
                <GraduationCap className="w-8 h-8" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl font-black text-white tracking-tight">{user.full_name}</h1>
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 text-xs font-bold">
                    Faculty Advisor
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-400 mt-1">
                  Department of {user.department} • Academic &amp; Payment Verification Authority
                </p>
                {assignedSubjects.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                      Assigned Subjects:
                    </span>
                    {assignedSubjects.map((sa) => (
                      <span
                        key={sa.id}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-500/15 text-indigo-200 border border-indigo-500/30 text-[11px] font-medium"
                      >
                        <BookOpen className="w-3 h-3 text-indigo-400" />
                        {sa.subject_name}
                        <span className="text-[10px] font-mono text-blue-300">
                          ({sa.department_name ? `${sa.department_name} • ` : ''}Sem {sa.semester})
                        </span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-300 block">
                Dashboard A — Independent Teaching Workspace
              </span>
              <h2 className="text-lg font-black text-white mt-0.5">
                Teaching / Subject Approval ({user.full_name})
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Manage only your own teaching subjects, attendance entries, and subject-wise student approvals independently from HOD Final Clearance.
              </p>
            </div>
            {assignedSubjects.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {assignedSubjects.map((sa) => (
                  <span
                    key={sa.id}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-500/15 text-indigo-200 border border-indigo-500/30 text-[11px] font-medium"
                  >
                    <BookOpen className="w-3 h-3 text-indigo-400" />
                    {sa.subject_name} (Sem {sa.semester})
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Navigation Tabs */}
        <div className={`flex flex-wrap items-center gap-2 ${embeddedTeachingMode ? 'mt-5 pt-4' : 'mt-8 pt-6'} border-t border-slate-800 relative z-10`}>
          <button
            type="button"
            onClick={() => setActiveTab('academic')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
              activeTab === 'academic'
                ? 'bg-indigo-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
            }`}
          >
            <GraduationCap className="w-4 h-4" />
            Academic Verification Queue ({requests.length})
          </button>

          {!embeddedTeachingMode && (
            <button
              type="button"
              onClick={() => setActiveTab('payments')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 relative ${
                activeTab === 'payments'
                  ? 'bg-purple-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
              }`}
            >
              <CreditCard className="w-4 h-4" />
              Payment Evidence Queue
              {pendingPayments.length > 0 && (
                <span className="ml-1 px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold animate-pulse">
                  {pendingPayments.length}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('attendance')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
              activeTab === 'attendance'
                ? 'bg-blue-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
            }`}
          >
            <Users className="w-4 h-4" />
            Assigned Students &amp; Attendance Records ({academicRecords.length})
            {allPendingSubjectTasks.length > 0 && (
              <span className="ml-1 px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold">
                {allPendingSubjectTasks.length} pending
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('teaching_subjects')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
              activeTab === 'teaching_subjects'
                ? 'bg-emerald-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            My Teaching Subjects ({assignedSubjects.length})
          </button>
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

      {/* Tab 1: Academic Verification Queue */}
      {activeTab === 'academic' && (
        <div className="space-y-6">
          {allPendingSubjectTasks.length > 0 && (
            <div className="p-4 rounded-2xl bg-amber-950/30 border border-amber-500/40 text-xs text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">
                    You have {allPendingSubjectTasks.length} pending subject attendance approval task{allPendingSubjectTasks.length > 1 ? 's' : ''}.
                  </p>
                  <p className="text-[11px] text-slate-300 mt-0.5">
                    Your approval status is tracked independently per assigned subject without marking the student&apos;s overall request approved until every required teacher approves.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('attendance')}
                className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition flex-shrink-0"
              >
                Open Pending Tasks ({allPendingSubjectTasks.length})
              </button>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by student name or ID..."
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <Filter className="w-4 h-4 text-slate-400" />
              {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => {
                const count =
                  st === 'all'
                    ? requests.length
                    : requests.filter((r) => {
                        const s = getMyStatusForRequest(r).toLowerCase();
                        return st === 'pending' ? s === 'pending' || s === 'correction_required' : s === st;
                      }).length;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition ${
                      statusFilter === st
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-slate-200 bg-slate-900 border border-slate-800'
                    }`}
                  >
                    {st === 'approved' ? 'Approved / Completed' : st} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="glass-panel rounded-3xl border border-slate-700/80 shadow-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/80 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
                  <tr>
                    <th className="p-4">Student</th>
                    <th className="p-4">Period</th>
                    <th className="p-4">My Subject Attendance</th>
                    <th className="p-4">My Subjects</th>
                    <th className="p-4">Eligibility</th>
                    <th className="p-4">My Approval Status</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {filteredRequests.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-500">
                        No clearance requests found matching filter criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredRequests.map((req) => {
                      const student = req.student || students.find((s) => s.id === req.student_id);
                      const acad = academicRecords.find(
                        (a) =>
                          a.student_id === req.student_id &&
                          a.academic_year === req.academic_year &&
                          a.semester === req.semester
                      );
                      const mySummary = independentStatuses[req.id];
                      const myReqSubjects = mySubjectRecords.filter((s) => s.request_id === req.id);
                      const myTotal = myReqSubjects.length > 0 ? myReqSubjects.length : (mySummary?.my_subjects_total || 0);
                      const myApprovedCount =
                        myReqSubjects.length > 0
                          ? myReqSubjects.filter((s) => s.approval_status === 'APPROVED').length
                          : (mySummary?.my_subjects_approved || 0);
                      const myRejectedCount = myReqSubjects.filter((s) => s.approval_status === 'REJECTED').length;
                      const myPendingSubjectNames = myReqSubjects
                        .filter((s) => s.approval_status !== 'APPROVED')
                        .map((s) => s.subject_name);
                      const myEnteredSubjects = myReqSubjects.filter(
                        (s) => s.status === 'ENTERED' && s.attendance_percentage !== null
                      );

                      let displayAttendancePct: number | null | undefined = acad?.attendance_percentage;
                      let hasAttendanceEntered =
                        acad?.attendance_percentage !== null &&
                        acad?.attendance_percentage !== undefined &&
                        acad?.attendance_status === 'ENTERED';

                      if (myReqSubjects.length > 0) {
                        hasAttendanceEntered = myEnteredSubjects.length === myReqSubjects.length;
                        if (hasAttendanceEntered) {
                          const myHeld = myEnteredSubjects.reduce(
                            (acc, s) => acc + (s.classes_held ?? (s as any).classes_conducted ?? 0),
                            0
                          );
                          const myAttended = myEnteredSubjects.reduce(
                            (acc, s) => acc + (s.classes_attended ?? 0),
                            0
                          );
                          displayAttendancePct =
                            myHeld > 0
                              ? Math.round((myAttended / myHeld) * 10000) / 100
                              : Math.round(
                                  (myEnteredSubjects.reduce((acc, s) => acc + (s.attendance_percentage || 0), 0) /
                                    myEnteredSubjects.length) *
                                    100
                                ) / 100;
                        } else {
                          displayAttendancePct = null;
                        }
                      }

                      const isEligible =
                        hasAttendanceEntered &&
                        displayAttendancePct !== null &&
                        displayAttendancePct !== undefined &&
                        displayAttendancePct >= threshold;
                      const isMySubjectsAllApproved = myTotal === 0 || myApprovedCount === myTotal;
                      const canApproveAcademic = hasAttendanceEntered && isMySubjectsAllApproved;
                      const myStatus = getMyStatusForRequest(req);

                      let approveTitle = 'Approve Academic Verification';
                      if (!hasAttendanceEntered) {
                        approveTitle = 'Approval blocked: Enter valid attendance for your assigned subjects first.';
                      } else if (!isMySubjectsAllApproved) {
                        approveTitle = `Approval blocked: Complete attendance approval for all ${myTotal} assigned subjects (${myApprovedCount}/${myTotal} approved).`;
                      } else if (!isEligible) {
                        approveTitle = `Approve Academic Verification (Warning: Attendance ${displayAttendancePct}% is below ${threshold}% threshold — teacher decision is authoritative)`;
                      }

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
                          <td className="p-4 font-mono font-bold">
                            {hasAttendanceEntered ? (
                              <>
                                <span className={isEligible ? 'text-emerald-400' : 'text-rose-400'}>
                                  {displayAttendancePct}%
                                </span>
                                <span className="text-[10px] text-slate-500 block">min {threshold}%</span>
                              </>
                            ) : myReqSubjects.length > 0 && myEnteredSubjects.length > 0 ? (
                              <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-bold">
                                {myEnteredSubjects.length}/{myReqSubjects.length} Entered
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700 text-[10px] font-bold">
                                Awaiting Entry
                              </span>
                            )}
                          </td>
                          <td className="p-4">
                            {myTotal > 0 ? (
                              <div className="space-y-1">
                                <p className="text-[11px] font-semibold text-slate-200">
                                  My Subjects: {myTotal}
                                </p>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border inline-flex items-center gap-1 ${
                                    isMySubjectsAllApproved
                                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                      : myRejectedCount > 0
                                      ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                                      : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                  }`}
                                >
                                  {isMySubjectsAllApproved ? (
                                    <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                                  ) : myRejectedCount > 0 ? (
                                    <XCircle className="w-3 h-3 text-rose-400" />
                                  ) : (
                                    <Clock className="w-3 h-3 text-amber-400" />
                                  )}
                                  Approved: {myApprovedCount}/{myTotal}
                                </span>
                                {myPendingSubjectNames.length > 0 && (
                                  <p className="text-[10px] text-slate-400 italic line-clamp-1">
                                    Pending: {myPendingSubjectNames.join(', ')}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-500 text-[10px]">—</span>
                            )}
                          </td>
                          <td className="p-4">
                            {hasAttendanceEntered ? (
                              isEligible ? (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold">
                                  ELIGIBLE (≥{threshold}%)
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-bold">
                                  WARNING (&lt;{threshold}%)
                                </span>
                              )
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700 text-[10px] font-bold">
                                PENDING ENTRY
                              </span>
                            )}
                          </td>
                          <td className="p-4">
                            {myStatus === 'APPROVED' ? (
                              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold inline-flex items-center gap-1">
                                <Check className="w-3 h-3 text-emerald-400" />
                                APPROVED / COMPLETED
                              </span>
                            ) : myStatus === 'REJECTED' ? (
                              <span className="px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[10px] font-bold inline-flex items-center gap-1">
                                <X className="w-3 h-3 text-rose-400" />
                                REJECTED
                              </span>
                            ) : myStatus === 'CORRECTION_REQUIRED' ? (
                              <span className="px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/40 text-[10px] font-bold inline-flex items-center gap-1">
                                <RotateCcw className="w-3 h-3 text-purple-400" />
                                CORRECTION REQUIRED
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-bold inline-flex items-center gap-1">
                                <Clock className="w-3 h-3 text-amber-400" />
                                {myTotal > 0 ? `PENDING (${myApprovedCount}/${myTotal})` : 'PENDING'}
                              </span>
                            )}
                            {myTotal > 0 && (
                              <p className="text-[10px] text-slate-400 mt-1">
                                Approved: {myApprovedCount}/{myTotal}
                              </p>
                            )}
                          </td>
                          <td className="p-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveTab('attendance');
                                  setSearchQuery(student?.student_id || student?.full_name || '');
                                }}
                                className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-950/60 hover:bg-indigo-900/80 text-indigo-300 border border-indigo-700/50 transition flex items-center gap-1"
                                title="Enter or update subject attendance"
                              >
                                <Percent className="w-3.5 h-3.5" />
                                Attendance
                              </button>

                              {myStatus === 'APPROVED' ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold">
                                  <Lock className="w-3 h-3" />
                                  APPROVED / COMPLETED
                                </span>
                              ) : myStatus === 'REJECTED' ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[11px] font-bold">
                                  <XCircle className="w-3 h-3" />
                                  Rejected (Awaiting Resubmission)
                                </span>
                              ) : myTotal > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveTab('attendance');
                                    setSearchQuery(student?.student_id || student?.full_name || '');
                                  }}
                                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40 transition flex items-center gap-1"
                                >
                                  <Clock className="w-3.5 h-3.5" />
                                  Review My Subjects ({myTotal - myApprovedCount} Pending)
                                </button>
                              ) : req.faculty_status?.toUpperCase() === 'APPROVED' ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold">
                                  <Lock className="w-3 h-3" />
                                  APPROVED / COMPLETED
                                </span>
                              ) : req.faculty_status?.toUpperCase() === 'REJECTED' || myStatus === 'REJECTED' ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[11px] font-bold">
                                  <XCircle className="w-3 h-3" />
                                  Rejected (Awaiting Resubmission)
                                </span>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleApproveAcademic(req)}
                                    disabled={!canApproveAcademic}
                                    title={approveTitle}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1 ${
                                      canApproveAcademic
                                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm'
                                        : 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700'
                                    }`}
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    Approve
                                  </button>

                                  {myStatus !== 'APPROVED' && (
                                    <button
                                      type="button"
                                      onClick={() => handleStartReject(req)}
                                      className="px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border border-rose-800/50 transition flex items-center gap-1"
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
        </div>
      )}

      {/* Tab 2: Payment Evidence Verification Queue */}
      {activeTab === 'payments' && (
        <div className="space-y-6">
          {commonQr && commonQr.is_active && commonQr.qr_image_url && (
            <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-900/80 border border-slate-700/70 w-fit">
              <img
                src={commonQr.qr_image_url}
                alt="Common Institutional QR"
                className="w-12 h-12 rounded-lg bg-white p-1 object-contain"
              />
              <div className="text-[11px]">
                <span className="text-[10px] font-bold uppercase text-emerald-400 block">Common QR (Read-Only)</span>
                <p className="font-bold text-slate-200">{commonQr.title}</p>
                <p className="font-mono text-blue-300">{commonQr.upi_id}</p>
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
                    <th className="p-4 text-right">Review Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {pendingPayments.length === 0 && reviewedPayments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-500">
                        No department attendance fine payment submissions recorded yet.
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
                              Review Evidence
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

      {/* Tab 3: Subject-Wise Attendance Management */}
      {activeTab === 'attendance' && (
        <div className="space-y-6">

          {/* Search Bar & Subject Filter for Subject Tasks */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by student name, USN, or subject..."
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>

              {uniqueSubjectFilterNames.length > 1 && (
                <select
                  value={subjectFilter}
                  onChange={(e) => setSubjectFilter(e.target.value)}
                  className="px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-indigo-500"
                >
                  <option value="ALL">All Assigned Subjects ({uniqueSubjectFilterNames.length})</option>
                  {uniqueSubjectFilterNames.map((subName) => (
                    <option key={subName} value={subName}>
                      {subName}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex items-center gap-2 text-[11px] font-mono flex-wrap">
              <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold">
                Pending: {allPendingSubjectTasks.length}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold">
                Completed: {allCompletedSubjectTasks.length}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30 font-bold">
                Rejected: {allRejectedSubjectTasks.length}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 font-bold">
                History: {teacherDecisions.length}
              </span>
            </div>
          </div>

          {/* Section 1A: Pending Subject Approval Tasks (Grouped by Subject) */}
          <div className="glass-panel rounded-3xl border border-slate-700/80 shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-800 bg-slate-900/60 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-bold text-slate-100">Pending Subject Approval Tasks (Grouped by Subject)</h3>
              </div>
              <span className="text-[11px] text-amber-300 font-mono font-bold">
                {pendingSubjectTasks.length} pending
              </span>
            </div>

            {renderGroupedSubjectTaskSection(
              pendingGroupedBySubject,
              'pending',
              searchQuery || subjectFilter !== 'ALL'
                ? 'No pending subject tasks match your filter.'
                : 'No pending subject approval tasks. Completed approvals are listed below.'
            )}
          </div>

          {/* Section 1B: Completed Subject Approvals (Grouped by Subject) */}
          <div className="glass-panel rounded-3xl border border-slate-700/80 shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-800 bg-slate-900/60 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-bold text-slate-100">Completed Subject Approvals (Grouped by Subject)</h3>
              </div>
              <span className="text-[11px] text-emerald-300 font-mono font-bold">
                {completedSubjectTasks.length} completed
              </span>
            </div>

            {renderGroupedSubjectTaskSection(
              completedGroupedBySubject,
              'completed',
              'No completed subject approvals yet.'
            )}
          </div>

          {/* Section 1C: Rejected Subject Tasks (Awaiting Resubmission / Payment) */}
          <div className="glass-panel rounded-3xl border border-slate-700/80 shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-800 bg-slate-900/60 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <XCircle className="w-4 h-4 text-rose-400" />
                <h3 className="text-sm font-bold text-slate-100">Rejected Subject Tasks (Awaiting Resubmission)</h3>
              </div>
              <span className="text-[11px] text-rose-300 font-mono font-bold">
                {rejectedSubjectTasks.length} rejected
              </span>
            </div>

            {renderGroupedSubjectTaskSection(
              rejectedGroupedBySubject,
              'rejected',
              'No rejected subject tasks.'
            )}
          </div>

          {/* Section 1D: My Approval History (Grouped by Subject) */}
          <div className="glass-panel rounded-3xl border border-slate-700/80 shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-800 bg-slate-900/60 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-indigo-400" />
                <h3 className="text-sm font-bold text-slate-100">My Subject Approval History (Grouped by Subject)</h3>
              </div>
              <span className="text-[11px] text-slate-400 font-mono">
                {filteredTeacherDecisions.length} recorded decision{filteredTeacherDecisions.length === 1 ? '' : 's'}
              </span>
            </div>

            {historyGroupedBySubject.length === 0 ? (
              <div className="p-8 text-center text-slate-500 text-xs">
                No approval history recorded yet for your account.
              </div>
            ) : (
              <div className="divide-y divide-slate-800">
                {historyGroupedBySubject.map((grp) => (
                  <div key={`hist-${grp.subjectName}-${grp.semester ?? 'all'}`}>
                    <div className="px-4 py-2.5 bg-slate-900/90 border-b border-slate-800/80 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <History className="w-3.5 h-3.5 text-indigo-400" />
                        <span className="text-xs font-bold text-slate-100">{grp.subjectName}</span>
                        {grp.semester && (
                          <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-mono text-blue-300">
                            Sem {grp.semester}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-mono text-slate-400">
                        {grp.items.length} record{grp.items.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-900/60 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
                          <tr>
                            <th className="p-4">Student &amp; Request ID</th>
                            <th className="p-4">Subject &amp; Faculty</th>
                            <th className="p-4">Decision &amp; Task Status</th>
                            <th className="p-4">Attendance Recorded</th>
                            <th className="p-4">Reason / Remarks</th>
                            <th className="p-4 text-right">Decided At</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800">
                          {grp.items.map((dec) => {
                            const parentReq = findParentRequest(dec.request_id);
                            const student = students.find((st) => st.id === parentReq?.student_id);
                            const liveSub = mySubjectRecords.find((sr) => sr.id === dec.subject_record_id);
                            const isApprove = dec.decision === 'APPROVE';
                            const isReject = dec.decision === 'REJECT';
                            const reasonLabel = dec.rejection_category
                              ? formatRejectionCategoryLabel(dec.rejection_category)
                              : null;

                            return (
                              <tr key={dec.id} className="hover:bg-slate-800/30 transition">
                                <td className="p-4">
                                  <p className="font-bold text-slate-200">
                                    {student?.full_name || parentReq?.student?.full_name || 'Student'}
                                  </p>
                                  <p className="font-mono text-slate-400 text-[11px]">
                                    USN: {student?.student_id || 'N/A'}
                                  </p>
                                  <p className="font-mono text-blue-300 text-[10px]">
                                    Req: {parentReq?.request_code || dec.request_id}
                                  </p>
                                </td>
                                <td className="p-4">
                                  <p className="font-semibold text-slate-200">{dec.subject_name}</p>
                                  <p className="text-[11px] text-indigo-400 mt-0.5">
                                    {dec.faculty_name || user.full_name}
                                  </p>
                                </td>
                                <td className="p-4">
                                  {isApprove ? (
                                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold">
                                      Approved
                                    </span>
                                  ) : isReject ? (
                                    <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[10px] font-bold">
                                      Rejected
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/40 text-[10px] font-bold">
                                      Correction Required
                                    </span>
                                  )}
                                  {liveSub && (
                                    <p className="text-[10px] text-slate-400 mt-1">
                                      Task Status:{' '}
                                      <span className="font-semibold text-slate-300">
                                        {liveSub.approval_status === 'APPROVED'
                                          ? 'Approved / Completed'
                                          : liveSub.approval_status === 'REJECTED'
                                          ? 'Rejected'
                                          : liveSub.approval_status === 'CORRECTION_REQUIRED'
                                          ? 'Correction Required'
                                          : 'Pending'}
                                      </span>
                                    </p>
                                  )}
                                </td>
                                <td className="p-4 font-mono text-slate-300">
                                  {typeof dec.attendance_percentage === 'number' ? `${dec.attendance_percentage}%` : '—'}
                                  {typeof dec.classes_attended === 'number' && typeof dec.classes_held === 'number' && (
                                    <span className="block text-[10px] text-slate-500">
                                      {dec.classes_attended} / {dec.classes_held} classes
                                    </span>
                                  )}
                                </td>
                                <td className="p-4 text-slate-400">
                                  {reasonLabel && (
                                    <span className="inline-block px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[10px] font-bold mr-1.5">
                                      {reasonLabel}
                                    </span>
                                  )}
                                  <span className="italic">{dec.remarks || '—'}</span>
                                </td>
                                <td className="p-4 text-right font-mono text-slate-400 text-[11px]">
                                  {new Date(dec.decided_at).toLocaleString()}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 2: Teacher-Scoped Student Attendance Standings */}
          <div className="glass-panel rounded-3xl border border-slate-700/80 shadow-2xl overflow-hidden mt-8">
            <div className="p-4 border-b border-slate-800 bg-slate-900/60 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-bold text-slate-100">My Subject Attendance Standings</h3>
              </div>
              <span className="text-[11px] text-slate-400 font-mono">
                Informational Threshold: {threshold}% (Below {threshold}% displays warning; teacher decision is authoritative)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/80 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
                  <tr>
                    <th className="p-4">Student</th>
                    <th className="p-4">Academic Period</th>
                    <th className="p-4">My Subject Attendance %</th>
                    <th className="p-4">My Assigned Subjects Summary</th>
                    <th className="p-4">Eligibility Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {academicRecords.map((rec) => {
                    const mySubsForRec = mySubjectRecords.filter(
                      (s) =>
                        s.student_id === rec.student_id &&
                        s.academic_year === rec.academic_year &&
                        s.semester === rec.semester
                    );
                    const myEnteredForRec = mySubsForRec.filter(
                      (s) => s.status === 'ENTERED' && s.attendance_percentage !== null
                    );
                    const myApprovedForRec = mySubsForRec.filter(
                      (s) => s.approval_status === 'APPROVED'
                    ).length;

                    let displayPct: number | null = rec.attendance_percentage;
                    let hasEntered = rec.attendance_percentage !== null && rec.attendance_status === 'ENTERED';
                    let summaryDetails = rec.calculation_details || 'Awaiting attendance entry for your assigned subjects.';

                    if (mySubsForRec.length > 0) {
                      hasEntered = myEnteredForRec.length === mySubsForRec.length;
                      const myHeld = myEnteredForRec.reduce(
                        (acc, s) => acc + (s.classes_held ?? (s as any).classes_conducted ?? 0),
                        0
                      );
                      const myAttended = myEnteredForRec.reduce(
                        (acc, s) => acc + (s.classes_attended ?? 0),
                        0
                      );
                      displayPct = hasEntered
                        ? myHeld > 0
                          ? Math.round((myAttended / myHeld) * 10000) / 100
                          : Math.round(
                              (myEnteredForRec.reduce((acc, s) => acc + (s.attendance_percentage || 0), 0) /
                                myEnteredForRec.length) *
                                100
                            ) / 100
                        : null;
                      summaryDetails = hasEntered
                        ? `My Subjects: ${myApprovedForRec}/${mySubsForRec.length} Approved (${myAttended} / ${myHeld} classes across ${mySubsForRec.length} assigned subject(s)).`
                        : `My Subjects: ${myEnteredForRec.length} of ${mySubsForRec.length} entered (${myApprovedForRec}/${mySubsForRec.length} approved).`;
                    }

                    const isEligible = hasEntered && displayPct !== null && displayPct >= threshold;

                    return (
                      <tr key={rec.id} className="hover:bg-slate-800/30 transition">
                        <td className="p-4">
                          <p className="font-bold text-slate-200">{rec.student_name}</p>
                          <p className="font-mono text-slate-400 text-[11px]">{rec.student_code}</p>
                        </td>
                        <td className="p-4 font-semibold text-slate-300">
                          Sem {rec.semester} ({rec.academic_year})
                        </td>
                        <td className="p-4 font-mono font-bold">
                          {hasEntered ? (
                            <span className={isEligible ? 'text-emerald-400 text-sm' : 'text-rose-400 text-sm'}>
                              {displayPct}%
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700 text-[10px] font-bold">
                              Awaiting Entry
                            </span>
                          )}
                        </td>
                        <td className="p-4 text-slate-400">
                          {summaryDetails}
                        </td>
                        <td className="p-4">
                          {hasEntered ? (
                            isEligible ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold">
                                ELIGIBLE (≥{threshold}%)
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-bold">
                                WARNING (&lt;{threshold}%)
                              </span>
                            )
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700 text-[10px] font-bold">
                              PENDING ENTRY
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: My Teaching Subjects (Catalog Self-Assignment) */}
      {activeTab === 'teaching_subjects' && (
        <MyTeachingSubjectsPanel
          user={user}
          assignedSubjects={assignedSubjects}
          onAssignmentsChanged={loadData}
          onNotify={setNotificationMsg}
        />
      )}

      {/* Rejection Modal for Academic Verification */}
      {rejectingRequest && (
        <RejectionModal
          isOpen={Boolean(rejectingRequest)}
          onClose={() => setRejectingRequest(null)}
          title="Reject Academic Verification"
          stageName="Faculty Academic Review"
          departmentName={rejectingRequest.department}
          departmentQr={departmentQr}
          isClearanceAuthority={false}
          onSubmit={handleRejectAcademic}
        />
      )}

      {/* Payment Evidence Modal */}
      {reviewingPayment && (
        <PaymentEvidenceModal
          isOpen={Boolean(reviewingPayment)}
          onClose={() => setReviewingPayment(null)}
          submission={reviewingPayment}
          facultyId={user.id}
          reviewerLabel="Department Attendance Payment Review"
          onSuccess={loadData}
          onSubmit={api.verifyPaymentEvidence}
        />
      )}

      {/* Section 35: Individual Subject Reject / Correction Modal (Normal approval processes directly without rejection fields) */}
      {decisionModalSub && (decisionType === 'REJECT' || decisionType === 'CORRECTION_REQUIRED') && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
          <div className="glass-panel w-full max-w-md rounded-3xl p-6 border border-slate-700 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                {decisionType === 'REJECT' ? (
                  <XCircle className="w-5 h-5 text-rose-400" />
                ) : (
                  <RotateCcw className="w-5 h-5 text-purple-400" />
                )}
                <h3 className="font-bold text-slate-100 text-sm">
                  {decisionType === 'REJECT' ? 'Reject Subject Attendance' : 'Request Attendance Correction'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDecisionModalSub(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {decisionModalError && (
              <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/50 text-rose-300 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0 text-rose-400" />
                <span>{decisionModalError}</span>
              </div>
            )}

            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-1 text-xs">
              <p className="text-slate-400">
                Subject: <span className="text-slate-200 font-bold">{decisionModalSub.subject_name}</span>
              </p>
              <p className="text-slate-400">
                Attendance:{' '}
                <span className="font-mono font-bold text-slate-100">
                  {decisionModalSub.attendance_percentage}%
                </span>{' '}
                ({decisionModalSub.classes_attended} / {decisionModalSub.classes_held ?? (decisionModalSub as any).classes_conducted} classes)
              </p>
              <p className="text-slate-400">
                Assigned Teacher: <span className="text-slate-200">{decisionModalSub.faculty_name}</span>
              </p>
            </div>

            {decisionType === 'REJECT' && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Rejection Reason *
                  </label>
                  <select
                    value={subjectRejectionCategory}
                    onChange={(e) => {
                      const val = e.target.value as RejectionCategoryType | '';
                      setSubjectRejectionCategory(val);
                      setDecisionModalError(null);
                      if (val !== 'other') {
                        setDecisionRemarks('');
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-rose-500"
                  >
                    <option value="" disabled>
                      -- Select Rejection Reason --
                    </option>
                    {REJECTION_REASON_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {subjectRejectionCategory === 'other' && (
                  <div>
                    <label className="block text-xs font-bold text-rose-300 mb-1">
                      Explanation * (Mandatory for "Other")
                    </label>
                    <textarea
                      rows={3}
                      value={decisionRemarks}
                      onChange={(e) => {
                        setDecisionRemarks(e.target.value);
                        setDecisionModalError(null);
                      }}
                      placeholder="Enter mandatory explanation for rejection..."
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-rose-500/60 text-slate-100 text-xs focus:outline-none focus:border-rose-400"
                    />
                  </div>
                )}

                {subjectRejectionCategory === 'attendance_shortage' && (() => {
                  const activeCommonImg = commonQr && commonQr.is_active && commonQr.qr_image_url?.trim() ? commonQr.qr_image_url : '';
                  const effectiveImg = activeCommonImg || departmentQr?.qr_image_url || '';
                  const ready = Boolean(departmentQr && departmentQr.is_active && effectiveImg.trim());
                  const qrIsDemo = Boolean(
                    !activeCommonImg &&
                      departmentQr &&
                      (departmentQr.is_demo || departmentQr.upi_id?.toLowerCase().endsWith('@test.invalid'))
                  );
                  return (
                    <div
                      className={`p-3 rounded-xl border text-xs ${
                        ready
                          ? 'bg-amber-950/30 border-amber-500/40 text-amber-200'
                          : 'bg-rose-950/30 border-rose-500/40 text-rose-200'
                      }`}
                    >
                      <p className="font-bold flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5" />
                        {departmentQr?.department_name || user.department} Payment Workflow
                      </p>
                      {ready ? (
                        <p className="text-[11px] mt-1">
                          Student will be prompted with the active institutional QR ({activeCommonImg ? commonQr!.upi_id : departmentQr?.upi_id}) to upload a payment screenshot and UTR reference.
                          {qrIsDemo && ' (TEST QR – NOT VALID FOR PAYMENT)'}
                        </p>
                      ) : (
                        <p className="text-[11px] mt-1">
                          Ensure HOD uploaded the common payment QR (or Admin/HOD uploaded and enabled the department QR).
                        </p>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}

            {decisionType === 'CORRECTION_REQUIRED' && (
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Explanation / Instructions (Mandatory)
                </label>
                <textarea
                  rows={3}
                  value={decisionRemarks}
                  onChange={(e) => {
                    setDecisionRemarks(e.target.value);
                    setDecisionModalError(null);
                  }}
                  placeholder="e.g. Please re-verify lab attendance records for week 4."
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                disabled={isSubmittingDecision}
                onClick={() => setDecisionModalSub(null)}
                className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-400 hover:text-white text-xs font-semibold disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmSubjectDecision}
                disabled={
                  isSubmittingDecision ||
                  (decisionType === 'REJECT'
                    ? !subjectRejectionCategory || (subjectRejectionCategory === 'other' && !decisionRemarks.trim())
                    : !decisionRemarks.trim())
                }
                className={`px-4 py-1.5 rounded-xl text-white text-xs font-bold shadow-md transition ${
                  isSubmittingDecision ||
                  (decisionType === 'REJECT'
                    ? !subjectRejectionCategory || (subjectRejectionCategory === 'other' && !decisionRemarks.trim())
                    : !decisionRemarks.trim())
                    ? 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                    : decisionType === 'REJECT'
                    ? 'bg-rose-600 hover:bg-rose-500'
                    : 'bg-purple-600 hover:bg-purple-500'
                }`}
              >
                {isSubmittingDecision
                  ? decisionType === 'REJECT'
                    ? 'Submitting Rejection...'
                    : 'Submitting...'
                  : decisionType === 'REJECT'
                  ? 'Confirm Rejection'
                  : 'Request Correction'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
