// ==============================================================================
// VERIFICATION SUITE: NEW STUDENT TEACHER VISIBILITY & STUDENT PROFILE UI
// Covers Issue 1 (existing vs newly registered student visibility, legacy
// verified faculty backfill, en-dash academic year & department variants)
// and Issue 2 (Advisor removed from StudentDashboard profile header).
// ==============================================================================

import fs from 'fs';
import path from 'path';
import { api } from '../src/services/api.ts';
import { Engine, STORAGE_KEYS, initializeEngine } from '../src/services/store.ts';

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

async function run() {
  console.log('=== VERIFY NEW STUDENT VISIBILITY & ADVISOR REMOVAL ===\n');

  // Issue 2 check: StudentDashboard profile header no longer displays Advisor: <name>
  const studentDashSrc = fs.readFileSync(path.resolve('src/pages/StudentDashboard.tsx'), 'utf-8');
  const profileSection = studentDashSrc.slice(
    studentDashSrc.indexOf('{/* 1. Student Identity & Attendance Banner */}'),
    studentDashSrc.indexOf('{/* 2. Active Request Section */}')
  );
  check(
    'Student profile banner in StudentDashboard.tsx no longer renders Advisor label or advisor name',
    profileSection.length > 0 &&
      !profileSection.includes('Advisor:') &&
      !profileSection.includes('user.assigned_faculty_name') &&
      profileSection.includes('{user.department}') &&
      profileSection.includes('Semester {user.semester || 5}')
  );

  // Issue 1 setup
  initializeEngine();
  const admin =
    Engine.getProfiles().find((p) => p.role === 'admin' && p.is_active) ||
    Engine.bootstrapInitialAdmin('admin@gmail.com', 'AdminPass@2026!');
  const depts = Engine.getDepartments();
  const iseDept = depts.find((d) => d.code === 'ISE');
  const cseDept = depts.find((d) => d.code === 'CSE');

  // 1. Existing verified faculty account (Shivani Ms) already assigned via Admin
  const shivani = await api.provisionStaff(
    {
      fullName: 'Shivani Ms',
      email: 'shivani.ise@cauvery.edu.in',
      role: 'faculty',
      departmentId: iseDept.id,
      designation: 'Assistant Professor',
      password: 'Teacher@Pass2026!',
      academicYear: '2026-2027',
    },
    admin.id
  );
  const adminAssigned = await api.saveTeacherSubjectAssignmentsBatch({
    facultyId: shivani.id,
    departmentId: iseDept.id,
    academicYear: '2026-2027',
    semester: 5,
    subjects: [
      { subjectName: 'Computer Networks', subjectCode: 'BIS502' },
      { subjectName: 'Database Management Systems', subjectCode: 'BIS503' },
    ],
    adminId: admin.id,
  });
  check('Pre-existing Admin teacher assignment exists for Shivani Ms (ISE Sem 5, 2026-2027)', adminAssigned.length === 2);

  // 2. Simulate an older verified faculty profile created before STAFF_SUBJECT_ASSIGNMENTS sync
  //    to prove existing browser localStorage faculty data is automatically preserved & visible
  const legacyTeacher = {
    id: 'usr-fac-legacy-ise-01',
    role: 'faculty',
    full_name: 'Prof. Legacy Verified ISE',
    email: 'legacy.ise@cauvery.edu.in',
    staff_id: 'CIT-FAC-LEG1',
    designation: 'Associate Professor',
    department: 'Information Science and Engineering', // note 'and' variant!
    department_id: iseDept.id,
    academic_year: '2026–2027', // note en-dash U+2013!
    semester: 5,
    subjects: ['Software Engineering'],
    subject_assignments: [
      {
        subject_name: 'Software Engineering',
        subject_code: 'BIS501',
        semester: 5,
        academic_year: '2026–2027',
      },
    ],
    is_active: true,
    is_verified: true,
    verification_status: 'VERIFIED',
    created_at: new Date().toISOString(),
  };
  const profilesWithLegacy = Engine.getProfiles();
  profilesWithLegacy.push(legacyTeacher);
  // Write via existing registration list preservation
  await api.registerStaff({
    fullName: 'Unverified ISE Faculty',
    staffId: 'CIT-UNVER-ISE',
    email: 'unver.ise@cauvery.edu.in',
    password: 'Teacher@Pass2026!',
    confirmPassword: 'Teacher@Pass2026!',
    requestedRole: 'faculty',
    departmentId: iseDept.id,
    designation: 'Lecturer',
    semester: 5,
    academicYear: '2026-2027',
    subjects: ['Computer Networks'],
  });
  // Provision CSE Sem 5 & ISE Sem 3 teachers (must never show to ISE Sem 5 students)
  const cseTeacher = await api.provisionStaff(
    {
      fullName: 'Prof. CSE Sem 5 Only',
      email: 'cse.only@cauvery.edu.in',
      role: 'faculty',
      departmentId: cseDept.id,
      designation: 'Assistant Professor',
      password: 'Teacher@Pass2026!',
      subjectAssignments: [{ subject_name: 'Compiler Design', subject_code: 'BCS504', semester: 5 }],
    },
    admin.id
  );
  const iseSem3Teacher = await api.provisionStaff(
    {
      fullName: 'Prof. ISE Sem 3 Only',
      email: 'ise.sem3@cauvery.edu.in',
      role: 'faculty',
      departmentId: iseDept.id,
      designation: 'Assistant Professor',
      password: 'Teacher@Pass2026!',
      subjectAssignments: [{ subject_name: 'Data Structures', subject_code: 'BIS301', semester: 3 }],
    },
    admin.id
  );
  // Inject legacy verified faculty directly via profiles storage key as pre-upgrade browser storage
  const rawStored = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEYS.PROFILES) : null;
  if (rawStored) {
    const parsed = JSON.parse(rawStored);
    parsed.push(legacyTeacher);
    localStorage.setItem(STORAGE_KEYS.PROFILES, JSON.stringify(parsed));
  } else {
    // memoryStore path: assign via initialize/update fallback check via API not touching internal map directly;
    // register + admin verify with en-dash / 'and' simulates legacy catalog perfectly too!
    const l2 = await api.registerStaff({
      fullName: 'Prof. Legacy Verified ISE',
      staffId: 'CIT-FAC-LEG1',
      email: 'legacy.ise@cauvery.edu.in',
      password: 'Teacher@Pass2026!',
      confirmPassword: 'Teacher@Pass2026!',
      requestedRole: 'faculty',
      departmentId: iseDept.id,
      designation: 'Associate Professor',
      academicYear: '2026–2027',
      semester: 5,
      subjectAssignments: [{ subject_name: 'Software Engineering', subject_code: 'BIS501', semester: 5, academic_year: '2026–2027' }],
    });
    await api.verifyStaffRole({ staffId: l2.id, adminId: admin.id });
  }

  // 3. Existing student account (provisioned earlier) vs Brand-new registered student account
  const existingStudent = Engine.provisionStudent(
    {
      fullName: 'Existing Student ISE',
      studentId: '1CR24IS010',
      departmentId: iseDept.id,
      semester: 5,
      initialAttendance: 90,
      facultyId: shivani.id,
    },
    admin.id
  );
  // Backend still preserves advisor info in database (Issue 2 rule)
  check(
    'Backend profile retains advisor info in database while UI hides it',
    existingStudent.assigned_faculty_id === shivani.id && existingStudent.assigned_faculty_name === 'Shivani Ms'
  );

  // Register a completely NEW student account matching ISE, Sem 5, Academic Year 2026–2027 (with en-dash!)
  const registeredNewStudent = await api.registerStudent({
    fullName: 'Rakshith New Student',
    studentId: '1CR24IS999',
    departmentId: iseDept.id,
    semester: 5,
    academicYear: '2026–2027', // en-dash variant tested end-to-end!
    password: 'Student@Pass2026!',
  });

  // Log in using the new student account
  const loggedInNewStudent = await api.loginWithStudentId('1CR24IS999', 'Student@Pass2026!');

  // Critical comparison: existing student vs newly registered student
  check(
    'Existing and newly registered students share canonical department, semester, academicYear, and active status',
    existingStudent.department_id === loggedInNewStudent.department_id &&
      existingStudent.department === loggedInNewStudent.department &&
      existingStudent.semester === loggedInNewStudent.semester &&
      loggedInNewStudent.academic_year === '2026-2027' &&
      loggedInNewStudent.is_active === true &&
      Boolean(registeredNewStudent.id === loggedInNewStudent.id)
  );

  const existingCatalog = await api.getSubjectsWithEligibleTeachers(
    existingStudent.department_id || existingStudent.department,
    existingStudent.semester || 5,
    existingStudent.academic_year || '2026-2027',
    existingStudent.department
  );
  const newStudentCatalog = await api.getSubjectsWithEligibleTeachers(
    loggedInNewStudent.department_id || loggedInNewStudent.department,
    loggedInNewStudent.semester || 5,
    loggedInNewStudent.academic_year || '2026-2027',
    loggedInNewStudent.department
  );

  check(
    'New student receives the EXACT same eligible subjects and teachers as existing student',
    existingCatalog.length >= 3 &&
      newStudentCatalog.length === existingCatalog.length &&
      newStudentCatalog.every((entry, i) => {
        const other = existingCatalog[i];
        return (
          entry.subject.name === other.subject.name &&
          entry.teachers.length === other.teachers.length &&
          entry.teachers.every((t, idx) => t.id === other.teachers[idx].id)
        );
      })
  );

  const cnBucket = newStudentCatalog.find((e) => e.subject.name === 'Computer Networks');
  const dbmsBucket = newStudentCatalog.find((e) => e.subject.name === 'Database Management Systems');
  const seBucket = newStudentCatalog.find((e) => e.subject.name === 'Software Engineering');

  check(
    'New student sees Shivani Ms on CN and DBMS plus Software Engineering teacher without duplicate accounts',
    cnBucket?.teachers.length === 1 &&
      cnBucket.teachers[0].id === shivani.id &&
      dbmsBucket?.teachers.length === 1 &&
      dbmsBucket.teachers[0].id === shivani.id &&
      seBucket?.teachers.length === 1 &&
      !cnBucket.teachers.some((t) => t.full_name === 'Unverified ISE Faculty')
  );

  // Verify faculty emails are NEVER exposed on student API responses
  const serializedNewCatalog = JSON.stringify(newStudentCatalog);
  check(
    'Student API payload exposes zero faculty email addresses',
    !serializedNewCatalog.includes('"email"') && !serializedNewCatalog.includes('@cauvery.edu.in')
  );

  // Verify department name '&' vs 'and' fallback works cleanly
  const byAltNameCatalog = await api.getSubjectsWithEligibleTeachers(
    'Information Science and Engineering',
    5,
    '2026–2027'
  );
  check('Department name alias ("and" vs "&") + en-dash year resolve identically', byAltNameCatalog.length === newStudentCatalog.length);

  // Submit clearance request as the NEW student selecting all subjects and assigned teachers
  const newReq = await api.createNoDueRequest({
    studentId: loggedInNewStudent.id,
    academicYear: loggedInNewStudent.academic_year || '2026-2027',
    semester: 5,
    subjectAssignments: newStudentCatalog.map((e) => ({
      subject_id: e.subject.id,
      subject_name: e.subject.name,
      faculty_id: e.teachers[0].id,
    })),
  });
  check(
    'Newly registered student successfully submits request with pre-existing assigned teachers',
    Boolean(newReq.id) && newReq.subject_selections?.length === 3
  );

  // Verify negative branch & semester isolation for new students
  const newCseStudent = await api.registerStudent({
    fullName: 'New CSE Student',
    studentId: '1CR24CS998',
    departmentId: cseDept.id,
    semester: 5,
    academicYear: '2026-2027',
    password: 'Student@Pass2026!',
  });
  const cseCatalog = await api.getSubjectsWithEligibleTeachers(
    newCseStudent.department_id,
    5,
    '2026-2027',
    newCseStudent.department
  );
  check(
    'New CSE Sem 5 student sees only CSE Sem 5 teacher and never ISE Shivani Ms or ISE Sem 3 teacher',
    cseCatalog.length === 1 &&
      cseCatalog[0].teachers[0].id === cseTeacher.id &&
      !JSON.stringify(cseCatalog).includes(shivani.id) &&
      !JSON.stringify(cseCatalog).includes(iseSem3Teacher.id)
  );

  // Deactivate one assignment and remove another -> ensure ensureVerifiedFacultyCatalogSynced does NOT resurrect removed/deactivated records
  const cnAssign = (await api.getTeacherAssignedSubjects(shivani.id)).find((a) => a.subject_name === 'Computer Networks');
  await api.toggleTeacherSubjectAssignmentStatus({ assignmentId: cnAssign.id, isActive: false, adminId: admin.id });
  const afterToggle = await api.getSubjectsWithEligibleTeachers(iseDept.id, 5, '2026-2027');
  check(
    'Deactivated assignment stays excluded after catalog sync (no resurrection)',
    !afterToggle.find((e) => e.subject.name === 'Computer Networks')?.teachers.some((t) => t.id === shivani.id)
  );

  console.log(`\nSUMMARY: ${passed} Passed, ${failed} Failed`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Unhandled test failure:', err);
  process.exit(1);
});
