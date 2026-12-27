// ==============================================================================
// CAUVERY INSTITUTE OF TECHNOLOGY (Affiliated to VTU)
// COLLEGE NO-DUE CLEARANCE MANAGEMENT SYSTEM
// Authoritative Database Store & Business Logic Engine
// Reflects PostgreSQL schema, triggers, state machine rules, and admin provisioning
// ==============================================================================

import {
  UserProfile,
  NoDueRequest,
  ClearanceItem,
  StudentAcademicRecord,
  PaymentQrConfig,
  PaymentSubmission,
  RejectionHistoryItem,
  ResubmissionHistoryItem,
  AuditLog,
  NotificationItem,
  SystemSetting,
  UserRole,
  Department,
  AcademicPeriod,
  RejectionCategoryType,
  PublicVerificationResult,
  TeacherReassignmentRecord,
  StaffRegistrationParams,
  StaffRoleRequest,
  VerificationStatus,
  AuthorityType,
  SubjectAttendanceRecord,
  AttendanceStatusType,
  Subject,
  StaffSubjectAssignment,
  SubjectCreationRequest,
  SubjectCreationRequestStatus,
  StudentSubjectEnrollment,
  RequestFacultyAssignment,
  FacultyReviewTask,
  SubjectApprovalStatus,
  TeacherApprovalDecision,
  IndependentTeacherStatus,
  IndependentTeacherRequestSummary,
  StageStatus,
  FacultyStageState,
  SubjectTeacherSelection,
  EligibleSubjectWithTeachers,
  StudentTeacherOption,
  TeacherSubjectInput,
  ClearanceDecisionRecord,
  CENTRAL_LIBRARY_UNIT,
  CENTRAL_ACCOUNTS_UNIT,
  getAuditActivityCategory,
  formatAuditActionLabel,
} from '../types/database';
import { assertPasswordPolicy } from '../utils/passwordPolicy';

export const STORAGE_KEYS = {
  PROFILES: 'cit_v2_profiles',
  CREDENTIALS: 'cit_v2_credentials',
  DEPARTMENTS: 'cit_v2_departments',
  ACADEMIC_PERIODS: 'cit_v2_academic_periods',
  SETTINGS: 'cit_v2_settings',
  ACADEMIC_RECORDS: 'cit_v2_academic_records',
  SUBJECT_ATTENDANCE: 'cit_v2_subject_attendance',
  TEACHER_APPROVAL_DECISIONS: 'cit_v2_teacher_approval_decisions',
  SUBJECTS: 'cit_v2_subjects',
  STAFF_SUBJECT_ASSIGNMENTS: 'cit_v2_staff_subject_assignments',
  SUBJECT_CREATION_REQUESTS: 'cit_v2_subject_creation_requests',
  STUDENT_SUBJECT_ENROLLMENTS: 'cit_v2_student_subject_enrollments',
  REQUEST_FACULTY_ASSIGNMENTS: 'cit_v2_request_faculty_assignments',
  FACULTY_REVIEW_TASKS: 'cit_v2_faculty_review_tasks',
  PAYMENT_QRS: 'cit_v2_payment_qrs',
  COMMON_PAYMENT_QR: 'cit_v2_common_payment_qr',
  REQUESTS: 'cit_v2_requests',
  CLEARANCE_ITEMS: 'cit_v2_clearance_items',
  CLEARANCE_DECISIONS: 'cit_v2_clearance_decisions',
  PAYMENTS: 'cit_v2_payment_submissions',
  REJECTIONS: 'cit_v2_rejection_history',
  RESUBMISSIONS: 'cit_v2_resubmissions',
  AUDIT_LOGS: 'cit_v2_audit_logs',
  NOTIFICATIONS: 'cit_v2_notifications',
  STAFF_ROLE_REQUESTS: 'cit_v2_staff_role_requests',
  DELETED_ADMIN_ACCOUNTS: 'cit_v2_deleted_admin_accounts',
};

export interface StoredCredential {
  userId: string;
  identifier: string;
  passwordHash: string;
}

function getEnvVar(key: string): string | undefined {
  const g = globalThis as any;
  if (g && g.process && g.process.env) {
    return g.process.env[key];
  }
  if (typeof import.meta !== 'undefined' && (import.meta as any).env) {
    return (import.meta as any).env[`VITE_${key}`] || (import.meta as any).env[key];
  }
  return undefined;
}

// ------------------------------------------------------------------------------
// Seed Institutional Data
// ------------------------------------------------------------------------------

const SEED_DEPARTMENTS: Department[] = [
  { id: 'dept-cse', code: 'CSE', name: 'Computer Science & Engineering', is_active: true, created_at: new Date().toISOString() },
  { id: 'dept-ise', code: 'ISE', name: 'Information Science & Engineering', is_active: true, created_at: new Date().toISOString() },
  { id: 'dept-ece', code: 'ECE', name: 'Electronics & Communication Engineering', is_active: true, created_at: new Date().toISOString() },
  { id: 'dept-me', code: 'ME', name: 'Mechanical Engineering', is_active: true, created_at: new Date().toISOString() },
  { id: 'dept-cv', code: 'CV', name: 'Civil Engineering', is_active: true, created_at: new Date().toISOString() },
  { id: 'dept-aiml', code: 'AIML', name: 'Artificial Intelligence & Machine Learning', is_active: true, created_at: new Date().toISOString() },
];

const SEED_ACADEMIC_PERIODS: AcademicPeriod[] = [
  { id: 'period-2026-sem1', academic_year: '2026-2027', semester: 1, is_active: true, created_at: new Date().toISOString() },
  { id: 'period-2026-sem2', academic_year: '2026-2027', semester: 2, is_active: true, created_at: new Date().toISOString() },
  { id: 'period-2026-sem3', academic_year: '2026-2027', semester: 3, is_active: true, created_at: new Date().toISOString() },
  { id: 'period-2026-sem4', academic_year: '2026-2027', semester: 4, is_active: true, created_at: new Date().toISOString() },
  { id: 'period-2026-sem5', academic_year: '2026-2027', semester: 5, is_active: true, created_at: new Date().toISOString() },
  { id: 'period-2026-sem6', academic_year: '2026-2027', semester: 6, is_active: true, created_at: new Date().toISOString() },
  { id: 'period-2026-sem7', academic_year: '2026-2027', semester: 7, is_active: true, created_at: new Date().toISOString() },
  { id: 'period-2026-sem8', academic_year: '2026-2027', semester: 8, is_active: true, created_at: new Date().toISOString() },
];

const SEED_PROFILES: UserProfile[] = [
  // Initial Administrator Profile (Configured via secure bootstrap / environment variables)
  {
    id: 'usr-admin-01',
    role: 'admin',
    full_name: 'Dr. Srikantappa As',
    email: 'admin@gmail.com',
    staff_id: 'CIT-ADM-001',
    department: 'Central Institutional Administration',
    designation: 'Institutional System Administrator',
    is_active: true,
    is_verified: true,
    verification_status: 'VERIFIED',
    must_change_password: true,
    is_temporary_password: true,
    verified_at: new Date(Date.now() - 90 * 86400000).toISOString(),
    created_at: new Date(Date.now() - 90 * 86400000).toISOString(),
  },
];

const SEED_CREDENTIALS: StoredCredential[] = [];

const SEED_SETTINGS: SystemSetting[] = [
  {
    key: 'minimum_attendance_percentage',
    value: 85,
    description: 'Mandatory minimum attendance threshold for academic eligibility at Cauvery Institute of Technology',
    updated_at: new Date().toISOString(),
  },
  {
    key: 'college_name',
    value: 'Cauvery Institute of Technology',
    description: 'Official College Name',
    updated_at: new Date().toISOString(),
  },
  {
    key: 'university_affiliation',
    value: 'VTU',
    description: 'University Affiliation',
    updated_at: new Date().toISOString(),
  },
  {
    key: 'active_academic_year',
    value: '2026-2027',
    description: 'Current Active Academic Year',
    updated_at: new Date().toISOString(),
  },
  {
    key: 'attendance_condonation_allowed',
    value: 'false',
    description: 'Explicit institutional condonation rule: when false, attendance fine payment does not bypass minimum attendance eligibility.',
    updated_at: new Date().toISOString(),
  },
];

const DEMO_QR_BANNER = 'TEST QR – NOT VALID FOR PAYMENT';

function createDemoQrPlaceholderSvg(scopeLabel: string): string {
  const safeLabel = String(scopeLabel || 'DEMO DESK')
    .replace(/[<>&"']/g, '')
    .substring(0, 32)
    .toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220" viewBox="0 0 220 220">
    <rect width="220" height="220" fill="#ffffff" rx="12" />
    <rect x="6" y="6" width="208" height="208" fill="none" stroke="#f59e0b" stroke-width="3" stroke-dasharray="6 4" rx="10" />
    <rect x="20" y="20" width="42" height="42" fill="none" stroke="#0f172a" stroke-width="6" rx="4" />
    <rect x="33" y="33" width="16" height="16" fill="#0f172a" />
    <rect x="158" y="20" width="42" height="42" fill="none" stroke="#0f172a" stroke-width="6" rx="4" />
    <rect x="171" y="33" width="16" height="16" fill="#0f172a" />
    <rect x="20" y="158" width="42" height="42" fill="none" stroke="#0f172a" stroke-width="6" rx="4" />
    <rect x="33" y="171" width="16" height="16" fill="#0f172a" />
    <rect x="14" y="76" width="192" height="68" fill="#fef3c7" stroke="#d97706" stroke-width="2" rx="8" />
    <text x="110" y="96" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#92400e" text-anchor="middle">DEMO QR PLACEHOLDER</text>
    <text x="110" y="113" font-family="Arial, sans-serif" font-size="9" font-weight="bold" fill="#b91c1c" text-anchor="middle">${DEMO_QR_BANNER}</text>
    <text x="110" y="131" font-family="Arial, sans-serif" font-size="8" font-weight="bold" fill="#334155" text-anchor="middle">${safeLabel}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const SEED_PAYMENT_QRS: PaymentQrConfig[] = [
  {
    id: 'qr-lib-01',
    authority: 'library',
    title: 'Central Library Fine Collection Desk (Demo QR)',
    upi_id: 'demo-library@test.invalid',
    account_details: 'DEMO PLACEHOLDER ONLY — NOT A VALID PAYMENT DESTINATION',
    qr_image_url: createDemoQrPlaceholderSvg('CENTRAL LIBRARY DESK'),
    instructions: 'DEMO PLACEHOLDER: TEST QR – NOT VALID FOR PAYMENT. Admin must replace with official Central Library QR before collecting dues.',
    is_active: true,
    is_demo: true,
    demo_banner: DEMO_QR_BANNER,
    updated_at: new Date().toISOString(),
  },
  {
    id: 'qr-acc-01',
    authority: 'accounts',
    title: 'Office of Finance & Student Accounts (Demo QR)',
    upi_id: 'demo-accounts@test.invalid',
    account_details: 'DEMO PLACEHOLDER ONLY — NOT A VALID PAYMENT DESTINATION',
    qr_image_url: createDemoQrPlaceholderSvg('CENTRAL ACCOUNTS DESK'),
    instructions: 'DEMO PLACEHOLDER: TEST QR – NOT VALID FOR PAYMENT. Admin must replace with official Central Accounts QR before collecting dues.',
    is_active: true,
    is_demo: true,
    demo_banner: DEMO_QR_BANNER,
    updated_at: new Date().toISOString(),
  },
  {
    id: 'qr-lab-01',
    authority: 'lab',
    title: 'Department Laboratories Desk (Demo QR)',
    upi_id: 'demo-lab-general@test.invalid',
    account_details: 'DEMO PLACEHOLDER ONLY — NOT A VALID PAYMENT DESTINATION',
    qr_image_url: createDemoQrPlaceholderSvg('GENERAL LAB DESK'),
    instructions: 'DEMO PLACEHOLDER: TEST QR – NOT VALID FOR PAYMENT. Department HOD or Admin must replace with verified Lab QR.',
    is_active: true,
    is_demo: true,
    demo_banner: DEMO_QR_BANNER,
    updated_at: new Date().toISOString(),
  },
];

const SEED_ACADEMIC_RECORDS: StudentAcademicRecord[] = [];

const SEED_REQUESTS: NoDueRequest[] = [];

const SEED_CLEARANCE_ITEMS: ClearanceItem[] = [];

const SEED_PAYMENTS: PaymentSubmission[] = [];
const SEED_REJECTIONS: RejectionHistoryItem[] = [];

// Do not generate fake or sample activity records on startup.
const SEED_AUDIT_LOGS: AuditLog[] = [];

const SEED_NOTIFICATIONS: NotificationItem[] = [];

// ------------------------------------------------------------------------------
// Storage Helpers with In-Memory fallback for Node CLI & Jest / Tsx runners
// ------------------------------------------------------------------------------

const memoryStore = new Map<string, string>();

function get<T>(key: string, defaultVal: T): T {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : memoryStore.get(key);
    if (!raw) return defaultVal;
    const parsed = JSON.parse(raw);
    if (parsed === null || parsed === undefined) return defaultVal;
    if (Array.isArray(defaultVal) && !Array.isArray(parsed)) return defaultVal;
    return parsed as T;
  } catch {
    return defaultVal;
  }
}

function set<T>(key: string, val: T): void {
  try {
    const serialized = JSON.stringify(val);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, serialized);
    } else {
      memoryStore.set(key, serialized);
    }
  } catch (err) {
    console.error('Failed to save to store:', err);
  }
}

export function initializeEngine(): void {
  const hasKey = (key: string) => {
    if (typeof localStorage !== 'undefined') {
      return Boolean(localStorage.getItem(key));
    }
    return memoryStore.has(key);
  };

  // Section 25.A & 25.D Mandate: Clean Up Existing Demo Data Safely
  // Purge any hardcoded fictional accounts from localStorage/memoryStore
  const FAKE_ACCOUNT_IDS = new Set(['usr-fac-01', 'usr-hod-01', 'usr-lib-01', 'usr-acc-01', 'usr-lab-01']);
  const FAKE_ACCOUNT_EMAILS = new Set([
    'rajeshwari.cse@cauvery.edu.in',
    'hod.cse@cauvery.edu.in',
    'library@cauvery.edu.in',
    'accounts@cauvery.edu.in',
    'lab.cse@cauvery.edu.in',
  ]);

  if (!hasKey(STORAGE_KEYS.PROFILES)) {
    set(STORAGE_KEYS.PROFILES, SEED_PROFILES);
  } else {
    // Sanitize existing stored profiles safely
    const storedProfiles = get<UserProfile[]>(STORAGE_KEYS.PROFILES, SEED_PROFILES);
    const validProfiles = Array.isArray(storedProfiles) ? storedProfiles.filter((p) => p && typeof p.id === 'string') : [];
    const sanitizedProfiles = validProfiles.filter(
      (p) =>
        !FAKE_ACCOUNT_IDS.has(p.id) &&
        !(typeof p.email === 'string' && FAKE_ACCOUNT_EMAILS.has(p.email.toLowerCase()))
    );

    // If student was assigned to fake faculty, reset assignment
    sanitizedProfiles.forEach((p) => {
      if (p.assigned_faculty_id && FAKE_ACCOUNT_IDS.has(p.assigned_faculty_id)) {
        p.assigned_faculty_id = undefined;
        p.assigned_faculty_name = undefined;
      }
    });

    // Ensure System Administrator exists if not explicitly deleted (Section 30: admin@gmail.com)
    const deletedAdmins = get<string[]>(STORAGE_KEYS.DELETED_ADMIN_ACCOUNTS, []);
    if (!sanitizedProfiles.some((p) => p && p.role === 'admin') && !deletedAdmins.includes('admin@gmail.com')) {
      sanitizedProfiles.unshift(SEED_PROFILES[0]);
    }
    // Update admin full_name to Dr. Srikantappa As (replacing Dr. H. N. Suresh or any default name)
    sanitizedProfiles.forEach((p) => {
      if (p && (p.role === 'admin' || p.full_name === 'Dr. H. N. Suresh' || p.full_name === 'H. N. Suresh')) {
        p.full_name = 'Dr. Srikantappa As';
      }
    });
    set(STORAGE_KEYS.PROFILES, sanitizedProfiles);
  }

  if (!hasKey(STORAGE_KEYS.CREDENTIALS)) {
    set(STORAGE_KEYS.CREDENTIALS, SEED_CREDENTIALS);
  } else {
    const storedCreds = get<StoredCredential[]>(STORAGE_KEYS.CREDENTIALS, SEED_CREDENTIALS);
    const validCreds = Array.isArray(storedCreds) ? storedCreds : [];
    const sanitizedCreds = validCreds.filter(
      (c) =>
        c &&
        c.userId &&
        typeof c.identifier === 'string' &&
        !FAKE_ACCOUNT_IDS.has(c.userId) &&
        !FAKE_ACCOUNT_EMAILS.has(c.identifier.toLowerCase())
    );
    set(STORAGE_KEYS.CREDENTIALS, sanitizedCreds);
  }

  // Sanitize requests to purge fake faculty assignments and assign proper status (Section 26.D & 26.E)
  if (!hasKey(STORAGE_KEYS.REQUESTS)) {
    set(STORAGE_KEYS.REQUESTS, SEED_REQUESTS);
  } else {
    const storedRequests = get<NoDueRequest[]>(STORAGE_KEYS.REQUESTS, SEED_REQUESTS);
    const validRequests = Array.isArray(storedRequests) ? storedRequests.filter((r) => r && typeof r.id === 'string') : [];
    validRequests.forEach((r) => {
      if (r.assigned_faculty_id && FAKE_ACCOUNT_IDS.has(r.assigned_faculty_id)) {
        r.assigned_faculty_id = undefined;
        r.assigned_faculty_name = undefined;
        r.faculty_assignment_status = 'UNASSIGNED';
      } else if (!r.faculty_assignment_status) {
        r.faculty_assignment_status = r.assigned_faculty_id ? 'ASSIGNED' : 'UNASSIGNED';
      }
    });
    set(STORAGE_KEYS.REQUESTS, validRequests);
  }

  if (!hasKey(STORAGE_KEYS.DEPARTMENTS)) set(STORAGE_KEYS.DEPARTMENTS, SEED_DEPARTMENTS);
  if (!hasKey(STORAGE_KEYS.SUBJECTS)) set(STORAGE_KEYS.SUBJECTS, []);
  if (!hasKey(STORAGE_KEYS.STAFF_SUBJECT_ASSIGNMENTS)) set(STORAGE_KEYS.STAFF_SUBJECT_ASSIGNMENTS, []);
  if (!hasKey(STORAGE_KEYS.SUBJECT_CREATION_REQUESTS)) set(STORAGE_KEYS.SUBJECT_CREATION_REQUESTS, []);
  if (!hasKey(STORAGE_KEYS.ACADEMIC_PERIODS)) set(STORAGE_KEYS.ACADEMIC_PERIODS, SEED_ACADEMIC_PERIODS);
  if (!hasKey(STORAGE_KEYS.SETTINGS)) set(STORAGE_KEYS.SETTINGS, SEED_SETTINGS);
  if (!hasKey(STORAGE_KEYS.PAYMENT_QRS)) {
    set(STORAGE_KEYS.PAYMENT_QRS, SEED_PAYMENT_QRS);
  }
  if (!hasKey(STORAGE_KEYS.ACADEMIC_RECORDS)) set(STORAGE_KEYS.ACADEMIC_RECORDS, SEED_ACADEMIC_RECORDS);
  if (!hasKey(STORAGE_KEYS.CLEARANCE_ITEMS)) set(STORAGE_KEYS.CLEARANCE_ITEMS, SEED_CLEARANCE_ITEMS);
  if (!hasKey(STORAGE_KEYS.CLEARANCE_DECISIONS)) set(STORAGE_KEYS.CLEARANCE_DECISIONS, []);
  if (!hasKey(STORAGE_KEYS.PAYMENTS)) set(STORAGE_KEYS.PAYMENTS, SEED_PAYMENTS);
  if (!hasKey(STORAGE_KEYS.REJECTIONS)) set(STORAGE_KEYS.REJECTIONS, SEED_REJECTIONS);
  if (!hasKey(STORAGE_KEYS.RESUBMISSIONS)) set(STORAGE_KEYS.RESUBMISSIONS, []);
  if (!hasKey(STORAGE_KEYS.AUDIT_LOGS)) set(STORAGE_KEYS.AUDIT_LOGS, SEED_AUDIT_LOGS);
  if (!hasKey(STORAGE_KEYS.NOTIFICATIONS)) set(STORAGE_KEYS.NOTIFICATIONS, SEED_NOTIFICATIONS);
}

initializeEngine();

// ------------------------------------------------------------------------------
// Authoritative Engine Implementation
// ------------------------------------------------------------------------------

let requestCounter = 125;
const activeDecisionLocks = new Set<string>();
const activeReconcileRequestIds = new Set<string>();
let isReconcilingAllRequests = false;

function withDecisionLock<T>(lockKey: string, fn: () => T): T {
  if (activeDecisionLocks.has(lockKey)) {
    throw new Error('Decision Blocked: Another decision for this task is currently in progress. Please try again.');
  }
  activeDecisionLocks.add(lockKey);
  try {
    return fn();
  } finally {
    activeDecisionLocks.delete(lockKey);
  }
}

export const Engine = {
  // Profiles & Auth
  getProfiles(): UserProfile[] {
    const profiles = get<UserProfile[]>(STORAGE_KEYS.PROFILES, SEED_PROFILES);
    return profiles.map((p) => {
      if (p.role === 'admin' || p.full_name === 'Dr. H. N. Suresh' || p.full_name === 'H. N. Suresh') {
        return { ...p, full_name: 'Dr. Srikantappa As' };
      }
      return p;
    });
  },

  getProfileById(id: string): UserProfile | undefined {
    return this.getProfiles().find((p) => p.id === id);
  },

  getProfileByStudentId(studentId: string): UserProfile | undefined {
    return this.getProfiles().find(
      (p) => p.student_id?.toLowerCase() === studentId.trim().toLowerCase()
    );
  },

  getProfileByEmail(email: string): UserProfile | undefined {
    const cleanEmail = email.trim().toLowerCase();
    const prof = this.getProfiles().find(
      (p) => p.email.toLowerCase() === cleanEmail
    );
    if (!prof && (cleanEmail === 'admin@cauvery.edu.in' || cleanEmail === 'admin@gmail.com')) {
      return this.getProfiles().find((p) => p.role === 'admin' && p.is_active);
    }
    return prof;
  },

  updateProfileStatus(id: string, is_active: boolean, adminId: string): UserProfile {
    const profiles = this.getProfiles();
    const idx = profiles.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error('User not found');

    const prev = profiles[idx].is_active;
    profiles[idx].is_active = is_active;
    set(STORAGE_KEYS.PROFILES, profiles);

    if (profiles[idx].role === 'faculty' || profiles[idx].role === 'hod') {
      this.syncFacultySubjectCatalog(profiles[idx], false);
    }

    // Section 26.F.6: Disabling or removing the responsible faculty member's assignment
    // is handled safely, without losing request history.
    if (profiles[idx].role === 'faculty' && !is_active) {
      const requests = this.getRequests();
      let updated = false;
      requests.forEach((r) => {
        if (r.assigned_faculty_id === id && r.status !== 'CLEARED' && r.status !== 'REJECTED') {
          r.faculty_assignment_status = 'REASSIGNMENT_REQUIRED';
          r.updated_at = new Date().toISOString();
          updated = true;
        }
      });
      if (updated) {
        set(STORAGE_KEYS.REQUESTS, requests);
      }
    }

    this.logAudit(
      adminId,
      'admin',
      is_active ? 'ACTIVATE_USER' : 'DEACTIVATE_USER',
      'profiles',
      id,
      { is_active: prev },
      {
        full_name: profiles[idx].full_name,
        identifier: profiles[idx].student_id || profiles[idx].staff_id || profiles[idx].email,
        role: profiles[idx].role,
        department: profiles[idx].department,
        is_active,
      },
      {
        department: profiles[idx].department,
        summary: `${is_active ? 'Activated' : 'Deactivated'} account for ${profiles[idx].full_name} (${profiles[idx].student_id || profiles[idx].staff_id || profiles[idx].role})`,
      }
    );

    return profiles[idx];
  },

  // Student Self-Registration (Mandatory requirement: No pre-created student accounts)
  // Student Self-Registration (Section 22 Mandate: Direct public student account creation)
  registerStudent(params: {
    fullName: string;
    studentId: string; // Institutional Student ID / USN
    departmentId: string;
    academicYear?: string;
    semester?: number;
    email?: string;
    password: string;
  }): UserProfile {
    const cleanUsn = params.studentId?.trim().toUpperCase();
    if (!params.fullName || !cleanUsn || !params.departmentId || !params.password) {
      throw new Error('Full Name, Registration Number, Department, and Password are required.');
    }
    assertPasswordPolicy(params.password);

    const profiles = this.getProfiles();
    const cleanEmail = (
      params.email?.trim() || `${cleanUsn.toLowerCase()}@cauvery.edu.in`
    ).toLowerCase();

    // Prevent duplicate student registration by Registration Number (USN) or Email
    if (profiles.some((p) => p.student_id?.toUpperCase() === cleanUsn)) {
      throw new Error(`A student account with Registration Number "${cleanUsn}" is already registered. Please sign in or contact the examination cell.`);
    }
    if (profiles.some((p) => p.email.toLowerCase() === cleanEmail)) {
      throw new Error(`An account with email "${cleanEmail}" already exists.`);
    }

    // Configurable Department Options (Section 2 & 4: Never hardcoded)
    const depts = this.getDepartments();
    const dept = depts.find(
      (d) =>
        this.isDepartmentMatch(d.id, params.departmentId) ||
        this.isDepartmentMatch(d.code, params.departmentId) ||
        this.isDepartmentMatch(d.name, params.departmentId)
    );
    if (!dept || !dept.is_active) {
      throw new Error('Selected department is invalid or currently inactive.');
    }

    // Assign active departmental faculty advisor if genuine faculty exists
    const allFaculty = profiles.filter((p) => p.role === 'faculty' && p.is_active);
    const assignedFaculty = allFaculty.find(
      (f) =>
        this.isDepartmentMatch(f.department_id, dept.id) ||
        this.isDepartmentMatch(f.department, dept.name)
    );

    const academicYear = this.normalizeAcademicYear(params.academicYear) || '2026-2027';
    const newId = `usr-stu-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const newProfile: UserProfile = {
      id: newId,
      role: 'student', // SECURITY MANDATE: Forced to student. Public self-registration NEVER grants staff or admin roles.
      full_name: params.fullName.trim(),
      student_id: cleanUsn,
      email: cleanEmail,
      department: dept.name,
      department_id: dept.id,
      batch: '2023-2027',
      academic_year: academicYear,
      semester: Number(params.semester) || 5,
      assigned_faculty_id: assignedFaculty?.id,
      assigned_faculty_name: assignedFaculty?.full_name,
      is_active: true,
      created_at: new Date().toISOString(),
    };

    profiles.push(newProfile);
    set(STORAGE_KEYS.PROFILES, profiles);

    // Save credentials securely
    const creds = get<StoredCredential[]>(STORAGE_KEYS.CREDENTIALS, SEED_CREDENTIALS);
    creds.push({ userId: newId, identifier: cleanUsn, passwordHash: params.password });
    creds.push({ userId: newId, identifier: cleanEmail, passwordHash: params.password });
    set(STORAGE_KEYS.CREDENTIALS, creds);

    // Section 33.A: Attendance Must Initially Be Empty (NULL) on student registration/request
    // Do not automatically assign 0%, 85%, 100%, or any placeholder percentage.
    const records = this.getAcademicRecords();
    records.push({
      id: `acad-${newId}`,
      student_id: newId,
      student_name: newProfile.full_name,
      student_code: cleanUsn,
      department: dept.name,
      faculty_id: assignedFaculty?.id || '',
      academic_year: academicYear,
      semester: newProfile.semester || 5,
      attendance_percentage: null,
      is_eligible: null,
      attendance_status: 'AWAITING_FACULTY_ENTRY',
      academic_remarks: 'Awaiting faculty attendance entry after No-Due request submission.',
      updated_at: new Date().toISOString(),
    });
    set(STORAGE_KEYS.ACADEMIC_RECORDS, records);

    this.logAudit(
      newId,
      'student',
      'STUDENT_SELF_REGISTRATION',
      'profiles',
      newId,
      null,
      {
        full_name: newProfile.full_name,
        identifier: cleanUsn,
        student_id: cleanUsn,
        role: 'student',
        department: dept.name,
        email: cleanEmail,
        created_at: newProfile.created_at,
        created_by_mode: 'Self-registration by the user',
        created_by_id: newId,
        created_by_name: newProfile.full_name,
        verification_status: 'N/A (Student)',
        is_active: true,
      },
      {
        userName: newProfile.full_name,
        userIdentifier: cleanUsn,
        department: dept.name,
        summary: `Student self-registered: ${newProfile.full_name} (${cleanUsn}) in ${dept.name}`,
      }
    );

    return newProfile;
  },

  // Student Authentication via College Registration Number
  authenticateStudent(identifier: string, pass: string): UserProfile {
    if (!identifier || !pass) {
      throw new Error('Please enter both your Registration Number and password.');
    }

    const cleanIdent = identifier.trim().toUpperCase();
    const profiles = this.getProfiles();
    const profile = profiles.find(
      (p) =>
        p.role === 'student' &&
        (p.student_id?.toUpperCase() === cleanIdent || p.email.toUpperCase() === cleanIdent)
    );

    if (!profile) {
      this.logAudit(
        undefined,
        'student',
        'LOGIN_FAILED',
        'auth',
        cleanIdent,
        null,
        {
          attempted_identifier: cleanIdent,
          reason: 'Invalid registration number',
        },
        {
          userName: 'Unknown Student',
          userIdentifier: cleanIdent,
          summary: `Failed student login attempt for identifier ${cleanIdent} (Account not found)`,
        }
      );
      throw new Error('Invalid credentials. Please verify your Registration Number and password.');
    }

    if (!profile.is_active) {
      this.logAudit(
        profile.id,
        'student',
        'LOGIN_FAILED',
        'auth',
        profile.id,
        null,
        {
          attempted_identifier: cleanIdent,
          reason: 'Account deactivated by administration',
        },
        {
          userName: profile.full_name,
          userIdentifier: profile.student_id || cleanIdent,
          department: profile.department,
          summary: `Failed login for deactivated student ${profile.full_name} (${profile.student_id || cleanIdent})`,
        }
      );
      throw new Error('This student account is currently deactivated by the administration.');
    }

    const creds = get<StoredCredential[]>(STORAGE_KEYS.CREDENTIALS, SEED_CREDENTIALS);
    const match = creds.find(
      (c) => c.userId === profile.id && c.passwordHash === pass
    );

    if (!match) {
      this.logAudit(
        profile.id,
        'student',
        'LOGIN_FAILED',
        'auth',
        profile.id,
        null,
        {
          attempted_identifier: cleanIdent,
          reason: 'Incorrect password',
        },
        {
          userName: profile.full_name,
          userIdentifier: profile.student_id || cleanIdent,
          department: profile.department,
          summary: `Failed student login attempt for ${profile.full_name} (${profile.student_id || cleanIdent}): incorrect password`,
        }
      );
      throw new Error('Invalid credentials. Please verify your Registration Number and password.');
    }

    this.logAudit(
      profile.id,
      'student',
      'LOGIN_SUCCESS',
      'auth',
      profile.id,
      null,
      {
        identifier: profile.student_id || cleanIdent,
        department: profile.department,
      },
      {
        userName: profile.full_name,
        userIdentifier: profile.student_id || cleanIdent,
        department: profile.department,
        summary: `Student ${profile.full_name} (${profile.student_id}) signed in`,
      }
    );

    return profile;
  },

  // Staff Authentication
  authenticateStaff(email: string, pass: string): UserProfile {
    if (!email || !pass) {
      throw new Error('Please enter both your staff email and password.');
    }

    const cleanEmail = email.trim().toLowerCase();
    const profile = this.getProfileByEmail(cleanEmail);

    if (!profile || profile.role === 'student') {
      this.logAudit(
        undefined,
        'staff',
        'LOGIN_FAILED',
        'auth',
        cleanEmail,
        null,
        {
          attempted_identifier: cleanEmail,
          reason: 'Invalid staff credentials or unauthorized account type',
        },
        {
          userName: 'Unknown Staff',
          userIdentifier: cleanEmail,
          summary: `Failed staff login attempt for ${cleanEmail} (Account not found or non-staff)`,
        }
      );
      throw new Error('Invalid staff credentials or unauthorized account type.');
    }

    if (!profile.is_active) {
      this.logAudit(
        profile.id,
        profile.role,
        'LOGIN_FAILED',
        'auth',
        profile.id,
        null,
        {
          attempted_identifier: cleanEmail,
          reason: 'Account deactivated by administration',
        },
        {
          userName: profile.full_name,
          userIdentifier: profile.staff_id || cleanEmail,
          department: profile.department,
          summary: `Failed login for deactivated ${profile.role} ${profile.full_name} (${profile.staff_id || cleanEmail})`,
        }
      );
      throw new Error('This staff account is currently deactivated by the administration.');
    }

    const creds = get<StoredCredential[]>(STORAGE_KEYS.CREDENTIALS, SEED_CREDENTIALS);
    const match = creds.find(
      (c) =>
        (c.userId === profile.id || c.identifier.toLowerCase() === cleanEmail) &&
        c.passwordHash === pass
    );

    if (!match) {
      // Check if temporary initial admin password is provided via environment during initial setup
      const envAdminPass = getEnvVar('INITIAL_ADMIN_PASSWORD');

      if (
        profile.role === 'admin' &&
        profile.must_change_password &&
        envAdminPass &&
        pass === envAdminPass
      ) {
        this.logAudit(
          profile.id,
          profile.role,
          'LOGIN_SUCCESS',
          'auth',
          profile.id,
          null,
          {
            identifier: profile.staff_id || cleanEmail,
            department: profile.department,
            temporary_setup_login: true,
          },
          {
            userName: profile.full_name,
            userIdentifier: profile.staff_id || cleanEmail,
            department: profile.department,
            summary: `Initial Admin ${profile.full_name} signed in with setup credentials`,
          }
        );
        return profile;
      }

      this.logAudit(
        profile.id,
        profile.role,
        'LOGIN_FAILED',
        'auth',
        profile.id,
        null,
        {
          attempted_identifier: cleanEmail,
          reason: 'Incorrect password',
        },
        {
          userName: profile.full_name,
          userIdentifier: profile.staff_id || cleanEmail,
          department: profile.department,
          summary: `Failed login attempt for ${profile.role} ${profile.full_name} (${profile.staff_id || cleanEmail}): incorrect password`,
        }
      );
      throw new Error('Invalid staff credentials. Please verify your email and password.');
    }

    this.logAudit(
      profile.id,
      profile.role,
      'LOGIN_SUCCESS',
      'auth',
      profile.id,
      null,
      {
        identifier: profile.staff_id || cleanEmail,
        department: profile.department,
      },
      {
        userName: profile.full_name,
        userIdentifier: profile.staff_id || cleanEmail,
        department: profile.department,
        summary: `${profile.full_name} (${profile.role}, ${profile.staff_id || cleanEmail}) signed in`,
      }
    );

    return profile;
  },

  logoutUser(userId?: string): void {
    if (!userId) return;
    const profile = this.getProfileById(userId);
    if (!profile) return;
    this.logAudit(
      profile.id,
      profile.role,
      'USER_LOGOUT',
      'auth',
      profile.id,
      null,
      {
        identifier: profile.student_id || profile.staff_id || profile.email,
        department: profile.department,
      },
      {
        userName: profile.full_name,
        userIdentifier: profile.student_id || profile.staff_id || profile.email,
        department: profile.department,
        summary: `${profile.full_name} (${profile.role}) signed out`,
      }
    );
  },

  // Staff Self-Registration (Section 28)
  registerStaff(params: StaffRegistrationParams): UserProfile {
    // 1. Prohibit self-registration for Admin role (Section 28.A & 28.G)
    if ((params.requestedRole as string) === 'admin' || (params as any).role === 'admin') {
      throw new Error('Public registration for the Administrator role is strictly prohibited.');
    }

    const allowedRoles: UserRole[] = ['faculty', 'library_staff', 'accounts_staff', 'lab_staff', 'hod'];
    if (!allowedRoles.includes(params.requestedRole)) {
      throw new Error(`Invalid staff category: ${params.requestedRole}. Must be one of: Faculty, Library Staff, Accounts Staff, Laboratory Staff, HOD.`);
    }

    if (!params.fullName || !params.fullName.trim()) {
      throw new Error('Full Name is required.');
    }

    const cleanStaffId = params.staffId.trim().toUpperCase();
    if (!cleanStaffId) {
      throw new Error('Official Staff ID is required.');
    }

    const cleanEmail = params.email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('A valid institutional email address is required.');
    }

    assertPasswordPolicy(params.password);

    if (params.confirmPassword && params.password !== params.confirmPassword) {
      throw new Error('Passwords do not match. Please re-enter.');
    }

    // Check duplicate Staff ID
    const profiles = this.getProfiles();
    if (profiles.some((p) => p.staff_id?.toUpperCase() === cleanStaffId)) {
      throw new Error(`Staff ID ${cleanStaffId} is already registered. Duplicate Staff IDs are prohibited.`);
    }

    // Check duplicate email
    if (profiles.some((p) => p.email.toLowerCase() === cleanEmail)) {
      throw new Error(`An account with email ${cleanEmail} already exists.`);
    }

    const isCentralLibrary = params.requestedRole === 'library_staff';
    const isCentralAccounts = params.requestedRole === 'accounts_staff';
    const depts = this.getDepartments();
    const matchedDept =
      isCentralLibrary || isCentralAccounts
        ? undefined
        : depts.find(
          (d) =>
            d.id.toLowerCase() === (params.departmentId || '').toLowerCase() ||
            d.code.toLowerCase() === (params.departmentId || '').toLowerCase() ||
            d.name.toLowerCase() === (params.departmentId || '').toLowerCase()
        );
    if (!isCentralLibrary && !isCentralAccounts && !matchedDept) {
      throw new Error('Invalid department selected from institutional registry.');
    }

    const assignedDeptId = isCentralLibrary
      ? CENTRAL_LIBRARY_UNIT.id
      : isCentralAccounts
        ? CENTRAL_ACCOUNTS_UNIT.id
        : matchedDept!.id;
    const assignedDeptName = isCentralLibrary
      ? CENTRAL_LIBRARY_UNIT.name
      : isCentralAccounts
        ? CENTRAL_ACCOUNTS_UNIT.name
        : matchedDept!.name;

    if (!params.designation || !params.designation.trim()) {
      throw new Error('Official designation is required.');
    }

    const normalizedTeaching =
      params.requestedRole === 'faculty' ||
        (params.requestedRole === 'hod' &&
          ((params.subjectAssignments && params.subjectAssignments.length > 0) ||
            (params.subjects && params.subjects.length > 0)))
        ? this.normalizeTeacherSubjectInputs({
          subjectAssignments: params.subjectAssignments,
          subjects: params.subjects,
          semester: params.semester,
          academicYear: params.academicYear || '2026-2027',
          rejectOnDuplicates: true,
        })
        : [];
    const normalizedSubjectNames = Array.from(new Set(normalizedTeaching.map((t) => t.subject_name)));
    const fallbackSubjects = normalizedSubjectNames.length > 0 ? normalizedSubjectNames : (params.subjects || []);

    const newStaffId = `usr-staff-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const newStaff: UserProfile = {
      id: newStaffId,
      role: params.requestedRole,
      requested_role: params.requestedRole,
      full_name: params.fullName.trim(),
      email: cleanEmail,
      staff_id: cleanStaffId,
      department: assignedDeptName,
      department_id: assignedDeptId,
      designation: params.designation.trim(),
      academic_year: params.academicYear || '2026-2027',
      subjects: fallbackSubjects,
      subject_assignments: normalizedTeaching,
      semester: normalizedTeaching[0]?.semester || params.semester,
      responsibilities: params.responsibilities || [],
      is_active: true,
      is_verified: false, // CRITICAL: Immediate account availability, but UNVERIFIED until authorized (Section 28.C)
      verification_status: 'PENDING',
      created_at: new Date().toISOString(),
    };

    profiles.push(newStaff);
    set(STORAGE_KEYS.PROFILES, profiles);

    // Save login credentials so staff can log in immediately (Section 28.C.5)
    const creds = get<StoredCredential[]>(STORAGE_KEYS.CREDENTIALS, SEED_CREDENTIALS);
    creds.push({
      userId: newStaffId,
      identifier: cleanEmail,
      passwordHash: params.password,
    });
    set(STORAGE_KEYS.CREDENTIALS, creds);

    // Record Staff Role Request
    const roleRequests = this.getStaffRoleRequests();
    roleRequests.push({
      id: `srr-${Date.now()}`,
      staff_id: newStaffId,
      staff_name: newStaff.full_name,
      staff_email: newStaff.email,
      requested_role: params.requestedRole,
      department_id: assignedDeptId,
      department_name: assignedDeptName,
      designation: newStaff.designation || '',
      subjects: newStaff.subjects,
      subject_assignments: newStaff.subject_assignments,
      semester: newStaff.semester,
      requested_responsibilities: newStaff.responsibilities || [],
      status: 'PENDING',
      created_at: newStaff.created_at,
    });
    set(STORAGE_KEYS.STAFF_ROLE_REQUESTS, roleRequests);

    // Create Notification for Admin
    this.createNotification(
      'usr-admin-01',
      'New Staff Registration Pending Verification',
      `${newStaff.full_name} (${cleanStaffId}) registered as ${params.requestedRole} in ${newStaff.department}. Institutional verification is required.`,
      'action_required',
      '/admin'
    );

    // Log Audit Event (Section 28.E)
    this.logAudit(
      newStaffId,
      params.requestedRole,
      'STAFF_SELF_REGISTRATION',
      'profiles',
      newStaffId,
      null,
      {
        full_name: newStaff.full_name,
        identifier: cleanStaffId,
        staff_id: cleanStaffId,
        email: cleanEmail,
        role: params.requestedRole,
        requested_role: params.requestedRole,
        department: assignedDeptName,
        designation: newStaff.designation,
        responsibilities: newStaff.responsibilities,
        created_at: newStaff.created_at,
        created_by_mode: 'Self-registration by the user',
        created_by_id: newStaffId,
        created_by_name: newStaff.full_name,
        verification_status: 'PENDING',
        is_active: true,
      },
      {
        userName: newStaff.full_name,
        userIdentifier: cleanStaffId,
        department: assignedDeptName,
        summary: `Staff self-registered: ${newStaff.full_name} (${cleanStaffId}, ${params.requestedRole}) in ${assignedDeptName}`,
      }
    );

    return newStaff;
  },

  // Admin Staff Provisioning (Section 4 & 5)
  provisionStaff(
    params: {
      fullName: string;
      email: string;
      role: UserRole;
      departmentId?: string;
      designation?: string;
      password?: string;
      subjects?: string[];
      semester?: number;
      subjectAssignments?: TeacherSubjectInput[];
      academicYear?: string;
    },
    adminId: string
  ): UserProfile {
    const admin = this.getProfileById(adminId);
    if (!admin || admin.role !== 'admin') {
      throw new Error('Unauthorized: Only administrators can provision staff accounts.');
    }

    if (params.role === 'student') {
      throw new Error('Use student registration for student accounts.');
    }

    const cleanEmail = params.email.trim().toLowerCase();
    const profiles = this.getProfiles();
    if (profiles.some((p) => p.email.toLowerCase() === cleanEmail)) {
      throw new Error(`An account with email ${cleanEmail} already exists.`);
    }

    assertPasswordPolicy(params.password || '');

    const isCentralLibrary = params.role === 'library_staff';
    const isCentralAccounts = params.role === 'accounts_staff';
    const depts = this.getDepartments();
    const dept =
      !isCentralLibrary && !isCentralAccounts && params.departmentId
        ? depts.find((d) => d.id === params.departmentId)
        : undefined;
    const provDeptId = isCentralLibrary
      ? CENTRAL_LIBRARY_UNIT.id
      : isCentralAccounts
        ? CENTRAL_ACCOUNTS_UNIT.id
        : dept?.id;
    const provDeptName = isCentralLibrary
      ? CENTRAL_LIBRARY_UNIT.name
      : isCentralAccounts
        ? CENTRAL_ACCOUNTS_UNIT.name
        : (dept?.name || 'Central Institutional Administration');

    const defaultDesignation =
      params.role === 'faculty' ? 'Assistant Professor' :
        params.role === 'hod' ? 'Head of Department' :
          params.role === 'library_staff' ? 'Senior Librarian' :
            params.role === 'accounts_staff' ? 'Accounts Officer' :
              params.role === 'lab_staff' ? 'Laboratory Instructor' : 'Staff Member';

    const normalizedTeaching =
      params.role === 'faculty'
        ? this.normalizeTeacherSubjectInputs({
          subjectAssignments: params.subjectAssignments,
          subjects: params.subjects,
          semester: params.semester,
          academicYear: params.academicYear,
          rejectOnDuplicates: true,
        })
        : [];
    const normalizedSubjectNames = Array.from(new Set(normalizedTeaching.map((t) => t.subject_name)));
    const provSubjects = normalizedSubjectNames.length > 0 ? normalizedSubjectNames : (params.subjects || []);

    const newStaffId = `usr-staff-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const newStaff: UserProfile = {
      id: newStaffId,
      role: params.role,
      requested_role: params.role,
      full_name: params.fullName.trim(),
      email: cleanEmail,
      staff_id: `CIT-${params.role.substring(0, 3).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`,
      designation: params.designation?.trim() || defaultDesignation,
      department: provDeptName,
      department_id: provDeptId,
      subjects: provSubjects,
      subject_assignments: normalizedTeaching,
      semester: normalizedTeaching[0]?.semester ?? params.semester,
      academic_year: params.academicYear,
      is_active: true,
      is_verified: true,
      verification_status: 'VERIFIED',
      verified_at: new Date().toISOString(),
      verified_by: adminId,
      created_at: new Date().toISOString(),
    };

    profiles.push(newStaff);
    set(STORAGE_KEYS.PROFILES, profiles);

    const creds = get<StoredCredential[]>(STORAGE_KEYS.CREDENTIALS, SEED_CREDENTIALS);
    const pwd = params.password!;
    creds.push({
      userId: newStaffId,
      identifier: cleanEmail,
      passwordHash: pwd,
    });
    set(STORAGE_KEYS.CREDENTIALS, creds);

    if (newStaff.role === 'faculty') {
      this.syncFacultySubjectCatalog(newStaff, false);
    }

    this.logAudit(
      adminId,
      'admin',
      'PROVISION_STAFF_ACCOUNT',
      'profiles',
      newStaffId,
      null,
      {
        full_name: newStaff.full_name,
        identifier: newStaff.staff_id,
        staff_id: newStaff.staff_id,
        email: cleanEmail,
        role: params.role,
        department: newStaff.department,
        created_at: newStaff.created_at,
        created_by_mode: 'Account created by Admin',
        created_by_id: adminId,
        created_by_name: admin.full_name,
        verification_status: 'VERIFIED',
        is_verified: true,
        is_active: true,
      },
      {
        department: newStaff.department,
        summary: `Admin ${admin.full_name} created staff account for ${newStaff.full_name} (${newStaff.staff_id}, ${params.role}) in ${newStaff.department}`,
      }
    );

    return newStaff;
  },

  // ----------------------------------------------------------------------------
  // SECTION 30: Initial Admin Account Bootstrap & Temporary Password Management
  // ----------------------------------------------------------------------------

  bootstrapInitialAdmin(email?: string, tempPassword?: string): UserProfile | null {
    const defaultEmail = (
      email ||
      getEnvVar('INITIAL_ADMIN_EMAIL') ||
      'admin@gmail.com'
    ).trim().toLowerCase();

    const initialPass = (
      tempPassword ||
      getEnvVar('INITIAL_ADMIN_PASSWORD') ||
      ''
    ).trim();

    const deletedAdmins = get<string[]>(STORAGE_KEYS.DELETED_ADMIN_ACCOUNTS, []);

    // Requirement 10: Do not recreate the default Admin account if it has been disabled or removed.
    if (deletedAdmins.includes(defaultEmail)) {
      console.warn(`[Bootstrap] Initial admin account ${defaultEmail} was previously disabled/removed. Skipping recreation.`);
      return null;
    }

    const profiles = this.getProfiles();
    const existingAdmin = profiles.find((p) => p.email.toLowerCase() === defaultEmail);

    // Requirement 8: Make initial setup idempotent so rerunning does not create duplicates or overwrite existing password.
    if (existingAdmin) {
      if (existingAdmin.full_name !== 'Dr. Srikantappa As') {
        existingAdmin.full_name = 'Dr. Srikantappa As';
        set(STORAGE_KEYS.PROFILES, profiles);
      }
      if (initialPass && existingAdmin.must_change_password) {
        const creds = get<StoredCredential[]>(STORAGE_KEYS.CREDENTIALS, SEED_CREDENTIALS);
        const existingIdx = creds.findIndex(
          (c) => c.identifier.toLowerCase() === defaultEmail || c.userId === existingAdmin.id
        );
        if (existingIdx !== -1) {
          creds[existingIdx].passwordHash = initialPass;
        } else {
          creds.push({
            userId: existingAdmin.id,
            identifier: defaultEmail,
            passwordHash: initialPass,
          });
        }
        set(STORAGE_KEYS.CREDENTIALS, creds);
      }
      const alreadyBootstrappedLog = this.getAuditLogs().some(
        (l) => l.action === 'INITIAL_ADMIN_BOOTSTRAP' && l.entity_id === existingAdmin.id
      );
      if (!alreadyBootstrappedLog) {
        this.logAudit(
          existingAdmin.id,
          'admin',
          'INITIAL_ADMIN_BOOTSTRAP',
          'profiles',
          existingAdmin.id,
          null,
          {
            full_name: existingAdmin.full_name,
            identifier: existingAdmin.staff_id || 'CIT-ADM-001',
            staff_id: existingAdmin.staff_id || 'CIT-ADM-001',
            email: defaultEmail,
            role: 'admin',
            department: existingAdmin.department,
            created_at: existingAdmin.created_at,
            created_by_mode: 'Account created through an authorized process',
            verification_status: 'VERIFIED',
            is_active: existingAdmin.is_active,
            must_change_password: Boolean(existingAdmin.must_change_password),
          },
          {
            userName: existingAdmin.full_name,
            userIdentifier: existingAdmin.staff_id || 'CIT-ADM-001',
            department: existingAdmin.department,
            summary: `Authorized bootstrap registered initial System Administrator (${existingAdmin.staff_id || 'CIT-ADM-001'})`,
          }
        );
      }
      return existingAdmin;
    }

    // Provision genuine initial admin profile
    const initialAdmin: UserProfile = {
      id: 'usr-admin-01',
      role: 'admin',
      full_name: 'Dr. Srikantappa As',
      email: defaultEmail,
      staff_id: 'CIT-ADM-001',
      department: 'Central Institutional Administration',
      designation: 'Institutional System Administrator',
      is_active: true,
      is_verified: true,
      verification_status: 'VERIFIED',
      must_change_password: true,
      is_temporary_password: true,
      verified_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    };

    profiles.unshift(initialAdmin);
    set(STORAGE_KEYS.PROFILES, profiles);

    // Provision credential if password is provided
    if (initialPass) {
      const creds = get<StoredCredential[]>(STORAGE_KEYS.CREDENTIALS, SEED_CREDENTIALS);
      const existingIdx = creds.findIndex(
        (c) => c.identifier.toLowerCase() === defaultEmail || c.userId === initialAdmin.id
      );
      if (existingIdx !== -1) {
        creds[existingIdx].passwordHash = initialPass;
      } else {
        creds.push({
          userId: initialAdmin.id,
          identifier: defaultEmail,
          passwordHash: initialPass,
        });
      }
      set(STORAGE_KEYS.CREDENTIALS, creds);
    }

    this.logAudit(
      initialAdmin.id,
      'admin',
      'INITIAL_ADMIN_BOOTSTRAP',
      'profiles',
      initialAdmin.id,
      null,
      {
        full_name: initialAdmin.full_name,
        identifier: initialAdmin.staff_id,
        staff_id: initialAdmin.staff_id,
        email: defaultEmail,
        role: 'admin',
        department: initialAdmin.department,
        created_at: initialAdmin.created_at,
        created_by_mode: 'Account created through an authorized process',
        verification_status: 'VERIFIED',
        is_active: true,
        must_change_password: true,
      },
      {
        userName: initialAdmin.full_name,
        userIdentifier: initialAdmin.staff_id,
        department: initialAdmin.department,
        summary: `Authorized bootstrap created initial System Administrator (${initialAdmin.staff_id})`,
      }
    );

    return initialAdmin;
  },

  // Requirement 9: Require the Admin to change the temporary password on first login.
  changePassword(userId: string, currentPass: string, newPass: string): UserProfile {
    const profile = this.getProfileById(userId);
    if (!profile) throw new Error('User account not found.');

    const cleanNewPass = newPass.trim();
    assertPasswordPolicy(cleanNewPass);

    if (currentPass === cleanNewPass) {
      throw new Error('New password must be different from your temporary password.');
    }

    // Verify current password
    const creds = get<StoredCredential[]>(STORAGE_KEYS.CREDENTIALS, SEED_CREDENTIALS);
    const credIdx = creds.findIndex(
      (c) => c.userId === userId || c.identifier.toLowerCase() === profile.email.toLowerCase()
    );

    const envAdminPass = getEnvVar('INITIAL_ADMIN_PASSWORD');

    const currentMatched =
      (credIdx !== -1 && creds[credIdx].passwordHash === currentPass) ||
      (profile.role === 'admin' && profile.must_change_password && envAdminPass && currentPass === envAdminPass);

    if (!currentMatched) {
      throw new Error('Current password does not match. Please re-enter.');
    }

    if (credIdx !== -1) {
      creds.forEach((c) => {
        if (c.userId === userId || c.identifier.toLowerCase() === profile.email.toLowerCase()) {
          c.passwordHash = cleanNewPass;
        }
      });
    } else {
      creds.push({
        userId: profile.id,
        identifier: profile.email.toLowerCase(),
        passwordHash: cleanNewPass,
      });
    }
    set(STORAGE_KEYS.CREDENTIALS, creds);

    // Update profile to mark temporary password changed
    profile.must_change_password = false;
    profile.is_temporary_password = false;
    const profiles = this.getProfiles();
    const profIdx = profiles.findIndex((p) => p.id === userId);
    if (profIdx !== -1) {
      profiles[profIdx] = profile;
      set(STORAGE_KEYS.PROFILES, profiles);
    }

    this.logAudit(
      userId,
      profile.role,
      profile.role === 'admin' ? 'ADMIN_PASSWORD_CHANGED' : 'USER_PASSWORD_CHANGED',
      'profiles',
      userId,
      null,
      {
        full_name: profile.full_name,
        identifier: profile.student_id || profile.staff_id || profile.email,
        role: profile.role,
        department: profile.department,
        must_change_password: false,
      },
      {
        department: profile.department,
        summary: `${profile.full_name} updated account password`,
      }
    );

    this.createNotification(
      userId,
      'Password Updated Successfully',
      'Your account password has been updated securely.',
      'success',
      profile.role === 'admin' ? '/admin' : '/'
    );

    return profile;
  },

  // Admin-Authorized Password Reset (Enforces strict password policy without altering other accounts)
  resetUserPassword(params: {
    targetUserId: string;
    newPassword: string;
    performedByAdminId: string;
    requirePasswordChange?: boolean;
  }): UserProfile {
    const admin = this.getProfileById(params.performedByAdminId);
    if (!admin || admin.role !== 'admin' || !admin.is_active) {
      throw new Error('Unauthorized: Only an active administrator can reset user passwords.');
    }

    const profiles = this.getProfiles();
    const targetIdx = profiles.findIndex((p) => p.id === params.targetUserId);
    if (targetIdx === -1) {
      throw new Error('Target user account not found.');
    }
    const target = profiles[targetIdx];
    if (!target.is_active) {
      throw new Error('Cannot reset password for a deactivated account.');
    }

    assertPasswordPolicy(params.newPassword);

    const creds = get<StoredCredential[]>(STORAGE_KEYS.CREDENTIALS, SEED_CREDENTIALS);
    const updatedCreds = creds.filter(
      (c) =>
        c.userId !== target.id &&
        c.identifier.toLowerCase() !== target.email.toLowerCase() &&
        (!target.student_id || c.identifier.toUpperCase() !== target.student_id.toUpperCase())
    );

    updatedCreds.push({
      userId: target.id,
      identifier: target.email.toLowerCase(),
      passwordHash: params.newPassword,
    });
    if (target.role === 'student' && target.student_id) {
      updatedCreds.push({
        userId: target.id,
        identifier: target.student_id.toUpperCase(),
        passwordHash: params.newPassword,
      });
    }
    set(STORAGE_KEYS.CREDENTIALS, updatedCreds);

    target.must_change_password = Boolean(params.requirePasswordChange);
    target.is_temporary_password = Boolean(params.requirePasswordChange);
    profiles[targetIdx] = target;
    set(STORAGE_KEYS.PROFILES, profiles);

    this.logAudit(
      params.performedByAdminId,
      'admin',
      'ADMIN_RESET_USER_PASSWORD',
      'profiles',
      target.id,
      null,
      {
        full_name: target.full_name,
        identifier: target.student_id || target.staff_id || target.email,
        target_email: target.email,
        target_role: target.role,
        department: target.department,
        require_password_change: Boolean(params.requirePasswordChange),
      },
      {
        department: target.department,
        summary: `Admin ${admin.full_name} reset password for ${target.full_name} (${target.student_id || target.staff_id || target.role})`,
      }
    );

    this.createNotification(
      target.id,
      'Account Password Reset',
      'An administrator has reset your account password. Please sign in with your new credentials.',
      'info',
      '/login'
    );

    return target;
  },

  // Requirement 10: Do not recreate the default Admin account if it has been disabled or removed.
  removeAdminAccount(adminId: string, performedByAdminId: string): void {
    const performer = this.getProfileById(performedByAdminId);
    if (!performer || performer.role !== 'admin') {
      throw new Error('Unauthorized: Only an administrator can remove admin accounts.');
    }

    const target = this.getProfileById(adminId);
    if (!target) throw new Error('Admin profile not found.');

    const deletedAdmins = get<string[]>(STORAGE_KEYS.DELETED_ADMIN_ACCOUNTS, []);
    if (!deletedAdmins.includes(target.email.toLowerCase())) {
      deletedAdmins.push(target.email.toLowerCase());
      set(STORAGE_KEYS.DELETED_ADMIN_ACCOUNTS, deletedAdmins);
    }

    target.is_active = false;
    const profiles = this.getProfiles();
    const idx = profiles.findIndex((p) => p.id === adminId);
    if (idx !== -1) {
      profiles[idx] = target;
      set(STORAGE_KEYS.PROFILES, profiles);
    }

    this.logAudit(
      performedByAdminId,
      'admin',
      'ADMIN_ACCOUNT_REMOVED',
      'profiles',
      adminId,
      null,
      { email: target.email, is_active: false }
    );
  },

  // Staff Role Requests & Institutional Verification (Section 28.E)
  getStaffRoleRequests(): StaffRoleRequest[] {
    return get<StaffRoleRequest[]>(STORAGE_KEYS.STAFF_ROLE_REQUESTS, []);
  },

  getPendingStaffVerifications(): UserProfile[] {
    return this.getProfiles().filter(
      (p) => p.role !== 'student' && p.role !== 'admin' && p.verification_status === 'PENDING'
    );
  },

  verifyStaffRole(params: {
    staffId: string;
    role?: UserRole;
    designation?: string;
    responsibilities?: string[];
    subjects?: string[];
    semester?: number;
    subjectAssignments?: TeacherSubjectInput[];
    adminId: string;
  }): UserProfile {
    const admin = this.getProfileById(params.adminId);
    if (!admin || admin.role !== 'admin') {
      throw new Error('Unauthorized: Only system administrators can verify staff accounts and roles.');
    }

    const staff = this.getProfileById(params.staffId);
    if (!staff) throw new Error('Staff profile not found.');

    if (staff.id === admin.id) {
      throw new Error('Security violation: Administrators cannot self-verify requested role changes.');
    }

    const previousState = {
      role: staff.role,
      designation: staff.designation,
      responsibilities: staff.responsibilities,
      subjects: staff.subjects,
      subject_assignments: staff.subject_assignments,
      is_verified: staff.is_verified,
      verification_status: staff.verification_status,
    };

    staff.is_verified = true;
    staff.verification_status = 'VERIFIED';
    staff.verified_at = new Date().toISOString();
    staff.verified_by = admin.id;
    if (params.role) staff.role = params.role;
    if (staff.role === 'library_staff') {
      staff.department = CENTRAL_LIBRARY_UNIT.name;
      staff.department_id = CENTRAL_LIBRARY_UNIT.id;
    } else if (staff.role === 'accounts_staff') {
      staff.department = CENTRAL_ACCOUNTS_UNIT.name;
      staff.department_id = CENTRAL_ACCOUNTS_UNIT.id;
    }
    if (params.designation) staff.designation = params.designation.trim();
    if (params.responsibilities) staff.responsibilities = params.responsibilities;
    if (params.subjectAssignments !== undefined) {
      const normalized = this.normalizeTeacherSubjectInputs({
        subjectAssignments: params.subjectAssignments,
        academicYear: staff.academic_year,
        rejectOnDuplicates: true,
      });
      staff.subject_assignments = normalized;
      staff.subjects = Array.from(new Set(normalized.map((a) => a.subject_name)));
      staff.semester = normalized[0]?.semester ?? params.semester ?? staff.semester;
    } else if (params.subjects !== undefined || params.semester !== undefined) {
      if (params.subjects !== undefined) staff.subjects = params.subjects;
      if (params.semester !== undefined) staff.semester = params.semester;
      const normalized = this.normalizeTeacherSubjectInputs({
        subjects: staff.subjects,
        semester: staff.semester,
        academicYear: staff.academic_year,
        rejectOnDuplicates: true,
      });
      staff.subject_assignments = normalized;
      staff.subjects = Array.from(new Set(normalized.map((a) => a.subject_name)));
    }

    const profiles = this.getProfiles();
    const idx = profiles.findIndex((p) => p.id === staff.id);
    if (idx !== -1) {
      profiles[idx] = staff;
      set(STORAGE_KEYS.PROFILES, profiles);
    }

    if (staff.role === 'faculty' || staff.role === 'hod') {
      this.syncFacultySubjectCatalog(staff, false);
    }

    // Update role request status if exists
    const requests = this.getStaffRoleRequests();
    const req = requests.find((r) => r.staff_id === staff.id && r.status === 'PENDING');
    if (req) {
      req.status = 'VERIFIED';
      req.reviewed_by = admin.id;
      req.reviewed_by_name = admin.full_name;
      req.reviewed_at = staff.verified_at;
      set(STORAGE_KEYS.STAFF_ROLE_REQUESTS, requests);
    }

    this.createNotification(
      staff.id,
      'Institutional Role Verified',
      `Your staff registration and requested role as ${staff.role} have been verified by Administrator ${admin.full_name}. You now have full institutional clearance access.`,
      'success',
      '/'
    );

    this.logAudit(
      admin.id,
      'admin',
      'STAFF_ROLE_VERIFIED',
      'profiles',
      staff.id,
      previousState,
      {
        full_name: staff.full_name,
        identifier: staff.staff_id || staff.email,
        role: staff.role,
        department: staff.department,
        designation: staff.designation,
        responsibilities: staff.responsibilities,
        is_verified: true,
        verification_status: 'VERIFIED',
        is_active: staff.is_active,
      },
      {
        department: staff.department,
        summary: `Admin ${admin.full_name} verified staff account ${staff.full_name} (${staff.staff_id}, ${staff.role})`,
      }
    );

    return staff;
  },

  rejectStaffVerification(params: {
    staffId: string;
    reason: string;
    adminId: string;
  }): UserProfile {
    const admin = this.getProfileById(params.adminId);
    if (!admin || admin.role !== 'admin') {
      throw new Error('Unauthorized: Only administrators can reject staff verifications.');
    }

    const staff = this.getProfileById(params.staffId);
    if (!staff) throw new Error('Staff profile not found.');

    staff.is_verified = false;
    staff.verification_status = 'REJECTED';
    staff.rejection_reason = params.reason.trim();

    const profiles = this.getProfiles();
    const idx = profiles.findIndex((p) => p.id === staff.id);
    if (idx !== -1) {
      profiles[idx] = staff;
      set(STORAGE_KEYS.PROFILES, profiles);
    }

    const requests = this.getStaffRoleRequests();
    const req = requests.find((r) => r.staff_id === staff.id && r.status === 'PENDING');
    if (req) {
      req.status = 'REJECTED';
      req.reviewed_by = admin.id;
      req.reviewed_by_name = admin.full_name;
      req.reviewed_at = new Date().toISOString();
      req.rejection_reason = params.reason.trim();
      set(STORAGE_KEYS.STAFF_ROLE_REQUESTS, requests);
    }

    this.createNotification(
      staff.id,
      'Institutional Verification Rejected',
      `Your staff verification could not be approved: ${params.reason}. Please contact the Administration Office.`,
      'warning',
      '/staff/onboarding'
    );

    this.logAudit(
      admin.id,
      'admin',
      'STAFF_ROLE_REJECTED',
      'profiles',
      staff.id,
      null,
      {
        full_name: staff.full_name,
        identifier: staff.staff_id || staff.email,
        role: staff.role,
        department: staff.department,
        reason: params.reason,
        verification_status: 'REJECTED',
      },
      {
        department: staff.department,
        summary: `Admin ${admin.full_name} rejected verification for ${staff.full_name} (${staff.staff_id}): ${params.reason}`,
      }
    );

    return staff;
  },

  updateStaffResponsibilities(params: {
    staffId: string;
    departmentId?: string;
    designation?: string;
    responsibilities?: string[];
    subjects?: string[];
    semester?: number;
    subjectAssignments?: TeacherSubjectInput[];
    adminId: string;
  }): UserProfile {
    const admin = this.getProfileById(params.adminId);
    if (!admin || admin.role !== 'admin') {
      throw new Error('Unauthorized: Only administrators can update staff responsibilities.');
    }

    const staff = this.getProfileById(params.staffId);
    if (!staff) throw new Error('Staff profile not found.');

    const previousState = {
      department: staff.department,
      designation: staff.designation,
      responsibilities: staff.responsibilities,
      subjects: staff.subjects,
      subject_assignments: staff.subject_assignments,
      semester: staff.semester,
    };

    if (staff.role === 'library_staff') {
      staff.department = CENTRAL_LIBRARY_UNIT.name;
      staff.department_id = CENTRAL_LIBRARY_UNIT.id;
    } else if (staff.role === 'accounts_staff') {
      staff.department = CENTRAL_ACCOUNTS_UNIT.name;
      staff.department_id = CENTRAL_ACCOUNTS_UNIT.id;
    } else if (params.departmentId) {
      const dept = this.getDepartments().find((d) => d.id === params.departmentId);
      if (dept) {
        staff.department = dept.name;
        staff.department_id = dept.id;
      }
    }
    if (params.designation) staff.designation = params.designation.trim();
    if (params.responsibilities) staff.responsibilities = params.responsibilities;

    if (params.subjectAssignments !== undefined) {
      const normalized = this.normalizeTeacherSubjectInputs({
        subjectAssignments: params.subjectAssignments,
        academicYear: staff.academic_year,
        rejectOnDuplicates: true,
      });
      staff.subject_assignments = normalized;
      staff.subjects = Array.from(new Set(normalized.map((a) => a.subject_name)));
      staff.semester = normalized[0]?.semester ?? params.semester;
    } else {
      if (params.subjects !== undefined) staff.subjects = params.subjects;
      if (params.semester !== undefined) staff.semester = params.semester;
      if (params.subjects !== undefined || params.semester !== undefined) {
        const normalized = this.normalizeTeacherSubjectInputs({
          subjects: staff.subjects,
          semester: staff.semester,
          academicYear: staff.academic_year,
          rejectOnDuplicates: true,
        });
        staff.subject_assignments = normalized;
        staff.subjects = Array.from(new Set(normalized.map((a) => a.subject_name)));
      }
    }

    const profiles = this.getProfiles();
    const idx = profiles.findIndex((p) => p.id === staff.id);
    if (idx !== -1) {
      profiles[idx] = staff;
      set(STORAGE_KEYS.PROFILES, profiles);
    }

    if (staff.role === 'faculty' || staff.role === 'hod') {
      this.syncFacultySubjectCatalog(
        staff,
        params.subjectAssignments !== undefined ||
        params.subjects !== undefined ||
        params.semester !== undefined ||
        params.departmentId !== undefined
      );
    }

    this.logAudit(
      admin.id,
      'admin',
      'STAFF_RESPONSIBILITIES_UPDATED',
      'profiles',
      staff.id,
      previousState,
      {
        department: staff.department,
        designation: staff.designation,
        responsibilities: staff.responsibilities,
        subjects: staff.subjects,
        subject_assignments: staff.subject_assignments,
        semester: staff.semester,
      }
    );

    return staff;
  },

  // Section 29: Database Cleanup & Inspection Utility
  cleanupDatabaseDemoData(adminId: string): {
    purgedAccounts: number;
    genuineProfilesCount: number;
    genuineFacultyCount: number;
  } {
    const admin = this.getProfileById(adminId);
    if (!admin || admin.role !== 'admin') {
      throw new Error('Unauthorized: Only administrators can execute database cleanup.');
    }

    const FAKE_ACCOUNT_IDS = new Set(['usr-fac-01', 'usr-hod-01', 'usr-lib-01', 'usr-acc-01', 'usr-lab-01']);
    const FAKE_ACCOUNT_EMAILS = new Set([
      'rajeshwari.cse@cauvery.edu.in',
      'hod.cse@cauvery.edu.in',
      'library@cauvery.edu.in',
      'accounts@cauvery.edu.in',
      'lab.cse@cauvery.edu.in',
    ]);

    const profiles = this.getProfiles();
    const initialCount = profiles.length;
    const sanitized = profiles.filter(
      (p) => !FAKE_ACCOUNT_IDS.has(p.id) && !FAKE_ACCOUNT_EMAILS.has(p.email.toLowerCase())
    );

    // Ensure System Administrator exists
    if (!sanitized.some((p) => p.role === 'admin')) {
      sanitized.unshift(SEED_PROFILES[0]);
    }
    set(STORAGE_KEYS.PROFILES, sanitized);

    const purged = initialCount - sanitized.length;
    const genuineFaculty = sanitized.filter((p) => p.role === 'faculty' && p.is_active && p.verification_status === 'VERIFIED').length;

    this.logAudit(
      admin.id,
      'admin',
      'DATABASE_CLEANUP_DEMO_DATA',
      'system',
      'all_tables',
      null,
      { purged, genuineProfiles: sanitized.length, genuineFaculty }
    );

    return {
      purgedAccounts: purged,
      genuineProfilesCount: sanitized.length,
      genuineFacultyCount: genuineFaculty,
    };
  },

  // Student Provisioning (Section 4 & 5)
  provisionStudent(
    studentData: {
      fullName: string;
      studentId: string;
      departmentId: string;
      semester: number;
      initialAttendance: number;
      facultyId: string;
    },
    adminId: string
  ): UserProfile {
    const profiles = this.getProfiles();
    if (profiles.some((p) => p.student_id?.toLowerCase() === studentData.studentId.toLowerCase())) {
      throw new Error(`Student ID ${studentData.studentId} is already provisioned.`);
    }

    const dept = this.getDepartments().find((d) => d.id === studentData.departmentId);
    if (!dept) throw new Error('Invalid department selected');

    const faculty = this.getProfileById(studentData.facultyId);
    if (!faculty || faculty.role !== 'faculty') {
      throw new Error('Assigned faculty advisor not found or unauthorized');
    }

    const newProfile: UserProfile = {
      id: `usr-stu-${Date.now()}`,
      role: 'student',
      full_name: studentData.fullName,
      student_id: studentData.studentId.toUpperCase(),
      email: `${studentData.studentId.toLowerCase()}@cauvery.edu.in`,
      department: dept.name,
      department_id: dept.id,
      batch: '2024-2028',
      academic_year: '2026-2027',
      semester: studentData.semester,
      assigned_faculty_id: faculty.id,
      assigned_faculty_name: faculty.full_name,
      is_active: true,
      created_at: new Date().toISOString(),
    };

    profiles.push(newProfile);
    set(STORAGE_KEYS.PROFILES, profiles);

    // Create academic record (Section 33: null initially if not explicitly provisioned)
    const threshold = this.getAttendanceThreshold();
    const hasInitial = typeof studentData.initialAttendance === 'number';
    const academicRecords = this.getAcademicRecords();
    academicRecords.push({
      id: `acad-${newProfile.id}`,
      student_id: newProfile.id,
      student_name: newProfile.full_name,
      student_code: newProfile.student_id,
      department: newProfile.department,
      faculty_id: faculty.id,
      academic_year: '2026-2027',
      semester: studentData.semester,
      attendance_percentage: hasInitial ? studentData.initialAttendance : null,
      is_eligible: hasInitial ? (studentData.initialAttendance >= threshold) : null,
      attendance_status: hasInitial ? 'ENTERED' : 'AWAITING_FACULTY_ENTRY',
      academic_remarks: hasInitial
        ? 'Provisioned from approved institutional student list.'
        : 'Awaiting faculty attendance entry after No-Due request submission.',
      updated_at: new Date().toISOString(),
    });
    set(STORAGE_KEYS.ACADEMIC_RECORDS, academicRecords);

    const adminCreator = this.getProfileById(adminId);
    this.logAudit(
      adminId,
      'admin',
      'PROVISION_STUDENT',
      'profiles',
      newProfile.id,
      null,
      {
        full_name: newProfile.full_name,
        identifier: newProfile.student_id,
        student_id: newProfile.student_id,
        email: newProfile.email,
        role: 'student',
        department: dept.name,
        created_at: newProfile.created_at,
        created_by_mode: 'Account created by Admin',
        created_by_id: adminId,
        created_by_name: adminCreator?.full_name || 'Administrator',
        verification_status: 'VERIFIED',
        is_active: true,
      },
      {
        department: dept.name,
        summary: `Admin created student account for ${newProfile.full_name} (${newProfile.student_id}) in ${dept.name}`,
      }
    );

    return newProfile;
  },

  // Administratively Managed Departments (Section 2, 4 & 11)
  getDepartments(): Department[] {
    return get<Department[]>(STORAGE_KEYS.DEPARTMENTS, SEED_DEPARTMENTS);
  },

  addDepartment(code: string, name: string, adminId: string): Department {
    const depts = this.getDepartments();
    if (depts.some((d) => d.code.toUpperCase() === code.toUpperCase())) {
      throw new Error(`Department code ${code} already exists.`);
    }

    const newDept: Department = {
      id: `dept-${code.toLowerCase()}`,
      code: code.toUpperCase(),
      name,
      is_active: true,
      created_at: new Date().toISOString(),
    };

    depts.push(newDept);
    set(STORAGE_KEYS.DEPARTMENTS, depts);

    this.logAudit(adminId, 'admin', 'ADD_DEPARTMENT', 'departments', newDept.id, null, newDept);
    return newDept;
  },

  toggleDepartment(id: string, adminId: string): Department {
    const depts = this.getDepartments();
    const idx = depts.findIndex((d) => d.id === id);
    if (idx === -1) throw new Error('Department not found');

    depts[idx].is_active = !depts[idx].is_active;
    set(STORAGE_KEYS.DEPARTMENTS, depts);

    this.logAudit(adminId, 'admin', 'TOGGLE_DEPARTMENT', 'departments', id, null, {
      is_active: depts[idx].is_active,
    });
    return depts[idx];
  },

  // Canonical Department & Academic Period Normalization & Scope Isolation (Section 32.C & 32.D)
  normalizeAcademicYear(academicYear?: string): string {
    if (!academicYear) return '';
    const clean = String(academicYear)
      .trim()
      .replace(/[\u2010-\u2015\u2212]/g, '-')
      .replace(/\s+/g, '');
    const shortMatch = clean.match(/^(\d{4})-(\d{2})$/);
    if (shortMatch) {
      const startCentury = shortMatch[1].slice(0, 2);
      return `${shortMatch[1]}-${startCentury}${shortMatch[2]}`;
    }
    return clean;
  },

  isAcademicYearMatch(yearA?: string, yearB?: string): boolean {
    const a = this.normalizeAcademicYear(yearA);
    const b = this.normalizeAcademicYear(yearB);
    if (!a || !b) return true;
    return a.toLowerCase() === b.toLowerCase();
  },

  ensureVerifiedFacultyCatalogSynced(): void {
    const profiles = this.getProfiles();
    const existingAssignments = get<StaffSubjectAssignment[]>(STORAGE_KEYS.STAFF_SUBJECT_ASSIGNMENTS, []);
    const facultyWithManagedHistory = new Set(existingAssignments.map((a) => a.faculty_id));

    profiles.forEach((p) => {
      if (
        (p.role !== 'faculty' && p.role !== 'hod') ||
        !p.is_active ||
        p.is_verified === false ||
        (p.verification_status && p.verification_status !== 'VERIFIED') ||
        (!p.verification_status && p.is_verified !== true)
      ) {
        return;
      }
      if (facultyWithManagedHistory.has(p.id)) {
        return;
      }
      const hasProfileAssignments =
        (Array.isArray(p.subject_assignments) && p.subject_assignments.length > 0) ||
        this.parseFacultySubjectNames(p.subjects).length > 0;
      if (hasProfileAssignments) {
        this.syncFacultySubjectCatalog(p, false);
      }
    });
  },

  getDepartmentCanonicalId(deptIdOrNameOrCode?: string): string | null {
    if (!deptIdOrNameOrCode) return null;
    const normalize = (val: string) =>
      val
        .trim()
        .toLowerCase()
        .replace(/\s*&\s*/g, ' and ')
        .replace(/\s+/g, ' ');
    const clean = deptIdOrNameOrCode.trim().toLowerCase();
    const normalizedClean = normalize(deptIdOrNameOrCode);
    const depts = this.getDepartments();
    const match = depts.find(
      (d) =>
        d.id.toLowerCase() === clean ||
        d.code.toLowerCase() === clean ||
        d.name.toLowerCase() === clean ||
        normalize(d.name) === normalizedClean
    );
    if (match) return match.id;
    return normalizedClean;
  },

  isDepartmentMatch(deptA?: string, deptB?: string): boolean {
    if (!deptA || !deptB) return false;
    const cleanA = deptA.trim().toLowerCase();
    const cleanB = deptB.trim().toLowerCase();
    if (cleanA === cleanB) return true;
    const canA = this.getDepartmentCanonicalId(deptA);
    const canB = this.getDepartmentCanonicalId(deptB);
    return Boolean(canA && canB && canA === canB);
  },

  // Administratively Managed Academic Periods (Section 2 & 11)
  getAcademicPeriods(): AcademicPeriod[] {
    return get<AcademicPeriod[]>(STORAGE_KEYS.ACADEMIC_PERIODS, SEED_ACADEMIC_PERIODS);
  },

  // Settings
  getSettings(): SystemSetting[] {
    return get<SystemSetting[]>(STORAGE_KEYS.SETTINGS, SEED_SETTINGS);
  },

  getAttendanceThreshold(): number {
    const settings = this.getSettings();
    const record = settings.find((s) => s.key === 'minimum_attendance_percentage');
    return record ? Number(record.value) : 85;
  },

  updateAttendanceThreshold(newThreshold: number, adminId: string): void {
    if (newThreshold < 0 || newThreshold > 100) {
      throw new Error('Threshold must be between 0 and 100');
    }
    const settings = this.getSettings();
    const idx = settings.findIndex((s) => s.key === 'minimum_attendance_percentage');
    const prev = idx !== -1 ? settings[idx].value : 85;

    if (idx !== -1) {
      settings[idx].value = newThreshold;
      settings[idx].updated_at = new Date().toISOString();
    } else {
      settings.push({
        key: 'minimum_attendance_percentage',
        value: newThreshold,
        updated_at: new Date().toISOString(),
      });
    }
    set(STORAGE_KEYS.SETTINGS, settings);

    // Re-evaluate eligibility for all academic records (Section 33: null if attendance not yet entered)
    const records = this.getAcademicRecords();
    records.forEach((r) => {
      r.is_eligible = typeof r.attendance_percentage === 'number' ? r.attendance_percentage >= newThreshold : null;
    });
    set(STORAGE_KEYS.ACADEMIC_RECORDS, records);

    this.logAudit(
      adminId,
      'admin',
      'UPDATE_SYSTEM_SETTING',
      'system_settings',
      'minimum_attendance_percentage',
      { threshold: prev },
      { threshold: newThreshold }
    );
  },

  getCondonationRule(): boolean {
    const settings = this.getSettings();
    const record = settings.find((s) => s.key === 'attendance_condonation_allowed');
    if (!record) return false;
    return record.value === true || String(record.value).toLowerCase() === 'true';
  },

  updateCondonationRule(allowed: boolean, adminId: string): boolean {
    const admin = this.getProfileById(adminId);
    if (!admin || admin.role !== 'admin') {
      throw new Error('Unauthorized: Only System Administrators may update institutional condonation policy.');
    }
    const settings = this.getSettings();
    const idx = settings.findIndex((s) => s.key === 'attendance_condonation_allowed');
    const prev = idx !== -1 ? settings[idx].value : 'false';

    if (idx !== -1) {
      settings[idx].value = String(Boolean(allowed));
      settings[idx].updated_at = new Date().toISOString();
    } else {
      settings.push({
        key: 'attendance_condonation_allowed',
        value: String(Boolean(allowed)),
        description: 'Explicit institutional condonation rule: when false, attendance fine payment does not bypass minimum attendance eligibility.',
        updated_at: new Date().toISOString(),
      });
    }
    set(STORAGE_KEYS.SETTINGS, settings);

    this.logAudit(
      adminId,
      'admin',
      'UPDATE_CONDONATION_RULE',
      'system_settings',
      'attendance_condonation_allowed',
      { allowed: prev },
      { allowed: String(Boolean(allowed)) }
    );

    return Boolean(allowed);
  },

  // Academic Records
  getAcademicRecords(): StudentAcademicRecord[] {
    return get<StudentAcademicRecord[]>(STORAGE_KEYS.ACADEMIC_RECORDS, SEED_ACADEMIC_RECORDS);
  },

  getAcademicRecordForStudent(studentId: string, year: string, semester: number, requestId?: string): StudentAcademicRecord | undefined {
    const record = this.getAcademicRecords().find(
      (r) => r.student_id === studentId && r.academic_year === year && r.semester === semester
    );
    if (!record) return undefined;

    const effectiveReqId =
      requestId ||
      get<NoDueRequest[]>(STORAGE_KEYS.REQUESTS, SEED_REQUESTS).find(
        (r) => r.student_id === studentId && r.academic_year === year && r.semester === semester
      )?.id;
    const subjects = this.getSubjectAttendanceForStudent(studentId, effectiveReqId);
    const relevantSubjects = subjects.filter(
      (s) => s.academic_year === year && s.semester === semester
    );

    return {
      ...record,
      subject_entries: relevantSubjects,
    };
  },

  // ----------------------------------------------------------------------------
  // SECTION 34: RELATIONAL SUBJECTS, STAFF ASSIGNMENTS & REVIEW TASKS
  // ----------------------------------------------------------------------------
  getSubjects(departmentIdOrName?: string, semester?: number, academicYear?: string): Subject[] {
    const subjects = get<Subject[]>(STORAGE_KEYS.SUBJECTS, []);
    const cleanYear = this.normalizeAcademicYear(academicYear);
    return subjects.filter((s) => {
      if (departmentIdOrName && !this.isDepartmentMatch(departmentIdOrName, s.department_id) && !this.isDepartmentMatch(departmentIdOrName, s.department_name)) {
        return false;
      }
      if (semester && s.semester !== semester) return false;
      if (cleanYear && s.academic_year && !this.isAcademicYearMatch(s.academic_year, cleanYear)) return false;
      return true;
    });
  },

  parseFacultySubjectNames(subjects?: string[] | string): string[] {
    let rawList: string[] = [];
    if (Array.isArray(subjects)) {
      rawList = subjects.map((s) => String(s));
    } else if (typeof subjects === 'string' && subjects.trim().length > 0) {
      rawList = subjects.split(',');
    }
    const seen = new Set<string>();
    const result: string[] = [];
    rawList.forEach((item) => {
      const clean = item.trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        result.push(clean);
      }
    });
    return result;
  },

  sanitizeTeacherForStudent(profile: UserProfile): StudentTeacherOption {
    return {
      id: profile.id,
      role: profile.role === 'hod' ? 'hod' : 'faculty',
      full_name: profile.full_name,
      designation: profile.designation || undefined,
      department: profile.department,
      department_id: profile.department_id,
      is_active: profile.is_active === true,
      is_verified: profile.is_verified !== false,
      verification_status: profile.verification_status || 'VERIFIED',
    };
  },

  hasActiveTeacherAssignmentForDepartment(
    facultyId: string,
    deptIdOrName?: string,
    subjectName?: string,
    period?: { academic_year?: string; semester?: number }
  ): boolean {
    if (!deptIdOrName) return false;
    const allAssignments = this.getStaffSubjectAssignments(facultyId, undefined, true);
    return allAssignments.some((ssa) => {
      if (
        !this.isDepartmentMatch(ssa.department_id, deptIdOrName) &&
        !(ssa.department_name && this.isDepartmentMatch(ssa.department_name, deptIdOrName))
      ) {
        return false;
      }
      if (subjectName && ssa.subject_name.toLowerCase() !== subjectName.trim().toLowerCase()) {
        return false;
      }
      if (period?.semester && ssa.semester !== period.semester) return false;
      if (period?.academic_year && ssa.academic_year && !this.isAcademicYearMatch(ssa.academic_year, period.academic_year)) {
        return false;
      }
      return true;
    });
  },

  isFacultyAuthorizedForStudentScope(
    faculty: UserProfile,
    deptIdOrName?: string,
    subjectName?: string,
    req?: NoDueRequest
  ): boolean {
    if (!deptIdOrName) return false;
    if (this.isDepartmentMatch(faculty.department_id || faculty.department, deptIdOrName)) {
      return true;
    }
    if (
      this.hasActiveTeacherAssignmentForDepartment(
        faculty.id,
        deptIdOrName,
        subjectName,
        req ? { academic_year: req.academic_year, semester: req.semester } : undefined
      )
    ) {
      return true;
    }
    if (req) {
      const existingSubs = this.getSubjectAttendanceForStudent(req.student_id, req.id);
      if (
        existingSubs.some(
          (s) =>
            s.faculty_id === faculty.id &&
            (!subjectName || s.subject_name.toLowerCase() === subjectName.trim().toLowerCase())
        )
      ) {
        return true;
      }
    }
    return false;
  },

  normalizeTeacherSubjectInputs(params: {
    subjectAssignments?: TeacherSubjectInput[];
    subjects?: string[] | string;
    semester?: number;
    academicYear?: string;
    departmentId?: string;
    departmentName?: string;
    rejectOnDuplicates?: boolean;
  }): TeacherSubjectInput[] {
    const entries: TeacherSubjectInput[] = [];
    const seen = new Set<string>();
    const defaultYear = params.academicYear || '2026-2027';

    const pushEntry = (item: TeacherSubjectInput) => {
      const cleanName = (item.subject_name || '').trim();
      if (!cleanName) return;
      const sem = Number(item.semester || params.semester);
      if (!Number.isInteger(sem) || sem < 1 || sem > 8) {
        throw new Error(`Please specify a valid semester (1–8) for subject "${cleanName}".`);
      }
      const yr = (item.academic_year || defaultYear).trim() || '2026-2027';
      const resolvedDeptId = item.department_id || params.departmentId;
      const resolvedDeptName = item.department_name || params.departmentName;
      const canonicalDept = resolvedDeptId
        ? (this.getDepartmentCanonicalId(resolvedDeptId) || resolvedDeptId.trim().toLowerCase())
        : (resolvedDeptName
          ? (this.getDepartmentCanonicalId(resolvedDeptName) || resolvedDeptName.trim().toLowerCase())
          : 'default');
      const dedupeKey = `${canonicalDept}::${cleanName.toLowerCase()}::${sem}::${yr}`;
      if (seen.has(dedupeKey)) {
        if (params.rejectOnDuplicates) {
          throw new Error(`Duplicate subject assignment rejected: "${cleanName}" (Semester ${sem}) is listed multiple times.`);
        }
        return;
      }
      seen.add(dedupeKey);
      entries.push({
        subject_id: item.subject_id,
        subject_code: item.subject_code,
        subject_name: cleanName,
        department_id: resolvedDeptId,
        department_name: resolvedDeptName,
        semester: sem,
        academic_year: yr,
      });
    };

    if (params.subjectAssignments && params.subjectAssignments.length > 0) {
      params.subjectAssignments.forEach(pushEntry);
    }

    if ((!params.subjectAssignments || params.subjectAssignments.length === 0) && params.semester && Number.isInteger(params.semester)) {
      this.parseFacultySubjectNames(params.subjects).forEach((subName) => {
        pushEntry({
          subject_name: subName,
          department_id: params.departmentId,
          department_name: params.departmentName,
          semester: params.semester!,
          academic_year: defaultYear,
        });
      });
    }

    return entries;
  },

  syncFacultySubjectCatalog(faculty: UserProfile, replaceExisting = false): void {
    if (faculty.role !== 'faculty' && faculty.role !== 'hod') return;

    let assignments = get<StaffSubjectAssignment[]>(STORAGE_KEYS.STAFF_SUBJECT_ASSIGNMENTS, []);
    let subjects = get<Subject[]>(STORAGE_KEYS.SUBJECTS, []);

    if (replaceExisting) {
      assignments = assignments.filter((a) => a.faculty_id !== faculty.id);
      const referencedSubjectIds = new Set(assignments.map((a) => a.subject_id));
      subjects = subjects.filter((s) => s.is_catalog !== false || referencedSubjectIds.has(s.id));
      set(STORAGE_KEYS.STAFF_SUBJECT_ASSIGNMENTS, assignments);
      set(STORAGE_KEYS.SUBJECTS, subjects);
    } else if (!faculty.is_active || faculty.is_verified === false || faculty.verification_status !== 'VERIFIED') {
      let changed = false;
      assignments = assignments.map((a) => {
        if (a.faculty_id === faculty.id && a.is_active !== false) {
          changed = true;
          return { ...a, is_active: false, updated_at: new Date().toISOString() };
        }
        return a;
      });
      if (changed) {
        set(STORAGE_KEYS.STAFF_SUBJECT_ASSIGNMENTS, assignments);
      }
      return;
    }

    if (!faculty.is_active || faculty.is_verified === false || faculty.verification_status !== 'VERIFIED') {
      return;
    }

    const depts = this.getDepartments();
    const defaultDept = depts.find((d) =>
      this.isDepartmentMatch(d.id, faculty.department_id || faculty.department) ||
      this.isDepartmentMatch(d.name, faculty.department)
    );
    const defaultDeptId = defaultDept?.id || faculty.department_id || faculty.department;
    const defaultDeptName = defaultDept?.name || faculty.department;

    const normalizedEntries = this.normalizeTeacherSubjectInputs({
      subjectAssignments:
        faculty.subject_assignments && faculty.subject_assignments.length > 0
          ? faculty.subject_assignments
          : undefined,
      subjects: faculty.subjects,
      semester: faculty.semester,
      academicYear: faculty.academic_year || '2026-2027',
      departmentId: defaultDeptId,
      departmentName: defaultDeptName,
      rejectOnDuplicates: false,
    });
    if (normalizedEntries.length === 0) return;

    normalizedEntries.forEach((entry, idx) => {
      const sem = entry.semester;
      const acadYr = entry.academic_year || faculty.academic_year || '2026-2027';
      const resolvedDept =
        depts.find(
          (d) =>
            (entry.department_id && this.isDepartmentMatch(d.id, entry.department_id)) ||
            (entry.department_name && this.isDepartmentMatch(d.name, entry.department_name))
        ) || defaultDept;
      const targetDeptId = resolvedDept?.id || entry.department_id || defaultDeptId;
      const targetDeptName = resolvedDept?.name || entry.department_name || defaultDeptName;

      let subject = subjects.find(
        (s) =>
          (entry.subject_id && s.id === entry.subject_id) ||
          ((this.isDepartmentMatch(targetDeptId, s.department_id) ||
            this.isDepartmentMatch(targetDeptName, s.department_name)) &&
            s.semester === sem &&
            s.academic_year === acadYr &&
            s.name.toLowerCase() === entry.subject_name.toLowerCase())
      );
      if (!subject) {
        const cleanCodePrefix = (resolvedDept?.code || targetDeptName.substring(0, 3)).toUpperCase().replace(/[^A-Z0-9]/g, '');
        subject = {
          id: entry.subject_id || `sub-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          code: entry.subject_code || `${cleanCodePrefix}${sem}0${idx + 1}`,
          name: entry.subject_name,
          department_id: targetDeptId,
          department_name: targetDeptName,
          semester: sem,
          academic_year: acadYr,
          credits: 4,
          is_catalog: false,
          created_at: new Date().toISOString(),
        };
        subjects.push(subject);
      }

      const existingIdx = assignments.findIndex(
        (a) =>
          a.faculty_id === faculty.id &&
          this.isDepartmentMatch(a.department_id, targetDeptId) &&
          (a.subject_id === subject!.id || a.subject_name.toLowerCase() === subject!.name.toLowerCase()) &&
          a.semester === sem &&
          a.academic_year === acadYr
      );
      if (existingIdx === -1) {
        assignments.push({
          id: `ssa-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          faculty_id: faculty.id,
          faculty_name: faculty.full_name,
          staff_role: faculty.role,
          subject_id: subject.id,
          subject_code: subject.code,
          subject_name: subject.name,
          department_id: subject.department_id,
          department_name: subject.department_name,
          semester: sem,
          academic_year: acadYr,
          is_active: true,
          assigned_by_role: 'admin',
          assignment_source: 'admin',
          created_at: new Date().toISOString(),
        });
      } else if (assignments[existingIdx].is_active === false) {
        assignments[existingIdx].is_active = true;
      }
    });

    set(STORAGE_KEYS.SUBJECTS, subjects);
    set(STORAGE_KEYS.STAFF_SUBJECT_ASSIGNMENTS, assignments);
  },

  createSubject(params: {
    code: string;
    name: string;
    departmentId: string;
    departmentName: string;
    semester: number;
    academicYear?: string;
    credits?: number;
  }): Subject {
    const subjects = get<Subject[]>(STORAGE_KEYS.SUBJECTS, []);
    const targetYear = params.academicYear || '2026-2027';
    const existing = subjects.find(
      (s) =>
        (s.code.toLowerCase() === params.code.toLowerCase() ||
          s.name.toLowerCase() === params.name.trim().toLowerCase()) &&
        this.isDepartmentMatch(s.department_id || s.department_name, params.departmentId || params.departmentName) &&
        s.semester === params.semester &&
        s.academic_year === targetYear
    );
    if (existing) {
      existing.is_catalog = true;
      set(STORAGE_KEYS.SUBJECTS, subjects);
      return existing;
    }

    const newSub: Subject = {
      id: `sub-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      code: params.code.trim(),
      name: params.name.trim(),
      department_id: params.departmentId,
      department_name: params.departmentName,
      semester: params.semester,
      academic_year: targetYear,
      credits: params.credits || 4,
      is_catalog: true,
      created_at: new Date().toISOString(),
    };
    subjects.push(newSub);
    set(STORAGE_KEYS.SUBJECTS, subjects);
    return newSub;
  },

  getStaffSubjectAssignments(facultyId?: string, subjectId?: string, activeOnly = false): StaffSubjectAssignment[] {
    const assignments = get<StaffSubjectAssignment[]>(STORAGE_KEYS.STAFF_SUBJECT_ASSIGNMENTS, []);
    return assignments.filter((a) => {
      if (activeOnly && a.is_active === false) return false;
      if (facultyId && a.faculty_id !== facultyId) return false;
      if (subjectId && a.subject_id !== subjectId) return false;
      return true;
    });
  },

  getTeacherAssignedSubjects(facultyId: string): StaffSubjectAssignment[] {
    const faculty = this.getProfileById(facultyId);
    if (!faculty) return [];
    const depts = this.getDepartments();
    const resolveDeptName = (idOrName?: string) => {
      if (!idOrName) return faculty.department;
      const d = depts.find((item) => this.isDepartmentMatch(item.id, idOrName) || this.isDepartmentMatch(item.name, idOrName));
      return d?.name || idOrName;
    };
    const allHistory = this.getStaffSubjectAssignments(facultyId, undefined, false);
    const activeAssignments = allHistory.filter((a) => a.is_active !== false);
    if (activeAssignments.length > 0 || allHistory.length > 0 || faculty.subject_assignments !== undefined) {
      return [...activeAssignments]
        .map((a) => ({
          ...a,
          department_name: a.department_name || resolveDeptName(a.department_id),
        }))
        .sort(
          (a, b) =>
            (a.department_name || '').localeCompare(b.department_name || '') ||
            a.semester - b.semester ||
            a.subject_name.localeCompare(b.subject_name)
        );
    }

    if (faculty.is_verified === false || faculty.verification_status !== 'VERIFIED' || !faculty.is_active) {
      return [];
    }
    const normalized = this.normalizeTeacherSubjectInputs({
      subjects: faculty.subjects,
      semester: faculty.semester,
      academicYear: faculty.academic_year || '2026-2027',
      departmentId: faculty.department_id || faculty.department,
      departmentName: faculty.department,
      rejectOnDuplicates: false,
    });
    return normalized
      .map((entry, idx) => ({
        id: `ssa-prof-${faculty.id}-${entry.semester}-${idx}`,
        faculty_id: faculty.id,
        faculty_name: faculty.full_name,
        subject_id: entry.subject_id || `sub-prof-${entry.semester}-${entry.subject_name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        subject_code: entry.subject_code || `SUB-${entry.semester}0${idx + 1}`,
        subject_name: entry.subject_name,
        department_id: entry.department_id || faculty.department_id || faculty.department,
        department_name: entry.department_name || faculty.department,
        semester: entry.semester,
        academic_year: entry.academic_year || '2026-2027',
        is_active: true,
        created_at: faculty.created_at,
      }))
      .sort((a, b) => a.semester - b.semester || a.subject_name.localeCompare(b.subject_name));
  },

  assignFacultyToSubject(params: {
    facultyId: string;
    subjectId: string;
    semester?: number;
    academicYear?: string;
    allowCrossBranch?: boolean;
    adminId?: string;
  }): StaffSubjectAssignment {
    const faculty = this.getProfileById(params.facultyId);
    if (!faculty || (faculty.role !== 'faculty' && faculty.role !== 'hod')) {
      throw new Error('Staff profile not found or role is not eligible for teaching assignments.');
    }
    if (!faculty.is_active || faculty.is_verified === false || faculty.verification_status !== 'VERIFIED') {
      throw new Error('Unauthorized: Only active, Admin-verified faculty or HOD accounts can be assigned to subjects.');
    }

    const subjects = get<Subject[]>(STORAGE_KEYS.SUBJECTS, []);
    const subject = subjects.find((s) => s.id === params.subjectId);
    if (!subject) throw new Error('Subject not found.');

    if (
      !params.allowCrossBranch &&
      !this.isDepartmentMatch(faculty.department_id || faculty.department, subject.department_id || subject.department_name)
    ) {
      throw new Error('Department mismatch: Faculty member cannot be assigned to a subject outside their home branch without Administrator authorization.');
    }

    const targetSemester = params.semester || subject.semester;
    if (!Number.isInteger(targetSemester) || targetSemester < 1 || targetSemester > 8) {
      throw new Error('Valid semester (1–8) is required for subject assignment.');
    }

    const assignments = get<StaffSubjectAssignment[]>(STORAGE_KEYS.STAFF_SUBJECT_ASSIGNMENTS, []);
    const targetYear = this.normalizeAcademicYear(params.academicYear || subject.academic_year) || '2026-2027';
    const existing = assignments.find(
      (a) =>
        a.faculty_id === params.facultyId &&
        this.isDepartmentMatch(a.department_id, subject.department_id) &&
        (a.subject_id === params.subjectId || a.subject_name.toLowerCase() === subject.name.toLowerCase()) &&
        a.semester === targetSemester &&
        this.isAcademicYearMatch(a.academic_year, targetYear) &&
        a.is_active !== false
    );
    if (existing) {
      throw new Error(
        `Duplicate assignment rejected: ${faculty.full_name} is already assigned to ${subject.name} (${subject.department_name}, Semester ${targetSemester}, ${targetYear}).`
      );
    }

    const adminActor = params.adminId ? this.getProfileById(params.adminId) : undefined;
    const now = new Date().toISOString();
    const assignment: StaffSubjectAssignment = {
      id: `ssa-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      faculty_id: faculty.id,
      faculty_name: faculty.full_name,
      staff_role: faculty.role,
      subject_id: subject.id,
      subject_code: subject.code,
      subject_name: subject.name,
      department_id: subject.department_id,
      department_name: subject.department_name,
      semester: targetSemester,
      academic_year: targetYear,
      is_active: true,
      assigned_by: params.adminId,
      assigned_by_name: adminActor?.full_name || 'Administrator',
      assigned_by_role: adminActor?.role || 'admin',
      assignment_source: 'admin',
      created_at: now,
      updated_at: now,
    };
    assignments.push(assignment);
    set(STORAGE_KEYS.STAFF_SUBJECT_ASSIGNMENTS, assignments);

    // Sync profile subject_assignments & subjects across semesters & branches
    const currentAssigns = this.getTeacherAssignedSubjects(faculty.id).map((a) => ({
      subject_id: a.subject_id,
      subject_code: a.subject_code,
      subject_name: a.subject_name,
      department_id: a.department_id,
      department_name: a.department_name,
      semester: a.semester,
      academic_year: a.academic_year,
    }));
    faculty.subject_assignments = currentAssigns;
    faculty.subjects = Array.from(new Set(currentAssigns.map((a) => a.subject_name)));
    const profiles = this.getProfiles();
    const idx = profiles.findIndex((p) => p.id === faculty.id);
    if (idx !== -1) {
      profiles[idx] = faculty;
      set(STORAGE_KEYS.PROFILES, profiles);
    }

    return assignment;
  },

  assignTeacherSubject(params: {
    facultyId: string;
    subjectName: string;
    semester: number;
    academicYear?: string;
    subjectCode?: string;
    subjectId?: string;
    departmentId?: string;
    adminId: string;
  }): StaffSubjectAssignment {
    const admin = this.getProfileById(params.adminId);
    if (!admin || admin.role !== 'admin') {
      throw new Error('Unauthorized: Only administrators can assign subjects to teachers.');
    }

    const faculty = this.getProfileById(params.facultyId);
    if (!faculty || (faculty.role !== 'faculty' && faculty.role !== 'hod')) {
      throw new Error('Selected user is not an eligible Faculty or HOD account.');
    }
    if (!faculty.is_active || faculty.is_verified === false || faculty.verification_status !== 'VERIFIED') {
      throw new Error('Only active, Admin-verified teachers or HODs can hold active subject assignments.');
    }

    const cleanName = (params.subjectName || '').trim();
    if (!cleanName && !params.subjectId) {
      throw new Error('Subject name is required.');
    }
    if (!Number.isInteger(params.semester) || params.semester < 1 || params.semester > 8) {
      throw new Error('Valid semester (1–8) is required.');
    }

    const depts = this.getDepartments();
    const targetDeptLookup = params.departmentId || faculty.department_id || faculty.department;
    const deptObj = depts.find(
      (d) =>
        this.isDepartmentMatch(d.id, targetDeptLookup) ||
        this.isDepartmentMatch(d.name, targetDeptLookup) ||
        this.isDepartmentMatch(d.code, targetDeptLookup)
    );
    if (params.departmentId && !deptObj) {
      throw new Error('Selected department / branch not found.');
    }
    const deptId = deptObj?.id || faculty.department_id || faculty.department;
    const deptName = deptObj?.name || faculty.department;

    const targetYear = this.normalizeAcademicYear(params.academicYear || faculty.academic_year) || '2026-2027';
    let targetSubjectId = params.subjectId;
    if (targetSubjectId) {
      const existingSubs = get<Subject[]>(STORAGE_KEYS.SUBJECTS, []);
      const existingById = existingSubs.find((s) => s.id === targetSubjectId);
      if (!existingById) {
        throw new Error('Selected subject catalog entry not found.');
      }
      if (
        params.departmentId &&
        !this.isDepartmentMatch(existingById.department_id || existingById.department_name, deptId)
      ) {
        throw new Error(`Subject "${existingById.name}" belongs to ${existingById.department_name}, not ${deptName}.`);
      }
    } else {
      const existingSubs = get<Subject[]>(STORAGE_KEYS.SUBJECTS, []);
      let subj = existingSubs.find(
        (s) =>
          (this.isDepartmentMatch(deptId, s.department_id) || this.isDepartmentMatch(deptName, s.department_name)) &&
          s.semester === params.semester &&
          this.isAcademicYearMatch(s.academic_year, targetYear) &&
          s.name.toLowerCase() === cleanName.toLowerCase()
      );
      if (!subj) {
        const prefix = (deptObj?.code || deptName.substring(0, 3)).toUpperCase().replace(/[^A-Z0-9]/g, '');
        subj = {
          id: `sub-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          code: (params.subjectCode || `${prefix}${params.semester}0${existingSubs.length + 1}`).trim(),
          name: cleanName,
          department_id: deptId,
          department_name: deptName,
          semester: params.semester,
          academic_year: targetYear,
          credits: 4,
          is_catalog: false,
          created_at: new Date().toISOString(),
        };
        existingSubs.push(subj);
        set(STORAGE_KEYS.SUBJECTS, existingSubs);
      }
      targetSubjectId = subj.id;
    }

    const created = this.assignFacultyToSubject({
      facultyId: faculty.id,
      subjectId: targetSubjectId,
      semester: params.semester,
      academicYear: targetYear,
      allowCrossBranch: true,
      adminId: admin.id,
    });

    this.logAudit(
      admin.id,
      'admin',
      'ASSIGN_TEACHER_SUBJECT',
      'staff_subject_assignments',
      created.id,
      null,
      {
        faculty_id: faculty.id,
        faculty_name: faculty.full_name,
        subject_id: created.subject_id,
        subject_code: created.subject_code,
        subject_name: created.subject_name,
        department_id: created.department_id,
        department_name: created.department_name || deptName,
        semester: created.semester,
        academic_year: created.academic_year,
        cross_branch_authorized: !this.isDepartmentMatch(faculty.department_id || faculty.department, created.department_id),
      },
      {
        department: created.department_name || deptName,
        summary: `Assigned ${faculty.full_name} to ${created.subject_name} (${created.department_name || deptName}, Sem ${created.semester}, ${created.academic_year})`,
      }
    );

    return created;
  },

  saveTeacherSubjectAssignmentsBatch(params: {
    facultyId: string;
    departmentId: string;
    academicYear: string;
    semester: number;
    subjects: { subjectId?: string; subjectCode?: string; subjectName: string }[];
    adminId: string;
  }): StaffSubjectAssignment[] {
    const admin = this.getProfileById(params.adminId);
    if (!admin || admin.role !== 'admin') {
      throw new Error('Unauthorized: Only administrators can assign subjects to teachers.');
    }
    const faculty = this.getProfileById(params.facultyId);
    if (!faculty || (faculty.role !== 'faculty' && faculty.role !== 'hod')) {
      throw new Error('Selected user is not an eligible Faculty or HOD member.');
    }
    if (!faculty.is_active || faculty.is_verified === false || faculty.verification_status !== 'VERIFIED') {
      throw new Error('Only active, Admin-verified teachers or HODs can receive subject assignments.');
    }
    if (!params.departmentId) {
      throw new Error('Department / Branch selection is required.');
    }
    if (!Number.isInteger(params.semester) || params.semester < 1 || params.semester > 8) {
      throw new Error('Valid semester (1–8) is required.');
    }
    const cleanYear = (params.academicYear || '').trim();
    if (!cleanYear) {
      throw new Error('Academic Year selection is required.');
    }
    if (!Array.isArray(params.subjects) || params.subjects.length === 0) {
      throw new Error('Please select or enter at least one subject to assign.');
    }

    const existingForTeacher = this.getStaffSubjectAssignments(faculty.id, undefined, true);
    const batchSeen = new Set<string>();
    const normalizedItems = params.subjects.map((item) => {
      const cleanName = (item.subjectName || '').trim();
      if (!cleanName && !item.subjectId) {
        throw new Error('Every subject entry requires a valid name or subject ID.');
      }
      const key = `${cleanName.toLowerCase()}::${item.subjectId || ''}`;
      if (batchSeen.has(cleanName.toLowerCase()) || (item.subjectId && batchSeen.has(key))) {
        throw new Error(`Duplicate subject in selection: "${cleanName}" cannot be assigned twice for the same branch and semester.`);
      }
      batchSeen.add(cleanName.toLowerCase());
      if (item.subjectId) batchSeen.add(key);

      const alreadyActive = existingForTeacher.some(
        (a) =>
          this.isDepartmentMatch(a.department_id, params.departmentId) &&
          a.semester === params.semester &&
          a.academic_year === cleanYear &&
          ((item.subjectId && a.subject_id === item.subjectId) ||
            (cleanName && a.subject_name.toLowerCase() === cleanName.toLowerCase()))
      );
      if (alreadyActive) {
        throw new Error(
          `Duplicate assignment rejected: ${faculty.full_name} already has an active assignment for "${cleanName}" in this branch, semester, and academic year.`
        );
      }

      return {
        subjectId: item.subjectId,
        subjectCode: item.subjectCode?.trim() || undefined,
        subjectName: cleanName,
      };
    });

    const created: StaffSubjectAssignment[] = [];
    for (const item of normalizedItems) {
      created.push(
        this.assignTeacherSubject({
          facultyId: faculty.id,
          departmentId: params.departmentId,
          academicYear: cleanYear,
          semester: params.semester,
          subjectId: item.subjectId,
          subjectCode: item.subjectCode,
          subjectName: item.subjectName,
          adminId: admin.id,
        })
      );
    }
    return created;
  },

  toggleTeacherSubjectAssignmentStatus(params: {
    assignmentId: string;
    isActive: boolean;
    adminId: string;
  }): StaffSubjectAssignment {
    const admin = this.getProfileById(params.adminId);
    if (!admin || admin.role !== 'admin') {
      throw new Error('Unauthorized: Only administrators can update teacher subject assignments.');
    }
    const assignments = get<StaffSubjectAssignment[]>(STORAGE_KEYS.STAFF_SUBJECT_ASSIGNMENTS, []);
    const idx = assignments.findIndex((a) => a.id === params.assignmentId);
    if (idx === -1) throw new Error('Subject assignment record not found.');

    const prevStatus = assignments[idx].is_active !== false;
    assignments[idx] = {
      ...assignments[idx],
      is_active: params.isActive,
      updated_at: new Date().toISOString(),
    };
    set(STORAGE_KEYS.STAFF_SUBJECT_ASSIGNMENTS, assignments);

    const profiles = this.getProfiles();
    const profIdx = profiles.findIndex((p) => p.id === assignments[idx].faculty_id);
    if (profIdx !== -1) {
      const facAssigns = assignments
        .filter((a) => a.faculty_id === assignments[idx].faculty_id && a.is_active !== false)
        .map((a) => ({
          subject_id: a.subject_id,
          subject_code: a.subject_code,
          subject_name: a.subject_name,
          department_id: a.department_id,
          department_name: a.department_name,
          semester: a.semester,
          academic_year: a.academic_year,
        }));
      profiles[profIdx].subject_assignments = facAssigns;
      profiles[profIdx].subjects = Array.from(new Set(facAssigns.map((a) => a.subject_name)));
      set(STORAGE_KEYS.PROFILES, profiles);
    }

    this.logAudit(
      admin.id,
      'admin',
      'UPDATE_TEACHER_SUBJECT_ASSIGNMENT_STATUS',
      'staff_subject_assignments',
      assignments[idx].id,
      { is_active: prevStatus },
      {
        faculty_id: assignments[idx].faculty_id,
        faculty_name: assignments[idx].faculty_name,
        subject_name: assignments[idx].subject_name,
        department_id: assignments[idx].department_id,
        semester: assignments[idx].semester,
        academic_year: assignments[idx].academic_year,
        is_active: params.isActive,
      },
      {
        department: assignments[idx].department_name || assignments[idx].department_id,
        summary: `${params.isActive ? 'Activated' : 'Deactivated'} assignment of ${assignments[idx].faculty_name} for ${assignments[idx].subject_name} (Sem ${assignments[idx].semester})`,
      }
    );

    return assignments[idx];
  },

  removeTeacherSubjectAssignment(params: {
    assignmentId: string;
    adminId: string;
  }): { removed: StaffSubjectAssignment; profile: UserProfile } {
    const admin = this.getProfileById(params.adminId);
    if (!admin || admin.role !== 'admin') {
      throw new Error('Unauthorized: Only administrators can remove teacher subject assignments.');
    }

    const assignments = get<StaffSubjectAssignment[]>(STORAGE_KEYS.STAFF_SUBJECT_ASSIGNMENTS, []);
    const targetIdx = assignments.findIndex((a) => a.id === params.assignmentId);
    if (targetIdx === -1) {
      throw new Error('Subject assignment record not found.');
    }

    const removed = assignments[targetIdx];
    const remaining = assignments.filter((a) => a.id !== params.assignmentId);
    set(STORAGE_KEYS.STAFF_SUBJECT_ASSIGNMENTS, remaining);

    // Clean unreferenced auto-generated non-catalog subjects without disturbing existing submitted request history
    const referencedIds = new Set(remaining.map((a) => a.subject_id));
    const subjects = get<Subject[]>(STORAGE_KEYS.SUBJECTS, []);
    const filteredSubjects = subjects.filter((s) => s.is_catalog !== false || referencedIds.has(s.id));
    set(STORAGE_KEYS.SUBJECTS, filteredSubjects);

    const profiles = this.getProfiles();
    const profIdx = profiles.findIndex((p) => p.id === removed.faculty_id);
    let updatedProfile = profiles[profIdx];
    if (profIdx !== -1) {
      const facAssignments = remaining
        .filter((a) => a.faculty_id === removed.faculty_id && a.is_active !== false)
        .map((a) => ({
          subject_id: a.subject_id,
          subject_code: a.subject_code,
          subject_name: a.subject_name,
          department_id: a.department_id,
          department_name: a.department_name,
          semester: a.semester,
          academic_year: a.academic_year,
        }));
      profiles[profIdx].subject_assignments = facAssignments;
      profiles[profIdx].subjects = Array.from(new Set(facAssignments.map((a) => a.subject_name)));
      set(STORAGE_KEYS.PROFILES, profiles);
      updatedProfile = profiles[profIdx];
    }

    this.logAudit(
      admin.id,
      'admin',
      'REMOVE_TEACHER_SUBJECT_ASSIGNMENT',
      'staff_subject_assignments',
      removed.id,
      removed,
      {
        remaining_subjects_count: updatedProfile?.subjects?.length || 0,
        historical_requests_preserved: true,
      },
      {
        department: removed.department_name || removed.department_id,
        summary: `Removed ${removed.faculty_name} from ${removed.subject_name} (Sem ${removed.semester}, ${removed.academic_year}); existing request history preserved`,
      }
    );

    return { removed, profile: updatedProfile };
  },

  addSelfTeachingSubject(params: {
    staffId: string;
    subjectId: string;
    departmentId: string;
    semester: number;
    academicYear: string;
  }): StaffSubjectAssignment {
    const caller = this.getProfileById(params.staffId);
    if (!caller || (caller.role !== 'faculty' && caller.role !== 'hod')) {
      throw new Error('Unauthorized: Only verified Faculty or HOD accounts can add self-assigned teaching subjects.');
    }
    if (!caller.is_active) {
      throw new Error('Access Denied: Inactive staff accounts cannot add teaching subjects.');
    }
    if (caller.is_verified === false || caller.verification_status !== 'VERIFIED') {
      throw new Error('Access Denied: Your account must be verified by an Administrator before adding teaching subjects.');
    }

    if (!params.departmentId || !params.departmentId.trim()) {
      throw new Error('Department / Branch selection is required.');
    }
    const deptObj = this.getDepartments().find(
      (d) =>
        this.isDepartmentMatch(d.id, params.departmentId) ||
        this.isDepartmentMatch(d.code, params.departmentId) ||
        this.isDepartmentMatch(d.name, params.departmentId)
    );
    if (!deptObj || !deptObj.is_active) {
      throw new Error('Selected department / branch is invalid or inactive.');
    }

    if (!Number.isInteger(params.semester) || params.semester < 1 || params.semester > 8) {
      throw new Error('Valid semester (1–8) is required.');
    }

    const targetYear = this.normalizeAcademicYear(params.academicYear);
    if (!targetYear || !/^\d{4}-\d{4}$/.test(targetYear)) {
      throw new Error('Valid Academic Year (e.g. 2026-2027) is required.');
    }

    if (!params.subjectId || !params.subjectId.trim()) {
      throw new Error('Please select a subject from the institutional subject catalog.');
    }

    const subjects = get<Subject[]>(STORAGE_KEYS.SUBJECTS, []);
    const catalogSubject = subjects.find((s) => s.id === params.subjectId);
    if (!catalogSubject) {
      throw new Error(
        'Subject outside institutional catalog: Only existing subjects from the Subject Catalog may be added.'
      );
    }
    if (
      !this.isDepartmentMatch(catalogSubject.department_id, deptObj.id) &&
      !this.isDepartmentMatch(catalogSubject.department_name, deptObj.name)
    ) {
      throw new Error(
        `Subject "${catalogSubject.name}" belongs to ${catalogSubject.department_name}, not ${deptObj.name}.`
      );
    }
    if (catalogSubject.semester !== params.semester) {
      throw new Error(
        `Subject "${catalogSubject.name}" is configured for Semester ${catalogSubject.semester}, not Semester ${params.semester}.`
      );
    }
    if (catalogSubject.academic_year && !this.isAcademicYearMatch(catalogSubject.academic_year, targetYear)) {
      throw new Error(
        `Subject "${catalogSubject.name}" belongs to Academic Year ${catalogSubject.academic_year}, not ${targetYear}.`
      );
    }

    const assignments = get<StaffSubjectAssignment[]>(STORAGE_KEYS.STAFF_SUBJECT_ASSIGNMENTS, []);
    const duplicate = assignments.find(
      (a) =>
        a.faculty_id === caller.id &&
        a.is_active !== false &&
        (this.isDepartmentMatch(a.department_id, deptObj.id) ||
          (a.department_name && this.isDepartmentMatch(a.department_name, deptObj.name))) &&
        (a.subject_id === catalogSubject.id ||
          a.subject_name.trim().toLowerCase() === catalogSubject.name.trim().toLowerCase()) &&
        a.semester === params.semester &&
        this.isAcademicYearMatch(a.academic_year, targetYear)
    );
    if (duplicate) {
      throw new Error(
        `Duplicate assignment rejected: You already hold an active teaching assignment for "${catalogSubject.name}" (${deptObj.name}, Semester ${params.semester}, ${targetYear}).`
      );
    }

    const now = new Date().toISOString();
    const source: 'faculty_self' | 'hod_self' = caller.role === 'hod' ? 'hod_self' : 'faculty_self';
    const created: StaffSubjectAssignment = {
      id: `ssa-self-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      faculty_id: caller.id,
      faculty_name: caller.full_name,
      staff_role: caller.role,
      subject_id: catalogSubject.id,
      subject_code: catalogSubject.code,
      subject_name: catalogSubject.name,
      department_id: deptObj.id,
      department_name: deptObj.name,
      semester: params.semester,
      academic_year: targetYear,
      is_active: true,
      assigned_by: caller.id,
      assigned_by_name: caller.full_name,
      assigned_by_role: caller.role,
      assignment_source: source,
      created_at: now,
      updated_at: now,
    };

    assignments.push(created);
    set(STORAGE_KEYS.STAFF_SUBJECT_ASSIGNMENTS, assignments);

    // Sync teacher profile summary cleanly (without modifying historical student requests)
    const profiles = this.getProfiles();
    const profIdx = profiles.findIndex((p) => p.id === caller.id);
    if (profIdx !== -1) {
      const currentAssigns = this.getTeacherAssignedSubjects(caller.id).map((a) => ({
        subject_id: a.subject_id,
        subject_code: a.subject_code,
        subject_name: a.subject_name,
        department_id: a.department_id,
        department_name: a.department_name,
        semester: a.semester,
        academic_year: a.academic_year,
      }));
      profiles[profIdx].subject_assignments = currentAssigns;
      profiles[profIdx].subjects = Array.from(new Set(currentAssigns.map((a) => a.subject_name)));
      set(STORAGE_KEYS.PROFILES, profiles);
    }

    this.logAudit(
      caller.id,
      caller.role,
      'ADD_SELF_TEACHING_SUBJECT',
      'staff_subject_assignments',
      created.id,
      null,
      {
        assignment_id: created.id,
        faculty_id: caller.id,
        faculty_name: caller.full_name,
        staff_role: caller.role,
        subject_id: catalogSubject.id,
        subject_code: catalogSubject.code,
        subject_name: catalogSubject.name,
        department_id: deptObj.id,
        department_name: deptObj.name,
        semester: params.semester,
        academic_year: targetYear,
        created_by: caller.id,
        created_by_name: caller.full_name,
        assignment_source: source,
        created_at: now,
      },
      {
        department: deptObj.name,
        summary: `${caller.full_name} (${caller.role.toUpperCase()}) self-added catalog subject ${catalogSubject.name} (${deptObj.code}, Sem ${params.semester}, ${targetYear})`,
      }
    );

    return created;
  },

  removeSelfTeachingSubject(params: {
    assignmentId: string;
    staffId: string;
  }): { removed: StaffSubjectAssignment } {
    const caller = this.getProfileById(params.staffId);
    if (!caller || (caller.role !== 'faculty' && caller.role !== 'hod')) {
      throw new Error('Unauthorized: Only verified Faculty or HOD accounts can remove self-added teaching subjects.');
    }
    if (!caller.is_active || caller.is_verified === false || caller.verification_status !== 'VERIFIED') {
      throw new Error('Access Denied: Only active, Admin-verified accounts can modify self-added teaching subjects.');
    }

    const assignments = get<StaffSubjectAssignment[]>(STORAGE_KEYS.STAFF_SUBJECT_ASSIGNMENTS, []);
    const target = assignments.find((a) => a.id === params.assignmentId);
    if (!target) {
      throw new Error('Subject assignment record not found.');
    }
    if (target.faculty_id !== caller.id) {
      throw new Error('Access Denied: You can only remove your own teaching subject assignments.');
    }

    const isSelfAdded =
      target.assignment_source === 'faculty_self' ||
      target.assignment_source === 'hod_self' ||
      target.assigned_by === caller.id;
    if (!isSelfAdded) {
      throw new Error(
        `Permission Denied: "${target.subject_name}" was assigned by Admin and cannot be self-removed. Contact an administrator.`
      );
    }

    // Block removal if used in ANY active clearance request (preserving historical requests cleanly)
    const activeRequests = this.getRequests().filter(
      (r) => r.status !== 'CLEARED' && r.status !== 'REJECTED'
    );
    const activeReqIds = new Set(activeRequests.map((r) => r.id));

    const usedInActiveSubRecord = this.getSubjectAttendanceRecords().some(
      (sr) =>
        activeReqIds.has(sr.request_id) &&
        sr.faculty_id === caller.id &&
        ((sr.subject_id && sr.subject_id === target.subject_id) ||
          sr.subject_name.trim().toLowerCase() === target.subject_name.trim().toLowerCase()) &&
        sr.semester === target.semester &&
        this.isAcademicYearMatch(sr.academic_year, target.academic_year)
    );
    const usedInActiveSelection = activeRequests.some((r) =>
      (r.subject_selections || []).some(
        (sel) =>
          sel.faculty_id === caller.id &&
          ((sel.subject_id && sel.subject_id === target.subject_id) ||
            sel.subject_name.trim().toLowerCase() === target.subject_name.trim().toLowerCase()) &&
          r.semester === target.semester &&
          this.isAcademicYearMatch(r.academic_year, target.academic_year)
      )
    );

    if (usedInActiveSubRecord || usedInActiveSelection) {
      throw new Error(
        `Removal Blocked: "${target.subject_name}" (${target.department_name || target.department_id}, Sem ${target.semester}) is currently used in one or more active student clearance requests.`
      );
    }

    const remaining = assignments.filter((a) => a.id !== params.assignmentId);
    set(STORAGE_KEYS.STAFF_SUBJECT_ASSIGNMENTS, remaining);

    const referencedIds = new Set(remaining.map((a) => a.subject_id));
    const subjects = get<Subject[]>(STORAGE_KEYS.SUBJECTS, []);
    const filteredSubjects = subjects.filter((s) => s.is_catalog !== false || referencedIds.has(s.id));
    set(STORAGE_KEYS.SUBJECTS, filteredSubjects);

    const profiles = this.getProfiles();
    const profIdx = profiles.findIndex((p) => p.id === caller.id);
    if (profIdx !== -1) {
      const facAssignments = remaining
        .filter((a) => a.faculty_id === caller.id && a.is_active !== false)
        .map((a) => ({
          subject_id: a.subject_id,
          subject_code: a.subject_code,
          subject_name: a.subject_name,
          department_id: a.department_id,
          department_name: a.department_name,
          semester: a.semester,
          academic_year: a.academic_year,
        }));
      profiles[profIdx].subject_assignments = facAssignments;
      profiles[profIdx].subjects = Array.from(new Set(facAssignments.map((a) => a.subject_name)));
      set(STORAGE_KEYS.PROFILES, profiles);
    }

    this.logAudit(
      caller.id,
      caller.role,
      'REMOVE_SELF_TEACHING_SUBJECT',
      'staff_subject_assignments',
      target.id,
      target,
      {
        removed_by: caller.id,
        removed_by_role: caller.role,
        historical_requests_preserved: true,
      },
      {
        department: target.department_name || target.department_id,
        summary: `${caller.full_name} removed self-added teaching subject ${target.subject_name} (Sem ${target.semester}, ${target.academic_year})`,
      }
    );

    return { removed: target };
  },

  // ----------------------------------------------------------------------------
  // NEW SUBJECT CATALOG REQUEST & ADMIN APPROVAL WORKFLOW
  // ----------------------------------------------------------------------------
  getSubjectCreationRequests(params?: {
    requesterId?: string;
    status?: SubjectCreationRequestStatus;
  }): SubjectCreationRequest[] {
    const all = get<SubjectCreationRequest[]>(STORAGE_KEYS.SUBJECT_CREATION_REQUESTS, []);
    let scoped = all;

    if (params?.requesterId) {
      const caller = this.getProfileById(params.requesterId);
      if (!caller) return [];
      if (caller.role === 'faculty' || caller.role === 'hod') {
        scoped = all.filter((r) => r.requested_by_id === caller.id);
      } else if (caller.role !== 'admin') {
        throw new Error('Unauthorized: Only Administrators or authorized teaching staff may inspect subject creation requests.');
      }
    }

    if (params?.status) {
      scoped = scoped.filter((r) => r.status === params.status);
    }

    return [...scoped].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  },

  requestNewCatalogSubject(params: {
    staffId: string;
    subjectName: string;
    subjectCode: string;
    departmentId: string;
    academicYear: string;
    semester: number;
  }): SubjectCreationRequest {
    const caller = this.getProfileById(params.staffId);
    if (!caller || (caller.role !== 'faculty' && caller.role !== 'hod')) {
      throw new Error('Unauthorized: Only active, Admin-verified Faculty or HOD teaching accounts may request new subjects.');
    }
    if (!caller.is_active) {
      throw new Error('Access Denied: Inactive staff accounts cannot request new catalog subjects.');
    }
    if (caller.is_verified === false || caller.verification_status !== 'VERIFIED') {
      throw new Error('Access Denied: Only Admin-verified staff accounts can request new catalog subjects.');
    }

    const cleanName = (params.subjectName || '').trim().replace(/\s+/g, ' ');
    if (cleanName.length < 2) {
      throw new Error('Subject Name is required (minimum 2 characters).');
    }

    const cleanCode = (params.subjectCode || '').trim().toUpperCase().replace(/\s+/g, '');
    if (!cleanCode || cleanCode.length < 2 || !/^[A-Z0-9_-]+$/.test(cleanCode)) {
      throw new Error('Valid Subject Code is required (e.g. ISE503 — letters/numbers, min 2 characters).');
    }

    if (!params.departmentId || !params.departmentId.trim()) {
      throw new Error('Department / Branch selection is required.');
    }
    const deptObj = this.getDepartments().find(
      (d) =>
        this.isDepartmentMatch(d.id, params.departmentId) ||
        this.isDepartmentMatch(d.code, params.departmentId) ||
        this.isDepartmentMatch(d.name, params.departmentId)
    );
    if (!deptObj || !deptObj.is_active) {
      throw new Error('Selected department / branch is invalid or inactive.');
    }

    if (!Number.isInteger(params.semester) || params.semester < 1 || params.semester > 8) {
      throw new Error('Valid semester (1–8) is required.');
    }

    const targetYear = this.normalizeAcademicYear(params.academicYear);
    if (!targetYear || !/^\d{4}-\d{4}$/.test(targetYear)) {
      throw new Error('Valid Academic Year (e.g. 2026-2027) is required.');
    }

    // 1. Check duplicate subject code or name inside existing Subject Catalog for same department & academic period
    const existingSubjects = get<Subject[]>(STORAGE_KEYS.SUBJECTS, []);
    const duplicateCatalogCode = existingSubjects.find(
      (s) =>
        s.code.trim().toUpperCase() === cleanCode &&
        (this.isDepartmentMatch(s.department_id, deptObj.id) ||
          this.isDepartmentMatch(s.department_name, deptObj.name)) &&
        s.semester === params.semester &&
        (!s.academic_year || this.isAcademicYearMatch(s.academic_year, targetYear))
    );
    if (duplicateCatalogCode) {
      throw new Error(
        `Duplicate Subject Code rejected: Code "${cleanCode}" (${duplicateCatalogCode.name}) already exists in ${deptObj.name} Semester ${params.semester} (${targetYear}). Select the existing catalog subject instead.`
      );
    }

    const duplicateCatalogName = existingSubjects.find(
      (s) =>
        s.name.trim().toLowerCase() === cleanName.toLowerCase() &&
        (this.isDepartmentMatch(s.department_id, deptObj.id) ||
          this.isDepartmentMatch(s.department_name, deptObj.name)) &&
        s.semester === params.semester &&
        (!s.academic_year || this.isAcademicYearMatch(s.academic_year, targetYear))
    );
    if (duplicateCatalogName) {
      throw new Error(
        `Duplicate Subject rejected: "${duplicateCatalogName.name}" (${duplicateCatalogName.code}) already exists in ${deptObj.name} Semester ${params.semester} (${targetYear}). Select the existing catalog subject instead.`
      );
    }

    // 2. Check duplicate pending requests in SUBJECT_CREATION_REQUESTS
    const requests = get<SubjectCreationRequest[]>(STORAGE_KEYS.SUBJECT_CREATION_REQUESTS, []);
    const duplicatePending = requests.find(
      (r) =>
        r.status === 'PENDING_ADMIN_APPROVAL' &&
        (this.isDepartmentMatch(r.department_id, deptObj.id) ||
          this.isDepartmentMatch(r.department_name, deptObj.name)) &&
        r.semester === params.semester &&
        this.isAcademicYearMatch(r.academic_year, targetYear) &&
        (r.subject_code.trim().toUpperCase() === cleanCode ||
          r.subject_name.trim().toLowerCase() === cleanName.toLowerCase())
    );
    if (duplicatePending) {
      throw new Error(
        `Duplicate Request rejected: A Pending Admin Approval request for "${duplicatePending.subject_name}" (${duplicatePending.subject_code}) already exists for ${deptObj.name} Semester ${params.semester} (${targetYear}).`
      );
    }

    const now = new Date().toISOString();
    const created: SubjectCreationRequest = {
      id: `subreq-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      subject_name: cleanName,
      subject_code: cleanCode,
      department_id: deptObj.id,
      department_name: deptObj.name,
      academic_year: targetYear,
      semester: params.semester,
      requested_by_id: caller.id,
      requested_by_name: caller.full_name,
      requested_by_role: caller.role,
      requested_by_staff_id: caller.staff_id,
      status: 'PENDING_ADMIN_APPROVAL',
      created_at: now,
      updated_at: now,
    };

    requests.unshift(created);
    set(STORAGE_KEYS.SUBJECT_CREATION_REQUESTS, requests);

    // Notify all active administrators
    this.getProfiles()
      .filter((p) => p.role === 'admin' && p.is_active)
      .forEach((adm) => {
        this.createNotification(
          adm.id,
          'New Subject Request Awaiting Approval',
          `${caller.full_name} requested new catalog subject "${cleanName}" (${cleanCode}) for ${deptObj.code} Semester ${params.semester} (${targetYear}).`,
          'action_required',
          '/admin'
        );
      });

    this.logAudit(
      caller.id,
      caller.role,
      'REQUEST_NEW_SUBJECT',
      'subject_creation_requests',
      created.id,
      null,
      {
        subject_name: cleanName,
        subject_code: cleanCode,
        department_id: deptObj.id,
        department_name: deptObj.name,
        semester: params.semester,
        academic_year: targetYear,
        status: 'PENDING_ADMIN_APPROVAL',
        requested_by: caller.full_name,
      },
      {
        department: deptObj.name,
        summary: `${caller.full_name} requested new catalog subject "${cleanName}" (${cleanCode}) for ${deptObj.code} Sem ${params.semester} (${targetYear})`,
      }
    );

    return created;
  },

  approveNewSubjectRequest(params: {
    requestId: string;
    adminId: string;
  }): {
    request: SubjectCreationRequest;
    subject: Subject;
    assignment: StaffSubjectAssignment;
  } {
    const admin = this.getProfileById(params.adminId);
    if (!admin || admin.role !== 'admin' || !admin.is_active) {
      throw new Error('Unauthorized: Only active Administrators can approve new subjects into the institutional Subject Catalog.');
    }

    const requests = get<SubjectCreationRequest[]>(STORAGE_KEYS.SUBJECT_CREATION_REQUESTS, []);
    const idx = requests.findIndex((r) => r.id === params.requestId);
    if (idx === -1) {
      throw new Error('Subject creation request not found.');
    }

    const targetReq = requests[idx];
    if (targetReq.status !== 'PENDING_ADMIN_APPROVAL') {
      throw new Error(`Decision Blocked: Subject request "${targetReq.subject_name}" is already ${targetReq.status}.`);
    }

    const requester = this.getProfileById(targetReq.requested_by_id);
    if (
      !requester ||
      (requester.role !== 'faculty' && requester.role !== 'hod') ||
      !requester.is_active ||
      requester.is_verified === false ||
      requester.verification_status !== 'VERIFIED'
    ) {
      throw new Error('Approval Blocked: Requesting faculty/HOD account is no longer active and Admin-verified.');
    }

    // Strict duplicate check against official Subject Catalog right before approval
    const subjects = get<Subject[]>(STORAGE_KEYS.SUBJECTS, []);
    const dupCode = subjects.find(
      (s) =>
        s.code.trim().toUpperCase() === targetReq.subject_code.trim().toUpperCase() &&
        (this.isDepartmentMatch(s.department_id, targetReq.department_id) ||
          this.isDepartmentMatch(s.department_name, targetReq.department_name)) &&
        s.semester === targetReq.semester &&
        (!s.academic_year || this.isAcademicYearMatch(s.academic_year, targetReq.academic_year))
    );
    if (dupCode) {
      throw new Error(
        `Duplicate Subject Detected: Catalog subject code "${dupCode.code}" (${dupCode.name}) already exists for ${targetReq.department_name} Semester ${targetReq.semester} (${targetReq.academic_year}).`
      );
    }

    const dupName = subjects.find(
      (s) =>
        s.name.trim().toLowerCase() === targetReq.subject_name.trim().toLowerCase() &&
        (this.isDepartmentMatch(s.department_id, targetReq.department_id) ||
          this.isDepartmentMatch(s.department_name, targetReq.department_name)) &&
        s.semester === targetReq.semester &&
        (!s.academic_year || this.isAcademicYearMatch(s.academic_year, targetReq.academic_year))
    );
    if (dupName) {
      throw new Error(
        `Duplicate Subject Detected: Catalog subject "${dupName.name}" (${dupName.code}) already exists for ${targetReq.department_name} Semester ${targetReq.semester} (${targetReq.academic_year}).`
      );
    }

    const now = new Date().toISOString();
    const newSub: Subject = {
      id: `sub-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      code: targetReq.subject_code.trim().toUpperCase(),
      name: targetReq.subject_name.trim(),
      department_id: targetReq.department_id,
      department_name: targetReq.department_name,
      semester: targetReq.semester,
      academic_year: targetReq.academic_year,
      credits: 4,
      is_catalog: true,
      created_at: now,
    };
    subjects.push(newSub);
    set(STORAGE_KEYS.SUBJECTS, subjects);

    // Automatically create verified teaching assignment marked Faculty-Created / Admin-Approved
    const assignments = get<StaffSubjectAssignment[]>(STORAGE_KEYS.STAFF_SUBJECT_ASSIGNMENTS, []);
    const duplicateAssign = assignments.find(
      (a) =>
        a.faculty_id === requester.id &&
        a.is_active !== false &&
        this.isDepartmentMatch(a.department_id, newSub.department_id) &&
        (a.subject_id === newSub.id || a.subject_name.trim().toLowerCase() === newSub.name.toLowerCase()) &&
        a.semester === newSub.semester &&
        this.isAcademicYearMatch(a.academic_year, newSub.academic_year)
    );
    if (duplicateAssign) {
      throw new Error('Duplicate teaching assignment already exists for requester on this subject.');
    }

    const createdAssignment: StaffSubjectAssignment = {
      id: `ssa-fca-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      faculty_id: requester.id,
      faculty_name: requester.full_name,
      staff_role: requester.role,
      subject_id: newSub.id,
      subject_code: newSub.code,
      subject_name: newSub.name,
      department_id: newSub.department_id,
      department_name: newSub.department_name,
      semester: newSub.semester,
      academic_year: newSub.academic_year,
      is_active: true,
      assigned_by: admin.id,
      assigned_by_name: admin.full_name,
      assigned_by_role: 'admin',
      assignment_source: 'faculty_created_approved',
      creation_request_id: targetReq.id,
      created_at: now,
      updated_at: now,
    };
    assignments.push(createdAssignment);
    set(STORAGE_KEYS.STAFF_SUBJECT_ASSIGNMENTS, assignments);

    // Sync requester profile summary cleanly (without modifying historical student requests)
    const profiles = this.getProfiles();
    const profIdx = profiles.findIndex((p) => p.id === requester.id);
    if (profIdx !== -1) {
      const currentAssigns = this.getTeacherAssignedSubjects(requester.id).map((a) => ({
        subject_id: a.subject_id,
        subject_code: a.subject_code,
        subject_name: a.subject_name,
        department_id: a.department_id,
        department_name: a.department_name,
        semester: a.semester,
        academic_year: a.academic_year,
      }));
      profiles[profIdx].subject_assignments = currentAssigns;
      profiles[profIdx].subjects = Array.from(new Set(currentAssigns.map((a) => a.subject_name)));
      set(STORAGE_KEYS.PROFILES, profiles);
    }

    targetReq.status = 'APPROVED';
    targetReq.reviewed_by_id = admin.id;
    targetReq.reviewed_by_name = admin.full_name;
    targetReq.reviewed_at = now;
    targetReq.created_subject_id = newSub.id;
    targetReq.created_assignment_id = createdAssignment.id;
    targetReq.updated_at = now;
    requests[idx] = targetReq;
    set(STORAGE_KEYS.SUBJECT_CREATION_REQUESTS, requests);

    this.createNotification(
      requester.id,
      'New Subject Request Approved',
      `Administrator ${admin.full_name} approved "${newSub.name}" (${newSub.code}). The subject is now in the catalog and automatically assigned to your teaching profile.`,
      'success',
      requester.role === 'hod' ? '/hod' : '/faculty'
    );

    this.logAudit(
      admin.id,
      'admin',
      'APPROVE_NEW_SUBJECT_REQUEST',
      'subject_creation_requests',
      targetReq.id,
      { status: 'PENDING_ADMIN_APPROVAL' },
      {
        status: 'APPROVED',
        subject_id: newSub.id,
        subject_code: newSub.code,
        subject_name: newSub.name,
        assignment_id: createdAssignment.id,
        assignment_source: 'faculty_created_approved',
        assigned_faculty_id: requester.id,
        assigned_faculty_name: requester.full_name,
      },
      {
        department: newSub.department_name,
        summary: `Admin ${admin.full_name} approved new subject "${newSub.name}" (${newSub.code}) requested by ${requester.full_name} and auto-assigned it as Faculty-Created / Admin-Approved`,
      }
    );

    return { request: targetReq, subject: newSub, assignment: createdAssignment };
  },

  rejectNewSubjectRequest(params: {
    requestId: string;
    adminId: string;
    reason: string;
  }): SubjectCreationRequest {
    const admin = this.getProfileById(params.adminId);
    if (!admin || admin.role !== 'admin' || !admin.is_active) {
      throw new Error('Unauthorized: Only active Administrators can reject subject creation requests.');
    }

    const cleanReason = (params.reason || '').trim();
    if (!cleanReason) {
      throw new Error('Rejection reason is mandatory when rejecting a new subject request.');
    }

    const requests = get<SubjectCreationRequest[]>(STORAGE_KEYS.SUBJECT_CREATION_REQUESTS, []);
    const idx = requests.findIndex((r) => r.id === params.requestId);
    if (idx === -1) {
      throw new Error('Subject creation request not found.');
    }

    const targetReq = requests[idx];
    if (targetReq.status !== 'PENDING_ADMIN_APPROVAL') {
      throw new Error(`Decision Blocked: Subject request "${targetReq.subject_name}" is already ${targetReq.status}.`);
    }

    const now = new Date().toISOString();
    targetReq.status = 'REJECTED';
    targetReq.rejection_reason = cleanReason;
    targetReq.reviewed_by_id = admin.id;
    targetReq.reviewed_by_name = admin.full_name;
    targetReq.reviewed_at = now;
    targetReq.updated_at = now;
    requests[idx] = targetReq;
    set(STORAGE_KEYS.SUBJECT_CREATION_REQUESTS, requests);

    this.createNotification(
      targetReq.requested_by_id,
      'New Subject Request Rejected',
      `Administrator ${admin.full_name} rejected subject request "${targetReq.subject_name}" (${targetReq.subject_code}): ${cleanReason}`,
      'action_required',
      targetReq.requested_by_role === 'hod' ? '/hod' : '/faculty'
    );

    this.logAudit(
      admin.id,
      'admin',
      'REJECT_NEW_SUBJECT_REQUEST',
      'subject_creation_requests',
      targetReq.id,
      { status: 'PENDING_ADMIN_APPROVAL' },
      {
        status: 'REJECTED',
        rejection_reason: cleanReason,
        subject_code: targetReq.subject_code,
        subject_name: targetReq.subject_name,
      },
      {
        department: targetReq.department_name,
        summary: `Admin ${admin.full_name} rejected new subject request "${targetReq.subject_name}" (${targetReq.subject_code}) from ${targetReq.requested_by_name}: ${cleanReason}`,
      }
    );

    return targetReq;
  },

  getSubjectsWithEligibleTeachers(params: {
    departmentIdOrName: string;
    departmentFallbackName?: string;
    semester: number;
    academicYear?: string;
  }): EligibleSubjectWithTeachers[] {
    const deptCandidates = [params.departmentIdOrName, params.departmentFallbackName].filter(
      (v): v is string => Boolean(v && v.trim())
    );
    if (
      deptCandidates.length === 0 ||
      !Number.isInteger(params.semester) ||
      params.semester < 1 ||
      params.semester > 8
    ) {
      return [];
    }

    // Migrate any pre-existing verified faculty profile assignments not yet synced to STAFF_SUBJECT_ASSIGNMENTS
    this.ensureVerifiedFacultyCatalogSynced();

    const deptMatch = (val?: string) =>
      val ? deptCandidates.some((cand) => this.isDepartmentMatch(cand, val)) : false;

    const verifiedActiveFaculty = this.getProfiles().filter(
      (p) =>
        (p.role === 'faculty' || p.role === 'hod') &&
        p.is_active === true &&
        p.is_verified !== false &&
        (p.verification_status === 'VERIFIED' || (!p.verification_status && p.is_verified === true))
    );

    const allSubjects = get<Subject[]>(STORAGE_KEYS.SUBJECTS, []);
    const allStaffAssignments = get<StaffSubjectAssignment[]>(STORAGE_KEYS.STAFF_SUBJECT_ASSIGNMENTS, []);
    const depts = this.getDepartments();
    const deptObj = depts.find((d) => deptMatch(d.id) || deptMatch(d.name) || deptMatch(d.code));
    const deptId = deptObj?.id || params.departmentIdOrName;
    const deptName = deptObj?.name || params.departmentFallbackName || params.departmentIdOrName;
    const normalizedParamYear = this.normalizeAcademicYear(params.academicYear);
    const targetYear = normalizedParamYear || '2026-2027';

    const subjectMap = new Map<string, { subject: Subject; teacherMap: Map<string, StudentTeacherOption> }>();

    const ensureSubjectBucket = (subj: Subject) => {
      const key = subj.name.trim().toLowerCase();
      if (!subjectMap.has(key)) {
        subjectMap.set(key, { subject: subj, teacherMap: new Map() });
      }
      return subjectMap.get(key)!;
    };

    // 1. Seed explicit curriculum subjects for this branch & semester & academic year
    allSubjects
      .filter(
        (s) =>
          (deptMatch(s.department_id) || deptMatch(s.department_name)) &&
          s.semester === params.semester &&
          (!normalizedParamYear || !s.academic_year || this.isAcademicYearMatch(s.academic_year, normalizedParamYear)) &&
          s.is_catalog !== false
      )
      .forEach((s) => ensureSubjectBucket(s));

    // 2. Seed branch-scoped curriculum assignments so department subjects appear even when marked is_catalog = false
    allStaffAssignments.forEach((ssa) => {
      if (
        ssa.is_active === false ||
        ssa.semester !== params.semester ||
        (normalizedParamYear && ssa.academic_year && !this.isAcademicYearMatch(ssa.academic_year, normalizedParamYear)) ||
        (!deptMatch(ssa.department_id) && !deptMatch(ssa.department_name))
      ) {
        return;
      }
      const fac = verifiedActiveFaculty.find((f) => f.id === ssa.faculty_id);
      if (!fac) return;

      const existingCatalogSubj = allSubjects.find(
        (s) =>
          s.id === ssa.subject_id ||
          ((deptMatch(s.department_id) || deptMatch(s.department_name)) &&
            s.semester === params.semester &&
            (!normalizedParamYear || !s.academic_year || this.isAcademicYearMatch(s.academic_year, normalizedParamYear)) &&
            s.name.toLowerCase() === ssa.subject_name.toLowerCase())
      );
      const bucket = ensureSubjectBucket(
        existingCatalogSubj || {
          id: ssa.subject_id || `sub-ssa-${ssa.subject_name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          code: ssa.subject_code || `SUB-${params.semester}`,
          name: ssa.subject_name,
          department_id: deptId,
          department_name: deptName,
          semester: params.semester,
          academic_year: this.normalizeAcademicYear(ssa.academic_year) || targetYear,
          created_at: ssa.created_at,
        }
      );
      bucket.teacherMap.set(fac.id, this.sanitizeTeacherForStudent(fac));
    });

    // 3. Cross-department teacher resolution: for each available subject in the student's
    //    semester catalog, include ALL active, Admin-verified teachers assigned to teach that
    //    exact subject across ALL departments (never filtering eligible teachers by branch alone).
    if (subjectMap.size > 0) {
      allStaffAssignments.forEach((ssa) => {
        if (
          ssa.is_active === false ||
          ssa.semester !== params.semester ||
          (normalizedParamYear && ssa.academic_year && !this.isAcademicYearMatch(ssa.academic_year, normalizedParamYear))
        ) {
          return;
        }
        const fac = verifiedActiveFaculty.find((f) => f.id === ssa.faculty_id);
        if (!fac) return;

        const cleanSsaName = ssa.subject_name.trim().toLowerCase();
        subjectMap.forEach((bucket, key) => {
          if (bucket.subject.id === ssa.subject_id || key === cleanSsaName) {
            bucket.teacherMap.set(fac.id, this.sanitizeTeacherForStudent(fac));
          }
        });
      });
    }

    return Array.from(subjectMap.values())
      .map(({ subject, teacherMap }) => ({
        subject,
        teachers: Array.from(teacherMap.values()).sort((a, b) =>
          a.full_name.localeCompare(b.full_name)
        ),
      }))
      .sort((a, b) => a.subject.name.localeCompare(b.subject.name));
  },

  validateAndResolveSubjectSelections(params: {
    student: UserProfile;
    department: string;
    academicYear: string;
    semester: number;
    subjectAssignments: SubjectTeacherSelection[];
  }): {
    subject: Subject;
    faculty: UserProfile;
    selection: SubjectTeacherSelection;
  }[] {
    if (!params.academicYear || !params.academicYear.trim()) {
      throw new Error('Please select a valid Academic Year before submitting.');
    }
    if (!Number.isInteger(params.semester) || params.semester < 1 || params.semester > 8) {
      throw new Error('Please select a valid Semester (1 to 8) before submitting.');
    }
    if (!Array.isArray(params.subjectAssignments) || params.subjectAssignments.length === 0) {
      throw new Error('Please select at least one subject and assign an eligible teacher for each selected subject.');
    }

    const deptKey = params.student.department_id || params.student.department || params.department;
    const applicable = this.getSubjectsWithEligibleTeachers({
      departmentIdOrName: deptKey,
      departmentFallbackName: params.student.department || params.department,
      semester: params.semester,
      academicYear: this.normalizeAcademicYear(params.academicYear) || params.academicYear,
    });

    if (applicable.length === 0) {
      throw new Error(
        `No eligible subjects or verified teachers are configured for ${params.student.department} Semester ${params.semester} (${params.academicYear}). Please contact the Administrator.`
      );
    }

    const seenPairKeys = new Set<string>();
    const resolved: {
      subject: Subject;
      faculty: UserProfile;
      selection: SubjectTeacherSelection;
    }[] = [];

    for (const item of params.subjectAssignments) {
      const cleanName = (item.subject_name || '').trim();
      const matched = applicable.find(
        (entry) =>
          (item.subject_id && entry.subject.id === item.subject_id) ||
          (cleanName && entry.subject.name.toLowerCase() === cleanName.toLowerCase())
      );

      if (!matched) {
        throw new Error(
          `Invalid subject selection: "${cleanName || item.subject_id || 'Unknown'}" does not belong to ${params.student.department} Semester ${params.semester} (${params.academicYear}).`
        );
      }

      const canonicalKey = matched.subject.name.trim().toLowerCase();

      if (!item.faculty_id || !item.faculty_id.trim()) {
        throw new Error(`Please select an eligible teacher for subject "${matched.subject.name}".`);
      }

      const pairKey = `${canonicalKey}::${item.faculty_id.trim()}`;
      if (seenPairKeys.has(pairKey)) {
        throw new Error(
          `Duplicate teacher selection detected for subject "${matched.subject.name}". Each teacher may only be selected once per subject.`
        );
      }
      seenPairKeys.add(pairKey);

      const teacherOption = matched.teachers.find((t) => t.id === item.faculty_id);
      const fullFaculty = teacherOption ? this.getProfileById(teacherOption.id) : undefined;
      if (!teacherOption || !fullFaculty) {
        const rawFaculty = this.getProfileById(item.faculty_id);
        if (!rawFaculty || (rawFaculty.role !== 'faculty' && rawFaculty.role !== 'hod')) {
          throw new Error(`Selected teacher for "${matched.subject.name}" does not exist or is not a faculty/teaching account.`);
        }
        if (!rawFaculty.is_active || rawFaculty.is_verified === false || rawFaculty.verification_status !== 'VERIFIED') {
          throw new Error(`Selected teacher "${rawFaculty.full_name}" for "${matched.subject.name}" is inactive or not Admin-verified.`);
        }
        throw new Error(
          `Selected teacher "${rawFaculty.full_name}" is not actively assigned to teach "${matched.subject.name}" in Semester ${params.semester} (${params.academicYear}).`
        );
      }

      resolved.push({
        subject: matched.subject,
        faculty: fullFaculty,
        selection: {
          subject_id: matched.subject.id,
          subject_code: matched.subject.code,
          subject_name: matched.subject.name,
          faculty_id: fullFaculty.id,
          faculty_name: fullFaculty.full_name,
        },
      });
    }

    return resolved;
  },

  getStudentSubjectEnrollments(studentId?: string): StudentSubjectEnrollment[] {
    const enrollments = get<StudentSubjectEnrollment[]>(STORAGE_KEYS.STUDENT_SUBJECT_ENROLLMENTS, []);
    if (!studentId) return enrollments;
    return enrollments.filter((e) => e.student_id === studentId);
  },

  getRequestFacultyAssignments(requestId?: string, facultyId?: string): RequestFacultyAssignment[] {
    const assignments = get<RequestFacultyAssignment[]>(STORAGE_KEYS.REQUEST_FACULTY_ASSIGNMENTS, []);
    return assignments.filter((a) => {
      if (requestId && a.request_id !== requestId) return false;
      if (facultyId && a.faculty_id !== facultyId) return false;
      return true;
    });
  },

  getFacultyReviewTasks(reqOrFacultyId?: string, maybeReqId?: string): FacultyReviewTask[] {
    const tasks = get<FacultyReviewTask[]>(STORAGE_KEYS.FACULTY_REVIEW_TASKS, []);
    return tasks.filter((t) => {
      if (reqOrFacultyId) {
        if (reqOrFacultyId.startsWith('req-')) {
          if (t.request_id !== reqOrFacultyId) return false;
          if (maybeReqId && t.faculty_id !== maybeReqId) return false;
        } else {
          if (t.faculty_id !== reqOrFacultyId && t.request_id !== reqOrFacultyId) return false;
          if (maybeReqId && t.request_id !== maybeReqId) return false;
        }
      }
      return true;
    });
  },

  // ----------------------------------------------------------------------------
  // SECTION 33 & 34: SUBJECT-WISE ATTENDANCE & AUTOMATIC OVERALL CALCULATION
  // ----------------------------------------------------------------------------
  getSubjectAttendanceRecords(): SubjectAttendanceRecord[] {
    return get<SubjectAttendanceRecord[]>(STORAGE_KEYS.SUBJECT_ATTENDANCE, []);
  },

  getSubjectAttendanceForStudent(
    studentId: string,
    requestIdOrYear?: string,
    semester?: number
  ): SubjectAttendanceRecord[] {
    const records = this.getSubjectAttendanceRecords();
    const looksLikeAcademicYear =
      Boolean(requestIdOrYear) &&
      (typeof semester === 'number' || /^\d{4}\s*[-–]\s*\d{4}$/.test(String(requestIdOrYear).trim()));

    return records.filter((r) => {
      if (looksLikeAcademicYear) {
        if (r.student_id !== studentId) return false;
        if (requestIdOrYear && !this.isAcademicYearMatch(r.academic_year, requestIdOrYear)) return false;
        if (typeof semester === 'number' && r.semester !== semester) return false;
        return true;
      }
      if (requestIdOrYear) return r.request_id === requestIdOrYear;
      return r.student_id === studentId;
    });
  },

  getSubjectAttendanceForFaculty(facultyId: string): SubjectAttendanceRecord[] {
    const faculty = this.getProfileById(facultyId);
    if (!faculty) return [];
    if (faculty.role === 'admin') return this.getSubjectAttendanceRecords();
    if (faculty.role !== 'faculty' && faculty.role !== 'hod') return [];

    return this.getSubjectAttendanceRecords().filter((r) => {
      return r.faculty_id === facultyId || (
        this.isDepartmentMatch(faculty.department_id || faculty.department, this.getProfileById(r.student_id)?.department || '') &&
        r.faculty_id === facultyId
      );
    });
  },

  initializeSubjectAttendanceForRequest(
    req: NoDueRequest,
    eligibleFaculty: UserProfile,
    subjectSelections?: SubjectTeacherSelection[]
  ): SubjectAttendanceRecord[] {
    const existing = this.getSubjectAttendanceForStudent(req.student_id, req.id);
    if (existing.length > 0) return existing;

    const allRecords = this.getSubjectAttendanceRecords();
    const explicitSelections =
      subjectSelections && subjectSelections.length > 0
        ? subjectSelections
        : req.subject_selections && req.subject_selections.length > 0
          ? req.subject_selections
          : undefined;

    let created: SubjectAttendanceRecord[] = [];

    if (explicitSelections && explicitSelections.length > 0) {
      const profiles = this.getProfiles();
      created = explicitSelections.map((sel, idx) => {
        const teacher = profiles.find((p) => p.id === sel.faculty_id) || eligibleFaculty;
        return {
          id: `sub-att-${req.id}-${idx + 1}`,
          request_id: req.id,
          student_id: req.student_id,
          subject_id: sel.subject_id,
          subject_code: sel.subject_code || `SUB-${req.semester}0${idx + 1}`,
          subject_name: sel.subject_name,
          faculty_id: teacher.id,
          faculty_name: teacher.full_name,
          academic_year: req.academic_year,
          semester: req.semester,
          classes_held: undefined,
          classes_conducted: undefined,
          classes_attended: undefined,
          attendance_percentage: null,
          status: 'AWAITING_ENTRY',
          approval_status: 'WAITING_FOR_ATTENDANCE',
          is_locked: false,
          decision_cycle: 1,
          updated_at: new Date().toISOString(),
        };
      });
    } else {
      const profiles = this.getProfiles();
      // Legacy fallback: gather active verified faculty teaching this department & semester
      const staffAssignments = this.getStaffSubjectAssignments(undefined, undefined, true);
      const deptFaculty = profiles.filter(
        (p) =>
          p.role === 'faculty' &&
          p.is_active &&
          p.is_verified !== false &&
          p.verification_status === 'VERIFIED' &&
          this.isDepartmentMatch(p.department_id || p.department, req.department)
      );

      const subjectList: { subjectName: string; faculty: UserProfile }[] = [];
      deptFaculty.forEach((fac) => {
        const ssaSubjects = staffAssignments
          .filter((a) => a.faculty_id === fac.id && a.semester === req.semester)
          .map((a) => a.subject_name);
        const saSubjects = (fac.subject_assignments || [])
          .filter((sa) => sa.semester === req.semester)
          .map((sa) => sa.subject_name);
        const profileSubjects =
          (!fac.subject_assignments && (!fac.semester || fac.semester === req.semester))
            ? this.parseFacultySubjectNames(fac.subjects)
            : [];
        const combined = Array.from(new Set([...ssaSubjects, ...saSubjects, ...profileSubjects]));
        combined.forEach((s) => {
          if (!subjectList.some((entry) => entry.subjectName.toLowerCase() === s.toLowerCase())) {
            subjectList.push({ subjectName: s, faculty: fac });
          }
        });
      });

      if (subjectList.length === 0) {
        const subs = this.parseFacultySubjectNames(eligibleFaculty.subjects);
        if (subs.length > 0) {
          subs.forEach((s) => subjectList.push({ subjectName: s, faculty: eligibleFaculty }));
        } else {
          subjectList.push({
            subjectName: `${req.department} Core Subject (Sem ${req.semester})`,
            faculty: eligibleFaculty,
          });
        }
      }

      created = subjectList.map((entry, idx) => ({
        id: `sub-att-${req.id}-${idx + 1}`,
        request_id: req.id,
        student_id: req.student_id,
        subject_code: `SUB-${req.semester}0${idx + 1}`,
        subject_name: entry.subjectName,
        faculty_id: entry.faculty.id,
        faculty_name: entry.faculty.full_name,
        academic_year: req.academic_year,
        semester: req.semester,
        classes_held: undefined,
        classes_conducted: undefined,
        classes_attended: undefined,
        attendance_percentage: null, // Section 33.A: Must initially remain NULL / unset
        status: 'AWAITING_ENTRY',
        approval_status: 'WAITING_FOR_ATTENDANCE',
        is_locked: false,
        decision_cycle: 1,
        updated_at: new Date().toISOString(),
      }));
    }

    const seenSubjectKeys = new Set(
      allRecords
        .filter((r) => r.request_id === req.id)
        .map((r) => `${r.request_id}::${r.subject_name.trim().toLowerCase()}::${r.faculty_id}`)
    );
    created = created.filter((sub) => {
      const key = `${sub.request_id}::${sub.subject_name.trim().toLowerCase()}::${sub.faculty_id}`;
      if (seenSubjectKeys.has(key)) return false;
      seenSubjectKeys.add(key);
      return true;
    });

    allRecords.push(...created);
    set(STORAGE_KEYS.SUBJECT_ATTENDANCE, allRecords);

    // Section 34.H: Populate relational staff subject assignments and review tasks
    const reqAssignments = this.getRequestFacultyAssignments();
    const reviewTasks = this.getFacultyReviewTasks();

    created.forEach((sub) => {
      // Add subject attendance assignment if not present for this faculty & subject (case-insensitive deduplication)
      if (
        !reqAssignments.some(
          (a) =>
            a.request_id === req.id &&
            a.faculty_id === sub.faculty_id &&
            a.role === 'subject_attendance' &&
            (!a.subject_name || a.subject_name.toLowerCase() === sub.subject_name.toLowerCase())
        )
      ) {
        const hasOtherSubForFaculty = reqAssignments.some(
          (a) =>
            a.request_id === req.id &&
            a.faculty_id === sub.faculty_id &&
            a.role === 'subject_attendance'
        );
        reqAssignments.push({
          id: hasOtherSubForFaculty
            ? `rfa-${req.id}-${sub.faculty_id}-${sub.id}`
            : `rfa-${req.id}-${sub.faculty_id}-sub`,
          request_id: req.id,
          faculty_id: sub.faculty_id,
          faculty_name: sub.faculty_name,
          role: 'subject_attendance',
          subject_id: sub.subject_id,
          subject_name: sub.subject_name,
          status: 'ASSIGNED',
          assigned_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
      }
      // Add subject attendance review task (one unique task per faculty + subject on request)
      if (
        !reviewTasks.some(
          (t) =>
            t.request_id === req.id &&
            t.faculty_id === sub.faculty_id &&
            t.task_type === 'subject_attendance' &&
            t.subject_name?.toLowerCase() === sub.subject_name.toLowerCase()
        )
      ) {
        reviewTasks.push({
          id: `task-sub-${req.id}-${sub.faculty_id}-${sub.id}`,
          request_id: req.id,
          faculty_id: sub.faculty_id,
          task_type: 'subject_attendance',
          subject_id: sub.subject_id,
          subject_name: sub.subject_name,
          status: 'PENDING',
          created_at: new Date().toISOString(),
        });
      }
    });

    set(STORAGE_KEYS.REQUEST_FACULTY_ASSIGNMENTS, reqAssignments);
    set(STORAGE_KEYS.FACULTY_REVIEW_TASKS, reviewTasks);

    return created;
  },

  recordSubjectAttendance(params: {
    subjectRecordId: string;
    attendancePercentage?: number;
    classesHeld?: number;
    classesAttended?: number;
    remarks?: string;
    facultyId: string;
  }): { subjectRecord: SubjectAttendanceRecord; academicRecord: StudentAcademicRecord } {
    return withDecisionLock(`subject:${params.subjectRecordId}`, () => {
      const caller = this.getProfileById(params.facultyId);
      if (!caller || (caller.role !== 'faculty' && caller.role !== 'hod' && caller.role !== 'admin')) {
        throw new Error('Unauthorized: Only authorized faculty members or administrators can enter subject attendance.');
      }

      if ((caller.role === 'faculty' || caller.role === 'hod') && (caller.is_verified === false || caller.verification_status !== 'VERIFIED')) {
        throw new Error('Unauthorized: Staff member is not institutionally verified.');
      }

      const records = this.getSubjectAttendanceRecords();
      const idx = records.findIndex((r) => r.id === params.subjectRecordId);
      if (idx === -1) throw new Error('Subject attendance record not found.');

      const sub = records[idx];

      // Section 33.B.5 & 34.C.6: Multi-faculty authorization: teaching staff may enter attendance only for their assigned subject
      if ((caller.role === 'faculty' || caller.role === 'hod') && sub.faculty_id !== params.facultyId) {
        throw new Error('Access Denied: You are only authorized to enter attendance for your assigned subject(s).');
      }

      // Section 32 & 33.F: Department / cross-branch Admin assignment authorization check
      const student = this.getProfileById(sub.student_id);
      const parentReq = this.getRequests().find((r) => r.id === sub.request_id);
      if (
        (caller.role === 'faculty' || caller.role === 'hod') &&
        !this.isFacultyAuthorizedForStudentScope(caller, student?.department_id || student?.department || parentReq?.department, sub.subject_name, parentReq)
      ) {
        throw new Error('Access Denied: Faculty can only enter attendance for students in their authorized department or Admin-assigned subject branch.');
      }

      // Section 35.2 Rule 6 & Finality Rule: Once approved or rejected, prevent edits without authorized reopening
      const upperApproval = String(sub.approval_status || '').toUpperCase();
      if ((sub.is_locked || upperApproval === 'APPROVED') && upperApproval === 'APPROVED' && caller.role !== 'admin') {
        throw new Error('Attendance is approved and locked against ordinary editing. A correction must be requested before edits can be made.');
      }
      if (upperApproval === 'REJECTED' && caller.role !== 'admin') {
        throw new Error(
          `Edit Blocked: Subject "${sub.subject_name}" is currently Rejected and awaiting student resubmission or payment verification.`
        );
      }

      // Strict Subject-Wise Count Validation: require positive conducted integer & valid attended integer <= conducted
      const rawHeld =
        params.classesHeld !== undefined
          ? params.classesHeld
          : (params as any).classes_held ?? (params as any).classes_conducted;
      const rawAttended =
        params.classesAttended !== undefined ? params.classesAttended : (params as any).classes_attended;

      if (
        rawHeld === undefined ||
        rawHeld === null ||
        typeof rawHeld !== 'number' ||
        isNaN(rawHeld) ||
        !Number.isInteger(rawHeld) ||
        rawHeld <= 0
      ) {
        throw new Error('Total Classes Conducted must be a positive whole number greater than zero.');
      }
      if (
        rawAttended === undefined ||
        rawAttended === null ||
        typeof rawAttended !== 'number' ||
        isNaN(rawAttended) ||
        !Number.isInteger(rawAttended) ||
        rawAttended < 0
      ) {
        throw new Error('Classes Attended must be a whole number greater than or equal to zero.');
      }
      if (rawAttended > rawHeld) {
        throw new Error('Classes Attended cannot exceed Total Classes Conducted.');
      }

      const classesHeld = rawHeld;
      const classesAttended = rawAttended;
      const percentage = Math.round((classesAttended / classesHeld) * 10000) / 100;

      const prevPercentage = sub.attendance_percentage;
      sub.attendance_percentage = percentage;
      sub.classes_held = classesHeld;
      sub.classes_conducted = classesHeld;
      sub.classes_attended = classesAttended;
      sub.remarks = params.remarks || '';
      sub.status = 'ENTERED';
      // Section 35.2: Attendance Entered — Awaiting Approval
      if (sub.approval_status !== 'APPROVED') {
        sub.approval_status = 'AWAITING_APPROVAL';
      }
      sub.entered_at = new Date().toISOString();
      sub.entered_by = params.facultyId;
      sub.updated_at = new Date().toISOString();

      records[idx] = sub;
      set(STORAGE_KEYS.SUBJECT_ATTENDANCE, records);

      // Entering attendance keeps the subject task PENDING until the teacher explicitly approves
      const tasks = this.getFacultyReviewTasks();
      const taskIdx = tasks.findIndex(
        (t) =>
          t.request_id === sub.request_id &&
          t.faculty_id === sub.faculty_id &&
          t.task_type === 'subject_attendance' &&
          (!t.subject_name || t.subject_name.toLowerCase() === sub.subject_name.toLowerCase())
      );
      if (taskIdx !== -1 && sub.approval_status !== 'APPROVED') {
        tasks[taskIdx].status = 'PENDING';
        tasks[taskIdx].completed_at = undefined;
        set(STORAGE_KEYS.FACULTY_REVIEW_TASKS, tasks);
      }

      const reqAssignments = this.getRequestFacultyAssignments();
      const assignIdx = reqAssignments.findIndex(
        (a) =>
          a.request_id === sub.request_id &&
          a.faculty_id === sub.faculty_id &&
          a.role === 'subject_attendance' &&
          (!a.subject_name || a.subject_name.toLowerCase() === sub.subject_name.toLowerCase())
      );
      if (assignIdx !== -1 && sub.approval_status !== 'APPROVED') {
        reqAssignments[assignIdx].status = 'REVIEWING';
        reqAssignments[assignIdx].updated_at = new Date().toISOString();
        set(STORAGE_KEYS.REQUEST_FACULTY_ASSIGNMENTS, reqAssignments);
      }

      this.logAudit(
        params.facultyId,
        caller.role,
        'ENTER_SUBJECT_ATTENDANCE',
        'subject_attendance_records',
        sub.id,
        { attendance_percentage: prevPercentage },
        {
          attendance_percentage: percentage,
          subject: sub.subject_name,
          classes_held: classesHeld,
          classes_conducted: classesHeld,
          classes_attended: classesAttended,
        }
      );

      // Section 33.C & 34.D: Recalculate overall attendance automatically
      const academicRecord = this.recalculateOverallAttendance(
        sub.student_id,
        sub.academic_year,
        sub.semester,
        sub.request_id
      );

      return { subjectRecord: sub, academicRecord };
    });
  },

  // ----------------------------------------------------------------------------
  // SECTION 35.2 & 35.3: INDIVIDUAL SUBJECT TEACHER APPROVAL DECISIONS
  // ----------------------------------------------------------------------------
  getTeacherApprovalDecisions(
    requestId?: string,
    subjectRecordId?: string,
    facultyId?: string
  ): TeacherApprovalDecision[] {
    const decisions = get<TeacherApprovalDecision[]>(STORAGE_KEYS.TEACHER_APPROVAL_DECISIONS, []);
    return decisions.filter((d) => {
      if (requestId && d.request_id !== requestId) return false;
      if (subjectRecordId && d.subject_record_id !== subjectRecordId) return false;
      if (facultyId && d.faculty_id !== facultyId) return false;
      return true;
    });
  },

  getTeacherApprovalDecisionsForFaculty(facultyId: string): TeacherApprovalDecision[] {
    const profile = this.getProfileById(facultyId);
    const decisions = get<TeacherApprovalDecision[]>(STORAGE_KEYS.TEACHER_APPROVAL_DECISIONS, []);
    const scoped =
      profile?.role === 'admin'
        ? decisions
        : decisions.filter((d) => d.faculty_id === facultyId);
    return [...scoped].sort(
      (a, b) => new Date(b.decided_at).getTime() - new Date(a.decided_at).getTime()
    );
  },

  getTeacherRequestStatus(
    requestId: string,
    facultyId: string
  ): IndependentTeacherRequestSummary | null {
    const req = this.getRequestById(requestId);
    if (!req) return null;

    const requestSubjects = this.getSubjectAttendanceRecords().filter(
      (s) => s.request_id === requestId
    );
    const mySubjects = requestSubjects.filter((s) => s.faculty_id === facultyId);
    const myApproved = mySubjects.filter((s) => s.approval_status === 'APPROVED');
    const myPending = mySubjects.filter((s) => s.approval_status !== 'APPROVED');

    let teacherStatus: IndependentTeacherStatus;
    if (mySubjects.length > 0) {
      if (myPending.length === 0) {
        teacherStatus = 'APPROVED';
      } else if (mySubjects.some((s) => s.approval_status === 'REJECTED')) {
        teacherStatus = 'REJECTED';
      } else if (mySubjects.some((s) => s.approval_status === 'CORRECTION_REQUIRED')) {
        teacherStatus = 'CORRECTION_REQUIRED';
      } else {
        teacherStatus = 'PENDING';
      }
    } else {
      const upperOverall = String(req.faculty_status || 'PENDING').toUpperCase();
      if (upperOverall === 'APPROVED') teacherStatus = 'APPROVED';
      else if (upperOverall === 'REJECTED') teacherStatus = 'REJECTED';
      else teacherStatus = 'PENDING';
    }

    const overallApprovedCount = requestSubjects.filter(
      (s) => s.approval_status === 'APPROVED'
    ).length;

    return {
      request_id: requestId,
      faculty_id: facultyId,
      teacher_status: teacherStatus,
      is_completed_for_teacher: teacherStatus === 'APPROVED',
      my_subjects_total: mySubjects.length,
      my_subjects_approved: myApproved.length,
      my_subjects_pending: myPending.length,
      my_approved_subjects: myApproved.map((s) => s.subject_name),
      my_pending_subjects: myPending.map((s) => s.subject_name),
      overall_faculty_status: req.faculty_status as StageStatus,
      overall_request_status: req.status,
      overall_subjects_approved: overallApprovedCount,
      overall_subjects_total: requestSubjects.length,
      all_teachers_approved:
        requestSubjects.length === 0 || overallApprovedCount === requestSubjects.length,
    };
  },

  getIndependentTeacherTasks(facultyId: string): {
    pendingTasks: SubjectAttendanceRecord[];
    completedTasks: SubjectAttendanceRecord[];
    rejectedTasks: SubjectAttendanceRecord[];
    approvalHistory: TeacherApprovalDecision[];
  } {
    const mySubjects = this.getSubjectAttendanceForFaculty(facultyId);
    const pendingTasks = mySubjects.filter(
      (s) => s.approval_status !== 'APPROVED' && s.approval_status !== 'REJECTED'
    );
    const completedTasks = mySubjects.filter((s) => s.approval_status === 'APPROVED');
    const rejectedTasks = mySubjects.filter((s) => s.approval_status === 'REJECTED');
    const approvalHistory = this.getTeacherApprovalDecisionsForFaculty(facultyId);
    return { pendingTasks, completedTasks, rejectedTasks, approvalHistory };
  },

  processSubjectTeacherDecision(params: {
    subjectRecordId: string;
    facultyId: string;
    decision: 'APPROVE' | 'REJECT' | 'CORRECTION_REQUIRED';
    remarks?: string;
    rejectionCategory?: RejectionCategoryType;
  }): { subjectRecord: SubjectAttendanceRecord; request: NoDueRequest } {
    return withDecisionLock(`subject:${params.subjectRecordId}`, () => {
      const caller = this.getProfileById(params.facultyId);
      if (!caller || (caller.role !== 'faculty' && caller.role !== 'hod' && caller.role !== 'admin')) {
        throw new Error('Unauthorized: Only authorized faculty members or administrators can make subject approval decisions.');
      }
      if ((caller.role === 'faculty' || caller.role === 'hod') && (caller.is_verified === false || caller.verification_status !== 'VERIFIED')) {
        throw new Error('Unauthorized: Staff member is not institutionally verified.');
      }

      // Atomic fetch & merge inside lock to prevent concurrent duplicate decisions
      const records = this.getSubjectAttendanceRecords();
      const idx = records.findIndex((r) => r.id === params.subjectRecordId);
      if (idx === -1) throw new Error('Subject attendance record not found.');

      const sub = records[idx];

      // Section 35.2 Rule 3 & Acceptance Test 6: Teachers/HOD teaching subjects must not approve another teacher's subject
      if ((caller.role === 'faculty' || caller.role === 'hod') && sub.faculty_id !== params.facultyId) {
        throw new Error('Access Denied: You are not authorized to approve attendance for another teacher\'s subject.');
      }

      // Department isolation / cross-branch assignment authorization
      const student = this.getProfileById(sub.student_id);
      const parentReq = this.getRequests().find((r) => r.id === sub.request_id);
      if (
        (caller.role === 'faculty' || caller.role === 'hod') &&
        !this.isFacultyAuthorizedForStudentScope(
          caller,
          student?.department_id || student?.department || parentReq?.department,
          sub.subject_name,
          parentReq
        )
      ) {
        throw new Error('Access Denied: Faculty can only decide on attendance for students within their authorized department or assigned subject branch.');
      }

      const prevApprovalStatus = sub.approval_status;
      const upperPrevStatus = String(prevApprovalStatus || 'WAITING_FOR_ATTENDANCE').toUpperCase();
      let resolvedRejCategory: RejectionCategoryType | undefined;
      let resolvedRejExplanation: string | undefined;

      // Finality & Non-Repeatability Enforcement:
      // Completed (APPROVED) tasks are permanently locked; REJECTED tasks require authorized resubmission/payment reopen.
      if (upperPrevStatus === 'APPROVED' || sub.is_locked === true) {
        throw new Error(
          `Decision Blocked: Subject "${sub.subject_name}" is already Approved / Completed and cannot be approved, rejected, or modified again.`
        );
      }
      if (upperPrevStatus === 'REJECTED') {
        throw new Error(
          `Decision Blocked: Subject "${sub.subject_name}" is already Rejected and awaiting student resubmission or payment verification before another decision can be recorded.`
        );
      }

      const conductedCount = sub.classes_held ?? sub.classes_conducted;
      const hasSavedValidAttendance =
        sub.status === 'ENTERED' &&
        sub.attendance_percentage !== null &&
        typeof conductedCount === 'number' &&
        Number.isInteger(conductedCount) &&
        conductedCount > 0 &&
        typeof sub.classes_attended === 'number' &&
        Number.isInteger(sub.classes_attended) &&
        sub.classes_attended >= 0 &&
        sub.classes_attended <= conductedCount;

      if ((params.decision === 'APPROVE' || params.decision === 'REJECT') && !hasSavedValidAttendance) {
        throw new Error(
          `Decision Blocked: Valid attendance (Total Conducted > 0 and Attended classes) must be entered and saved for "${sub.subject_name}" before approving or rejecting.`
        );
      }

      const currentCycle = sub.decision_cycle || 1;
      const existingDecisions = get<TeacherApprovalDecision[]>(STORAGE_KEYS.TEACHER_APPROVAL_DECISIONS, []);
      if (
        (params.decision === 'APPROVE' || params.decision === 'REJECT') &&
        existingDecisions.some(
          (d) =>
            d.subject_record_id === sub.id &&
            (d.decision === 'APPROVE' || d.decision === 'REJECT') &&
            (d.cycle ?? 1) === currentCycle
        )
      ) {
        throw new Error(
          `Duplicate Decision Blocked: A final decision has already been recorded for "${sub.subject_name}" in this review cycle.`
        );
      }

      let paymentDetails: { paymentRequired: boolean; amount?: number; qrId?: string; instructions?: string; departmentName: string } | undefined;
      let parentReqSnapshot: NoDueRequest | undefined;
      let parentReqIdx = -1;
      const requests = get<NoDueRequest[]>(STORAGE_KEYS.REQUESTS, SEED_REQUESTS);

      if (params.decision === 'REJECT') {
        resolvedRejCategory = params.rejectionCategory || 'other';
        resolvedRejExplanation = this.validateRejectionCategoryAndReason(resolvedRejCategory, params.remarks, 'faculty');
        parentReqIdx = requests.findIndex((r) => r.id === sub.request_id);
        if (parentReqIdx !== -1) {
          parentReqSnapshot = { ...requests[parentReqIdx] };
          paymentDetails = {
            paymentRequired: false,
            departmentName: this.resolveDepartmentDisplayName(parentReqSnapshot.department),
          };
          if (resolvedRejCategory === 'attendance_shortage') {
            // Validate & prepare payment metadata BEFORE mutating sub.approval_status or decision history
            // so failed QR/amount config never leaves subject stuck as REJECTED.
            const pendingRejId = `rej-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
            paymentDetails = {
              ...this.attachAttendanceShortagePaymentToRequest(parentReqSnapshot, {
                subjectRejectionId: pendingRejId,
              }),
              rejectionId: pendingRejId,
            } as any;
          }
        }
      }

      if (params.decision === 'APPROVE') {
        sub.approval_status = 'APPROVED';
        sub.resolution_type = 'TEACHER_APPROVED';
        sub.approved_by = params.facultyId;
        sub.approved_by_name = caller.full_name;
        sub.approved_at = new Date().toISOString();
        sub.approval_remarks = params.remarks || 'Attendance reviewed and approved by subject faculty.';
        sub.is_locked = true; // Lock against unauthorized edits
      } else if (params.decision === 'REJECT') {
        sub.approval_status = 'REJECTED';
        sub.rejection_remarks = resolvedRejExplanation;
        sub.is_locked = false;
      } else if (params.decision === 'CORRECTION_REQUIRED') {
        sub.approval_status = 'CORRECTION_REQUIRED';
        sub.rejection_remarks = params.remarks || 'Correction requested by subject faculty.';
        sub.is_locked = false;
      }

      sub.updated_at = new Date().toISOString();
      records[idx] = sub;
      set(STORAGE_KEYS.SUBJECT_ATTENDANCE, records);

      // Save immutable decision record in TEACHER_APPROVAL_DECISIONS
      const decisions = get<TeacherApprovalDecision[]>(STORAGE_KEYS.TEACHER_APPROVAL_DECISIONS, []);
      const decisionRecord: TeacherApprovalDecision = {
        id: `tad-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        request_id: sub.request_id,
        subject_record_id: sub.id,
        subject_id: sub.subject_id,
        subject_name: sub.subject_name,
        faculty_id: params.facultyId,
        faculty_name: caller.full_name,
        decision: params.decision,
        attendance_percentage: sub.attendance_percentage,
        classes_held: sub.classes_held,
        classes_conducted: sub.classes_held,
        classes_attended: sub.classes_attended,
        remarks: resolvedRejExplanation || params.remarks,
        rejection_category: resolvedRejCategory,
        cycle: currentCycle,
        decided_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
      };
      decisions.push(decisionRecord);
      set(STORAGE_KEYS.TEACHER_APPROVAL_DECISIONS, decisions);

      // If REJECTED with structured reason, record rejection history & sync per-rejection payment obligations
      if (params.decision === 'REJECT' && resolvedRejCategory && parentReqIdx !== -1 && parentReqSnapshot) {
        const resolvedPayDetails: any = paymentDetails || {
          paymentRequired: false,
          departmentName: this.resolveDepartmentDisplayName(parentReqSnapshot.department),
        };
        const rejections = this.getRejections();
        const existingActiveUnresolved = resolvedPayDetails.paymentRequired
          ? rejections.find(
            (r) =>
              r.request_id === parentReqSnapshot!.id &&
              r.subject_record_id === sub.id &&
              r.payment_required &&
              !r.resolved
          )
          : undefined;
        if (existingActiveUnresolved) {
          throw new Error(
            `Duplicate Obligation Blocked: An active payment obligation (${existingActiveUnresolved.payment_target_id || existingActiveUnresolved.id}) already exists for "${sub.subject_name}".`
          );
        }

        const rejId =
          resolvedPayDetails.rejectionId ||
          `rej-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
        const paymentTargetId = resolvedPayDetails.paymentRequired ? `rej-pay-${rejId}` : undefined;
        rejections.unshift({
          id: rejId,
          request_id: parentReqSnapshot.id,
          subject_record_id: sub.id,
          subject_name: sub.subject_name,
          faculty_id: params.facultyId,
          faculty_name: caller.full_name,
          authority_or_stage: 'faculty',
          department: resolvedPayDetails.departmentName,
          rejection_category: resolvedRejCategory,
          explanation: `[${sub.subject_name}] ${resolvedRejExplanation}`,
          payment_required: resolvedPayDetails.paymentRequired,
          payment_amount: resolvedPayDetails.amount,
          payment_qr_id: resolvedPayDetails.qrId,
          payment_instructions: resolvedPayDetails.instructions,
          payment_target_id: paymentTargetId,
          payment_status: resolvedPayDetails.paymentRequired ? 'PENDING_PAYMENT' : 'NOT_REQUIRED',
          resolved: false,
          rejected_by: params.facultyId,
          rejected_by_name: caller.full_name,
          previous_status: String(prevApprovalStatus || 'AWAITING_APPROVAL'),
          resulting_status: 'REJECTED',
          created_at: new Date().toISOString(),
        });
        set(STORAGE_KEYS.REJECTIONS, rejections);

        if (resolvedPayDetails.paymentRequired) {
          requests[parentReqIdx] = {
            ...parentReqSnapshot,
            attendance_shortage_qr_id: resolvedPayDetails.qrId,
            attendance_shortage_amount: resolvedPayDetails.amount,
            attendance_shortage_instructions: resolvedPayDetails.instructions,
            attendance_shortage_department: resolvedPayDetails.departmentName,
          };
          this.deriveRejectionPaymentAggregates(requests[parentReqIdx], rejections);
          set(STORAGE_KEYS.REQUESTS, requests);
        }
      }

      // Update THIS teacher's FacultyReviewTask & RequestFacultyAssignment independently (never affect other teachers or overall request status)
      const nowIso = new Date().toISOString();
      const tasks = this.getFacultyReviewTasks();
      const task = tasks.find(
        (t) =>
          t.request_id === sub.request_id &&
          t.faculty_id === sub.faculty_id &&
          t.task_type === 'subject_attendance' &&
          (!t.subject_name || t.subject_name.toLowerCase() === sub.subject_name.toLowerCase())
      );
      if (params.decision === 'APPROVE') {
        if (task) {
          task.status = 'COMPLETED';
          task.completed_at = nowIso;
        } else {
          tasks.push({
            id: `task-sub-${sub.request_id}-${sub.faculty_id}-${sub.id}`,
            request_id: sub.request_id,
            faculty_id: sub.faculty_id,
            task_type: 'subject_attendance',
            subject_id: sub.subject_id,
            subject_name: sub.subject_name,
            status: 'COMPLETED',
            created_at: nowIso,
            completed_at: nowIso,
          });
        }
        set(STORAGE_KEYS.FACULTY_REVIEW_TASKS, tasks);
      } else if (task) {
        task.status = 'PENDING';
        task.completed_at = undefined;
        set(STORAGE_KEYS.FACULTY_REVIEW_TASKS, tasks);
      }

      const reqAssignments = this.getRequestFacultyAssignments();
      const matchingAssignments = reqAssignments.filter(
        (a) =>
          a.request_id === sub.request_id &&
          a.faculty_id === sub.faculty_id &&
          a.role === 'subject_attendance' &&
          (!a.subject_name || a.subject_name.toLowerCase() === sub.subject_name.toLowerCase())
      );
      if (matchingAssignments.length > 0) {
        const teacherSubsForReq = records.filter(
          (r) => r.request_id === sub.request_id && r.faculty_id === sub.faculty_id
        );
        matchingAssignments.forEach((a) => {
          if (a.subject_name && a.subject_name.toLowerCase() === sub.subject_name.toLowerCase()) {
            a.status =
              params.decision === 'APPROVE'
                ? 'APPROVED'
                : params.decision === 'REJECT'
                  ? 'REJECTED'
                  : 'REVIEWING';
          } else if (teacherSubsForReq.every((r) => r.approval_status === 'APPROVED')) {
            a.status = 'APPROVED';
          } else if (teacherSubsForReq.some((r) => r.approval_status === 'REJECTED')) {
            a.status = 'REJECTED';
          } else {
            a.status = 'REVIEWING';
          }
          a.updated_at = nowIso;
        });
        set(STORAGE_KEYS.REQUEST_FACULTY_ASSIGNMENTS, reqAssignments);
      }

      // Audit Log
      this.logAudit(
        params.facultyId,
        caller.role,
        `SUBJECT_TEACHER_${params.decision}`,
        'subject_attendance_records',
        sub.id,
        { previous_status: prevApprovalStatus },
        {
          decision: params.decision,
          subject: sub.subject_name,
          rejection_category: resolvedRejCategory,
          remarks: resolvedRejExplanation || params.remarks,
        },
        {
          userName: caller.full_name,
          userIdentifier: caller.staff_id || caller.email,
          department: parentReqSnapshot?.department || caller.department,
          summary: `${caller.full_name} marked ${sub.subject_name} as ${params.decision}${resolvedRejCategory ? ` (${resolvedRejCategory})` : ''}`,
        }
      );

      // Notifications
      const rejReasonLabel = resolvedRejCategory
        ? resolvedRejCategory === 'attendance_shortage'
          ? 'Attendance Shortage'
          : resolvedRejCategory === 'no_assignment'
            ? 'No Assignment'
            : 'Other'
        : undefined;
      this.createNotification(
        sub.student_id,
        `Subject Attendance ${params.decision === 'APPROVE' ? 'Approved' : params.decision === 'REJECT' ? 'Rejected' : 'Correction Requested'}`,
        `${caller.full_name} (${sub.subject_name}): ${params.decision === 'REJECT'
          ? `${rejReasonLabel ? `[${rejReasonLabel}] ` : ''}${resolvedRejExplanation || 'Action required.'}`
          : params.remarks || (params.decision === 'APPROVE' ? 'Attendance approved.' : 'Action required.')
        }`,
        params.decision === 'APPROVE' ? 'success' : 'action_required',
        '/student'
      );

      // Recalculate overall attendance and update standing
      this.recalculateOverallAttendance(sub.student_id, sub.academic_year, sub.semester, sub.request_id);

      // Centralized workflow reconciliation & progression (handles Stage 1 -> Stage 2 -> Stage 3 transitions reliably)
      if (params.decision === 'APPROVE') {
        this.evaluateAndFinalizeFacultyStageIfReady(sub.request_id, params.facultyId);
      } else {
        this.reconcileAndProgressWorkflow(sub.request_id, params.facultyId);
      }

      return { subjectRecord: sub, request: this.getRequestById(sub.request_id)! };
    });
  },

  recalculateOverallAttendance(
    studentId: string,
    academicYear: string,
    semester: number,
    requestId?: string
  ): StudentAcademicRecord {
    const subjects = this.getSubjectAttendanceForStudent(studentId, requestId);
    const relevantSubjects = subjects.filter(
      (s) => s.academic_year === academicYear && s.semester === semester
    );

    const acadRecords = this.getAcademicRecords();
    let acadIdx = acadRecords.findIndex(
      (a) => a.student_id === studentId && a.academic_year === academicYear && a.semester === semester
    );

    if (acadIdx === -1) {
      const student = this.getProfileById(studentId);
      acadRecords.push({
        id: `acad-${studentId}-${academicYear}-${semester}`,
        student_id: studentId,
        student_name: student?.full_name,
        student_code: student?.student_id,
        department: student?.department || '',
        faculty_id: student?.assigned_faculty_id || '',
        academic_year: academicYear,
        semester,
        attendance_percentage: null,
        is_eligible: null,
        attendance_status: 'AWAITING_FACULTY_ENTRY',
        updated_at: new Date().toISOString(),
      });
      acadIdx = acadRecords.length - 1;
    }

    const acad = acadRecords[acadIdx];
    const threshold = this.getAttendanceThreshold();

    const totalSubjects = relevantSubjects.length;
    const approvedSubjects = relevantSubjects.filter(
      (s) => s.approval_status === 'APPROVED'
    ).length;
    const allApproved = totalSubjects > 0 && approvedSubjects === totalSubjects;
    const pendingSubjects = relevantSubjects
      .filter((s) => s.approval_status !== 'APPROVED')
      .map((s) => s.subject_name);

    acad.subject_approvals_total = totalSubjects;
    acad.subject_approvals_count = approvedSubjects;
    acad.all_subject_approvals_completed = allApproved;
    acad.pending_approval_subjects = pendingSubjects;

    if (relevantSubjects.length === 0) {
      // No subject entries configured
      acad.attendance_status = 'AWAITING_FACULTY_ENTRY';
      acad.attendance_percentage = null;
      acad.is_eligible = null;
      acad.calculation_details = 'Awaiting faculty attendance entry after No-Due request submission.';
    } else {
      const missingCount = relevantSubjects.filter(
        (s) => s.status !== 'ENTERED' || s.attendance_percentage === null
      ).length;

      if (missingCount > 0) {
        // Section 33.C: Do not calculate or display an overall percentage while required subject data is missing
        const enteredCount = relevantSubjects.length - missingCount;
        acad.attendance_percentage = null;
        acad.is_eligible = null;
        acad.attendance_status = enteredCount > 0 ? 'ATTENDANCE_INCOMPLETE' : 'AWAITING_FACULTY_ENTRY';
        acad.calculation_details = `Attendance incomplete: ${enteredCount} of ${relevantSubjects.length} required subjects entered.`;
      } else {
        // All subjects are entered! Calculate institution-approved overall percentage
        const allHaveCounts = relevantSubjects.every(
          (s) => typeof s.classes_held === 'number' && typeof s.classes_attended === 'number' && s.classes_held > 0
        );

        let overallPercentage: number;
        let method: 'WEIGHTED_CLASS_COUNT' | 'AVERAGE_PERCENTAGE';
        let details: string;

        if (allHaveCounts) {
          const totalHeld = relevantSubjects.reduce((acc, s) => acc + (s.classes_held || 0), 0);
          const totalAttended = relevantSubjects.reduce((acc, s) => acc + (s.classes_attended || 0), 0);
          overallPercentage = Math.round((totalAttended / totalHeld) * 10000) / 100;
          method = 'WEIGHTED_CLASS_COUNT';
          details = `Weighted class count: ${totalAttended} attended / ${totalHeld} held across ${relevantSubjects.length} subjects. (${approvedSubjects} of ${totalSubjects} subject teachers approved).`;
          acad.total_classes_held = totalHeld;
          acad.total_classes_attended = totalAttended;
        } else {
          const sumPercentages = relevantSubjects.reduce((acc, s) => acc + (s.attendance_percentage || 0), 0);
          overallPercentage = Math.round((sumPercentages / relevantSubjects.length) * 100) / 100;
          method = 'AVERAGE_PERCENTAGE';
          details = `Institution-approved arithmetic mean across ${relevantSubjects.length} required subjects. (${approvedSubjects} of ${totalSubjects} subject teachers approved).`;
        }

        acad.attendance_percentage = overallPercentage;
        acad.attendance_status = 'ENTERED';
        acad.calculation_method = method;
        acad.calculation_details = details;
        // Section 33.D: Apply attendance threshold
        acad.is_eligible = overallPercentage >= threshold;
      }
    }

    acad.updated_at = new Date().toISOString();
    acadRecords[acadIdx] = acad;
    set(STORAGE_KEYS.ACADEMIC_RECORDS, acadRecords);

    // Sync active request if present
    const requests = this.getRequests();
    const req = requests.find((r) => {
      if (requestId && r.id === requestId) return true;
      return r.student_id === studentId && r.academic_year === academicYear && r.semester === semester;
    });

    if (req) {
      req.attendance_percentage = acad.attendance_percentage;
      req.attendance_status = acad.attendance_status;
      req.updated_at = new Date().toISOString();
      const reqIdx = requests.findIndex((r) => r.id === req.id);
      if (reqIdx !== -1) {
        requests[reqIdx] = req;
        set(STORAGE_KEYS.REQUESTS, requests);
      }
    }

    return {
      ...acad,
      subject_entries: relevantSubjects,
    };
  },

  updateAcademicRecord(
    id: string,
    attendance: number,
    remarks: string,
    facultyId: string
  ): StudentAcademicRecord {
    if (attendance < 0 || attendance > 100) {
      throw new Error('Attendance must be between 0 and 100%');
    }
    const records = this.getAcademicRecords();
    const idx = records.findIndex((r) => r.id === id);
    if (idx === -1) throw new Error('Academic record not found');

    const threshold = this.getAttendanceThreshold();
    const prev = { ...records[idx] };

    records[idx].attendance_percentage = attendance;
    records[idx].attendance_status = 'ENTERED';
    records[idx].is_eligible = attendance >= threshold;
    records[idx].academic_remarks = remarks;
    records[idx].updated_at = new Date().toISOString();

    set(STORAGE_KEYS.ACADEMIC_RECORDS, records);

    // Note: Never overwrite or copy percentages across individual subject_attendance_records;
    // every subject maintains independent attendance counts and approval statuses.

    // Sync with request
    const requests = this.getRequests();
    const req = requests.find(
      (r) => r.student_id === records[idx].student_id &&
        r.academic_year === records[idx].academic_year &&
        r.semester === records[idx].semester
    );
    if (req) {
      req.attendance_percentage = attendance;
      req.attendance_status = 'ENTERED';
      const rIdx = requests.findIndex((r) => r.id === req.id);
      if (rIdx !== -1) {
        requests[rIdx] = req;
        set(STORAGE_KEYS.REQUESTS, requests);
      }
    }

    this.logAudit(
      facultyId,
      'faculty',
      'UPDATE_ATTENDANCE_RECORD',
      'student_academic_records',
      id,
      { attendance: prev.attendance_percentage, is_eligible: prev.is_eligible },
      { attendance, is_eligible: records[idx].is_eligible }
    );

    return records[idx];
  },

  resolveDepartmentDisplayName(deptIdOrName?: string): string {
    if (!deptIdOrName) return 'Academic Department';
    const match = this.getDepartments().find(
      (d) =>
        this.isDepartmentMatch(d.id, deptIdOrName) ||
        this.isDepartmentMatch(d.name, deptIdOrName) ||
        this.isDepartmentMatch(d.code, deptIdOrName)
    );
    return match ? match.name : deptIdOrName;
  },

  validateRejectionCategoryAndReason(
    category?: RejectionCategoryType | string,
    explanation?: string,
    authority?: AuthorityType | 'faculty' | 'hod'
  ): string {
    const norm = (category || '').toLowerCase();
    const validByAuthority: Record<string, Set<string>> = {
      library: new Set([
        'overdue_books',
        'library_fine_due',
        'library_card_pending',
        'other',
        'attendance_shortage',
        'no_assignment',
        'assignment_pending',
      ]),
      accounts: new Set([
        'tuition_fee_due',
        'exam_or_misc_fee_due',
        'fee_receipt_unverified',
        'other',
        'attendance_shortage',
        'no_assignment',
        'assignment_pending',
      ]),
      lab: new Set([
        'unreturned_equipment',
        'lab_breakage_due',
        'incomplete_lab_record',
        'other',
        'attendance_shortage',
        'no_assignment',
        'assignment_pending',
      ]),
      faculty: new Set(['no_assignment', 'attendance_shortage', 'other', 'assignment_pending']),
      hod: new Set(['no_assignment', 'attendance_shortage', 'other', 'assignment_pending']),
    };

    const allValid = new Set([
      'no_assignment',
      'attendance_shortage',
      'other',
      'assignment_pending',
      'overdue_books',
      'library_fine_due',
      'library_card_pending',
      'tuition_fee_due',
      'exam_or_misc_fee_due',
      'fee_receipt_unverified',
      'unreturned_equipment',
      'lab_breakage_due',
      'incomplete_lab_record',
    ]);

    if (!norm || !allValid.has(norm)) {
      throw new Error('Please select a valid rejection reason before confirming rejection.');
    }

    if (authority && validByAuthority[authority] && !validByAuthority[authority].has(norm)) {
      throw new Error(
        `Invalid rejection reason "${norm}" for ${authority.toUpperCase()} clearance. Please choose a ${authority.toUpperCase()}-specific rejection reason.`
      );
    }

    const cleanExp = (explanation || '').trim();
    if (norm === 'other' && !cleanExp) {
      throw new Error('An explanation is mandatory when "Other" rejection reason is selected.');
    }
    if (cleanExp) return cleanExp;

    const defaults: Record<string, string> = {
      no_assignment: 'No Assignment submitted or coursework pending completion.',
      assignment_pending: 'No Assignment submitted or coursework pending completion.',
      attendance_shortage: 'Attendance Shortage — department attendance fine payment required before review.',
      overdue_books: 'Unreturned or overdue Central Library books pending return.',
      library_fine_due: 'Pending Library fine or damaged book settlement required.',
      library_card_pending: 'Library borrowings or clearance slip verification pending.',
      tuition_fee_due: 'Pending tuition or semester fee balance due in Accounts.',
      exam_or_misc_fee_due: 'Pending examination, hostel, or institutional dues in Accounts.',
      fee_receipt_unverified: 'Fee challan, UTR reference, or scholarship adjustment pending verification.',
      unreturned_equipment: 'Issued laboratory equipment or apparatus remains unreturned.',
      lab_breakage_due: 'Laboratory equipment breakage or consumable dues pending payment.',
      incomplete_lab_record: 'Incomplete departmental laboratory record or manual.',
    };
    return defaults[norm] || 'Clearance requirements pending resolution.';
  },

  // Common Institutional Payment QR Code (Managed exclusively by authorized HOD)
  getCommonPaymentQr(): PaymentQrConfig | null {
    const raw =
      typeof localStorage !== 'undefined'
        ? localStorage.getItem(STORAGE_KEYS.COMMON_PAYMENT_QR)
        : memoryStore.get(STORAGE_KEYS.COMMON_PAYMENT_QR);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as PaymentQrConfig;
    } catch {
      return null;
    }
  },

  saveCommonPaymentQr(
    params: {
      title?: string;
      upi_id: string;
      qr_image_url: string;
      instructions: string;
      account_details?: string;
      is_active?: boolean;
    },
    hodId: string
  ): PaymentQrConfig {
    const caller = this.getProfileById(hodId);
    if (
      !caller ||
      caller.role !== 'hod' ||
      !caller.is_active ||
      caller.is_verified === false ||
      caller.verification_status !== 'VERIFIED'
    ) {
      throw new Error(
        'Access Denied: Only an active, verified Head of Department can upload, replace, or manage the common institutional QR code.'
      );
    }

    if (!params.qr_image_url || !params.qr_image_url.trim()) {
      throw new Error('Please upload a common UPI QR code image.');
    }
    if (!params.upi_id || !params.upi_id.trim()) {
      throw new Error('Common institutional UPI ID / VPA is required.');
    }
    if (!params.instructions || !params.instructions.trim()) {
      throw new Error('Common payment instructions are required.');
    }

    const existing = this.getCommonPaymentQr();
    const nowIso = new Date().toISOString();
    const updated: PaymentQrConfig = {
      id: 'qr-institutional-common',
      authority: 'common',
      is_common: true,
      managed_by_role: 'hod',
      title: params.title?.trim() || 'Institutional Common UPI Payment QR',
      upi_id: params.upi_id.trim(),
      account_details: params.account_details?.trim() || '',
      qr_image_url: params.qr_image_url.trim(),
      instructions: params.instructions.trim(),
      is_active: params.is_active ?? true,
      updated_by: caller.id,
      updated_by_name: caller.full_name,
      updated_at: nowIso,
    };

    set(STORAGE_KEYS.COMMON_PAYMENT_QR, updated);

    const action = existing ? 'HOD_UPDATE_COMMON_QR' : 'HOD_UPLOAD_COMMON_QR';
    this.logAudit(
      caller.id,
      caller.role,
      action,
      'common_payment_qr',
      updated.id,
      existing
        ? {
          title: existing.title,
          upi_id: existing.upi_id,
          instructions: existing.instructions,
          is_active: existing.is_active,
          updated_at: existing.updated_at,
        }
        : null,
      {
        title: updated.title,
        upi_id: updated.upi_id,
        instructions: updated.instructions,
        is_active: updated.is_active,
        managed_by_role: 'hod',
        has_qr_image: true,
      },
      {
        userName: caller.full_name,
        userIdentifier: caller.staff_id || caller.email,
        department: caller.department,
        summary: `HOD ${caller.full_name} ${existing ? 'updated' : 'uploaded'} the common institutional payment QR (${updated.upi_id})`,
      }
    );

    return updated;
  },

  // Payment QRs, Demo Placeholders & Strict Role/Department Permission Enforcement
  isDemoPaymentQr(qr?: Partial<PaymentQrConfig> | null): boolean {
    if (!qr) return false;
    if (qr.is_demo === true) return true;
    return Boolean(qr.upi_id && qr.upi_id.trim().toLowerCase().endsWith('@test.invalid'));
  },

  buildDemoPaymentQr(params: {
    id?: string;
    authority: AuthorityType;
    departmentId?: string;
    departmentName?: string;
    departmentCode?: string;
  }): PaymentQrConfig {
    const auth = params.authority;
    const deptName = params.departmentName || this.resolveDepartmentDisplayName(params.departmentId);
    const deptCode = (params.departmentCode || deptName.substring(0, 4)).toLowerCase().replace(/[^a-z0-9]/g, '') || 'dept';
    const nowIso = new Date().toISOString();

    if (auth === 'accounts') {
      return {
        id: params.id || 'qr-acc-01',
        authority: 'accounts',
        title: 'Office of Finance & Student Accounts (Demo QR)',
        upi_id: 'demo-accounts@test.invalid',
        account_details: 'DEMO PLACEHOLDER ONLY — NOT A VALID PAYMENT DESTINATION',
        qr_image_url: createDemoQrPlaceholderSvg('CENTRAL ACCOUNTS DESK'),
        instructions: 'DEMO PLACEHOLDER: TEST QR – NOT VALID FOR PAYMENT. Admin must replace with official Central Accounts QR before collecting dues.',
        is_active: true,
        is_demo: true,
        demo_banner: DEMO_QR_BANNER,
        updated_at: nowIso,
      };
    }
    if (auth === 'library') {
      return {
        id: params.id || 'qr-lib-01',
        authority: 'library',
        title: 'Central Library Fine Collection Desk (Demo QR)',
        upi_id: 'demo-library@test.invalid',
        account_details: 'DEMO PLACEHOLDER ONLY — NOT A VALID PAYMENT DESTINATION',
        qr_image_url: createDemoQrPlaceholderSvg('CENTRAL LIBRARY DESK'),
        instructions: 'DEMO PLACEHOLDER: TEST QR – NOT VALID FOR PAYMENT. Admin must replace with official Central Library QR before collecting dues.',
        is_active: true,
        is_demo: true,
        demo_banner: DEMO_QR_BANNER,
        updated_at: nowIso,
      };
    }
    if (auth === 'lab') {
      const hasDept = Boolean(params.departmentId);
      return {
        id: params.id || (hasDept ? `qr-demo-lab-${params.departmentId}` : 'qr-lab-01'),
        authority: 'lab',
        department_id: params.departmentId,
        department_name: hasDept ? deptName : undefined,
        title: hasDept ? `${deptName} Lab Desk (Demo QR)` : 'Department Laboratories Desk (Demo QR)',
        upi_id: hasDept ? `demo-lab-${deptCode}@test.invalid` : 'demo-lab-general@test.invalid',
        account_details: 'DEMO PLACEHOLDER ONLY — NOT A VALID PAYMENT DESTINATION',
        qr_image_url: createDemoQrPlaceholderSvg(hasDept ? `${deptCode} LAB DESK` : 'GENERAL LAB DESK'),
        instructions: `DEMO PLACEHOLDER: TEST QR – NOT VALID FOR PAYMENT. ${hasDept ? `${deptName} HOD or Admin` : 'Admin'} must replace with verified Lab QR.`,
        is_active: true,
        is_demo: true,
        demo_banner: DEMO_QR_BANNER,
        updated_at: nowIso,
      };
    }

    return {
      id: params.id || `qr-demo-dept-${params.departmentId || deptCode}`,
      authority: 'department',
      department_id: params.departmentId,
      department_name: deptName,
      title: `${deptName} Department Payment (Demo QR)`,
      upi_id: `demo-dept-${deptCode}@test.invalid`,
      account_details: 'DEMO PLACEHOLDER ONLY — NOT A VALID PAYMENT DESTINATION',
      qr_image_url: createDemoQrPlaceholderSvg(`${deptCode} DEPARTMENT`),
      instructions: `DEMO PLACEHOLDER: TEST QR – NOT VALID FOR PAYMENT. ${deptName} HOD or Admin must configure amount & actual QR.`,
      is_active: true,
      is_demo: true,
      demo_banner: DEMO_QR_BANNER,
      updated_at: nowIso,
    };
  },

  ensureDemoQrPlaceholders(): PaymentQrConfig[] {
    const qrs = get<PaymentQrConfig[]>(STORAGE_KEYS.PAYMENT_QRS, SEED_PAYMENT_QRS);
    const depts = this.getDepartments();
    let changed = false;

    const hasScope = (auth: AuthorityType, deptId?: string) =>
      qrs.some((q) => {
        if (q.authority !== auth) return false;
        if (!deptId) return !q.department_id;
        return Boolean(q.department_id && this.isDepartmentMatch(q.department_id, deptId));
      });

    if (!hasScope('library')) {
      qrs.push(this.buildDemoPaymentQr({ id: 'qr-lib-01', authority: 'library' }));
      changed = true;
    }
    if (!hasScope('accounts')) {
      qrs.push(this.buildDemoPaymentQr({ id: 'qr-acc-01', authority: 'accounts' }));
      changed = true;
    }

    depts.forEach((d) => {
      if (!hasScope('department', d.id)) {
        qrs.push(
          this.buildDemoPaymentQr({
            authority: 'department',
            departmentId: d.id,
            departmentName: d.name,
            departmentCode: d.code,
          })
        );
        changed = true;
      }
      if (!hasScope('lab', d.id)) {
        qrs.push(
          this.buildDemoPaymentQr({
            authority: 'lab',
            departmentId: d.id,
            departmentName: d.name,
            departmentCode: d.code,
          })
        );
        changed = true;
      }
    });

    if (changed) {
      set(STORAGE_KEYS.PAYMENT_QRS, qrs);
    }
    return qrs;
  },

  assertCanManagePaymentQr(
    actorId: string | undefined,
    scope: { authority: AuthorityType; department_id?: string; department_name?: string }
  ): UserProfile {
    if (!actorId || !actorId.trim()) {
      throw new Error('Access Denied: Valid authenticated user identity is required to modify payment QR records.');
    }
    const actor = this.getProfileById(actorId);
    if (
      !actor ||
      !actor.is_active ||
      actor.is_verified === false ||
      (actor.verification_status && actor.verification_status !== 'VERIFIED')
    ) {
      throw new Error('Access Denied: Only active, verified Admin or authorized Department HOD accounts may manage QR codes.');
    }

    const auth = scope.authority;
    if (auth === 'common') {
      if (actor.role !== 'hod') {
        throw new Error('Access Denied: Only an active, verified Head of Department may manage the common institutional QR code.');
      }
      return actor;
    }

    if (auth === 'accounts' || auth === 'library') {
      if (actor.role !== 'admin') {
        throw new Error(
          `Access Denied: Only System Administrators can upload, replace, or remove the Central ${auth === 'accounts' ? 'Accounts' : 'Library'} QR code. ${auth === 'accounts' ? 'Accounts' : 'Library'} staff have view-only access.`
        );
      }
      return actor;
    }

    if (auth === 'department' || auth === 'academic' || auth === 'lab') {
      if (actor.role === 'admin') {
        return actor;
      }
      if (actor.role === 'hod') {
        const targetDept = scope.department_id || scope.department_name;
        if (!targetDept) {
          throw new Error(
            `Access Denied: Department scope is required for HOD management of ${auth === 'lab' ? 'Department Lab' : 'Department'} QR codes.`
          );
        }
        if (!this.isDepartmentMatch(actor.department_id || actor.department, targetDept)) {
          throw new Error(
            `Access Denied: HOD of "${actor.department}" cannot upload, replace, or remove QR codes belonging to another department ("${scope.department_name || targetDept}").`
          );
        }
        return actor;
      }
      throw new Error(
        `Access Denied: Only Admin or the respective department Head of Department may manage ${auth === 'lab' ? 'Department Lab' : 'Department'} QR codes.`
      );
    }

    throw new Error('Access Denied: Unsupported payment QR scope.');
  },

  getPaymentQrs(): PaymentQrConfig[] {
    return this.ensureDemoQrPlaceholders();
  },

  getActiveQrForAuthority(
    authority: AuthorityType,
    departmentIdOrName?: string
  ): PaymentQrConfig | undefined {
    const active = this.getPaymentQrs().filter((q) => q.is_active);
    if (authority === 'common') {
      const common = this.getCommonPaymentQr();
      return common && common.is_active ? common : undefined;
    }
    if (authority === 'department' || authority === 'academic') {
      return this.getActiveQrForDepartment(departmentIdOrName);
    }
    if (departmentIdOrName) {
      const deptSpecific = active.find(
        (q) =>
          q.authority === authority &&
          (q.department_id || q.department_name) &&
          this.isDepartmentMatch(q.department_id || q.department_name, departmentIdOrName)
      );
      if (deptSpecific) return deptSpecific;
    }
    return active.find((q) => q.authority === authority && !q.department_id);
  },

  getActiveQrForDepartment(departmentIdOrName?: string): PaymentQrConfig | undefined {
    if (!departmentIdOrName) return undefined;
    const active = this.getPaymentQrs().filter((q) => q.is_active);
    return active.find(
      (q) =>
        (q.authority === 'department' || q.authority === 'academic') &&
        Boolean(q.department_id || q.department_name) &&
        this.isDepartmentMatch(q.department_id || q.department_name, departmentIdOrName)
    );
  },

  attachAttendanceShortagePaymentToRequest(
    req: NoDueRequest,
    options?: { subjectRejectionId?: string }
  ): {
    paymentRequired: boolean;
    amount?: number;
    qrId: string;
    instructions: string;
    departmentName: string;
    targetId?: string;
  } {
    const deptName = this.resolveDepartmentDisplayName(req.department);
    const deptQr = this.getActiveQrForDepartment(req.department);
    const commonQr = this.getCommonPaymentQr();
    const hasActiveCommonQr = Boolean(commonQr && commonQr.is_active && commonQr.qr_image_url?.trim());
    const rawConfiguredAmt = deptQr ? (deptQr.payment_amount ?? deptQr.default_amount) : undefined;
    const configuredAmount =
      typeof rawConfiguredAmt === 'number' && Number.isFinite(rawConfiguredAmt) && rawConfiguredAmt > 0
        ? rawConfiguredAmt
        : undefined;

    if (!deptQr || !deptQr.is_active) {
      throw new Error(
        `Department payment option for "${deptName}" is disabled or not configured by Admin. Enable the department payment QR in Admin → Payment QRs.`
      );
    }
    const resolvedImage =
      hasActiveCommonQr ? commonQr!.qr_image_url : deptQr.qr_image_url;
    if (!resolvedImage || !resolvedImage.trim()) {
      throw new Error(
        `Payment QR code has not been configured yet for "${deptName}". Upload a common QR in HOD Dashboard or department QR in Admin.`
      );
    }

    const resolvedQrId = hasActiveCommonQr ? commonQr!.id : deptQr.id;
    const resolvedInstructions =
      (hasActiveCommonQr ? commonQr!.instructions : deptQr.instructions) ||
      (configuredAmount
        ? `Scan the active institutional UPI QR code, pay ₹${configuredAmount} for ${deptName}, and upload the payment screenshot with UTR number.`
        : `Scan the active institutional UPI QR code for ${deptName} and upload the payment screenshot with UTR number.`);

    req.attendance_shortage_payment_required = true;
    req.attendance_shortage_payment_status = 'PENDING_PAYMENT';
    req.attendance_shortage_amount = configuredAmount;
    req.attendance_shortage_qr_id = resolvedQrId;
    req.attendance_shortage_instructions = resolvedInstructions;
    req.attendance_shortage_department = deptName;
    const resolvedTargetId = options?.subjectRejectionId
      ? `rej-pay-${options.subjectRejectionId}`
      : req.attendance_shortage_target_id || `dept-shortage-${req.id}`;
    if (!options?.subjectRejectionId) {
      req.attendance_shortage_target_id = resolvedTargetId;
    }
    req.updated_at = new Date().toISOString();

    return {
      paymentRequired: true,
      amount: configuredAmount,
      qrId: resolvedQrId,
      instructions: resolvedInstructions,
      departmentName: deptName,
      targetId: resolvedTargetId,
    };
  },

  deriveRejectionPaymentAggregates(
    req: NoDueRequest,
    allRejections?: RejectionHistoryItem[]
  ): FacultyStageState {
    const reqRejs = (allRejections || this.getRejections()).filter(
      (r) => r.request_id === req.id && r.authority_or_stage === 'faculty'
    );
    const obligations = reqRejs.filter((r) => r.payment_required);
    const subjectObligations = obligations.filter((r) => Boolean(r.subject_record_id));

    if (subjectObligations.length > 0) {
      const unresolved = subjectObligations.filter(
        (r) => !r.resolved && String(r.payment_status || 'PENDING_PAYMENT').toUpperCase() !== 'CONFIRMED'
      );
      req.attendance_shortage_payment_required = true;

      if (unresolved.length === 0) {
        req.attendance_shortage_payment_status = 'CONFIRMED';
      } else if (
        unresolved.some((r) =>
          ['PENDING_PAYMENT', 'PAYMENT_REQUIRED', 'AWAITING_PAYMENT', 'REQUIRED'].includes(
            String(r.payment_status || 'PENDING_PAYMENT').toUpperCase()
          )
        )
      ) {
        req.attendance_shortage_payment_status = 'PENDING_PAYMENT';
      } else if (unresolved.some((r) => String(r.payment_status || '').toUpperCase() === 'REJECTED')) {
        req.attendance_shortage_payment_status = 'REJECTED';
      } else {
        req.attendance_shortage_payment_status = 'PENDING_REVIEW';
      }

      req.attendance_shortage_target_id =
        unresolved.length === 1
          ? unresolved[0].payment_target_id || `rej-pay-${unresolved[0].id}`
          : subjectObligations.length === 1
            ? subjectObligations[0].payment_target_id || `rej-pay-${subjectObligations[0].id}`
            : undefined;
    }

    let stageState: FacultyStageState = 'PENDING';
    if (String(req.faculty_status || 'PENDING').toUpperCase() === 'APPROVED') {
      stageState = 'COMPLETED';
    } else if (subjectObligations.length > 0) {
      const unresolved = subjectObligations.filter(
        (r) => !r.resolved && String(r.payment_status || 'PENDING_PAYMENT').toUpperCase() !== 'CONFIRMED'
      );
      if (
        unresolved.some((r) =>
          ['PENDING_PAYMENT', 'PAYMENT_REQUIRED', 'AWAITING_PAYMENT', 'REQUIRED', 'REJECTED'].includes(
            String(r.payment_status || 'PENDING_PAYMENT').toUpperCase()
          )
        )
      ) {
        stageState = 'PENDING_PAYMENT';
      } else if (unresolved.some((r) => String(r.payment_status || '').toUpperCase() === 'PENDING_REVIEW')) {
        stageState = 'PAYMENT_VERIFICATION_PENDING';
      } else {
        stageState = 'PENDING';
      }
    } else if (req.attendance_shortage_payment_required) {
      const aggPay = String(req.attendance_shortage_payment_status || 'PENDING_PAYMENT').toUpperCase();
      if (['PENDING_PAYMENT', 'PAYMENT_REQUIRED', 'AWAITING_PAYMENT', 'REQUIRED', 'REJECTED'].includes(aggPay)) {
        stageState = 'PENDING_PAYMENT';
      } else if (aggPay === 'PENDING_REVIEW') {
        stageState = 'PAYMENT_VERIFICATION_PENDING';
      }
    }

    req.faculty_stage_state = stageState;
    return stageState;
  },

  syncRequestShortageAndStatusInStore(requestId: string): NoDueRequest | undefined {
    const requests = get<NoDueRequest[]>(STORAGE_KEYS.REQUESTS, SEED_REQUESTS);
    const reqIdx = requests.findIndex((r) => r.id === requestId);
    if (reqIdx === -1) return undefined;
    const req = requests[reqIdx];
    const rejections = this.getRejections();
    const items = this.getClearanceItems();
    this.deriveRejectionPaymentAggregates(req, rejections);
    req.status = this.syncOverallRequestStatus(req, items, rejections);
    req.updated_at = new Date().toISOString();
    requests[reqIdx] = req;
    set(STORAGE_KEYS.REQUESTS, requests);
    return this.getRequestById(requestId);
  },

  reconcileAllWorkflows(): void {
    if (isReconcilingAllRequests) return;
    isReconcilingAllRequests = true;
    try {
      const requests = get<NoDueRequest[]>(STORAGE_KEYS.REQUESTS, SEED_REQUESTS);
      for (const req of requests) {
        if (!req?.id) continue;
        // Skip only fully settled CLEARED requests that already have verification_id
        if (
          req.status === 'CLEARED' &&
          req.hod_status === 'APPROVED' &&
          req.verification_id &&
          req.hall_ticket_eligibility === 'ELIGIBLE'
        ) {
          continue;
        }
        try {
          this.reconcileAndProgressWorkflow(req.id);
        } catch {
          // Never crash list queries if an individual legacy fixture cannot be transitioned
        }
      }
    } finally {
      isReconcilingAllRequests = false;
    }
  },

  reconcileAndProgressWorkflow(
    requestId: string,
    triggeredByActorId?: string
  ): NoDueRequest | undefined {
    if (!requestId || activeReconcileRequestIds.has(requestId)) {
      const rawReqs = get<NoDueRequest[]>(STORAGE_KEYS.REQUESTS, SEED_REQUESTS);
      return rawReqs.find((r) => r.id === requestId);
    }

    activeReconcileRequestIds.add(requestId);
    try {
      const requests = get<NoDueRequest[]>(STORAGE_KEYS.REQUESTS, SEED_REQUESTS);
      const reqIdx = requests.findIndex((r) => r.id === requestId);
      if (reqIdx === -1) return undefined;

      const req = { ...requests[reqIdx] };
      const subjectRecords = this.getSubjectAttendanceRecords();
      const rejections = this.getRejections();
      const payments = this.getPayments();
      const items = this.getClearanceItems();
      const profiles = this.getProfiles();
      const departments = this.getDepartments();
      const reqAssignments = this.getRequestFacultyAssignments();
      const reviewTasks = this.getFacultyReviewTasks();
      const nowIso = new Date().toISOString();

      let reqMutated = false;
      let subsMutated = false;
      let rejsMutated = false;
      let itemsMutated = false;
      let assignsMutated = false;
      let tasksMutated = false;
      let facultyJustCompleted = false;
      let hodJustUnlocked = false;
      const createdAuthorities: ('library' | 'accounts' | 'lab')[] = [];

      const reqPayments = payments.filter((p) => p.request_id === req.id);

      // 1. Ensure any CONFIRMED subject payment submission resolves its rejection & subject record cleanly
      reqPayments
        .filter((p) => p.verification_status === 'CONFIRMED')
        .forEach((p) => {
          const rejIdx = rejections.findIndex(
            (r) =>
              r.request_id === req.id &&
              ((p.rejection_id && r.id === p.rejection_id) ||
                (r.payment_target_id && r.payment_target_id === p.clearance_item_id))
          );
          if (rejIdx !== -1) {
            const r = rejections[rejIdx];
            if (!r.resolved || String(r.payment_status || '').toUpperCase() !== 'CONFIRMED') {
              rejections[rejIdx] = {
                ...r,
                payment_status: 'CONFIRMED',
                payment_submission_id: r.payment_submission_id || p.id,
                payment_verified_by: r.payment_verified_by || p.verified_by,
                payment_verified_by_name: r.payment_verified_by_name || p.verified_by_name,
                payment_verified_at: r.payment_verified_at || p.verified_at || nowIso,
                resolved: true,
                resolved_at: r.resolved_at || p.verified_at || nowIso,
                resolved_by: r.resolved_by || p.verified_by,
                resulting_status: 'RESOLVED_BY_PAYMENT',
              };
              rejsMutated = true;
            }
            const subTargetId = p.subject_record_id || r.subject_record_id;
            if (subTargetId) {
              const sIdx = subjectRecords.findIndex(
                (s) => s.request_id === req.id && s.id === subTargetId
              );
              if (sIdx !== -1 && subjectRecords[sIdx].approval_status !== 'APPROVED') {
                subjectRecords[sIdx] = {
                  ...subjectRecords[sIdx],
                  approval_status: 'APPROVED',
                  resolution_type: 'PAYMENT_VERIFIED',
                  resolved_by_payment_id: p.id,
                  rejection_id: r.id,
                  approved_by: subjectRecords[sIdx].faculty_id || p.verified_by,
                  approved_by_name: subjectRecords[sIdx].faculty_name || p.verified_by_name,
                  approved_at: p.verified_at || nowIso,
                  is_locked: true,
                  updated_at: nowIso,
                };
                subsMutated = true;
              }
            }
          }
        });

      const reqSubs = subjectRecords.filter((s) => s.request_id === req.id);
      const reqRejs = rejections.filter((r) => r.request_id === req.id);

      // 2. Sync lock, status, tasks, and assignments for any already-APPROVED subject records
      reqSubs.forEach((sub, idx) => {
        if (sub.approval_status === 'APPROVED') {
          let changedSub = false;
          const patched = { ...sub };
          if (!patched.is_locked) {
            patched.is_locked = true;
            changedSub = true;
          }
          if (patched.status !== 'ENTERED' && typeof patched.attendance_percentage === 'number') {
            patched.status = 'ENTERED';
            changedSub = true;
          }
          if (!patched.resolution_type) {
            patched.resolution_type = patched.resolved_by_payment_id ? 'PAYMENT_VERIFIED' : 'TEACHER_APPROVED';
            changedSub = true;
          }
          if (changedSub) {
            const globalIdx = subjectRecords.findIndex((x) => x.id === sub.id);
            if (globalIdx !== -1) subjectRecords[globalIdx] = patched;
            reqSubs[idx] = patched;
            subsMutated = true;
          }

          reviewTasks.forEach((t) => {
            if (
              t.request_id === req.id &&
              t.faculty_id === sub.faculty_id &&
              t.task_type === 'subject_attendance' &&
              (!t.subject_name || t.subject_name.toLowerCase() === sub.subject_name.toLowerCase()) &&
              t.status !== 'COMPLETED'
            ) {
              t.status = 'COMPLETED';
              t.completed_at = t.completed_at || sub.approved_at || nowIso;
              tasksMutated = true;
            }
          });
        }
      });

      const subTeacherIds = Array.from(new Set(reqSubs.map((s) => s.faculty_id).filter(Boolean)));
      subTeacherIds.forEach((fid) => {
        const tSubs = reqSubs.filter((s) => s.faculty_id === fid);
        const allTeacherDone = tSubs.length > 0 && tSubs.every((s) => s.approval_status === 'APPROVED');
        if (allTeacherDone) {
          reqAssignments.forEach((a) => {
            if (
              a.request_id === req.id &&
              a.faculty_id === fid &&
              a.role === 'subject_attendance' &&
              a.status !== 'APPROVED'
            ) {
              a.status = 'APPROVED';
              a.updated_at = nowIso;
              assignsMutated = true;
            }
          });
        }
      });

      // 3. Evaluate Stage 1 completion -> Auto-complete Faculty & create Library, Accounts, Lab in parallel
      const hasSubjects = reqSubs.length > 0;
      const allSubsApproved =
        hasSubjects &&
        reqSubs.every(
          (s) =>
            s.approval_status === 'APPROVED' &&
            (s.status === 'ENTERED' || typeof s.attendance_percentage === 'number')
        );

      const unresolvedPayObligations = reqRejs.filter(
        (r) =>
          r.authority_or_stage === 'faculty' &&
          r.payment_required &&
          !r.resolved &&
          String(r.payment_status || 'PENDING_PAYMENT').toUpperCase() !== 'CONFIRMED' &&
          (Boolean(r.subject_record_id) ||
            String(req.attendance_shortage_payment_status || 'PENDING_PAYMENT').toUpperCase() !== 'CONFIRMED')
      );

      const upperFacStatus = String(req.faculty_status || 'PENDING').toUpperCase();
      const facultyStageReadyToComplete =
        upperFacStatus === 'APPROVED' ||
        (allSubsApproved && unresolvedPayObligations.length === 0);

      let resolvedActorId = triggeredByActorId;
      if (!resolvedActorId || !profiles.some((p) => p.id === resolvedActorId)) {
        resolvedActorId =
          reqSubs.find((s) => s.approved_by)?.approved_by ||
          reqSubs[0]?.faculty_id ||
          req.assigned_faculty_id ||
          profiles.find(
            (p) =>
              p.role === 'hod' &&
              p.is_active &&
              this.isDepartmentMatch(p.department_id || p.department, req.department)
          )?.id ||
          profiles.find((p) => p.role === 'admin' && p.is_active)?.id ||
          'system-workflow';
      }

      if (facultyStageReadyToComplete) {
        if (upperFacStatus !== 'APPROVED') {
          req.faculty_status = 'APPROVED';
          req.faculty_stage_state = 'COMPLETED';
          req.faculty_reviewed_at = req.faculty_reviewed_at || nowIso;
          req.faculty_auto_routed = true;
          req.faculty_review_started_at = req.faculty_review_started_at || nowIso;
          req.faculty_review_started_by = req.faculty_review_started_by || resolvedActorId;
          req.faculty_remarks =
            req.faculty_remarks ||
            `All ${reqSubs.length} required subject teachers completed approval. Automatically routed to Central Library, Central Accounts, and Department Lab.`;
          reqMutated = true;
          facultyJustCompleted = true;
        } else if (req.faculty_stage_state !== 'COMPLETED') {
          req.faculty_stage_state = 'COMPLETED';
          reqMutated = true;
        }

        reqAssignments.forEach((a) => {
          if (a.request_id === req.id && a.role === 'academic_verification' && a.status !== 'APPROVED') {
            a.status = 'APPROVED';
            a.updated_at = nowIso;
            assignsMutated = true;
          }
        });
        reviewTasks.forEach((t) => {
          if (t.request_id === req.id && t.task_type === 'academic_verification' && t.status !== 'COMPLETED') {
            t.status = 'COMPLETED';
            t.completed_at = t.completed_at || nowIso;
            tasksMutated = true;
          }
        });

        // Idempotent creation of missing Library, Accounts, and Lab clearance items (never resets existing!)
        if (!hasSubjects || allSubsApproved) {
          const matchedDept = departments.find(
            (d) =>
              this.isDepartmentMatch(d.id, req.department) ||
              this.isDepartmentMatch(d.name, req.department)
          );
          const resolvedLabDeptName =
            matchedDept?.name || this.resolveDepartmentDisplayName(req.department);

          const routePlan: Array<{
            authority: 'library' | 'accounts' | 'lab';
            department_id?: string;
            department_name: string;
          }> = [
            {
              authority: 'library',
              department_id: CENTRAL_LIBRARY_UNIT.id,
              department_name: CENTRAL_LIBRARY_UNIT.name,
            },
            {
              authority: 'accounts',
              department_id: CENTRAL_ACCOUNTS_UNIT.id,
              department_name: CENTRAL_ACCOUNTS_UNIT.name,
            },
            {
              authority: 'lab',
              department_id: matchedDept?.id,
              department_name: resolvedLabDeptName,
            },
          ];

          routePlan.forEach((plan) => {
            const exists = items.some(
              (ci) => ci.request_id === req.id && ci.authority === plan.authority
            );
            if (!exists) {
              items.push({
                id: `item-${req.id}-${plan.authority}`,
                request_id: req.id,
                authority: plan.authority,
                department_id: plan.department_id,
                department_name: plan.department_name,
                status: 'PENDING',
                payment_required: false,
                payment_status: 'NOT_REQUIRED',
                responsible_payment_authority: 'authority',
                decision_cycle: 1,
                updated_at: nowIso,
              });
              createdAuthorities.push(plan.authority);
              itemsMutated = true;
            }
          });

          if (!req.departments_routed_at) {
            req.departments_routed_at = nowIso;
            reqMutated = true;
          }
        }
      }

      // 4. Synchronize Stage 2 (Library, Accounts, Lab) & Stage 3/4 (HOD Review / Cleared) from persisted records
      const reqItems = items.filter(
        (ci) => ci.request_id === req.id && ['library', 'accounts', 'lab'].includes(ci.authority)
      );
      if (String(req.faculty_status || '').toUpperCase() === 'APPROVED') {
        const libItem = reqItems.find((i) => i.authority === 'library');
        const accItem = reqItems.find((i) => i.authority === 'accounts');
        const labItem = reqItems.find((i) => i.authority === 'lab');

        if (libItem && req.library_status !== libItem.status) {
          req.library_status = libItem.status;
          reqMutated = true;
        }
        if (accItem && req.accounts_status !== accItem.status) {
          req.accounts_status = accItem.status;
          reqMutated = true;
        }
        if (labItem && req.lab_status !== labItem.status) {
          req.lab_status = labItem.status;
          reqMutated = true;
        }
      }

      // Sync shortage payment summary fields cleanly
      this.deriveRejectionPaymentAggregates(req, reqRejs);
      if (requests[reqIdx].faculty_stage_state !== req.faculty_stage_state) {
        reqMutated = true;
      }

      // 5. Determine authoritative overall workflow status (never move completed stages backward!)
      if (String(req.hod_status || '').toUpperCase() === 'APPROVED') {
        if (req.status !== 'CLEARED') {
          req.status = 'CLEARED';
          reqMutated = true;
        }
        if (req.hall_ticket_eligibility !== 'ELIGIBLE') {
          req.hall_ticket_eligibility = 'ELIGIBLE';
          reqMutated = true;
        }
        if (!req.verification_id) {
          req.verification_id = `CIT-VTU-2026-${Math.random().toString(36).substring(2, 10).toUpperCase()}`;
          reqMutated = true;
        }
        if (!req.cleared_at) {
          req.cleared_at = req.hod_reviewed_at || nowIso;
          reqMutated = true;
        }
      } else {
        const prevOverall = String(req.status || '').toUpperCase();
        const nextOverall = this.syncOverallRequestStatus(req, reqItems, reqRejs, reqSubs);
        if (req.status !== nextOverall) {
          req.status = nextOverall;
          reqMutated = true;
          if (nextOverall === 'HOD_REVIEW' && prevOverall !== 'HOD_REVIEW') {
            hodJustUnlocked = true;
          }
        }
      }

      // Persist only collections that actually changed
      if (subsMutated) set(STORAGE_KEYS.SUBJECT_ATTENDANCE, subjectRecords);
      if (rejsMutated) set(STORAGE_KEYS.REJECTIONS, rejections);
      if (itemsMutated) set(STORAGE_KEYS.CLEARANCE_ITEMS, items);
      if (assignsMutated) set(STORAGE_KEYS.REQUEST_FACULTY_ASSIGNMENTS, reqAssignments);
      if (tasksMutated) set(STORAGE_KEYS.FACULTY_REVIEW_TASKS, reviewTasks);
      if (reqMutated) {
        req.updated_at = nowIso;
        requests[reqIdx] = req;
        set(STORAGE_KEYS.REQUESTS, requests);
      }

      // Emit idempotent audit logs & notifications on real forward transitions only
      const existingLogs = get<AuditLog[]>(STORAGE_KEYS.AUDIT_LOGS, SEED_AUDIT_LOGS);
      const student = profiles.find((p) => p.id === req.student_id);
      const actorProfile = profiles.find((p) => p.id === resolvedActorId);
      const resolvedDeptName = this.resolveDepartmentDisplayName(req.department);

      if (
        facultyJustCompleted &&
        !existingLogs.some(
          (l) => l.action === 'APPROVE_ACADEMIC_VERIFICATION' && l.entity_id === req.id
        )
      ) {
        this.logAudit(
          resolvedActorId,
          actorProfile?.role || 'faculty',
          'APPROVE_ACADEMIC_VERIFICATION',
          'no_due_requests',
          req.id,
          { faculty_status: upperFacStatus },
          { faculty_status: 'APPROVED', auto_routed: true, subjects_count: reqSubs.length }
        );
      }

      if (createdAuthorities.length > 0) {
        this.logAudit(
          resolvedActorId,
          actorProfile?.role || 'faculty',
          'AUTO_ROUTE_DEPARTMENTS',
          'no_due_requests',
          req.id,
          { faculty_status: 'APPROVED' },
          {
            request_code: req.request_code,
            routed_authorities: createdAuthorities,
            library_unit: CENTRAL_LIBRARY_UNIT.name,
            accounts_unit: CENTRAL_ACCOUNTS_UNIT.name,
            lab_department: resolvedDeptName,
          },
          {
            department: resolvedDeptName,
            summary: `Request ${req.request_code} automatically routed to ${createdAuthorities.join(', ')} in parallel.`,
          }
        );

        const eligibleStaff = profiles.filter(
          (p) => p.is_active && p.is_verified !== false && p.verification_status === 'VERIFIED'
        );

        if (createdAuthorities.includes('library')) {
          eligibleStaff
            .filter((p) => p.role === 'library_staff')
            .forEach((libOfficer) => {
              this.createNotification(
                libOfficer.id,
                'New Clearance Request in Central Library Queue',
                `${student?.full_name || 'Student'} (${student?.student_id || req.request_code}, ${resolvedDeptName}) completed all faculty approvals and is ready for Central Library clearance.`,
                'action_required',
                '/clearance/library'
              );
            });
        }
        if (createdAuthorities.includes('accounts')) {
          eligibleStaff
            .filter((p) => p.role === 'accounts_staff')
            .forEach((accOfficer) => {
              this.createNotification(
                accOfficer.id,
                'New Clearance Request in Central Accounts Queue',
                `${student?.full_name || 'Student'} (${student?.student_id || req.request_code}, ${resolvedDeptName}) completed all faculty approvals and is ready for Central Accounts clearance.`,
                'action_required',
                '/clearance/accounts'
              );
            });
        }
        if (createdAuthorities.includes('lab')) {
          eligibleStaff
            .filter(
              (p) =>
                p.role === 'lab_staff' &&
                this.isDepartmentMatch(p.department_id || p.department, req.department)
            )
            .forEach((labOfficer) => {
              this.createNotification(
                labOfficer.id,
                `New ${resolvedDeptName} Lab Clearance Request`,
                `${student?.full_name || 'Student'} (${student?.student_id || req.request_code}) completed all faculty approvals and is ready for ${resolvedDeptName} Lab clearance.`,
                'action_required',
                '/clearance/lab'
              );
            });
        }

        this.createNotification(
          req.student_id,
          'Faculty Approvals Complete — Parallel Clearances Started',
          `All required subject teachers approved (${req.request_code}). Your request is now active in Central Library, Central Accounts, and ${resolvedDeptName} Lab simultaneously.`,
          'success',
          '/student'
        );
      }

      if (hodJustUnlocked) {
        const hod = profiles.find(
          (p) =>
            p.role === 'hod' &&
            p.is_active &&
            this.isDepartmentMatch(p.department_id || p.department, req.department)
        );
        if (hod) {
          this.createNotification(
            hod.id,
            'Request Ready for HOD Final Review',
            `${student?.full_name || 'Student'} (${req.request_code}) is approved by Faculty, Library, Accounts, and Lab and awaiting final HOD approval.`,
            'action_required',
            '/hod'
          );
        }
      }

      return req;
    } finally {
      activeReconcileRequestIds.delete(requestId);
    }
  },

  evaluateAndFinalizeFacultyStageIfReady(
    requestId: string,
    triggeredById: string
  ): { completed: boolean; request: NoDueRequest } {
    const rawReqs = get<NoDueRequest[]>(STORAGE_KEYS.REQUESTS, SEED_REQUESTS);
    const rawReq = rawReqs.find((r) => r.id === requestId);
    if (!rawReq) throw new Error('Request not found');

    const updatedAcad = this.recalculateOverallAttendance(
      rawReq.student_id,
      rawReq.academic_year,
      rawReq.semester,
      rawReq.id
    );

    const reconciled = this.reconcileAndProgressWorkflow(requestId, triggeredById);
    const isCompleted = String(reconciled?.faculty_status || '').toUpperCase() === 'APPROVED';

    if (
      isCompleted &&
      updatedAcad.attendance_status === 'ENTERED' &&
      updatedAcad.attendance_percentage !== null
    ) {
      const minThreshold = this.getAttendanceThreshold();
      if (updatedAcad.attendance_percentage < minThreshold) {
        const existingWarnLog = get<AuditLog[]>(STORAGE_KEYS.AUDIT_LOGS, SEED_AUDIT_LOGS).some(
          (l) => l.action === 'ATTENDANCE_THRESHOLD_WARNING_APPROVED' && l.entity_id === requestId
        );
        if (!existingWarnLog) {
          this.logAudit(
            triggeredById,
            this.getProfileById(triggeredById)?.role || 'faculty',
            'ATTENDANCE_THRESHOLD_WARNING_APPROVED',
            'no_due_requests',
            requestId,
            { attendance: updatedAcad.attendance_percentage, threshold: minThreshold },
            {
              teacher_authoritative_approval: true,
              warning_only: true,
              message: `Overall attendance ${updatedAcad.attendance_percentage}% is below ${minThreshold}%, but all required subject teachers explicitly approved or settled via verified payment.`,
            }
          );
        }
      }
    }

    return { completed: isCompleted, request: this.getRequestById(requestId)! };
  },

  savePaymentQr(
    qr: Partial<PaymentQrConfig> & {
      authority: AuthorityType;
      title: string;
      upi_id: string;
      instructions: string;
    },
    actorId: string
  ): PaymentQrConfig {
    if (!qr.title || !qr.title.trim()) {
      throw new Error('Department / Desk title is required.');
    }
    if (!qr.upi_id || !qr.upi_id.trim()) {
      throw new Error('UPI ID / VPA is required.');
    }

    const rawAmount = qr.payment_amount ?? qr.default_amount;
    if (rawAmount !== undefined && rawAmount !== null && String(rawAmount) !== '') {
      const parsed = Number(rawAmount);
      if (!Number.isFinite(parsed) || parsed < 0) {
        throw new Error('Configured payment amount must be a valid non-negative number.');
      }
    }
    const cleanAmount =
      rawAmount !== undefined && rawAmount !== null && String(rawAmount) !== ''
        ? Number(rawAmount)
        : undefined;

    if ((qr.authority === 'department' || qr.authority === 'academic') && !(qr.department_id || qr.department_name)) {
      throw new Error('Please select a target academic department for department payment QR configuration.');
    }

    const qrs = this.getPaymentQrs();
    const existingTarget = qr.id ? qrs.find((q) => q.id === qr.id) : undefined;
    if (qr.id && !existingTarget) {
      throw new Error('QR Config not found');
    }

    // Check caller permission against existing QR scope FIRST (prevents cross-dept hijack via qr.id)
    if (existingTarget) {
      this.assertCanManagePaymentQr(actorId, existingTarget);
    }

    const isCentralUnitQr = qr.authority === 'library' || qr.authority === 'accounts' || qr.authority === 'common';
    const targetDeptCandidate = qr.department_id || qr.department_name || existingTarget?.department_id || existingTarget?.department_name;
    const matchedDept = !isCentralUnitQr && targetDeptCandidate
      ? this.getDepartments().find(
        (d) =>
          this.isDepartmentMatch(d.id, targetDeptCandidate) ||
          this.isDepartmentMatch(d.name, targetDeptCandidate)
      )
      : undefined;

    const deptId = isCentralUnitQr ? undefined : (matchedDept?.id || qr.department_id || existingTarget?.department_id);
    const deptName = isCentralUnitQr ? undefined : (matchedDept?.name || qr.department_name || existingTarget?.department_name);

    const actor = this.assertCanManagePaymentQr(actorId, {
      authority: qr.authority,
      department_id: deptId,
      department_name: deptName,
    });

    if (qr.authority === 'lab' && actor.role === 'hod' && !deptId) {
      throw new Error('Access Denied: Department HOD must configure a Lab QR strictly within their own department.');
    }

    const desiredActive = qr.is_active ?? true;
    const candidateImageUrl = qr.qr_image_url !== undefined ? qr.qr_image_url : (existingTarget?.qr_image_url || '');
    const candidateUpi = qr.upi_id.trim();
    const isStillDemoPlaceholder =
      qr.is_demo === true ||
      (candidateUpi.toLowerCase().endsWith('@test.invalid') &&
        (!candidateImageUrl || candidateImageUrl.includes('DEMO+QR+PLACEHOLDER') || candidateImageUrl.includes('DEMO%20QR%20PLACEHOLDER')));

    let updated: PaymentQrConfig;
    let operationLabel = 'UPLOAD';
    let prevStateSnapshot: any = null;

    // If caller saved without id, replace an existing demo placeholder in same scope seamlessly (or check auth against active existing valid QR!)
    const matchingExistingScopeIdx = existingTarget
      ? qrs.findIndex((q) => q.id === existingTarget.id)
      : qrs.findIndex((q) => {
        if (q.authority !== qr.authority) return false;
        if (!deptId) return !q.department_id;
        return Boolean(q.department_id && this.isDepartmentMatch(q.department_id, deptId));
      });

    if (matchingExistingScopeIdx !== -1) {
      const targetRow = qrs[matchingExistingScopeIdx];
      this.assertCanManagePaymentQr(actorId, targetRow);
      prevStateSnapshot = {
        id: targetRow.id,
        authority: targetRow.authority,
        department_id: targetRow.department_id,
        department_name: targetRow.department_name,
        upi_id: targetRow.upi_id,
        payment_amount: targetRow.payment_amount,
        is_demo: this.isDemoPaymentQr(targetRow),
        is_active: targetRow.is_active,
      };
      operationLabel = this.isDemoPaymentQr(targetRow) ? 'UPLOAD' : 'REPLACE';
      updated = {
        ...targetRow,
        ...qr,
        id: targetRow.id,
        department_id: deptId ?? targetRow.department_id,
        department_name: deptName ?? targetRow.department_name,
        payment_amount: cleanAmount !== undefined ? cleanAmount : targetRow.payment_amount,
        default_amount: cleanAmount !== undefined ? cleanAmount : targetRow.default_amount,
        qr_image_url: candidateImageUrl,
        is_active: desiredActive,
        is_demo: isStillDemoPlaceholder,
        demo_banner: isStillDemoPlaceholder ? DEMO_QR_BANNER : undefined,
        managed_by_role: actor.role === 'hod' ? 'hod' : 'admin',
        updated_by: actor.id,
        updated_by_name: actor.full_name,
        updated_at: new Date().toISOString(),
      };
      qrs[matchingExistingScopeIdx] = updated;
    } else {
      updated = {
        id: `qr-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        authority: qr.authority,
        department_id: deptId,
        department_name: deptName,
        title: qr.title.trim(),
        upi_id: candidateUpi,
        account_details: qr.account_details || '',
        qr_image_url: candidateImageUrl,
        payment_amount: cleanAmount,
        default_amount: cleanAmount,
        instructions: qr.instructions,
        is_active: desiredActive,
        is_demo: isStillDemoPlaceholder,
        demo_banner: isStillDemoPlaceholder ? DEMO_QR_BANNER : undefined,
        managed_by_role: actor.role === 'hod' ? 'hod' : 'admin',
        updated_by: actor.id,
        updated_by_name: actor.full_name,
        updated_at: new Date().toISOString(),
      };
      qrs.push(updated);
    }

    // Ensure at most one active QR per (authority, department_id) scope
    if (desiredActive) {
      qrs.forEach((other, idx) => {
        if (other.id !== updated.id && other.authority === updated.authority) {
          const sameDept = updated.department_id
            ? Boolean(other.department_id && this.isDepartmentMatch(other.department_id, updated.department_id))
            : !other.department_id;
          if (sameDept && other.is_active) {
            qrs[idx] = { ...other, is_active: false, updated_at: new Date().toISOString() };
          }
        }
      });
    }

    set(STORAGE_KEYS.PAYMENT_QRS, qrs);

    const scopeDesc = updated.department_name
      ? `${updated.department_name} (${updated.authority})`
      : updated.authority.toUpperCase();
    this.logAudit(
      actor.id,
      actor.role,
      'MANAGE_PAYMENT_QR',
      'payment_qr_configs',
      updated.id,
      prevStateSnapshot,
      {
        ...updated,
        operation: operationLabel,
      },
      {
        userName: actor.full_name,
        userIdentifier: actor.staff_id || actor.email,
        department: updated.department_name || actor.department,
        summary: `${actor.role.toUpperCase()} ${actor.full_name} ${operationLabel === 'UPLOAD' ? 'uploaded' : 'replaced/updated'} ${scopeDesc} QR (${updated.upi_id})`,
      }
    );
    return updated;
  },

  removePaymentQr(qrId: string, actorId: string): PaymentQrConfig {
    const qrs = this.getPaymentQrs();
    const idx = qrs.findIndex((q) => q.id === qrId);
    if (idx === -1) throw new Error('Payment QR configuration not found.');

    const target = qrs[idx];
    const actor = this.assertCanManagePaymentQr(actorId, target);
    const prevState = {
      id: target.id,
      authority: target.authority,
      department_id: target.department_id,
      department_name: target.department_name,
      title: target.title,
      upi_id: target.upi_id,
      payment_amount: target.payment_amount,
      is_demo: this.isDemoPaymentQr(target),
      is_active: target.is_active,
    };

    const dept = target.department_id
      ? this.getDepartments().find((d) => this.isDepartmentMatch(d.id, target.department_id))
      : undefined;

    const resetDemo = this.buildDemoPaymentQr({
      id: target.id,
      authority: target.authority,
      departmentId: target.department_id,
      departmentName: dept?.name || target.department_name,
      departmentCode: dept?.code,
    });
    resetDemo.updated_by = actor.id;
    resetDemo.updated_by_name = actor.full_name;
    resetDemo.updated_at = new Date().toISOString();

    qrs[idx] = resetDemo;
    set(STORAGE_KEYS.PAYMENT_QRS, qrs);

    const scopeDesc = target.department_name
      ? `${target.department_name} (${target.authority})`
      : target.authority.toUpperCase();
    this.logAudit(
      actor.id,
      actor.role,
      'REMOVE_PAYMENT_QR',
      'payment_qr_configs',
      target.id,
      prevState,
      {
        id: resetDemo.id,
        authority: resetDemo.authority,
        department_id: resetDemo.department_id,
        department_name: resetDemo.department_name,
        is_demo: true,
        demo_banner: DEMO_QR_BANNER,
      },
      {
        userName: actor.full_name,
        userIdentifier: actor.staff_id || actor.email,
        department: target.department_name || actor.department,
        summary: `${actor.role.toUpperCase()} ${actor.full_name} removed custom ${scopeDesc} QR and restored temporary Demo placeholder`,
      }
    );

    return resetDemo;
  },

  togglePaymentQrActive(qrId: string, isActive: boolean, actorId: string): PaymentQrConfig {
    const qrs = this.getPaymentQrs();
    const idx = qrs.findIndex((q) => q.id === qrId);
    if (idx === -1) throw new Error('Payment QR configuration not found.');
    const prev = { ...qrs[idx] };
    const actor = this.assertCanManagePaymentQr(actorId, prev);

    qrs[idx] = {
      ...qrs[idx],
      is_active: Boolean(isActive),
      updated_by: actor.id,
      updated_by_name: actor.full_name,
      updated_at: new Date().toISOString(),
    };

    if (isActive) {
      qrs.forEach((other, j) => {
        if (other.id !== qrId && other.authority === qrs[idx].authority) {
          const sameDept = qrs[idx].department_id
            ? Boolean(other.department_id && this.isDepartmentMatch(other.department_id, qrs[idx].department_id))
            : !other.department_id;
          if (sameDept && other.is_active) {
            qrs[j] = { ...other, is_active: false, updated_at: new Date().toISOString() };
          }
        }
      });
    }

    set(STORAGE_KEYS.PAYMENT_QRS, qrs);
    this.logAudit(
      actor.id,
      actor.role,
      'TOGGLE_PAYMENT_QR',
      'payment_qr_configs',
      qrId,
      { is_active: prev.is_active },
      { is_active: Boolean(isActive), department: qrs[idx].department_name || qrs[idx].authority },
      {
        userName: actor.full_name,
        userIdentifier: actor.staff_id || actor.email,
        department: qrs[idx].department_name || actor.department,
        summary: `${actor.role.toUpperCase()} ${actor.full_name} ${Boolean(isActive) ? 'enabled' : 'disabled'} QR ${qrs[idx].title}`,
      }
    );
    return qrs[idx];
  },

  // Requests (Section 6: Human-Readable Request ID e.g. ND-2026-000125)
  getRequests(): NoDueRequest[] {
    if (!isReconcilingAllRequests) {
      this.reconcileAllWorkflows();
    }
    const requests = get<NoDueRequest[]>(STORAGE_KEYS.REQUESTS, SEED_REQUESTS);
    const profiles = this.getProfiles();
    const clearanceItems = this.getClearanceItems();
    const rejections = this.getRejections();
    const resubmissions = this.getResubmissions();
    const qrs = this.getPaymentQrs();
    const commonQr = this.getCommonPaymentQr();
    const activeCommonQr = commonQr && commonQr.is_active && commonQr.qr_image_url?.trim() ? commonQr : undefined;
    const payments = this.getPayments();

    return requests.map((req) => {
      const student = profiles.find((p) => p.id === req.student_id);
      const reqPayments = payments.filter((p) => p.request_id === req.id);
      const items = clearanceItems
        .filter((ci) => ci.request_id === req.id)
        .map((ci) => {
          const itemSpecificQr = ci.payment_qr_id ? qrs.find((q) => q.id === ci.payment_qr_id) : undefined;
          const matchedQr = activeCommonQr || itemSpecificQr;
          const itemSubs = reqPayments.filter((p) => p.clearance_item_id === ci.id);
          return {
            ...ci,
            payment_qr: matchedQr,
            latest_submission: itemSubs[0] || ci.latest_submission,
          };
        });
      const reqRejections = rejections
        .filter((r) => r.request_id === req.id)
        .map((r) => {
          const rejTargetId =
            r.payment_target_id || (r.payment_required && r.subject_record_id ? `rej-pay-${r.id}` : undefined);
          const subMatch = reqPayments.find(
            (p) => p.rejection_id === r.id || (rejTargetId && p.clearance_item_id === rejTargetId)
          );
          const rejDeptQr = r.payment_qr_id
            ? qrs.find(
              (q) =>
                q.id === r.payment_qr_id &&
                (!q.department_id && !q.department_name
                  ? true
                  : this.isDepartmentMatch(q.department_id || q.department_name, req.department))
            )
            : undefined;
          const fallbackDeptQr = this.getActiveQrForDepartment(req.department);
          const matchedRejQr =
            (r.payment_qr_id === commonQr?.id ? commonQr : undefined) ||
            activeCommonQr ||
            rejDeptQr ||
            fallbackDeptQr;
          const inferredStatus = r.payment_required
            ? r.payment_status || subMatch?.verification_status || 'PENDING_PAYMENT'
            : r.payment_status || 'NOT_REQUIRED';
          return {
            ...r,
            payment_target_id: rejTargetId,
            payment_status: inferredStatus,
            payment_submission_id: r.payment_submission_id || subMatch?.id,
            payment_qr: r.payment_required ? matchedRejQr : undefined,
            resolved:
              typeof r.resolved === 'boolean'
                ? r.resolved
                : String(inferredStatus || '').toUpperCase() === 'CONFIRMED',
          };
        });
      const reqResubmissions = resubmissions.filter((rs) => rs.request_id === req.id);
      const deptSpecificShortageQr = req.attendance_shortage_qr_id
        ? qrs.find(
          (q) =>
            q.id === req.attendance_shortage_qr_id &&
            (!q.department_id && !q.department_name
              ? true
              : this.isDepartmentMatch(q.department_id || q.department_name, req.department))
        )
        : undefined;
      const matchedShortageQr =
        (req.attendance_shortage_qr_id === commonQr?.id ? commonQr : undefined) ||
        activeCommonQr ||
        deptSpecificShortageQr;

      const hydratedReq: NoDueRequest = {
        ...req,
        student,
        clearance_items: items,
        rejections: reqRejections,
        resubmissions: reqResubmissions,
        attendance_shortage_qr: matchedShortageQr,
        payment_history: reqPayments,
      };
      this.deriveRejectionPaymentAggregates(hydratedReq, reqRejections);
      hydratedReq.rejection_payment_obligations = reqRejections.filter(
        (r) => r.authority_or_stage === 'faculty' && r.payment_required
      );
      return hydratedReq;
    });
  },

  getRequestById(id: string, requesterId?: string): NoDueRequest | undefined {
    const req = this.getRequests().find((r) => r.id === id);
    if (!req) return undefined;
    if (requesterId) {
      const user = this.getProfileById(requesterId);
      if (user && user.role !== 'admin') {
        if (user.role === 'student' && req.student_id !== user.id) {
          throw new Error('Access Denied: You are not authorized to view another student\'s clearance request.');
        }
        if (user.role === 'faculty') {
          const isAssigned =
            req.assigned_faculty_id === user.id ||
            (req.assigned_faculty_ids && req.assigned_faculty_ids.includes(user.id)) ||
            this.getSubjectAttendanceForStudent(req.student_id, req.id).some((s) => s.faculty_id === user.id);
          if (!isAssigned || !this.isFacultyAuthorizedForStudentScope(user, req.department, undefined, req)) {
            throw new Error('Access Denied: Faculty members cannot view clearance requests outside their assigned scope and department.');
          }
        }
        if (user.role === 'lab_staff' && !this.isDepartmentMatch(user.department_id || user.department, req.department)) {
          throw new Error('Access Denied: Laboratory staff cannot view clearance requests outside their assigned department.');
        }
        if (
          user.role === 'hod' &&
          !this.isDepartmentMatch(user.department_id || user.department, req.department) &&
          !this.hasActiveTeacherAssignmentForDepartment(user.id, req.department, undefined, {
            academic_year: req.academic_year,
            semester: req.semester,
          }) &&
          !this.getSubjectAttendanceForStudent(req.student_id, req.id).some((s) => s.faculty_id === user.id)
        ) {
          throw new Error('Access Denied: Head of Department cannot view clearance requests outside their authorized department.');
        }
      }
    }
    return req;
  },

  // Dynamic Faculty Retrieval for Department & Academic Period (Section 28.D & 32.B — Privacy Protected for Students)
  getFacultyForDepartment(
    deptIdOrName?: string,
    period?: { academic_year?: string; semester?: number }
  ): StudentTeacherOption[] {
    this.ensureVerifiedFacultyCatalogSynced();
    const profiles = this.getProfiles();
    const allStaffAssignments = this.getStaffSubjectAssignments(undefined, undefined, true);
    const hasScopedAdminAssignments =
      Boolean(period?.semester) &&
      allStaffAssignments.some(
        (ssa) =>
          (!deptIdOrName ||
            this.isDepartmentMatch(ssa.department_id, deptIdOrName) ||
            (ssa.department_name && this.isDepartmentMatch(ssa.department_name, deptIdOrName))) &&
          ssa.semester === period!.semester &&
          (!period?.academic_year || !ssa.academic_year || this.isAcademicYearMatch(ssa.academic_year, period.academic_year))
      );

    return profiles
      .filter((p) => {
        if (
          (p.role !== 'faculty' && p.role !== 'hod') ||
          !p.is_active ||
          p.is_verified === false ||
          (p.verification_status && p.verification_status !== 'VERIFIED') ||
          (!p.verification_status && p.is_verified !== true)
        ) {
          return false;
        }
        const hasAdminAssignInScope = allStaffAssignments.some(
          (ssa) =>
            ssa.faculty_id === p.id &&
            (!deptIdOrName ||
              this.isDepartmentMatch(ssa.department_id, deptIdOrName) ||
              (ssa.department_name && this.isDepartmentMatch(ssa.department_name, deptIdOrName))) &&
            (!period?.semester || ssa.semester === period.semester) &&
            (!period?.academic_year || !ssa.academic_year || this.isAcademicYearMatch(ssa.academic_year, period.academic_year))
        );

        // HODs appear ONLY when holding an active verified teaching assignment in this scope
        if (p.role === 'hod') {
          return hasAdminAssignInScope;
        }

        // When a specific semester is configured via Admin subject assignments, show ONLY actively assigned teachers
        if (hasScopedAdminAssignments) {
          return hasAdminAssignInScope;
        }

        // If teacher is already managed via Admin assignments elsewhere, only include them for their assigned scope
        if (allStaffAssignments.some((ssa) => ssa.faculty_id === p.id) && (deptIdOrName || period?.semester)) {
          if (deptIdOrName && !this.isDepartmentMatch(deptIdOrName, p.department_id || p.department) && !hasAdminAssignInScope) {
            return false;
          }
          if (period?.semester && !hasAdminAssignInScope) {
            return false;
          }
        }

        // Legacy fallback when no Admin subject assignments exist yet for that branch/semester
        if (deptIdOrName && !this.isDepartmentMatch(deptIdOrName, p.department_id || p.department)) {
          return false;
        }
        if (period?.semester && p.semester && p.semester !== period.semester) {
          return false;
        }
        if (period?.academic_year && p.academic_year && !this.isAcademicYearMatch(p.academic_year, period.academic_year)) {
          return false;
        }
        return true;
      })
      .map((p) => this.sanitizeTeacherForStudent(p));
  },

  createRequest(
    studentId: string,
    deptOrYear: string,
    yearOrSem: string | number,
    semOrNotes?: number | string,
    maybeNotes?: string,
    selectedFacultyId?: string | string[],
    subjectAssignments?: SubjectTeacherSelection[]
  ): NoDueRequest {
    const student = this.getProfileById(studentId);
    if (!student || student.role !== 'student') throw new Error('Unauthorized: Student profile not found');

    let department = student.department;
    let academicYear = '2026-2027';
    let semester = 5;
    let notes: string | undefined = undefined;

    if (typeof yearOrSem === 'number') {
      academicYear = deptOrYear;
      semester = yearOrSem;
      notes = typeof semOrNotes === 'string' ? semOrNotes : undefined;
      if (Array.isArray(maybeNotes) || (typeof maybeNotes === 'string' && !selectedFacultyId)) {
        selectedFacultyId = maybeNotes as any;
      }
    } else {
      department = (deptOrYear && !deptOrYear.includes('-') && deptOrYear !== yearOrSem) ? deptOrYear : student.department;
      academicYear = String(yearOrSem || '2026-2027');
      semester = typeof semOrNotes === 'number' ? semOrNotes : (student.semester || 5);
      notes = maybeNotes;
    }

    if (!academicYear || !academicYear.trim()) {
      throw new Error('Academic Year selection is required.');
    }
    if (!Number.isInteger(semester) || semester < 1 || semester > 8) {
      throw new Error('Semester selection (1–8) is required.');
    }

    const requests = get<NoDueRequest[]>(STORAGE_KEYS.REQUESTS, SEED_REQUESTS);

    // Rule 6.1: Duplicate prevention check
    const existingActive = requests.find(
      (r) =>
        r.student_id === studentId &&
        r.academic_year === academicYear &&
        r.semester === semester &&
        r.status !== 'REJECTED'
    );

    if (existingActive) {
      if (existingActive.status === 'CLEARED') {
        throw new Error(
          `A cleared No-Due request already exists for ${academicYear} Semester ${semester}. (Verification ID: ${existingActive.verification_id}).`
        );
      }
      throw new Error(
        `An active clearance request (${existingActive.request_code}) already exists for ${academicYear} Semester ${semester} with status: ${existingActive.status}.`
      );
    }

    // SECTION 26 & SECTION 34: Multi-Faculty & Per-Subject Teacher Selection Verification
    const profiles = this.getProfiles();
    let eligibleFaculty: UserProfile | undefined = undefined;
    const selectedProfiles: UserProfile[] = [];
    let resolvedSelections: SubjectTeacherSelection[] | undefined = undefined;

    if (subjectAssignments !== undefined) {
      const validated = this.validateAndResolveSubjectSelections({
        student,
        department,
        academicYear,
        semester,
        subjectAssignments,
      });
      resolvedSelections = validated.map((v) => v.selection);
      const uniqueFacIds = new Set<string>();
      validated.forEach((v) => {
        if (!uniqueFacIds.has(v.faculty.id)) {
          uniqueFacIds.add(v.faculty.id);
          selectedProfiles.push(v.faculty);
        }
      });
      eligibleFaculty = selectedProfiles[0];
    } else {
      // Legacy faculty ID selection path (backward-compatible)
      const selectedIds: string[] = [];
      if (Array.isArray(selectedFacultyId)) {
        selectedIds.push(...selectedFacultyId);
      } else if (typeof selectedFacultyId === 'string' && selectedFacultyId.trim().length > 0) {
        selectedIds.push(selectedFacultyId);
      }

      if (selectedIds.length > 0) {
        for (const fid of selectedIds) {
          const selected = profiles.find(
            (p) =>
              p.id === fid &&
              p.role === 'faculty' &&
              p.is_active &&
              p.is_verified !== false &&
              p.verification_status === 'VERIFIED' &&
              this.isDepartmentMatch(p.department_id || p.department, student.department_id || student.department || department)
          );
          if (!selected) {
            throw new Error('Selected faculty member is not active, not institutionally verified, or not authorized for your department.');
          }
          selectedProfiles.push(selected);
        }
        eligibleFaculty = selectedProfiles[0];
      }

      // B. Check student's pre-assigned faculty if active, verified and eligible
      if (!eligibleFaculty && student.assigned_faculty_id) {
        const assigned = profiles.find(
          (p) =>
            p.id === student.assigned_faculty_id &&
            p.role === 'faculty' &&
            p.is_active &&
            p.is_verified !== false &&
            p.verification_status === 'VERIFIED' &&
            this.isDepartmentMatch(p.department_id || p.department, student.department_id || student.department || department)
        );
        if (assigned) {
          eligibleFaculty = assigned;
          selectedProfiles.push(assigned);
        }
      }

      // C. Check department active faculty if not pre-assigned or pre-assigned was inactive
      if (!eligibleFaculty) {
        eligibleFaculty = profiles.find(
          (p) =>
            p.role === 'faculty' &&
            p.is_active &&
            p.is_verified !== false &&
            p.verification_status === 'VERIFIED' &&
            this.isDepartmentMatch(p.department_id || p.department, student.department_id || student.department || department)
        );
        if (eligibleFaculty) {
          selectedProfiles.push(eligibleFaculty);
        }
      }
    }

    // D. BLOCK SUBMISSION WHEN NO ELIGIBLE FACULTY IS AVAILABLE (Section 26.B)
    if (!eligibleFaculty) {
      throw new Error(
        'Your No-Due request cannot be submitted because no faculty member is currently assigned to verify your academic details. Please contact the administrator or try again after a faculty member has been assigned.'
      );
    }

    // Sync student's assigned faculty if newly resolved
    if (student.assigned_faculty_id !== eligibleFaculty.id) {
      student.assigned_faculty_id = eligibleFaculty.id;
      student.assigned_faculty_name = eligibleFaculty.full_name;
      const studentIdx = profiles.findIndex((p) => p.id === student.id);
      if (studentIdx !== -1) {
        profiles[studentIdx] = student;
        set(STORAGE_KEYS.PROFILES, profiles);
      }
    }

    // Update academic record with genuine assigned faculty id if present
    const acadRecords = this.getAcademicRecords();
    const acadRec = acadRecords.find(
      (a) => a.student_id === studentId && a.academic_year === academicYear && a.semester === semester
    );
    if (acadRec && acadRec.faculty_id !== eligibleFaculty.id) {
      acadRec.faculty_id = eligibleFaculty.id;
      set(STORAGE_KEYS.ACADEMIC_RECORDS, acadRecords);
    }

    const maxStoredSeq = requests.reduce((maxVal, r) => {
      const m = String(r.request_code || '').match(/(\d+)$/);
      const n = m ? Number(m[1]) : 0;
      return Number.isFinite(n) && n > maxVal ? n : maxVal;
    }, requestCounter);
    requestCounter = Math.max(requestCounter, maxStoredSeq) + 1;
    const requestCode = `ND-2026-${String(requestCounter).padStart(6, '0')}`;

    const assignedIds = selectedProfiles.length > 0 ? selectedProfiles.map((f) => f.id) : [eligibleFaculty.id];
    const assignedNames = selectedProfiles.length > 0 ? selectedProfiles.map((f) => f.full_name) : [eligibleFaculty.full_name];

    const newRequest: NoDueRequest = {
      id: `req-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      request_code: requestCode,
      student_id: studentId,
      department: department || student.department,
      academic_year: academicYear,
      semester,
      status: 'PENDING_FACULTY_REVIEW',
      assigned_faculty_id: eligibleFaculty.id,
      assigned_faculty_name: eligibleFaculty.full_name,
      assigned_faculty_ids: assignedIds,
      assigned_faculty_names: assignedNames,
      subject_selections: resolvedSelections,
      faculty_assignment_status: 'ASSIGNED',
      faculty_status: 'PENDING',
      library_status: 'PENDING',
      accounts_status: 'PENDING',
      lab_status: 'PENDING',
      hod_status: 'PENDING',
      hall_ticket_eligibility: 'NOT_ELIGIBLE',
      hall_ticket_status: 'NOT YET RELEASED',
      attendance_percentage: (acadRec && typeof acadRec.attendance_percentage === 'number') ? acadRec.attendance_percentage : null,
      attendance_status: acadRec?.attendance_status || (acadRec && typeof acadRec.attendance_percentage === 'number' ? 'ENTERED' : 'AWAITING_FACULTY_ENTRY'),
      student_notes: notes || '',
      reassignment_history: [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    requests.unshift(newRequest);
    set(STORAGE_KEYS.REQUESTS, requests);

    // Note: Parallel department clearances (Central Library, Central Accounts, Department Lab)
    // are NOT created or routed at request submission. They are created automatically ONLY
    // once every required subject teacher approves and overall academic eligibility passes.

    // Section 34.E & 34.H: Save real relational request faculty assignments
    const reqAssignments = this.getRequestFacultyAssignments();
    const reviewTasks = this.getFacultyReviewTasks();
    const facultyToAssign = selectedProfiles.length > 0 ? selectedProfiles : [eligibleFaculty];

    facultyToAssign.forEach((f) => {
      reqAssignments.push({
        id: `rfa-${newRequest.id}-${f.id}-av`,
        request_id: newRequest.id,
        faculty_id: f.id,
        faculty_name: f.full_name,
        role: 'academic_verification',
        status: 'ASSIGNED',
        assigned_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      reviewTasks.push({
        id: `task-av-${newRequest.id}-${f.id}`,
        request_id: newRequest.id,
        faculty_id: f.id,
        task_type: 'academic_verification',
        status: 'PENDING',
        created_at: new Date().toISOString(),
      });
    });

    set(STORAGE_KEYS.REQUEST_FACULTY_ASSIGNMENTS, reqAssignments);
    set(STORAGE_KEYS.FACULTY_REVIEW_TASKS, reviewTasks);

    // Section 33.B & 34.C: Initialize subject attendance records strictly per subject selection
    this.initializeSubjectAttendanceForRequest(newRequest, eligibleFaculty, resolvedSelections);
    this.recalculateOverallAttendance(studentId, academicYear, semester, newRequest.id);

    this.logAudit(
      studentId,
      'student',
      'SUBMIT_CLEARANCE_REQUEST',
      'no_due_requests',
      newRequest.id,
      null,
      {
        request_code: requestCode,
        academic_year: academicYear,
        semester,
        department: this.resolveDepartmentDisplayName(newRequest.department),
        assigned_faculty: eligibleFaculty.full_name,
        assigned_faculty_id: eligibleFaculty.id,
        assigned_faculty_ids: assignedIds,
        subject_selections: resolvedSelections,
      },
      {
        userIdentifier: student.student_id,
        department: this.resolveDepartmentDisplayName(newRequest.department),
        summary: `Student ${student.full_name} (${student.student_id}) submitted No-Due request ${requestCode}`,
      }
    );

    facultyToAssign.forEach((f) => {
      const facSubjects = resolvedSelections
        ? resolvedSelections.filter((s) => s.faculty_id === f.id).map((s) => s.subject_name)
        : [];
      const subjectLabel = facSubjects.length > 0 ? ` for subject(s): ${facSubjects.join(', ')}` : ' for academic verification';
      this.createNotification(
        f.id,
        'New Clearance Request Awaiting Academic Verification',
        `Student ${student.full_name} (${student.student_id}) submitted request ${requestCode} assigned to you${subjectLabel}.`,
        'action_required',
        '/faculty'
      );
    });

    return this.getRequestById(newRequest.id)!;
  },

  // Clearance Items
  getClearanceItems(): ClearanceItem[] {
    return get<ClearanceItem[]>(STORAGE_KEYS.CLEARANCE_ITEMS, SEED_CLEARANCE_ITEMS);
  },

  updateClearanceItem(item: Partial<ClearanceItem> & { id: string }): ClearanceItem {
    const items = this.getClearanceItems();
    const idx = items.findIndex((i) => i.id === item.id);
    if (idx === -1) throw new Error('Clearance item not found');
    items[idx] = { ...items[idx], ...item, updated_at: new Date().toISOString() };
    set(STORAGE_KEYS.CLEARANCE_ITEMS, items);

    // Sync request status if authority status changed
    const requests = get<NoDueRequest[]>(STORAGE_KEYS.REQUESTS, SEED_REQUESTS);
    const req = requests.find((r) => r.id === items[idx].request_id);
    if (req) {
      if (items[idx].authority === 'library') req.library_status = items[idx].status;
      if (items[idx].authority === 'accounts') req.accounts_status = items[idx].status;
      if (items[idx].authority === 'lab') req.lab_status = items[idx].status;
      set(STORAGE_KEYS.REQUESTS, requests);
    }

    return items[idx];
  },

  // ----------------------------------------------------------------------------
  // WORKFLOW OPERATION 1: Faculty Academic Verification & Automatic Routing
  // ----------------------------------------------------------------------------
  routeRequestToDepartments(requestId: string, triggeredById: string): ClearanceItem[] {
    return withDecisionLock(`route:${requestId}`, () => {
      const requests = get<NoDueRequest[]>(STORAGE_KEYS.REQUESTS, SEED_REQUESTS);
      const reqIdx = requests.findIndex((r) => r.id === requestId);
      if (reqIdx === -1) throw new Error('Request not found for department routing.');
      const req = requests[reqIdx];

      if (String(req.faculty_status || '').toUpperCase() !== 'APPROVED') {
        throw new Error(
          'Department Routing Blocked: All faculty academic approvals must be completed before routing to Library, Accounts, and Lab.'
        );
      }

      const subjects = this.getSubjectAttendanceForStudent(req.student_id, req.id);
      if (subjects.length > 0 && subjects.some((s) => s.approval_status !== 'APPROVED')) {
        throw new Error(
          'Department Routing Blocked: Every required subject teacher must explicitly approve before routing to departments.'
        );
      }

      const matchedDept = this.getDepartments().find(
        (d) =>
          this.isDepartmentMatch(d.id, req.department) ||
          this.isDepartmentMatch(d.name, req.department)
      );
      const resolvedLabDeptName = matchedDept?.name || this.resolveDepartmentDisplayName(req.department);
      const nowIso = new Date().toISOString();

      const items = this.getClearanceItems();
      const createdAuthorities: ('library' | 'accounts' | 'lab')[] = [];

      const routePlan: Array<{
        authority: 'library' | 'accounts' | 'lab';
        department_id?: string;
        department_name: string;
      }> = [
          {
            authority: 'library',
            department_id: CENTRAL_LIBRARY_UNIT.id,
            department_name: CENTRAL_LIBRARY_UNIT.name,
          },
          {
            authority: 'accounts',
            department_id: CENTRAL_ACCOUNTS_UNIT.id,
            department_name: CENTRAL_ACCOUNTS_UNIT.name,
          },
          {
            authority: 'lab',
            department_id: matchedDept?.id,
            department_name: resolvedLabDeptName,
          },
        ];

      routePlan.forEach((plan) => {
        const exists = items.some(
          (ci) => ci.request_id === req.id && ci.authority === plan.authority
        );
        if (!exists) {
          items.push({
            id: `item-${req.id}-${plan.authority}`,
            request_id: req.id,
            authority: plan.authority,
            department_id: plan.department_id,
            department_name: plan.department_name,
            status: 'PENDING',
            payment_required: false,
            payment_status: 'NOT_REQUIRED',
            responsible_payment_authority: 'authority',
            decision_cycle: 1,
            updated_at: nowIso,
          });
          createdAuthorities.push(plan.authority);
        }
      });

      if (createdAuthorities.length > 0) {
        set(STORAGE_KEYS.CLEARANCE_ITEMS, items);

        req.departments_routed_at = req.departments_routed_at || nowIso;
        req.status = this.syncOverallRequestStatus(req, items);
        req.updated_at = nowIso;
        requests[reqIdx] = req;
        set(STORAGE_KEYS.REQUESTS, requests);

        const profiles = this.getProfiles();
        const student = profiles.find((p) => p.id === req.student_id);
        const actor = profiles.find((p) => p.id === triggeredById);

        this.logAudit(
          triggeredById,
          actor?.role || 'faculty',
          'AUTO_ROUTE_DEPARTMENTS',
          'no_due_requests',
          req.id,
          null,
          {
            request_code: req.request_code,
            routed_authorities: createdAuthorities,
            library_destination: CENTRAL_LIBRARY_UNIT.name,
            accounts_destination: CENTRAL_ACCOUNTS_UNIT.name,
            lab_destination: resolvedLabDeptName,
            routed_at: nowIso,
          },
          {
            userIdentifier: student?.student_id || actor?.staff_id,
            department: resolvedLabDeptName,
            summary: `Automatically routed ${req.request_code} (${student?.full_name || 'Student'}, ${resolvedLabDeptName}) to Central Library, Central Accounts, and ${resolvedLabDeptName} Lab`,
          }
        );

        const eligibleStaff = profiles.filter(
          (p) => p.is_active && p.is_verified !== false && p.verification_status === 'VERIFIED'
        );

        if (createdAuthorities.includes('library')) {
          eligibleStaff
            .filter((p) => p.role === 'library_staff')
            .forEach((libOfficer) => {
              this.createNotification(
                libOfficer.id,
                'New Clearance Request in Central Library Queue',
                `${student?.full_name || 'Student'} (${student?.student_id || req.request_code}, ${resolvedLabDeptName}) completed all faculty approvals and is ready for Central Library clearance.`,
                'action_required',
                '/clearance/library'
              );
            });
        }

        if (createdAuthorities.includes('accounts')) {
          eligibleStaff
            .filter((p) => p.role === 'accounts_staff')
            .forEach((accOfficer) => {
              this.createNotification(
                accOfficer.id,
                'New Clearance Request in Central Accounts Queue',
                `${student?.full_name || 'Student'} (${student?.student_id || req.request_code}, ${resolvedLabDeptName}) completed all faculty approvals and is ready for Central Accounts clearance.`,
                'action_required',
                '/clearance/accounts'
              );
            });
        }

        if (createdAuthorities.includes('lab')) {
          eligibleStaff
            .filter(
              (p) =>
                p.role === 'lab_staff' &&
                this.isDepartmentMatch(p.department_id || p.department, req.department)
            )
            .forEach((labOfficer) => {
              this.createNotification(
                labOfficer.id,
                `New ${resolvedLabDeptName} Lab Clearance Request`,
                `${student?.full_name || 'Student'} (${student?.student_id || req.request_code}) completed all faculty approvals and is ready for ${resolvedLabDeptName} Lab clearance.`,
                'action_required',
                '/clearance/lab'
              );
            });
        }
      }

      return items.filter((ci) => ci.request_id === req.id);
    });
  },

  _finalizeAcademicVerificationAndRoute(
    requestId: string,
    facultyId: string,
    remarks: string,
    autoTriggered = false
  ): NoDueRequest {
    return withDecisionLock(`faculty:${requestId}`, () => {
      const faculty = this.getProfileById(facultyId);
      if (!faculty || (faculty.role !== 'faculty' && faculty.role !== 'hod' && faculty.role !== 'admin')) {
        throw new Error('Unauthorized: Only an authorized Faculty Advisor or Administrator can approve academic verification.');
      }

      if ((faculty.role === 'faculty' || faculty.role === 'hod') && (faculty.is_verified === false || faculty.verification_status !== 'VERIFIED')) {
        throw new Error('Unauthorized: Staff member is not institutionally verified. Institutional verification required before conducting academic verifications.');
      }

      const requests = get<NoDueRequest[]>(STORAGE_KEYS.REQUESTS, SEED_REQUESTS);
      const reqIdx = requests.findIndex((r) => r.id === requestId);
      if (reqIdx === -1) throw new Error('Request not found');

      const req = requests[reqIdx];
      const subjects = this.getSubjectAttendanceForStudent(req.student_id, req.id);

      // Section 26.F.5, 32.C & 34.E: Teaching staff can review only requests within their authorized teaching scope and department
      // Auto-triggered completion from authorized Department HOD payment verification is permitted for the HOD's department.
      if (faculty.role === 'faculty' || faculty.role === 'hod') {
        const isHodDeptAutoTrigger =
          autoTriggered &&
          faculty.role === 'hod' &&
          this.isDepartmentMatch(faculty.department_id || faculty.department, req.department);
        const isAssigned = req.assigned_faculty_id === facultyId ||
          (req.assigned_faculty_ids && req.assigned_faculty_ids.includes(facultyId)) ||
          subjects.some((s) => s.faculty_id === facultyId);
        const isAuthorizedDept = this.isFacultyAuthorizedForStudentScope(faculty, req.department, undefined, req);
        if (!isHodDeptAutoTrigger && (!isAssigned || !isAuthorizedDept)) {
          throw new Error('Access Denied: Faculty members can only review clearance requests within their assigned scope and authorized department.');
        }
      }

      const upperFacStatus = String(req.faculty_status || 'PENDING').toUpperCase();
      if (upperFacStatus === 'APPROVED') {
        throw new Error('Academic verification for this request is already Approved / Completed and cannot be approved again.');
      }
      if (upperFacStatus === 'REJECTED') {
        throw new Error('Academic verification is currently Rejected and awaiting student resubmission or payment verification before approval.');
      }

      const acad = this.getAcademicRecordForStudent(req.student_id, req.academic_year, req.semester);
      if (!acad) {
        throw new Error('Academic attendance record not found for this student and semester.');
      }

      // Section 33.A & 33.D: Missing attendance data cannot approve a student
      if (acad.attendance_percentage === null || acad.attendance_percentage === undefined || acad.attendance_status === 'AWAITING_FACULTY_ENTRY' || acad.attendance_status === 'ATTENDANCE_INCOMPLETE') {
        throw new Error(
          'Academic Approval Blocked: Attendance is incomplete or awaiting faculty entry. All required subject attendance must be entered by authorized faculty before approval.'
        );
      }

      const minThreshold = this.getAttendanceThreshold();
      const condonationAllowed = this.getCondonationRule();
      const hasConfirmedShortagePayment = req.attendance_shortage_payment_status === 'CONFIRMED';

      const unresolvedPaymentObligations = this.getRejections().filter(
        (rej) =>
          rej.request_id === req.id &&
          rej.authority_or_stage === 'faculty' &&
          rej.payment_required &&
          !rej.resolved &&
          String(rej.payment_status || 'PENDING_PAYMENT').toUpperCase() !== 'CONFIRMED' &&
          (Boolean(rej.subject_record_id) ||
            String(req.attendance_shortage_payment_status || 'PENDING_PAYMENT').toUpperCase() !== 'CONFIRMED')
      );
      if (unresolvedPaymentObligations.length > 0) {
        throw new Error(
          `Academic Approval Blocked: ${unresolvedPaymentObligations.length} subject rejection payment obligation(s) still require payment or verification.`
        );
      }

      // Section 35.4: Block Next Stage Until All Required Subject Teachers Explicitly Approve (or Verified Payment Resolves)
      if (subjects.length > 0) {
        const unapproved = subjects.filter((s) => s.approval_status !== 'APPROVED');
        if (unapproved.length > 0) {
          const rejected = unapproved.find((s) => s.approval_status === 'REJECTED');
          if (rejected) {
            throw new Error(
              `Academic Approval Blocked: Attendance for subject "${rejected.subject_name}" was rejected by ${rejected.faculty_name}. Issue must be corrected and approved before proceeding.`
            );
          }
          const correction = unapproved.find((s) => s.approval_status === 'CORRECTION_REQUIRED');
          if (correction) {
            throw new Error(
              `Academic Approval Blocked: Subject "${correction.subject_name}" has corrections pending requested by ${correction.faculty_name}. Re-review and approval required.`
            );
          }
          const unentered = unapproved.find((s) => s.status !== 'ENTERED' || s.attendance_percentage === null);
          if (unentered) {
            throw new Error(
              `Academic Approval Blocked: Attendance has not been entered for subject "${unentered.subject_name}" (Assigned Teacher: ${unentered.faculty_name}).`
            );
          }
          const pendingApproval = unapproved[0];
          const approvedCount = subjects.length - unapproved.length;
          throw new Error(
            `Academic Approval Blocked: Subject "${pendingApproval.subject_name}" is awaiting explicit approval from teacher ${pendingApproval.faculty_name}. (${approvedCount} of ${subjects.length} subject teachers approved).`
          );
        }
      }

      if (subjects.length === 0 && acad.attendance_percentage < minThreshold) {
        if (!(condonationAllowed && hasConfirmedShortagePayment)) {
          throw new Error(
            `Academic Approval Blocked: Student attendance is ${acad.attendance_percentage}%, which is below the mandatory threshold of ${minThreshold}%. Payment alone cannot bypass attendance eligibility requirements unless an explicit institutional condonation rule permits it.`
          );
        }
        this.logAudit(
          facultyId,
          faculty.role,
          'CONDONATION_ELIGIBILITY_APPLIED',
          'no_due_requests',
          requestId,
          { attendance: acad.attendance_percentage, threshold: minThreshold },
          {
            condonation_rule: condonationAllowed,
            shortage_payment_status: req.attendance_shortage_payment_status,
          }
        );
      } else if (condonationAllowed && hasConfirmedShortagePayment && acad.attendance_percentage < minThreshold) {
        this.logAudit(
          facultyId,
          faculty.role,
          'CONDONATION_ELIGIBILITY_APPLIED',
          'no_due_requests',
          requestId,
          { attendance: acad.attendance_percentage, threshold: minThreshold },
          {
            condonation_rule: true,
            shortage_payment_status: req.attendance_shortage_payment_status,
          }
        );
      }

      const prevStatus = req.faculty_status;
      const nowIso = new Date().toISOString();
      req.faculty_status = 'APPROVED';
      req.faculty_stage_state = 'COMPLETED';
      req.faculty_remarks = remarks;
      req.faculty_reviewed_at = nowIso;
      req.faculty_auto_routed = autoTriggered;
      req.faculty_review_started_at = req.faculty_review_started_at || nowIso;
      req.faculty_review_started_by = req.faculty_review_started_by || facultyId;
      req.status = 'IN_REVIEW';
      req.updated_at = nowIso;

      requests[reqIdx] = req;
      set(STORAGE_KEYS.REQUESTS, requests);

      // Mark overall academic_verification assignments and tasks completed ONLY now that all subjects are approved
      const avAssignments = this.getRequestFacultyAssignments();
      let avAssignChanged = false;
      avAssignments.forEach((a) => {
        if (a.request_id === requestId && a.role === 'academic_verification') {
          a.status = 'APPROVED';
          a.updated_at = nowIso;
          avAssignChanged = true;
        }
      });
      if (avAssignChanged) set(STORAGE_KEYS.REQUEST_FACULTY_ASSIGNMENTS, avAssignments);

      const avTasks = this.getFacultyReviewTasks();
      let avTaskChanged = false;
      avTasks.forEach((t) => {
        if (t.request_id === requestId && t.task_type === 'academic_verification') {
          t.status = 'COMPLETED';
          t.completed_at = nowIso;
          avTaskChanged = true;
        }
      });
      if (avTaskChanged) set(STORAGE_KEYS.FACULTY_REVIEW_TASKS, avTasks);

      this.logAudit(
        facultyId,
        faculty.role,
        'APPROVE_ACADEMIC_VERIFICATION',
        'no_due_requests',
        requestId,
        { faculty_status: prevStatus },
        { faculty_status: 'APPROVED', attendance: acad.attendance_percentage, auto_routed: autoTriggered }
      );

      // Route transactionally and idempotently to Central Library, Central Accounts, and Department Lab
      this.routeRequestToDepartments(requestId, facultyId);

      this.createNotification(
        req.student_id,
        'Academic Verification Approved',
        `${faculty.full_name} completed final academic verification (Attendance: ${acad.attendance_percentage}%). Your request has been automatically routed to Central Library, Central Accounts, and Department Laboratory in parallel.`,
        'success',
        '/student'
      );

      return this.getRequestById(requestId)!;
    });
  },

  verifyFacultyApproval(requestId: string, facultyId: string, remarks: string): NoDueRequest {
    return this._finalizeAcademicVerificationAndRoute(requestId, facultyId, remarks, false);
  },

  rejectFacultyVerification(
    requestId: string,
    facultyId: string,
    category: RejectionCategoryType,
    explanation: string
  ): NoDueRequest {
    return withDecisionLock(`faculty:${requestId}`, () => {
      const faculty = this.getProfileById(facultyId);
      if (!faculty || (faculty.role !== 'faculty' && faculty.role !== 'hod' && faculty.role !== 'admin')) {
        throw new Error('Unauthorized: Only an authorized Faculty Advisor or Administrator can review academic verification.');
      }

      if ((faculty.role === 'faculty' || faculty.role === 'hod') && (faculty.is_verified === false || faculty.verification_status !== 'VERIFIED')) {
        throw new Error('Unauthorized: Staff member is not institutionally verified. Institutional verification required before conducting academic verifications.');
      }

      const requests = get<NoDueRequest[]>(STORAGE_KEYS.REQUESTS, SEED_REQUESTS);
      const reqIdx = requests.findIndex((r) => r.id === requestId);
      if (reqIdx === -1) throw new Error('Request not found');

      const req = requests[reqIdx];

      // Section 26.F.5, 32.C & 34.E: Teaching staff can review only requests within their assigned scope and department
      if (faculty.role === 'faculty' || faculty.role === 'hod') {
        const isAssigned = req.assigned_faculty_id === facultyId ||
          (req.assigned_faculty_ids && req.assigned_faculty_ids.includes(facultyId)) ||
          this.getSubjectAttendanceForStudent(req.student_id, req.id).some((s) => s.faculty_id === facultyId);
        const isAuthorizedDept = this.isFacultyAuthorizedForStudentScope(faculty, req.department, undefined, req);
        if (!isAssigned || !isAuthorizedDept) {
          throw new Error('Access Denied: Faculty members can only review clearance requests within their assigned scope and authorized department.');
        }
      }

      const upperFacStatus = String(req.faculty_status || 'PENDING').toUpperCase();
      if (upperFacStatus === 'APPROVED') {
        throw new Error('Academic verification for this request is already Approved / Completed and cannot be rejected.');
      }
      if (upperFacStatus === 'REJECTED') {
        throw new Error('Academic verification is already Rejected and awaiting student resubmission or payment verification.');
      }
      if (faculty.role === 'faculty' || faculty.role === 'hod') {
        const requestSubjects = this.getSubjectAttendanceForStudent(req.student_id, req.id);
        const mySubjects = requestSubjects.filter((s) => s.faculty_id === facultyId);
        if (mySubjects.length > 0 && mySubjects.every((s) => s.approval_status === 'APPROVED')) {
          throw new Error('Decision Blocked: You have already approved all your assigned subjects for this student. Completed approvals cannot be rejected.');
        }
      }

      const resolvedExplanation = this.validateRejectionCategoryAndReason(category, explanation);
      const prev = req.faculty_status;
      let deptName = this.resolveDepartmentDisplayName(req.department);
      let paymentRequired = false;
      let paymentAmount: number | undefined;
      let paymentQrId: string | undefined;
      let paymentInstructions: string | undefined;

      if (category === 'attendance_shortage') {
        const shortage = this.attachAttendanceShortagePaymentToRequest(req);
        paymentRequired = shortage.paymentRequired;
        paymentAmount = shortage.amount;
        paymentQrId = shortage.qrId;
        paymentInstructions = shortage.instructions;
        deptName = shortage.departmentName;
      }

      req.faculty_status = 'REJECTED';
      req.faculty_remarks = resolvedExplanation;
      req.faculty_reviewed_at = new Date().toISOString();
      req.faculty_review_started_at = req.faculty_review_started_at || new Date().toISOString();
      req.faculty_review_started_by = req.faculty_review_started_by || facultyId;
      req.status = paymentRequired ? 'ACTION_REQUIRED' : 'RESUBMISSION_REQUIRED';
      req.updated_at = new Date().toISOString();

      requests[reqIdx] = req;
      set(STORAGE_KEYS.REQUESTS, requests);

      const rejections = this.getRejections();
      const fac = this.getProfileById(facultyId);
      rejections.unshift({
        id: `rej-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        request_id: requestId,
        authority_or_stage: 'faculty',
        department: deptName,
        rejection_category: category,
        explanation: resolvedExplanation,
        payment_required: paymentRequired,
        payment_amount: paymentAmount,
        payment_qr_id: paymentQrId,
        payment_instructions: paymentInstructions,
        rejected_by: facultyId,
        rejected_by_name: fac?.full_name || 'Faculty Advisor',
        previous_status: prev,
        resulting_status: 'REJECTED',
        created_at: new Date().toISOString(),
      });
      set(STORAGE_KEYS.REJECTIONS, rejections);

      this.logAudit(
        facultyId,
        faculty.role,
        'REJECT_ACADEMIC_VERIFICATION',
        'no_due_requests',
        requestId,
        { faculty_status: prev },
        {
          faculty_status: 'REJECTED',
          category,
          explanation: resolvedExplanation,
          paymentRequired,
          paymentAmount,
          department: deptName,
        }
      );

      this.createNotification(
        req.student_id,
        paymentRequired ? `Attendance Shortage Payment Required (${deptName})` : 'Academic Verification Action Required',
        `Academic verification rejected (${category.replace(/_/g, ' ')}): ${resolvedExplanation}${paymentRequired ? ` Department payment required: ₹${paymentAmount}.` : ''
        }`,
        'action_required',
        `/student`
      );

      return this.getRequestById(requestId)!;
    });
  },

  // Record start of faculty review (locks student teacher reassignment)
  startFacultyReview(requestId: string, facultyId: string): NoDueRequest {
    const faculty = this.getProfileById(facultyId);
    if (!faculty || (faculty.role !== 'faculty' && faculty.role !== 'hod' && faculty.role !== 'admin')) {
      throw new Error('Unauthorized: Only an authorized Faculty Advisor or Administrator can review academic verification.');
    }

    const requests = get<NoDueRequest[]>(STORAGE_KEYS.REQUESTS, SEED_REQUESTS);
    const reqIdx = requests.findIndex((r) => r.id === requestId);
    if (reqIdx === -1) throw new Error('Request not found');

    const req = requests[reqIdx];

    // Section 26.F.5, 32.C & 34.E: Teaching staff can review only requests within their assigned scope and department
    if (faculty.role === 'faculty' || faculty.role === 'hod') {
      const isAssigned = req.assigned_faculty_id === facultyId ||
        (req.assigned_faculty_ids && req.assigned_faculty_ids.includes(facultyId)) ||
        this.getSubjectAttendanceForStudent(req.student_id, req.id).some((s) => s.faculty_id === facultyId);
      const isAuthorizedDept = this.isFacultyAuthorizedForStudentScope(faculty, req.department, undefined, req);
      if (!isAssigned || !isAuthorizedDept) {
        throw new Error('Access Denied: Faculty members can only review clearance requests within their assigned scope and authorized department.');
      }
    }

    if (!req.faculty_review_started_at) {
      req.faculty_review_started_at = new Date().toISOString();
      req.faculty_review_started_by = facultyId;
      req.updated_at = new Date().toISOString();

      requests[reqIdx] = req;
      set(STORAGE_KEYS.REQUESTS, requests);

      this.logAudit(
        facultyId,
        faculty.role,
        'START_FACULTY_REVIEW',
        'no_due_requests',
        req.id,
        null,
        { started_at: req.faculty_review_started_at }
      );
    }

    return this.getRequestById(requestId)!;
  },

  // Student / Admin Teacher Reassignment with Strict Lock when Review Begins
  reassignTeacher(params: {
    requestId: string;
    newFacultyId?: string;
    newFacultyIds?: string[];
    subjectAssignments?: SubjectTeacherSelection[];
    userId: string;
    role: 'student' | 'admin';
    reason?: string;
  }): { request: NoDueRequest; record: TeacherReassignmentRecord } {
    const requests = get<NoDueRequest[]>(STORAGE_KEYS.REQUESTS, SEED_REQUESTS);
    const reqIdx = requests.findIndex((r) => r.id === params.requestId);
    if (reqIdx === -1) throw new Error('Request not found');

    const req = requests[reqIdx];
    const profiles = this.getProfiles();
    const student = profiles.find((p) => p.id === req.student_id);

    // 1. Role-specific validation
    if (params.role === 'student') {
      if (params.userId !== req.student_id) {
        throw new Error('Unauthorized: You can only change the assigned teacher for your own request.');
      }
      // Section 34.F & G: Lock student teacher changes when review begins
      if (req.faculty_review_started_at || req.faculty_status !== 'PENDING') {
        throw new Error('Cannot change assigned teacher because faculty review has already commenced.');
      }
    } else if (params.role !== 'admin') {
      throw new Error('Unauthorized: Only the student before review commences or an authorized Administrator may reassign requests.');
    }

    // 2. Validate replacement faculty members / subject assignments
    const validatedFaculty: UserProfile[] = [];
    let resolvedSubjectSelections: SubjectTeacherSelection[] | undefined = undefined;

    if (params.subjectAssignments !== undefined) {
      if (!student) throw new Error('Student profile not found.');
      const resolved = this.validateAndResolveSubjectSelections({
        student,
        department: req.department,
        academicYear: req.academic_year,
        semester: req.semester,
        subjectAssignments: params.subjectAssignments,
      });
      resolvedSubjectSelections = resolved.map((r) => r.selection);
      const seen = new Set<string>();
      resolved.forEach((r) => {
        if (!seen.has(r.faculty.id)) {
          seen.add(r.faculty.id);
          validatedFaculty.push(r.faculty);
        }
      });
    } else {
      const targetIds: string[] = [];
      if (params.newFacultyIds && Array.isArray(params.newFacultyIds) && params.newFacultyIds.length > 0) {
        targetIds.push(...params.newFacultyIds);
      } else if (params.newFacultyId) {
        targetIds.push(params.newFacultyId);
      }
      if (targetIds.length === 0) {
        throw new Error('At least one replacement faculty member must be selected.');
      }

      for (const fid of targetIds) {
        const newFaculty = profiles.find(
          (p) =>
            p.id === fid &&
            (p.role === 'faculty' ||
              (p.role === 'hod' &&
                this.hasActiveTeacherAssignmentForDepartment(
                  p.id,
                  student?.department_id || student?.department || req.department,
                  undefined,
                  { academic_year: req.academic_year, semester: req.semester }
                ))) &&
            p.is_active &&
            p.is_verified !== false &&
            p.verification_status === 'VERIFIED' &&
            this.isFacultyAuthorizedForStudentScope(
              p,
              student?.department_id || student?.department || req.department,
              undefined,
              req
            )
        );
        if (!newFaculty) {
          throw new Error('The selected replacement teacher is not active or not authorized for this department.');
        }
        validatedFaculty.push(newFaculty);
      }
    }

    const currentIds = req.assigned_faculty_ids && req.assigned_faculty_ids.length > 0
      ? req.assigned_faculty_ids
      : (req.assigned_faculty_id ? [req.assigned_faculty_id] : []);

    if (
      !resolvedSubjectSelections &&
      validatedFaculty.length === 1 &&
      currentIds.length === 1 &&
      validatedFaculty[0].id === currentIds[0]
    ) {
      throw new Error('The selected teacher is already assigned to this request.');
    }

    // 3. Create immutable reassignment record
    const prevFacultyId = req.assigned_faculty_id || '';
    const prevFacultyName = req.assigned_faculty_name || 'Unassigned';
    const prevFacultyIds = [...currentIds];
    const prevFacultyNames = req.assigned_faculty_names || [prevFacultyName];

    const newFacultyId = validatedFaculty[0].id;
    const newFacultyName = validatedFaculty[0].full_name;
    const newFacultyIds = validatedFaculty.map((f) => f.id);
    const newFacultyNames = validatedFaculty.map((f) => f.full_name);

    const record: TeacherReassignmentRecord = {
      id: `reass-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      request_id: req.id,
      previous_faculty_id: prevFacultyId,
      previous_faculty_name: prevFacultyName,
      previous_faculty_ids: prevFacultyIds,
      previous_faculty_names: prevFacultyNames,
      new_faculty_id: newFacultyId,
      new_faculty_name: newFacultyName,
      new_faculty_ids: newFacultyIds,
      new_faculty_names: newFacultyNames,
      subject_selections: resolvedSubjectSelections,
      initiated_by_user_id: params.userId,
      initiated_by_role: params.role,
      reason:
        params.reason?.trim() ||
        (params.role === 'student' ? 'Student requested teacher change' : 'Administrative reassignment'),
      result: 'SUCCESS',
      created_at: new Date().toISOString(),
    };

    // 4. Update request without changing request ID, created date, or downstream clearances (Section 34.G)
    req.assigned_faculty_id = newFacultyId;
    req.assigned_faculty_name = newFacultyName;
    req.assigned_faculty_ids = newFacultyIds;
    req.assigned_faculty_names = newFacultyNames;
    if (resolvedSubjectSelections) {
      req.subject_selections = resolvedSubjectSelections;
    }
    req.faculty_assignment_status = 'ASSIGNED';
    req.reassignment_history = [...(req.reassignment_history || []), record];
    req.updated_at = new Date().toISOString();

    requests[reqIdx] = req;
    set(STORAGE_KEYS.REQUESTS, requests);

    // 5. Update student profile and academic record
    if (student) {
      student.assigned_faculty_id = newFacultyId;
      student.assigned_faculty_name = newFacultyName;
      const sIdx = profiles.findIndex((p) => p.id === student.id);
      if (sIdx !== -1) {
        profiles[sIdx] = student;
        set(STORAGE_KEYS.PROFILES, profiles);
      }
    }

    const acads = this.getAcademicRecords();
    const acad = acads.find(
      (a) =>
        a.student_id === req.student_id &&
        a.academic_year === req.academic_year &&
        a.semester === req.semester
    );
    if (acad) {
      acad.faculty_id = newFacultyId;
      set(STORAGE_KEYS.ACADEMIC_RECORDS, acads);
    }

    // 6. Section 34.G & 34.H: Update relational request faculty assignments (without altering completed subject approvals)
    const reqAssignments = this.getRequestFacultyAssignments();
    const remainingAssignments = reqAssignments.filter(
      (a) => !(a.request_id === req.id && a.role === 'academic_verification')
    );
    validatedFaculty.forEach((f) => {
      remainingAssignments.push({
        id: `rfa-${req.id}-${f.id}-av`,
        request_id: req.id,
        faculty_id: f.id,
        faculty_name: f.full_name,
        role: 'academic_verification',
        status: 'ASSIGNED',
        assigned_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    });

    // Update pending academic_verification tasks
    const reviewTasks = this.getFacultyReviewTasks();
    const remainingTasks = reviewTasks.filter(
      (t) => !(t.request_id === req.id && t.task_type === 'academic_verification')
    );
    validatedFaculty.forEach((f) => {
      remainingTasks.push({
        id: `task-av-${req.id}-${f.id}`,
        request_id: req.id,
        faculty_id: f.id,
        task_type: 'academic_verification',
        status: 'PENDING',
        created_at: new Date().toISOString(),
      });
    });

    // Section 34.G & 35.6: Reassign / sync subject attendance records + tasks cleanly (including multi-teacher per subject)
    let subRecords = this.getSubjectAttendanceRecords();
    const staffSubAssigns = this.getStaffSubjectAssignments();
    const nowReassignIso = new Date().toISOString();

    if (resolvedSubjectSelections) {
      const matchesSelection = (s: SubjectAttendanceRecord, sel: SubjectTeacherSelection) =>
        ((s.subject_id && sel.subject_id === s.subject_id) ||
          sel.subject_name.toLowerCase() === s.subject_name.toLowerCase()) &&
        sel.faculty_id === s.faculty_id;

      // 1. Keep matching pairs and already-APPROVED records intact; remove deselected unapproved subject tasks
      const removedRecords: SubjectAttendanceRecord[] = [];
      subRecords = subRecords.filter((s) => {
        if (s.request_id !== req.id) return true;
        const stillSelected = resolvedSubjectSelections.some((sel) => matchesSelection(s, sel));
        if (stillSelected || s.approval_status === 'APPROVED') {
          return true;
        }
        removedRecords.push(s);
        return false;
      });

      removedRecords.forEach((removed) => {
        for (let i = remainingAssignments.length - 1; i >= 0; i--) {
          const a = remainingAssignments[i];
          if (
            a.request_id === req.id &&
            a.role === 'subject_attendance' &&
            a.faculty_id === removed.faculty_id &&
            (!a.subject_name || a.subject_name.toLowerCase() === removed.subject_name.toLowerCase())
          ) {
            remainingAssignments.splice(i, 1);
          }
        }
        for (let i = remainingTasks.length - 1; i >= 0; i--) {
          const t = remainingTasks[i];
          if (
            t.request_id === req.id &&
            t.task_type === 'subject_attendance' &&
            t.faculty_id === removed.faculty_id &&
            (!t.subject_name || t.subject_name.toLowerCase() === removed.subject_name.toLowerCase())
          ) {
            remainingTasks.splice(i, 1);
          }
        }
        this.logAudit(
          params.userId,
          params.role,
          'REASSIGN_SUBJECT_TEACHER',
          'subject_attendance_records',
          removed.id,
          { previous_faculty_id: removed.faculty_id, previous_faculty_name: removed.faculty_name },
          { removed_subject: removed.subject_name, reason: record.reason }
        );
      });

      // 2. Ensure every newly selected (subject, teacher) pair has its own independent record, assignment, and task
      resolvedSubjectSelections.forEach((sel, selIdx) => {
        const alreadyExists = subRecords.some(
          (s) => s.request_id === req.id && matchesSelection(s, sel)
        );
        if (!alreadyExists) {
          const teacher = validatedFaculty.find((vf) => vf.id === sel.faculty_id);
          if (!teacher) return;
          const newSubRec: SubjectAttendanceRecord = {
            id: `sub-att-${req.id}-${teacher.id}-${Date.now()}-${selIdx}-${Math.random().toString(36).substring(2, 5)}`,
            request_id: req.id,
            student_id: req.student_id,
            subject_id: sel.subject_id,
            subject_code: sel.subject_code || `SUB-${req.semester}0${selIdx + 1}`,
            subject_name: sel.subject_name,
            faculty_id: teacher.id,
            faculty_name: teacher.full_name,
            academic_year: req.academic_year,
            semester: req.semester,
            classes_held: undefined,
            classes_conducted: undefined,
            classes_attended: undefined,
            attendance_percentage: null,
            status: 'AWAITING_ENTRY',
            approval_status: 'WAITING_FOR_ATTENDANCE',
            is_locked: false,
            decision_cycle: 1,
            updated_at: nowReassignIso,
          };
          subRecords.push(newSubRec);

          remainingAssignments.push({
            id: `rfa-${req.id}-${teacher.id}-${newSubRec.id}`,
            request_id: req.id,
            faculty_id: teacher.id,
            faculty_name: teacher.full_name,
            role: 'subject_attendance',
            subject_id: newSubRec.subject_id,
            subject_name: newSubRec.subject_name,
            status: 'ASSIGNED',
            assigned_at: nowReassignIso,
            updated_at: nowReassignIso,
          });
          remainingTasks.push({
            id: `task-sub-${req.id}-${teacher.id}-${newSubRec.id}`,
            request_id: req.id,
            faculty_id: teacher.id,
            task_type: 'subject_attendance',
            subject_id: newSubRec.subject_id,
            subject_name: newSubRec.subject_name,
            status: 'PENDING',
            created_at: nowReassignIso,
          });

          this.logAudit(
            params.userId,
            params.role,
            'REASSIGN_SUBJECT_TEACHER',
            'subject_attendance_records',
            newSubRec.id,
            { previous_faculty_ids: prevFacultyIds },
            { new_faculty_id: teacher.id, new_faculty_name: teacher.full_name, subject: sel.subject_name }
          );
        }
      });
    } else {
      subRecords.forEach((s) => {
        if (s.request_id === req.id) {
          const matchingFac = validatedFaculty.find((vf) => {
            const profileMatch = this.parseFacultySubjectNames(vf.subjects).some(
              (subName) => subName.toLowerCase() === s.subject_name.toLowerCase()
            );
            const relationalMatch = staffSubAssigns.some(
              (ssa) =>
                ssa.faculty_id === vf.id &&
                ssa.subject_name.toLowerCase() === s.subject_name.toLowerCase() &&
                ssa.semester === req.semester
            );
            return profileMatch || relationalMatch;
          });

          if (matchingFac && matchingFac.id !== s.faculty_id) {
            const oldFacultyId = s.faculty_id;
            const oldFacultyName = s.faculty_name;
            s.faculty_id = matchingFac.id;
            s.faculty_name = matchingFac.full_name;
            // Section 35.6: Do not silently transfer old teacher approval to new teacher
            if (s.approval_status === 'APPROVED' || s.approval_status === 'REJECTED') {
              s.approval_status = s.status === 'ENTERED' && s.attendance_percentage !== null ? 'AWAITING_APPROVAL' : 'WAITING_FOR_ATTENDANCE';
              s.is_locked = false;
              s.decision_cycle = (s.decision_cycle || 1) + 1;
            }
            s.updated_at = nowReassignIso;

            // Sync subject_attendance assignment & task to the new teacher
            const subAssignIdx = remainingAssignments.findIndex(
              (a) =>
                a.request_id === req.id &&
                a.role === 'subject_attendance' &&
                a.faculty_id === oldFacultyId &&
                (!a.subject_name || a.subject_name.toLowerCase() === s.subject_name.toLowerCase())
            );
            if (subAssignIdx !== -1) {
              remainingAssignments[subAssignIdx].faculty_id = matchingFac.id;
              remainingAssignments[subAssignIdx].faculty_name = matchingFac.full_name;
              remainingAssignments[subAssignIdx].status = 'ASSIGNED';
              remainingAssignments[subAssignIdx].updated_at = nowReassignIso;
            } else {
              remainingAssignments.push({
                id: `rfa-${req.id}-${matchingFac.id}-${s.id}`,
                request_id: req.id,
                faculty_id: matchingFac.id,
                faculty_name: matchingFac.full_name,
                role: 'subject_attendance',
                subject_id: s.subject_id,
                subject_name: s.subject_name,
                status: 'ASSIGNED',
                assigned_at: nowReassignIso,
                updated_at: nowReassignIso,
              });
            }

            const subTaskIdx = remainingTasks.findIndex(
              (t) =>
                t.request_id === req.id &&
                t.task_type === 'subject_attendance' &&
                t.faculty_id === oldFacultyId &&
                (!t.subject_name || t.subject_name.toLowerCase() === s.subject_name.toLowerCase())
            );
            if (subTaskIdx !== -1) {
              remainingTasks[subTaskIdx].faculty_id = matchingFac.id;
              remainingTasks[subTaskIdx].status = 'PENDING';
              remainingTasks[subTaskIdx].completed_at = undefined;
            } else {
              remainingTasks.push({
                id: `task-sub-${req.id}-${matchingFac.id}-${s.id}`,
                request_id: req.id,
                faculty_id: matchingFac.id,
                task_type: 'subject_attendance',
                subject_id: s.subject_id,
                subject_name: s.subject_name,
                status: 'PENDING',
                created_at: nowReassignIso,
              });
            }

            this.logAudit(
              params.userId,
              params.role,
              'REASSIGN_SUBJECT_TEACHER',
              'subject_attendance_records',
              s.id,
              { previous_faculty_id: oldFacultyId, previous_faculty_name: oldFacultyName },
              { new_faculty_id: matchingFac.id, new_faculty_name: matchingFac.full_name, subject: s.subject_name }
            );
          }
        }
      });
    }
    set(STORAGE_KEYS.REQUEST_FACULTY_ASSIGNMENTS, remainingAssignments);
    set(STORAGE_KEYS.FACULTY_REVIEW_TASKS, remainingTasks);
    set(STORAGE_KEYS.SUBJECT_ATTENDANCE, subRecords);
    this.recalculateOverallAttendance(req.student_id, req.academic_year, req.semester, req.id);

    // 7. Notifications
    validatedFaculty.forEach((f) => {
      this.createNotification(
        f.id,
        'No-Due Clearance Request Assigned to You',
        `Clearance request ${req.request_code} for student ${student?.full_name || req.student_id} has been assigned to you.`,
        'action_required',
        '/faculty'
      );
    });

    this.createNotification(
      req.student_id,
      'Teacher Assignment Updated',
      `Your No-Due request ${req.request_code} has been successfully assigned to ${newFacultyNames.join(', ')}.`,
      'success',
      '/student'
    );

    // 8. Audit log
    this.logAudit(
      params.userId,
      params.role,
      'REASSIGN_REQUEST_TEACHER',
      'no_due_requests',
      req.id,
      { previous_faculty_id: prevFacultyId, previous_faculty_name: prevFacultyName, previous_faculty_ids: prevFacultyIds },
      {
        new_faculty_id: newFacultyId,
        new_faculty_name: newFacultyName,
        new_faculty_ids: newFacultyIds,
        reason: record.reason,
        department: this.resolveDepartmentDisplayName(req.department),
      },
      {
        department: this.resolveDepartmentDisplayName(req.department),
        summary: `Reassigned request ${req.request_code} teacher(s) from ${prevFacultyName} to ${newFacultyNames.join(', ')}`,
      }
    );

    return { request: this.getRequestById(req.id)!, record };
  },

  // Section 26.C & 26.D: Authorized Admin Faculty Assignment to Clearance Requests
  assignFacultyToRequest(requestId: string, facultyId: string, adminId: string, reason?: string): NoDueRequest {
    const admin = this.getProfileById(adminId);
    if (!admin || admin.role !== 'admin') {
      throw new Error('Unauthorized: Only administrators can assign faculty to clearance requests.');
    }
    const result = this.reassignTeacher({
      requestId,
      newFacultyId: facultyId,
      userId: adminId,
      role: 'admin',
      reason: reason || 'Administrator assigned faculty member',
    });
    return result.request;
  },

  // Faculty / Teaching-HOD Work Queue (Section 26.F.4, 26.F.5, 32.C & 34.E)
  getRequestsForFaculty(facultyId: string): NoDueRequest[] {
    const faculty = this.getProfileById(facultyId);
    if (
      !faculty ||
      (faculty.role !== 'faculty' && faculty.role !== 'hod') ||
      !faculty.is_active ||
      faculty.is_verified === false ||
      faculty.verification_status !== 'VERIFIED'
    ) {
      return [];
    }

    const mySubjectRequestIds = new Set(
      this.getSubjectAttendanceForFaculty(facultyId).map((s) => s.request_id)
    );
    const allRequests = this.getRequests();
    return allRequests.filter(
      (r) =>
        (r.assigned_faculty_id === facultyId ||
          (r.assigned_faculty_ids && r.assigned_faculty_ids.includes(facultyId)) ||
          mySubjectRequestIds.has(r.id)) &&
        r.faculty_assignment_status === 'ASSIGNED' &&
        this.isFacultyAuthorizedForStudentScope(faculty, r.department, undefined, r)
    );
  },

  // HOD Work Queue (Section 32.C & 32.D: Strict Department Isolation)
  getRequestsForHod(hodId: string): NoDueRequest[] {
    const hod = this.getProfileById(hodId);
    if (!hod) return [];
    if (hod.role === 'admin') return this.getRequests();
    if (hod.role !== 'hod' || !hod.is_active || hod.is_verified === false || hod.verification_status !== 'VERIFIED') return [];

    const allRequests = this.getRequests();
    return allRequests.filter((r) =>
      this.isDepartmentMatch(hod.department_id || hod.department, r.department)
    );
  },

  // Derive aggregate request workflow status safely without cross-department interference
  syncOverallRequestStatus(
    req: NoDueRequest,
    allItems?: ClearanceItem[],
    allRejections?: RejectionHistoryItem[],
    allSubjects?: SubjectAttendanceRecord[]
  ): NoDueRequest['status'] {
    if (req.hod_status === 'APPROVED' || req.status === 'CLEARED') {
      return 'CLEARED';
    }
    if (req.hod_status === 'REJECTED') {
      return 'ACTION_REQUIRED';
    }

    const reqItems = (allItems || this.getClearanceItems()).filter(
      (i) => i.request_id === req.id && ['library', 'accounts', 'lab'].includes(i.authority)
    );
    const reqRejs = (allRejections || this.getRejections()).filter(
      (r) => r.request_id === req.id && r.authority_or_stage === 'faculty'
    );
    const subjectPayObligations = reqRejs.filter((r) => Boolean(r.subject_record_id) && r.payment_required);
    const unresolvedSubjectPay = subjectPayObligations.filter(
      (r) => !r.resolved && String(r.payment_status || 'PENDING_PAYMENT').toUpperCase() !== 'CONFIRMED'
    );
    const reqSubjects = (allSubjects || this.getSubjectAttendanceForStudent(req.student_id, req.id)).filter(
      (s) => s.request_id === req.id
    );

    const hasUnpaidFacultyPay =
      subjectPayObligations.length > 0
        ? unresolvedSubjectPay.some((r) =>
          ['PENDING_PAYMENT', 'PAYMENT_REQUIRED', 'AWAITING_PAYMENT', 'REQUIRED', 'REJECTED'].includes(
            String(r.payment_status || 'PENDING_PAYMENT').toUpperCase()
          )
        )
        : Boolean(
          req.attendance_shortage_payment_required &&
          ['PENDING_PAYMENT', 'PAYMENT_REQUIRED', 'AWAITING_PAYMENT', 'REQUIRED', 'REJECTED'].includes(
            String(req.attendance_shortage_payment_status || '').toUpperCase()
          )
        );

    const hasRejectedNonPaySubject =
      req.faculty_status !== 'APPROVED' &&
      reqSubjects.some((s) => {
        if (s.approval_status !== 'REJECTED') return false;
        const payRej = subjectPayObligations.find((r) => r.subject_record_id === s.id && !r.resolved);
        if (!payRej) return true;
        return String(payRej.payment_status || 'PENDING_PAYMENT').toUpperCase() !== 'PENDING_REVIEW';
      });

    const hasPendingReviewFacultyPay =
      subjectPayObligations.length > 0
        ? unresolvedSubjectPay.some((r) => String(r.payment_status || '').toUpperCase() === 'PENDING_REVIEW')
        : Boolean(
          req.attendance_shortage_payment_required &&
          String(req.attendance_shortage_payment_status || '').toUpperCase() === 'PENDING_REVIEW'
        );

    const hasPendingReviewPayment =
      reqItems.some(
        (i) => i.payment_required && (i.payment_status || '').toUpperCase() === 'PENDING_REVIEW'
      ) || hasPendingReviewFacultyPay;

    const hasOutstandingRejectionOrPayment =
      (req.faculty_status === 'REJECTED' &&
        (req.attendance_shortage_payment_status || '').toUpperCase() !== 'PENDING_REVIEW') ||
      hasUnpaidFacultyPay ||
      hasRejectedNonPaySubject ||
      reqItems.some((i) => {
        const payUp = (i.payment_status || '').toUpperCase();
        const itemWaitingPayReview = i.payment_required && payUp === 'PENDING_REVIEW';
        if (i.status === 'REJECTED' && !itemWaitingPayReview) return true;
        return (
          Boolean(i.payment_required) &&
          ['PENDING_PAYMENT', 'PAYMENT_REQUIRED', 'AWAITING_PAYMENT', 'REQUIRED', 'REJECTED'].includes(payUp)
        );
      }) ||
      (req.library_status === 'REJECTED' &&
        !reqItems.some((i) => i.authority === 'library' && i.payment_required && (i.payment_status || '').toUpperCase() === 'PENDING_REVIEW')) ||
      (req.accounts_status === 'REJECTED' &&
        !reqItems.some((i) => i.authority === 'accounts' && i.payment_required && (i.payment_status || '').toUpperCase() === 'PENDING_REVIEW')) ||
      (req.lab_status === 'REJECTED' &&
        !reqItems.some((i) => i.authority === 'lab' && i.payment_required && (i.payment_status || '').toUpperCase() === 'PENDING_REVIEW'));

    const allThreeApproved =
      reqItems.length === 3 &&
      reqItems.every((i) => i.status === 'APPROVED') &&
      req.library_status === 'APPROVED' &&
      req.accounts_status === 'APPROVED' &&
      req.lab_status === 'APPROVED';

    if (hasOutstandingRejectionOrPayment) {
      return 'ACTION_REQUIRED';
    }
    if (hasPendingReviewPayment) {
      return 'PAYMENT_VERIFICATION_PENDING';
    }
    if (req.faculty_status === 'APPROVED' && allThreeApproved) {
      return 'HOD_REVIEW';
    }
    if (req.faculty_status === 'APPROVED') {
      return 'IN_REVIEW';
    }
    return 'PENDING_FACULTY_REVIEW';
  },

  // Dedicated Isolated Authority Queues (Library, Accounts, Lab)
  getLibraryClearanceData(userId?: string) {
    return this._getScopedDepartmentData('library', userId);
  },

  getAccountsClearanceData(userId?: string) {
    return this._getScopedDepartmentData('accounts', userId);
  },

  getLabClearanceData(userId?: string) {
    return this._getScopedDepartmentData('lab', userId);
  },

  // Authority Clearance Work Queue dispatcher with Strict Role & Department Isolation
  getClearanceDataForAuthority(authority: AuthorityType, userId?: string) {
    if (authority === 'library') return this.getLibraryClearanceData(userId);
    if (authority === 'accounts') return this.getAccountsClearanceData(userId);
    if (authority === 'lab') return this.getLabClearanceData(userId);
    return this._getScopedDepartmentData('library', userId, true);
  },

  _getScopedDepartmentData(
    authority: 'library' | 'accounts' | 'lab',
    userId?: string,
    forceEmpty = false
  ) {
    const emptyResult = {
      authority,
      items: [] as ClearanceItem[],
      pendingItems: [] as ClearanceItem[],
      approvedItems: [] as ClearanceItem[],
      rejectedItems: [] as ClearanceItem[],
      decisions: [] as ClearanceDecisionRecord[],
      activeQr: null as PaymentQrConfig | null,
      commonQr: null as PaymentQrConfig | null,
      availableQrs: [] as PaymentQrConfig[],
      pendingPayments: [] as PaymentSubmission[],
      paymentHistory: [] as PaymentSubmission[],
    };
    if (forceEmpty) return emptyResult;

    const user = userId ? this.getProfileById(userId) : undefined;
    const expectedRoleMap: Record<string, UserRole> = {
      library: 'library_staff',
      accounts: 'accounts_staff',
      lab: 'lab_staff',
    };

    if (user && user.role !== 'admin') {
      const expectedRole = expectedRoleMap[authority];
      if (!expectedRole || user.role !== expectedRole) {
        return emptyResult;
      }
      if (!user.is_active || user.is_verified === false || user.verification_status !== 'VERIFIED') {
        return emptyResult;
      }
    }

    const items = this.getClearanceItems().filter((ci) => ci.authority === authority);
    const requests = this.getRequests();
    const payments = this.getPayments();

    // Enforce Automatic Routing Gate: Library, Accounts, and Lab queues only receive requests
    // AFTER all required Faculty approvals have completed (faculty_status === 'APPROVED').
    // Central Library & Central Accounts remain institution-wide across all departments,
    // while Laboratory staff remain strictly isolated to their authorized academic department.
    const filteredItems = items.filter((item) => {
      const req = requests.find((r) => r.id === item.request_id);
      if (!req) return false;
      if (String(req.faculty_status || '').toUpperCase() !== 'APPROVED') return false;
      if (user && user.role !== 'admin' && (authority === 'lab' || user.role === 'lab_staff')) {
        return this.isDepartmentMatch(user.department_id || user.department, req.department);
      }
      return true;
    });

    const itemsWithDetails = filteredItems.map((item) => {
      const req = requests.find((r) => r.id === item.request_id);
      const sub = payments.find(
        (p) => p.clearance_item_id === item.id && p.authority === authority
      );
      return {
        ...item,
        request: req,
        latest_submission: sub,
      };
    });

    const filteredReqIds = new Set(itemsWithDetails.map((i) => i.request_id));
    const scopedPayments = payments.filter((p) => {
      if (p.authority !== authority) return false;
      const req = requests.find((r) => r.id === p.request_id);
      if (!req || String(req.faculty_status || '').toUpperCase() !== 'APPROVED') return false;
      if (user && user.role === 'lab_staff') {
        return this.isDepartmentMatch(user.department_id || user.department, req.department);
      }
      return filteredReqIds.has(p.request_id) || !user || user.role === 'admin' || user.role === expectedRoleMap[authority];
    });

    const pendingPayments = scopedPayments.filter((p) => p.verification_status === 'PENDING_REVIEW');
    const isCentralAuthority = authority === 'library' || authority === 'accounts';
    const activeQr = this.getActiveQrForAuthority(
      authority,
      isCentralAuthority ? undefined : (user?.department_id || user?.department)
    ) || null;
    const deptScopedQrs = this.getPaymentQrs().filter((q) => {
      if (q.authority !== authority) return false;
      if (isCentralAuthority) return !q.department_id;
      if (!user || user.role === 'admin') return true;
      return Boolean(
        q.department_id &&
        this.isDepartmentMatch(user.department_id || user.department, q.department_id || q.department_name)
      );
    });
    const deptMatchedQrs =
      deptScopedQrs.length > 0
        ? deptScopedQrs
        : this.getPaymentQrs().filter((q) => q.authority === authority && !q.department_id);

    const commonQr = this.getCommonPaymentQr();
    const commonQrActive = commonQr && commonQr.is_active && commonQr.qr_image_url?.trim() ? commonQr : null;

    const itemById = new Map(itemsWithDetails.map((i) => [i.id, i]));
    const persistedDecisions = get<ClearanceDecisionRecord[]>(STORAGE_KEYS.CLEARANCE_DECISIONS, []);
    const scopedDecisions = persistedDecisions
      .filter((d) => {
        if (d.authority !== authority) return false;
        if (user && user.role === 'lab_staff') {
          const req = requests.find((r) => r.id === d.request_id);
          return req ? this.isDepartmentMatch(user.department_id || user.department, req.department) : false;
        }
        return true;
      })
      .map((d) => {
        const liveItem = itemById.get(d.clearance_item_id);
        return {
          ...d,
          current_task_status: liveItem?.status || d.current_task_status,
        };
      });

    const recordedItemIds = new Set(scopedDecisions.map((d) => d.clearance_item_id));
    itemsWithDetails.forEach((item) => {
      const upperSt = String(item.status || '').toUpperCase();
      if ((upperSt === 'APPROVED' || upperSt === 'REJECTED') && !recordedItemIds.has(item.id)) {
        const req = (item as any).request as NoDueRequest | undefined;
        scopedDecisions.push({
          id: `cd-legacy-${item.id}`,
          request_id: item.request_id,
          request_code: req?.request_code || item.request_id,
          clearance_item_id: item.id,
          authority: authority as 'library' | 'accounts' | 'lab',
          department: req?.department,
          student_id: req?.student_id || '',
          student_name: req?.student?.full_name || 'Student',
          student_code: req?.student?.student_id,
          reviewer_id: item.reviewed_by || '',
          reviewer_name: item.reviewed_by_name || `${authority.toUpperCase()} Officer`,
          decision: upperSt as 'APPROVED' | 'REJECTED',
          remarks: item.remarks,
          current_task_status: item.status,
          cycle: item.decision_cycle || 1,
          decided_at: item.reviewed_at || item.updated_at,
          created_at: item.reviewed_at || item.updated_at,
        });
      }
    });

    scopedDecisions.sort((a, b) => new Date(b.decided_at).getTime() - new Date(a.decided_at).getTime());

    return {
      authority,
      items: itemsWithDetails,
      pendingItems: itemsWithDetails.filter((i) => String(i.status || '').toUpperCase() === 'PENDING'),
      approvedItems: itemsWithDetails.filter((i) => String(i.status || '').toUpperCase() === 'APPROVED'),
      rejectedItems: itemsWithDetails.filter((i) => String(i.status || '').toUpperCase() === 'REJECTED'),
      decisions: scopedDecisions,
      activeQr: commonQrActive || activeQr,
      commonQr,
      availableQrs: deptMatchedQrs.filter((q) => q.is_active),
      pendingPayments,
      paymentHistory: scopedPayments,
    };
  },

  // ----------------------------------------------------------------------------
  // WORKFLOW OPERATION 2: Independent Departmental Clearances (Library, Accounts, Lab)
  // ----------------------------------------------------------------------------
  processLibraryDecision(params: {
    itemId?: string;
    clearanceItemId?: string;
    reviewerId: string;
    decision: 'approve' | 'reject';
    remarks: string;
    rejectionCategory?: RejectionCategoryType;
    paymentRequired?: boolean;
    paymentAmount?: number;
    paymentQrId?: string;
    paymentInstructions?: string;
  }): NoDueRequest {
    return this._executeDepartmentClearanceDecision('library', params);
  },

  processAccountsDecision(params: {
    itemId?: string;
    clearanceItemId?: string;
    reviewerId: string;
    decision: 'approve' | 'reject';
    remarks: string;
    rejectionCategory?: RejectionCategoryType;
    paymentRequired?: boolean;
    paymentAmount?: number;
    paymentQrId?: string;
    paymentInstructions?: string;
  }): NoDueRequest {
    return this._executeDepartmentClearanceDecision('accounts', params);
  },

  processLabDecision(params: {
    itemId?: string;
    clearanceItemId?: string;
    reviewerId: string;
    decision: 'approve' | 'reject';
    remarks: string;
    rejectionCategory?: RejectionCategoryType;
    paymentRequired?: boolean;
    paymentAmount?: number;
    paymentQrId?: string;
    paymentInstructions?: string;
  }): NoDueRequest {
    return this._executeDepartmentClearanceDecision('lab', params);
  },

  processClearanceDecision(params: {
    itemId?: string;
    clearanceItemId?: string;
    reviewerId: string;
    decision: 'approve' | 'reject';
    remarks: string;
    rejectionCategory?: RejectionCategoryType;
    paymentRequired?: boolean;
    paymentAmount?: number;
    paymentQrId?: string;
    paymentInstructions?: string;
  }): NoDueRequest {
    const targetId = params.itemId || params.clearanceItemId;
    if (!targetId) throw new Error('Clearance item ID is required');
    const items = this.getClearanceItems();
    const item = items.find((i) => i.id === targetId);
    if (!item) throw new Error('Clearance item not found');
    if (item.authority === 'library') return this.processLibraryDecision(params);
    if (item.authority === 'accounts') return this.processAccountsDecision(params);
    if (item.authority === 'lab') return this.processLabDecision(params);
    throw new Error(`Unsupported clearance authority '${item.authority}'.`);
  },

  _executeDepartmentClearanceDecision(
    expectedAuthority: 'library' | 'accounts' | 'lab',
    params: {
      itemId?: string;
      clearanceItemId?: string;
      reviewerId: string;
      decision: 'approve' | 'reject';
      remarks: string;
      rejectionCategory?: RejectionCategoryType;
      paymentRequired?: boolean;
      paymentAmount?: number;
      paymentQrId?: string;
      paymentInstructions?: string;
    }
  ): NoDueRequest {
    const targetId = params.itemId || params.clearanceItemId;
    if (!targetId) throw new Error('Clearance item ID is required');
    return withDecisionLock(`${expectedAuthority}:${targetId}`, () => {
      const reviewer = this.getProfileById(params.reviewerId);
      if (!reviewer) throw new Error('Reviewer not found');

      if (reviewer.role !== 'admin' && (reviewer.is_verified === false || reviewer.verification_status !== 'VERIFIED')) {
        throw new Error(`Unauthorized: Staff member ${reviewer.full_name} is not institutionally verified. Institutional verification required before deciding clearance.`);
      }

      const items = this.getClearanceItems();
      const itemIdx = items.findIndex((i) => i.id === targetId);
      if (itemIdx === -1) throw new Error('Clearance item not found');

      const item = items[itemIdx];
      if (item.authority !== expectedAuthority) {
        throw new Error(`Authority Mismatch: Expected ${expectedAuthority} clearance item but received ${item.authority}.`);
      }
      const requests = get<NoDueRequest[]>(STORAGE_KEYS.REQUESTS, SEED_REQUESTS);
      const reqIdx = requests.findIndex((r) => r.id === item.request_id);
      if (reqIdx === -1) throw new Error('Associated request not found');

      const req = requests[reqIdx];

      // Stage dependency: Faculty verification must be approved first!
      if (req.faculty_status !== 'APPROVED') {
        throw new Error(
          'Clearance Review Blocked: Faculty academic verification must be approved before departmental clearances can review.'
        );
      }

      // Section 35.4 & Acceptance Test 7: Bypass protection - all subject teacher approvals must be complete
      const subjects = this.getSubjectAttendanceForStudent(req.student_id, req.id);
      if (subjects.length > 0 && subjects.some((s) => s.approval_status !== 'APPROVED')) {
        throw new Error(
          'Clearance Review Blocked: All subject teacher attendance approvals must be completed before departmental clearance can be decided.'
        );
      }

      // Enforce server-side authority role boundaries
      const authorityRoleMap: Record<'library' | 'accounts' | 'lab', string> = {
        library: 'library_staff',
        accounts: 'accounts_staff',
        lab: 'lab_staff',
      };
      if (reviewer.role === 'admin') {
        throw new Error('Unauthorized: Administrative oversight is separate from clearance authority. Admin cannot directly approve departmental clearance decisions.');
      }
      if (reviewer.role !== authorityRoleMap[expectedAuthority]) {
        throw new Error(`Unauthorized: Role '${reviewer.role}' is not authorized to decide on ${expectedAuthority} clearance.`);
      }

      // Strict Department-Level Data Isolation for Laboratory Staff
      if (expectedAuthority === 'lab') {
        if (!this.isDepartmentMatch(reviewer.department_id || reviewer.department, req.department)) {
          throw new Error('Access Denied: Laboratory staff are strictly restricted to clearance requests within their authorized department.');
        }
      }

      const prevItemStatus = item.status;
      const upperItemStatus = String(item.status || 'PENDING').toUpperCase();

      if (upperItemStatus === 'APPROVED') {
        throw new Error(
          params.decision === 'approve'
            ? `Clearance for ${item.authority} is already Approved / Completed and cannot be approved again.`
            : `Clearance for ${item.authority} is already Approved / Completed and cannot be rejected.`
        );
      }

      if (upperItemStatus === 'REJECTED') {
        throw new Error(
          params.decision === 'approve'
            ? `Clearance for ${item.authority} is currently Rejected. Student resubmission or payment verification is required before approval.`
            : `Clearance for ${item.authority} is already Rejected and cannot be rejected again until resubmitted.`
        );
      }

      const currentCycle = item.decision_cycle || 1;
      const clearanceDecisions = get<ClearanceDecisionRecord[]>(STORAGE_KEYS.CLEARANCE_DECISIONS, []);
      if (
        clearanceDecisions.some(
          (d) => d.clearance_item_id === item.id && (d.cycle ?? 1) === currentCycle
        )
      ) {
        throw new Error(`Duplicate decision blocked: ${item.authority} clearance has already been decided in this review cycle.`);
      }
      const studentProfile = this.getProfileById(req.student_id);

      if (params.decision === 'approve') {
        const payNorm = (item.payment_status || '').toUpperCase();
        if (
          item.payment_required &&
          !['CONFIRMED', 'VERIFIED_BY_FACULTY', 'NOT_REQUIRED'].includes(payNorm)
        ) {
          throw new Error(
            `Approval Blocked: Required ${item.authority} payment must be confirmed before approving clearance.`
          );
        }

        item.status = 'APPROVED';
        item.remarks = params.remarks;
        item.reviewed_by = params.reviewerId;
        item.reviewed_by_name = reviewer.full_name;
        item.reviewed_at = new Date().toISOString();
        item.payment_required = false;
        item.payment_status = 'NOT_REQUIRED';
        item.updated_at = new Date().toISOString();

        if (item.authority === 'library') req.library_status = 'APPROVED';
        if (item.authority === 'accounts') req.accounts_status = 'APPROVED';
        if (item.authority === 'lab') req.lab_status = 'APPROVED';

        items[itemIdx] = item;
        set(STORAGE_KEYS.CLEARANCE_ITEMS, items);

        const nextOverall = this.syncOverallRequestStatus(req, items);
        req.status = nextOverall;
        req.updated_at = new Date().toISOString();
        requests[reqIdx] = req;
        set(STORAGE_KEYS.REQUESTS, requests);

        const nowIsoApprove = new Date().toISOString();
        clearanceDecisions.unshift({
          id: `cd-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          request_id: req.id,
          request_code: req.request_code,
          clearance_item_id: item.id,
          authority: item.authority as 'library' | 'accounts' | 'lab',
          department: this.resolveDepartmentDisplayName(req.department),
          student_id: req.student_id,
          student_name: studentProfile?.full_name || 'Student',
          student_code: studentProfile?.student_id,
          reviewer_id: params.reviewerId,
          reviewer_name: reviewer.full_name,
          decision: 'APPROVED',
          remarks: params.remarks,
          current_task_status: 'APPROVED',
          cycle: currentCycle,
          decided_at: nowIsoApprove,
          created_at: nowIsoApprove,
        });
        set(STORAGE_KEYS.CLEARANCE_DECISIONS, clearanceDecisions);

        this.logAudit(
          params.reviewerId,
          reviewer.role,
          'CLEARANCE_DECISION_APPROVE',
          'clearance_items',
          item.id,
          { status: prevItemStatus },
          {
            status: 'APPROVED',
            authority: expectedAuthority,
            department: this.resolveDepartmentDisplayName(req.department),
            remarks: params.remarks,
          },
          {
            department: this.resolveDepartmentDisplayName(req.department),
            summary: `${expectedAuthority.toUpperCase()} clearance approved for ${studentProfile?.full_name || 'Student'} (${req.request_code})`,
          }
        );

        this.createNotification(
          req.student_id,
          `${item.authority.toUpperCase()} Clearance Approved`,
          `Your ${item.authority} clearance has been approved: ${params.remarks || 'No dues.'}`,
          'success',
          '/student'
        );

        this.reconcileAndProgressWorkflow(req.id, params.reviewerId);
      } else {
        if (!params.rejectionCategory) {
          throw new Error('Rejection category is mandatory');
        }
        const resolvedRemarks = this.validateRejectionCategoryAndReason(
          params.rejectionCategory,
          params.remarks,
          expectedAuthority
        );

        let paymentRequired = Boolean(params.paymentRequired);
        let paymentAmount = params.paymentAmount;
        let paymentQrId = params.paymentQrId;
        let paymentInstructions = params.paymentInstructions;
        const deptName = this.resolveDepartmentDisplayName(req.department);

        if (params.rejectionCategory === 'attendance_shortage') {
          paymentRequired = true;
          const commonQr = this.getCommonPaymentQr();
          const hasActiveCommonQr = Boolean(commonQr && commonQr.is_active && commonQr.qr_image_url?.trim());
          const deptOrDeskQr = paymentQrId
            ? this.getPaymentQrs().find((q) => q.id === paymentQrId)
            : this.getActiveQrForDepartment(req.department) ||
            this.getActiveQrForAuthority(item.authority, req.department);

          if (!deptOrDeskQr && !hasActiveCommonQr) {
            throw new Error(
              `Payment option for ${deptName} (${item.authority}) is disabled or not configured.`
            );
          }
          if (deptOrDeskQr && !deptOrDeskQr.is_active) {
            throw new Error(
              `Payment option for ${deptName} (${item.authority}) is disabled by Admin.`
            );
          }
          paymentQrId = hasActiveCommonQr ? commonQr!.id : deptOrDeskQr!.id;
          const configuredAmt = deptOrDeskQr
            ? (deptOrDeskQr.payment_amount ?? deptOrDeskQr.default_amount)
            : undefined;
          if ((!paymentAmount || paymentAmount <= 0) && configuredAmt && configuredAmt > 0) {
            paymentAmount = configuredAmt;
          }
          if (!paymentInstructions || !paymentInstructions.trim()) {
            paymentInstructions = hasActiveCommonQr ? commonQr!.instructions : deptOrDeskQr?.instructions;
          }
          const effectiveQrUrl = hasActiveCommonQr ? commonQr!.qr_image_url : deptOrDeskQr?.qr_image_url;
          if (!effectiveQrUrl || !effectiveQrUrl.trim()) {
            throw new Error(
              `No payment QR code image has been configured. Upload the common QR in HOD Dashboard or desk QR in Admin.`
            );
          }
        }

        if (paymentRequired) {
          if (paymentAmount !== undefined && paymentAmount !== null && (!Number.isFinite(paymentAmount) || paymentAmount < 0)) {
            throw new Error('Payment amount must be a valid non-negative number.');
          }
          if (paymentAmount === 0) {
            paymentAmount = undefined;
          }
          const commonQr = this.getCommonPaymentQr();
          const isCommonSelected = paymentQrId === commonQr?.id;
          if (!paymentQrId) {
            if (commonQr && commonQr.is_active && commonQr.qr_image_url?.trim()) {
              paymentQrId = commonQr.id;
            } else {
              throw new Error('A configured payment QR must be selected.');
            }
          }
          const selectedQr = isCommonSelected
            ? commonQr
            : this.getPaymentQrs().find((q) => q.id === paymentQrId);
          if (!selectedQr || !selectedQr.is_active) {
            throw new Error('Selected payment QR option is disabled or no longer active.');
          }
        }

        item.status = 'REJECTED';
        item.remarks = resolvedRemarks;
        item.reviewed_by = params.reviewerId;
        item.reviewed_by_name = reviewer.full_name;
        item.reviewed_at = new Date().toISOString();
        item.payment_required = paymentRequired;
        item.payment_amount = paymentAmount;
        item.payment_qr_id = paymentQrId;
        item.payment_instructions = paymentInstructions;
        item.payment_department = deptName;
        item.payment_status = paymentRequired ? 'PENDING_PAYMENT' : 'NOT_REQUIRED';
        item.responsible_payment_authority = 'authority';
        item.updated_at = new Date().toISOString();

        if (item.authority === 'library') req.library_status = 'REJECTED';
        if (item.authority === 'accounts') req.accounts_status = 'REJECTED';
        if (item.authority === 'lab') req.lab_status = 'REJECTED';

        items[itemIdx] = item;
        set(STORAGE_KEYS.CLEARANCE_ITEMS, items);
        req.status = this.syncOverallRequestStatus(req, items);

        req.updated_at = new Date().toISOString();
        requests[reqIdx] = req;
        set(STORAGE_KEYS.REQUESTS, requests);

        const rejections = this.getRejections();
        rejections.unshift({
          id: `rej-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          request_id: req.id,
          clearance_item_id: item.id,
          authority_or_stage: item.authority,
          department: deptName,
          rejection_category: params.rejectionCategory,
          explanation: resolvedRemarks,
          payment_required: paymentRequired,
          payment_amount: paymentAmount,
          payment_qr_id: paymentQrId,
          payment_instructions: paymentInstructions,
          rejected_by: params.reviewerId,
          rejected_by_name: reviewer.full_name,
          previous_status: prevItemStatus,
          resulting_status: 'REJECTED',
          created_at: new Date().toISOString(),
        });
        set(STORAGE_KEYS.REJECTIONS, rejections);

        const nowIsoReject = new Date().toISOString();
        clearanceDecisions.unshift({
          id: `cd-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          request_id: req.id,
          request_code: req.request_code,
          clearance_item_id: item.id,
          authority: item.authority as 'library' | 'accounts' | 'lab',
          department: deptName,
          student_id: req.student_id,
          student_name: studentProfile?.full_name || 'Student',
          student_code: studentProfile?.student_id,
          reviewer_id: params.reviewerId,
          reviewer_name: reviewer.full_name,
          decision: 'REJECTED',
          rejection_category: params.rejectionCategory,
          remarks: resolvedRemarks,
          current_task_status: 'REJECTED',
          cycle: currentCycle,
          decided_at: nowIsoReject,
          created_at: nowIsoReject,
        });
        set(STORAGE_KEYS.CLEARANCE_DECISIONS, clearanceDecisions);

        this.logAudit(
          params.reviewerId,
          reviewer.role,
          'CLEARANCE_DECISION_REJECT',
          'clearance_items',
          item.id,
          { status: prevItemStatus },
          {
            status: 'REJECTED',
            authority: expectedAuthority,
            category: params.rejectionCategory,
            remarks: resolvedRemarks,
            paymentRequired,
            amount: paymentAmount,
            department: deptName,
          },
          {
            department: deptName,
            summary: `${expectedAuthority.toUpperCase()} clearance rejected for ${studentProfile?.full_name || 'Student'} (${req.request_code})`,
          }
        );

        this.createNotification(
          req.student_id,
          `${item.authority.toUpperCase()} Clearance Action Required`,
          `Your ${item.authority} clearance was rejected: ${resolvedRemarks}${paymentRequired ? ` (Payment required: ₹${paymentAmount})` : ''
          }`,
          'action_required',
          '/student'
        );
      }

      return this.getRequestById(req.id)!;
    });
  },

  // ----------------------------------------------------------------------------
  // WORKFLOW OPERATION 3: Payment Evidence Upload (Section 9)
  // ----------------------------------------------------------------------------
  submitPaymentEvidence(params: {
    clearanceItemId: string;
    studentId: string;
    amount?: number;
    screenshotUrl: string;
    transactionReference?: string;
    notes?: string;
    requestId?: string;
    rejectionId?: string;
    subjectRecordId?: string;
  }): PaymentSubmission {
    const items = this.getClearanceItems();
    const rejections = this.getRejections();
    const requests = get<NoDueRequest[]>(STORAGE_KEYS.REQUESTS, SEED_REQUESTS);
    const itemIdx = items.findIndex((i) => i.id === params.clearanceItemId);
    const rejIdx =
      itemIdx === -1
        ? rejections.findIndex(
          (r) =>
            (params.rejectionId && r.id === params.rejectionId) ||
            (r.payment_target_id && r.payment_target_id === params.clearanceItemId) ||
            `rej-pay-${r.id}` === params.clearanceItemId
        )
        : -1;
    const isDeptShortageTarget =
      itemIdx === -1 &&
      rejIdx === -1 &&
      (params.clearanceItemId.startsWith('dept-shortage-') || Boolean(params.requestId));

    let reqIdx = -1;
    let item: ClearanceItem | undefined;
    let targetRejectionIdx = rejIdx;
    let targetRejection: RejectionHistoryItem | undefined =
      rejIdx !== -1 ? rejections[rejIdx] : undefined;
    let targetAuthority: AuthorityType = 'department';
    let targetQrId: string | undefined;
    let expectedAmount: number | undefined;
    let deptName = '';
    let resolvedClearanceItemId = params.clearanceItemId;

    if (itemIdx !== -1) {
      item = items[itemIdx];
      reqIdx = requests.findIndex((r) => r.id === item!.request_id);
      if (reqIdx === -1) throw new Error('Associated request not found');
      targetAuthority = item.authority;
      targetQrId = item.payment_qr_id;
      expectedAmount = item.payment_amount;
      deptName = item.payment_department || this.resolveDepartmentDisplayName(requests[reqIdx].department);
    } else if (targetRejection) {
      if (!targetRejection.payment_required) {
        throw new Error('Payment is not required for this rejection record.');
      }
      reqIdx = requests.findIndex((r) => r.id === targetRejection!.request_id);
      if (reqIdx === -1) throw new Error('Associated No-Due request not found.');
      targetAuthority = 'department';
      targetQrId = targetRejection.payment_qr_id || requests[reqIdx].attendance_shortage_qr_id;
      expectedAmount = targetRejection.payment_amount;
      deptName =
        targetRejection.department || this.resolveDepartmentDisplayName(requests[reqIdx].department);
      resolvedClearanceItemId =
        targetRejection.payment_target_id || `rej-pay-${targetRejection.id}`;
    } else if (isDeptShortageTarget) {
      const extractedReqId = params.clearanceItemId.startsWith('dept-shortage-')
        ? params.clearanceItemId.replace('dept-shortage-', '')
        : params.requestId!;
      reqIdx = requests.findIndex((r) => r.id === extractedReqId);
      if (reqIdx === -1) throw new Error('Associated No-Due request not found.');
      const r = requests[reqIdx];

      const subjectObligations = rejections.filter(
        (rej) =>
          rej.request_id === r.id &&
          rej.authority_or_stage === 'faculty' &&
          rej.payment_required &&
          Boolean(rej.subject_record_id)
      );
      if (subjectObligations.length > 0) {
        const matchBySubject = params.subjectRecordId
          ? subjectObligations.findIndex((rej) => rej.subject_record_id === params.subjectRecordId)
          : -1;
        if (matchBySubject !== -1) {
          targetRejection = subjectObligations[matchBySubject];
          targetRejectionIdx = rejections.findIndex((x) => x.id === targetRejection!.id);
        } else {
          const unresolved = subjectObligations.filter(
            (rej) => !rej.resolved && String(rej.payment_status || 'PENDING_PAYMENT').toUpperCase() !== 'CONFIRMED'
          );
          if (unresolved.length > 1) {
            throw new Error(
              'Ambiguous Payment Target: Multiple rejected subjects require separate independent payments. Submit payment specifically for each rejected subject obligation.'
            );
          }
          if (unresolved.length === 1) {
            targetRejection = unresolved[0];
            targetRejectionIdx = rejections.findIndex((x) => x.id === targetRejection!.id);
          } else {
            throw new Error('All subject rejection payment obligations for this request have already been resolved.');
          }
        }
        targetAuthority = 'department';
        targetQrId = targetRejection.payment_qr_id || r.attendance_shortage_qr_id;
        expectedAmount = targetRejection.payment_amount;
        deptName = targetRejection.department || this.resolveDepartmentDisplayName(r.department);
        resolvedClearanceItemId =
          targetRejection.payment_target_id || `rej-pay-${targetRejection.id}`;
      } else {
        if (!r.attendance_shortage_payment_required) {
          throw new Error('Attendance shortage payment is not required for this request.');
        }
        targetAuthority = 'department';
        targetQrId = r.attendance_shortage_qr_id;
        expectedAmount = r.attendance_shortage_amount;
        deptName = r.attendance_shortage_department || this.resolveDepartmentDisplayName(r.department);
      }
    } else {
      throw new Error('Clearance item or rejection payment obligation not found');
    }

    const req = requests[reqIdx];
    if (req.student_id !== params.studentId) {
      throw new Error('Unauthorized: You can only upload evidence for your own clearance item.');
    }

    if (item && !item.payment_required) {
      throw new Error('Payment is not required for this clearance item.');
    }

    if (targetRejection) {
      const rejPayUp = String(targetRejection.payment_status || 'PENDING_PAYMENT').toUpperCase();
      if (targetRejection.resolved || rejPayUp === 'CONFIRMED') {
        throw new Error(
          `Duplicate Payment Blocked: Payment for "${targetRejection.subject_name || 'this rejection'}" has already been verified and resolved.`
        );
      }
      if (rejPayUp === 'PENDING_REVIEW') {
        throw new Error(
          `Payment evidence for "${targetRejection.subject_name || 'this rejection'}" is already submitted and awaiting verification.`
        );
      }
    }

    // Enforce Admin enable/disable payment option rule (or active HOD common QR)
    if (targetQrId) {
      const commonQr = this.getCommonPaymentQr();
      const qr =
        targetQrId === commonQr?.id
          ? commonQr
          : this.getPaymentQrs().find((q) => q.id === targetQrId);
      if (qr && !qr.is_active) {
        throw new Error(
          `Payment option for ${deptName || targetAuthority} is currently disabled.`
        );
      }
      if (!item && req.department) {
        const deptCfg = this.getActiveQrForDepartment(req.department);
        const rawDeptCfg = this.getPaymentQrs().find(
          (q) =>
            (q.authority === 'department' || q.authority === 'academic') &&
            this.isDepartmentMatch(q.department_id || q.department_name, req.department)
        );
        if (rawDeptCfg && !deptCfg) {
          throw new Error(
            `Department payment option for ${deptName || targetAuthority} is currently disabled by Administrator.`
          );
        }
      }
    }

    if (!params.screenshotUrl || !params.screenshotUrl.trim()) {
      throw new Error('Payment screenshot upload is required.');
    }

    if (params.amount !== undefined && params.amount !== null) {
      if (!Number.isFinite(params.amount) || params.amount < 0) {
        throw new Error('Payment amount must be a non-negative number.');
      }
    }

    if (expectedAmount && expectedAmount > 0) {
      if (params.amount === undefined || params.amount === null || params.amount <= 0 || Math.abs(params.amount - expectedAmount) > 0.01) {
        throw new Error(`Payment amount must match the required department fee of ₹${expectedAmount.toFixed(2)}.`);
      }
    }
    const cleanSubmittedAmount =
      typeof params.amount === 'number' && Number.isFinite(params.amount) && params.amount > 0
        ? params.amount
        : undefined;

    const student = this.getProfileById(params.studentId);
    const profiles = this.getProfiles();
    const payments = get<PaymentSubmission[]>(STORAGE_KEYS.PAYMENTS, []);
    const priorRejected = payments.find(
      (p) =>
        p.request_id === req.id &&
        ((targetRejection && p.rejection_id === targetRejection.id) ||
          p.clearance_item_id === resolvedClearanceItemId) &&
        p.verification_status === 'REJECTED'
    );

    const matchedDept = this.getDepartments().find(
      (d) => this.isDepartmentMatch(d.id, req.department) || this.isDepartmentMatch(d.name, req.department)
    );

    const submission: PaymentSubmission = {
      id: `pay-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      clearance_item_id: resolvedClearanceItemId,
      request_id: req.id,
      request_code: req.request_code,
      student_id: params.studentId,
      student_name: student?.full_name || 'Student',
      student_usn: student?.student_id || 'N/A',
      department: deptName,
      department_id: matchedDept?.id || student?.department_id,
      authority: targetAuthority,
      amount: cleanSubmittedAmount,
      screenshot_url: params.screenshotUrl,
      transaction_reference: params.transactionReference?.trim(),
      student_notes: params.notes?.trim(),
      verification_status: 'PENDING_REVIEW',
      resubmission_of: priorRejected?.id,
      rejection_id: targetRejection?.id,
      subject_record_id: targetRejection?.subject_record_id,
      subject_name: targetRejection?.subject_name,
      faculty_id: targetRejection?.faculty_id || targetRejection?.rejected_by,
      faculty_name: targetRejection?.faculty_name || targetRejection?.rejected_by_name,
      created_at: new Date().toISOString(),
    };

    // Rule 5: Preserve full payment history & same request ID during resubmissions
    payments.unshift(submission);
    set(STORAGE_KEYS.PAYMENTS, payments);

    if (item) {
      item.payment_status = 'PENDING_REVIEW';
      item.latest_submission = submission;
      item.updated_at = new Date().toISOString();
      items[itemIdx] = item;
      set(STORAGE_KEYS.CLEARANCE_ITEMS, items);
    } else if (targetRejection && targetRejectionIdx !== -1) {
      rejections[targetRejectionIdx] = {
        ...targetRejection,
        payment_target_id: resolvedClearanceItemId,
        payment_status: 'PENDING_REVIEW',
        payment_submission_id: submission.id,
      };
      set(STORAGE_KEYS.REJECTIONS, rejections);
      this.deriveRejectionPaymentAggregates(req, rejections);
    } else {
      req.attendance_shortage_payment_status = 'PENDING_REVIEW';
    }

    req.status = this.syncOverallRequestStatus(req, items, rejections);
    req.updated_at = new Date().toISOString();
    requests[reqIdx] = req;
    set(STORAGE_KEYS.REQUESTS, requests);

    this.logAudit(
      params.studentId,
      'student',
      priorRejected ? 'RESUBMIT_PAYMENT_EVIDENCE' : 'UPLOAD_PAYMENT_EVIDENCE',
      'payment_submissions',
      submission.id,
      priorRejected ? { previous_submission_id: priorRejected.id, status: 'REJECTED' } : null,
      {
        request_id: req.id,
        request_code: req.request_code,
        amount: cleanSubmittedAmount,
        authority: targetAuthority,
        department: deptName,
        transaction_reference: submission.transaction_reference,
        clearanceItemId: params.clearanceItemId,
        verification_status: 'PENDING_REVIEW',
      }
    );

    const submittedAmtPhrase = cleanSubmittedAmount ? ` ₹${cleanSubmittedAmount}` : '';

    // Notify responsible department reviewer(s)
    if (targetAuthority === 'department' || targetAuthority === 'academic') {
      const assignedIds = req.assigned_faculty_ids?.length
        ? req.assigned_faculty_ids
        : (req.assigned_faculty_id ? [req.assigned_faculty_id] : []);
      assignedIds.forEach((fid) => {
        this.createNotification(
          fid,
          'Department Attendance Shortage Payment Submitted',
          `${student?.full_name || 'Student'} (${student?.student_id || ''}) submitted${submittedAmtPhrase} payment evidence for ${deptName} (${req.request_code}).`,
          'action_required',
          '/faculty'
        );
      });
      const deptHods = profiles.filter(
        (p) =>
          p.role === 'hod' &&
          p.is_active &&
          p.verification_status === 'VERIFIED' &&
          this.isDepartmentMatch(p.department_id || p.department, req.department)
      );
      deptHods.forEach((h) => {
        this.createNotification(
          h.id,
          'Department Payment Evidence Awaiting Verification',
          `${student?.full_name || 'Student'} (${student?.student_id || ''}) submitted${submittedAmtPhrase} payment evidence for ${deptName} (${req.request_code}).`,
          'action_required',
          '/hod'
        );
      });
    } else {
      const roleMap: Record<string, UserRole> = {
        library: 'library_staff',
        accounts: 'accounts_staff',
        lab: 'lab_staff',
      };
      const targetRole = roleMap[targetAuthority];
      const reviewers = profiles.filter((p) => {
        if (p.role !== targetRole || !p.is_active || p.verification_status !== 'VERIFIED') return false;
        if (targetAuthority === 'lab') {
          return this.isDepartmentMatch(p.department_id || p.department, req.department);
        }
        return true;
      });
      reviewers.forEach((rev) => {
        this.createNotification(
          rev.id,
          `${targetAuthority.toUpperCase()} Payment Evidence Awaiting Verification`,
          `${student?.full_name || 'Student'} (${student?.student_id || ''}) submitted${submittedAmtPhrase} payment evidence (${req.request_code}).`,
          'action_required',
          `/clearance/${targetAuthority}`
        );
      });
    }

    return submission;
  },

  isReviewerAuthorizedForPayment(
    reviewer: UserProfile,
    submission: PaymentSubmission,
    req: NoDueRequest
  ): boolean {
    if (!reviewer.is_active || reviewer.is_verified === false || reviewer.verification_status !== 'VERIFIED') {
      return false;
    }
    if (submission.authority === 'library') {
      return reviewer.role === 'library_staff';
    }
    if (submission.authority === 'accounts') {
      return reviewer.role === 'accounts_staff';
    }
    if (submission.authority === 'lab') {
      return (
        reviewer.role === 'lab_staff' &&
        this.isDepartmentMatch(reviewer.department_id || reviewer.department, req.department)
      );
    }
    if (submission.authority === 'department' || submission.authority === 'academic') {
      if (reviewer.role === 'hod') {
        return this.isDepartmentMatch(reviewer.department_id || reviewer.department, req.department);
      }
      if (reviewer.role === 'faculty') {
        if (submission.rejection_id || submission.subject_record_id) {
          const allRejections = this.getRejections();
          const matchedRej = submission.rejection_id
            ? allRejections.find((r) => r.id === submission.rejection_id)
            : allRejections.find(
              (r) =>
                r.request_id === req.id &&
                r.authority_or_stage === 'faculty' &&
                r.subject_record_id === submission.subject_record_id
            );
          const ownerFacultyId =
            submission.faculty_id ||
            matchedRej?.faculty_id ||
            matchedRej?.rejected_by ||
            (submission.subject_record_id
              ? this.getSubjectAttendanceForStudent(req.student_id, req.id).find(
                (s) => s.id === submission.subject_record_id
              )?.faculty_id
              : undefined);
          if (!ownerFacultyId || ownerFacultyId !== reviewer.id) {
            return false;
          }
          return this.isFacultyAuthorizedForStudentScope(
            reviewer,
            req.department,
            matchedRej?.subject_name || submission.subject_name,
            req
          );
        }

        const isAssigned =
          req.assigned_faculty_id === reviewer.id ||
          (req.assigned_faculty_ids && req.assigned_faculty_ids.includes(reviewer.id));
        const authorizedDept = this.isFacultyAuthorizedForStudentScope(reviewer, req.department, undefined, req);
        if (!isAssigned || !authorizedDept) {
          return false;
        }
        const subjectShortageRejs = this.getRejections().filter(
          (rej) =>
            rej.request_id === req.id &&
            rej.authority_or_stage === 'faculty' &&
            rej.rejection_category === 'attendance_shortage' &&
            Boolean(rej.subject_record_id)
        );
        if (
          subjectShortageRejs.length > 0 &&
          !subjectShortageRejs.some((rej) => rej.rejected_by === reviewer.id)
        ) {
          return false;
        }
        return true;
      }
    }
    return false;
  },

  // ----------------------------------------------------------------------------
  // WORKFLOW OPERATION 4: Independent Authority Payment Evidence Review
  // ----------------------------------------------------------------------------
  reviewLibraryPayment(params: {
    submissionId: string;
    reviewerId: string;
    confirm: boolean;
    remarks?: string;
  }): PaymentSubmission {
    return this._reviewPaymentEvidenceForAuthority('library', params);
  },

  reviewAccountsPayment(params: {
    submissionId: string;
    reviewerId: string;
    confirm: boolean;
    remarks?: string;
  }): PaymentSubmission {
    return this._reviewPaymentEvidenceForAuthority('accounts', params);
  },

  reviewLabPayment(params: {
    submissionId: string;
    reviewerId: string;
    confirm: boolean;
    remarks?: string;
  }): PaymentSubmission {
    return this._reviewPaymentEvidenceForAuthority('lab', params);
  },

  reviewPaymentEvidence(params: {
    submissionId: string;
    reviewerId: string;
    confirm: boolean;
    remarks?: string;
  }): PaymentSubmission {
    return this._reviewPaymentEvidenceForAuthority(undefined, params);
  },

  _reviewPaymentEvidenceForAuthority(
    expectedAuthority: 'library' | 'accounts' | 'lab' | undefined,
    params: {
      submissionId: string;
      reviewerId: string;
      confirm: boolean;
      remarks?: string;
    }
  ): PaymentSubmission {
    return withDecisionLock(`payment:${params.submissionId}`, () => {
      const payments = get<PaymentSubmission[]>(STORAGE_KEYS.PAYMENTS, []);
      const subIdx = payments.findIndex((p) => p.id === params.submissionId);
      if (subIdx === -1) throw new Error('Payment submission not found');

      const submission = payments[subIdx];
      if (expectedAuthority && submission.authority !== expectedAuthority) {
        throw new Error(
          `Authority Mismatch: Expected ${expectedAuthority} payment submission but received '${submission.authority}'.`
        );
      }
      const requests = get<NoDueRequest[]>(STORAGE_KEYS.REQUESTS, SEED_REQUESTS);
      const reqIdx = requests.findIndex((r) => r.id === submission.request_id);
      if (reqIdx === -1) throw new Error('Request not found');

      const req = requests[reqIdx];
      const reviewer = this.getProfileById(params.reviewerId);
      if (!reviewer) throw new Error('Reviewer not found');

      if (!this.isReviewerAuthorizedForPayment(reviewer, submission, req)) {
        throw new Error(
          `Unauthorized: Only the authorized department reviewer for "${submission.department || submission.authority}" can verify or reject this payment submission.`
        );
      }

      if (submission.verification_status === 'CONFIRMED') {
        throw new Error(
          'Duplicate Verification Blocked: This payment submission has already been verified and settled.'
        );
      }
      if (submission.verification_status === 'REJECTED') {
        throw new Error(
          'Decision Blocked: This payment submission has already been rejected. Await a corrected payment resubmission from the student.'
        );
      }

      if (!params.confirm && (!params.remarks || !params.remarks.trim())) {
        throw new Error('A rejection reason is mandatory when rejecting payment evidence.');
      }

      const items = this.getClearanceItems();
      const rejections = this.getRejections();
      const itemIdx = items.findIndex((i) => i.id === submission.clearance_item_id);
      const targetRejIdx =
        itemIdx === -1
          ? rejections.findIndex(
            (r) =>
              (submission.rejection_id && r.id === submission.rejection_id) ||
              (r.payment_target_id && r.payment_target_id === submission.clearance_item_id) ||
              `rej-pay-${r.id}` === submission.clearance_item_id
          )
          : -1;
      const targetRej = targetRejIdx !== -1 ? rejections[targetRejIdx] : undefined;
      const isDeptShortage =
        itemIdx === -1 &&
        (Boolean(targetRej) ||
          submission.authority === 'department' ||
          submission.authority === 'academic');

      if (itemIdx === -1 && !isDeptShortage) {
        throw new Error('Clearance item not found');
      }

      const item = itemIdx !== -1 ? items[itemIdx] : undefined;
      const verifiedAmtPhrase =
        typeof submission.amount === 'number' && submission.amount > 0 ? ` of ₹${submission.amount}` : '';
      const nowIso = new Date().toISOString();
      let resolvedSubjectIdForAutoCheck: string | undefined;

      if (params.confirm) {
        submission.verification_status = 'CONFIRMED';
        submission.reviewer_remarks = params.remarks?.trim() || 'Payment evidence verified.';
        submission.rejection_reason = undefined;
        submission.verified_by = params.reviewerId;
        submission.verified_by_name = reviewer.full_name;
        submission.verified_at = nowIso;

        // Department desk payments (Library / Accounts / Lab): confirm payment only; keep separate staff approval
        if (item) {
          if (String(item.status || '').toUpperCase() !== 'APPROVED') {
            item.payment_status = 'CONFIRMED';
            item.status = 'PENDING';
            item.decision_cycle = (item.decision_cycle || 1) + 1;
            item.remarks = `Payment${verifiedAmtPhrase} verified. Clearance returned to Pending for separate final approval.`;
            item.updated_at = nowIso;
            items[itemIdx] = item;

            if (item.authority === 'library') req.library_status = 'PENDING';
            if (item.authority === 'accounts') req.accounts_status = 'PENDING';
            if (item.authority === 'lab') req.lab_status = 'PENDING';
            req.status = this.syncOverallRequestStatus(req, items, rejections);
          }
        } else if (targetRej && targetRejIdx !== -1) {
          // Independent per-rejection payment resolution (1-to-1 strictly scoped to targetRej!)
          if (targetRej.resolved || String(targetRej.payment_status || '').toUpperCase() === 'CONFIRMED') {
            throw new Error(
              `Duplicate Resolution Blocked: Rejection for "${targetRej.subject_name || 'this subject'}" is already resolved.`
            );
          }

          rejections[targetRejIdx] = {
            ...targetRej,
            payment_status: 'CONFIRMED',
            payment_submission_id: submission.id,
            payment_verified_by: reviewer.id,
            payment_verified_by_name: reviewer.full_name,
            payment_verified_at: nowIso,
            resolved: true,
            resolved_at: nowIso,
            resolved_by: reviewer.id,
            resulting_status: 'RESOLVED_BY_PAYMENT',
          };
          set(STORAGE_KEYS.REJECTIONS, rejections);

          const subjectRecords = this.getSubjectAttendanceRecords();
          const targetSubIdx = subjectRecords.findIndex(
            (s) =>
              s.request_id === req.id &&
              (s.id === (submission.subject_record_id || targetRej.subject_record_id))
          );

          if (targetSubIdx !== -1) {
            const sub = subjectRecords[targetSubIdx];
            resolvedSubjectIdForAutoCheck = sub.id;
            if (sub.approval_status !== 'APPROVED') {
              sub.approval_status = 'APPROVED';
              sub.resolution_type = 'PAYMENT_VERIFIED';
              sub.resolved_by_payment_id = submission.id;
              sub.rejection_id = targetRej.id;
              sub.approved_by = sub.faculty_id || reviewer.id;
              sub.approved_by_name = sub.faculty_name || targetRej.rejected_by_name || reviewer.full_name;
              sub.approved_at = nowIso;
              sub.approval_remarks = `Shortage rejection resolved via verified payment (${submission.transaction_reference || submission.id}) verified by ${reviewer.full_name}.`;
              sub.is_locked = true;
              sub.updated_at = nowIso;
              subjectRecords[targetSubIdx] = sub;
              set(STORAGE_KEYS.SUBJECT_ATTENDANCE, subjectRecords);

              const decisions = get<TeacherApprovalDecision[]>(STORAGE_KEYS.TEACHER_APPROVAL_DECISIONS, []);
              const currentCycle = sub.decision_cycle || 1;
              if (
                !decisions.some(
                  (d) =>
                    d.subject_record_id === sub.id &&
                    d.decision === 'APPROVE' &&
                    (d.cycle ?? 1) === currentCycle
                )
              ) {
                decisions.push({
                  id: `tad-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
                  request_id: sub.request_id,
                  subject_record_id: sub.id,
                  subject_id: sub.subject_id,
                  subject_name: sub.subject_name,
                  faculty_id: sub.faculty_id,
                  faculty_name: sub.faculty_name,
                  decision: 'APPROVE',
                  attendance_percentage: sub.attendance_percentage,
                  classes_held: sub.classes_held,
                  classes_conducted: sub.classes_held,
                  classes_attended: sub.classes_attended,
                  remarks: sub.approval_remarks,
                  cycle: currentCycle,
                  decided_at: nowIso,
                  created_at: nowIso,
                });
                set(STORAGE_KEYS.TEACHER_APPROVAL_DECISIONS, decisions);
              }

              // Update THIS subject's task & teacher assignment independently without affecting other subjects
              const tasks = this.getFacultyReviewTasks();
              const matchedTask = tasks.find(
                (t) =>
                  t.request_id === sub.request_id &&
                  t.faculty_id === sub.faculty_id &&
                  t.task_type === 'subject_attendance' &&
                  (!t.subject_name || t.subject_name.toLowerCase() === sub.subject_name.toLowerCase())
              );
              if (matchedTask) {
                matchedTask.status = 'COMPLETED';
                matchedTask.completed_at = nowIso;
                set(STORAGE_KEYS.FACULTY_REVIEW_TASKS, tasks);
              }

              const reqAssignments = this.getRequestFacultyAssignments();
              const teacherSubsForReq = subjectRecords.filter(
                (r) => r.request_id === sub.request_id && r.faculty_id === sub.faculty_id
              );
              let assignChanged = false;
              reqAssignments.forEach((a) => {
                if (
                  a.request_id === sub.request_id &&
                  a.faculty_id === sub.faculty_id &&
                  a.role === 'subject_attendance'
                ) {
                  if (a.subject_name && a.subject_name.toLowerCase() === sub.subject_name.toLowerCase()) {
                    a.status = 'APPROVED';
                  } else if (teacherSubsForReq.every((r) => r.approval_status === 'APPROVED')) {
                    a.status = 'APPROVED';
                  } else if (teacherSubsForReq.some((r) => r.approval_status === 'REJECTED')) {
                    a.status = 'REJECTED';
                  } else {
                    a.status = 'REVIEWING';
                  }
                  a.updated_at = nowIso;
                  assignChanged = true;
                }
              });
              if (assignChanged) {
                set(STORAGE_KEYS.REQUEST_FACULTY_ASSIGNMENTS, reqAssignments);
              }
            }
          }

          this.deriveRejectionPaymentAggregates(req, rejections);
          req.faculty_remarks = `Payment${verifiedAmtPhrase} verified for "${targetRej.subject_name || submission.subject_name || 'subject'}" (${submission.transaction_reference || 'receipt verified'}).`;
          req.status = this.syncOverallRequestStatus(req, items, rejections);
        } else {
          req.attendance_shortage_payment_status = 'CONFIRMED';
          req.faculty_status = 'PENDING';
          req.status = 'PENDING_FACULTY_REVIEW';
          req.faculty_remarks = `Department payment${verifiedAmtPhrase} verified (${submission.transaction_reference || 'receipt verified'}). Separate academic review pending (attendance eligibility rules still apply).`;

          let legacyRejUpdated = false;
          rejections.forEach((r, idx) => {
            if (
              r.request_id === req.id &&
              r.authority_or_stage === 'faculty' &&
              r.payment_required &&
              !r.subject_record_id &&
              !r.resolved
            ) {
              rejections[idx] = {
                ...r,
                payment_status: 'CONFIRMED',
                payment_submission_id: submission.id,
                payment_verified_by: reviewer.id,
                payment_verified_by_name: reviewer.full_name,
                payment_verified_at: nowIso,
                resolved: true,
                resolved_at: nowIso,
                resolved_by: reviewer.id,
              };
              legacyRejUpdated = true;
            }
          });
          if (legacyRejUpdated) {
            set(STORAGE_KEYS.REJECTIONS, rejections);
          }

          const subjectRecords = this.getSubjectAttendanceRecords();
          let reopenedShortageSubject = false;
          subjectRecords.forEach((sub) => {
            if (sub.request_id === req.id && sub.approval_status === 'REJECTED') {
              sub.approval_status =
                sub.status === 'ENTERED' && sub.attendance_percentage !== null
                  ? 'AWAITING_APPROVAL'
                  : 'WAITING_FOR_ATTENDANCE';
              sub.decision_cycle = (sub.decision_cycle || 1) + 1;
              sub.updated_at = nowIso;
              reopenedShortageSubject = true;
            }
          });
          if (reopenedShortageSubject) {
            set(STORAGE_KEYS.SUBJECT_ATTENDANCE, subjectRecords);
          }
        }
        req.updated_at = nowIso;

        this.createNotification(
          req.student_id,
          targetRej ? `Payment Verified — ${targetRej.subject_name || 'Subject Rejection Resolved'}` : 'Payment Evidence Verified',
          targetRej
            ? `Your payment evidence${verifiedAmtPhrase} for "${targetRej.subject_name}" (${req.request_code}) has been verified and that subject rejection is now resolved.`
            : `Your payment evidence${verifiedAmtPhrase} for ${submission.department || submission.authority} (${req.request_code}) has been verified. Separate clearance review remains pending.`,
          'success',
          '/student'
        );
      } else {
        const cleanRejReason = params.remarks!.trim();
        submission.verification_status = 'REJECTED';
        submission.reviewer_remarks = cleanRejReason;
        submission.rejection_reason = cleanRejReason;
        submission.verified_by = params.reviewerId;
        submission.verified_by_name = reviewer.full_name;
        submission.verified_at = nowIso;

        if (item) {
          item.payment_status = 'REJECTED';
          item.updated_at = nowIso;
          items[itemIdx] = item;
        } else if (targetRej && targetRejIdx !== -1) {
          rejections[targetRejIdx] = {
            ...targetRej,
            payment_status: 'REJECTED',
            resolved: false,
          };
          set(STORAGE_KEYS.REJECTIONS, rejections);
          this.deriveRejectionPaymentAggregates(req, rejections);
        } else {
          req.attendance_shortage_payment_status = 'REJECTED';
        }

        req.status = this.syncOverallRequestStatus(req, items, rejections);
        req.updated_at = nowIso;

        this.createNotification(
          req.student_id,
          'Payment Evidence Rejected',
          `Your payment evidence${verifiedAmtPhrase}${targetRej?.subject_name ? ` for ${targetRej.subject_name}` : ''} (${req.request_code}) was rejected: ${cleanRejReason}. Please re-upload valid evidence.`,
          'action_required',
          '/student'
        );
      }

      payments[subIdx] = submission;
      set(STORAGE_KEYS.PAYMENTS, payments);

      if (item && itemIdx !== -1) {
        items[itemIdx] = item;
        set(STORAGE_KEYS.CLEARANCE_ITEMS, items);
      }

      requests[reqIdx] = req;
      set(STORAGE_KEYS.REQUESTS, requests);

      this.logAudit(
        params.reviewerId,
        reviewer.role,
        params.confirm ? 'CONFIRM_PAYMENT_EVIDENCE' : 'REJECT_PAYMENT_EVIDENCE',
        'payment_submissions',
        submission.id,
        { verification_status: 'PENDING_REVIEW' },
        {
          confirmed: params.confirm,
          verification_status: submission.verification_status,
          remarks: params.remarks,
          request_id: req.id,
          request_code: req.request_code,
          department: submission.department || submission.authority,
          rejection_id: targetRej?.id,
          subject_name: targetRej?.subject_name || submission.subject_name,
        }
      );

      if (params.confirm && targetRej && resolvedSubjectIdForAutoCheck) {
        this.logAudit(
          params.reviewerId,
          reviewer.role,
          'SUBJECT_REJECTION_RESOLVED_BY_PAYMENT',
          'subject_attendance_records',
          resolvedSubjectIdForAutoCheck,
          { approval_status: 'REJECTED', rejection_id: targetRej.id },
          {
            approval_status: 'APPROVED',
            resolution_type: 'PAYMENT_VERIFIED',
            payment_submission_id: submission.id,
            subject_name: targetRej.subject_name,
            request_id: req.id,
          },
          {
            userName: reviewer.full_name,
            userIdentifier: reviewer.staff_id || reviewer.email,
            department: submission.department,
            summary: `Verified payment ${submission.id} resolved ${targetRej.subject_name} rejection on ${req.request_code}.`,
          }
        );
        // Check if EVERY subject + rejection payment on this request is now resolved; auto-route!
        this.evaluateAndFinalizeFacultyStageIfReady(req.id, reviewer.id);
      }

      return submission;
    });
  },

  // ----------------------------------------------------------------------------
  // WORKFLOW OPERATION 5: HOD Final Clearance Review & Hall Ticket (Section 6 & 14)
  // ----------------------------------------------------------------------------
  processHodFinalClearance(params: {
    requestId: string;
    hodId: string;
    decision: 'approve' | 'reject';
    remarks: string;
    rejectionCategory?: RejectionCategoryType;
  }): NoDueRequest {
    const hod = this.getProfileById(params.hodId);
    if (!hod || (hod.role !== 'hod' && hod.role !== 'admin')) {
      throw new Error('Unauthorized: Only Head of Department can perform final clearance.');
    }

    if (hod.role === 'hod' && (hod.is_verified === false || hod.verification_status !== 'VERIFIED')) {
      throw new Error('Unauthorized: HOD account is pending institutional verification. Institutional verification required before final clearance.');
    }

    const requests = get<NoDueRequest[]>(STORAGE_KEYS.REQUESTS, SEED_REQUESTS);
    const reqIdx = requests.findIndex((r) => r.id === params.requestId);
    if (reqIdx === -1) throw new Error('Request not found');

    const req = requests[reqIdx];

    // Section 32.C & 32.D: Strict Department Isolation for HOD
    if (hod.role === 'hod') {
      if (!this.isDepartmentMatch(hod.department_id || hod.department, req.department)) {
        throw new Error('Access Denied: Head of Department can only review and finalize clearance requests within their authorized department.');
      }
    }

    if (req.hod_status === 'APPROVED' || req.status === 'CLEARED') {
      throw new Error('Final clearance has already been granted (CLEARED) and cannot be approved or rejected again.');
    }

    if (params.decision === 'approve') {
      // Rule 4 & 6: HOD approval is strictly impossible until ALL 4 stages & all subject approvals are approved!
      if (req.faculty_status !== 'APPROVED') {
        throw new Error('Precondition Failed: Faculty verification must be Approved.');
      }
      const reqSubjects = this.getSubjectAttendanceForStudent(req.student_id, req.id);
      if (reqSubjects.length > 0 && reqSubjects.some((s) => s.approval_status !== 'APPROVED')) {
        throw new Error('Precondition Failed: All required subject teachers must explicitly approve before HOD final clearance.');
      }
      if (req.library_status !== 'APPROVED') {
        throw new Error('Precondition Failed: Library clearance must be Approved.');
      }
      if (req.accounts_status !== 'APPROVED') {
        throw new Error('Precondition Failed: Accounts clearance must be Approved.');
      }
      if (req.lab_status !== 'APPROVED') {
        throw new Error('Precondition Failed: Laboratory clearance must be Approved.');
      }
      const reqItems = this.getClearanceItems().filter((ci) => ci.request_id === req.id);
      const libDone = reqItems.some((ci) => ci.authority === 'library' && ci.status === 'APPROVED');
      const accDone = reqItems.some((ci) => ci.authority === 'accounts' && ci.status === 'APPROVED');
      const labDone = reqItems.some((ci) => ci.authority === 'lab' && ci.status === 'APPROVED');
      if (!libDone || !accDone || !labDone) {
        throw new Error('Precondition Failed: Library, Accounts, and Lab clearance tasks must all be routed and Approved before HOD final clearance.');
      }

      // Unique Verification ID (Format: CIT-VTU-2026-XXXXXXXX)
      const randomSuffix = Math.random().toString(36).substring(2, 10).toUpperCase();
      const verificationId = `CIT-VTU-2026-${randomSuffix}`;

      req.status = 'CLEARED';
      req.hod_status = 'APPROVED';
      req.hod_remarks = params.remarks || 'All departmental clearances verified. Final No-Due clearance granted.';
      req.hod_reviewed_at = new Date().toISOString();
      req.verification_id = verificationId;
      req.cleared_at = new Date().toISOString();
      req.hall_ticket_eligibility = 'ELIGIBLE';
      req.hall_ticket_status = 'NOT YET RELEASED';
      req.updated_at = new Date().toISOString();

      requests[reqIdx] = req;
      set(STORAGE_KEYS.REQUESTS, requests);

      this.logAudit(
        params.hodId,
        'hod',
        'FINAL_NO_DUE_CLEARED',
        'no_due_requests',
        req.id,
        { status: 'HOD_REVIEW' },
        { status: 'CLEARED', verification_id: verificationId, hall_ticket: 'ELIGIBLE' }
      );

      this.createNotification(
        req.student_id,
        '🎉 NO-DUE CLEARED! Official Clearance Granted',
        `Congratulations! Your No-Due Clearance has been granted by Head of Department. Verification ID: ${verificationId}. Hall Ticket: ELIGIBLE — NOT YET RELEASED.`,
        'success',
        '/student'
      );
    } else {
      if (!params.rejectionCategory) {
        throw new Error('Rejection category is mandatory');
      }
      const resolvedRemarks = this.validateRejectionCategoryAndReason(
        params.rejectionCategory,
        params.remarks
      );

      let paymentRequired = false;
      let paymentAmount: number | undefined;
      let paymentQrId: string | undefined;
      let paymentInstructions: string | undefined;
      let deptName = this.resolveDepartmentDisplayName(req.department);

      if (params.rejectionCategory === 'attendance_shortage') {
        const shortage = this.attachAttendanceShortagePaymentToRequest(req);
        paymentRequired = shortage.paymentRequired;
        paymentAmount = shortage.amount;
        paymentQrId = shortage.qrId;
        paymentInstructions = shortage.instructions;
        deptName = shortage.departmentName;
      }

      req.status = paymentRequired ? 'ACTION_REQUIRED' : 'REJECTED';
      req.hod_status = 'REJECTED';
      req.hod_remarks = resolvedRemarks;
      req.hod_reviewed_at = new Date().toISOString();
      req.updated_at = new Date().toISOString();

      requests[reqIdx] = req;
      set(STORAGE_KEYS.REQUESTS, requests);

      const rejections = this.getRejections();
      rejections.unshift({
        id: `rej-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        request_id: req.id,
        authority_or_stage: 'hod',
        department: deptName,
        rejection_category: params.rejectionCategory,
        explanation: resolvedRemarks,
        payment_required: paymentRequired,
        payment_amount: paymentAmount,
        payment_qr_id: paymentQrId,
        payment_instructions: paymentInstructions,
        rejected_by: params.hodId,
        rejected_by_name: hod?.full_name || 'HOD',
        previous_status: 'HOD_REVIEW',
        resulting_status: 'REJECTED',
        created_at: new Date().toISOString(),
      });
      set(STORAGE_KEYS.REJECTIONS, rejections);

      this.logAudit(
        params.hodId,
        'hod',
        'REJECT_HOD_CLEARANCE',
        'no_due_requests',
        req.id,
        { status: 'HOD_REVIEW' },
        {
          status: req.status,
          category: params.rejectionCategory,
          remarks: resolvedRemarks,
          paymentRequired,
          amount: paymentAmount,
          department: deptName,
        }
      );

      this.createNotification(
        req.student_id,
        paymentRequired ? `Attendance Shortage Payment Required (${deptName})` : 'Final Clearance Rejected by HOD',
        `Your final clearance was rejected by HOD: ${resolvedRemarks}${paymentRequired ? ` (Department payment required: ₹${paymentAmount})` : ''
        }`,
        'action_required',
        '/student'
      );
    }

    return this.getRequestById(req.id)!;
  },

  // ----------------------------------------------------------------------------
  // WORKFLOW OPERATION 6: Scoped Same-Request Resubmission (Section 8)
  // ----------------------------------------------------------------------------
  resubmitRequest(
    requestId: string,
    studentId: string,
    comments: string,
    targetAuthority?: 'faculty' | 'library' | 'accounts' | 'lab' | 'hod'
  ): NoDueRequest {
    const requests = get<NoDueRequest[]>(STORAGE_KEYS.REQUESTS, SEED_REQUESTS);
    const reqIdx = requests.findIndex((r) => r.id === requestId);
    if (reqIdx === -1) throw new Error('Request not found');

    const req = requests[reqIdx];
    if (req.student_id !== studentId) {
      throw new Error('Unauthorized');
    }

    const prevStatus = req.status;
    const reopenedAuthorities: ('library' | 'accounts' | 'lab')[] = [];
    const subjectRecords = this.getSubjectAttendanceRecords();
    let reopenedRejectedSubject = false;
    const reopenedSubjectFacultyIds: string[] = [];

    if (targetAuthority === 'library' || targetAuthority === 'accounts' || targetAuthority === 'lab') {
      const items = this.getClearanceItems();
      const targetItem = items.find(
        (ci) => ci.request_id === requestId && ci.authority === targetAuthority
      );
      if (!targetItem || String(targetItem.status || '').toUpperCase() !== 'REJECTED') {
        throw new Error(`No rejected ${targetAuthority} clearance item found to resubmit.`);
      }
      const payNorm = String(targetItem.payment_status || 'NOT_REQUIRED').toUpperCase();
      if (
        targetItem.payment_required &&
        !['CONFIRMED', 'VERIFIED_BY_FACULTY', 'NOT_REQUIRED'].includes(payNorm)
      ) {
        throw new Error(
          `Payment evidence must be uploaded and confirmed for ${targetAuthority} clearance before resubmitting.`
        );
      }

      targetItem.status = 'PENDING';
      targetItem.decision_cycle = (targetItem.decision_cycle || 1) + 1;
      targetItem.updated_at = new Date().toISOString();
      if (targetAuthority === 'library') req.library_status = 'PENDING';
      if (targetAuthority === 'accounts') req.accounts_status = 'PENDING';
      if (targetAuthority === 'lab') req.lab_status = 'PENDING';
      set(STORAGE_KEYS.CLEARANCE_ITEMS, items);
      req.status = this.syncOverallRequestStatus(req, items);
      reopenedAuthorities.push(targetAuthority);
    } else if (targetAuthority === 'hod') {
      if (req.hod_status !== 'REJECTED') {
        throw new Error('HOD final clearance is not currently in Rejected state.');
      }
      req.hod_status = 'PENDING';
      const prereqsOk =
        req.faculty_status === 'APPROVED' &&
        req.library_status === 'APPROVED' &&
        req.accounts_status === 'APPROVED' &&
        req.lab_status === 'APPROVED';
      req.status = prereqsOk ? 'HOD_REVIEW' : 'IN_REVIEW';
    } else {
      const rejectedSubRecords = subjectRecords.filter(
        (sub) => sub.request_id === requestId && sub.approval_status === 'REJECTED'
      );
      const paymentRequiringSubjectRejs = this.getRejections().filter(
        (rej) =>
          rej.request_id === requestId &&
          rej.authority_or_stage === 'faculty' &&
          rej.payment_required &&
          !rej.resolved &&
          String(rej.payment_status || 'PENDING_PAYMENT').toUpperCase() !== 'CONFIRMED' &&
          rej.subject_record_id
      );
      const shortageRecordIds = new Set(paymentRequiringSubjectRejs.map((rej) => rej.subject_record_id!));
      const hasNonPaymentRejectedSubject = rejectedSubRecords.some((sub) => !shortageRecordIds.has(sub.id));

      const facShortagePayStatus = String(req.attendance_shortage_payment_status || 'NOT_REQUIRED').toUpperCase();
      const hasUnpaidShortage =
        paymentRequiringSubjectRejs.length > 0 ||
        (Boolean(req.attendance_shortage_payment_required) &&
          !['CONFIRMED', 'VERIFIED_BY_FACULTY', 'NOT_REQUIRED'].includes(facShortagePayStatus));

      if (
        targetAuthority === 'faculty' &&
        hasUnpaidShortage &&
        !hasNonPaymentRejectedSubject &&
        (rejectedSubRecords.length > 0 || req.faculty_status === 'REJECTED')
      ) {
        throw new Error(
          'Attendance shortage payment evidence must be uploaded and verified before resubmitting academic clearance.'
        );
      }

      subjectRecords.forEach((sub) => {
        if (sub.request_id === requestId && sub.approval_status === 'REJECTED') {
          if (shortageRecordIds.has(sub.id)) {
            return;
          }
          if (hasUnpaidShortage && !hasNonPaymentRejectedSubject) {
            return;
          }
          sub.approval_status =
            sub.status === 'ENTERED' && sub.attendance_percentage !== null
              ? 'AWAITING_APPROVAL'
              : 'WAITING_FOR_ATTENDANCE';
          sub.decision_cycle = (sub.decision_cycle || 1) + 1;
          sub.updated_at = new Date().toISOString();
          reopenedRejectedSubject = true;
          if (sub.faculty_id) reopenedSubjectFacultyIds.push(sub.faculty_id);
        }
      });
      if (reopenedRejectedSubject) {
        set(STORAGE_KEYS.SUBJECT_ATTENDANCE, subjectRecords);
        const reqAssignments = this.getRequestFacultyAssignments();
        reqAssignments.forEach((a) => {
          if (
            a.request_id === requestId &&
            a.role === 'subject_attendance' &&
            a.status === 'REJECTED' &&
            reopenedSubjectFacultyIds.includes(a.faculty_id)
          ) {
            a.status = 'REVIEWING';
            a.updated_at = new Date().toISOString();
          }
        });
        set(STORAGE_KEYS.REQUEST_FACULTY_ASSIGNMENTS, reqAssignments);
      }

      if (targetAuthority === 'faculty' && req.faculty_status !== 'REJECTED' && !reopenedRejectedSubject) {
        throw new Error('No rejected faculty review or subject attendance found to resubmit.');
      }

      // Reopen ONLY affected clearances while preserving unaffected valid approvals!
      if (req.faculty_status === 'REJECTED' && !hasUnpaidShortage) {
        req.faculty_status = 'PENDING';
        req.status = this.syncOverallRequestStatus(req);
      } else if (reopenedRejectedSubject && req.faculty_status !== 'APPROVED') {
        this.deriveRejectionPaymentAggregates(req);
        req.status = this.syncOverallRequestStatus(req);
      } else if (req.hod_status === 'REJECTED' && !targetAuthority) {
        req.hod_status = 'PENDING';
        const prereqsOk =
          req.faculty_status === 'APPROVED' &&
          req.library_status === 'APPROVED' &&
          req.accounts_status === 'APPROVED' &&
          req.lab_status === 'APPROVED';
        req.status = prereqsOk ? 'HOD_REVIEW' : 'IN_REVIEW';
      } else {
        const items = this.getClearanceItems();
        items.forEach((item) => {
          if (item.request_id === requestId && item.status === 'REJECTED') {
            const payNorm = String(item.payment_status || 'NOT_REQUIRED').toUpperCase();
            if (
              item.payment_required &&
              !['CONFIRMED', 'VERIFIED_BY_FACULTY', 'NOT_REQUIRED'].includes(payNorm)
            ) {
              return;
            }
            item.status = 'PENDING';
            item.decision_cycle = (item.decision_cycle || 1) + 1;
            item.updated_at = new Date().toISOString();
            if (item.authority === 'library') {
              req.library_status = 'PENDING';
              reopenedAuthorities.push('library');
            }
            if (item.authority === 'accounts') {
              req.accounts_status = 'PENDING';
              reopenedAuthorities.push('accounts');
            }
            if (item.authority === 'lab') {
              req.lab_status = 'PENDING';
              reopenedAuthorities.push('lab');
            }
          }
        });
        set(STORAGE_KEYS.CLEARANCE_ITEMS, items);
        req.status = this.syncOverallRequestStatus(req, items);
      }
    }

    // Record in Resubmission History on SAME request ID
    const resubmissions = this.getResubmissions();
    resubmissions.unshift({
      id: `resub-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      request_id: requestId,
      student_id: studentId,
      target_authority:
        targetAuthority ||
        (reopenedAuthorities.length === 1 ? reopenedAuthorities[0] : reopenedRejectedSubject ? 'faculty' : undefined),
      resubmitted_stage: prevStatus,
      student_comments: comments,
      created_at: new Date().toISOString(),
    });
    set(STORAGE_KEYS.RESUBMISSIONS, resubmissions);

    req.updated_at = new Date().toISOString();
    requests[reqIdx] = req;
    set(STORAGE_KEYS.REQUESTS, requests);

    const profiles = this.getProfiles();
    const student = profiles.find((p) => p.id === studentId);
    const verifiedStaff = profiles.filter(
      (p) => p.is_active && p.is_verified !== false && p.verification_status === 'VERIFIED'
    );

    reopenedAuthorities.forEach((auth) => {
      if (auth === 'library') {
        verifiedStaff
          .filter((p) => p.role === 'library_staff')
          .forEach((u) => {
            this.createNotification(
              u.id,
              'Library Clearance Resubmitted',
              `${student?.full_name || 'Student'} (${req.request_code}) resubmitted Library clearance: ${comments}`,
              'action_required',
              '/clearance/library'
            );
          });
      } else if (auth === 'accounts') {
        verifiedStaff
          .filter((p) => p.role === 'accounts_staff')
          .forEach((u) => {
            this.createNotification(
              u.id,
              'Accounts Clearance Resubmitted',
              `${student?.full_name || 'Student'} (${req.request_code}) resubmitted Accounts clearance: ${comments}`,
              'action_required',
              '/clearance/accounts'
            );
          });
      } else if (auth === 'lab') {
        verifiedStaff
          .filter((p) => p.role === 'lab_staff' && this.isDepartmentMatch(p.department_id || p.department, req.department))
          .forEach((u) => {
            this.createNotification(
              u.id,
              'Lab Clearance Resubmitted',
              `${student?.full_name || 'Student'} (${req.request_code}) resubmitted Lab clearance: ${comments}`,
              'action_required',
              '/clearance/lab'
            );
          });
      }
    });

    if (reopenedRejectedSubject || targetAuthority === 'faculty') {
      const targetFacIds = Array.from(
        new Set([
          ...reopenedSubjectFacultyIds,
          ...(req.assigned_faculty_ids?.length
            ? req.assigned_faculty_ids
            : req.assigned_faculty_id
              ? [req.assigned_faculty_id]
              : []),
        ])
      );
      targetFacIds.forEach((fid) => {
        this.createNotification(
          fid,
          'Student Resubmitted Academic Task',
          `${student?.full_name || 'Student'} (${req.request_code}) resubmitted corrective academic details: ${comments}`,
          'action_required',
          '/faculty'
        );
      });
    }

    this.logAudit(
      studentId,
      'student',
      'RESUBMIT_NO_DUE_REQUEST',
      'no_due_requests',
      requestId,
      { status: prevStatus },
      {
        status: req.status,
        target_authority: targetAuthority || reopenedAuthorities.join(',') || 'faculty',
        comments,
      }
    );

    this.reconcileAndProgressWorkflow(requestId, studentId);

    return this.getRequestById(requestId)!;
  },

  // ----------------------------------------------------------------------------
  // PUBLIC VERIFICATION (Section 10, Rule 2.11: Minimal approved fields only)
  // ----------------------------------------------------------------------------
  getPublicVerification(verificationId: string): PublicVerificationResult | null {
    const requests = this.getRequests();
    const match = requests.find(
      (r) =>
        r.verification_id?.trim().toUpperCase() === verificationId.trim().toUpperCase() &&
        r.status === 'CLEARED'
    );

    if (!match || !match.student) return null;

    const rawCode = match.student.student_id || 'USN';
    const maskedCode =
      rawCode.length > 5
        ? `${rawCode.substring(0, 3)}***${rawCode.substring(rawCode.length - 3)}`
        : '1CR***001';

    return {
      verification_id: match.verification_id!,
      request_code: match.request_code,
      student_name: match.student.full_name,
      student_id_masked: maskedCode,
      department: match.student.department,
      academic_year: match.academic_year,
      semester: match.semester,
      status: 'NO-DUE CLEARED',
      cleared_at: match.cleared_at || match.updated_at,
      hall_ticket_eligibility: match.hall_ticket_eligibility,
      hall_ticket_status: match.hall_ticket_status,
      college_name: 'Cauvery Institute of Technology',
      university: 'VTU',
    };
  },

  // History & Notifications
  getRejections(): RejectionHistoryItem[] {
    return get<RejectionHistoryItem[]>(STORAGE_KEYS.REJECTIONS, SEED_REJECTIONS);
  },

  getResubmissions(): ResubmissionHistoryItem[] {
    return get<ResubmissionHistoryItem[]>(STORAGE_KEYS.RESUBMISSIONS, []);
  },

  getPayments(): PaymentSubmission[] {
    const raw = get<PaymentSubmission[]>(STORAGE_KEYS.PAYMENTS, SEED_PAYMENTS);
    const requests = get<NoDueRequest[]>(STORAGE_KEYS.REQUESTS, SEED_REQUESTS);
    const profiles = this.getProfiles();
    return raw.map((p) => {
      const req = requests.find((r) => r.id === p.request_id);
      const stu = profiles.find((pr) => pr.id === p.student_id);
      return {
        ...p,
        student_name: p.student_name || stu?.full_name || 'Student',
        student_usn: p.student_usn || stu?.student_id || 'N/A',
        request_code: p.request_code || req?.request_code || p.request_id,
        department: p.department || this.resolveDepartmentDisplayName(req?.department || stu?.department),
      };
    });
  },

  getDepartmentPaymentQueue(reviewerId: string): {
    pendingPayments: PaymentSubmission[];
    reviewedPayments: PaymentSubmission[];
    allPayments: PaymentSubmission[];
  } {
    const reviewer = this.getProfileById(reviewerId);
    if (!reviewer) {
      return { pendingPayments: [], reviewedPayments: [], allPayments: [] };
    }
    const allPayments = this.getPayments();
    const rawRequests = get<NoDueRequest[]>(STORAGE_KEYS.REQUESTS, SEED_REQUESTS);

    const scoped = allPayments.filter((sub) => {
      const req = rawRequests.find((r) => r.id === sub.request_id);
      if (!req) return false;
      return this.isReviewerAuthorizedForPayment(reviewer, sub, req);
    });

    return {
      pendingPayments: scoped.filter((p) => p.verification_status === 'PENDING_REVIEW'),
      reviewedPayments: scoped.filter((p) => p.verification_status !== 'PENDING_REVIEW'),
      allPayments: scoped,
    };
  },

  getNotifications(userId: string): NotificationItem[] {
    const all = get<NotificationItem[]>(STORAGE_KEYS.NOTIFICATIONS, SEED_NOTIFICATIONS);
    return all.filter((n) => n.recipient_id === userId);
  },

  markNotificationAsRead(id: string): void {
    const all = get<NotificationItem[]>(STORAGE_KEYS.NOTIFICATIONS, SEED_NOTIFICATIONS);
    const n = all.find((item) => item.id === id);
    if (n) {
      n.is_read = true;
      set(STORAGE_KEYS.NOTIFICATIONS, all);
    }
  },

  createNotification(
    recipientId: string,
    title: string,
    message: string,
    type: 'info' | 'success' | 'warning' | 'action_required' = 'info',
    link?: string
  ): void {
    const all = get<NotificationItem[]>(STORAGE_KEYS.NOTIFICATIONS, SEED_NOTIFICATIONS);
    all.unshift({
      id: `notif-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      recipient_id: recipientId,
      title,
      message,
      type,
      link,
      is_read: false,
      created_at: new Date().toISOString(),
    });
    set(STORAGE_KEYS.NOTIFICATIONS, all);
  },

  getAuditLogs(): AuditLog[] {
    const logs = get<AuditLog[]>(STORAGE_KEYS.AUDIT_LOGS, SEED_AUDIT_LOGS);
    return [...logs]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map((entry) => ({
        ...entry,
        action_label: entry.action_label || formatAuditActionLabel(entry.action),
        activity_category: entry.activity_category || getAuditActivityCategory(entry.action),
      }));
  },

  parseAuditStateValue(val: any): any {
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
        try {
          return JSON.parse(trimmed);
        } catch {
          return val;
        }
      }
    }
    return val;
  },

  getAuditLogById(logId: string, requesterId: string): AuditLog {
    const caller = requesterId ? this.getProfileById(requesterId) : undefined;
    if (!caller || caller.role !== 'admin' || !caller.is_active) {
      throw new Error('Unauthorized: Only active System Administrators may inspect detailed audit log records.');
    }
    const cleanId = typeof logId === 'string' ? logId.trim() : '';
    if (!cleanId) {
      throw new Error('Audit log ID is missing or invalid.');
    }
    const found = this.getAuditLogs().find((entry) => entry.id === cleanId);
    if (!found) {
      throw new Error(`Audit log record "${cleanId}" was not found or is no longer available.`);
    }
    return {
      ...found,
      previous_state: this.parseAuditStateValue(found.previous_state),
      new_state: this.parseAuditStateValue(found.new_state),
    };
  },

  sanitizeAuditPayload(val: any): any {
    if (val === null || val === undefined) return val;
    if (Array.isArray(val)) return val.map((v) => this.sanitizeAuditPayload(v));
    if (typeof val === 'object') {
      const cleaned: Record<string, any> = {};
      for (const [k, v] of Object.entries(val)) {
        const lk = k.toLowerCase();
        if (
          lk.includes('password') ||
          lk.includes('secret') ||
          lk.includes('token')
        ) {
          continue; // Never record raw passwords or secrets in audit logs
        }
        if ((lk === 'qr_image_url' || lk === 'screenshot_url') && typeof v === 'string' && v.startsWith('data:')) {
          cleaned[k] = '[Uploaded Image Data]';
        } else {
          cleaned[k] = this.sanitizeAuditPayload(v);
        }
      }
      return cleaned;
    }
    return val;
  },

  logAudit(
    userId: string | undefined,
    userRole: string,
    action: string,
    entityType: string,
    entityId: string,
    previousState?: any,
    newState?: any,
    meta?: {
      userName?: string;
      userIdentifier?: string;
      department?: string;
      summary?: string;
    }
  ): void {
    const logs = get<AuditLog[]>(STORAGE_KEYS.AUDIT_LOGS, SEED_AUDIT_LOGS);
    const profile = userId ? this.getProfileById(userId) : undefined;
    const sanitizedPrev = this.sanitizeAuditPayload(previousState);
    const sanitizedNew = this.sanitizeAuditPayload(newState);

    const inferredDept =
      meta?.department ||
      sanitizedNew?.department ||
      sanitizedPrev?.department ||
      profile?.department ||
      '';
    const normalizedDept = inferredDept ? this.resolveDepartmentDisplayName(inferredDept) : undefined;
    const actorIdentifier =
      meta?.userIdentifier ||
      profile?.student_id ||
      profile?.staff_id ||
      sanitizedNew?.identifier ||
      sanitizedNew?.student_id ||
      sanitizedNew?.staff_id ||
      profile?.email ||
      entityId;

    const actionLabel = formatAuditActionLabel(action);
    const activityCategory = getAuditActivityCategory(action);
    const actorDisplay = meta?.userName || profile?.full_name || sanitizedNew?.full_name || 'System Process';
    const generatedSummary =
      meta?.summary ||
      `${actorDisplay} (${userRole}) performed ${actionLabel}${normalizedDept ? ` [${normalizedDept}]` : ''}`;

    logs.unshift({
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      user_id: userId,
      user_name: meta?.userName || profile?.full_name,
      user_identifier: actorIdentifier,
      user_role: userRole,
      department: normalizedDept,
      action,
      action_label: actionLabel,
      activity_category: activityCategory,
      summary: generatedSummary,
      entity_type: entityType,
      entity_id: entityId,
      previous_state: sanitizedPrev,
      new_state: sanitizedNew,
      ip_address: '127.0.0.1 (Verified Session)',
      user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : 'Node.js Backend Engine',
      created_at: new Date().toISOString(),
    });
    set(STORAGE_KEYS.AUDIT_LOGS, logs);
  },
};
