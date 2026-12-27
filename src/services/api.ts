// ==============================================================================
// CAUVERY INSTITUTE OF TECHNOLOGY (Affiliated to VTU)
// COLLEGE NO-DUE CLEARANCE MANAGEMENT SYSTEM
// Unified API Client & Service Boundaries
// ==============================================================================

import { supabase, isLiveSupabaseConfigured } from '../lib/supabase';
import { Engine } from './store';
import { assertPasswordPolicy } from '../utils/passwordPolicy';
import {
  UserProfile,
  UserRole,
  AuthorityType,
  NoDueRequest,
  ClearanceItem,
  StudentAcademicRecord,
  AttendanceStatusType,
  PaymentQrConfig,
  PaymentSubmission,
  AuditLog,
  NotificationItem,
  Department,
  AcademicPeriod,
  RejectionCategoryType,
  PublicVerificationResult,
  StaffRegistrationParams,
  StaffRoleRequest,
  SubjectAttendanceRecord,
  TeacherApprovalDecision,
  SubjectApprovalStatus,
  IndependentTeacherRequestSummary,
  Subject,
  StaffSubjectAssignment,
  SubjectCreationRequest,
  SubjectCreationRequestStatus,
  SubjectTeacherSelection,
  EligibleSubjectWithTeachers,
  StudentTeacherOption,
  TeacherSubjectInput,
  CENTRAL_LIBRARY_UNIT,
  CENTRAL_ACCOUNTS_UNIT,
} from '../types/database';

const pendingAsyncLocks = new Set<string>();

async function withAsyncLock<T>(lockKey: string, fn: () => Promise<T>): Promise<T> {
  if (pendingAsyncLocks.has(lockKey)) {
    throw new Error('Decision Blocked: Another decision for this task is currently being processed. Please wait.');
  }
  pendingAsyncLocks.add(lockKey);
  try {
    return await fn();
  } finally {
    pendingAsyncLocks.delete(lockKey);
  }
}

export const api = {
  // ----------------------------------------------------------------------------
  // AUTH & IDENTITY (Section 5)
  // ----------------------------------------------------------------------------
  async loginWithStudentId(registrationNumber: string, password: string): Promise<UserProfile> {
    if (!registrationNumber || !password) {
      throw new Error('Please enter both your Registration Number and password.');
    }

    if (isLiveSupabaseConfigured) {
      const { data: mapping, error: resolveErr } = await supabase.rpc('resolve_student_identifier', {
        p_student_id: registrationNumber.trim().toUpperCase(),
      });

      if (resolveErr || !mapping) {
        throw new Error('Invalid credentials. Please verify your Registration Number and password.');
      }

      const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
        email: mapping.email,
        password,
      });

      if (authErr || !authData.user) {
        throw new Error('Invalid credentials. Please verify your Registration Number and password.');
      }

      const { data: profile, error: profErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', authData.user.id)
        .single();

      if (profErr || !profile) {
        throw new Error('User profile record could not be loaded.');
      }

      if (!profile.is_active) {
        await supabase.auth.signOut();
        throw new Error('This account has been deactivated by the administration.');
      }

      return profile as UserProfile;
    }

    return Engine.authenticateStudent(registrationNumber, password);
  },

  async registerStudent(params: {
    fullName: string;
    studentId: string;
    departmentId: string;
    academicYear?: string;
    semester?: number;
    email?: string;
    password: string;
  }): Promise<UserProfile> {
    assertPasswordPolicy(params.password);
    const cleanEmail = (
      params.email?.trim() || `${params.studentId.trim().toLowerCase()}@cauvery.edu.in`
    ).toLowerCase();
    const cleanAcademicYear = Engine.normalizeAcademicYear(params.academicYear) || '2026-2027';

    if (isLiveSupabaseConfigured) {
      const { data: authData, error: authErr } = await supabase.auth.signUp({
        email: cleanEmail,
        password: params.password,
        options: {
          data: {
            full_name: params.fullName.trim(),
            student_id: params.studentId.trim().toUpperCase(),
            role: 'student',
          },
        },
      });

      if (authErr || !authData.user) {
        throw new Error(authErr?.message || 'Failed to create student account.');
      }

      const depts = await this.getDepartments();
      const matchedDept = depts.find(
        (d) =>
          Engine.isDepartmentMatch(d.id, params.departmentId) ||
          Engine.isDepartmentMatch(d.code, params.departmentId) ||
          Engine.isDepartmentMatch(d.name, params.departmentId)
      );

      const { data: profile, error: profErr } = await supabase
        .from('profiles')
        .insert({
          id: authData.user.id,
          role: 'student',
          full_name: params.fullName.trim(),
          student_id: params.studentId.trim().toUpperCase(),
          email: cleanEmail,
          department_id: matchedDept?.id || params.departmentId,
          department: matchedDept?.name || params.departmentId,
          semester: params.semester || 5,
          academic_year: cleanAcademicYear,
          is_active: true,
        })
        .select()
        .single();

      if (profErr || !profile) {
        throw new Error('Could not persist student profile: ' + (profErr?.message || ''));
      }

      return profile as UserProfile;
    }

    return Engine.registerStudent({
      ...params,
      email: cleanEmail,
      academicYear: cleanAcademicYear,
    });
  },

  async loginWithStaffEmail(email: string, password: string): Promise<UserProfile> {
    if (!email || !password) {
      throw new Error('Please enter both Staff Email and Password.');
    }

    if (isLiveSupabaseConfigured) {
      const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (authErr || !authData.user) {
        throw new Error('Invalid institutional email or password.');
      }

      const { data: profile, error: profErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', authData.user.id)
        .single();

      if (profErr || !profile) {
        throw new Error('Staff profile could not be loaded.');
      }

      if (!profile.is_active) {
        await supabase.auth.signOut();
        throw new Error('This staff account is deactivated.');
      }

      return profile as UserProfile;
    }

    return Engine.authenticateStaff(email, password);
  },

  async logoutUser(userId?: string): Promise<void> {
    if (isLiveSupabaseConfigured) {
      await supabase.auth.signOut().catch(() => { });
    }
    Engine.logoutUser(userId);
  },

  // Section 30: Temporary Password Change and Initial Admin Bootstrap
  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<UserProfile> {
    assertPasswordPolicy(newPassword.trim());
    if (isLiveSupabaseConfigured) {
      const { error } = await supabase.auth.updateUser({ password: newPassword.trim() });
      if (error) throw error;
      const { data: updated, error: profErr } = await supabase
        .from('profiles')
        .update({ must_change_password: false, is_temporary_password: false })
        .eq('id', userId)
        .select('*')
        .single();
      if (profErr) throw profErr;
      return updated as UserProfile;
    }
    return Engine.changePassword(userId, currentPassword, newPassword);
  },

  async resetUserPassword(params: {
    targetUserId: string;
    newPassword: string;
    performedByAdminId: string;
    requirePasswordChange?: boolean;
  }): Promise<UserProfile> {
    assertPasswordPolicy(params.newPassword);
    if (isLiveSupabaseConfigured) {
      const { error } = await supabase.rpc('reset_user_password_with_policy', {
        p_target_user_id: params.targetUserId,
        p_new_password: params.newPassword,
        p_require_change: Boolean(params.requirePasswordChange),
      });
      if (error) throw error;
      const { data: profile, error: profErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', params.targetUserId)
        .single();
      if (profErr || !profile) throw profErr || new Error('Failed to load updated profile.');
      return profile as UserProfile;
    }
    return Engine.resetUserPassword(params);
  },

  async bootstrapInitialAdmin(): Promise<UserProfile | null> {
    if (isLiveSupabaseConfigured) {
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('email', 'admin@gmail.com')
        .maybeSingle();
      if (data) return data as UserProfile;
    }
    return Engine.bootstrapInitialAdmin();
  },

  async registerStaff(params: StaffRegistrationParams): Promise<UserProfile> {
    assertPasswordPolicy(params.password);
    if (isLiveSupabaseConfigured) {
      if ((params.requestedRole as string) === 'admin' || (params as any).role === 'admin') {
        throw new Error('Public registration for the Administrator role is strictly prohibited.');
      }
      const { data: authData, error: authErr } = await supabase.auth.signUp({
        email: params.email.trim().toLowerCase(),
        password: params.password,
        options: {
          data: {
            full_name: params.fullName.trim(),
            staff_id: params.staffId.trim().toUpperCase(),
            role: params.requestedRole,
          },
        },
      });
      if (authErr || !authData.user) {
        throw new Error(authErr?.message || 'Staff registration failed in authentication service.');
      }
      const isCentralLib = params.requestedRole === 'library_staff';
      const isCentralAcc = params.requestedRole === 'accounts_staff';
      const depts = isCentralLib || isCentralAcc ? [] : await this.getDepartments();
      const dept = isCentralLib || isCentralAcc
        ? undefined
        : depts.find((d) => d.id === params.departmentId || d.code === params.departmentId);
      const { data: profile, error: profErr } = await supabase
        .from('profiles')
        .insert({
          id: authData.user.id,
          role: params.requestedRole,
          requested_role: params.requestedRole,
          full_name: params.fullName.trim(),
          email: params.email.trim().toLowerCase(),
          staff_id: params.staffId.trim().toUpperCase(),
          department: isCentralLib
            ? CENTRAL_LIBRARY_UNIT.name
            : isCentralAcc
              ? CENTRAL_ACCOUNTS_UNIT.name
              : dept?.name || 'Central Institutional Administration',
          department_id: isCentralLib || isCentralAcc ? null : dept?.id,
          designation: params.designation.trim(),
          academic_year: params.academicYear || '2026-2027',
          subjects: params.subjects || [],
          semester: params.semester,
          responsibilities: params.responsibilities || [],
          is_active: true,
          is_verified: false,
          verification_status: 'PENDING',
        })
        .select()
        .single();
      if (profErr || !profile) {
        throw new Error(profErr?.message || 'Failed to create staff profile record.');
      }
      return profile as UserProfile;
    }
    return Engine.registerStaff(params);
  },

  async provisionStaff(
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
  ): Promise<UserProfile> {
    assertPasswordPolicy(params.password || '');
    return Engine.provisionStaff(params, adminId);
  },

  async getStaffRoleRequests(): Promise<StaffRoleRequest[]> {
    return Engine.getStaffRoleRequests();
  },

  async getPendingStaffVerifications(): Promise<UserProfile[]> {
    return Engine.getPendingStaffVerifications();
  },

  async verifyStaffRole(params: {
    staffId: string;
    role?: UserRole;
    designation?: string;
    responsibilities?: string[];
    subjects?: string[];
    semester?: number;
    subjectAssignments?: TeacherSubjectInput[];
    adminId: string;
  }): Promise<UserProfile> {
    if (isLiveSupabaseConfigured) {
      const { data, error } = await supabase
        .from('profiles')
        .update({
          is_verified: true,
          verification_status: 'VERIFIED',
          verified_at: new Date().toISOString(),
          verified_by: params.adminId,
          ...(params.role ? { role: params.role } : {}),
          ...(params.designation ? { designation: params.designation } : {}),
          ...(params.responsibilities ? { responsibilities: params.responsibilities } : {}),
        })
        .eq('id', params.staffId)
        .select()
        .single();
      if (error) throw error;
      return data as UserProfile;
    }
    return Engine.verifyStaffRole(params);
  },

  async rejectStaffVerification(params: {
    staffId: string;
    reason: string;
    adminId: string;
  }): Promise<UserProfile> {
    if (isLiveSupabaseConfigured) {
      const { data, error } = await supabase
        .from('profiles')
        .update({
          is_verified: false,
          verification_status: 'REJECTED',
          rejection_reason: params.reason,
        })
        .eq('id', params.staffId)
        .select()
        .single();
      if (error) throw error;
      return data as UserProfile;
    }
    return Engine.rejectStaffVerification(params);
  },

  async updateStaffResponsibilities(params: {
    staffId: string;
    departmentId?: string;
    designation?: string;
    responsibilities?: string[];
    subjects?: string[];
    semester?: number;
    subjectAssignments?: TeacherSubjectInput[];
    adminId: string;
  }): Promise<UserProfile> {
    return Engine.updateStaffResponsibilities(params);
  },

  async getTeacherAssignedSubjects(facultyId: string) {
    return Engine.getTeacherAssignedSubjects(facultyId);
  },

  async assignTeacherSubject(params: {
    facultyId: string;
    subjectName: string;
    semester: number;
    academicYear?: string;
    subjectCode?: string;
    subjectId?: string;
    departmentId?: string;
    adminId: string;
  }) {
    return Engine.assignTeacherSubject(params);
  },

  async removeTeacherSubjectAssignment(params: {
    assignmentId: string;
    adminId: string;
  }) {
    return Engine.removeTeacherSubjectAssignment(params);
  },

  async saveTeacherSubjectAssignmentsBatch(params: {
    facultyId: string;
    departmentId: string;
    academicYear: string;
    semester: number;
    subjects: { subjectId?: string; subjectCode?: string; subjectName: string }[];
    adminId: string;
  }): Promise<StaffSubjectAssignment[]> {
    return Engine.saveTeacherSubjectAssignmentsBatch(params);
  },

  async toggleTeacherSubjectAssignmentStatus(params: {
    assignmentId: string;
    isActive: boolean;
    adminId: string;
  }): Promise<StaffSubjectAssignment> {
    return Engine.toggleTeacherSubjectAssignmentStatus(params);
  },

  async addSelfTeachingSubject(params: {
    staffId: string;
    subjectId: string;
    departmentId: string;
    semester: number;
    academicYear: string;
  }): Promise<StaffSubjectAssignment> {
    return Engine.addSelfTeachingSubject(params);
  },

  async removeSelfTeachingSubject(params: {
    assignmentId: string;
    staffId: string;
  }): Promise<{ removed: StaffSubjectAssignment }> {
    return Engine.removeSelfTeachingSubject(params);
  },

  async getSubjectCreationRequests(params?: {
    requesterId?: string;
    status?: SubjectCreationRequestStatus;
  }): Promise<SubjectCreationRequest[]> {
    return Engine.getSubjectCreationRequests(params);
  },

  async requestNewCatalogSubject(params: {
    staffId: string;
    subjectName: string;
    subjectCode: string;
    departmentId: string;
    academicYear: string;
    semester: number;
  }): Promise<SubjectCreationRequest> {
    return Engine.requestNewCatalogSubject(params);
  },

  async approveNewSubjectRequest(params: {
    requestId: string;
    adminId: string;
  }): Promise<{
    request: SubjectCreationRequest;
    subject: Subject;
    assignment: StaffSubjectAssignment;
  }> {
    return Engine.approveNewSubjectRequest(params);
  },

  async rejectNewSubjectRequest(params: {
    requestId: string;
    adminId: string;
    reason: string;
  }): Promise<SubjectCreationRequest> {
    return Engine.rejectNewSubjectRequest(params);
  },

  async cleanupDatabaseDemoData(adminId: string): Promise<{
    purgedAccounts: number;
    genuineProfilesCount: number;
    genuineFacultyCount: number;
  }> {
    return Engine.cleanupDatabaseDemoData(adminId);
  },

  // ----------------------------------------------------------------------------
  // MANAGED DEPARTMENTS & ACADEMIC PERIODS (Section 2, 4 & 11)
  // ----------------------------------------------------------------------------
  async getDepartments(): Promise<Department[]> {
    if (isLiveSupabaseConfigured) {
      const { data } = await supabase.from('departments').select('*').order('code');
      return (data || []) as Department[];
    }
    return Engine.getDepartments();
  },

  async addDepartment(code: string, name: string, adminId: string): Promise<Department> {
    if (isLiveSupabaseConfigured) {
      const { data, error } = await supabase
        .from('departments')
        .insert({ code, name, is_active: true })
        .select()
        .single();
      if (error) throw error;
      return data as Department;
    }
    return Engine.addDepartment(code, name, adminId);
  },

  async toggleDepartment(id: string, adminId: string): Promise<Department> {
    if (isLiveSupabaseConfigured) {
      const { data: current } = await supabase.from('departments').select('is_active').eq('id', id).single();
      const { data, error } = await supabase
        .from('departments')
        .update({ is_active: !current?.is_active })
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data as Department;
    }
    return Engine.toggleDepartment(id, adminId);
  },

  async getAcademicPeriods(): Promise<AcademicPeriod[]> {
    if (isLiveSupabaseConfigured) {
      const { data } = await supabase.from('academic_periods').select('*').order('semester');
      return (data || []) as AcademicPeriod[];
    }
    return Engine.getAcademicPeriods();
  },

  // ----------------------------------------------------------------------------
  // STUDENT PROVISIONING (Section 4 & 5)
  // ----------------------------------------------------------------------------
  async provisionStudent(
    studentData: {
      fullName: string;
      studentId: string;
      departmentId: string;
      semester: number;
      initialAttendance: number;
      facultyId: string;
    },
    adminId: string
  ): Promise<UserProfile> {
    return Engine.provisionStudent(studentData, adminId);
  },

  // ----------------------------------------------------------------------------
  // SYSTEM SETTINGS & ATTENDANCE THRESHOLD (Section 7)
  // ----------------------------------------------------------------------------
  async getAttendanceThreshold(): Promise<number> {
    if (isLiveSupabaseConfigured) {
      const { data } = await supabase
        .from('system_settings')
        .select('value')
        .eq('key', 'minimum_attendance_percentage')
        .single();
      return data ? Number(data.value) : 85;
    }
    return Engine.getAttendanceThreshold();
  },

  async updateAttendanceThreshold(threshold: number, adminId: string): Promise<void> {
    if (isLiveSupabaseConfigured) {
      const { error } = await supabase
        .from('system_settings')
        .upsert({
          key: 'minimum_attendance_percentage',
          value: threshold,
          updated_by: adminId,
          updated_at: new Date().toISOString(),
        });
      if (error) throw error;
      return;
    }
    Engine.updateAttendanceThreshold(threshold, adminId);
  },

  // ----------------------------------------------------------------------------
  // STUDENT MODULE (Section 6)
  // ----------------------------------------------------------------------------
  async getRequestsForStudent(studentId: string): Promise<NoDueRequest[]> {
    if (isLiveSupabaseConfigured) {
      try {
        await supabase.rpc('reconcile_all_stale_requests');
      } catch {
        // Reconcile RPC may not exist on older DBs until latest migration is applied
      }
      const { data, error } = await supabase
        .from('no_due_requests')
        .select('*, clearance_items(*), rejections:rejection_history(*), resubmissions:resubmission_history(*)')
        .eq('student_id', studentId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as NoDueRequest[];
    }
    return Engine.getRequests().filter((r) => r.student_id === studentId);
  },

  async getAcademicRecordForStudent(
    studentId: string,
    year: string,
    semester: number,
    requestId?: string
  ): Promise<StudentAcademicRecord | null> {
    if (isLiveSupabaseConfigured) {
      const { data } = await supabase
        .from('student_academic_records')
        .select('*')
        .eq('student_id', studentId)
        .eq('academic_year', year)
        .eq('semester', semester)
        .maybeSingle();
      if (data && requestId) {
        const { data: subs } = await supabase
          .from('subject_attendance_records')
          .select('*')
          .eq('request_id', requestId);
        if (subs) {
          (data as any).subject_entries = subs;
        }
      }
      return data as StudentAcademicRecord | null;
    }
    return Engine.getAcademicRecordForStudent(studentId, year, semester, requestId) || null;
  },

  async getFacultyForDepartment(
    deptIdOrName?: string,
    period?: { academic_year?: string; semester?: number }
  ): Promise<StudentTeacherOption[]> {
    if (isLiveSupabaseConfigured) {
      let query = supabase
        .from('profiles')
        .select('id, role, full_name, designation, department, department_id, is_active, is_verified, verification_status')
        .eq('role', 'faculty')
        .eq('is_active', true)
        .eq('is_verified', true);
      if (deptIdOrName) {
        query = query.or(`department_id.eq.${deptIdOrName},department.ilike.%${deptIdOrName}%`);
      }
      if (period?.semester) {
        query = query.eq('semester', period.semester);
      }
      const { data, error } = await query;
      if (error) throw error;
      return (data || []).map((row: any) => ({
        id: row.id,
        role: 'faculty' as const,
        full_name: row.full_name,
        designation: row.designation || undefined,
        department: row.department,
        department_id: row.department_id,
        is_active: row.is_active === true,
        is_verified: row.is_verified !== false,
        verification_status: row.verification_status || 'VERIFIED',
      }));
    }
    return Engine.getFacultyForDepartment(deptIdOrName, period);
  },

  async getSubjectsWithEligibleTeachers(
    deptIdOrName: string,
    semester: number,
    academicYear?: string,
    departmentFallbackName?: string
  ): Promise<EligibleSubjectWithTeachers[]> {
    const normalizedYear = Engine.normalizeAcademicYear(academicYear) || undefined;
    if (isLiveSupabaseConfigured) {
      const depts = await this.getDepartments();
      const matchedDept = depts.find(
        (d) =>
          Engine.isDepartmentMatch(d.id, deptIdOrName) ||
          Engine.isDepartmentMatch(d.name, deptIdOrName) ||
          Engine.isDepartmentMatch(d.code, deptIdOrName) ||
          (departmentFallbackName &&
            (Engine.isDepartmentMatch(d.name, departmentFallbackName) ||
              Engine.isDepartmentMatch(d.code, departmentFallbackName)))
      );
      if (matchedDept?.id) {
        const { data, error } = await supabase.rpc('get_eligible_subject_teachers_for_student', {
          p_department_id: matchedDept.id,
          p_semester: semester,
          p_academic_year: normalizedYear || null,
        });
        if (!error && Array.isArray(data)) {
          const subjectMap = new Map<string, EligibleSubjectWithTeachers>();
          data.forEach((row: any) => {
            const key = String(row.subject_name || '').trim().toLowerCase();
            if (!key) return;
            if (!subjectMap.has(key)) {
              subjectMap.set(key, {
                subject: {
                  id: row.subject_id,
                  code: row.subject_code || `SUB-${semester}`,
                  name: row.subject_name,
                  department_id: row.department_id,
                  department_name: row.department_name,
                  semester: row.semester,
                  academic_year: row.academic_year || normalizedYear || '2026-2027',
                  created_at: new Date().toISOString(),
                },
                teachers: [],
              });
            }
            const bucket = subjectMap.get(key)!;
            if (!bucket.teachers.some((t) => t.id === row.teacher_id)) {
              bucket.teachers.push({
                id: row.teacher_id,
                role: row.teacher_role === 'hod' ? 'hod' : 'faculty',
                full_name: row.teacher_name,
                designation: row.teacher_designation || undefined,
                department: row.teacher_department_name || row.department_name,
                department_id: row.teacher_department_id || row.department_id,
                is_active: true,
                is_verified: true,
                verification_status: 'VERIFIED',
              });
            }
          });
          return Array.from(subjectMap.values());
        }
      }
    }
    return Engine.getSubjectsWithEligibleTeachers({
      departmentIdOrName: deptIdOrName,
      departmentFallbackName,
      semester,
      academicYear: normalizedYear,
    });
  },

  async createNoDueRequest(
    studentIdOrParams: string | {
      studentId: string;
      department?: string;
      academicYear?: string;
      semester?: number;
      notes?: string;
      studyMode?: string;
      selectedFacultyId?: string | string[];
      subjectAssignments?: SubjectTeacherSelection[];
    },
    deptOrYear?: string,
    yearOrSem?: string | number,
    semOrNotes?: number | string,
    notes?: string,
    selectedFacultyId?: string | string[],
    subjectAssignments?: SubjectTeacherSelection[]
  ): Promise<NoDueRequest> {
    let studentId: string;
    let dept: string = '';
    let yr: string = '2026-2027';
    let sem: number = 5;
    let note: string | undefined = undefined;
    let facultyId: string | string[] | undefined = undefined;
    let subjAssignments: SubjectTeacherSelection[] | undefined = subjectAssignments;

    if (typeof studentIdOrParams === 'object') {
      studentId = studentIdOrParams.studentId;
      const s = Engine.getProfileById(studentId);
      dept = studentIdOrParams.department || s?.department || '';
      yr = studentIdOrParams.academicYear || s?.academic_year || '2026-2027';
      sem = studentIdOrParams.semester !== undefined ? studentIdOrParams.semester : (s?.semester ?? 5);
      note = studentIdOrParams.notes;
      facultyId = studentIdOrParams.selectedFacultyId;
      if (studentIdOrParams.subjectAssignments !== undefined) {
        subjAssignments = studentIdOrParams.subjectAssignments;
      }
    } else {
      studentId = studentIdOrParams;
      facultyId = selectedFacultyId;
      if (typeof yearOrSem === 'number') {
        yr = deptOrYear || '2026-2027';
        sem = yearOrSem;
        note = typeof semOrNotes === 'string' ? semOrNotes : undefined;
      } else {
        dept = deptOrYear || '';
        yr = yearOrSem ? String(yearOrSem) : '2026-2027';
        sem = typeof semOrNotes === 'number' ? semOrNotes : 5;
        note = notes;
      }
    }

    if (isLiveSupabaseConfigured) {
      const studentProfile = Engine.getProfileById(studentId);
      if (subjAssignments !== undefined && studentProfile) {
        Engine.validateAndResolveSubjectSelections({
          student: studentProfile,
          department: dept,
          academicYear: yr,
          semester: sem,
          subjectAssignments: subjAssignments,
        });
      }
      const primaryFacultyId = Array.isArray(facultyId) ? facultyId[0] : (subjAssignments?.[0]?.faculty_id || facultyId);
      const allFacultyIds = Array.isArray(facultyId)
        ? facultyId
        : subjAssignments && subjAssignments.length > 0
          ? Array.from(new Set(subjAssignments.map((s) => s.faculty_id)))
          : (facultyId ? [facultyId] : []);
      const payload: any = {
        student_id: studentId,
        department: dept,
        academic_year: yr,
        semester: sem,
        student_notes: note,
        status: 'PENDING_FACULTY_REVIEW',
      };
      if (subjAssignments) {
        payload.subject_selections = subjAssignments;
      }
      if (primaryFacultyId) {
        payload.assigned_faculty_id = primaryFacultyId;
        payload.assigned_faculty_ids = allFacultyIds;
      }
      const { data, error } = await supabase
        .from('no_due_requests')
        .insert(payload)
        .select()
        .single();
      if (error) throw error;
      return data as NoDueRequest;
    }
    return Engine.createRequest(studentId, dept || yr, yr, sem, note, facultyId, subjAssignments);
  },

  async uploadPaymentScreenshot(params: {
    clearanceItemId: string;
    studentId: string;
    amount?: number;
    screenshotUrl: string;
    transactionReference?: string;
    notes?: string;
    requestId?: string;
    rejectionId?: string;
    subjectRecordId?: string;
  }): Promise<PaymentSubmission> {
    if (
      params.requestId ||
      params.rejectionId ||
      params.clearanceItemId.startsWith('dept-shortage-') ||
      params.clearanceItemId.startsWith('rej-pay-')
    ) {
      return Engine.submitPaymentEvidence(params);
    }
    if (isLiveSupabaseConfigured) {
      const { data, error } = await supabase.rpc('submit_payment_evidence', {
        p_clearance_item_id: params.clearanceItemId,
        p_student_id: params.studentId,
        p_amount: params.amount ?? null,
        p_screenshot_url: params.screenshotUrl,
        p_transaction_ref: params.transactionReference,
        p_notes: params.notes,
      });
      if (error) throw error;
      return data as PaymentSubmission;
    }
    return Engine.submitPaymentEvidence(params);
  },

  async resubmitRequest(
    requestId: string,
    studentId: string,
    comments: string,
    targetAuthority?: 'faculty' | 'library' | 'accounts' | 'lab' | 'hod'
  ): Promise<NoDueRequest> {
    if (isLiveSupabaseConfigured) {
      const { data, error } = await supabase.rpc('resubmit_clearance_request', {
        p_request_id: requestId,
        p_student_id: studentId,
        p_comments: comments,
        p_target_authority: targetAuthority || null,
      });
      if (error) throw error;
      return data as NoDueRequest;
    }
    return Engine.resubmitRequest(requestId, studentId, comments, targetAuthority);
  },

  // ----------------------------------------------------------------------------
  // FACULTY MODULE (Section 6 & 7 & 32.C)
  // ----------------------------------------------------------------------------
  async getFacultyDashboardData(facultyId: string) {
    const faculty = Engine.getProfileById(facultyId);
    if (!faculty || (faculty.role !== 'faculty' && faculty.role !== 'hod')) {
      return {
        requests: [],
        subjectRequests: [],
        academicRecords: [],
        pendingPayments: [],
        students: [],
        subjectAttendanceRecords: [],
        pendingSubjectTasks: [],
        completedSubjectTasks: [],
        rejectedSubjectTasks: [],
        teacherDecisions: [],
        reviewTasks: [],
        facultyAssignments: [],
        independentRequestStatuses: {} as Record<string, IndependentTeacherRequestSummary>,
      };
    }
    const facultyRequests = Engine.getRequestsForFaculty(facultyId);
    const subjectAttendanceRecords = Engine.getSubjectAttendanceForFaculty(facultyId);
    const {
      pendingTasks: pendingSubjectTasks,
      completedTasks: completedSubjectTasks,
      rejectedTasks: rejectedSubjectTasks,
      approvalHistory: teacherDecisions,
    } = Engine.getIndependentTeacherTasks(facultyId);

    const subjectRequestIds = new Set(subjectAttendanceRecords.map((s) => s.request_id));
    const sanitizeReqForFaculty = (req: NoDueRequest): NoDueRequest => ({
      ...req,
      subject_selections: req.subject_selections
        ? req.subject_selections.filter((sel) => sel.faculty_id === facultyId)
        : undefined,
      faculty_assignments: req.faculty_assignments
        ? req.faculty_assignments.filter((a) => a.faculty_id === facultyId)
        : undefined,
      faculty_review_tasks: req.faculty_review_tasks
        ? req.faculty_review_tasks.filter((t) => t.faculty_id === facultyId)
        : undefined,
      rejections: req.rejections
        ? req.rejections.filter(
          (rej) => rej.authority_or_stage !== 'faculty' || rej.rejected_by === facultyId
        )
        : undefined,
    });

    const sanitizedRequests = facultyRequests.map(sanitizeReqForFaculty);
    const subjectRequests = Engine.getRequests()
      .filter(
        (r) =>
          subjectRequestIds.has(r.id) &&
          Engine.isFacultyAuthorizedForStudentScope(faculty, r.department, undefined, r)
      )
      .map(sanitizeReqForFaculty);

    const assignedStudentIds = new Set(facultyRequests.map((r) => r.student_id));
    const subjectStudentIds = new Set(subjectAttendanceRecords.map((s) => s.student_id));
    const authorizedReqStudentIds = new Set([
      ...facultyRequests.map((r) => r.student_id),
      ...subjectRequests.map((r) => r.student_id),
    ]);
    const allProfiles = Engine.getProfiles();
    // Scope strictly to student records assigned via home department or active Admin cross-branch assignment
    const students = allProfiles.filter(
      (p) =>
        p.role === 'student' &&
        (authorizedReqStudentIds.has(p.id) ||
          (Engine.isDepartmentMatch(faculty.department_id || faculty.department, p.department_id || p.department) &&
            (p.assigned_faculty_id === facultyId || assignedStudentIds.has(p.id) || subjectStudentIds.has(p.id))))
    );
    const studentIds = new Set(students.map((s) => s.id));
    const facultyThreshold = Engine.getAttendanceThreshold();

    // Scope each student's academic summary strictly to THIS faculty member's assigned subjects
    // (preserving internal global records on Engine for HOD, Admin, Student, and routing gates)
    const academicRecords = Engine.getAcademicRecords()
      .filter((r) => studentIds.has(r.student_id))
      .map((rec) => {
        const mySubs = subjectAttendanceRecords.filter(
          (s) =>
            s.student_id === rec.student_id &&
            s.academic_year === rec.academic_year &&
            s.semester === rec.semester
        );
        if (mySubs.length === 0) {
          return {
            ...rec,
            pending_approval_subjects: [],
            subject_entries: [],
          };
        }

        const myEntered = mySubs.filter(
          (s) => s.status === 'ENTERED' && s.attendance_percentage !== null
        );
        const myApproved = mySubs.filter((s) => s.approval_status === 'APPROVED').length;
        const myPendingSubjects = mySubs
          .filter((s) => s.approval_status !== 'APPROVED')
          .map((s) => s.subject_name);
        const allMyEntered = myEntered.length === mySubs.length;
        const totalHeld = myEntered.reduce(
          (acc, s) => acc + (s.classes_held ?? (s as any).classes_conducted ?? 0),
          0
        );
        const totalAttended = myEntered.reduce(
          (acc, s) => acc + (s.classes_attended ?? 0),
          0
        );
        const myPct = allMyEntered
          ? totalHeld > 0
            ? Math.round((totalAttended / totalHeld) * 10000) / 100
            : Math.round(
              (myEntered.reduce((acc, s) => acc + (s.attendance_percentage || 0), 0) /
                myEntered.length) *
              100
            ) / 100
          : null;
        const myIsEligible = myPct !== null ? myPct >= facultyThreshold : null;

        return {
          ...rec,
          attendance_percentage: myPct,
          is_eligible: myIsEligible,
          attendance_status: (allMyEntered ? 'ENTERED' : 'AWAITING_FACULTY_ENTRY') as AttendanceStatusType,
          calculation_method: (totalHeld > 0 ? 'WEIGHTED_CLASS_COUNT' : 'AVERAGE_PERCENTAGE') as
            | 'WEIGHTED_CLASS_COUNT'
            | 'AVERAGE_PERCENTAGE',
          calculation_details: allMyEntered
            ? `My Subjects (${myApproved}/${mySubs.length} Approved): ${totalAttended} / ${totalHeld} classes across ${mySubs.length} assigned subject(s).`
            : `My Subjects: ${myEntered.length} of ${mySubs.length} assigned subject(s) entered.`,
          total_classes_held: totalHeld,
          total_classes_attended: totalAttended,
          subject_approvals_total: mySubs.length,
          subject_approvals_count: myApproved,
          all_subject_approvals_completed: mySubs.length > 0 && myApproved === mySubs.length,
          pending_approval_subjects: myPendingSubjects,
          subject_entries: mySubs,
        };
      });

    const facultyPayQueue = Engine.getDepartmentPaymentQueue(facultyId);
    const pendingPayments = facultyPayQueue.pendingPayments;

    const reviewTasks = Engine.getFacultyReviewTasks(facultyId);
    const facultyAssignments = Engine.getRequestFacultyAssignments(undefined, facultyId);
    const assignedSubjects = Engine.getTeacherAssignedSubjects(facultyId);

    const independentRequestStatuses: Record<string, IndependentTeacherRequestSummary> = {};
    [...sanitizedRequests, ...subjectRequests].forEach((r) => {
      if (!independentRequestStatuses[r.id]) {
        const summary = Engine.getTeacherRequestStatus(r.id, facultyId);
        if (summary) independentRequestStatuses[r.id] = summary;
      }
    });

    return {
      requests: sanitizedRequests,
      subjectRequests,
      academicRecords,
      pendingPayments,
      reviewedPayments: facultyPayQueue.reviewedPayments,
      paymentHistory: facultyPayQueue.allPayments,
      students,
      subjectAttendanceRecords,
      pendingSubjectTasks,
      completedSubjectTasks,
      rejectedSubjectTasks,
      teacherDecisions,
      reviewTasks,
      facultyAssignments,
      assignedSubjects,
      independentRequestStatuses,
      commonQr: Engine.getCommonPaymentQr(),
    };
  },

  async getSubjectAttendanceForStudent(
    studentId: string,
    requestIdOrYear?: string,
    semester?: number
  ): Promise<SubjectAttendanceRecord[]> {
    return Engine.getSubjectAttendanceForStudent(studentId, requestIdOrYear, semester);
  },

  async getSubjectAttendanceForFaculty(facultyId: string): Promise<SubjectAttendanceRecord[]> {
    return Engine.getSubjectAttendanceForFaculty(facultyId);
  },

  async recordSubjectAttendance(params: {
    subjectRecordId: string;
    attendancePercentage?: number;
    classesHeld?: number;
    classesAttended?: number;
    remarks?: string;
    facultyId: string;
  }): Promise<{ subjectRecord: SubjectAttendanceRecord; academicRecord: StudentAcademicRecord }> {
    return Engine.recordSubjectAttendance(params);
  },

  async processSubjectTeacherDecision(params: {
    subjectRecordId: string;
    facultyId: string;
    decision: 'APPROVE' | 'REJECT' | 'CORRECTION_REQUIRED';
    remarks?: string;
    rejectionCategory?: RejectionCategoryType;
  }): Promise<{ subjectRecord: SubjectAttendanceRecord; request: NoDueRequest }> {
    return withAsyncLock(`subject:${params.subjectRecordId}`, async () =>
      Engine.processSubjectTeacherDecision(params)
    );
  },

  async approveSubjectAttendance(
    subjectRecordId: string,
    facultyId: string,
    remarks?: string
  ): Promise<{ subjectRecord: SubjectAttendanceRecord; request: NoDueRequest }> {
    return withAsyncLock(`subject:${subjectRecordId}`, async () =>
      Engine.processSubjectTeacherDecision({
        subjectRecordId,
        facultyId,
        decision: 'APPROVE',
        remarks,
      })
    );
  },

  async rejectSubjectAttendance(
    subjectRecordId: string,
    facultyId: string,
    remarks?: string,
    rejectionCategory: RejectionCategoryType = 'other'
  ): Promise<{ subjectRecord: SubjectAttendanceRecord; request: NoDueRequest }> {
    return withAsyncLock(`subject:${subjectRecordId}`, async () =>
      Engine.processSubjectTeacherDecision({
        subjectRecordId,
        facultyId,
        decision: 'REJECT',
        remarks,
        rejectionCategory,
      })
    );
  },

  async requestSubjectAttendanceCorrection(
    subjectRecordId: string,
    facultyId: string,
    remarks?: string
  ): Promise<{ subjectRecord: SubjectAttendanceRecord; request: NoDueRequest }> {
    return withAsyncLock(`subject:${subjectRecordId}`, async () =>
      Engine.processSubjectTeacherDecision({
        subjectRecordId,
        facultyId,
        decision: 'CORRECTION_REQUIRED',
        remarks,
      })
    );
  },

  async getTeacherApprovalDecisions(
    requestId?: string,
    subjectRecordId?: string,
    facultyId?: string
  ): Promise<TeacherApprovalDecision[]> {
    return Engine.getTeacherApprovalDecisions(requestId, subjectRecordId, facultyId);
  },

  async getTeacherApprovalDecisionsForFaculty(facultyId: string): Promise<TeacherApprovalDecision[]> {
    return Engine.getTeacherApprovalDecisionsForFaculty(facultyId);
  },

  async getIndependentTeacherTasks(facultyId: string) {
    return Engine.getIndependentTeacherTasks(facultyId);
  },

  async recalculateOverallAttendance(
    studentId: string,
    academicYear: string,
    semester: number,
    requestId?: string
  ): Promise<StudentAcademicRecord> {
    return Engine.recalculateOverallAttendance(studentId, academicYear, semester, requestId);
  },

  async assignFacultyToRequest(requestId: string, facultyId: string, adminId: string, reason?: string): Promise<NoDueRequest> {
    return Engine.assignFacultyToRequest(requestId, facultyId, adminId, reason);
  },

  async startFacultyReview(requestId: string, facultyId: string): Promise<NoDueRequest> {
    return Engine.startFacultyReview(requestId, facultyId);
  },

  async reassignTeacher(params: {
    requestId: string;
    newFacultyId?: string;
    newFacultyIds?: string[];
    subjectAssignments?: SubjectTeacherSelection[];
    userId: string;
    role: 'student' | 'admin';
    reason?: string;
  }): Promise<{ request: NoDueRequest; record: any }> {
    return Engine.reassignTeacher(params);
  },

  async getSubjects(departmentIdOrName?: string, semester?: number, academicYear?: string): Promise<Subject[]> {
    return Engine.getSubjects(departmentIdOrName, semester, academicYear);
  },

  async createSubject(params: {
    code: string;
    name: string;
    departmentId: string;
    departmentName: string;
    semester: number;
    academicYear?: string;
    credits?: number;
  }): Promise<Subject> {
    return Engine.createSubject(params);
  },

  async assignFacultyToSubject(params: {
    facultyId: string;
    subjectId: string;
    semester?: number;
    academicYear?: string;
  }) {
    return Engine.assignFacultyToSubject(params);
  },

  async getStaffSubjectAssignments(facultyId?: string, subjectId?: string) {
    return Engine.getStaffSubjectAssignments(facultyId, subjectId);
  },

  async getRequestFacultyAssignments(requestId?: string, facultyId?: string) {
    return Engine.getRequestFacultyAssignments(requestId, facultyId);
  },

  async getFacultyReviewTasks(facultyId?: string, requestId?: string) {
    return Engine.getFacultyReviewTasks(facultyId, requestId);
  },

  async updateStudentAttendance(recordId: string, attendance: number, remarks: string, facultyId: string): Promise<StudentAcademicRecord> {
    return Engine.updateAcademicRecord(recordId, attendance, remarks, facultyId);
  },

  async approveFacultyAcademic(requestId: string, facultyId: string, remarks: string): Promise<NoDueRequest> {
    return withAsyncLock(`faculty:${requestId}`, async () =>
      Engine.verifyFacultyApproval(requestId, facultyId, remarks)
    );
  },

  async verifyFacultyApproval(requestId: string, facultyId: string, remarks: string): Promise<NoDueRequest> {
    return withAsyncLock(`faculty:${requestId}`, async () =>
      Engine.verifyFacultyApproval(requestId, facultyId, remarks)
    );
  },

  async routeRequestToDepartments(requestId: string, triggeredById: string): Promise<ClearanceItem[]> {
    return withAsyncLock(`route:${requestId}`, async () => {
      if (isLiveSupabaseConfigured) {
        const { error } = await supabase.rpc('route_request_to_departments', {
          p_request_id: requestId,
          p_triggered_by: triggeredById,
        });
        if (error) throw error;
        const { data } = await supabase
          .from('clearance_items')
          .select('*')
          .eq('request_id', requestId);
        return (data || []) as ClearanceItem[];
      }
      return Engine.routeRequestToDepartments(requestId, triggeredById);
    });
  },

  async rejectFacultyAcademic(requestId: string, facultyId: string, category: RejectionCategoryType, explanation: string): Promise<NoDueRequest> {
    return withAsyncLock(`faculty:${requestId}`, async () =>
      Engine.rejectFacultyVerification(requestId, facultyId, category, explanation)
    );
  },

  async reviewLibraryPayment(params: {
    submissionId: string;
    reviewerId?: string;
    facultyId?: string;
    confirm: boolean;
    remarks?: string;
  }): Promise<PaymentSubmission> {
    const reviewerId = params.reviewerId || params.facultyId || '';
    return withAsyncLock(`payment:${params.submissionId}`, async () =>
      Engine.reviewLibraryPayment({
        submissionId: params.submissionId,
        reviewerId,
        confirm: params.confirm,
        remarks: params.remarks,
      })
    );
  },

  async reviewAccountsPayment(params: {
    submissionId: string;
    reviewerId?: string;
    facultyId?: string;
    confirm: boolean;
    remarks?: string;
  }): Promise<PaymentSubmission> {
    const reviewerId = params.reviewerId || params.facultyId || '';
    return withAsyncLock(`payment:${params.submissionId}`, async () =>
      Engine.reviewAccountsPayment({
        submissionId: params.submissionId,
        reviewerId,
        confirm: params.confirm,
        remarks: params.remarks,
      })
    );
  },

  async reviewLabPayment(params: {
    submissionId: string;
    reviewerId?: string;
    facultyId?: string;
    confirm: boolean;
    remarks?: string;
  }): Promise<PaymentSubmission> {
    const reviewerId = params.reviewerId || params.facultyId || '';
    return withAsyncLock(`payment:${params.submissionId}`, async () =>
      Engine.reviewLabPayment({
        submissionId: params.submissionId,
        reviewerId,
        confirm: params.confirm,
        remarks: params.remarks,
      })
    );
  },

  async reviewPaymentEvidence(params: {
    submissionId: string;
    reviewerId: string;
    confirm: boolean;
    remarks?: string;
  }): Promise<PaymentSubmission> {
    return withAsyncLock(`payment:${params.submissionId}`, async () =>
      Engine.reviewPaymentEvidence(params)
    );
  },

  async verifyPaymentEvidence(params: {
    submissionId: string;
    facultyId: string;
    confirm: boolean;
    remarks?: string;
  }): Promise<PaymentSubmission> {
    return withAsyncLock(`payment:${params.submissionId}`, async () =>
      Engine.reviewPaymentEvidence({
        submissionId: params.submissionId,
        reviewerId: params.facultyId,
        confirm: params.confirm,
        remarks: params.remarks,
      })
    );
  },

  // ----------------------------------------------------------------------------
  // CLEARANCE AUTHORITIES (Independent Library, Accounts, Laboratory Desks)
  // ----------------------------------------------------------------------------
  async getLibraryClearanceData(userId?: string) {
    return Engine.getLibraryClearanceData(userId);
  },

  async getAccountsClearanceData(userId?: string) {
    return Engine.getAccountsClearanceData(userId);
  },

  async getLabClearanceData(userId?: string) {
    return Engine.getLabClearanceData(userId);
  },

  async getAuthorityClearanceData(authority: 'library' | 'accounts' | 'lab', userId?: string) {
    return Engine.getClearanceDataForAuthority(authority, userId);
  },

  async getDepartmentPaymentQueue(reviewerId: string) {
    return Engine.getDepartmentPaymentQueue(reviewerId);
  },

  async getActiveQrForDepartment(departmentIdOrName?: string) {
    return Engine.getActiveQrForDepartment(departmentIdOrName) || null;
  },

  async getActiveQrForAuthority(authority: AuthorityType, departmentIdOrName?: string) {
    return Engine.getActiveQrForAuthority(authority, departmentIdOrName) || null;
  },

  async getPaymentQrs(): Promise<PaymentQrConfig[]> {
    return Engine.getPaymentQrs();
  },

  async processLibraryDecision(params: {
    itemId: string;
    reviewerId: string;
    decision: 'approve' | 'reject';
    remarks: string;
    rejectionCategory?: RejectionCategoryType;
    paymentRequired?: boolean;
    paymentAmount?: number;
    paymentQrId?: string;
    paymentInstructions?: string;
  }): Promise<NoDueRequest> {
    return withAsyncLock(`library:${params.itemId}`, async () =>
      Engine.processLibraryDecision(params)
    );
  },

  async processAccountsDecision(params: {
    itemId: string;
    reviewerId: string;
    decision: 'approve' | 'reject';
    remarks: string;
    rejectionCategory?: RejectionCategoryType;
    paymentRequired?: boolean;
    paymentAmount?: number;
    paymentQrId?: string;
    paymentInstructions?: string;
  }): Promise<NoDueRequest> {
    return withAsyncLock(`accounts:${params.itemId}`, async () =>
      Engine.processAccountsDecision(params)
    );
  },

  async processLabDecision(params: {
    itemId: string;
    reviewerId: string;
    decision: 'approve' | 'reject';
    remarks: string;
    rejectionCategory?: RejectionCategoryType;
    paymentRequired?: boolean;
    paymentAmount?: number;
    paymentQrId?: string;
    paymentInstructions?: string;
  }): Promise<NoDueRequest> {
    return withAsyncLock(`lab:${params.itemId}`, async () =>
      Engine.processLabDecision(params)
    );
  },

  async processClearanceDecision(params: {
    itemId: string;
    reviewerId: string;
    decision: 'approve' | 'reject';
    remarks: string;
    rejectionCategory?: RejectionCategoryType;
    paymentRequired?: boolean;
    paymentAmount?: number;
    paymentQrId?: string;
    paymentInstructions?: string;
  }): Promise<NoDueRequest> {
    return withAsyncLock(`clearance:${params.itemId}`, async () =>
      Engine.processClearanceDecision(params)
    );
  },

  // ----------------------------------------------------------------------------
  // HOD MODULE (Section 6, 14 & 32.C)
  // ----------------------------------------------------------------------------
  async getHodDashboardData(hodId?: string): Promise<NoDueRequest[]> {
    if (!hodId) return Engine.getRequests();
    return Engine.getRequestsForHod(hodId);
  },

  async processHodFinalClearance(params: {
    requestId: string;
    hodId: string;
    decision: 'approve' | 'reject';
    remarks: string;
    rejectionCategory?: RejectionCategoryType;
  }): Promise<NoDueRequest> {
    return Engine.processHodFinalClearance(params);
  },

  async getCommonPaymentQr(): Promise<PaymentQrConfig | null> {
    return Engine.getCommonPaymentQr();
  },

  async saveCommonPaymentQr(
    params: {
      title?: string;
      upi_id: string;
      qr_image_url: string;
      instructions: string;
      account_details?: string;
      is_active?: boolean;
    },
    hodId: string
  ): Promise<PaymentQrConfig> {
    return Engine.saveCommonPaymentQr(params, hodId);
  },

  async getAuditLogs(): Promise<AuditLog[]> {
    return Engine.getAuditLogs();
  },

  async getAuditLogById(logId: string, adminId: string): Promise<AuditLog> {
    if (isLiveSupabaseConfigured) {
      const caller = adminId ? Engine.getProfileById(adminId) : undefined;
      if (!caller || caller.role !== 'admin' || !caller.is_active) {
        throw new Error('Unauthorized: Only active System Administrators may inspect detailed audit log records.');
      }
      const cleanId = typeof logId === 'string' ? logId.trim() : '';
      if (!cleanId) {
        throw new Error('Audit log ID is missing or invalid.');
      }
      const { data, error } = await supabase
        .from('audit_logs')
        .select('*')
        .eq('id', cleanId)
        .maybeSingle();
      if (error) {
        throw new Error(error.message || 'Failed to retrieve audit log details from database.');
      }
      if (data) {
        return {
          ...(data as AuditLog),
          previous_state: Engine.parseAuditStateValue((data as any).previous_state),
          new_state: Engine.parseAuditStateValue((data as any).new_state),
        };
      }
    }
    return Engine.getAuditLogById(logId, adminId);
  },

  // ----------------------------------------------------------------------------
  // ADMIN MODULE (Section 4, 11, 13)
  // ----------------------------------------------------------------------------
  async getAdminDashboardData() {
    return {
      profiles: Engine.getProfiles(),
      departments: Engine.getDepartments(),
      academicPeriods: Engine.getAcademicPeriods(),
      paymentQrs: Engine.getPaymentQrs(),
      commonQr: Engine.getCommonPaymentQr(),
      auditLogs: Engine.getAuditLogs(),
      settings: Engine.getSettings(),
      requests: Engine.getRequests(),
      subjectCreationRequests: Engine.getSubjectCreationRequests(),
    };
  },

  async toggleUserActive(userId: string, is_active: boolean, adminId: string): Promise<UserProfile> {
    return Engine.updateProfileStatus(userId, is_active, adminId);
  },

  async savePaymentQr(
    qr: Partial<PaymentQrConfig> & {
      authority: AuthorityType;
      title: string;
      upi_id: string;
      instructions: string;
    },
    actorId: string
  ): Promise<PaymentQrConfig> {
    return Engine.savePaymentQr(qr, actorId);
  },

  async removePaymentQr(qrId: string, actorId: string): Promise<PaymentQrConfig> {
    return Engine.removePaymentQr(qrId, actorId);
  },

  async togglePaymentQrActive(qrId: string, isActive: boolean, actorId: string): Promise<PaymentQrConfig> {
    return Engine.togglePaymentQrActive(qrId, isActive, actorId);
  },

  async getCondonationRule(): Promise<boolean> {
    return Engine.getCondonationRule();
  },

  async updateCondonationRule(allowed: boolean, adminId: string): Promise<boolean> {
    return Engine.updateCondonationRule(allowed, adminId);
  },

  // ----------------------------------------------------------------------------
  // PUBLIC VERIFICATION (Section 10)
  // ----------------------------------------------------------------------------
  async getPublicVerificationRecord(verificationId: string): Promise<PublicVerificationResult | null> {
    return Engine.getPublicVerification(verificationId);
  },

  // ----------------------------------------------------------------------------
  // NOTIFICATIONS (Section 14)
  // ----------------------------------------------------------------------------
  async getNotifications(userId: string): Promise<NotificationItem[]> {
    return Engine.getNotifications(userId);
  },

  async markNotificationAsRead(id: string): Promise<void> {
    Engine.markNotificationAsRead(id);
  },
};
