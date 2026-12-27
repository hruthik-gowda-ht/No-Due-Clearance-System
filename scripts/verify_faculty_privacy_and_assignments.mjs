// ==============================================================================
// VERIFICATION: Faculty Privacy (No Emails on Student Side) &
// Admin-Controlled Multi-Branch / Multi-Subject Teacher Assignments
// ==============================================================================

import fs from 'fs';
import path from 'path';
import { api } from '../src/services/api.ts';
import { Engine, initializeEngine } from '../src/services/store.ts';

let passed = 0;
let failed = 0;

function check(label, condition, detail = '') {
  if (condition) {
    console.log(`PASS: ${label}`);
    passed++;
  } else {
    console.error(`FAIL: ${label}${detail ? ' -> ' + detail : ''}`);
    failed++;
  }
}

async function expectError(label, fn) {
  try {
    await fn();
    console.error(`FAIL: ${label} -> Expected an error, but succeeded`);
    failed++;
  } catch (err) {
    console.log(`PASS: ${label} (Blocked: ${err.message})`);
    passed++;
  }
}

async function run() {
  console.log('=== VERIFY FACULTY PRIVACY & ADMIN TEACHER SUBJECT ASSIGNMENTS ===\n');

  const newReqSrc = fs.readFileSync(path.resolve('src/pages/NewRequest.tsx'), 'utf-8');
  const studentDashSrc = fs.readFileSync(path.resolve('src/pages/StudentDashboard.tsx'), 'utf-8');
  const adminDashSrc = fs.readFileSync(path.resolve('src/pages/AdminDashboard.tsx'), 'utf-8');
  const assignPanelSrc = fs.readFileSync(path.resolve('src/components/TeacherAcademicAssignmentPanel.tsx'), 'utf-8');
  const sqlMig = fs.readFileSync(
    path.resolve('supabase/migrations/20261215000005_faculty_privacy_and_admin_subject_assignments.sql'),
    'utf-8'
  );

  check(
    'Student UI components (NewRequest.tsx & StudentDashboard.tsx) never display faculty email addresses',
    !newReqSrc.includes('.email') && !studentDashSrc.includes('.email')
  );
  check(
    'AdminDashboard includes dedicated Teacher Subject & Academic Assignment section & panel',
    adminDashSrc.includes('Teacher Subject &amp; Academic Assignment') &&
      adminDashSrc.includes('TeacherAcademicAssignmentPanel') &&
      assignPanelSrc.includes('Teacher Subject &amp; Academic Assignment')
  );
  check(
    'SQL migration enforces branch uniqueness, cross-branch admin validation, and student-safe RPC without emails',
    sqlMig.includes('staff_subject_assignments_unique_branch_period_key') &&
      sqlMig.includes('get_eligible_subject_teachers_for_student') &&
      sqlMig.includes('validate_staff_subject_assignment_integrity') &&
      sqlMig.includes('validate_subject_teacher_assignment')
  );

  initializeEngine();
  const admin =
    Engine.getProfiles().find((p) => p.role === 'admin' && p.is_active) ||
    Engine.bootstrapInitialAdmin('admin@cauvery.edu.in', 'AdminPass@2026!');
  const depts = Engine.getDepartments();
  const iseDept = depts.find((d) => d.code === 'ISE') || Engine.addDepartment('ISE', 'Information Science and Engineering', admin.id);
  const cseDept = depts.find((d) => d.code === 'CSE') || Engine.addDepartment('CSE', 'Computer Science and Engineering', admin.id);

  // Provision verified teachers with NO subjects initially so Admin controls every assignment
  const teacherA = await api.provisionStaff(
    {
      fullName: 'Teacher A (ISE CN & DBMS)',
      email: 'teachera.private@cauvery.edu.in',
      role: 'faculty',
      departmentId: iseDept.id,
      designation: 'Associate Professor',
      password: 'Teacher@Pass2026!',
    },
    admin.id
  );

  const teacherB = await api.provisionStaff(
    {
      fullName: 'Teacher B (CSE CN Home)',
      email: 'teacherb.private@cauvery.edu.in',
      role: 'faculty',
      departmentId: cseDept.id,
      designation: 'Assistant Professor',
      password: 'Teacher@Pass2026!',
    },
    admin.id
  );

  const teacherC = await api.provisionStaff(
    {
      fullName: 'Teacher C (ISE Sem 3 CN)',
      email: 'teacherc.private@cauvery.edu.in',
      role: 'faculty',
      departmentId: iseDept.id,
      designation: 'Assistant Professor',
      password: 'Teacher@Pass2026!',
    },
    admin.id
  );

  const teacherUnverified = await api.registerStaff({
    fullName: 'Teacher Unverified (Must Stay Hidden)',
    staffId: 'STF-UNVER-99',
    email: 'unverified.private@cauvery.edu.in',
    password: 'Teacher@Pass2026!',
    confirmPassword: 'Teacher@Pass2026!',
    requestedRole: 'faculty',
    departmentId: iseDept.id,
    designation: 'Lecturer',
    semester: 5,
    academicYear: '2026-2027',
    subjects: ['CN'],
  });

  const teacherUnassigned = await api.provisionStaff(
    {
      fullName: 'Teacher Unassigned Verified (No Subjects)',
      email: 'unassigned.private@cauvery.edu.in',
      role: 'faculty',
      departmentId: iseDept.id,
      designation: 'Lecturer',
      password: 'Teacher@Pass2026!',
    },
    admin.id
  );

  const teacherInactive = await api.provisionStaff(
    {
      fullName: 'Teacher Inactive (Must Stay Hidden)',
      email: 'inactive.private@cauvery.edu.in',
      role: 'faculty',
      departmentId: iseDept.id,
      designation: 'Professor',
      password: 'Teacher@Pass2026!',
      subjectAssignments: [
        { subject_name: 'CN', subject_code: 'BIS501', semester: 5, academic_year: '2026-2027' },
      ],
    },
    admin.id
  );
  Engine.updateProfileStatus(teacherInactive.id, false, admin.id);

  // Admin creates official teacher-subject mappings (using batch helper & single helper)
  const batchA = await api.saveTeacherSubjectAssignmentsBatch({
    facultyId: teacherA.id,
    departmentId: iseDept.id,
    academicYear: '2026-2027',
    semester: 5,
    subjects: [
      { subjectName: 'CN', subjectCode: 'BIS501' },
      { subjectName: 'DBMS', subjectCode: 'BIS502' },
    ],
    adminId: admin.id,
  });
  check('Admin batch-assigns Teacher A to CN and DBMS in ISE Sem 5 (2026-2027)', batchA.length === 2);

  const assignB = await api.assignTeacherSubject({
    facultyId: teacherB.id,
    departmentId: cseDept.id,
    subjectName: 'CN',
    subjectCode: 'BCS502',
    semester: 5,
    academicYear: '2026-2027',
    adminId: admin.id,
  });
  check('Admin assigns Teacher B to CN in CSE Sem 5 (2026-2027)', assignB.department_id === cseDept.id);

  const assignC = await api.assignTeacherSubject({
    facultyId: teacherC.id,
    departmentId: iseDept.id,
    subjectName: 'CN',
    subjectCode: 'BIS301',
    semester: 3,
    academicYear: '2026-2027',
    adminId: admin.id,
  });
  check('Admin assigns Teacher C to CN in ISE Sem 3 (2026-2027)', assignC.semester === 3);

  console.log('\n--- TEST 1: Duplicate & Authorization Guards ---');
  await expectError('Rejects duplicate assignment for Teacher A on CN in ISE Sem 5 (2026-2027)', () =>
    api.assignTeacherSubject({
      facultyId: teacherA.id,
      departmentId: iseDept.id,
      subjectName: 'CN',
      semester: 5,
      academicYear: '2026-2027',
      adminId: admin.id,
    })
  );

  await expectError('Rejects non-admin attempting to create subject assignment', () =>
    api.assignTeacherSubject({
      facultyId: teacherB.id,
      departmentId: iseDept.id,
      subjectName: 'CN',
      semester: 5,
      academicYear: '2026-2027',
      adminId: teacherA.id,
    })
  );

  await expectError('Rejects assigning subject to unverified faculty member', () =>
    api.assignTeacherSubject({
      facultyId: teacherUnverified.id,
      departmentId: iseDept.id,
      subjectName: 'DBMS',
      semester: 5,
      academicYear: '2026-2027',
      adminId: admin.id,
    })
  );

  console.log('\n--- TEST 2: Exact Scenario Visibility (ISE Sem 5 Student) ---');
  const iseStudent1 = await api.registerStudent({
    fullName: 'Ananya Rao (ISE Sem 5)',
    studentId: '1CR24IS001',
    departmentId: iseDept.id,
    semester: 5,
    academicYear: '2026-2027',
    password: 'Student@Pass2026!',
  });

  const iseSem5Subjects = await api.getSubjectsWithEligibleTeachers(iseDept.id, 5, '2026-2027');
  const iseCn = iseSem5Subjects.find((s) => s.subject.name === 'CN');
  const iseDbms = iseSem5Subjects.find((s) => s.subject.name === 'DBMS');

  check('ISE Sem 5 shows CN and DBMS', Boolean(iseCn && iseDbms) && iseSem5Subjects.length === 2);
  check(
    'ISE Sem 5 CN shows both active CN teachers across departments (Teacher A ISE & Teacher B CSE) and excludes Teacher C Sem 3, Unverified, Unassigned, Inactive',
    iseCn?.teachers.length === 2 &&
      iseCn.teachers.some((t) => t.id === teacherA.id) &&
      iseCn.teachers.some((t) => t.id === teacherB.id) &&
      !iseCn.teachers.some((t) =>
        [teacherC.id, teacherUnverified.id, teacherUnassigned.id, teacherInactive.id].includes(t.id)
      ),
    JSON.stringify(iseCn?.teachers)
  );
  check(
    'ISE Sem 5 DBMS shows ONLY Teacher A',
    iseDbms?.teachers.length === 1 && iseDbms.teachers[0].id === teacherA.id,
    JSON.stringify(iseDbms?.teachers)
  );

  // Also check wrong academic year returns empty / excludes 2026-2027 assignments
  const iseSem5PrevYear = await api.getSubjectsWithEligibleTeachers(iseDept.id, 5, '2024-2025');
  check('ISE Sem 5 in 2024-2025 does not leak 2026-2027 teachers', iseSem5PrevYear.length === 0);

  console.log('\n--- TEST 3: Zero Faculty Emails Exposed on Student-Facing APIs ---');
  const serializedSubjects = JSON.stringify(iseSem5Subjects);
  const facultyForDept = await api.getFacultyForDepartment(iseDept.id, {
    semester: 5,
    academic_year: '2026-2027',
  });
  const serializedDeptFaculty = JSON.stringify(facultyForDept);

  check(
    'Student subject-teacher API response contains zero "email" keys or email addresses',
    !serializedSubjects.includes('"email"') &&
      !serializedSubjects.includes('teachera.private@cauvery.edu.in') &&
      !serializedSubjects.includes('@cauvery.edu.in') &&
      iseCn?.teachers.every((t) => !('email' in t) && !('staff_id' in t))
  );
  check(
    'Student getFacultyForDepartment API response omits faculty emails and staff_ids',
    !serializedDeptFaculty.includes('"email"') &&
      !serializedDeptFaculty.includes('@cauvery.edu.in') &&
      facultyForDept.every((t) => !('email' in t) && !('staff_id' in t))
  );
  check(
    'Student getFacultyForDepartment includes ONLY actively assigned Teacher A (excludes B CSE, C Sem 3, Unverified, Unassigned, Inactive)',
    facultyForDept.length === 1 &&
      facultyForDept[0].id === teacherA.id &&
      !facultyForDept.some((t) =>
        [teacherB.id, teacherC.id, teacherUnverified.id, teacherUnassigned.id, teacherInactive.id].includes(t.id)
      )
  );

  // Admin view MUST still preserve emails
  const adminData = await api.getAdminDashboardData();
  const adminTeacherA = adminData.profiles.find((p) => p.id === teacherA.id);
  check('Admin still retains full visibility of faculty email addresses', adminTeacherA?.email === 'teachera.private@cauvery.edu.in');

  console.log('\n--- TEST 4: Student Request Submission & Historical Assignment Preservation ---');
  const req1 = await api.createNoDueRequest({
    studentId: iseStudent1.id,
    academicYear: '2026-2027',
    semester: 5,
    subjectAssignments: [
      { subject_id: iseCn.subject.id, subject_name: 'CN', faculty_id: teacherA.id },
      { subject_id: iseDbms.subject.id, subject_name: 'DBMS', faculty_id: teacherA.id },
    ],
  });
  const studentReqList = await api.getRequestsForStudent(iseStudent1.id);
  const serializedStudentReq = JSON.stringify(studentReqList);
  check('Student request response contains zero faculty email addresses', !serializedStudentReq.includes('teachera.private@cauvery.edu.in'));

  // Admin authorizes Teacher B (CSE home branch) cross-branch to ISE Sem 5 CN & adds Multiple Teachers option
  const crossAssignB = await api.assignTeacherSubject({
    facultyId: teacherB.id,
    departmentId: iseDept.id,
    subjectName: 'CN',
    subjectCode: 'BIS501',
    semester: 5,
    academicYear: '2026-2027',
    adminId: admin.id,
  });
  check('Admin successfully authorizes Teacher B (home CSE) to also teach CN in ISE Sem 5', crossAssignB.department_id === iseDept.id);

  // Multiple teachers per subject verified
  const iseSem5BothTeachers = await api.getSubjectsWithEligibleTeachers(iseDept.id, 5, '2026-2027');
  const cnBoth = iseSem5BothTeachers.find((s) => s.subject.name === 'CN');
  check(
    'Multiple verified Admin-assigned teachers appear for same subject (Teacher A & Teacher B on ISE CN)',
    cnBoth?.teachers.length === 2 &&
      cnBoth.teachers.some((t) => t.id === teacherA.id) &&
      cnBoth.teachers.some((t) => t.id === teacherB.id)
  );

  // Now Admin removes Teacher A from future ISE Sem 5 CN assignments
  const cnAssignA = batchA.find((a) => a.subject_name === 'CN');
  await api.removeTeacherSubjectAssignment({ assignmentId: cnAssignA.id, adminId: admin.id });

  const iseSem5AfterRemoval = await api.getSubjectsWithEligibleTeachers(iseDept.id, 5, '2026-2027');
  const cnAfterRemoval = iseSem5AfterRemoval.find((s) => s.subject.name === 'CN');
  check(
    'Future requests no longer show removed Teacher A on CN, showing ONLY Teacher B',
    cnAfterRemoval?.teachers.length === 1 && cnAfterRemoval.teachers[0].id === teacherB.id
  );

  // Existing Request 1 MUST still retain Teacher A and allow Teacher A to approve!
  const req1SubsBefore = await api.getSubjectAttendanceForStudent(iseStudent1.id, req1.id);
  const req1CnSub = req1SubsBefore.find((s) => s.subject_name === 'CN');
  check('Historical Request 1 preserves Teacher A assignment on CN cleanly', req1CnSub?.faculty_id === teacherA.id);

  await api.recordSubjectAttendance({
    subjectRecordId: req1CnSub.id,
    classesHeld: 50,
    classesAttended: 47,
    facultyId: teacherA.id,
  });
  const approvedReq1Cn = await api.approveSubjectAttendance(req1CnSub.id, teacherA.id);
  check(
    'Teacher A can still record attendance and approve historical Request 1 CN even after future assignment removal',
    approvedReq1Cn.subjectRecord.approval_status === 'APPROVED'
  );

  console.log('\n--- TEST 5: Student 2 Picks Cross-Branch Teacher B -> Full Approval Without Error ---');
  const iseStudent2 = await api.registerStudent({
    fullName: 'Vikram Menon (ISE Sem 5)',
    studentId: '1CR24IS002',
    departmentId: iseDept.id,
    semester: 5,
    academicYear: '2026-2027',
    password: 'Student@Pass2026!',
  });

  const dbmsAfterRemoval = iseSem5AfterRemoval.find((s) => s.subject.name === 'DBMS');
  const req2 = await api.createNoDueRequest({
    studentId: iseStudent2.id,
    academicYear: '2026-2027',
    semester: 5,
    subjectAssignments: [
      { subject_id: cnAfterRemoval.subject.id, subject_name: 'CN', faculty_id: teacherB.id },
      { subject_id: dbmsAfterRemoval.subject.id, subject_name: 'DBMS', faculty_id: teacherA.id },
    ],
  });
  check('ISE Student 2 successfully creates request selecting Admin-authorized cross-branch Teacher B for CN', !!req2.id);

  // Verify Teacher B dashboard sees ONLY Student 2's CN task
  const dashB = await api.getFacultyDashboardData(teacherB.id);
  check(
    'Cross-branch Teacher B dashboard includes Student 2 CN task & student record without department block',
    dashB.pendingSubjectTasks.some((t) => t.request_id === req2.id && t.subject_name === 'CN') &&
      dashB.students.some((s) => s.id === iseStudent2.id) &&
      !dashB.pendingSubjectTasks.some((t) => t.request_id === req1.id)
  );

  const req2Cn = dashB.pendingSubjectTasks.find((t) => t.request_id === req2.id && t.subject_name === 'CN');
  await api.recordSubjectAttendance({
    subjectRecordId: req2Cn.id,
    classesHeld: 40,
    classesAttended: 38,
    facultyId: teacherB.id,
  });
  const approvedReq2Cn = await api.approveSubjectAttendance(req2Cn.id, teacherB.id);
  check(
    'Cross-branch Teacher B successfully enters attendance and approves ISE CN subject without Access Denied',
    approvedReq2Cn.subjectRecord.approval_status === 'APPROVED' && approvedReq2Cn.request.faculty_status === 'PENDING'
  );

  // Verify Teacher B CANNOT touch Student 2's DBMS task (which belongs to Teacher A)
  const req2Subs = await api.getSubjectAttendanceForStudent(iseStudent2.id, req2.id);
  const req2Dbms = req2Subs.find((s) => s.subject_name === 'DBMS');
  await expectError('Cross-branch Teacher B cannot enter attendance on Student 2 DBMS assigned to Teacher A', () =>
    api.recordSubjectAttendance({
      subjectRecordId: req2Dbms.id,
      classesHeld: 40,
      classesAttended: 38,
      facultyId: teacherB.id,
    })
  );

  // Test deactivate/reactivate assignment toggle
  const toggledOffCross = await api.toggleTeacherSubjectAssignmentStatus({
    assignmentId: crossAssignB.id,
    isActive: false,
    adminId: admin.id,
  });
  const toggledOffCse = await api.toggleTeacherSubjectAssignmentStatus({
    assignmentId: assignB.id,
    isActive: false,
    adminId: admin.id,
  });
  check(
    'Admin can deactivate assignments without deleting records',
    toggledOffCross.is_active === false && toggledOffCse.is_active === false
  );
  const iseSem5AfterToggleOff = await api.getSubjectsWithEligibleTeachers(iseDept.id, 5, '2026-2027');
  check(
    'Deactivated teacher assignments disappear from future student CN selection',
    !iseSem5AfterToggleOff.find((s) => s.subject.name === 'CN')?.teachers.some((t) => t.id === teacherB.id)
  );

  const toggledOnCross = await api.toggleTeacherSubjectAssignmentStatus({
    assignmentId: crossAssignB.id,
    isActive: true,
    adminId: admin.id,
  });
  const toggledOnCse = await api.toggleTeacherSubjectAssignmentStatus({
    assignmentId: assignB.id,
    isActive: true,
    adminId: admin.id,
  });
  check(
    'Admin can re-activate assignments cleanly',
    toggledOnCross.is_active === true && toggledOnCse.is_active === true
  );

  // Verify unassigned CSE student cannot select ISE-only Teacher A without an assignment in CSE Sem 5
  const cseStudent = await api.registerStudent({
    fullName: 'Rohan CSE Sem 5',
    studentId: '1CR24CS801',
    departmentId: cseDept.id,
    semester: 5,
    academicYear: '2026-2027',
    password: 'Student@Pass2026!',
  });
  const cseSem5 = await api.getSubjectsWithEligibleTeachers(cseDept.id, 5, '2026-2027');
  const cseCn = cseSem5.find((s) => s.subject.name === 'CN');
  check(
    'CSE Sem 5 CN shows ONLY Teacher B and hides ISE Teacher A / Teacher C',
    cseCn?.teachers.length === 1 && cseCn.teachers[0].id === teacherB.id
  );
  await expectError('CSE student cannot force-submit ISE Teacher A on backend request creation', () =>
    api.createNoDueRequest({
      studentId: cseStudent.id,
      academicYear: '2026-2027',
      semester: 5,
      subjectAssignments: [
        { subject_id: cseCn.subject.id, subject_name: 'CN', faculty_id: teacherA.id },
      ],
    })
  );

  console.log(`\n=== SUMMARY: ${passed} Passed, ${failed} Failed ===`);
  if (failed > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Unhandled test error:', err);
  process.exit(1);
});
