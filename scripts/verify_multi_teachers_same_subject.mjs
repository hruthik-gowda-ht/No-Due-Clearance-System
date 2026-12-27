// ==============================================================================
// VERIFICATION SUITE: MULTIPLE TEACHERS FOR THE SAME SUBJECT
// Tests assigning multiple verified faculty members to the same subject (CN for
// ISE Semester 5, 2026-2027), registering a new ISE Sem 5 student, verifying all
// eligible teachers appear without email exposure, verifying independent
// checkbox selection in NewRequest.tsx, submitting with multiple teachers on one
// subject, verifying independent subject-wise attendance & approval gating, and
// verifying reassignment with multiple teachers per subject.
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
    console.error(`FAIL: ${label} -> expected error, but succeeded`);
    failed++;
  } catch (err) {
    console.log(`PASS: ${label} (${err.message})`);
    passed++;
  }
}

async function run() {
  console.log('=== VERIFY MULTIPLE TEACHERS FOR THE SAME SUBJECT ===\n');

  initializeEngine();

  const admin =
    Engine.getProfiles().find((p) => p.role === 'admin' && p.is_active) ||
    Engine.bootstrapInitialAdmin('admin@gmail.com', 'AdminPass@2026!');

  const depts = Engine.getDepartments();
  const iseDept = depts.find((d) => d.code === 'ISE');
  const cseDept = depts.find((d) => d.code === 'CSE');

  check('Departments ISE & CSE loaded', Boolean(iseDept && cseDept));

  // Create 3 verified faculty members & assign ALL 3 to Computer Networks (ISE Sem 5, 2026-2027)
  const madhushree = await api.provisionStaff(
    {
      fullName: 'Madhushree CS',
      email: 'madhushree.ise.multi@cauvery.edu.in',
      role: 'faculty',
      departmentId: iseDept.id,
      designation: 'Assistant Professor',
      password: 'Teacher@Pass2026!',
      academicYear: '2026-2027',
    },
    admin.id
  );
  const shivani = await api.provisionStaff(
    {
      fullName: 'Shivani Ms',
      email: 'shivani.ise.multi@cauvery.edu.in',
      role: 'faculty',
      departmentId: iseDept.id,
      designation: 'Assistant Professor',
      password: 'Teacher@Pass2026!',
      academicYear: '2026-2027',
    },
    admin.id
  );
  const teacherC = await api.provisionStaff(
    {
      fullName: 'Teacher C',
      email: 'teacherc.ise.multi@cauvery.edu.in',
      role: 'faculty',
      departmentId: iseDept.id,
      designation: 'Associate Professor',
      password: 'Teacher@Pass2026!',
      academicYear: '2026-2027',
    },
    admin.id
  );

  // Assign all 3 to CN (ISE Sem 5, 2026-2027); Madhushree also handles DBMS
  await api.saveTeacherSubjectAssignmentsBatch({
    facultyId: madhushree.id,
    departmentId: iseDept.id,
    academicYear: '2026-2027',
    semester: 5,
    subjects: [
      { subjectName: 'Computer Networks', subjectCode: 'BIS502' },
      { subjectName: 'DBMS', subjectCode: 'BIS503' },
    ],
    adminId: admin.id,
  });
  await api.saveTeacherSubjectAssignmentsBatch({
    facultyId: shivani.id,
    departmentId: iseDept.id,
    academicYear: '2026-2027',
    semester: 5,
    subjects: [{ subjectName: 'Computer Networks', subjectCode: 'BIS502' }],
    adminId: admin.id,
  });
  await api.saveTeacherSubjectAssignmentsBatch({
    facultyId: teacherC.id,
    departmentId: iseDept.id,
    academicYear: '2026-2027',
    semester: 5,
    subjects: [{ subjectName: 'Computer Networks', subjectCode: 'BIS502' }],
    adminId: admin.id,
  });

  // Duplicate Admin assignment prevention check
  await expectError('Admin prevents duplicate assignment of same teacher to CN (ISE Sem 5, 2026-2027)', () =>
    api.assignTeacherSubject({
      facultyId: shivani.id,
      departmentId: iseDept.id,
      academicYear: '2026-2027',
      semester: 5,
      subjectName: 'Computer Networks',
      adminId: admin.id,
    })
  );

  // Create exclusions: CSE Sem 5 CN teacher, ISE Sem 3 CN teacher, unverified ISE Sem 5 CN teacher
  const cseCnTeacher = await api.provisionStaff(
    {
      fullName: 'Prof. CSE Branch CN',
      email: 'cse.cn.excl@cauvery.edu.in',
      role: 'faculty',
      departmentId: cseDept.id,
      password: 'Teacher@Pass2026!',
      academicYear: '2026-2027',
    },
    admin.id
  );
  await api.assignTeacherSubject({
    facultyId: cseCnTeacher.id,
    departmentId: cseDept.id,
    academicYear: '2026-2027',
    semester: 5,
    subjectName: 'Computer Networks',
    adminId: admin.id,
  });

  const iseSem3Teacher = await api.provisionStaff(
    {
      fullName: 'Prof. ISE Sem 3 Only',
      email: 'ise.sem3.excl@cauvery.edu.in',
      role: 'faculty',
      departmentId: iseDept.id,
      password: 'Teacher@Pass2026!',
      academicYear: '2026-2027',
    },
    admin.id
  );
  await api.assignTeacherSubject({
    facultyId: iseSem3Teacher.id,
    departmentId: iseDept.id,
    academicYear: '2026-2027',
    semester: 3,
    subjectName: 'Computer Networks',
    adminId: admin.id,
  });

  const unverifiedTeacher = await api.registerStaff({
    fullName: 'Pending Verification Teacher',
    staffId: 'CIT-UNVER-99',
    email: 'pending.ise@cauvery.edu.in',
    designation: 'Lecturer',
    requestedRole: 'faculty',
    departmentId: iseDept.id,
    password: 'Teacher@Pass2026!',
    confirmPassword: 'Teacher@Pass2026!',
    subjects: ['Computer Networks'],
    semester: 5,
    academicYear: '2026-2027',
  });

  // Register a brand new ISE Sem 5 (2026-2027) student
  const newStudent = await api.registerStudent({
    fullName: 'Ananya ISE Multi',
    studentId: `4CA24IS9${Math.floor(10 + Math.random() * 89)}`,
    email: `ananya.isemulti.${Date.now()}@cauvery.edu.in`,
    departmentId: iseDept.id,
    semester: 5,
    academicYear: '2026-2027',
    password: 'Student@Pass2026!',
  });

  const loggedStudent = await api.loginWithStudentId(newStudent.student_id, 'Student@Pass2026!');
  const eligible = await api.getSubjectsWithEligibleTeachers(
    loggedStudent.department_id || loggedStudent.department,
    loggedStudent.semester || 5,
    loggedStudent.academic_year || '2026-2027',
    loggedStudent.department
  );

  const cnEntry = eligible.find((e) => e.subject.name.toLowerCase() === 'computer networks');
  const dbmsEntry = eligible.find((e) => e.subject.name.toLowerCase() === 'dbms');

  check('CN subject appears with all 3 active verified ISE Sem 5 teachers',
    Boolean(cnEntry) &&
      cnEntry.teachers.some((t) => t.id === madhushree.id) &&
      cnEntry.teachers.some((t) => t.id === shivani.id) &&
      cnEntry.teachers.some((t) => t.id === teacherC.id),
    `Found teachers: ${cnEntry?.teachers.map((t) => t.full_name).join(', ')}`
  );

  check('CN includes cross-department verified CN teacher (CSE CN) while excluding wrong-semester and unverified teachers',
    Boolean(cnEntry) &&
      cnEntry.teachers.some((t) => t.id === cseCnTeacher.id) &&
      !cnEntry.teachers.some((t) => t.id === iseSem3Teacher.id) &&
      !cnEntry.teachers.some((t) => t.id === unverifiedTeacher.id)
  );

  check('Madhushree CS (multi-subject teacher) also appears under DBMS cleanly',
    Boolean(dbmsEntry) && dbmsEntry.teachers.some((t) => t.id === madhushree.id)
  );

  const serializedTeachers = JSON.stringify(eligible);
  check('Zero faculty email addresses are exposed in student-facing subject/teacher payloads',
    !serializedTeachers.includes('@cauvery.edu.in') &&
      eligible.every((e) => e.teachers.every((t) => !('email' in t)))
  );

  // Verify NewRequest.tsx renders independent per-teacher checkboxes without email display
  const newReqSrc = fs.readFileSync(path.resolve('src/pages/NewRequest.tsx'), 'utf-8');
  check('NewRequest.tsx supports independent checkbox selection per teacher on a subject',
    newReqSrc.includes('Record<string, string[]>') &&
      newReqSrc.includes('handleToggleTeacherForSubject(entry.subject.id, t.id)') &&
      newReqSrc.includes('type="checkbox"') &&
      !newReqSrc.includes('t.email')
  );

  // Ensure every non-CN/DBMS applicable subject (if any from defaults) is also satisfied cleanly
  const otherSubjects = eligible
    .filter(
      (e) =>
        e.subject.id !== cnEntry.subject.id &&
        e.subject.id !== dbmsEntry?.subject.id &&
        e.teachers.length > 0
    )
    .map((e) => ({
      subject_id: e.subject.id,
      subject_code: e.subject.code,
      subject_name: e.subject.name,
      faculty_id: e.teachers[0].id,
    }));

  // 1. Reject duplicate (CN, same teacher) pair even while allowing multiple distinct teachers on CN
  await expectError('Rejects selecting the SAME teacher twice for Computer Networks', () =>
    api.createNoDueRequest({
      studentId: loggedStudent.id,
      department: loggedStudent.department,
      academicYear: '2026-2027',
      semester: 5,
      subjectAssignments: [
        { subject_id: cnEntry.subject.id, subject_code: cnEntry.subject.code, subject_name: cnEntry.subject.name, faculty_id: madhushree.id },
        { subject_id: cnEntry.subject.id, subject_code: cnEntry.subject.code, subject_name: cnEntry.subject.name, faculty_id: madhushree.id },
        ...(dbmsEntry ? [{ subject_id: dbmsEntry.subject.id, subject_code: dbmsEntry.subject.code, subject_name: dbmsEntry.subject.name, faculty_id: madhushree.id }] : []),
        ...otherSubjects,
      ],
    })
  );

  // 2. Submit selecting 2 teachers on CN first, then use pre-review reassign to expand to ALL 3 teachers on CN
  const reqCreated = await api.createNoDueRequest({
    studentId: loggedStudent.id,
    department: loggedStudent.department,
    academicYear: '2026-2027',
    semester: 5,
    notes: 'Multi-teacher CN selection verification',
    subjectAssignments: [
      { subject_id: cnEntry.subject.id, subject_code: cnEntry.subject.code, subject_name: cnEntry.subject.name, faculty_id: madhushree.id },
      { subject_id: cnEntry.subject.id, subject_code: cnEntry.subject.code, subject_name: cnEntry.subject.name, faculty_id: shivani.id },
      ...(dbmsEntry ? [{ subject_id: dbmsEntry.subject.id, subject_code: dbmsEntry.subject.code, subject_name: dbmsEntry.subject.name, faculty_id: madhushree.id }] : []),
      ...otherSubjects,
    ],
  });

  const initialCnSubs = Engine.getSubjectAttendanceForStudent(loggedStudent.id, reqCreated.id).filter(
    (s) => s.subject_name.toLowerCase() === 'computer networks'
  );
  check('Selecting 2 teachers for CN created 2 independent CN subject-teacher tasks',
    initialCnSubs.length === 2 &&
      initialCnSubs.some((s) => s.faculty_id === madhushree.id) &&
      initialCnSubs.some((s) => s.faculty_id === shivani.id)
  );

  // Expand to all 3 teachers for CN via reassignTeacher before review begins
  const reassignAll3 = await api.reassignTeacher({
    requestId: reqCreated.id,
    subjectAssignments: [
      { subject_id: cnEntry.subject.id, subject_code: cnEntry.subject.code, subject_name: cnEntry.subject.name, faculty_id: madhushree.id },
      { subject_id: cnEntry.subject.id, subject_code: cnEntry.subject.code, subject_name: cnEntry.subject.name, faculty_id: shivani.id },
      { subject_id: cnEntry.subject.id, subject_code: cnEntry.subject.code, subject_name: cnEntry.subject.name, faculty_id: teacherC.id },
      ...(dbmsEntry ? [{ subject_id: dbmsEntry.subject.id, subject_code: dbmsEntry.subject.code, subject_name: dbmsEntry.subject.name, faculty_id: madhushree.id }] : []),
      ...otherSubjects,
    ],
    userId: loggedStudent.id,
    role: 'student',
    reason: 'Include all 3 Computer Networks teachers',
  });

  const allReqSubs = Engine.getSubjectAttendanceForStudent(loggedStudent.id, reqCreated.id);
  const allCnSubs = allReqSubs.filter((s) => s.subject_name.toLowerCase() === 'computer networks');
  check('All 3 teachers on CN now have separate SubjectAttendanceRecords on same request ID',
    reassignAll3.request.id === reqCreated.id &&
      allCnSubs.length === 3 &&
      allCnSubs.some((s) => s.faculty_id === madhushree.id) &&
      allCnSubs.some((s) => s.faculty_id === shivani.id) &&
      allCnSubs.some((s) => s.faculty_id === teacherC.id)
  );

  // Verify independent teacher approval flow
  const madhuTasks = await api.getFacultyDashboardData(madhushree.id);
  const shivaniTasks = await api.getFacultyDashboardData(shivani.id);
  const teacherCTasks = await api.getFacultyDashboardData(teacherC.id);

  check('Each of the 3 CN teachers sees their independent CN pending task (and Madhushree also sees DBMS)',
    madhuTasks.pendingSubjectTasks.some((t) => t.request_id === reqCreated.id && t.subject_name === 'Computer Networks') &&
      (!dbmsEntry || madhuTasks.pendingSubjectTasks.some((t) => t.request_id === reqCreated.id && t.subject_name === 'DBMS')) &&
      shivaniTasks.pendingSubjectTasks.some((t) => t.request_id === reqCreated.id && t.subject_name === 'Computer Networks') &&
      teacherCTasks.pendingSubjectTasks.some((t) => t.request_id === reqCreated.id && t.subject_name === 'Computer Networks')
  );

  // Approve every selected task step-by-step; overall faculty gate must stay PENDING until ALL are approved
  const madhuReqTasks = allReqSubs.filter((s) => s.faculty_id === madhushree.id);
  for (const subTask of madhuReqTasks) {
    await api.recordSubjectAttendance({
      subjectRecordId: subTask.id,
      classesHeld: 40,
      classesAttended: 36,
      facultyId: madhushree.id,
    });
    await api.approveSubjectAttendance(subTask.id, madhushree.id, 'Approved by Madhushree CS');
  }

  const after1stTeacher = Engine.getRequestById(reqCreated.id);
  const shivaniMid = await api.getFacultyDashboardData(shivani.id);
  const madhuMid = await api.getFacultyDashboardData(madhushree.id);
  check('After Teacher 1 approves CN: Teacher 1 sees Completed; Shivani still Pending; overall request still PENDING_FACULTY_REVIEW',
    madhuMid.pendingSubjectTasks.filter((t) => t.request_id === reqCreated.id).length === 0 &&
      madhuMid.completedSubjectTasks.filter((t) => t.request_id === reqCreated.id).length === madhuReqTasks.length &&
      shivaniMid.pendingSubjectTasks.filter((t) => t.request_id === reqCreated.id).length === 1 &&
      after1stTeacher.faculty_status === 'PENDING' &&
      after1stTeacher.status === 'PENDING_FACULTY_REVIEW'
  );

  const shivaniSub = allCnSubs.find((s) => s.faculty_id === shivani.id);
  await api.recordSubjectAttendance({
    subjectRecordId: shivaniSub.id,
    classesHeld: 40,
    classesAttended: 38,
    facultyId: shivani.id,
  });
  await api.approveSubjectAttendance(shivaniSub.id, shivani.id, 'Approved by Shivani Ms');

  const after2ndTeacher = Engine.getRequestById(reqCreated.id);
  check('After Teacher 2 approves CN while Teacher 3 still pending: overall request still PENDING_FACULTY_REVIEW',
    after2ndTeacher.faculty_status === 'PENDING' &&
      after2ndTeacher.status === 'PENDING_FACULTY_REVIEW'
  );

  // Approve any remaining non-CN/otherSubjects tasks first, then approve Teacher C as final gate
  const otherSubRecords = allReqSubs.filter(
    (s) => s.faculty_id !== madhushree.id && s.faculty_id !== shivani.id && s.faculty_id !== teacherC.id
  );
  for (const s of otherSubRecords) {
    await api.recordSubjectAttendance({
      subjectRecordId: s.id,
      classesHeld: 40,
      classesAttended: 36,
      facultyId: s.faculty_id,
    });
    await api.approveSubjectAttendance(s.id, s.faculty_id, 'Approved');
  }

  const teacherCSub = allCnSubs.find((s) => s.faculty_id === teacherC.id);
  await api.recordSubjectAttendance({
    subjectRecordId: teacherCSub.id,
    classesHeld: 40,
    classesAttended: 37,
    facultyId: teacherC.id,
  });
  const finalApproveRes = await api.approveSubjectAttendance(teacherCSub.id, teacherC.id, 'Approved by Teacher C');

  const clearedItems = Engine.getClearanceItems(reqCreated.id);
  check('Once ALL 3 CN teachers approve: faculty_status APPROVED & auto-routed to Library, Accounts, and Lab',
    finalApproveRes.request.faculty_status === 'APPROVED' &&
      clearedItems.some((c) => c.authority === 'library') &&
      clearedItems.some((c) => c.authority === 'accounts') &&
      clearedItems.some((c) => c.authority === 'lab')
  );

  // Also test a separate new student picking only 1 teacher (no auto-select of remaining 2 teachers)
  const soloStudent = await api.registerStudent({
    fullName: 'Vikram ISE Solo',
    studentId: `4CA24IS8${Math.floor(10 + Math.random() * 89)}`,
    email: `vikram.solo.${Date.now()}@cauvery.edu.in`,
    departmentId: iseDept.id,
    semester: 5,
    academicYear: '2026-2027',
    password: 'Student@Pass2026!',
  });

  const soloReq = await api.createNoDueRequest({
    studentId: soloStudent.id,
    department: soloStudent.department,
    academicYear: '2026-2027',
    semester: 5,
    subjectAssignments: [
      { subject_id: cnEntry.subject.id, subject_code: cnEntry.subject.code, subject_name: cnEntry.subject.name, faculty_id: shivani.id },
      ...(dbmsEntry ? [{ subject_id: dbmsEntry.subject.id, subject_code: dbmsEntry.subject.code, subject_name: dbmsEntry.subject.name, faculty_id: madhushree.id }] : []),
      ...otherSubjects,
    ],
  });

  const soloCnSubs = Engine.getSubjectAttendanceForStudent(soloStudent.id, soloReq.id).filter(
    (s) => s.subject_name.toLowerCase() === 'computer networks'
  );
  check('Selecting 1 teacher for CN does NOT auto-select or assign the other 2 CN teachers',
    soloCnSubs.length === 1 && soloCnSubs[0].faculty_id === shivani.id
  );

  console.log(`\n=== SUMMARY: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
