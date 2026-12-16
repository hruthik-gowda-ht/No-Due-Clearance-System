// ==============================================================================
// COLLEGE NO-DUE CLEARANCE MANAGEMENT SYSTEM
// Admin Dashboard (Sections 5.4, 7.2, 12 & 16)
// Account provisioning, attendance threshold, payment QRs & system audit logs
// ==============================================================================

import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';
import { evaluatePasswordPolicy } from '../utils/passwordPolicy';
import { PasswordRequirements, PasswordInput } from '../components/PasswordRequirements';
import { TeacherSubjectAssignmentsEditor } from '../components/TeacherSubjectAssignmentsEditor';
import { TeacherAcademicAssignmentPanel } from '../components/TeacherAcademicAssignmentPanel';
import {
  UserProfile,
  PaymentQrConfig,
  AuditLog,
  AuditCategoryType,
  AUDIT_ACTIVITY_CATEGORIES,
  getAuditActivityCategory,
  formatAuditActionLabel,
  SystemSetting,
  Department,
  UserRole,
  NoDueRequest,
  TeacherSubjectInput,
} from '../types/database';
import {
  ShieldAlert,
  Users,
  Settings,
  QrCode,
  FileSpreadsheet,
  Search,
  CheckCircle2,
  XCircle,
  Save,
  Plus,
  Edit2,
  Sliders,
  Percent,
  Activity,
  UserX,
  UserCheck,
  Building,
  UserPlus,
  ShieldCheck,
  GraduationCap,
  Clock,
  AlertTriangle,
  Database,
  Trash2,
  RefreshCw,
  KeyRound,
  Lock,
  Upload,
  CreditCard,
  Eye,
  Filter,
  Calendar,
  Layers,
} from 'lucide-react';

export const AdminDashboard: React.FC = () => {
  const { user } = useAuth();

  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [paymentQrs, setPaymentQrs] = useState<PaymentQrConfig[]>([]);
  const [commonQr, setCommonQr] = useState<PaymentQrConfig | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditRoleFilter, setAuditRoleFilter] = useState<string>('all');
  const [auditCategoryFilter, setAuditCategoryFilter] = useState<string>('all');
  const [auditDeptFilter, setAuditDeptFilter] = useState<string>('all');
  const [auditDateFrom, setAuditDateFrom] = useState<string>('');
  const [auditDateTo, setAuditDateTo] = useState<string>('');
  const [inspectingAuditLog, setInspectingAuditLog] = useState<AuditLog | null>(null);
  const [requests, setRequests] = useState<NoDueRequest[]>([]);
  const [threshold, setThreshold] = useState<number>(85);
  const [condonationAllowed, setCondonationAllowed] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState(true);
  const [dbError, setDbError] = useState<string | null>(null);

  // Active Tab: users, verifications, teacher-assignments, requests, departments, provisioning, settings, qrs, audits
  const [activeTab, setActiveTab] = useState<'users' | 'verifications' | 'teacher-assignments' | 'requests' | 'departments' | 'provisioning' | 'settings' | 'qrs' | 'audits'>('users');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | UserRole>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [assigningFacultyMap, setAssigningFacultyMap] = useState<Record<string, string>>({});

  // Staff Verification and Responsibility Management state (Section 28.E)
  const [verifyingStaff, setVerifyingStaff] = useState<UserProfile | null>(null);
  const [rejectingStaff, setRejectingStaff] = useState<UserProfile | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [editingStaffResp, setEditingStaffResp] = useState<UserProfile | null>(null);
  const [editDeptId, setEditDeptId] = useState('');
  const [editDesignation, setEditDesignation] = useState('');
  const [editResponsibilities, setEditResponsibilities] = useState<string[]>([]);
  const [editSubjectAssignments, setEditSubjectAssignments] = useState<TeacherSubjectInput[]>([]);
  const [editSemester, setEditSemester] = useState<number>(5);

  // Department state
  const [newDeptCode, setNewDeptCode] = useState('');
  const [newDeptName, setNewDeptName] = useState('');
  const [isAddingDept, setIsAddingDept] = useState(false);

  // Provisioning state
  const [provName, setProvName] = useState('');
  const [provUsn, setProvUsn] = useState('');
  const [provDeptId, setProvDeptId] = useState('');
  const [provSem, setProvSem] = useState<number>(5);
  const [provAttendance, setProvAttendance] = useState<number>(88.0);
  const [provFacultyId, setProvFacultyId] = useState('');
  const [isProvisioning, setIsProvisioning] = useState(false);

  // Staff Provisioning state
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffRole, setStaffRole] = useState<UserRole>('faculty');
  const [staffDesignation, setStaffDesignation] = useState('');
  const [staffDeptId, setStaffDeptId] = useState('');
  const [staffSubjectAssignments, setStaffSubjectAssignments] = useState<TeacherSubjectInput[]>([]);
  const [staffSemesterInput, setStaffSemesterInput] = useState<number>(5);
  const [staffPassword, setStaffPassword] = useState('');
  const [isProvisioningStaff, setIsProvisioningStaff] = useState(false);

  // Editing QR state
  const [editingQr, setEditingQr] = useState<Partial<PaymentQrConfig> | null>(null);

  // Notification
  const [notificationMsg, setNotificationMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Admin Password Reset Modal state
  const [resettingUser, setResettingUser] = useState<UserProfile | null>(null);
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [resetRequireChange, setResetRequireChange] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const staffPasswordEval = evaluatePasswordPolicy(staffPassword);
  const resetPasswordEval = evaluatePasswordPolicy(resetNewPassword);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setIsLoading(true);
      setDbError(null);
      const data = await api.getAdminDashboardData();
      setProfiles(data.profiles || []);
      setDepartments(data.departments || []);
      setPaymentQrs(data.paymentQrs || []);
      setCommonQr((data as any).commonQr || null);
      setAuditLogs(data.auditLogs || []);
      setRequests((data as any).requests || []);

      if (data.departments && data.departments.length > 0 && !provDeptId) {
        setProvDeptId(data.departments[0].id);
      }
      const facs = (data.profiles || []).filter((p) => p.role === 'faculty' && p.is_active);
      if (facs.length > 0 && !provFacultyId) {
        setProvFacultyId(facs[0].id);
      }

      const [thresh, condonation] = await Promise.all([
        api.getAttendanceThreshold(),
        api.getCondonationRule(),
      ]);
      setThreshold(thresh);
      setCondonationAllowed(condonation);
    } catch (err: any) {
      console.error('Failed to load admin data:', err);
      setDbError(err.message || 'Database unavailable. Failed to fetch institutional records.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleAssignFaculty = async (requestId: string, facultyId: string) => {
    if (!user || !facultyId) return;
    try {
      await api.assignFacultyToRequest(requestId, facultyId, user.id);
      setNotificationMsg({
        type: 'success',
        text: 'Faculty advisor assigned to clearance request successfully.',
      });
      await loadData();
    } catch (err: any) {
      setNotificationMsg({ type: 'error', text: err.message || 'Failed to assign faculty member.' });
    }
  };

  const handleToggleUserActive = async (targetUser: UserProfile) => {
    if (!user) return;
    try {
      const updatedStatus = !targetUser.is_active;
      await api.toggleUserActive(targetUser.id, updatedStatus, user.id);
      setNotificationMsg({
        type: 'success',
        text: `Account for ${targetUser.full_name} has been ${updatedStatus ? 'activated' : 'deactivated'}.`,
      });
      await loadData();
    } catch (err: any) {
      setNotificationMsg({ type: 'error', text: err.message || 'Action failed.' });
    }
  };

  const handleAddDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newDeptCode.trim() || !newDeptName.trim()) {
      setNotificationMsg({ type: 'error', text: 'Department code and name are required.' });
      return;
    }
    try {
      setIsAddingDept(true);
      await api.addDepartment(newDeptCode.trim(), newDeptName.trim(), user.id);
      setNewDeptCode('');
      setNewDeptName('');
      setNotificationMsg({ type: 'success', text: `Department ${newDeptCode.toUpperCase()} created successfully.` });
      await loadData();
    } catch (err: any) {
      setNotificationMsg({ type: 'error', text: err.message || 'Failed to add department.' });
    } finally {
      setIsAddingDept(false);
    }
  };

  const handleToggleDepartment = async (dept: Department) => {
    if (!user) return;
    try {
      await api.toggleDepartment(dept.id, user.id);
      setNotificationMsg({
        type: 'success',
        text: `Department ${dept.code} is now ${!dept.is_active ? 'active' : 'inactive'}.`,
      });
      await loadData();
    } catch (err: any) {
      setNotificationMsg({ type: 'error', text: err.message || 'Failed to toggle department.' });
    }
  };

  const handleProvisionStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !provName.trim() || !provUsn.trim() || !provDeptId || !provFacultyId) {
      setNotificationMsg({ type: 'error', text: 'All student provisioning fields are required.' });
      return;
    }
    try {
      setIsProvisioning(true);
      await api.provisionStudent(
        {
          fullName: provName.trim(),
          studentId: provUsn.trim().toUpperCase(),
          departmentId: provDeptId,
          semester: provSem,
          initialAttendance: provAttendance,
          facultyId: provFacultyId,
        },
        user.id
      );
      setProvName('');
      setProvUsn('');
      setNotificationMsg({
        type: 'success',
        text: `Student ${provUsn.toUpperCase()} provisioned into registry successfully.`,
      });
      await loadData();
    } catch (err: any) {
      setNotificationMsg({ type: 'error', text: err.message || 'Failed to provision student.' });
    } finally {
      setIsProvisioning(false);
    }
  };

  const handleProvisionStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!staffName.trim() || !staffEmail.trim()) {
      setNotificationMsg({ type: 'error', text: 'Staff name and email are required.' });
      return;
    }
    if (!staffPasswordEval.isValid) {
      setNotificationMsg({
        type: 'error',
        text: staffPasswordEval.errorMessage || 'Initial staff password does not satisfy security requirements.',
      });
      return;
    }
    if (
      (staffRole === 'faculty' || staffRole === 'lab_staff' || staffRole === 'hod') &&
      !staffDeptId
    ) {
      setNotificationMsg({
        type: 'error',
        text: 'Please select an academic department for Faculty, Laboratory Staff, or HOD.',
      });
      return;
    }
    try {
      setIsProvisioningStaff(true);
      const parsedSubjects = Array.from(
        new Set(staffSubjectAssignments.map((a) => a.subject_name.trim()).filter(Boolean))
      );
      await api.provisionStaff(
        {
          fullName: staffName.trim(),
          email: staffEmail.trim(),
          role: staffRole,
          departmentId:
            staffRole === 'library_staff' || staffRole === 'accounts_staff'
              ? undefined
              : staffDeptId || undefined,
          designation: staffDesignation.trim() || undefined,
          password: staffPassword,
          subjects: staffRole === 'faculty' ? parsedSubjects : undefined,
          semester: staffRole === 'faculty' ? (staffSubjectAssignments[0]?.semester || staffSemesterInput) : undefined,
          subjectAssignments: staffRole === 'faculty' ? staffSubjectAssignments : undefined,
        },
        user.id
      );
      setStaffName('');
      setStaffEmail('');
      setStaffDesignation('');
      setStaffSubjectAssignments([]);
      setStaffPassword('');
      setNotificationMsg({
        type: 'success',
        text: `Staff account provisioned successfully for ${staffName} with role "${staffRole}".`,
      });
      await loadData();
    } catch (err: any) {
      setNotificationMsg({ type: 'error', text: err.message || 'Failed to provision staff account.' });
    } finally {
      setIsProvisioningStaff(false);
    }
  };

  const handleResetUserPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !resettingUser) return;
    setResetError(null);

    if (!resetPasswordEval.isValid) {
      setResetError(resetPasswordEval.errorMessage || 'Password does not satisfy security requirements.');
      return;
    }
    if (resetNewPassword !== resetConfirmPassword) {
      setResetError('Passwords do not match. Please re-enter.');
      return;
    }

    try {
      setIsResettingPassword(true);
      await api.resetUserPassword({
        targetUserId: resettingUser.id,
        newPassword: resetNewPassword,
        performedByAdminId: user.id,
        requirePasswordChange: resetRequireChange,
      });
      const targetName = resettingUser.full_name;
      setResettingUser(null);
      setResetNewPassword('');
      setResetConfirmPassword('');
      setResetRequireChange(false);
      setNotificationMsg({
        type: 'success',
        text: `Password reset successfully for ${targetName}.`,
      });
      await loadData();
    } catch (err: any) {
      setResetError(err.message || 'Failed to reset user password.');
    } finally {
      setIsResettingPassword(false);
    }
  };

  // Staff Verification Actions (Section 28.E)
  const handleVerifyStaff = async (staffId: string, role?: UserRole, designation?: string, responsibilities?: string[]) => {
    if (!user) return;
    try {
      await api.verifyStaffRole({
        staffId,
        role,
        designation,
        responsibilities,
        adminId: user.id,
      });
      setNotificationMsg({
        type: 'success',
        text: 'Staff account and role verified and authorized successfully.',
      });
      setVerifyingStaff(null);
      await loadData();
    } catch (err: any) {
      setNotificationMsg({ type: 'error', text: err.message || 'Failed to verify staff account.' });
    }
  };

  const handleRejectStaff = async (staffId: string) => {
    if (!user || !rejectionReason.trim()) {
      setNotificationMsg({ type: 'error', text: 'Please provide a clear administrative explanation for rejection.' });
      return;
    }
    try {
      await api.rejectStaffVerification({
        staffId,
        reason: rejectionReason.trim(),
        adminId: user.id,
      });
      setNotificationMsg({
        type: 'success',
        text: 'Staff verification rejected with institutional audit record created.',
      });
      setRejectingStaff(null);
      setRejectionReason('');
      await loadData();
    } catch (err: any) {
      setNotificationMsg({ type: 'error', text: err.message || 'Failed to reject staff verification.' });
    }
  };

  const openEditStaffResp = async (staff: UserProfile) => {
    setEditingStaffResp(staff);
    setEditDeptId(staff.department_id || '');
    setEditDesignation(staff.designation || '');
    setEditResponsibilities(staff.responsibilities || []);
    setEditSemester(staff.semester || 5);
    try {
      const assigned = await api.getTeacherAssignedSubjects(staff.id);
      if (assigned.length > 0) {
        setEditSubjectAssignments(
          assigned.map((a) => ({
            subject_id: a.subject_id,
            subject_code: a.subject_code,
            subject_name: a.subject_name,
            semester: a.semester,
            academic_year: a.academic_year,
          }))
        );
      } else if (staff.subject_assignments && staff.subject_assignments.length > 0) {
        setEditSubjectAssignments(staff.subject_assignments);
      } else if (staff.subjects && staff.subjects.length > 0) {
        setEditSubjectAssignments(
          staff.subjects.map((sub) => ({
            subject_name: sub,
            semester: staff.semester || 5,
            academic_year: staff.academic_year || '2026-2027',
          }))
        );
      } else {
        setEditSubjectAssignments([]);
      }
    } catch {
      setEditSubjectAssignments(staff.subject_assignments || []);
    }
  };

  const handleSaveStaffResponsibilities = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !editingStaffResp) return;
    try {
      const subjectList = Array.from(
        new Set(editSubjectAssignments.map((a) => a.subject_name.trim()).filter(Boolean))
      );
      await api.updateStaffResponsibilities({
        staffId: editingStaffResp.id,
        departmentId: editDeptId,
        designation: editDesignation,
        responsibilities: editResponsibilities,
        subjects: subjectList,
        semester: editingStaffResp.role === 'faculty' ? (editSubjectAssignments[0]?.semester || editSemester) : undefined,
        subjectAssignments: editingStaffResp.role === 'faculty' ? editSubjectAssignments : undefined,
        adminId: user.id,
      });
      setNotificationMsg({
        type: 'success',
        text: `Institutional responsibilities updated for ${editingStaffResp.full_name}.`,
      });
      setEditingStaffResp(null);
      await loadData();
    } catch (err: any) {
      setNotificationMsg({ type: 'error', text: err.message || 'Failed to update responsibilities.' });
    }
  };

  const handleCleanupDatabase = async () => {
    if (!user) return;
    try {
      const res = await api.cleanupDatabaseDemoData(user.id);
      setNotificationMsg({
        type: 'success',
        text: `Database cleanup complete: ${res.purgedAccounts} fictional demo accounts purged. Real accounts preserved: ${res.genuineProfilesCount} total (${res.genuineFacultyCount} verified faculty).`,
      });
      await loadData();
    } catch (err: any) {
      setNotificationMsg({ type: 'error', text: err.message || 'Database cleanup failed.' });
    }
  };

  const handleSaveThreshold = async () => {
    if (!user) return;
    try {
      await api.updateAttendanceThreshold(threshold, user.id);
      setNotificationMsg({
        type: 'success',
        text: `Attendance threshold updated to ${threshold}%. All student eligibility recalculated.`,
      });
      await loadData();
    } catch (err: any) {
      setNotificationMsg({ type: 'error', text: err.message || 'Failed to update threshold.' });
    }
  };

  const handleToggleCondonation = async () => {
    if (!user) return;
    try {
      const next = !condonationAllowed;
      await api.updateCondonationRule(next, user.id);
      setCondonationAllowed(next);
      setNotificationMsg({
        type: 'success',
        text: next
          ? 'Institutional attendance condonation rule enabled: faculty may explicitly approve eligible condoned requests after verified fine payment.'
          : 'Institutional attendance condonation rule disabled: payment alone cannot bypass the minimum attendance threshold.',
      });
      await loadData();
    } catch (err: any) {
      setNotificationMsg({ type: 'error', text: err.message || 'Failed to update condonation rule.' });
    }
  };

  const handleQrImageFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingQr) return;
    const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'];
    if (!validTypes.includes(file.type)) {
      setNotificationMsg({ type: 'error', text: 'Please upload a valid QR image (PNG, JPEG, WebP, or SVG).' });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setNotificationMsg({ type: 'error', text: 'QR image file must be 5MB or smaller.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setEditingQr((prev) => (prev ? { ...prev, qr_image_url: reader.result as string } : prev));
    };
    reader.readAsDataURL(file);
  };

  const handleToggleQrActive = async (qr: PaymentQrConfig) => {
    if (!user) return;
    try {
      await api.togglePaymentQrActive(qr.id, !qr.is_active, user.id);
      setNotificationMsg({
        type: 'success',
        text: `Payment option "${qr.department_name || qr.title}" is now ${!qr.is_active ? 'ENABLED' : 'DISABLED'}.`,
      });
      await loadData();
    } catch (err: any) {
      setNotificationMsg({ type: 'error', text: err.message || 'Failed to toggle QR status.' });
    }
  };

  const handleSaveQr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !editingQr || !editingQr.authority || !editingQr.title || !editingQr.upi_id) {
      setNotificationMsg({ type: 'error', text: 'Please fill in all required QR fields.' });
      return;
    }
    if ((editingQr.authority === 'department' || editingQr.authority === 'academic') && !editingQr.department_id) {
      setNotificationMsg({ type: 'error', text: 'Please select an institutional department.' });
      return;
    }
    const rawAmount = editingQr.payment_amount ?? editingQr.default_amount;
    if (
      (editingQr.authority === 'department' || editingQr.authority === 'academic') &&
      (rawAmount === undefined || Number(rawAmount) <= 0)
    ) {
      setNotificationMsg({ type: 'error', text: 'Please configure a positive payment amount for this department.' });
      return;
    }
    const hasCommonActiveQr = Boolean(commonQr && commonQr.is_active && commonQr.qr_image_url?.trim());
    if (
      editingQr.is_active !== false &&
      (!editingQr.qr_image_url || !editingQr.qr_image_url.trim()) &&
      !hasCommonActiveQr
    ) {
      setNotificationMsg({
        type: 'error',
        text: 'Please upload a QR code image (or wait for HOD to configure the active Common Institutional Payment QR).',
      });
      return;
    }

    try {
      await api.savePaymentQr(
        {
          id: editingQr.id,
          authority: editingQr.authority,
          department_id: editingQr.department_id,
          department_name: editingQr.department_name,
          title: editingQr.title,
          upi_id: editingQr.upi_id,
          account_details: editingQr.account_details || '',
          qr_image_url: editingQr.qr_image_url || '',
          payment_amount: rawAmount !== undefined && rawAmount !== null ? Number(rawAmount) : undefined,
          instructions: editingQr.instructions || '',
          is_active: editingQr.is_active ?? true,
        },
        user.id
      );

      setEditingQr(null);
      setNotificationMsg({ type: 'success', text: 'Department / Authority Payment QR configuration saved successfully.' });
      await loadData();
    } catch (err: any) {
      setNotificationMsg({ type: 'error', text: err.message || 'Failed to save QR configuration.' });
    }
  };

  if (!user || user.role !== 'admin') {
    return (
      <div className="max-w-4xl mx-auto py-12 px-4 text-center">
        <p className="text-slate-400">Restricted Area: System Administrator access required.</p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-8 animate-in fade-in">
      {/* Admin Header */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 border border-slate-700/70 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 left-8 right-8 h-px bg-gradient-to-r from-transparent via-rose-400/50 to-transparent pointer-events-none" />
        <div className="absolute -top-16 right-0 w-96 h-96 bg-rose-600/12 rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-rose-600 via-orange-600 to-amber-600 flex items-center justify-center text-white text-2xl font-black shadow-xl shadow-rose-500/25 border border-white/20 flex-shrink-0">
              <ShieldAlert className="w-8 h-8" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-black text-white tracking-tight">{user.full_name}</h1>
                <span className="px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30 text-xs font-bold uppercase">
                  System Administrator
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-400 mt-1">
                Central Operations, User Provisioning, System Policies & Comprehensive Audit Logs
              </p>
            </div>
          </div>
        </div>

        {/* Tab Controls */}
        <div className="flex items-center gap-2 mt-8 pt-6 border-t border-slate-800 flex-wrap">
          {/* Pending Staff Verifications Tab */}
          {(() => {
            const pendingStaffCount = profiles.filter(
              (p) => p.role !== 'student' && p.role !== 'admin' && p.verification_status === 'PENDING'
            ).length;
            return (
              <button
                type="button"
                id="tab-admin-verifications"
                onClick={() => setActiveTab('verifications')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
                  activeTab === 'verifications'
                    ? 'bg-rose-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
                }`}
              >
                <ShieldCheck className="w-4 h-4 text-amber-400" />
                <span>Staff Verifications</span>
                {pendingStaffCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 font-black text-[10px] animate-pulse">
                    {pendingStaffCount}
                  </span>
                )}
              </button>
            );
          })()}

          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
              activeTab === 'users'
                ? 'bg-rose-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
            }`}
          >
            <Users className="w-4 h-4" />
            User Accounts ({profiles.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
              activeTab === 'requests'
                ? 'bg-rose-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            Clearance Requests & Assignments ({requests.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('departments')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
              activeTab === 'departments'
                ? 'bg-rose-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
            }`}
          >
            <Building className="w-4 h-4" />
            Managed Departments ({departments.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('teacher-assignments')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
              activeTab === 'teacher-assignments'
                ? 'bg-rose-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
            }`}
          >
            <Layers className="w-4 h-4" />
            Teacher Subject &amp; Academic Assignment
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('provisioning')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
              activeTab === 'provisioning'
                ? 'bg-rose-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            Account Provisioning
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
              activeTab === 'settings'
                ? 'bg-rose-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
            }`}
          >
            <Sliders className="w-4 h-4" />
            Attendance Threshold Settings
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('qrs')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
              activeTab === 'qrs'
                ? 'bg-rose-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
            }`}
          >
            <QrCode className="w-4 h-4" />
            Payment QR Configurations ({paymentQrs.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('audits')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
              activeTab === 'audits'
                ? 'bg-rose-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
            }`}
          >
            <Activity className="w-4 h-4" />
            System Audit Trail ({auditLogs.length})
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
              <ShieldAlert className="w-4 h-4 text-rose-400" />
            )}
            <span>{notificationMsg.text}</span>
          </div>
          <button onClick={() => setNotificationMsg(null)} className="text-slate-400 hover:text-white">
            ✕
          </button>
        </div>
      )}

      {dbError && (
        <div className="p-4 rounded-2xl bg-rose-950/50 border border-rose-500/60 text-rose-300 text-xs flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 flex-shrink-0 mt-0.5 text-rose-400" />
          <div>
            <p className="font-bold">Database Error</p>
            <p className="mt-0.5">{dbError}</p>
          </div>
        </div>
      )}

      {/* Tab: Staff Role Requests & Institutional Verification (Section 28.E) */}
      {activeTab === 'verifications' && (() => {
        const pendingStaff = profiles.filter(
          (p) => p.role !== 'student' && p.role !== 'admin' && p.verification_status === 'PENDING'
        );
        const verifiedStaff = profiles.filter(
          (p) => p.role !== 'student' && p.role !== 'admin' && p.verification_status === 'VERIFIED'
        );
        const rejectedStaff = profiles.filter(
          (p) => p.role !== 'student' && p.role !== 'admin' && p.verification_status === 'REJECTED'
        );

        return (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-slate-100 flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-indigo-400" />
                  Staff Role Requests & Institutional Verification
                </h3>
                <p className="text-xs text-slate-400">
                  Section 28.E: Authorize self-registered institutional staff accounts and configure official responsibilities
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="px-3 py-1 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 font-bold">
                  {pendingStaff.length} Pending
                </span>
                <span className="px-3 py-1 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-bold">
                  {verifiedStaff.length} Verified
                </span>
                {rejectedStaff.length > 0 && (
                  <span className="px-3 py-1 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 font-bold">
                    {rejectedStaff.length} Rejected
                  </span>
                )}
              </div>
            </div>

            {/* Pending Requests Section */}
            {pendingStaff.length === 0 ? (
              <div className="glass-panel rounded-3xl p-12 text-center border border-slate-700/80 shadow-2xl">
                <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto mb-3" />
                <h4 className="text-base font-bold text-slate-200">No Pending Staff Verification Requests</h4>
                <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                  All registered institutional staff accounts have been reviewed and authorized. Any newly registered staff will appear here immediately for identity and scope verification.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center gap-2">
                  <Clock className="w-4 h-4 animate-spin" />
                  Pending Administrative Authorization ({pendingStaff.length})
                </h4>

                <div className="grid grid-cols-1 gap-4">
                  {pendingStaff.map((staff) => (
                    <div
                      key={staff.id}
                      className="glass-panel rounded-3xl p-6 border border-amber-500/30 bg-amber-950/10 shadow-xl space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 flex items-center justify-center font-black text-sm">
                            {staff.full_name.substring(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h5 className="font-bold text-slate-100 text-sm">{staff.full_name}</h5>
                              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-bold">
                                Pending Verification
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400">
                              Staff ID: <span className="font-mono text-blue-400 font-bold">{staff.staff_id}</span> • {staff.email}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleVerifyStaff(staff.id, staff.requested_role || staff.role, staff.designation, staff.responsibilities)}
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md transition flex items-center gap-1.5"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approve & Authorize Role
                          </button>
                          <button
                            type="button"
                            onClick={() => { setRejectingStaff(staff); setRejectionReason(''); }}
                            className="px-3.5 py-2 rounded-xl bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 font-semibold text-xs border border-rose-800/50 transition flex items-center gap-1.5"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Reject
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                          <span className="text-slate-400 block mb-0.5">Requested Role:</span>
                          <span className="font-bold text-indigo-300 uppercase">{staff.role.replace(/_/g, ' ')}</span>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                          <span className="text-slate-400 block mb-0.5">Department:</span>
                          <span className="font-semibold text-slate-200">{staff.department}</span>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                          <span className="text-slate-400 block mb-0.5">Designation:</span>
                          <span className="font-semibold text-slate-200">{staff.designation || 'Staff Member'}</span>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                          <span className="text-slate-400 block mb-0.5">Registration Time:</span>
                          <span className="text-slate-300">{new Date(staff.created_at).toLocaleDateString()}</span>
                        </div>
                      </div>

                      {staff.role === 'faculty' &&
                        ((staff.subject_assignments && staff.subject_assignments.length > 0) ||
                          (staff.subjects && staff.subjects.length > 0)) && (
                          <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 text-xs">
                            <span className="text-slate-400 font-semibold block mb-1.5">Coursework Scope:</span>
                            <div className="flex flex-wrap gap-1.5">
                              {staff.subject_assignments && staff.subject_assignments.length > 0
                                ? staff.subject_assignments.map((sa, idx) => (
                                    <span
                                      key={`${sa.subject_name}-${sa.semester}-${idx}`}
                                      className="px-2 py-0.5 rounded-lg bg-indigo-500/15 text-indigo-200 border border-indigo-500/30 text-[11px]"
                                    >
                                      {sa.subject_name} (Sem {sa.semester})
                                    </span>
                                  ))
                                : staff.subjects!.map((s, idx) => (
                                    <span
                                      key={`${s}-${idx}`}
                                      className="px-2 py-0.5 rounded-lg bg-indigo-500/15 text-indigo-200 border border-indigo-500/30 text-[11px]"
                                    >
                                      {s}{staff.semester ? ` (Sem ${staff.semester})` : ''}
                                    </span>
                                  ))}
                            </div>
                          </div>
                        )}

                      {staff.responsibilities && staff.responsibilities.length > 0 && (
                        <div className="space-y-1 text-xs">
                          <span className="text-slate-400 font-semibold">Requested Responsibilities:</span>
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {staff.responsibilities.map((r, i) => (
                              <span
                                key={i}
                                className="px-2.5 py-0.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-300 text-[11px]"
                              >
                                {r}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Tab 1: User Management & Real Dynamic Accounts (Section 25) */}
      {activeTab === 'users' && (() => {
        const facultyCount = profiles.filter((p) => p.role === 'faculty').length;
        const hodCount = profiles.filter((p) => p.role === 'hod').length;
        const libCount = profiles.filter((p) => p.role === 'library_staff').length;
        const accCount = profiles.filter((p) => p.role === 'accounts_staff').length;
        const labCount = profiles.filter((p) => p.role === 'lab_staff').length;
        const stuCount = profiles.filter((p) => p.role === 'student').length;
        const adminCount = profiles.filter((p) => p.role === 'admin').length;

        const filtered = profiles.filter((p) => {
          const matchesRole = userRoleFilter === 'all' || p.role === userRoleFilter;
          const matchesSearch =
            searchQuery.trim() === '' ||
            p.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            p.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
            (p.student_id && p.student_id.toLowerCase().includes(searchQuery.toLowerCase())) ||
            p.department.toLowerCase().includes(searchQuery.toLowerCase());
          return matchesRole && matchesSearch;
        });

        return (
          <div className="space-y-6">
            <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 text-xs text-slate-300 flex items-start gap-3">
              <UserCheck className="w-5 h-5 text-blue-400 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-slate-100">Authorized Dynamic Accounts Registry (Section 25)</p>
                <p className="mt-0.5 leading-relaxed text-slate-400">
                  Accounts are fetched dynamically from the authentic database registry. No hardcoded or fabricated staff profiles are generated automatically.
                </p>
              </div>
            </div>

            {/* Role Filter Bar */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 flex-wrap">
              <button
                type="button"
                onClick={() => setUserRoleFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  userRoleFilter === 'all' ? 'bg-slate-200 text-slate-900 shadow' : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-white'
                }`}
              >
                All Accounts ({profiles.length})
              </button>
              <button
                type="button"
                onClick={() => setUserRoleFilter('faculty')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                  userRoleFilter === 'faculty' ? 'bg-blue-600 text-white shadow' : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-white'
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5" />
                Faculty Advisors ({facultyCount})
              </button>
              <button
                type="button"
                onClick={() => setUserRoleFilter('hod')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  userRoleFilter === 'hod' ? 'bg-indigo-600 text-white shadow' : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-white'
                }`}
              >
                HOD ({hodCount})
              </button>
              <button
                type="button"
                onClick={() => setUserRoleFilter('library_staff')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  userRoleFilter === 'library_staff' ? 'bg-amber-600 text-white shadow' : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-white'
                }`}
              >
                Library Staff ({libCount})
              </button>
              <button
                type="button"
                onClick={() => setUserRoleFilter('accounts_staff')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  userRoleFilter === 'accounts_staff' ? 'bg-emerald-600 text-white shadow' : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-white'
                }`}
              >
                Accounts Staff ({accCount})
              </button>
              <button
                type="button"
                onClick={() => setUserRoleFilter('lab_staff')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  userRoleFilter === 'lab_staff' ? 'bg-purple-600 text-white shadow' : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-white'
                }`}
              >
                Laboratory Staff ({labCount})
              </button>
              <button
                type="button"
                onClick={() => setUserRoleFilter('student')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  userRoleFilter === 'student' ? 'bg-cyan-600 text-white shadow' : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-white'
                }`}
              >
                Students ({stuCount})
              </button>
              <button
                type="button"
                onClick={() => setUserRoleFilter('admin')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  userRoleFilter === 'admin' ? 'bg-rose-600 text-white shadow' : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-white'
                }`}
              >
                Administrators ({adminCount})
              </button>
            </div>

            {/* Zero Faculty Accounts Warning Banner */}
            {facultyCount === 0 && (
              <div className="p-4 rounded-2xl bg-amber-950/30 border border-amber-500/40 text-amber-300 text-xs flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <GraduationCap className="w-5 h-5 text-amber-400 flex-shrink-0" />
                  <span>No faculty accounts have been created yet. Student clearance requests will require faculty assignment.</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('provisioning')}
                  className="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 transition"
                >
                  Provision Faculty
                </button>
              </div>
            )}

            {/* Empty State Displays per Category (Section 25.B) */}
            {userRoleFilter === 'faculty' && facultyCount === 0 && (
              <div className="glass-panel rounded-3xl p-12 text-center border border-slate-700/80 shadow-2xl">
                <GraduationCap className="w-12 h-12 text-slate-500 mx-auto mb-3" />
                <h4 className="text-base font-bold text-slate-200">No faculty accounts have been created yet.</h4>
                <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                  Only authentic accounts provisioned by administrators will be displayed. Create a faculty account under the Provisioning tab.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('provisioning')}
                  className="mt-4 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition"
                >
                  Provision Faculty Account
                </button>
              </div>
            )}

            {userRoleFilter === 'hod' && hodCount === 0 && (
              <div className="glass-panel rounded-3xl p-12 text-center border border-slate-700/80 shadow-2xl">
                <Building className="w-12 h-12 text-slate-500 mx-auto mb-3" />
                <h4 className="text-base font-bold text-slate-200">No Head of Department (HOD) accounts have been created yet.</h4>
                <p className="text-xs text-slate-400 mt-1">Authorized HOD accounts can be provisioned through the Staff Provisioning portal.</p>
              </div>
            )}

            {userRoleFilter === 'library_staff' && libCount === 0 && (
              <div className="glass-panel rounded-3xl p-12 text-center border border-slate-700/80 shadow-2xl">
                <ShieldCheck className="w-12 h-12 text-slate-500 mx-auto mb-3" />
                <h4 className="text-base font-bold text-slate-200">No Library staff accounts have been created yet.</h4>
              </div>
            )}

            {userRoleFilter === 'accounts_staff' && accCount === 0 && (
              <div className="glass-panel rounded-3xl p-12 text-center border border-slate-700/80 shadow-2xl">
                <ShieldCheck className="w-12 h-12 text-slate-500 mx-auto mb-3" />
                <h4 className="text-base font-bold text-slate-200">No Accounts staff accounts have been created yet.</h4>
              </div>
            )}

            {userRoleFilter === 'lab_staff' && labCount === 0 && (
              <div className="glass-panel rounded-3xl p-12 text-center border border-slate-700/80 shadow-2xl">
                <ShieldCheck className="w-12 h-12 text-slate-500 mx-auto mb-3" />
                <h4 className="text-base font-bold text-slate-200">No Laboratory staff accounts have been created yet.</h4>
              </div>
            )}

            {userRoleFilter === 'student' && stuCount === 0 && (
              <div className="glass-panel rounded-3xl p-12 text-center border border-slate-700/80 shadow-2xl">
                <Users className="w-12 h-12 text-slate-500 mx-auto mb-3" />
                <h4 className="text-base font-bold text-slate-200">No student accounts have been created yet.</h4>
              </div>
            )}

            {/* Table of Users */}
            {filtered.length > 0 && (
              <div className="glass-panel rounded-3xl border border-slate-700/80 shadow-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-900/80 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
                      <tr>
                        <th className="p-4">User</th>
                        <th className="p-4">Role</th>
                        <th className="p-4">Department</th>
                        <th className="p-4">Staff / Student ID</th>
                        <th className="p-4">Verification</th>
                        <th className="p-4">Account Status</th>
                        <th className="p-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {filtered.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-800/30 transition">
                          <td className="p-4">
                            <p className="font-bold text-slate-200">{p.full_name}</p>
                            <p className="text-[10px] text-slate-500">{p.email}</p>
                          </td>
                          <td className="p-4">
                            <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[10px] font-bold uppercase text-slate-300">
                              {p.role.replace(/_/g, ' ')}
                            </span>
                            {p.designation && (
                              <p className="text-[10px] text-slate-400 mt-0.5">{p.designation}</p>
                            )}
                            {p.role === 'faculty' &&
                              ((p.subject_assignments && p.subject_assignments.length > 0) ||
                                (p.subjects && p.subjects.length > 0)) && (
                                <div className="flex flex-wrap gap-1 mt-1.5">
                                  {(p.subject_assignments && p.subject_assignments.length > 0
                                    ? p.subject_assignments
                                    : (p.subjects || []).map((s) => ({
                                        subject_name: s,
                                        semester: p.semester || 5,
                                      }))
                                  ).map((sa, idx) => (
                                    <span
                                      key={`${sa.subject_name}-${sa.semester}-${idx}`}
                                      className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-200 border border-indigo-500/30 text-[10px]"
                                    >
                                      {sa.subject_name} (Sem {sa.semester})
                                    </span>
                                  ))}
                                </div>
                              )}
                          </td>
                          <td className="p-4 text-slate-300">{p.department}</td>
                          <td className="p-4 font-mono text-slate-300">
                            {p.student_id ? (
                              <span className="text-cyan-400 font-bold">{p.student_id}</span>
                            ) : p.staff_id ? (
                              <span className="text-blue-400 font-bold">{p.staff_id}</span>
                            ) : (
                              <span className="text-slate-500">N/A</span>
                            )}
                          </td>
                          <td className="p-4">
                            {p.role === 'student' ? (
                              <span className="text-slate-500 text-[10px]">Student</span>
                            ) : p.role === 'admin' ? (
                              <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[10px] font-bold">
                                Admin
                              </span>
                            ) : p.verification_status === 'VERIFIED' || p.is_verified ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold">
                                Verified
                              </span>
                            ) : p.verification_status === 'REJECTED' ? (
                              <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[10px] font-bold">
                                Rejected
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-bold animate-pulse">
                                Pending
                              </span>
                            )}
                          </td>
                          <td className="p-4">
                            {p.is_active ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Active
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-400">
                                <XCircle className="w-3.5 h-3.5" /> Deactivated
                              </span>
                            )}
                          </td>
                          <td className="p-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {p.role !== 'student' && p.role !== 'admin' && (
                                <>
                                  {p.verification_status === 'PENDING' && (
                                    <button
                                      type="button"
                                      onClick={() => handleVerifyStaff(p.id, p.requested_role || p.role, p.designation, p.responsibilities)}
                                      className="px-2.5 py-1 rounded-lg bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold transition"
                                      title="Verify and authorize staff account"
                                    >
                                      Verify
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => openEditStaffResp(p)}
                                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-[11px] font-semibold transition flex items-center gap-1"
                                    title="Edit department, designation, and responsibilities"
                                  >
                                    <Edit2 className="w-3 h-3" />
                                    <span>Scope</span>
                                  </button>
                                </>
                              )}

                              {p.is_active && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setResettingUser(p);
                                    setResetNewPassword('');
                                    setResetConfirmPassword('');
                                    setResetRequireChange(false);
                                    setResetError(null);
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 hover:border-amber-500/40 text-[11px] font-semibold transition flex items-center gap-1"
                                  title="Reset account password"
                                >
                                  <KeyRound className="w-3 h-3" />
                                  <span>Reset Password</span>
                                </button>
                              )}

                              {p.id !== user.id && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleUserActive(p)}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition flex items-center gap-1 ${
                                    p.is_active
                                      ? 'bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border border-rose-800/50'
                                      : 'bg-emerald-950/40 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-800/50'
                                  }`}
                                >
                                  {p.is_active ? (
                                    <>
                                      <UserX className="w-3 h-3" /> Deactivate
                                    </>
                                  ) : (
                                    <>
                                      <UserCheck className="w-3 h-3" /> Activate
                                    </>
                                  )}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Tab: Clearance Requests & Faculty Assignment Management (Section 26.D & 26.E) */}
      {activeTab === 'requests' && (() => {
        const activeFaculty = profiles.filter((p) => p.role === 'faculty' && p.is_active);
        const unassignedRequests = requests.filter(
          (r) => r.faculty_assignment_status === 'UNASSIGNED' || r.faculty_assignment_status === 'REASSIGNMENT_REQUIRED'
        );

        return (
          <div className="space-y-6">
            <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 text-xs text-slate-300 flex items-start gap-3">
              <FileSpreadsheet className="w-5 h-5 text-indigo-400 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-slate-100">Clearance Request Assignment Governance (Section 26)</p>
                <p className="mt-0.5 leading-relaxed text-slate-400">
                  Track request workflow status separately from faculty assignment status (<span className="text-slate-200 font-mono">UNASSIGNED</span>, <span className="text-slate-200 font-mono">ASSIGNED</span>, <span className="text-slate-200 font-mono">REASSIGNMENT_REQUIRED</span>). Assign active faculty members to place requests into their active work queue.
                </p>
              </div>
            </div>

            {unassignedRequests.length > 0 && (
              <div className="p-4 rounded-2xl bg-amber-950/40 border border-amber-500/50 text-amber-300 text-xs flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0" />
                  <span>
                    <strong>{unassignedRequests.length} request(s)</strong> require faculty assignment resolution.
                  </span>
                </div>
              </div>
            )}

            {requests.length === 0 ? (
              <div className="glass-panel rounded-3xl p-12 text-center border border-slate-700/80 shadow-2xl">
                <FileSpreadsheet className="w-12 h-12 text-slate-500 mx-auto mb-3" />
                <h4 className="text-base font-bold text-slate-200">No Clearance Requests Submitted Yet</h4>
                <p className="text-xs text-slate-400 mt-1">Student submissions will appear here for governance and assignment tracking.</p>
              </div>
            ) : (
              <div className="glass-panel rounded-3xl border border-slate-700/80 shadow-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-900/80 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
                      <tr>
                        <th className="p-4">Request Code</th>
                        <th className="p-4">Department / Sem</th>
                        <th className="p-4">Workflow Status</th>
                        <th className="p-4">Assignment Status</th>
                        <th className="p-4">Responsible Faculty</th>
                        <th className="p-4 text-right">Assign Faculty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {requests.map((r) => {
                        const eligibleFacultyForReq = activeFaculty.filter(
                          (f) => !f.department_id || f.department?.toLowerCase() === r.department?.toLowerCase()
                        );
                        const currentFacultyId = assigningFacultyMap[r.id] || (eligibleFacultyForReq[0]?.id || activeFaculty[0]?.id || '');

                        return (
                          <tr key={r.id} className="hover:bg-slate-800/30 transition">
                            <td className="p-4 font-mono font-bold text-blue-400">{r.request_code}</td>
                            <td className="p-4 text-slate-300">
                              <div>{r.department}</div>
                              <div className="text-[10px] text-slate-500">Sem {r.semester} • {r.academic_year}</div>
                            </td>
                            <td className="p-4">
                              <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[10px] font-bold uppercase text-slate-300">
                                {r.status}
                              </span>
                            </td>
                            <td className="p-4">
                              {r.faculty_assignment_status === 'ASSIGNED' ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Assigned
                                </span>
                              ) : r.faculty_assignment_status === 'REASSIGNMENT_REQUIRED' ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-400">
                                  <AlertTriangle className="w-3.5 h-3.5" /> Reassignment Required
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-400">
                                  <Clock className="w-3.5 h-3.5" /> Unassigned
                                </span>
                              )}
                            </td>
                            <td className="p-4 text-slate-200 font-medium">
                              {r.assigned_faculty_name || (
                                <span className="text-amber-400 italic">None</span>
                              )}
                            </td>
                            <td className="p-4 text-right">
                              {activeFaculty.length === 0 ? (
                                <span className="text-slate-500 text-[11px] italic">No active faculty</span>
                              ) : (
                                <div className="flex items-center justify-end gap-2">
                                  <select
                                    value={currentFacultyId}
                                    onChange={(e) =>
                                      setAssigningFacultyMap({
                                        ...assigningFacultyMap,
                                        [r.id]: e.target.value,
                                      })
                                    }
                                    className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 text-xs focus:outline-none focus:border-rose-500 max-w-[180px]"
                                  >
                                    {activeFaculty.map((f) => (
                                      <option key={f.id} value={f.id}>
                                        {f.full_name} ({f.department})
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    onClick={() => handleAssignFaculty(r.id, currentFacultyId)}
                                    className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs transition"
                                  >
                                    Assign
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Tab: Managed Departments Registry (Section 2 & 4) */}
      {activeTab === 'departments' && (
        <div className="space-y-6">
          <div className="glass-panel rounded-3xl p-6 sm:p-8 border border-slate-700/80 shadow-2xl space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-700/60">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Building className="w-5 h-5 text-blue-400" />
                  <h3 className="text-lg font-bold text-slate-100">
                    Administratively Managed Department Registry
                  </h3>
                </div>
                <p className="text-xs text-slate-400">
                  Section 2 Rule: "Users must select their department from an administratively managed list. Do not hardcode a single department."
                </p>
              </div>
            </div>

            {/* Add Department Form */}
            <form onSubmit={handleAddDepartment} className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300 block">
                Register New Academic Department
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    Department Code <span className="text-blue-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. AIML, EEE"
                    value={newDeptCode}
                    onChange={(e) => setNewDeptCode(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-slate-100 text-xs font-mono font-bold"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    Department Full Name <span className="text-blue-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Artificial Intelligence & Machine Learning"
                    value={newDeptName}
                    onChange={(e) => setNewDeptName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-slate-100 text-xs"
                  />
                </div>
              </div>
              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={isAddingDept}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-md transition disabled:opacity-50"
                >
                  {isAddingDept ? 'Registering...' : '+ Add Department'}
                </button>
              </div>
            </form>

            {/* Department List Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/80 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
                  <tr>
                    <th className="p-4">Code</th>
                    <th className="p-4">Full Department Name</th>
                    <th className="p-4">Status</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {departments.map((dept) => (
                    <tr key={dept.id} className="hover:bg-slate-800/30 transition">
                      <td className="p-4 font-mono font-bold text-blue-400">{dept.code}</td>
                      <td className="p-4 font-semibold text-slate-200">{dept.name}</td>
                      <td className="p-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                            dept.is_active
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                              : 'bg-slate-700 text-slate-400 border-slate-600'
                          }`}
                        >
                          {dept.is_active ? 'Active' : 'Disabled'}
                        </span>
                      </td>
                      <td className="p-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleDepartment(dept)}
                          className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                            dept.is_active
                              ? 'bg-slate-800 hover:bg-rose-950/40 text-slate-300 hover:text-rose-300 border border-slate-700'
                              : 'bg-emerald-950/40 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-700'
                          }`}
                        >
                          {dept.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Authorized Student Provisioning (Section 4 & 5) */}
      {activeTab === 'provisioning' && (
        <div className="space-y-6 max-w-3xl">
          <div className="glass-panel rounded-3xl p-6 sm:p-8 border border-slate-700/80 shadow-2xl space-y-6">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <UserPlus className="w-5 h-5 text-emerald-400" />
                <h3 className="text-lg font-bold text-slate-100">
                  Provision Student From Authorized Academic List
                </h3>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Section 5 Rule: "Student accounts must be provisioned or imported from an approved student list. Prevent public self-registration from granting access to institutional records."
              </p>
            </div>

            <form onSubmit={handleProvisionStudent} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5 uppercase tracking-wider">
                    Full Student Name <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Student Full Name"
                    value={provName}
                    onChange={(e) => setProvName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-rose-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5 uppercase tracking-wider">
                    Student USN / Institutional ID <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 1CR24CS099"
                    value={provUsn}
                    onChange={(e) => setProvUsn(e.target.value.toUpperCase())}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs font-mono font-bold focus:outline-none focus:border-rose-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5 uppercase tracking-wider">
                    Department <span className="text-rose-400">*</span>
                  </label>
                  <select
                    value={provDeptId}
                    onChange={(e) => setProvDeptId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-rose-500"
                  >
                    {departments.map((dept) => (
                      <option key={dept.id} value={dept.id}>
                        {dept.code} — {dept.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5 uppercase tracking-wider">
                    Semester <span className="text-rose-400">*</span>
                  </label>
                  <select
                    value={provSem}
                    onChange={(e) => setProvSem(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-rose-500"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                      <option key={s} value={s}>
                        Semester {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5 uppercase tracking-wider">
                    Term Attendance (%) <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    required
                    value={provAttendance}
                    onChange={(e) => setProvAttendance(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs font-mono font-bold focus:outline-none focus:border-rose-500"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    Threshold: {threshold}%. Will determine initial eligibility.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5 uppercase tracking-wider">
                    Assigned Faculty Advisor <span className="text-rose-400">*</span>
                  </label>
                  <select
                    value={provFacultyId}
                    onChange={(e) => setProvFacultyId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-rose-500"
                  >
                    {profiles
                      .filter((p) => p.role === 'faculty')
                      .map((fac) => (
                        <option key={fac.id} value={fac.id}>
                          {fac.full_name} ({fac.department})
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end pt-3 border-t border-slate-800">
                <button
                  type="submit"
                  disabled={isProvisioning}
                  className="px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-lg shadow-rose-900/30 transition disabled:opacity-50"
                >
                  {isProvisioning ? 'Provisioning...' : 'Provision Student Account'}
                </button>
              </div>
            </form>
          </div>

          {/* Card 2: Staff Provisioning & Role Assignment */}
          <div className="glass-panel rounded-3xl p-6 sm:p-8 border border-slate-700/80 shadow-2xl space-y-6">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <ShieldCheck className="w-5 h-5 text-indigo-400" />
                <h3 className="text-lg font-bold text-slate-100">
                  Provision Institutional Staff & Assign Role
                </h3>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Section 4 & 5 Rule: "Staff accounts and their roles must be managed securely by an authorized administrator. Student self-registration must never grant staff or administrator privileges."
              </p>
            </div>

            <form onSubmit={handleProvisionStaff} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5 uppercase tracking-wider">
                    Staff Full Name <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Staff Full Name"
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-rose-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5 uppercase tracking-wider">
                    Institutional Email <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="e.g. staff.dept@cauvery.edu.in"
                    value={staffEmail}
                    onChange={(e) => setStaffEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-rose-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5 uppercase tracking-wider">
                    Assigned Staff Role <span className="text-rose-400">*</span>
                  </label>
                  <select
                    value={staffRole}
                    onChange={(e) => setStaffRole(e.target.value as UserRole)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-rose-500"
                  >
                    <option value="faculty">Faculty Advisor</option>
                    <option value="library_staff">Central Library Staff</option>
                    <option value="accounts_staff">Accounts Staff</option>
                    <option value="lab_staff">Laboratory Staff</option>
                    <option value="hod">Head of Department (HOD)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5 uppercase tracking-wider">
                    Designation / Title
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Assistant Professor, Associate Professor"
                    value={staffDesignation}
                    onChange={(e) => setStaffDesignation(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-rose-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5 uppercase tracking-wider">
                  Assigned Department / Institutional Unit
                </label>
                {staffRole === 'library_staff' ? (
                  <div className="px-3.5 py-2.5 rounded-xl bg-slate-900 border border-cyan-500/40 text-cyan-200 text-xs font-semibold">
                    Central Library (Single Institutional Queue Across All Departments)
                  </div>
                ) : staffRole === 'accounts_staff' ? (
                  <div className="px-3.5 py-2.5 rounded-xl bg-slate-900 border border-emerald-500/40 text-emerald-200 text-xs font-semibold">
                    Central Accounts (Single Institutional Queue Across All Departments)
                  </div>
                ) : (
                  <select
                    value={staffDeptId}
                    onChange={(e) => setStaffDeptId(e.target.value)}
                    required={staffRole === 'faculty' || staffRole === 'lab_staff' || staffRole === 'hod'}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-rose-500"
                  >
                    <option value="">-- Select Academic Department --</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {staffRole === 'faculty' && (
                <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-2">
                  <span className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
                    Subject Assignments (Multiple Subjects &amp; Semesters Supported)
                  </span>
                  <TeacherSubjectAssignmentsEditor
                    assignments={staffSubjectAssignments}
                    onChange={(next) => {
                      setStaffSubjectAssignments(next);
                      if (next[0]?.semester) setStaffSemesterInput(next[0].semester);
                    }}
                    departmentIdOrName={staffDeptId}
                    defaultSemester={staffSemesterInput}
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5 uppercase tracking-wider">
                  Initial Password <span className="text-rose-400">*</span>
                </label>
                <PasswordInput
                  id="admin-provision-staff-password"
                  required
                  placeholder="Min 12 characters with A-Z, a-z, 0-9, !@#$%^&*"
                  value={staffPassword}
                  onChange={setStaffPassword}
                  autoComplete="new-password"
                  leadingIcon={<Lock className="w-4 h-4" />}
                  className="w-full py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-rose-500 font-mono"
                />
                <PasswordRequirements password={staffPassword} idPrefix="admin-staff" />
                <p className="text-[10px] text-slate-500 mt-1.5">
                  New staff accounts must meet the institutional password security policy.
                </p>
              </div>

              <div className="flex justify-end pt-3 border-t border-slate-800">
                <button
                  type="submit"
                  disabled={isProvisioningStaff || !staffPasswordEval.isValid}
                  className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-lg shadow-indigo-900/30 transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isProvisioningStaff ? 'Provisioning...' : 'Provision Staff Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Teacher Subject & Academic Assignment (Admin-Controlled Faculty Mapping) */}
      {activeTab === 'teacher-assignments' && (
        <TeacherAcademicAssignmentPanel
          adminId={user.id}
          profiles={profiles}
          departments={departments}
          onDataChanged={loadData}
          onNotify={setNotificationMsg}
        />
      )}

      {/* Tab 2: Attendance Threshold Configuration (Section 7.2) */}
      {activeTab === 'settings' && (
        <div className="space-y-6 max-w-3xl">
          <div className="glass-panel rounded-3xl p-6 sm:p-8 border border-slate-700/80 shadow-2xl space-y-6">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <Sliders className="w-5 h-5 text-indigo-400" />
                <h3 className="text-lg font-bold text-slate-100">
                  Minimum Attendance Percentage Policy
                </h3>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Section 7.2 Rule: "minimum_attendance_percentage" default is 85%. Never hard-code into frontend. Calculating eligibility dynamically on the backend ensures changes immediately govern all pending and future academic approvals.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-200">
                  Current Minimum Attendance Requirement:
                </span>
                <span className="text-3xl font-black text-indigo-400 font-mono">
                  {threshold}%
                </span>
              </div>

              <div>
                <input
                  type="range"
                  min="50"
                  max="100"
                  step="1"
                  value={threshold}
                  onChange={(e) => setThreshold(Number(e.target.value))}
                  className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                />
                <div className="flex justify-between text-[11px] text-slate-500 mt-1">
                  <span>50%</span>
                  <span>75%</span>
                  <span>85% (Default)</span>
                  <span>100%</span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-slate-800">
                <span className="text-xs text-slate-400">
                  Saves to PostgreSQL table <code>system_settings</code>
                </span>
                <button
                  type="button"
                  onClick={handleSaveThreshold}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-lg shadow-indigo-900/30 transition flex items-center gap-1.5"
                >
                  <Save className="w-4 h-4" />
                  Save & Recalculate Student Records
                </button>
              </div>
            </div>

            {/* Institutional Attendance Condonation Rule */}
            <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h4 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-400" />
                  Institutional Attendance Shortage Condonation Rule
                </h4>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  When disabled (recommended default), verified attendance fine payments do <strong>not</strong> bypass the {threshold}% eligibility threshold. Enable only if institutional condonation permits faculty approval after verified payment.
                </p>
              </div>
              <button
                type="button"
                onClick={handleToggleCondonation}
                className={`px-4 py-2 rounded-xl text-xs font-bold border transition flex-shrink-0 ${
                  condonationAllowed
                    ? 'bg-emerald-600/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-600/30'
                    : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                }`}
              >
                {condonationAllowed ? 'Condonation Enabled' : 'Condonation Disabled (Strict)'}
              </button>
            </div>
          </div>

          {/* Section 29: Database Integrity and Demo Account Cleanup Panel */}
          <div className="glass-panel rounded-3xl p-6 sm:p-8 border border-slate-700/80 shadow-2xl space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <Database className="w-5 h-5 text-emerald-400" />
                  <h3 className="text-lg font-bold text-slate-100">
                    Database Integrity & Genuine Accounts Verification (Section 29)
                  </h3>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Enforces strict institutional database integrity. Eliminates automatically generated demo accounts, fictional teacher profiles, and mock fallbacks. Preserves legitimate student accounts, real submitted No-Due requests, valid clearances, payment proofs, and audit trails.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-mono text-[11px] font-semibold flex items-center gap-1.5 flex-shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Zero Demo Accounts
              </span>
            </div>

            {/* Profile Counts Breakdown */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800">
                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                  Total Profiles
                </span>
                <span className="text-2xl font-black text-slate-100 font-mono">
                  {profiles.length}
                </span>
                <span className="text-[10px] text-slate-500 block mt-0.5">Database stored</span>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800">
                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                  Verified Faculty
                </span>
                <span className="text-2xl font-black text-emerald-400 font-mono">
                  {profiles.filter((p) => p.role === 'faculty' && p.verification_status === 'VERIFIED').length}
                </span>
                <span className="text-[10px] text-slate-500 block mt-0.5">Selectable by students</span>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800">
                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                  Staff Accounts
                </span>
                <span className="text-2xl font-black text-amber-400 font-mono">
                  {profiles.filter((p) => p.role !== 'student' && p.role !== 'admin').length}
                </span>
                <span className="text-[10px] text-slate-500 block mt-0.5">Faculty / Staff / HOD</span>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800">
                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                  Student Accounts
                </span>
                <span className="text-2xl font-black text-blue-400 font-mono">
                  {profiles.filter((p) => p.role === 'student').length}
                </span>
                <span className="text-[10px] text-slate-500 block mt-0.5">Genuine students</span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800/80 text-xs text-slate-300 space-y-2">
              <div className="flex items-center gap-2 font-bold text-slate-200">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>Production Database Protections Enforced:</span>
              </div>
              <ul className="list-disc list-inside text-slate-400 space-y-1 pl-1 text-[11px] leading-relaxed">
                <li>Automatic generation of random faculty accounts upon empty query is completely disabled.</li>
                <li>When zero faculty accounts exist for a department, teacher selection is blocked with the mandated notification: <em>&quot;No faculty accounts have been created yet.&quot;</em></li>
                <li>Self-registered staff accounts default to unverified and cannot access clearance queues or approve requests.</li>
                <li>Public registration for the Administrator role is strictly rejected.</li>
              </ul>
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-slate-400">
                Run deep inspection to purge any test residue:
              </span>
              <button
                type="button"
                onClick={handleCleanupDatabase}
                className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold shadow-md transition flex items-center gap-2 hover:border-rose-500/50"
              >
                <Trash2 className="w-4 h-4 text-rose-400" />
                <span>Run Database Cleanup &amp; Integrity Check</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Payment QR Configuration (Section 12) */}
      {activeTab === 'qrs' && (
        <div className="space-y-6">
          {/* Read-Only Common Institutional Payment QR Managed by HOD */}
          <div className="glass-panel rounded-3xl p-5 sm:p-6 border border-emerald-500/30 bg-emerald-950/10 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <QrCode className="w-5 h-5 text-emerald-400" />
                  <h3 className="text-base font-bold text-slate-100">
                    Institutional Common Payment QR (Managed by HOD — Read-Only View)
                  </h3>
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Only the authorized Head of Department can upload or update the common institutional UPI QR code. Admin can monitor its configuration and audit trail here.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAuditCategoryFilter('qr_management');
                  setActiveTab('audits');
                }}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 transition flex items-center gap-1.5 self-start sm:self-auto"
              >
                <Activity className="w-3.5 h-3.5 text-purple-400" />
                View QR Audit History
              </button>
            </div>

            {commonQr ? (
              <div className="flex flex-col md:flex-row md:items-center gap-5 p-4 rounded-2xl bg-slate-900/80 border border-slate-800">
                <div className="p-2.5 bg-white rounded-xl flex-shrink-0 self-start">
                  {commonQr.qr_image_url ? (
                    <img
                      src={commonQr.qr_image_url}
                      alt="HOD Common Institutional QR"
                      className="w-28 h-28 object-contain"
                    />
                  ) : (
                    <div className="w-28 h-28 flex items-center justify-center text-slate-400 text-[10px]">
                      No Image
                    </div>
                  )}
                </div>
                <div className="space-y-1.5 text-xs flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-100 text-sm">{commonQr.title}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        commonQr.is_active
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                          : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                      }`}
                    >
                      {commonQr.is_active ? 'ACTIVE INSTITUTIONAL QR' : 'DISABLED BY HOD'}
                    </span>
                  </div>
                  <p className="font-mono text-blue-300">UPI ID: {commonQr.upi_id}</p>
                  <p className="text-slate-300">{commonQr.instructions}</p>
                  <p className="text-[11px] text-slate-400 pt-1">
                    Last updated by HOD: <strong className="text-slate-200">{commonQr.updated_by_name || 'HOD'}</strong> •{' '}
                    <span className="font-mono">{new Date(commonQr.updated_at).toLocaleString()}</span>
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-slate-900/80 border border-dashed border-slate-700 text-xs text-slate-400 flex items-center gap-3">
                <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0" />
                <span>The Head of Department has not uploaded a common institutional UPI QR code yet.</span>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-slate-100">Department &amp; Authority Payment Configurations</h3>
              <p className="text-xs text-slate-400">
                Configure required payment amounts, instructions, and enable/disable options per department or clearance desk.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setEditingQr({
                  authority: 'department',
                  department_id: departments[0]?.id || '',
                  department_name: departments[0]?.name || '',
                  title: '',
                  upi_id: '',
                  account_details: '',
                  qr_image_url: '',
                  payment_amount: undefined,
                  instructions: '',
                  is_active: true,
                })
              }
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-md transition flex items-center gap-1.5 self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              Add Department / Desk QR
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {paymentQrs.map((qr) => {
              const configuredAmt = qr.payment_amount ?? qr.default_amount;
              return (
                <div
                  key={qr.id}
                  className={`glass-card rounded-2xl p-5 border flex flex-col justify-between space-y-4 ${
                    qr.is_active ? 'border-slate-700/80' : 'border-slate-800/70 opacity-75'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[10px] font-bold uppercase text-slate-200 truncate">
                        {qr.department_name || qr.authority}
                      </span>
                      <span
                        className={`text-[10px] font-bold flex-shrink-0 ${
                          qr.is_active ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {qr.is_active ? 'ENABLED' : 'DISABLED'}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-100 mb-1">{qr.title}</h4>
                    <p className="font-mono text-xs text-blue-400 truncate mb-1">{qr.upi_id}</p>
                    <p className="font-mono text-xs font-bold text-emerald-400 mb-2">
                      {configuredAmt && configuredAmt > 0
                        ? `Configured Amount: ₹ ${Number(configuredAmt).toFixed(2)}`
                        : 'Amount: Set at rejection / unconfigured'}
                    </p>
                    <p className="text-[11px] text-slate-400 line-clamp-2">{qr.instructions}</p>
                  </div>

                  <div className="flex items-center justify-center p-2 bg-white rounded-xl shadow-inner min-h-[120px]">
                    {qr.qr_image_url ? (
                      <img src={qr.qr_image_url} alt="QR Preview" className="w-28 h-28 object-contain" />
                    ) : (
                      <div className="text-center text-slate-500 p-3">
                        <QrCode className="w-8 h-8 mx-auto mb-1 text-slate-400" />
                        <span className="text-[10px] font-semibold block">No QR Image Uploaded</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => handleToggleQrActive(qr)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition ${
                        qr.is_active
                          ? 'bg-rose-950/40 hover:bg-rose-900/50 text-rose-300 border-rose-700/50'
                          : 'bg-emerald-950/40 hover:bg-emerald-900/50 text-emerald-300 border-emerald-700/50'
                      }`}
                    >
                      {qr.is_active ? 'Disable' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingQr(qr)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition flex items-center gap-1"
                    >
                      <Edit2 className="w-3.5 h-3.5" /> Edit Configuration
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Edit QR Modal */}
          {editingQr && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
              <div className="w-full max-w-lg glass-panel rounded-2xl border border-slate-700 p-6 shadow-2xl overflow-y-auto max-h-[92vh]">
                <div className="flex items-center justify-between pb-3 border-b border-slate-700 mb-4">
                  <h3 className="text-base font-bold text-slate-100">Configure Department / Desk Payment QR</h3>
                  <button onClick={() => setEditingQr(null)} className="text-slate-400 hover:text-white">
                    ✕
                  </button>
                </div>

                <form onSubmit={handleSaveQr} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Payment Scope / Authority *
                      </label>
                      <select
                        value={editingQr.authority}
                        onChange={(e) => {
                          const auth = e.target.value as any;
                          setEditingQr({
                            ...editingQr,
                            authority: auth,
                            department_id:
                              auth === 'department' || auth === 'academic'
                                ? editingQr.department_id || departments[0]?.id || ''
                                : editingQr.department_id,
                            department_name:
                              auth === 'department' || auth === 'academic'
                                ? editingQr.department_name || departments[0]?.name || ''
                                : '',
                          });
                        }}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs"
                      >
                        <option value="department">Academic Department (Attendance Shortage)</option>
                        <option value="library">Central Library</option>
                        <option value="accounts">Accounts &amp; Finance</option>
                        <option value="lab">Laboratories</option>
                      </select>
                    </div>

                    {(editingQr.authority === 'department' ||
                      editingQr.authority === 'academic' ||
                      editingQr.authority === 'lab') && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">
                          Department {editingQr.authority === 'lab' ? '(Optional)' : '*'}
                        </label>
                        <select
                          value={editingQr.department_id || ''}
                          onChange={(e) => {
                            const dept = departments.find((d) => d.id === e.target.value);
                            setEditingQr({
                              ...editingQr,
                              department_id: e.target.value,
                              department_name: dept?.name || '',
                            });
                          }}
                          required={editingQr.authority === 'department' || editingQr.authority === 'academic'}
                          className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs"
                        >
                          <option value="">
                            {editingQr.authority === 'lab' ? 'All Departments (General Lab)' : '-- Select Department --'}
                          </option>
                          {departments.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.code} — {d.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Desk / Department Payment Title *
                    </label>
                    <input
                      type="text"
                      required
                      value={editingQr.title || ''}
                      onChange={(e) => setEditingQr({ ...editingQr, title: e.target.value })}
                      placeholder="e.g. CSE Department Attendance Fine Collection"
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        UPI Address / VPA *
                      </label>
                      <input
                        type="text"
                        required
                        value={editingQr.upi_id || ''}
                        onChange={(e) => setEditingQr({ ...editingQr, upi_id: e.target.value })}
                        placeholder="e.g. cit.cse@upi"
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Configured Payment Amount (₹ INR) {(editingQr.authority === 'department' || editingQr.authority === 'academic') ? '*' : '(Optional)'}
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required={editingQr.authority === 'department' || editingQr.authority === 'academic'}
                        value={editingQr.payment_amount ?? editingQr.default_amount ?? ''}
                        onChange={(e) => {
                          const v = e.target.value === '' ? undefined : Number(e.target.value);
                          setEditingQr({ ...editingQr, payment_amount: v, default_amount: v });
                        }}
                        placeholder="Enter payment amount"
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs font-mono"
                      />
                    </div>
                  </div>

                  {/* Upload Department QR Code Image */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Upload Department UPI QR Code Image *
                    </label>
                    <div className="flex items-center gap-4 p-3 rounded-xl bg-slate-900 border border-slate-700">
                      <div className="w-16 h-16 bg-white rounded-lg flex items-center justify-center overflow-hidden flex-shrink-0">
                        {editingQr.qr_image_url ? (
                          <img
                            src={editingQr.qr_image_url}
                            alt="Uploaded QR Preview"
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <QrCode className="w-7 h-7 text-slate-400" />
                        )}
                      </div>
                      <div className="flex-1 space-y-2">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer border border-slate-600 transition">
                          <Upload className="w-3.5 h-3.5 text-blue-400" />
                          <span>Choose QR Image File</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/svg+xml"
                            onChange={handleQrImageFileUpload}
                            className="hidden"
                          />
                        </label>
                        <input
                          type="text"
                          value={editingQr.qr_image_url || ''}
                          onChange={(e) => setEditingQr({ ...editingQr, qr_image_url: e.target.value })}
                          placeholder="Uploaded image data or QR image path..."
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 text-[11px] font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Bank Account Details (Optional)
                    </label>
                    <input
                      type="text"
                      value={editingQr.account_details || ''}
                      onChange={(e) => setEditingQr({ ...editingQr, account_details: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Payment Instructions for Student
                    </label>
                    <textarea
                      rows={2}
                      value={editingQr.instructions || ''}
                      onChange={(e) => setEditingQr({ ...editingQr, instructions: e.target.value })}
                      placeholder="Scan department QR, mention your USN in UPI remark, and upload screenshot with UTR number..."
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300">
                      <input
                        type="checkbox"
                        checked={editingQr.is_active ?? true}
                        onChange={(e) => setEditingQr({ ...editingQr, is_active: e.target.checked })}
                        className="rounded bg-slate-900 border-slate-700 text-rose-500"
                      />
                      <span>Enable Department Payment Option</span>
                    </label>
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => setEditingQr(null)}
                      className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-md"
                    >
                      Save Configuration
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Complete System Activity & Account Creation Audit Logs */}
      {activeTab === 'audits' && (() => {
        const filteredLogs = auditLogs.filter((log) => {
          const cat = log.activity_category || getAuditActivityCategory(log.action);
          if (auditRoleFilter !== 'all' && log.user_role?.toLowerCase() !== auditRoleFilter.toLowerCase()) {
            return false;
          }
          if (auditCategoryFilter !== 'all' && cat !== auditCategoryFilter) {
            return false;
          }
          if (auditDeptFilter !== 'all') {
            const logDept = (log.department || log.new_state?.department || '').toLowerCase();
            if (!logDept || logDept !== auditDeptFilter.toLowerCase()) {
              return false;
            }
          }
          if (auditDateFrom) {
            const logTime = new Date(log.created_at).getTime();
            const fromTime = new Date(`${auditDateFrom}T00:00:00`).getTime();
            if (!isNaN(fromTime) && logTime < fromTime) return false;
          }
          if (auditDateTo) {
            const logTime = new Date(log.created_at).getTime();
            const toTime = new Date(`${auditDateTo}T23:59:59.999`).getTime();
            if (!isNaN(toTime) && logTime > toTime) return false;
          }
          if (auditSearch.trim()) {
            const q = auditSearch.trim().toLowerCase();
            const nameMatch = (log.user_name || log.new_state?.full_name || '').toLowerCase().includes(q);
            const idMatch = (
              log.user_identifier ||
              log.new_state?.identifier ||
              log.new_state?.student_id ||
              log.new_state?.staff_id ||
              ''
            )
              .toLowerCase()
              .includes(q);
            const actionMatch = (log.action_label || formatAuditActionLabel(log.action) || log.action).toLowerCase().includes(q);
            const summaryMatch = (log.summary || '').toLowerCase().includes(q);
            if (!nameMatch && !idMatch && !actionMatch && !summaryMatch) return false;
          }
          return true;
        });

        const uniqueDepts = Array.from(
          new Set([
            ...departments.map((d) => d.name),
            ...auditLogs.map((l) => l.department || l.new_state?.department).filter(Boolean),
          ])
        ).sort();

        return (
          <div className="space-y-6">
            <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 text-xs text-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <Activity className="w-5 h-5 text-purple-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-slate-100">Immutable Activity &amp; Account Creation Audit Trail</p>
                  <p className="mt-0.5 leading-relaxed text-slate-400">
                    Append-only institutional ledger recording genuine backend events newest first: account creation, logins, failed logins, logouts, password resets, staff verification, attendance, rejections, payments, HOD QR updates, reassignments, and HOD final clearances.
                  </p>
                </div>
              </div>
              <span className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 font-mono text-[11px] font-bold text-purple-300 flex-shrink-0">
                {filteredLogs.length} / {auditLogs.length} Records
              </span>
            </div>

            {/* Search & Multi-Facet Filter Controls */}
            <div className="glass-panel rounded-2xl p-4 border border-slate-800 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    placeholder="Search user name, USN, or staff ID..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div>
                  <select
                    value={auditRoleFilter}
                    onChange={(e) => setAuditRoleFilter(e.target.value)}
                    aria-label="Filter by role"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-purple-500"
                  >
                    <option value="all">All Roles</option>
                    <option value="student">Student</option>
                    <option value="faculty">Faculty</option>
                    <option value="library_staff">Library Staff</option>
                    <option value="accounts_staff">Accounts Staff</option>
                    <option value="lab_staff">Lab Staff</option>
                    <option value="hod">HOD</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>

                <div>
                  <select
                    value={auditCategoryFilter}
                    onChange={(e) => setAuditCategoryFilter(e.target.value)}
                    aria-label="Filter by activity type"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-purple-500"
                  >
                    <option value="all">All Activity Types</option>
                    {AUDIT_ACTIVITY_CATEGORIES.map((cat) => (
                      <option key={cat.value} value={cat.value}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <select
                    value={auditDeptFilter}
                    onChange={(e) => setAuditDeptFilter(e.target.value)}
                    aria-label="Filter by department"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-purple-500"
                  >
                    <option value="all">All Departments</option>
                    {uniqueDepts.map((deptName) => (
                      <option key={deptName} value={deptName}>
                        {deptName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className="text-slate-400 flex items-center gap-1 font-semibold">
                    <Calendar className="w-3.5 h-3.5 text-purple-400" /> Date Range:
                  </span>
                  <input
                    type="date"
                    value={auditDateFrom}
                    onChange={(e) => setAuditDateFrom(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 text-xs"
                  />
                  <span className="text-slate-500">to</span>
                  <input
                    type="date"
                    value={auditDateTo}
                    onChange={(e) => setAuditDateTo(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 text-xs"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setAuditSearch('');
                    setAuditRoleFilter('all');
                    setAuditCategoryFilter('all');
                    setAuditDeptFilter('all');
                    setAuditDateFrom('');
                    setAuditDateTo('');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1 transition"
                >
                  <Filter className="w-3.5 h-3.5" />
                  Reset Filters
                </button>
              </div>
            </div>

            <div className="glass-panel rounded-3xl border border-slate-700/80 shadow-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900/80 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
                    <tr>
                      <th className="p-4">User</th>
                      <th className="p-4">Activity</th>
                      <th className="p-4">Date &amp; Time</th>
                      <th className="p-4">Role</th>
                      <th className="p-4 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {filteredLogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-8 text-center text-slate-500">
                          No recorded audit activity logs match the active search/filter criteria.
                        </td>
                      </tr>
                    ) : (
                      filteredLogs.map((log) => {
                        const label = log.action_label || formatAuditActionLabel(log.action);
                        const cat = log.activity_category || getAuditActivityCategory(log.action);
                        const isFailure = cat === 'failed_login' || cat === 'rejection';
                        return (
                          <tr key={log.id} className="hover:bg-slate-800/30 transition">
                            <td className="p-4">
                              <p className="font-bold text-slate-200">
                                {log.user_name || log.new_state?.full_name || 'System'}
                              </p>
                              <p className="font-mono text-[11px] text-slate-400">
                                {log.user_identifier || log.new_state?.identifier || log.entity_id}
                              </p>
                              {log.department && (
                                <p className="text-[10px] text-slate-500">{log.department}</p>
                              )}
                            </td>
                            <td className="p-4">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border mb-1 ${
                                  isFailure
                                    ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                                    : cat === 'account_creation'
                                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                    : 'bg-blue-500/15 text-blue-300 border-blue-500/30'
                                }`}
                              >
                                {label}
                              </span>
                              <p className="text-[11px] text-slate-300 line-clamp-1">
                                {log.summary || `${log.action} on ${log.entity_type}`}
                              </p>
                            </td>
                            <td className="p-4 font-mono text-[11px] text-slate-300 whitespace-nowrap">
                              {new Date(log.created_at).toLocaleString()}
                            </td>
                            <td className="p-4">
                              <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[10px] font-bold uppercase text-slate-300">
                                {log.user_role}
                              </span>
                            </td>
                            <td className="p-4 text-right">
                              <button
                                type="button"
                                onClick={() => setInspectingAuditLog(log)}
                                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-purple-600/30 hover:border-purple-500/50 border border-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1 transition"
                              >
                                <Eye className="w-3.5 h-3.5 text-purple-400" />
                                Inspect
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Detailed Audit Log Inspector Modal */}
            {inspectingAuditLog && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
                <div className="w-full max-w-2xl glass-panel rounded-2xl border border-slate-700 p-6 shadow-2xl overflow-y-auto max-h-[90vh] space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-700">
                    <div>
                      <h3 className="text-base font-bold text-slate-100">
                        {inspectingAuditLog.action_label || formatAuditActionLabel(inspectingAuditLog.action)}
                      </h3>
                      <p className="text-[11px] font-mono text-slate-400">
                        Audit ID: {inspectingAuditLog.id} • Code: {inspectingAuditLog.action}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInspectingAuditLog(null)}
                      className="text-slate-400 hover:text-white text-sm font-bold"
                    >
                      ✕
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1">
                      <span className="text-[10px] uppercase font-bold text-slate-500 block">Actor</span>
                      <p className="font-bold text-slate-100">{inspectingAuditLog.user_name || 'System Process'}</p>
                      <p className="font-mono text-blue-300 text-[11px]">
                        USN / Staff ID: {inspectingAuditLog.user_identifier || inspectingAuditLog.new_state?.identifier || 'N/A'}
                      </p>
                      <p className="text-slate-400">Role: {inspectingAuditLog.user_role}</p>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1">
                      <span className="text-[10px] uppercase font-bold text-slate-500 block">Timestamp &amp; Scope</span>
                      <p className="font-mono text-slate-200">{new Date(inspectingAuditLog.created_at).toLocaleString()}</p>
                      <p className="text-slate-400">
                        Department: <span className="text-slate-200">{inspectingAuditLog.department || 'Institutional / N/A'}</span>
                      </p>
                      <p className="text-slate-400">
                        Entity: <span className="font-mono text-slate-300">{inspectingAuditLog.entity_type} ({inspectingAuditLog.entity_id})</span>
                      </p>
                    </div>
                  </div>

                  {(inspectingAuditLog.activity_category === 'account_creation' || inspectingAuditLog.new_state?.created_by_mode) && (
                    <div className="p-4 rounded-xl bg-emerald-950/20 border border-emerald-500/30 text-xs space-y-1.5">
                      <span className="text-[10px] uppercase font-bold text-emerald-400 block">Account Creation Details</span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-300">
                        <p>Full Name: <strong>{inspectingAuditLog.new_state?.full_name || inspectingAuditLog.user_name}</strong></p>
                        <p>USN / Staff ID: <strong className="font-mono">{inspectingAuditLog.new_state?.identifier || inspectingAuditLog.user_identifier}</strong></p>
                        <p>Account Role: <strong className="uppercase">{inspectingAuditLog.new_state?.role || inspectingAuditLog.user_role}</strong></p>
                        <p>Department: <strong>{inspectingAuditLog.new_state?.department || inspectingAuditLog.department || 'Institutional'}</strong></p>
                        <p>Created By: <strong>{inspectingAuditLog.new_state?.created_by_mode || 'Authorized Process'}</strong></p>
                        <p>Verification Status: <strong>{inspectingAuditLog.new_state?.verification_status || 'VERIFIED'}</strong></p>
                        <p>Activation Status: <strong>{inspectingAuditLog.new_state?.is_active !== false ? 'Active' : 'Inactive'}</strong></p>
                        <p>Created At: <strong className="font-mono">{new Date(inspectingAuditLog.new_state?.created_at || inspectingAuditLog.created_at).toLocaleString()}</strong></p>
                      </div>
                    </div>
                  )}

                  {inspectingAuditLog.summary && (
                    <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-200">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Summary</span>
                      {inspectingAuditLog.summary}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px] font-mono">
                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Previous State</span>
                      <pre className="whitespace-pre-wrap break-all text-slate-400">
                        {JSON.stringify(inspectingAuditLog.previous_state ?? null, null, 2)}
                      </pre>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Recorded State / Event Data</span>
                      <pre className="whitespace-pre-wrap break-all text-emerald-300">
                        {JSON.stringify(inspectingAuditLog.new_state ?? null, null, 2)}
                      </pre>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Staff Verification Rejection Modal (Section 28.E) */}
      {rejectingStaff && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-panel max-w-md w-full rounded-3xl p-6 border border-rose-500/40 shadow-2xl space-y-4">
            <div className="flex items-center gap-2 text-rose-400">
              <AlertTriangle className="w-5 h-5 flex-shrink-0" />
              <h3 className="text-base font-bold text-white">Reject Staff Verification</h3>
            </div>
            <p className="text-xs text-slate-300">
              You are rejecting institutional authorization for{' '}
              <span className="font-semibold text-white">{rejectingStaff.full_name}</span> (
              {rejectingStaff.staff_id || rejectingStaff.email}).
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Administrative Explanation (Required)
              </label>
              <textarea
                rows={3}
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="Specify reason (e.g., Staff ID mismatch, unverified department appointment, unauthorized role request)..."
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-rose-500"
                required
              />
            </div>
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setRejectingStaff(null);
                  setRejectionReason('');
                }}
                className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleRejectStaff(rejectingStaff.id)}
                disabled={!rejectionReason.trim()}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold shadow-md"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Staff Scope & Responsibilities Configuration Modal (Section 28.B & 28.E) */}
      {editingStaffResp && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="glass-panel max-w-lg w-full rounded-3xl p-6 border border-slate-700 shadow-2xl space-y-4 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-indigo-400" />
                <h3 className="text-base font-bold text-white">Configure Staff Scope &amp; Responsibilities</h3>
              </div>
              <button
                onClick={() => setEditingStaffResp(null)}
                className="text-slate-400 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>

            <div className="text-xs text-slate-300">
              Configuring institutional responsibilities for{' '}
              <span className="font-bold text-white">{editingStaffResp.full_name}</span> (
              {editingStaffResp.staff_id || editingStaffResp.email}) — Role:{' '}
              <span className="uppercase text-amber-300 font-semibold">{editingStaffResp.role}</span>
            </div>

            <form onSubmit={handleSaveStaffResponsibilities} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Department
                </label>
                <select
                  value={editDeptId}
                  onChange={(e) => setEditDeptId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-indigo-500"
                >
                  <option value="">Central Administration / General</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Designation
                </label>
                <input
                  type="text"
                  value={editDesignation}
                  onChange={(e) => setEditDesignation(e.target.value)}
                  placeholder="e.g. Assistant Professor, Librarian, Accounts Officer"
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>

              {editingStaffResp.role === 'faculty' && (
                <div className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-2">
                  <span className="block text-xs font-semibold text-slate-300">
                    Manage Assigned Subjects &amp; Semesters
                  </span>
                  <TeacherSubjectAssignmentsEditor
                    assignments={editSubjectAssignments}
                    onChange={(next) => {
                      setEditSubjectAssignments(next);
                      if (next[0]?.semester) setEditSemester(next[0].semester);
                    }}
                    departmentIdOrName={editDeptId || editingStaffResp.department_id || editingStaffResp.department}
                    academicYear={editingStaffResp.academic_year || '2026-2027'}
                    defaultSemester={editSemester}
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">
                  Authorized Responsibilities
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-slate-900/60 p-3 rounded-xl border border-slate-800 max-h-48 overflow-y-auto">
                  {[
                    'Academic verification',
                    'Attendance verification',
                    'Assignment verification',
                    'Library clearance',
                    'Accounts clearance',
                    'Payment evidence review',
                    'Laboratory clearance',
                    'Department-level HOD review',
                  ].map((resp) => {
                    const isChecked = editResponsibilities.includes(resp);
                    return (
                      <label
                        key={resp}
                        className="flex items-center gap-2 cursor-pointer text-xs text-slate-300 hover:text-white"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setEditResponsibilities([...editResponsibilities, resp]);
                            } else {
                              setEditResponsibilities(editResponsibilities.filter((r) => r !== resp));
                            }
                          }}
                          className="rounded bg-slate-800 border-slate-700 text-indigo-500 focus:ring-0"
                        />
                        <span>{resp}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingStaffResp(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-md"
                >
                  Save Authorized Responsibilities
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Password Reset Modal */}
      {resettingUser && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="glass-panel max-w-lg w-full rounded-3xl p-6 border border-amber-500/40 shadow-2xl space-y-4 my-8 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Reset User Password</h3>
                  <p className="text-[11px] text-slate-400">
                    {resettingUser.full_name} ({resettingUser.student_id || resettingUser.staff_id || resettingUser.email})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResettingUser(null)}
                className="text-slate-400 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>

            {resetError && (
              <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/50 text-rose-300 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                <span>{resetError}</span>
              </div>
            )}

            <form onSubmit={handleResetUserPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1 uppercase tracking-wider">
                  New Password <span className="text-amber-400">*</span>
                </label>
                <PasswordInput
                  id="admin-reset-new-password"
                  required
                  value={resetNewPassword}
                  onChange={setResetNewPassword}
                  placeholder="Min 12 characters with A-Z, a-z, 0-9, !@#$%^&*"
                  autoComplete="new-password"
                  leadingIcon={<Lock className="w-4 h-4" />}
                  className="w-full py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-amber-500 font-mono"
                />
                <PasswordRequirements password={resetNewPassword} idPrefix="admin-reset" />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1 uppercase tracking-wider">
                  Confirm New Password <span className="text-amber-400">*</span>
                </label>
                <PasswordInput
                  id="admin-reset-confirm-password"
                  required
                  value={resetConfirmPassword}
                  onChange={setResetConfirmPassword}
                  placeholder="Re-enter new password"
                  autoComplete="new-password"
                  leadingIcon={<Lock className="w-4 h-4" />}
                  className="w-full py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-amber-500 font-mono"
                />
              </div>

              <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={resetRequireChange}
                  onChange={(e) => setResetRequireChange(e.target.checked)}
                  className="rounded bg-slate-800 border-slate-700 text-amber-500 focus:ring-0"
                />
                <span>Require user to set a new password on next login</span>
              </label>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setResettingUser(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isResettingPassword || !resetPasswordEval.isValid}
                  className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 text-xs font-bold shadow-md transition"
                >
                  {isResettingPassword ? 'Resetting...' : 'Reset Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
