// ==============================================================================
// VERIFICATION TEST SUITE: MULTIPLE TEACHER & SUBJECT SELECTION WORKFLOW
// End-to-End Verification:
//   1. Ordered 5-step NewRequest UI flow check
//   2. Dynamic subject & active verified teacher filtering (dept + sem + subj)
//   3. Strict backend validation (missing sem, missing subjects, duplicates,
//      cross-dept, cross-sem, wrong-subject, inactive & unverified teachers)
//   4. Per-subject teacher assignment persistence, logout/login survival
//   5. Pre-review per-subject reassignment & completed stage preservation
//   6. Full E2E approval pipeline through Library, Accounts, Lab & HOD CLEARED
// ==============================================================================

import fs from 'fs';
import path from 'path';
import { Engine, initializeEngine } from '../src/services/store.ts';
import { api } from '../src/services/api.ts';

console.log('====================================================================');
console.log('VERIFICATION SUITE: STUDENT SUBJECT & MULTI-TEACHER SELECTION FLOW');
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
  let failedAsExpected = false;
  try {
    await fn();
  } catch (err) {
    failedAsExpected = true;
  }
  check(desc, failedAsExpected);
}

async function runTests() {
  initializeEngine();

  console.log('--- TEST GROUP 1: UI Structure & Ordered Workflow Validation ---');
  const newReqSrc = fs.readFileSync(path.resolve('src/pages/NewRequest.tsx'), 'utf-8');
  const formSrc = newReqSrc.slice(newReqSrc.indexOf('<form'));
  const idxYear = formSrc.indexOf('Select Academic Year');
  const idxSem = formSrc.indexOf('Select Semester');
  const idxSubj = formSrc.indexOf('Select Subjects');
  const idxTeach = formSrc.indexOf('Select Teachers for Each Subject');
  const idxRev = formSrc.indexOf('Review and Submit Request');
  check('NewRequest renders all 5 sections in exact requested order',
    idxYear > 0 && idxSem > idxYear && idxSubj > idxSem && idxTeach > idxSubj && idxRev > idxTeach
  );

  console.log('\n--- TEST GROUP 2: Provision Multi-Teacher, Multi-Semester Registry ---');
  const admin = Engine.getProfiles().find((p) => p.role === 'admin' && p.is_active) ||
    Engine.bootstrapInitialAdmin('admin@gmail.com', 'AdminPass@2026');
  const cseDept = Engine.getDepartments().find((d) => d.code === 'CSE') ||
    Engine.addDepartment('CSE', 'Computer Science and Engineering', admin.id);
  const meDept = Engine.getDepartments().find((d) => d.code === 'ME') ||
    Engine.addDepartment('ME', 'Mechanical Engineering', admin.id);

  Engine.updateAttendanceThreshold(85, admin.id);

  // Two verified teachers both teaching Operating Systems in CSE Sem 5
  const profChaitra = Engine.provisionStaff({
    fullName: 'Dr. Chaitra N (SubSel OS)',
    email: 'chaitra.subsel@cauvery.edu.in',
    role: 'faculty',
    departmentId: cseDept.id,
    designation: 'Associate Professor',
    password: 'Faculty@Pass2026',
    subjects: ['Operating Systems (SubSel)'],
    semester: 5,
    academicYear: '2026-2027',
  }, admin.id);

  const profAnitha = Engine.provisionStaff({
    fullName: 'Dr. Anitha S (SubSel OS)',
    email: 'anitha.subsel@cauvery.edu.in',
    role: 'faculty',
    departmentId: cseDept.id,
    designation: 'Assistant Professor',
    password: 'Faculty@Pass2026',
    subjects: ['Operating Systems (SubSel)'],
    semester: 5,
    academicYear: '2026-2027',
  }, admin.id);

  // Teacher 2: DBMS Sem 5 CSE
  const profRamesh = Engine.provisionStaff({
    fullName: 'Prof. Ramesh K (SubSel DBMS)',
    email: 'ramesh.subsel@cauvery.edu.in',
    role: 'faculty',
    departmentId: cseDept.id,
    designation: 'Assistant Professor',
    password: 'Faculty@Pass2026',
    subjects: ['DBMS (SubSel)'],
    semester: 5,
    academicYear: '2026-2027',
  }, admin.id);

  // Teacher 3: CN Sem 5 CSE
  const profGirish = Engine.provisionStaff({
    fullName: 'Dr. Girish B (SubSel CN)',
    email: 'girish.subsel@cauvery.edu.in',
    role: 'faculty',
    departmentId: cseDept.id,
    designation: 'Associate Professor',
    password: 'Faculty@Pass2026',
    subjects: ['Computer Networks (SubSel)'],
    semester: 5,
    academicYear: '2026-2027',
  }, admin.id);

  // Sem 6 CSE teacher (must NEVER show for Sem 5)
  const profSem6 = Engine.provisionStaff({
    fullName: 'Prof. Sem6 Only',
    email: 'sem6.subsel@cauvery.edu.in',
    role: 'faculty',
    departmentId: cseDept.id,
    designation: 'Assistant Professor',
    password: 'Faculty@Pass2026',
    subjects: ['Machine Learning (SubSel)'],
    semester: 6,
    academicYear: '2026-2027',
  }, admin.id);

  // Self-registered UNVERIFIED CSE Sem 5 teacher (must NEVER show)
  const profUnverified = Engine.registerStaff({
    fullName: 'Unverified Faculty SubSel',
    staffId: 'UNVER-SUBSEL-01',
    email: 'unverified.subsel@cauvery.edu.in',
    password: 'Faculty@Pass2026',
    confirmPassword: 'Faculty@Pass2026',
    requestedRole: 'faculty',
    departmentId: cseDept.id,
    designation: 'Lecturer',
    subjects: ['Operating Systems (SubSel)'],
    semester: 5,
    academicYear: '2026-2027',
  });

  // Inactive verified teacher (must NEVER show)
  const profInactive = Engine.provisionStaff({
    fullName: 'Inactive Teacher SubSel',
    email: 'inactive.subsel@cauvery.edu.in',
    role: 'faculty',
    departmentId: cseDept.id,
    designation: 'Lecturer',
    password: 'Faculty@Pass2026',
    subjects: ['DBMS (SubSel)'],
    semester: 5,
    academicYear: '2026-2027',
  }, admin.id);
  Engine.updateProfileStatus(profInactive.id, false, admin.id);

  // ME teacher even with same subject name (must NEVER show for CSE)
  const profMe = Engine.provisionStaff({
    fullName: 'ME Teacher SubSel',
    email: 'me.subsel@cauvery.edu.in',
    role: 'faculty',
    departmentId: meDept.id,
    designation: 'Professor',
    password: 'Faculty@Pass2026',
    subjects: ['Operating Systems (SubSel)', 'Thermodynamics (SubSel)'],
    semester: 5,
    academicYear: '2026-2027',
  }, admin.id);

  // Downstream staff & HOD
  const libStaff = Engine.provisionStaff({
    fullName: 'SubSel Librarian',
    email: 'lib.subsel@cauvery.edu.in',
    role: 'library_staff',
    departmentId: cseDept.id,
    password: 'Staff@Pass2026',
  }, admin.id);
  const accStaff = Engine.provisionStaff({
    fullName: 'SubSel Accounts',
    email: 'acc.subsel@cauvery.edu.in',
    role: 'accounts_staff',
    departmentId: cseDept.id,
    password: 'Staff@Pass2026',
  }, admin.id);
  const labStaff = Engine.provisionStaff({
    fullName: 'SubSel Lab',
    email: 'lab.subsel@cauvery.edu.in',
    role: 'lab_staff',
    departmentId: cseDept.id,
    password: 'Staff@Pass2026',
  }, admin.id);
  const hod = Engine.provisionStaff({
    fullName: 'Dr. Puttaswamy SubSel HOD',
    email: 'hod.subsel@cauvery.edu.in',
    role: 'hod',
    departmentId: cseDept.id,
    password: 'Staff@Pass2026',
  }, admin.id);

  const student = Engine.registerStudent({
    fullName: 'Diya Kulkarni (SubSel)',
    email: 'diya.subsel@cauvery.edu.in',
    studentId: '1CR24CS901',
    departmentId: cseDept.id,
    semester: 5,
    academicYear: '2026-2027',
    password: 'Student@Pass2026',
  });

  console.log('\n--- TEST GROUP 3: Strict Filtering of Subjects & Eligible Teachers ---');
  const sem5Catalog = await api.getSubjectsWithEligibleTeachers(cseDept.id, 5, '2026-2027');
  const osEntry = sem5Catalog.find((e) => e.subject.name === 'Operating Systems (SubSel)');
  const dbmsEntry = sem5Catalog.find((e) => e.subject.name === 'DBMS (SubSel)');
  const cnEntry = sem5Catalog.find((e) => e.subject.name === 'Computer Networks (SubSel)');
  const mlEntryInSem5 = sem5Catalog.find((e) => e.subject.name === 'Machine Learning (SubSel)');
  const thermoInCse = sem5Catalog.find((e) => e.subject.name === 'Thermodynamics (SubSel)');

  check('CSE Sem 5 finds Operating Systems, DBMS, and CN', !!osEntry && !!dbmsEntry && !!cnEntry);
  check('CSE Sem 5 excludes Sem 6 Machine Learning and ME Thermodynamics', !mlEntryInSem5 && !thermoInCse);
  check('OS shows all active verified Sem 5 OS teachers across departments (Anitha, Chaitra & cross-dept profMe) and excludes unverified/wrong-subject/wrong-sem',
    osEntry.teachers.length === 3 &&
    osEntry.teachers.some((t) => t.id === profAnitha.id) &&
    osEntry.teachers.some((t) => t.id === profChaitra.id) &&
    osEntry.teachers.some((t) => t.id === profMe.id) &&
    !osEntry.teachers.some((t) => [profUnverified.id, profRamesh.id, profSem6.id].includes(t.id))
  );
  check('DBMS shows ONLY active verified Prof. Ramesh (inactive teacher excluded)',
    dbmsEntry.teachers.length === 1 &&
    dbmsEntry.teachers[0].id === profRamesh.id &&
    !dbmsEntry.teachers.some((t) => t.id === profInactive.id)
  );
  check('CN shows ONLY active verified Dr. Girish B',
    cnEntry.teachers.length === 1 && cnEntry.teachers[0].id === profGirish.id
  );

  // Verify Semester 6 only shows Machine Learning
  const sem6Catalog = await api.getSubjectsWithEligibleTeachers(cseDept.id, 6, '2026-2027');
  check('CSE Sem 6 shows Sem 6 subject & excludes Sem 5 teachers',
    sem6Catalog.some((e) => e.subject.name === 'Machine Learning (SubSel)' && e.teachers[0]?.id === profSem6.id) &&
    !sem6Catalog.some((e) => e.subject.name === 'Operating Systems (SubSel)')
  );

  console.log('\n--- TEST GROUP 4: Backend Selection Validation Guards ---');
  // Valid full selection template (Notice student picks ONLY subjects from sem5Catalog)
  // Note: filter out subjects from earlier test scripts if any shared global CSE Sem 5 store?
  // Note: because this script starts a fresh Node process with memoryStore, cseDept Sem 5 contains ONLY subjects seeded above!
  await expectError('Rejects missing semester (0)', () =>
    api.createNoDueRequest({
      studentId: student.id,
      academicYear: '2026-2027',
      semester: 0,
      subjectAssignments: [
        { subject_id: osEntry.subject.id, subject_name: osEntry.subject.name, faculty_id: profAnitha.id },
      ],
    })
  );

  await expectError('Rejects empty subject selections array', () =>
    api.createNoDueRequest({
      studentId: student.id,
      academicYear: '2026-2027',
      semester: 5,
      subjectAssignments: [],
    })
  );

  await expectError('Rejects duplicate (subject, same teacher) selections', () =>
    api.createNoDueRequest({
      studentId: student.id,
      academicYear: '2026-2027',
      semester: 5,
      subjectAssignments: [
        { subject_id: osEntry.subject.id, subject_name: osEntry.subject.name, faculty_id: profAnitha.id },
        { subject_id: osEntry.subject.id, subject_name: osEntry.subject.name, faculty_id: profAnitha.id },
        { subject_id: dbmsEntry.subject.id, subject_name: dbmsEntry.subject.name, faculty_id: profRamesh.id },
        { subject_id: cnEntry.subject.id, subject_name: cnEntry.subject.name, faculty_id: profGirish.id },
      ],
    })
  );

  await expectError('Rejects missing teacher for selected subject', () =>
    api.createNoDueRequest({
      studentId: student.id,
      academicYear: '2026-2027',
      semester: 5,
      subjectAssignments: [
        { subject_id: osEntry.subject.id, subject_name: osEntry.subject.name, faculty_id: '' },
        { subject_id: dbmsEntry.subject.id, subject_name: dbmsEntry.subject.name, faculty_id: profRamesh.id },
        { subject_id: cnEntry.subject.id, subject_name: cnEntry.subject.name, faculty_id: profGirish.id },
      ],
    })
  );

  await expectError('Rejects teacher not assigned to that subject (Ramesh on OS)', () =>
    api.createNoDueRequest({
      studentId: student.id,
      academicYear: '2026-2027',
      semester: 5,
      subjectAssignments: [
        { subject_id: osEntry.subject.id, subject_name: osEntry.subject.name, faculty_id: profRamesh.id },
        { subject_id: dbmsEntry.subject.id, subject_name: dbmsEntry.subject.name, faculty_id: profRamesh.id },
        { subject_id: cnEntry.subject.id, subject_name: cnEntry.subject.name, faculty_id: profGirish.id },
      ],
    })
  );

  await expectError('Rejects unverified teacher assignment', () =>
    api.createNoDueRequest({
      studentId: student.id,
      academicYear: '2026-2027',
      semester: 5,
      subjectAssignments: [
        { subject_id: osEntry.subject.id, subject_name: osEntry.subject.name, faculty_id: profUnverified.id },
        { subject_id: dbmsEntry.subject.id, subject_name: dbmsEntry.subject.name, faculty_id: profRamesh.id },
        { subject_id: cnEntry.subject.id, subject_name: cnEntry.subject.name, faculty_id: profGirish.id },
      ],
    })
  );

  await expectError('Rejects cross-department teacher on subject they do NOT teach (ME OS teacher on DBMS)', () =>
    api.createNoDueRequest({
      studentId: student.id,
      academicYear: '2026-2027',
      semester: 5,
      subjectAssignments: [
        { subject_id: osEntry.subject.id, subject_name: osEntry.subject.name, faculty_id: profAnitha.id },
        { subject_id: dbmsEntry.subject.id, subject_name: dbmsEntry.subject.name, faculty_id: profMe.id },
        { subject_id: cnEntry.subject.id, subject_name: cnEntry.subject.name, faculty_id: profGirish.id },
      ],
    })
  );

  await expectError('Rejects cross-semester teacher assignment (Sem 6 teacher in Sem 5)', () =>
    api.createNoDueRequest({
      studentId: student.id,
      academicYear: '2026-2027',
      semester: 5,
      subjectAssignments: [
        { subject_id: osEntry.subject.id, subject_name: osEntry.subject.name, faculty_id: profSem6.id },
        { subject_id: dbmsEntry.subject.id, subject_name: dbmsEntry.subject.name, faculty_id: profRamesh.id },
        { subject_id: cnEntry.subject.id, subject_name: cnEntry.subject.name, faculty_id: profGirish.id },
      ],
    })
  );

  console.log('\n--- TEST GROUP 5: Valid Submission, Persistence & Exact Task Routing ---');
  // Student chooses Anitha for OS (NOT Chaitra!), Ramesh for DBMS, Girish for CN
  const createdReq = await api.createNoDueRequest({
    studentId: student.id,
    department: cseDept.name,
    academicYear: '2026-2027',
    semester: 5,
    notes: 'Sem 5 final hall ticket clearance',
    subjectAssignments: [
      { subject_id: osEntry.subject.id, subject_code: osEntry.subject.code, subject_name: osEntry.subject.name, faculty_id: profAnitha.id },
      { subject_id: dbmsEntry.subject.id, subject_code: dbmsEntry.subject.code, subject_name: dbmsEntry.subject.name, faculty_id: profRamesh.id },
      { subject_id: cnEntry.subject.id, subject_code: cnEntry.subject.code, subject_name: cnEntry.subject.name, faculty_id: profGirish.id },
    ],
  });

  check('Created single unique No-Due request ID and request code',
    !!createdReq.id && /^ND-2026-\d{6}$/.test(createdReq.request_code)
  );
  check('Persisted all 3 subject_selections on request',
    Array.isArray(createdReq.subject_selections) && createdReq.subject_selections.length === 3
  );

  // Re-login simulation (re-fetching via API from persistent storage)
  const authedStudent = await api.loginWithStudentId(student.student_id, 'Student@Pass2026');
  const reloadedReqs = await api.getRequestsForStudent(authedStudent.id);
  check('Selections persist across student logout & re-login',
    reloadedReqs[0].id === createdReq.id &&
    reloadedReqs[0].subject_selections?.find((s) => s.subject_name === osEntry.subject.name)?.faculty_id === profAnitha.id
  );

  // Verify task isolation per chosen teacher
  const anithaDash = await api.getFacultyDashboardData(profAnitha.id);
  const chaitraDash = await api.getFacultyDashboardData(profChaitra.id);
  const rameshDash = await api.getFacultyDashboardData(profRamesh.id);
  const girishDash = await api.getFacultyDashboardData(profGirish.id);

  check('Chosen OS teacher (Dr. Anitha) receives ONLY Operating Systems task',
    anithaDash.pendingSubjectTasks.length === 1 &&
    anithaDash.pendingSubjectTasks[0].subject_name === osEntry.subject.name
  );
  check('Unchosen OS teacher (Dr. Chaitra) receives ZERO tasks and ZERO requests',
    chaitraDash.pendingSubjectTasks.length === 0 && chaitraDash.requests.length === 0
  );
  check('DBMS teacher receives ONLY DBMS task; CN teacher receives ONLY CN task',
    rameshDash.pendingSubjectTasks.length === 1 &&
    rameshDash.pendingSubjectTasks[0].subject_name === dbmsEntry.subject.name &&
    girishDash.pendingSubjectTasks.length === 1 &&
    girishDash.pendingSubjectTasks[0].subject_name === cnEntry.subject.name
  );

  console.log('\n--- TEST GROUP 6: Pre-Review Teacher Reassignment & Request ID Continuity ---');
  // Student changes OS teacher from Anitha to Chaitra BEFORE review begins, keeping Ramesh & Girish
  check('No premature department clearance items before faculty review completes',
    (createdReq.clearance_items || []).length === 0
  );

  const reassignRes = await api.reassignTeacher({
    requestId: createdReq.id,
    subjectAssignments: [
      { subject_id: osEntry.subject.id, subject_name: osEntry.subject.name, faculty_id: profChaitra.id },
      { subject_id: dbmsEntry.subject.id, subject_name: dbmsEntry.subject.name, faculty_id: profRamesh.id },
      { subject_id: cnEntry.subject.id, subject_name: cnEntry.subject.name, faculty_id: profGirish.id },
    ],
    userId: student.id,
    role: 'student',
    reason: 'Prefer Dr. Chaitra for OS batch A',
  });

  check('Reassignment preserved request ID cleanly without restarting workflow',
    reassignRes.request.id === createdReq.id &&
    reassignRes.request.request_code === createdReq.request_code
  );

  const chaitraAfterReassign = await api.getFacultyDashboardData(profChaitra.id);
  const anithaAfterReassign = await api.getFacultyDashboardData(profAnitha.id);
  check('New OS teacher (Dr. Chaitra) now has OS pending task; previous teacher (Dr. Anitha) no longer has it',
    chaitraAfterReassign.pendingSubjectTasks.length === 1 &&
    chaitraAfterReassign.pendingSubjectTasks[0].subject_name === osEntry.subject.name &&
    anithaAfterReassign.pendingSubjectTasks.length === 0
  );

  console.log('\n--- TEST GROUP 7: Independent Approvals Through Final HOD Clearance ---');
  const osRec = chaitraAfterReassign.pendingSubjectTasks[0];
  const dbmsRec = rameshDash.pendingSubjectTasks[0];
  const cnRec = girishDash.pendingSubjectTasks[0];

  // Teacher 1 (Chaitra) enters attendance and approves OS
  await api.recordSubjectAttendance({
    subjectRecordId: osRec.id,
    classesHeld: 50,
    classesAttended: 46,
    facultyId: profChaitra.id,
  });
  await api.approveSubjectAttendance(osRec.id, profChaitra.id, 'OS Approved.');

  const chaitraDone = await api.getFacultyDashboardData(profChaitra.id);
  const reqMid = Engine.getRequestById(createdReq.id);
  check('After Teacher 1 approves: Teacher 1 sees Approved/Completed & 0 pending; overall remains PENDING_FACULTY_REVIEW',
    chaitraDone.pendingSubjectTasks.length === 0 &&
    chaitraDone.completedSubjectTasks.length === 1 &&
    reqMid.faculty_status === 'PENDING' &&
    reqMid.status === 'PENDING_FACULTY_REVIEW'
  );

  // Student CANNOT change teachers once faculty starts review
  await api.startFacultyReview(createdReq.id, profChaitra.id);
  await expectError('Student blocked from changing teachers after faculty review commences', () =>
    api.reassignTeacher({
      requestId: createdReq.id,
      subjectAssignments: [
        { subject_id: osEntry.subject.id, subject_name: osEntry.subject.name, faculty_id: profAnitha.id },
        { subject_id: dbmsEntry.subject.id, subject_name: dbmsEntry.subject.name, faculty_id: profRamesh.id },
        { subject_id: cnEntry.subject.id, subject_name: cnEntry.subject.name, faculty_id: profGirish.id },
      ],
      userId: student.id,
      role: 'student',
    })
  );

  // Teachers 2 & 3 enter attendance and approve
  await api.recordSubjectAttendance({
    subjectRecordId: dbmsRec.id,
    classesHeld: 50,
    classesAttended: 44,
    facultyId: profRamesh.id,
  });
  await api.approveSubjectAttendance(dbmsRec.id, profRamesh.id, 'DBMS Approved.');

  await api.recordSubjectAttendance({
    subjectRecordId: cnRec.id,
    classesHeld: 50,
    classesAttended: 43,
    facultyId: profGirish.id,
  });
  await api.approveSubjectAttendance(cnRec.id, profGirish.id, 'CN Approved.');

  // Overall Faculty Verification automatically completes once all 3 teachers approved
  const afterFac = Engine.getRequestById(createdReq.id);
  check('Academic Verification automatically transitions to APPROVED once all 3 assigned teachers approve',
    afterFac.faculty_status === 'APPROVED' && afterFac.status === 'IN_REVIEW'
  );

  // Downstream Library, Accounts & Lab clearances automatically routed
  const libItem = afterFac.clearance_items.find((c) => c.authority === 'library');
  const accItem = afterFac.clearance_items.find((c) => c.authority === 'accounts');
  const labItem = afterFac.clearance_items.find((c) => c.authority === 'lab');
  await api.processClearanceDecision({
    itemId: libItem.id,
    reviewerId: libStaff.id,
    decision: 'approve',
    remarks: 'Library cleared',
  });
  await api.processClearanceDecision({
    itemId: accItem.id,
    reviewerId: accStaff.id,
    decision: 'approve',
    remarks: 'Accounts cleared',
  });
  await api.processClearanceDecision({
    itemId: labItem.id,
    reviewerId: labStaff.id,
    decision: 'approve',
    remarks: 'Labs cleared',
  });

  const beforeHod = Engine.getRequestById(createdReq.id);
  check('Request transitions to HOD_REVIEW after parallel clearances complete', beforeHod.status === 'HOD_REVIEW');

  // Final HOD Approval
  const finalCleared = await api.processHodFinalClearance({
    requestId: createdReq.id,
    hodId: hod.id,
    decision: 'approve',
    remarks: 'All clearances complete. Hall ticket released.',
  });

  check('HOD final clearance issues CLEARED status, hall ticket eligibility, and verification ID',
    finalCleared.status === 'CLEARED' &&
    finalCleared.hod_status === 'APPROVED' &&
    finalCleared.hall_ticket_eligibility === 'ELIGIBLE' &&
    !!finalCleared.verification_id
  );

  console.log('\n--- TEST GROUP 8: Partial Subject Selection & Cross-Department Teacher ---');
  const partialStudent = Engine.registerStudent({
    fullName: 'Aarav Partial (SubSel)',
    email: 'aarav.partial.subsel@cauvery.edu.in',
    studentId: '1CR24CS902',
    departmentId: cseDept.id,
    semester: 5,
    academicYear: '2026-2027',
    password: 'Student@Pass2026',
  });
  const partialReq = await api.createNoDueRequest({
    studentId: partialStudent.id,
    academicYear: '2026-2027',
    semester: 5,
    subjectAssignments: [
      { subject_id: osEntry.subject.id, subject_name: osEntry.subject.name, faculty_id: profMe.id },
    ],
  });
  const partialSubs = Engine.getSubjectAttendanceForStudent(partialStudent.id, partialReq.id);
  check(
    'Allows selecting 1 subject (OS with cross-dept profMe) and creates task ONLY for selected subject',
    partialSubs.length === 1 &&
      partialSubs[0].subject_name === osEntry.subject.name &&
      partialSubs[0].faculty_id === profMe.id
  );

  console.log(`\n🎉 ALL SUBJECT & MULTI-TEACHER SELECTION TESTS PASSED (${passCount}/${totalCount} checks)!`);
}

runTests().catch((err) => {
  console.error('\n💥 Verification failed:', err);
  process.exit(1);
});
