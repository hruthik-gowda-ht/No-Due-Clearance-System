// ==============================================================================
// CAUVERY INSTITUTE OF TECHNOLOGY (Affiliated to VTU)
// COLLEGE NO-DUE CLEARANCE MANAGEMENT SYSTEM
// Data Models, Canonical Types & Institutional Interfaces
// ==============================================================================

export type UserRole =
  | 'student'
  | 'faculty'
  | 'library_staff'
  | 'accounts_staff'
  | 'lab_staff'
  | 'hod'
  | 'admin';

export type RequestStatus =
  | 'SUBMITTED'
  | 'PENDING_FACULTY_REVIEW'
  | 'IN_REVIEW'
  | 'ACTION_REQUIRED'
  | 'PAYMENT_VERIFICATION_PENDING'
  | 'RESUBMISSION_REQUIRED'
  | 'HOD_REVIEW'
  | 'REJECTED'
  | 'CLEARED'
  | 'submitted'
  | 'pending_faculty_review'
  | 'in_review'
  | 'action_required'
  | 'payment_verification_pending'
  | 'resubmission_required'
  | 'hod_review'
  | 'rejected'
  | 'cleared';

export type StageStatus =
  | 'PENDING'
  | 'IN_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'RESUBMISSION_REQUIRED'
  | 'pending'
  | 'in_review'
  | 'approved'
  | 'rejected'
  | 'resubmission_required';

export type AuthorityType = 'library' | 'accounts' | 'lab' | 'department' | 'academic' | 'common';

export type PaymentStatus =
  | 'NOT_REQUIRED'
  | 'PAYMENT_REQUIRED'
  | 'AWAITING_PAYMENT'
  | 'PENDING_PAYMENT'
  | 'PENDING_REVIEW'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'not_required'
  | 'required'
  | 'awaiting_payment'
  | 'pending_payment'
  | 'pending_review'
  | 'confirmed'
  | 'rejected'
  | 'screenshot_uploaded'
  | 'verified_by_faculty';

export type FacultyRejectionCategory = 'no_assignment' | 'attendance_shortage' | 'other' | 'assignment_pending';

export type LibraryRejectionCategory =
  | 'overdue_books'
  | 'library_fine_due'
  | 'library_card_pending'
  | 'other'
  | 'no_assignment'
  | 'attendance_shortage';

export type AccountsRejectionCategory =
  | 'tuition_fee_due'
  | 'exam_or_misc_fee_due'
  | 'fee_receipt_unverified'
  | 'other'
  | 'no_assignment'
  | 'attendance_shortage';

export type LabRejectionCategory =
  | 'unreturned_equipment'
  | 'lab_breakage_due'
  | 'incomplete_lab_record'
  | 'other'
  | 'no_assignment'
  | 'attendance_shortage';

export type RejectionCategoryType =
  | FacultyRejectionCategory
  | LibraryRejectionCategory
  | AccountsRejectionCategory
  | LabRejectionCategory;

export interface RejectionReasonOption {
  value: RejectionCategoryType;
  label: string;
  description: string;
  requiresFineDefault?: boolean;
}

export const REJECTION_REASON_OPTIONS: RejectionReasonOption[] = [
  {
    value: 'no_assignment',
    label: 'No Assignment',
    description: 'Required assignments, coursework, or lab records have not been submitted.',
  },
  {
    value: 'attendance_shortage',
    label: 'Attendance Shortage',
    description: 'Attendance requirement shortfall — triggers department fine payment workflow if enabled.',
  },
  {
    value: 'other',
    label: 'Other',
    description: 'Specify another institutional rejection reason with mandatory explanation.',
  },
];

export const LIBRARY_REJECTION_REASON_OPTIONS: RejectionReasonOption[] = [
  {
    value: 'overdue_books',
    label: 'Unreturned / Overdue Library Books',
    description: 'Borrowed textbooks, reference volumes, or journals have not been returned to Central Library.',
  },
  {
    value: 'library_fine_due',
    label: 'Pending Library Fine / Damaged Book Dues',
    description: 'Outstanding overdue book fine or damaged material settlement required.',
    requiresFineDefault: true,
  },
  {
    value: 'library_card_pending',
    label: 'Library Borrowings / Card Verification Pending',
    description: 'Library ID / borrowing ledger check or reference material sign-off pending.',
  },
  {
    value: 'other',
    label: 'Other',
    description: 'Specify another Library clearance rejection reason with mandatory explanation.',
  },
];

export const ACCOUNTS_REJECTION_REASON_OPTIONS: RejectionReasonOption[] = [
  {
    value: 'tuition_fee_due',
    label: 'Pending Tuition / Semester Fee Balance',
    description: 'Outstanding semester tuition fee balance requires payment & verification.',
    requiresFineDefault: true,
  },
  {
    value: 'exam_or_misc_fee_due',
    label: 'Examination / Miscellaneous Fee Dues',
    description: 'Examination, hostel, transport, or institutional fee dues remaining.',
    requiresFineDefault: true,
  },
  {
    value: 'fee_receipt_unverified',
    label: 'Fee Challan / Scholarship Reconciliation Pending',
    description: 'Submitted payment challan, UTR reference, or scholarship adjustment requires reconciliation.',
  },
  {
    value: 'other',
    label: 'Other',
    description: 'Specify another Accounts clearance rejection reason with mandatory explanation.',
  },
];

export const LAB_REJECTION_REASON_OPTIONS: RejectionReasonOption[] = [
  {
    value: 'unreturned_equipment',
    label: 'Unreturned Lab Equipment / Apparatus',
    description: 'Issued laboratory hardware, glassware, instruments, or kits remain unreturned.',
  },
  {
    value: 'lab_breakage_due',
    label: 'Damaged Hardware / Lab Breakage Dues Pending',
    description: 'Laboratory equipment breakage or consumable dues require payment & verification.',
    requiresFineDefault: true,
  },
  {
    value: 'incomplete_lab_record',
    label: 'Incomplete Lab Record / Observation Manual',
    description: 'Departmental laboratory record verification or manual sign-off is incomplete.',
  },
  {
    value: 'other',
    label: 'Other',
    description: 'Specify another Laboratory clearance rejection reason with mandatory explanation.',
  },
];

export function getRejectionReasonOptionsForAuthority(
  authority?: AuthorityType | 'hod' | 'faculty'
): RejectionReasonOption[] {
  if (authority === 'library') return LIBRARY_REJECTION_REASON_OPTIONS;
  if (authority === 'accounts') return ACCOUNTS_REJECTION_REASON_OPTIONS;
  if (authority === 'lab') return LAB_REJECTION_REASON_OPTIONS;
  return REJECTION_REASON_OPTIONS;
}

export function formatRejectionCategoryLabel(category?: string): string {
  switch ((category || '').toLowerCase()) {
    case 'no_assignment':
    case 'assignment_pending':
      return 'No Assignment';
    case 'attendance_shortage':
      return 'Attendance Shortage';
    case 'overdue_books':
      return 'Unreturned / Overdue Library Books';
    case 'library_fine_due':
      return 'Pending Library Fine / Damaged Book Dues';
    case 'library_card_pending':
      return 'Library Borrowings / Card Verification Pending';
    case 'tuition_fee_due':
      return 'Pending Tuition / Semester Fee Balance';
    case 'exam_or_misc_fee_due':
      return 'Examination / Miscellaneous Fee Dues';
    case 'fee_receipt_unverified':
      return 'Fee Challan / Scholarship Reconciliation Pending';
    case 'unreturned_equipment':
      return 'Unreturned Lab Equipment / Apparatus';
    case 'lab_breakage_due':
      return 'Damaged Hardware / Lab Breakage Dues Pending';
    case 'incomplete_lab_record':
      return 'Incomplete Lab Record / Observation Manual';
    case 'other':
      return 'Other';
    default:
      return (category || 'Other').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

export function formatPaymentStatusLabel(status?: string): string {
  switch ((status || '').toUpperCase()) {
    case 'PAYMENT_REQUIRED':
    case 'REQUIRED':
      return 'Payment Required';
    case 'PENDING_PAYMENT':
    case 'AWAITING_PAYMENT':
      return 'Awaiting Payment';
    case 'PENDING_REVIEW':
    case 'SCREENSHOT_UPLOADED':
      return 'Submitted for Verification';
    case 'CONFIRMED':
    case 'VERIFIED_BY_FACULTY':
      return 'Payment Verified';
    case 'REJECTED':
      return 'Payment Rejected';
    case 'NOT_REQUIRED':
    default:
      return 'Not Required';
  }
}

export type HallTicketEligibility = 'NOT_ELIGIBLE' | 'ELIGIBLE';

export interface Department {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
  created_at: string;
}

export interface AcademicPeriod {
  id: string;
  academic_year: string;
  semester: number;
  is_active: boolean;
  created_at: string;
}

export type VerificationStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';

export interface TeacherSubjectInput {
  subject_id?: string;
  subject_code?: string;
  subject_name: string;
  department_id?: string;
  department_name?: string;
  semester: number;
  academic_year?: string;
}

export interface StaffRegistrationParams {
  fullName: string;
  staffId: string;
  email: string;
  password: string;
  confirmPassword?: string;
  requestedRole: 'faculty' | 'library_staff' | 'accounts_staff' | 'lab_staff' | 'hod';
  departmentId: string;
  designation: string;
  academicYear?: string;
  subjects?: string[];
  semester?: number;
  subjectAssignments?: TeacherSubjectInput[];
  responsibilities?: string[];
}

export interface StaffRoleRequest {
  id: string;
  staff_id: string;
  staff_name: string;
  staff_email: string;
  requested_role: UserRole;
  department_id: string;
  department_name: string;
  designation: string;
  subjects?: string[];
  semester?: number;
  subject_assignments?: TeacherSubjectInput[];
  requested_responsibilities: string[];
  status: VerificationStatus;
  reviewed_by?: string;
  reviewed_by_name?: string;
  reviewed_at?: string;
  rejection_reason?: string;
  created_at: string;
}

export interface UserProfile {
  id: string;
  role: UserRole;
  requested_role?: UserRole;
  full_name: string;
  email: string;
  staff_id?: string;
  student_id?: string;
  department_id?: string;
  department: string;
  batch?: string;
  academic_year?: string;
  semester?: number;
  designation?: string;
  subjects?: string[];
  subject_assignments?: TeacherSubjectInput[];
  responsibilities?: string[];
  is_verified?: boolean;
  verification_status?: VerificationStatus;
  verified_at?: string;
  verified_by?: string;
  rejection_reason?: string;
  assigned_faculty_id?: string;
  assigned_faculty_name?: string;
  must_change_password?: boolean;
  is_temporary_password?: boolean;
  is_active: boolean;
  created_at: string;
}

export interface SystemSetting {
  key: string;
  value: any;
  description?: string;
  updated_at: string;
}

export interface Subject {
  id: string;
  code: string;
  name: string;
  department_id: string;
  department_name: string;
  semester: number;
  academic_year: string;
  credits?: number;
  is_catalog?: boolean;
  created_at: string;
}

export interface StaffSubjectAssignment {
  id: string;
  faculty_id: string;
  faculty_name: string;
  staff_role?: UserRole;
  subject_id: string;
  subject_code: string;
  subject_name: string;
  department_id: string;
  department_name?: string;
  semester: number;
  academic_year: string;
  is_active?: boolean;
  assigned_by?: string;
  assigned_by_name?: string;
  assigned_by_role?: 'admin' | 'faculty' | 'hod' | string;
  assignment_source?:
    | 'admin'
    | 'faculty_self'
    | 'hod_self'
    | 'faculty_created_approved'
    | 'profile_sync';
  creation_request_id?: string;
  created_at: string;
  updated_at?: string;
}

export type SubjectCreationRequestStatus = 'PENDING_ADMIN_APPROVAL' | 'APPROVED' | 'REJECTED';

export interface SubjectCreationRequest {
  id: string;
  subject_name: string;
  subject_code: string;
  department_id: string;
  department_name: string;
  academic_year: string;
  semester: number;
  requested_by_id: string;
  requested_by_name: string;
  requested_by_role: 'faculty' | 'hod' | string;
  requested_by_staff_id?: string;
  status: SubjectCreationRequestStatus;
  reviewed_by_id?: string;
  reviewed_by_name?: string;
  reviewed_at?: string;
  rejection_reason?: string;
  created_subject_id?: string;
  created_assignment_id?: string;
  created_at: string;
  updated_at?: string;
}

export interface SubjectTeacherSelection {
  subject_id?: string;
  subject_code?: string;
  subject_name: string;
  faculty_id: string;
  faculty_name?: string;
}

export interface StudentTeacherOption {
  id: string;
  role: 'faculty' | 'hod';
  full_name: string;
  designation?: string;
  department: string;
  department_id?: string;
  is_active: boolean;
  is_verified: boolean;
  verification_status: VerificationStatus;
}

export interface EligibleSubjectWithTeachers {
  subject: Subject;
  teachers: StudentTeacherOption[];
}

export interface StudentSubjectEnrollment {
  id: string;
  student_id: string;
  subject_id: string;
  semester: number;
  academic_year: string;
  enrolled_at: string;
}

export interface RequestFacultyAssignment {
  id: string;
  request_id: string;
  faculty_id: string;
  faculty_name: string;
  role: 'academic_verification' | 'subject_attendance';
  subject_id?: string;
  subject_name?: string;
  status: 'ASSIGNED' | 'REVIEWING' | 'APPROVED' | 'REJECTED';
  assigned_at: string;
  updated_at: string;
}

export interface FacultyReviewTask {
  id: string;
  request_id: string;
  faculty_id: string;
  task_type: 'academic_verification' | 'subject_attendance';
  subject_id?: string;
  subject_name?: string;
  status: 'PENDING' | 'COMPLETED';
  created_at: string;
  completed_at?: string;
}

export type SubjectApprovalStatus =
  | 'WAITING_FOR_ATTENDANCE'
  | 'AWAITING_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'CORRECTION_REQUIRED';

export interface TeacherApprovalDecision {
  id: string;
  request_id: string;
  subject_record_id: string;
  subject_id?: string;
  subject_name: string;
  faculty_id: string;
  faculty_name?: string;
  decision: 'APPROVE' | 'REJECT' | 'CORRECTION_REQUIRED';
  attendance_percentage?: number | null;
  classes_held?: number;
  classes_conducted?: number;
  classes_attended?: number;
  remarks?: string;
  rejection_category?: RejectionCategoryType;
  cycle?: number;
  decided_at: string;
  created_at: string;
}

export type FacultyStageState =
  | 'PENDING'
  | 'PENDING_PAYMENT'
  | 'PAYMENT_VERIFICATION_PENDING'
  | 'COMPLETED';

export type IndependentTeacherStatus =
  | 'APPROVED'
  | 'PENDING'
  | 'REJECTED'
  | 'CORRECTION_REQUIRED';

export interface IndependentTeacherRequestSummary {
  request_id: string;
  faculty_id: string;
  teacher_status: IndependentTeacherStatus;
  is_completed_for_teacher: boolean;
  my_subjects_total: number;
  my_subjects_approved: number;
  my_subjects_pending: number;
  my_approved_subjects: string[];
  my_pending_subjects: string[];
  overall_faculty_status: StageStatus;
  overall_request_status: RequestStatus;
  overall_subjects_approved: number;
  overall_subjects_total: number;
  all_teachers_approved: boolean;
}

export interface SubjectAttendanceRecord {
  id: string;
  request_id: string;
  student_id: string;
  subject_id?: string;
  subject_code?: string;
  subject_name: string;
  faculty_id: string;
  faculty_name: string;
  academic_year: string;
  semester: number;
  classes_held?: number; // Total Classes Conducted
  classes_conducted?: number; // alias
  classes_attended?: number; // Classes Attended by Student
  attendance_percentage: number | null;
  status: 'AWAITING_ENTRY' | 'ENTERED';
  approval_status?: SubjectApprovalStatus;
  approved_by?: string;
  approved_by_name?: string;
  approved_at?: string;
  approval_remarks?: string;
  rejection_remarks?: string;
  resolution_type?: 'TEACHER_APPROVED' | 'PAYMENT_VERIFIED';
  resolved_by_payment_id?: string;
  rejection_id?: string;
  is_locked?: boolean;
  remarks?: string;
  entered_at?: string;
  entered_by?: string;
  decision_cycle?: number;
  updated_at: string;
}

export type AttendanceStatusType = 'AWAITING_FACULTY_ENTRY' | 'ATTENDANCE_INCOMPLETE' | 'ENTERED';

export interface StudentAcademicRecord {
  id: string;
  student_id: string;
  student_name?: string;
  student_code?: string;
  department: string;
  faculty_id: string;
  academic_year: string;
  semester: number;
  attendance_percentage: number | null;
  is_eligible: boolean | null;
  attendance_status?: AttendanceStatusType;
  calculation_method?: 'WEIGHTED_CLASS_COUNT' | 'AVERAGE_PERCENTAGE';
  calculation_details?: string;
  total_classes_held?: number;
  total_classes_attended?: number;
  subject_approvals_total?: number;
  subject_approvals_count?: number;
  all_subject_approvals_completed?: boolean;
  pending_approval_subjects?: string[];
  academic_remarks?: string;
  verified_at?: string;
  updated_at: string;
  subject_entries?: SubjectAttendanceRecord[];
}

export interface PaymentQrConfig {
  id: string;
  authority: AuthorityType;
  is_common?: boolean;
  managed_by_role?: 'hod' | 'admin';
  department_id?: string;
  department_name?: string;
  title: string;
  upi_id: string;
  account_details: string;
  qr_image_url: string;
  payment_amount?: number;
  default_amount?: number;
  instructions: string;
  is_active: boolean;
  is_demo?: boolean;
  demo_banner?: string;
  updated_by?: string;
  updated_by_name?: string;
  updated_at: string;
}

export const CENTRAL_LIBRARY_UNIT = {
  id: 'central-library',
  name: 'Central Library',
} as const;

export const CENTRAL_ACCOUNTS_UNIT = {
  id: 'central-accounts',
  name: 'Central Accounts',
} as const;

export interface ClearanceItem {
  id: string;
  request_id: string;
  authority: AuthorityType;
  department_id?: string;
  department_name?: string;
  status: StageStatus;
  remarks?: string;
  reviewed_by?: string;
  reviewed_by_name?: string;
  reviewed_at?: string;
  payment_required: boolean;
  payment_amount?: number;
  payment_qr_id?: string;
  payment_qr?: PaymentQrConfig;
  payment_instructions?: string;
  payment_department?: string;
  payment_status: PaymentStatus;
  responsible_payment_authority: 'faculty' | 'authority' | 'department';
  latest_submission?: PaymentSubmission;
  decision_cycle?: number;
  updated_at: string;
}

export interface ClearanceDecisionRecord {
  id: string;
  request_id: string;
  request_code?: string;
  clearance_item_id: string;
  authority: 'library' | 'accounts' | 'lab';
  department?: string;
  student_id: string;
  student_name?: string;
  student_code?: string;
  reviewer_id: string;
  reviewer_name: string;
  decision: 'APPROVED' | 'REJECTED';
  rejection_category?: RejectionCategoryType;
  remarks?: string;
  current_task_status?: StageStatus;
  cycle?: number;
  decided_at: string;
  created_at: string;
}

export interface PaymentSubmission {
  id: string;
  clearance_item_id: string;
  request_id: string;
  request_code?: string;
  student_id: string;
  student_name?: string;
  student_usn?: string;
  department?: string;
  department_id?: string;
  authority: AuthorityType;
  amount?: number;
  screenshot_url: string;
  transaction_reference?: string;
  student_notes?: string;
  verification_status: 'PENDING_REVIEW' | 'CONFIRMED' | 'REJECTED';
  reviewer_remarks?: string;
  rejection_reason?: string;
  verified_by?: string;
  verified_by_name?: string;
  verified_at?: string;
  resubmission_of?: string;
  rejection_id?: string;
  subject_record_id?: string;
  subject_name?: string;
  faculty_id?: string;
  faculty_name?: string;
  created_at: string;
}

export interface RejectionHistoryItem {
  id: string;
  request_id: string;
  clearance_item_id?: string;
  subject_record_id?: string;
  subject_name?: string;
  faculty_id?: string;
  faculty_name?: string;
  authority_or_stage: 'faculty' | 'library' | 'accounts' | 'lab' | 'hod' | 'department' | 'academic' | 'common';
  department?: string;
  rejection_category: RejectionCategoryType;
  explanation: string;
  payment_required: boolean;
  payment_amount?: number;
  payment_qr_id?: string;
  payment_qr?: PaymentQrConfig;
  payment_instructions?: string;
  payment_target_id?: string;
  payment_status?: PaymentStatus;
  payment_submission_id?: string;
  payment_verified_by?: string;
  payment_verified_by_name?: string;
  payment_verified_at?: string;
  resolved?: boolean;
  resolved_at?: string;
  resolved_by?: string;
  rejected_by: string;
  rejected_by_name?: string;
  previous_status: string;
  resulting_status: string;
  created_at: string;
}

export interface ResubmissionHistoryItem {
  id: string;
  request_id: string;
  student_id: string;
  target_authority?: 'faculty' | 'library' | 'accounts' | 'lab' | 'hod';
  resubmitted_stage: string;
  student_comments: string;
  created_at: string;
}

export type FacultyAssignmentStatus = 'UNASSIGNED' | 'ASSIGNED' | 'REASSIGNMENT_REQUIRED';

export interface TeacherReassignmentRecord {
  id: string;
  request_id: string;
  previous_faculty_id: string;
  previous_faculty_name: string;
  previous_faculty_ids?: string[];
  previous_faculty_names?: string[];
  new_faculty_id: string;
  new_faculty_name: string;
  new_faculty_ids?: string[];
  new_faculty_names?: string[];
  subject_selections?: SubjectTeacherSelection[];
  initiated_by_user_id: string;
  initiated_by_role: 'student' | 'admin';
  reason?: string;
  result: 'SUCCESS' | 'FAILED';
  created_at: string;
}

export interface NoDueRequest {
  id: string;
  request_code: string; // e.g. ND-2026-000125
  student_id: string;
  student?: UserProfile;
  department: string;
  academic_year: string;
  semester: number;
  status: RequestStatus;

  // Faculty Assignment Tracking (Section 26 & Section 34 Multi-Faculty)
  assigned_faculty_id?: string;
  assigned_faculty_name?: string;
  assigned_faculty_ids?: string[];
  assigned_faculty_names?: string[];
  subject_selections?: SubjectTeacherSelection[];
  faculty_assignments?: RequestFacultyAssignment[];
  faculty_review_tasks?: FacultyReviewTask[];
  faculty_assignment_status?: FacultyAssignmentStatus;
  faculty_review_started_at?: string;
  faculty_review_started_by?: string;
  reassignment_history?: TeacherReassignmentRecord[];

  // Discrete Stage Statuses
  faculty_status: StageStatus;
  faculty_remarks?: string;
  faculty_reviewed_at?: string;
  faculty_auto_routed?: boolean;
  departments_routed_at?: string;
  attendance_percentage?: number | null;
  attendance_status?: AttendanceStatusType;
  attendance_calculation_method?: 'WEIGHTED_CLASS_COUNT' | 'AVERAGE_PERCENTAGE';

  library_status: StageStatus;
  accounts_status: StageStatus;
  lab_status: StageStatus;

  hod_status: StageStatus;
  hod_remarks?: string;
  hod_reviewed_at?: string;

  // Attendance Shortage Department Payment Tracking
  attendance_shortage_payment_required?: boolean;
  attendance_shortage_payment_status?: PaymentStatus;
  attendance_shortage_amount?: number;
  attendance_shortage_qr_id?: string;
  attendance_shortage_qr?: PaymentQrConfig;
  attendance_shortage_instructions?: string;
  attendance_shortage_department?: string;
  attendance_shortage_target_id?: string;
  faculty_stage_state?: FacultyStageState;
  rejection_payment_obligations?: RejectionHistoryItem[];

  // Final Clearance & Hall Ticket
  verification_id?: string;
  cleared_at?: string;
  hall_ticket_eligibility: HallTicketEligibility;
  hall_ticket_status: string; // e.g. "NOT YET RELEASED"

  student_notes?: string;
  created_at: string;
  updated_at: string;

  // Relations
  clearance_items?: ClearanceItem[];
  rejections?: RejectionHistoryItem[];
  resubmissions?: ResubmissionHistoryItem[];
  payment_history?: PaymentSubmission[];
}

export type AuditCategoryType =
  | 'account_creation'
  | 'authentication'
  | 'failed_login'
  | 'staff_verification'
  | 'account_status'
  | 'password_reset'
  | 'subject_assignment'
  | 'clearance_request'
  | 'attendance_approval'
  | 'rejection'
  | 'payment'
  | 'qr_management'
  | 'teacher_reassignment'
  | 'hod_clearance'
  | 'system_settings';

export const AUDIT_ACTIVITY_CATEGORIES: { value: AuditCategoryType; label: string }[] = [
  { value: 'account_creation', label: 'Account Creation & Registration' },
  { value: 'authentication', label: 'Login & Logout' },
  { value: 'failed_login', label: 'Failed Login Attempts' },
  { value: 'staff_verification', label: 'Staff Verification' },
  { value: 'account_status', label: 'Account Activation / Deactivation' },
  { value: 'password_reset', label: 'Password Change / Reset' },
  { value: 'subject_assignment', label: 'Teacher Subject Assignments' },
  { value: 'clearance_request', label: 'Clearance Request Creation & Resubmission' },
  { value: 'attendance_approval', label: 'Attendance Entry & Approvals' },
  { value: 'rejection', label: 'Rejections & Rejection Reasons' },
  { value: 'payment', label: 'Payment Submissions & Verification' },
  { value: 'qr_management', label: 'Payment QR Code Uploads & Updates' },
  { value: 'teacher_reassignment', label: 'Teacher Reassignment' },
  { value: 'hod_clearance', label: 'HOD Final Clearance' },
  { value: 'system_settings', label: 'System Settings & Departments' },
];

export function getAuditActivityCategory(action?: string): AuditCategoryType {
  const act = (action || '').toUpperCase();
  if (
    act.includes('SELF_REGISTRATION') ||
    act.includes('PROVISION_STUDENT') ||
    act.includes('PROVISION_STAFF') ||
    act.includes('INITIAL_ADMIN_BOOTSTRAP')
  ) {
    return 'account_creation';
  }
  if (act === 'LOGIN_FAILED' || act.includes('FAILED_LOGIN')) return 'failed_login';
  if (act === 'LOGIN_SUCCESS' || act === 'USER_LOGOUT') return 'authentication';
  if (act.includes('STAFF_ROLE_VERIFIED') || act.includes('STAFF_ROLE_REJECTED') || act.includes('STAFF_VERIFICATION')) {
    return 'staff_verification';
  }
  if (act.includes('ACTIVATE_USER') || act.includes('DEACTIVATE_USER') || act.includes('ADMIN_ACCOUNT_REMOVED')) {
    return 'account_status';
  }
  if (act.includes('PASSWORD')) return 'password_reset';
  if (
    act.includes('SUBJECT_ASSIGNMENT') ||
    act.includes('ASSIGN_TEACHER_SUBJECT') ||
    act.includes('STAFF_RESPONSIBILITIES') ||
    act.includes('TEACHING_SUBJECT') ||
    act.includes('SUBJECT_REQUEST') ||
    act.includes('REQUEST_NEW_SUBJECT')
  ) {
    return 'subject_assignment';
  }
  if (act.includes('REASSIGN')) return 'teacher_reassignment';
  if (
    act.includes('SUBMIT_CLEARANCE_REQUEST') ||
    act.includes('RESUBMIT_NO_DUE_REQUEST') ||
    act.includes('AUTO_ROUTE_DEPARTMENTS')
  ) {
    return 'clearance_request';
  }
  if (act.includes('FINAL_NO_DUE_CLEARED') || act.includes('HOD_CLEARANCE')) return 'hod_clearance';
  if (act.includes('REJECT')) return 'rejection';
  if (act.includes('QR')) return 'qr_management';
  if (act.includes('PAYMENT') || act.includes('CONDONATION')) return 'payment';
  if (
    act.includes('ATTENDANCE') ||
    act.includes('SUBJECT_TEACHER_') ||
    act.includes('ACADEMIC_VERIFICATION') ||
    act.includes('CLEARANCE_DECISION_APPROVE') ||
    act.includes('FACULTY_REVIEW')
  ) {
    return 'attendance_approval';
  }
  return 'system_settings';
}

export function formatAuditActionLabel(action?: string): string {
  const map: Record<string, string> = {
    STUDENT_SELF_REGISTRATION: 'Student Self-Registration',
    PROVISION_STUDENT: 'Student Account Created by Admin',
    STAFF_SELF_REGISTRATION: 'Staff Self-Registration',
    PROVISION_STAFF_ACCOUNT: 'Staff Account Created by Admin',
    INITIAL_ADMIN_BOOTSTRAP: 'Authorized Initial Admin Setup',
    LOGIN_SUCCESS: 'Successful Login',
    LOGIN_FAILED: 'Failed Login Attempt',
    USER_LOGOUT: 'User Logout',
    STAFF_ROLE_VERIFIED: 'Staff Account Verified',
    STAFF_ROLE_REJECTED: 'Staff Verification Rejected',
    ACTIVATE_USER: 'Account Activated',
    DEACTIVATE_USER: 'Account Deactivated',
    ADMIN_PASSWORD_CHANGED: 'Admin Password Changed',
    USER_PASSWORD_CHANGED: 'User Password Changed',
    ADMIN_RESET_USER_PASSWORD: 'Admin Password Reset',
    ASSIGN_TEACHER_SUBJECT: 'Teacher Subject Assigned (Admin)',
    ADD_SELF_TEACHING_SUBJECT: 'Teaching Subject Self-Added',
    REMOVE_SELF_TEACHING_SUBJECT: 'Self-Added Teaching Subject Removed',
    REQUEST_NEW_SUBJECT: 'New Catalog Subject Requested',
    APPROVE_NEW_SUBJECT_REQUEST: 'New Catalog Subject Request Approved',
    REJECT_NEW_SUBJECT_REQUEST: 'New Catalog Subject Request Rejected',
    REMOVE_TEACHER_SUBJECT_ASSIGNMENT: 'Teacher Subject Assignment Removed',
    STAFF_RESPONSIBILITIES_UPDATED: 'Staff Responsibilities / Subjects Updated',
    SUBMIT_CLEARANCE_REQUEST: 'Clearance Request Created',
    AUTO_ROUTE_DEPARTMENTS: 'Automatic Routing to Library, Accounts & Lab',
    RESUBMIT_NO_DUE_REQUEST: 'Clearance Request Resubmitted',
    ENTER_SUBJECT_ATTENDANCE: 'Subject Attendance Entered',
    UPDATE_ATTENDANCE_RECORD: 'Attendance Record Updated',
    SUBJECT_TEACHER_APPROVE: 'Subject Attendance Approved',
    SUBJECT_TEACHER_REJECT: 'Subject Attendance Rejected',
    SUBJECT_TEACHER_CORRECTION_REQUIRED: 'Subject Attendance Correction Requested',
    APPROVE_ACADEMIC_VERIFICATION: 'Academic Verification Approved',
    REJECT_ACADEMIC_VERIFICATION: 'Academic Verification Rejected',
    START_FACULTY_REVIEW: 'Faculty Review Started',
    CLEARANCE_DECISION_APPROVE: 'Department Clearance Approved',
    CLEARANCE_DECISION_REJECT: 'Department Clearance Rejected',
    UPLOAD_PAYMENT_EVIDENCE: 'Payment Screenshot Submitted',
    RESUBMIT_PAYMENT_EVIDENCE: 'Payment Evidence Resubmitted',
    CONFIRM_PAYMENT_EVIDENCE: 'Payment Evidence Verified',
    REJECT_PAYMENT_EVIDENCE: 'Payment Evidence Rejected',
    HOD_UPLOAD_COMMON_QR: 'HOD Uploaded Common Payment QR',
    HOD_UPDATE_COMMON_QR: 'HOD Updated Common Payment QR',
    MANAGE_PAYMENT_QR: 'Department Payment Configuration Updated',
    TOGGLE_PAYMENT_QR: 'Department Payment Option Toggled',
    REMOVE_PAYMENT_QR: 'Payment QR Removed / Reset to Demo Placeholder',
    REASSIGN_REQUEST_TEACHER: 'Teacher Reassigned on Request',
    REASSIGN_SUBJECT_TEACHER: 'Subject Teacher Reassigned',
    FINAL_NO_DUE_CLEARED: 'HOD Final No-Due Clearance Granted',
    REJECT_HOD_CLEARANCE: 'HOD Final Clearance Rejected',
    UPDATE_SYSTEM_SETTING: 'System Setting Updated',
    UPDATE_CONDONATION_RULE: 'Condonation Rule Updated',
    ADD_DEPARTMENT: 'Department Added',
    TOGGLE_DEPARTMENT: 'Department Status Toggled',
  };
  const key = (action || '').toUpperCase();
  return map[key] || key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export interface AuditLog {
  id: string;
  user_id?: string;
  user_name?: string;
  user_identifier?: string;
  user_role: string;
  department?: string;
  action: string;
  action_label?: string;
  activity_category?: AuditCategoryType;
  summary?: string;
  entity_type: string;
  entity_id: string;
  previous_state?: any;
  new_state?: any;
  ip_address?: string;
  user_agent?: string;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  recipient_id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'action_required';
  link?: string;
  is_read: boolean;
  created_at: string;
}

export interface PublicVerificationResult {
  verification_id: string;
  request_code: string;
  student_name: string;
  student_id_masked: string;
  department: string;
  academic_year: string;
  semester: number;
  status: string;
  cleared_at: string;
  hall_ticket_eligibility: string;
  hall_ticket_status: string;
  college_name: string;
  university: string;
}
