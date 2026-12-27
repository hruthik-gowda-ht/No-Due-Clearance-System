// Verification script: Flexible Student Subject Selection & Cross-Department Teacher Filtering
import { api } from '../src/services/api';
import { Engine } from '../src/services/store';

let passed = 0;
let failed = 0;

function check(label, condition, details = '') {
  if (condition) {
    console.log(`PASS: ${label}`);
    passed++;
  } else {
    console.error(`FAIL: ${label}${details ? ' -> ' + details : ''}`);
    failed++;
  }
}

async function expectError(label, fn) {
  try {
    await fn();
    console.error(`FAIL: ${label} -> expected error but succeeded`);
    failed++;
  } catch (err) {
    console.log(`PASS: ${label} (blocked: ${err.message})`);
    passed++;
  }
}

async function run() {
  console.log('=== VERIFY FLEXIBLE SUBJECT SELECTION & CROSS-DEPARTMENT TEACHER FILTERING ===\n');

  const admin = Engine.getProfiles().find((p) => p.role === 'admin');
  if (!admin) throw new Error('Seeded Admin account missing.');

  const depts = Engine.getDepartments();
  const iseDept = depts.find((d) => d.code === 'ISE') || Engine.addDepartment('ISE', 'Information Science & Engineering', admin.id);
  const cseDept = depts.find((d) => d.code === 'CSE') || Engine.addDepartment('CSE', 'Computer Science & Engineering', admin.id);
  const eceDept = depts.find((d) => d.code === 'ECE') || Engine.addDepartment('ECE', 'Electronics & Communication Engineering', admin.id);
  const meDept = depts.find((d) => d.code === 'ME') || Engine.addDepartment('ME', 'Mechanical Engineering', admin.id);

  // Catalog subjects in ISE Sem 5 (2026-2027) + unrelated ME subject
  const iseCnSubj = Engine.createSubject({
    code: 'BIS501',
    name: 'Computer Networks',
    departmentId: iseDept.id,
    departmentName: iseDept.name,
    semester: 5,
    academicYear: '2026-2027',
  });
  const iseSeSubj = Engine.createSubject({
    code: 'BIS502',
    name: 'Software Engineering',
    departmentId: iseDept.id,
    departmentName: iseDept.name,
    semester: 5,
    academicYear: '2026-2027',
  });
  const iseDbmsSubj = Engine.createSubject({
    code: 'BIS503',
    name: 'Database Management Systems',
    departmentId: iseDept.id,
    departmentName: iseDept.name,
    semester: 5,
    academicYear: '2026-2027',
  });
  Engine.createSubject({
    code: 'BME501',
    name: 'Thermodynamics',
    departmentId: meDept.id,
    departmentName: meDept.name,
    semester: 5,
    academicYear: '2026-2027',
  });

  // Faculty accounts across ISE, CSE, ECE, ME
  const facArunIse = await api.provisionStaff({
    fullName: 'Dr. Arun ISE',
    email: 'arun.ise.flex@cauvery.edu.in',
    role: 'faculty',
    departmentId: iseDept.id,
    designation: 'Professor',
    password: 'Faculty@Pass2026!',
  }, admin.id);

  const facBharathiCse = await api.provisionStaff({
    fullName: 'Prof. Bharathi CSE',
    email: 'bharathi.cse.flex@cauvery.edu.in',
    role: 'faculty',
    departmentId: cseDept.id,
    designation: 'Associate Professor',
    password: 'Faculty@Pass2026!',
  }, admin.id);

  const facCharanEce = await api.provisionStaff({
    fullName: 'Dr. Charan ECE',
    email: 'charan.ece.flex@cauvery.edu.in',
    role: 'faculty',
    departmentId: eceDept.id,
    designation: 'Assistant Professor',
    password: 'Faculty@Pass2026!',
  }, admin.id);

  const facDeepaCseSeOnly = await api.provisionStaff({
    fullName: 'Prof. Deepa CSE SE',
    email: 'deepa.cse.flex@cauvery.edu.in',
    role: 'faculty',
    departmentId: cseDept.id,
    designation: 'Assistant Professor',
    password: 'Faculty@Pass2026!',
  }, admin.id);

  const facUnverifiedCse = await api.registerStaff({
    fullName: 'Unverified Teacher Flex',
    staffId: 'CIT-FLEX-UNVER1',
    email: 'unver.flex@cauvery.edu.in',
    password: 'Faculty@Pass2026!',
    confirmPassword: 'Faculty@Pass2026!',
    requestedRole: 'faculty',
    departmentId: cseDept.id,
    designation: 'Lecturer',
    semester: 5,
    academicYear: '2026-2027',
  });

  const facInactiveIse = await api.provisionStaff({
    fullName: 'Inactive Teacher Flex',
    email: 'inactive.flex@cauvery.edu.in',
    role: 'faculty',
    departmentId: iseDept.id,
    designation: 'Lecturer',
    password: 'Faculty@Pass2026!',
  }, admin.id);

  const facSem3Cse = await api.provisionStaff({
    fullName: 'Sem3 Only Teacher Flex',
    email: 'sem3.flex@cauvery.edu.in',
    role: 'faculty',
    departmentId: cseDept.id,
    designation: 'Assistant Professor',
    password: 'Faculty@Pass2026!',
  }, admin.id);

  const facMeThermo = await api.provisionStaff({
    fullName: 'Prof. Kumar ME',
    email: 'kumar.me.flex@cauvery.edu.in',
    role: 'faculty',
    departmentId: meDept.id,
    designation: 'Professor',
    password: 'Faculty@Pass2026!',
  }, admin.id);

  // Subject assignments (NOTE: Bharathi assigned CN ONLY under CSE, Charan assigned CN ONLY under ECE!)
  await api.saveTeacherSubjectAssignmentsBatch({
    facultyId: facArunIse.id,
    departmentId: iseDept.id,
    academicYear: '2026-2027',
    semester: 5,
    subjects: [
      { subjectName: 'Computer Networks', subjectCode: 'BIS501' },
      { subjectName: 'Software Engineering', subjectCode: 'BIS502' },
      { subjectName: 'Database Management Systems', subjectCode: 'BIS503' },
    ],
    adminId: admin.id,
  });

  await api.assignTeacherSubject({
    facultyId: facBharathiCse.id,
    departmentId: cseDept.id,
    subjectName: 'Computer Networks',
    subjectCode: 'BCS502',
    semester: 5,
    academicYear: '2026-2027',
    adminId: admin.id,
  });

  await api.assignTeacherSubject({
    facultyId: facCharanEce.id,
    departmentId: eceDept.id,
    subjectName: 'Computer Networks',
    subjectCode: 'BEC502',
    semester: 5,
    academicYear: '2026-2027',
    adminId: admin.id,
  });

  await api.assignTeacherSubject({
    facultyId: facDeepaCseSeOnly.id,
    departmentId: cseDept.id,
    subjectName: 'Software Engineering',
    subjectCode: 'BCS503',
    semester: 5,
    academicYear: '2026-2027',
    adminId: admin.id,
  });

  await api.assignTeacherSubject({
    facultyId: facInactiveIse.id,
    departmentId: iseDept.id,
    subjectName: 'Computer Networks',
    subjectCode: 'BIS501',
    semester: 5,
    academicYear: '2026-2027',
    adminId: admin.id,
  });
  Engine.updateProfileStatus(facInactiveIse.id, false, admin.id);

  await api.assignTeacherSubject({
    facultyId: facSem3Cse.id,
    departmentId: cseDept.id,
    subjectName: 'Computer Networks',
    subjectCode: 'BCS301',
    semester: 3,
    academicYear: '2026-2027',
    adminId: admin.id,
  });

  await api.assignTeacherSubject({
    facultyId: facMeThermo.id,
    departmentId: meDept.id,
    subjectName: 'Thermodynamics',
    subjectCode: 'BME501',
    semester: 5,
    academicYear: '2026-2027',
    adminId: admin.id,
  });

  // Downstream staff & HOD for ISE end-to-end test
  const libStaff = await api.provisionStaff({
    fullName: 'Library Officer Flex',
    email: 'lib.flex@cauvery.edu.in',
    role: 'library_staff',
    departmentId: iseDept.id,
    password: 'Staff@Pass2026!',
  }, admin.id);
  const accStaff = await api.provisionStaff({
    fullName: 'Accounts Officer Flex',
    email: 'acc.flex@cauvery.edu.in',
    role: 'accounts_staff',
    departmentId: iseDept.id,
    password: 'Staff@Pass2026!',
  }, admin.id);
  const labStaffIse = await api.provisionStaff({
    fullName: 'ISE Lab Officer Flex',
    email: 'lab.ise.flex@cauvery.edu.in',
    role: 'lab_staff',
    departmentId: iseDept.id,
    password: 'Staff@Pass2026!',
  }, admin.id);
  const hodIse = await api.provisionStaff({
    fullName: 'Dr. HOD ISE Flex',
    email: 'hod.ise.flex@cauvery.edu.in',
    role: 'hod',
    departmentId: iseDept.id,
    password: 'Staff@Pass2026!',
  }, admin.id);

  const student1 = await api.registerStudent({
    fullName: 'Student One Flex',
    studentId: '1CR24IS701',
    departmentId: iseDept.id,
    semester: 5,
    academicYear: '2026-2027',
    password: 'Student@Pass2026!',
  });
  const student2 = await api.registerStudent({
    fullName: 'Student Two Flex',
    studentId: '1CR24IS702',
    departmentId: iseDept.id,
    semester: 5,
    academicYear: '2026-2027',
    password: 'Student@Pass2026!',
  });
  const student3 = await api.registerStudent({
    fullName: 'Student Three Flex',
    studentId: '1CR24IS703',
    departmentId: iseDept.id,
    semester: 5,
    academicYear: '2026-2027',
    password: 'Student@Pass2026!',
  });

  // TEST 5: Cross-department teacher visibility + Email Privacy
  const iseSem5Catalog = await api.getSubjectsWithEligibleTeachers(iseDept.id, 5, '2026-2027', iseDept.name);
  const cnEntry = iseSem5Catalog.find((e) => e.subject.id === iseCnSubj.id || e.subject.name === 'Computer Networks');
  const seEntry = iseSem5Catalog.find((e) => e.subject.id === iseSeSubj.id || e.subject.name === 'Software Engineering');
  const dbmsEntry = iseSem5Catalog.find((e) => e.subject.id === iseDbmsSubj.id || e.subject.name === 'Database Management Systems');
  const thermoInIse = iseSem5Catalog.find((e) => e.subject.name === 'Thermodynamics');

  check(
    'ISE Sem 5 shows its 3 branch subjects and excludes unrelated ME Thermodynamics',
    Boolean(cnEntry && seEntry && dbmsEntry) && !thermoInIse
  );
  check(
    'CN shows ALL active verified CN teachers across ALL departments (ISE Arun, CSE Bharathi, ECE Charan)',
    cnEntry?.teachers.length === 3 &&
      cnEntry.teachers.some((t) => t.id === facArunIse.id) &&
      cnEntry.teachers.some((t) => t.id === facBharathiCse.id) &&
      cnEntry.teachers.some((t) => t.id === facCharanEce.id),
    JSON.stringify(cnEntry?.teachers)
  );
  check(
    'CN excludes SE-only teacher Deepa, unverified, inactive, and wrong-semester teachers',
    !cnEntry?.teachers.some((t) =>
      [facDeepaCseSeOnly.id, facUnverifiedCse.id, facInactiveIse.id, facSem3Cse.id, facMeThermo.id].includes(t.id)
    )
  );
  check(
    'SE shows both ISE Arun and cross-department CSE Deepa (without Bharathi/Charan)',
    seEntry?.teachers.length === 2 &&
      seEntry.teachers.some((t) => t.id === facArunIse.id) &&
      seEntry.teachers.some((t) => t.id === facDeepaCseSeOnly.id) &&
      !seEntry.teachers.some((t) => [facBharathiCse.id, facCharanEce.id].includes(t.id))
  );
  const serializedCatalog = JSON.stringify(iseSem5Catalog);
  check(
    'Student subject-teacher catalog exposes ZERO email fields or addresses while retaining teacher department',
    !serializedCatalog.includes('"email"') &&
      !serializedCatalog.includes('@cauvery.edu.in') &&
      Boolean(cnEntry?.teachers.find((t) => t.id === facBharathiCse.id)?.department)
  );

  // TEST 4 & TEST 8: Zero subjects + mismatched teacher-subject validation
  await expectError('Blocks submitting 0 selected subjects', () =>
    api.createNoDueRequest({
      studentId: student1.id,
      academicYear: '2026-2027',
      semester: 5,
      subjectAssignments: [],
    })
  );
  await expectError('Blocks tampered assignment of SE-only teacher Deepa onto CN', () =>
    api.createNoDueRequest({
      studentId: student1.id,
      academicYear: '2026-2027',
      semester: 5,
      subjectAssignments: [
        { subject_id: cnEntry.subject.id, subject_name: cnEntry.subject.name, faculty_id: facDeepaCseSeOnly.id },
      ],
    })
  );

  // TEST 1 & TEST 6 & TEST 9: Student 1 selects ONLY 1 of 3 subjects (CN -> cross-dept CSE Bharathi) & completes full clearance!
  const reqOneSub = await api.createNoDueRequest({
    studentId: student1.id,
    academicYear: '2026-2027',
    semester: 5,
    subjectAssignments: [
      { subject_id: cnEntry.subject.id, subject_name: cnEntry.subject.name, faculty_id: facBharathiCse.id },
    ],
  });
  const s1Subs = Engine.getSubjectAttendanceForStudent(student1.id, reqOneSub.id);
  check(
    'Student can submit ONLY 1 selected subject (CN with CSE Bharathi) with ZERO tasks created for SE or DBMS',
    Boolean(reqOneSub.id) &&
      s1Subs.length === 1 &&
      s1Subs[0].subject_name === 'Computer Networks' &&
      s1Subs[0].faculty_id === facBharathiCse.id
  );

  // TEST 10: Pre-review teacher reassignment on partial request (switch CN from Bharathi to Charan, keeping 1 subject)
  const reassigned = await api.reassignTeacher({
    requestId: reqOneSub.id,
    subjectAssignments: [
      { subject_id: cnEntry.subject.id, subject_name: cnEntry.subject.name, faculty_id: facCharanEce.id },
    ],
    userId: student1.id,
    role: 'student',
    reason: 'Switch CN batch to Dr. Charan ECE',
  });
  check(
    'Pre-review reassignment on 1-subject request succeeds cleanly without requiring unselected subjects',
    reassigned.request.id === reqOneSub.id &&
      reassigned.request.assigned_faculty_id === facCharanEce.id &&
      Engine.getSubjectAttendanceForStudent(student1.id, reqOneSub.id).length === 1
  );

  // Cross-department teacher (Charan ECE) views task, enters attendance, approves -> auto-routes Library/Accounts/Lab -> HOD clears!
  const charanDash = await api.getFacultyDashboardData(facCharanEce.id);
  const charanTask = charanDash.pendingSubjectTasks.find((t) => t.request_id === reqOneSub.id);
  check(
    'Cross-department teacher Charan (ECE) sees ISE Student 1 CN task on Faculty Dashboard',
    Boolean(charanTask) && charanDash.students.some((s) => s.id === student1.id)
  );
  await expectError('Unassigned teacher Arun (ISE) cannot record attendance on Charan CN task', () =>
    api.recordSubjectAttendance({ subjectRecordId: charanTask.id, classesHeld: 40, classesAttended: 38, facultyId: facArunIse.id })
  );

  await api.recordSubjectAttendance({
    subjectRecordId: charanTask.id,
    classesHeld: 40,
    classesAttended: 36,
    facultyId: facCharanEce.id,
  });
  const afterCharanApprove = await api.approveSubjectAttendance(charanTask.id, facCharanEce.id, 'CN Cleared');
  check(
    'Single selected CN subject approval completes faculty stage and auto-routes to Library, Accounts, and Lab',
    afterCharanApprove.request.faculty_status === 'APPROVED' &&
      (afterCharanApprove.request.clearance_items || []).length === 3
  );

  const routedItems = afterCharanApprove.request.clearance_items || [];
  const libItem = routedItems.find((i) => i.authority === 'library');
  const accItem = routedItems.find((i) => i.authority === 'accounts');
  const labItem = routedItems.find((i) => i.authority === 'lab');
  await api.processLibraryDecision({ itemId: libItem.id, reviewerId: libStaff.id, decision: 'approve', remarks: 'Library cleared' });
  await api.processAccountsDecision({ itemId: accItem.id, reviewerId: accStaff.id, decision: 'approve', remarks: 'Accounts cleared' });
  await api.processLabDecision({ itemId: labItem.id, reviewerId: labStaffIse.id, decision: 'approve', remarks: 'Lab cleared' });
  const hodCleared = await api.processHodFinalClearance({
    requestId: reqOneSub.id,
    hodId: hodIse.id,
    decision: 'approve',
    remarks: 'All cleared',
  });
  check(
    'Partial 1-subject request completes full clearance through HOD Final Approval with Verification ID',
    hodCleared.status === 'CLEARED' && Boolean(hodCleared.verification_id)
  );

  // TEST 2 & TEST 7: Student 2 selects 2 subjects (CN with MULTIPLE cross-dept teachers Arun + Bharathi, and SE with Deepa)
  const reqTwoSub = await api.createNoDueRequest({
    studentId: student2.id,
    academicYear: '2026-2027',
    semester: 5,
    subjectAssignments: [
      { subject_id: cnEntry.subject.id, subject_name: cnEntry.subject.name, faculty_id: facArunIse.id },
      { subject_id: cnEntry.subject.id, subject_name: cnEntry.subject.name, faculty_id: facBharathiCse.id },
      { subject_id: seEntry.subject.id, subject_name: seEntry.subject.name, faculty_id: facDeepaCseSeOnly.id },
    ],
  });
  const s2Subs = Engine.getSubjectAttendanceForStudent(student2.id, reqTwoSub.id);
  check(
    'Student 2 selects 2 of 3 subjects with multiple teachers on CN (Arun + Bharathi) and Deepa on SE; DBMS excluded',
    s2Subs.length === 3 && !s2Subs.some((s) => s.subject_name === 'Database Management Systems')
  );

  // Bharathi approves her CN task -> remains PENDING overall until Arun (CN) & Deepa (SE) approve!
  const bharathiTask2 = s2Subs.find((s) => s.faculty_id === facBharathiCse.id);
  await api.recordSubjectAttendance({
    subjectRecordId: bharathiTask2.id,
    classesHeld: 50,
    classesAttended: 47,
    facultyId: facBharathiCse.id,
  });
  const midApprove2 = await api.approveSubjectAttendance(bharathiTask2.id, facBharathiCse.id, 'CN ok');
  check(
    'Independent approval keeps overall faculty_status PENDING while Bharathi sees COMPLETED for Student 2',
    midApprove2.request.faculty_status === 'PENDING' &&
      (await api.getFacultyDashboardData(facBharathiCse.id)).completedSubjectTasks.some((t) => t.id === bharathiTask2.id)
  );

  // TEST 3: Student 3 selects ALL 3 subjects across multiple departments
  const reqAll = await api.createNoDueRequest({
    studentId: student3.id,
    academicYear: '2026-2027',
    semester: 5,
    subjectAssignments: [
      { subject_id: cnEntry.subject.id, subject_name: cnEntry.subject.name, faculty_id: facBharathiCse.id },
      { subject_id: seEntry.subject.id, subject_name: seEntry.subject.name, faculty_id: facDeepaCseSeOnly.id },
      { subject_id: dbmsEntry.subject.id, subject_name: dbmsEntry.subject.name, faculty_id: facArunIse.id },
    ],
  });
  check(
    'Student 3 can still select ALL available subjects across departments',
    Engine.getSubjectAttendanceForStudent(student3.id, reqAll.id).length === 3
  );

  console.log(`\n=== SUMMARY: ${passed} Passed, ${failed} Failed ===`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Unhandled error:', err);
  process.exit(1);
});
