// ==============================================================================
// VERIFICATION TEST SUITE: TEACHER MANAGEMENT — MULTIPLE SUBJECT ASSIGNMENTS
// End-to-End Verification:
//   1. Multi-subject UI editor & subject-grouped FacultyDashboard checks
//   2. One teacher handling 1 subject, multiple subjects (same sem), and multiple semesters
//   3. Duplicate assignment rejection, department isolation & unverified hiding
//   4. Admin add / edit / remove subject assignments preserving existing history
//   5. Student selecting one teacher for multiple subjects -> separate tasks,
//      independent attendance/approval & separate approval history per subject
// ==============================================================================

import fs from 'fs';
import path from 'path';
import { Engine, initializeEngine } from '../src/services/store.ts';
import { api } from '../src/services/api.ts';

console.log('====================================================================');
console.log('VERIFICATION SUITE: TEACHER MULTI-SUBJECT ASSIGNMENTS');
console.log('====================================================================\n');

let passCount = 0;
let totalCount = 0;

function check(desc, condition, extra = '') {
  totalCount++;
  if (!condition) {
    console.error(`❌ [FAIL] ${desc}${extra ? ` -> ${extra}` : ''}`);
    throw new Error(`Failed: ${desc}`);
  }
  passCount++;
  console.log(`✅ [PASS] ${desc}${extra ? ` (${extra}` : ''}${extra ? ')' : ''}`);
}

async function expectError(desc, fn) {
  let rejected = false;
  try {
    await fn();
  } catch {
    rejected = true;
  }
  check(desc, rejected);
}

async function runTests() {
  initializeEngine();

  console.log('--- TEST GROUP 1: UI Structure & Grouped Teacher Dashboard ---');
  const loginSrc = fs.readFileSync(path.resolve('src/pages/Login.tsx'), 'utf-8');
  const adminSrc = fs.readFileSync(path.resolve('src/pages/AdminDashboard.tsx'), 'utf-8');
  const facSrc = fs.readFileSync(path.resolve('src/pages/FacultyDashboard.tsx'), 'utf-8');
  check('Login staff registration includes multi-subject assignments editor',
    loginSrc.includes('TeacherSubjectAssignmentsEditor') &&
    loginSrc.includes('staffRegSubjectAssignments')
  );
  check('AdminDashboard includes multi-subject assignment editor for provisioning & editing',
    adminSrc.includes('TeacherSubjectAssignmentsEditor') &&
    adminSrc.includes('editSubjectAssignments')
  );
  check('FacultyDashboard displays all assigned subjects & groups pending/completed/history by subject',
    facSrc.includes('Assigned Subjects:') &&
    facSrc.includes('Pending Subject Approval Tasks (Grouped by Subject)') &&
    facSrc.includes('Completed Subject Approvals (Grouped by Subject)') &&
    facSrc.includes('My Subject Approval History (Grouped by Subject)')
  );

  console.log('\n--- TEST GROUP 2: Teacher Registration Across Multiple Subjects & Semesters ---');
  const admin = Engine.getProfiles().find((p) => p.role === 'admin' && p.is_active) ||
    Engine.bootstrapInitialAdmin('admin@gmail.com', 'AdminPass@2026');
  const cseDept = Engine.getDepartments().find((d) => d.code === 'CSE') ||
    Engine.addDepartment('CSE', 'Computer Science and Engineering', admin.id);
  const meDept = Engine.getDepartments().find((d) => d.code === 'ME') ||
    Engine.addDepartment('ME', 'Mechanical Engineering', admin.id);

  // Duplicate subject during self-registration must fail
  await expectError('Rejects duplicate (subject, semester) assignment during staff registration', () =>
    api.registerStaff({
      fullName: 'Dup Reg Teacher',
      staffId: 'DUP-REG-01',
      email: 'dup.reg@cauvery.edu.in',
      password: 'Teacher@Pass2026',
      requestedRole: 'faculty',
      departmentId: cseDept.id,
      designation: 'Assistant Professor',
      subjectAssignments: [
        { subject_name: 'Operating Systems', semester: 5 },
        { subject_name: 'operating systems', semester: 5 },
      ],
    })
  );

  // Teacher 1 registers with ONE account for 3 subjects across Sem 5 & Sem 7
  const teacher1 = await api.registerStaff({
    fullName: 'Dr. Kavitha Rao (Multi-Sub)',
    staffId: 'CIT-CSE-MS01',
    email: 'kavitha.ms@cauvery.edu.in',
    password: 'Teacher@Pass2026',
    requestedRole: 'faculty',
    departmentId: cseDept.id,
    designation: 'Associate Professor',
    academicYear: '2026-2027',
    subjectAssignments: [
      { subject_name: 'Operating Systems (MS)', semester: 5 },
      { subject_name: 'Computer Networks (MS)', semester: 5 },
      { subject_name: 'Cloud Computing (MS)', semester: 7 },
    ],
  });

  // Check single account & hidden while UNVERIFIED
  check('Teacher 1 created as single profile with 3 subject_assignments',
    !!teacher1.id && teacher1.subject_assignments?.length === 3 && teacher1.is_verified === false
  );
  const sem5BeforeVerify = await api.getSubjectsWithEligibleTeachers(cseDept.id, 5, '2026-2027');
  const sem7BeforeVerify = await api.getSubjectsWithEligibleTeachers(cseDept.id, 7, '2026-2027');
  check('Unverified teacher is NOT selectable in Sem 5 or Sem 7',
    !sem5BeforeVerify.some((e) => e.teachers.some((t) => t.id === teacher1.id)) &&
    !sem7BeforeVerify.some((e) => e.teachers.some((t) => t.id === teacher1.id))
  );

  // Admin verifies Teacher 1
  await api.verifyStaffRole({ staffId: teacher1.id, adminId: admin.id });
  const t1SubjectsAfterVerify = await api.getTeacherAssignedSubjects(teacher1.id);
  check('After Admin verification, single Teacher 1 account holds 3 active subject assignments across Sem 5 & Sem 7',
    t1SubjectsAfterVerify.length === 3 &&
    Engine.getProfiles().filter((p) => p.email === 'kavitha.ms@cauvery.edu.in').length === 1
  );

  // Provision Teacher 2 (1 subject: DBMS Sem 5) & Teacher 3 (also teaches OS Sem 5)
  const teacher2 = await api.provisionStaff({
    fullName: 'Prof. Sunil Verma (MS DBMS)',
    email: 'sunil.ms@cauvery.edu.in',
    role: 'faculty',
    departmentId: cseDept.id,
    designation: 'Assistant Professor',
    password: 'Teacher@Pass2026',
    subjectAssignments: [{ subject_name: 'DBMS (MS)', semester: 5 }],
  }, admin.id);

  const teacher3 = await api.provisionStaff({
    fullName: 'Prof. Deepa Nair (MS OS)',
    email: 'deepa.ms@cauvery.edu.in',
    role: 'faculty',
    departmentId: cseDept.id,
    designation: 'Assistant Professor',
    password: 'Teacher@Pass2026',
    subjectAssignments: [{ subject_name: 'Operating Systems (MS)', semester: 5 }],
  }, admin.id);

  console.log('\n--- TEST GROUP 3: Admin Add, Edit, Remove & Backend Mapping Guards ---');
  const addedDist = await api.assignTeacherSubject({
    facultyId: teacher1.id,
    subjectName: 'Distributed Systems (MS)',
    semester: 7,
    academicYear: '2026-2027',
    adminId: admin.id,
  });
  check('Admin adds extra subject (Distributed Systems Sem 7) to Teacher 1',
    !!addedDist.id && (await api.getTeacherAssignedSubjects(teacher1.id)).length === 4
  );

  await expectError('Backend rejects duplicate assignment for same teacher, subject, semester', () =>
    api.assignTeacherSubject({
      facultyId: teacher1.id,
      subjectName: 'Operating Systems (MS)',
      semester: 5,
      academicYear: '2026-2027',
      adminId: admin.id,
    })
  );

  const meCatalogSub = Engine.createSubject({
    code: 'BME501',
    name: 'Thermodynamics (MS)',
    departmentId: meDept.id,
    departmentName: meDept.name,
    semester: 5,
    academicYear: '2026-2027',
  });
  await expectError('Non-Admin direct cross-branch assignment without Admin authorization is rejected', () =>
    Engine.assignFacultyToSubject({
      facultyId: teacher1.id,
      subjectId: meCatalogSub.id,
      semester: 5,
      academicYear: '2026-2027',
    })
  );
  const adminCrossAssign = await api.assignTeacherSubject({
    facultyId: teacher1.id,
    subjectName: 'Thermodynamics (MS)',
    semester: 5,
    departmentId: meDept.id,
    academicYear: '2026-2027',
    adminId: admin.id,
  });
  check('Admin can authorize cross-branch assignment cleanly when required', adminCrossAssign.department_id === meDept.id);
  await api.removeTeacherSubjectAssignment({ assignmentId: adminCrossAssign.id, adminId: admin.id });

  const removedRes = await api.removeTeacherSubjectAssignment({
    assignmentId: addedDist.id,
    adminId: admin.id,
  });
  check('Admin removes individual subject assignment cleanly without deleting teacher account',
    removedRes.removed.id === addedDist.id &&
    (await api.getTeacherAssignedSubjects(teacher1.id)).length === 3
  );

  console.log('\n--- TEST GROUP 4: Student Request Integration Across Multi-Subject Teachers ---');
  const sem5Catalog = await api.getSubjectsWithEligibleTeachers(cseDept.id, 5, '2026-2027');
  const sem7Catalog = await api.getSubjectsWithEligibleTeachers(cseDept.id, 7, '2026-2027');

  const osSem5 = sem5Catalog.find((e) => e.subject.name === 'Operating Systems (MS)');
  const cnSem5 = sem5Catalog.find((e) => e.subject.name === 'Computer Networks (MS)');
  const dbmsSem5 = sem5Catalog.find((e) => e.subject.name === 'DBMS (MS)');
  const cloudSem7 = sem7Catalog.find((e) => e.subject.name === 'Cloud Computing (MS)');

  check('Sem 5 OS shows BOTH eligible teachers (Teacher 1 & Teacher 3); CN shows Teacher 1; DBMS shows Teacher 2',
    osSem5?.teachers.length === 2 &&
    osSem5.teachers.some((t) => t.id === teacher1.id) &&
    osSem5.teachers.some((t) => t.id === teacher3.id) &&
    cnSem5?.teachers.length === 1 && cnSem5.teachers[0].id === teacher1.id &&
    dbmsSem5?.teachers.length === 1 && dbmsSem5.teachers[0].id === teacher2.id
  );
  check('Sem 7 shows Cloud Computing -> Teacher 1 and excludes Sem 5 subjects',
    !!cloudSem7 &&
    cloudSem7.teachers.length === 1 &&
    cloudSem7.teachers[0].id === teacher1.id &&
    !sem7Catalog.some((e) => e.subject.name === 'Operating Systems (MS)')
  );

  // Student A in Sem 5 picks Teacher 1 for BOTH OS & CN, and Teacher 2 for DBMS
  const stuSem5 = Engine.registerStudent({
    fullName: 'Rohan Sem5 Student',
    email: 'rohan.s5@cauvery.edu.in',
    studentId: '1CR24CS705',
    departmentId: cseDept.id,
    semester: 5,
    academicYear: '2026-2027',
    password: 'Student@Pass2026',
  });

  const reqSem5 = await api.createNoDueRequest({
    studentId: stuSem5.id,
    department: cseDept.name,
    academicYear: '2026-2027',
    semester: 5,
    subjectAssignments: [
      { subject_id: osSem5.subject.id, subject_code: osSem5.subject.code, subject_name: osSem5.subject.name, faculty_id: teacher1.id },
      { subject_id: cnSem5.subject.id, subject_code: cnSem5.subject.code, subject_name: cnSem5.subject.name, faculty_id: teacher1.id },
      { subject_id: dbmsSem5.subject.id, subject_code: dbmsSem5.subject.code, subject_name: dbmsSem5.subject.name, faculty_id: teacher2.id },
    ],
  });

  // Student B in Sem 7 picks Teacher 1 for Cloud Computing
  const stuSem7 = Engine.registerStudent({
    fullName: 'Meera Sem7 Student',
    email: 'meera.s7@cauvery.edu.in',
    studentId: '1CR23CS707',
    departmentId: cseDept.id,
    semester: 7,
    academicYear: '2026-2027',
    password: 'Student@Pass2026',
  });

  const reqSem7 = await api.createNoDueRequest({
    studentId: stuSem7.id,
    department: cseDept.name,
    academicYear: '2026-2027',
    semester: 7,
    subjectAssignments: [
      { subject_id: cloudSem7.subject.id, subject_code: cloudSem7.subject.code, subject_name: cloudSem7.subject.name, faculty_id: teacher1.id },
    ],
  });

  check('Request deduplicates assigned_faculty_ids while keeping separate per-subject tasks',
    reqSem5.assigned_faculty_ids?.length === 2 &&
    Engine.getFacultyReviewTasks(teacher1.id, reqSem5.id).filter((t) => t.task_type === 'subject_attendance').length === 2
  );

  const t1DashBefore = await api.getFacultyDashboardData(teacher1.id);
  const t3DashBefore = await api.getFacultyDashboardData(teacher3.id);
  check('Teacher 1 sees ALL 3 assigned subjects & ALL 3 pending tasks (Sem 5 OS, Sem 5 CN, Sem 7 Cloud)',
    t1DashBefore.assignedSubjects.length === 3 &&
    t1DashBefore.pendingSubjectTasks.length === 3 &&
    t3DashBefore.pendingSubjectTasks.length === 0
  );

  console.log('\n--- TEST GROUP 5: Independent Per-Subject Attendance, Approval, History & Continuity ---');
  const osTask = t1DashBefore.pendingSubjectTasks.find((t) => t.subject_name === osSem5.subject.name);
  const cnTask = t1DashBefore.pendingSubjectTasks.find((t) => t.subject_name === cnSem5.subject.name);
  const cloudTask = t1DashBefore.pendingSubjectTasks.find((t) => t.subject_name === cloudSem7.subject.name);

  // Teacher 1 enters & approves ONLY OS Sem 5
  await api.recordSubjectAttendance({
    subjectRecordId: osTask.id,
    classesHeld: 50,
    classesAttended: 46,
    facultyId: teacher1.id,
  });
  await api.approveSubjectAttendance(osTask.id, teacher1.id, 'OS Sem 5 approved independently.');

  const t1Mid = await api.getFacultyDashboardData(teacher1.id);
  const reqSem5Mid = Engine.getRequestById(reqSem5.id);
  check('Approving OS moves ONLY OS to Completed/History while CN Sem 5 & Cloud Sem 7 stay Pending',
    t1Mid.completedSubjectTasks.length === 1 &&
    t1Mid.completedSubjectTasks[0].id === osTask.id &&
    t1Mid.pendingSubjectTasks.length === 2 &&
    t1Mid.pendingSubjectTasks.some((t) => t.id === cnTask.id) &&
    t1Mid.pendingSubjectTasks.some((t) => t.id === cloudTask.id) &&
    t1Mid.teacherDecisions.length === 1 &&
    t1Mid.teacherDecisions[0].subject_name === osSem5.subject.name &&
    t1Mid.independentRequestStatuses[reqSem5.id]?.my_subjects_approved === 1 &&
    t1Mid.independentRequestStatuses[reqSem5.id]?.my_subjects_total === 2 &&
    t1Mid.independentRequestStatuses[reqSem5.id]?.teacher_status === 'PENDING' &&
    reqSem5Mid.faculty_status === 'PENDING' &&
    reqSem5Mid.status === 'PENDING_FACULTY_REVIEW'
  );

  // Teacher 1 approves CN Sem 5, Teacher 2 approves DBMS Sem 5
  await api.recordSubjectAttendance({
    subjectRecordId: cnTask.id,
    classesHeld: 50,
    classesAttended: 44,
    facultyId: teacher1.id,
  });
  await api.approveSubjectAttendance(cnTask.id, teacher1.id, 'CN Sem 5 approved.');

  const t2Dash = await api.getFacultyDashboardData(teacher2.id);
  const dbmsTask = t2Dash.pendingSubjectTasks[0];
  await api.recordSubjectAttendance({
    subjectRecordId: dbmsTask.id,
    classesHeld: 50,
    classesAttended: 45,
    facultyId: teacher2.id,
  });
  await api.approveSubjectAttendance(dbmsTask.id, teacher2.id, 'DBMS Sem 5 approved.');

  const t1AfterCn = await api.getFacultyDashboardData(teacher1.id);
  check('After T1 approves both Sem 5 subjects, T1 status is APPROVED for Sem 5 req & approval history tracks OS and CN separately',
    t1AfterCn.independentRequestStatuses[reqSem5.id]?.teacher_status === 'APPROVED' &&
    t1AfterCn.teacherDecisions.length === 2 &&
    t1AfterCn.completedSubjectTasks.filter((t) => t.request_id === reqSem5.id).length === 2 &&
    t1AfterCn.pendingSubjectTasks.some((t) => t.id === cloudTask.id)
  );

  // Admin removes Cloud Computing from Teacher 1's future assignments via updateStaffResponsibilities:
  // Verify existing OS & CN approval records/decisions stay preserved while future Sem 7 removes Teacher 1
  await api.updateStaffResponsibilities({
    staffId: teacher1.id,
    subjectAssignments: [
      { subject_name: 'Operating Systems (MS)', semester: 5 },
      { subject_name: 'Computer Networks (MS)', semester: 5 },
    ],
    adminId: admin.id,
  });

  const t1Final = await api.getFacultyDashboardData(teacher1.id);
  const sem7AfterRemoval = await api.getSubjectsWithEligibleTeachers(cseDept.id, 7, '2026-2027');
  check('Removing future assignment preserves existing approvals & decision history while removing teacher from future Sem 7 selection',
    t1Final.teacherDecisions.length === 2 &&
    t1Final.completedSubjectTasks.length === 2 &&
    t1Final.assignedSubjects.length === 2 &&
    !sem7AfterRemoval.some((e) => e.teachers.some((t) => t.id === teacher1.id)) &&
    !!Engine.getRequestById(reqSem7.id)
  );

  console.log(`\n🎉 ALL TEACHER MULTI-SUBJECT ASSIGNMENT TESTS PASSED (${passCount}/${totalCount} checks)!`);
}

runTests().catch((err) => {
  console.error('\n💥 Verification failed:', err);
  process.exit(1);
});
