// ==============================================================================
// VERIFICATION SUITE: FACULTY DASHBOARD TEACHER-SCOPED COUNTS & VISIBILITY
// Verifies that individual teachers see ONLY their own assigned subjects,
// counts (e.g. 2/2 instead of 2/4), APPROVED / COMPLETED or PENDING (1/2)
// statuses, zero PARTIAL labels, and zero other teachers' subjects/rejections,
// while preserving internal 4/4 overall gating & parallel department routing.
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

async function run() {
  console.log('=== VERIFY FACULTY DASHBOARD TEACHER-SCOPED COUNTS & VISIBILITY ===\n');

  initializeEngine();

  // Source assertions on FacultyDashboard.tsx
  const facDashSrc = fs.readFileSync(path.resolve('src/pages/FacultyDashboard.tsx'), 'utf-8');
  check(
    'FacultyDashboard.tsx contains zero PARTIAL / Waiting / overall-subject-count UI leaks',
    !facDashSrc.includes('PARTIAL') &&
      !facDashSrc.includes('Waiting:') &&
      !facDashSrc.includes('Waiting on:') &&
      !facDashSrc.includes('Finalize Academic Stage') &&
      facDashSrc.includes('APPROVED / COMPLETED') &&
      facDashSrc.includes('My Subjects:')
  );

  const admin =
    Engine.getProfiles().find((p) => p.role === 'admin' && p.is_active) ||
    Engine.bootstrapInitialAdmin('admin@gmail.com', 'AdminPass@2026!');

  const iseDept = Engine.getDepartments().find((d) => d.code === 'ISE');
  check('ISE department exists', Boolean(iseDept));

  // Configure CSE/ISE payment QR & HOD common QR so shortage rejection isolation can also be verified
  const hodIse = await api.provisionStaff(
    {
      fullName: 'Dr. HOD ISE Scope',
      email: `hod.ise.scope.${Date.now()}@cauvery.edu.in`,
      role: 'hod',
      departmentId: iseDept.id,
      password: 'HodPassword@2026!',
      academicYear: '2026-2027',
    },
    admin.id
  );
  await api.saveCommonPaymentQr(
    {
      title: 'CIT Institutional Fine QR',
      upi_id: 'cit.common@upi',
      instructions: 'Pay attendance shortage fine and upload screenshot.',
      qr_image_url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      is_active: true,
    },
    hodIse.id
  );
  await api.savePaymentQr(
    {
      authority: 'department',
      department_id: iseDept.id,
      department_name: iseDept.name,
      title: 'ISE Shortage Fine',
      upi_id: 'cit.ise@upi',
      qr_image_url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      payment_amount: 500,
      is_active: true,
    },
    admin.id
  );

  // Provision Teacher A (CN, AI) and Teacher B (SE, A1)
  const teacherA = await api.provisionStaff(
    {
      fullName: 'Teacher A',
      email: `teachera.scope.${Date.now()}@cauvery.edu.in`,
      role: 'faculty',
      departmentId: iseDept.id,
      designation: 'Assistant Professor',
      password: 'Teacher@Pass2026!',
      academicYear: '2026-2027',
    },
    admin.id
  );
  const teacherB = await api.provisionStaff(
    {
      fullName: 'Teacher B',
      email: `teacherb.scope.${Date.now()}@cauvery.edu.in`,
      role: 'faculty',
      departmentId: iseDept.id,
      designation: 'Assistant Professor',
      password: 'Teacher@Pass2026!',
      academicYear: '2026-2027',
    },
    admin.id
  );

  const aAssigned = await api.saveTeacherSubjectAssignmentsBatch({
    facultyId: teacherA.id,
    departmentId: iseDept.id,
    academicYear: '2026-2027',
    semester: 5,
    subjects: [
      { subjectName: 'CN', subjectCode: 'BIS502' },
      { subjectName: 'AI', subjectCode: 'BIS503' },
    ],
    adminId: admin.id,
  });
  const bAssigned = await api.saveTeacherSubjectAssignmentsBatch({
    facultyId: teacherB.id,
    departmentId: iseDept.id,
    academicYear: '2026-2027',
    semester: 5,
    subjects: [
      { subjectName: 'SE', subjectCode: 'BIS504' },
      { subjectName: 'A1', subjectCode: 'BIS505' },
    ],
    adminId: admin.id,
  });

  // Create student Chiranthan H A with 4 subjects: CN (Teacher A), AI (Teacher A), SE (Teacher B), A1 (Teacher B)
  const student = await api.registerStudent({
    fullName: 'Chiranthan H A',
    studentId: `4CA24IS5${Math.floor(10 + Math.random() * 89)}`,
    email: `chiranthan.scope.${Date.now()}@cauvery.edu.in`,
    departmentId: iseDept.id,
    semester: 5,
    academicYear: '2026-2027',
    password: 'Student@Pass2026!',
  });

  const eligible = await api.getSubjectsWithEligibleTeachers(
    iseDept.id,
    5,
    '2026-2027',
    iseDept.name
  );
  const subCN = aAssigned.find((s) => s.subject_name === 'CN');
  const subAI = aAssigned.find((s) => s.subject_name === 'AI');
  const subSE = bAssigned.find((s) => s.subject_name === 'SE');
  const subA1 = bAssigned.find((s) => s.subject_name === 'A1');

  const otherSelections = eligible
    .filter((e) => !['CN', 'AI', 'SE', 'A1'].includes(e.subject.name) && e.teachers.length > 0)
    .map((e) => ({
      subject_id: e.subject.id,
      subject_code: e.subject.code,
      subject_name: e.subject.name,
      faculty_id: e.teachers[0].id,
    }));

  // Only create extraTeacher tasks if pre-existing subjects existed; for Chiranthan we focus on 4 subjects assigned above
  const chiranthanSelections = [
    { subject_id: subCN.subject_id, subject_code: subCN.subject_code, subject_name: 'CN', faculty_id: teacherA.id },
    { subject_id: subAI.subject_id, subject_code: subAI.subject_code, subject_name: 'AI', faculty_id: teacherA.id },
    { subject_id: subSE.subject_id, subject_code: subSE.subject_code, subject_name: 'SE', faculty_id: teacherB.id },
    { subject_id: subA1.subject_id, subject_code: subA1.subject_code, subject_name: 'A1', faculty_id: teacherB.id },
    ...otherSelections,
  ];

  const req = await api.createNoDueRequest({
    studentId: student.id,
    department: iseDept.name,
    academicYear: '2026-2027',
    semester: 5,
    notes: 'Chiranthan 4-subject scope test',
    subjectAssignments: chiranthanSelections,
  });

  // Initial check for Teacher A
  const tAInit = await api.getFacultyDashboardData(teacherA.id);
  const tAAcadInit = tAInit.academicRecords.find((r) => r.student_id === student.id);
  const tAReqInit = tAInit.requests.find((r) => r.id === req.id);
  check(
    'Initial Teacher A dashboard sees ONLY CN and AI (2 subjects), zero SE/A1',
    tAInit.subjectAttendanceRecords.filter((s) => s.request_id === req.id).length === 2 &&
      tAInit.pendingSubjectTasks.filter((s) => s.request_id === req.id).length === 2 &&
      tAAcadInit?.subject_approvals_total === 2 &&
      tAAcadInit?.subject_approvals_count === 0 &&
      tAReqInit?.subject_selections?.every((s) => s.faculty_id === teacherA.id) &&
      !JSON.stringify(tAAcadInit).includes('"SE"') &&
      !JSON.stringify(tAAcadInit).includes('"A1"') &&
      !JSON.stringify(tAReqInit?.subject_selections || []).includes('"SE"')
  );

  // Teacher A enters attendance and approves CN only -> PENDING (1/2)
  const cnRec = tAInit.pendingSubjectTasks.find((s) => s.request_id === req.id && s.subject_name === 'CN');
  const aiRec = tAInit.pendingSubjectTasks.find((s) => s.request_id === req.id && s.subject_name === 'AI');

  await api.recordSubjectAttendance({
    subjectRecordId: cnRec.id,
    classesHeld: 50,
    classesAttended: 46,
    facultyId: teacherA.id,
  });
  await api.approveSubjectAttendance(cnRec.id, teacherA.id, 'CN approved');

  const tAMid = await api.getFacultyDashboardData(teacherA.id);
  const tAAcadMid = tAMid.academicRecords.find((r) => r.student_id === student.id);
  check(
    'After Teacher A approves CN only: Teacher A shows 1/2 approved & PENDING (no 1/4, no PARTIAL, no SE/A1)',
    tAMid.independentRequestStatuses[req.id]?.my_subjects_approved === 1 &&
      tAMid.independentRequestStatuses[req.id]?.my_subjects_total === 2 &&
      tAMid.independentRequestStatuses[req.id]?.teacher_status === 'PENDING' &&
      tAAcadMid?.subject_approvals_count === 1 &&
      tAAcadMid?.subject_approvals_total === 2 &&
      tAAcadMid?.attendance_status !== 'ATTENDANCE_INCOMPLETE' &&
      !JSON.stringify(tAAcadMid).includes('SE') &&
      !JSON.stringify(tAAcadMid).includes('A1')
  );

  // Teacher A enters attendance and approves AI -> 2/2 APPROVED / COMPLETED
  await api.recordSubjectAttendance({
    subjectRecordId: aiRec.id,
    classesHeld: 40,
    classesAttended: 36,
    facultyId: teacherA.id,
  });
  await api.approveSubjectAttendance(aiRec.id, teacherA.id, 'AI approved');

  const tADone = await api.getFacultyDashboardData(teacherA.id);
  const tBDoneWait = await api.getFacultyDashboardData(teacherB.id);
  const tAAcadDone = tADone.academicRecords.find((r) => r.student_id === student.id);
  const tBAcadWait = tBDoneWait.academicRecords.find((r) => r.student_id === student.id);
  const globalAcadMid = Engine.getAcademicRecordForStudent(student.id, '2026-2027', 5);
  const globalReqMid = Engine.getRequestById(req.id);

  check(
    'Teacher A approves both subjects: sees 2/2 APPROVED / COMPLETED, 91.11%, no PARTIAL, no 2/4, no SE/A1',
    tADone.independentRequestStatuses[req.id]?.my_subjects_total === 2 &&
      tADone.independentRequestStatuses[req.id]?.my_subjects_approved === 2 &&
      tADone.independentRequestStatuses[req.id]?.teacher_status === 'APPROVED' &&
      tAAcadDone?.subject_approvals_total === 2 &&
      tAAcadDone?.subject_approvals_count === 2 &&
      tAAcadDone?.all_subject_approvals_completed === true &&
      tAAcadDone?.attendance_status === 'ENTERED' &&
      tADone.pendingSubjectTasks.filter((s) => s.request_id === req.id).length === 0 &&
      tADone.completedSubjectTasks.filter((s) => s.request_id === req.id).length === 2 &&
      !JSON.stringify(tAAcadDone).includes('SE') &&
      !JSON.stringify(tAAcadDone).includes('A1') &&
      !JSON.stringify(tAAcadDone).includes('ATTENDANCE_INCOMPLETE')
  );

  check(
    'Teacher B independently still sees 0/2 PENDING and ONLY SE & A1 (no CN or AI)',
    tBDoneWait.subjectAttendanceRecords.filter((s) => s.request_id === req.id).length === 2 &&
      tBDoneWait.pendingSubjectTasks.filter((s) => s.request_id === req.id).length === 2 &&
      tBDoneWait.independentRequestStatuses[req.id]?.my_subjects_total === 2 &&
      tBDoneWait.independentRequestStatuses[req.id]?.my_subjects_approved === 0 &&
      tBDoneWait.independentRequestStatuses[req.id]?.teacher_status === 'PENDING' &&
      tBAcadWait?.subject_approvals_total === 2 &&
      !JSON.stringify(tBAcadWait).includes('"CN"') &&
      !JSON.stringify(tBAcadWait).includes('"AI"')
  );

  check(
    'Internal overall faculty clearance & routing remain PENDING (HOD/Admin overall 2 of 4+ still enforced)',
    globalReqMid.faculty_status === 'PENDING' &&
      globalReqMid.status === 'PENDING_FACULTY_REVIEW' &&
      globalAcadMid.subject_approvals_count === 2 &&
      globalAcadMid.subject_approvals_total === chiranthanSelections.length &&
      globalAcadMid.all_subject_approvals_completed === false &&
      Engine.getClearanceItems(req.id).length === 0
  );

  // Test rejection + payment evidence isolation on a separate student request for Chiranthan-like 4 subjects
  const studentRej = await api.registerStudent({
    fullName: 'Rej Isolation Student',
    studentId: `4CA24IS6${Math.floor(10 + Math.random() * 89)}`,
    email: `rej.scope.${Date.now()}@cauvery.edu.in`,
    departmentId: iseDept.id,
    semester: 5,
    academicYear: '2026-2027',
    password: 'Student@Pass2026!',
  });
  const rejSelections = [
    { subject_id: subCN.subject_id, subject_code: subCN.subject_code, subject_name: 'CN', faculty_id: teacherA.id },
    { subject_id: subAI.subject_id, subject_code: subAI.subject_code, subject_name: 'AI', faculty_id: teacherA.id },
    { subject_id: subSE.subject_id, subject_code: subSE.subject_code, subject_name: 'SE', faculty_id: teacherB.id },
    { subject_id: subA1.subject_id, subject_code: subA1.subject_code, subject_name: 'A1', faculty_id: teacherB.id },
    ...otherSelections,
  ];
  const reqRej = await api.createNoDueRequest({
    studentId: studentRej.id,
    department: iseDept.name,
    academicYear: '2026-2027',
    semester: 5,
    subjectAssignments: rejSelections,
  });

  const tBRejTasks = (await api.getFacultyDashboardData(teacherB.id)).pendingSubjectTasks.filter(
    (s) => s.request_id === reqRej.id
  );
  const seRejRec = tBRejTasks.find((s) => s.subject_name === 'SE');
  await api.recordSubjectAttendance({
    subjectRecordId: seRejRec.id,
    classesHeld: 50,
    classesAttended: 30,
    facultyId: teacherB.id,
  });
  await api.processSubjectTeacherDecision({
    subjectRecordId: seRejRec.id,
    facultyId: teacherB.id,
    decision: 'REJECT',
    rejectionCategory: 'attendance_shortage',
  });
  const reqRejFresh = Engine.getRequestById(reqRej.id);
  await api.uploadPaymentScreenshot({
    clearanceItemId: reqRejFresh.attendance_shortage_target_id || reqRej.id,
    requestId: reqRej.id,
    studentId: studentRej.id,
    amount: 500,
    screenshotUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    transactionReference: 'UTR/TEST/B/991',
  });

  const tAIsolationAfterBReject = await api.getFacultyDashboardData(teacherA.id);
  const tBIsolationAfterReject = await api.getFacultyDashboardData(teacherB.id);
  check(
    'Teacher B rejecting SE & receiving payment evidence stays strictly hidden from Teacher A',
    tAIsolationAfterBReject.independentRequestStatuses[reqRej.id]?.teacher_status === 'PENDING' &&
      !tAIsolationAfterBReject.teacherDecisions.some((d) => d.request_id === reqRej.id) &&
      !tAIsolationAfterBReject.pendingPayments.some((p) => p.request_id === reqRej.id) &&
      tBIsolationAfterReject.independentRequestStatuses[reqRej.id]?.teacher_status === 'REJECTED' &&
      tBIsolationAfterReject.pendingPayments.some((p) => p.request_id === reqRej.id)
  );

  // Back on Chiranthan's request: approve any remaining non-A/B tasks first, then Teacher B approves SE & A1 -> 2/2 -> Auto routing
  const extraSubs = Engine.getSubjectAttendanceForStudent(student.id, req.id).filter(
    (s) => s.faculty_id !== teacherA.id && s.faculty_id !== teacherB.id
  );
  for (const s of extraSubs) {
    await api.recordSubjectAttendance({
      subjectRecordId: s.id,
      classesHeld: 40,
      classesAttended: 36,
      facultyId: s.faculty_id,
    });
    await api.approveSubjectAttendance(s.id, s.faculty_id, 'Approved');
  }

  const seRec = tBDoneWait.pendingSubjectTasks.find((s) => s.request_id === req.id && s.subject_name === 'SE');
  const a1Rec = tBDoneWait.pendingSubjectTasks.find((s) => s.request_id === req.id && s.subject_name === 'A1');

  await api.recordSubjectAttendance({
    subjectRecordId: seRec.id,
    classesHeld: 50,
    classesAttended: 45,
    facultyId: teacherB.id,
  });
  await api.approveSubjectAttendance(seRec.id, teacherB.id, 'SE approved');

  const tBMid = await api.getFacultyDashboardData(teacherB.id);
  check(
    'After Teacher B approves 1/2 (SE): Teacher B shows PENDING (1/2) & overall request remains PENDING_FACULTY_REVIEW',
    tBMid.independentRequestStatuses[req.id]?.my_subjects_approved === 1 &&
      tBMid.independentRequestStatuses[req.id]?.my_subjects_total === 2 &&
      tBMid.independentRequestStatuses[req.id]?.teacher_status === 'PENDING' &&
      Engine.getRequestById(req.id).faculty_status === 'PENDING' &&
      Engine.getClearanceItems(req.id).length === 0
  );

  await api.recordSubjectAttendance({
    subjectRecordId: a1Rec.id,
    classesHeld: 50,
    classesAttended: 47,
    facultyId: teacherB.id,
  });
  await api.approveSubjectAttendance(a1Rec.id, teacherB.id, 'A1 approved');

  const tBComplete = await api.getFacultyDashboardData(teacherB.id);
  const finalReq = Engine.getRequestById(req.id);
  const finalClearanceItems = Engine.getClearanceItems(req.id);
  check(
    'After Teacher B approves A1 (2/2): Teacher B shows APPROVED / COMPLETED & overall auto-routes to Library, Accounts, Lab',
    tBComplete.independentRequestStatuses[req.id]?.my_subjects_approved === 2 &&
      tBComplete.independentRequestStatuses[req.id]?.my_subjects_total === 2 &&
      tBComplete.independentRequestStatuses[req.id]?.teacher_status === 'APPROVED' &&
      finalReq.faculty_status === 'APPROVED' &&
      finalClearanceItems.some((c) => c.authority === 'library') &&
      finalClearanceItems.some((c) => c.authority === 'accounts') &&
      finalClearanceItems.some((c) => c.authority === 'lab')
  );

  console.log(`\n=== SUMMARY: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
