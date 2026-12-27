// ==============================================================================
// VERIFICATION SUITE: Authoritative Teacher Attendance Approval Rule
// Covers all 6 mandatory test cases + frontend/backend threshold warning rules
// ==============================================================================

import fs from 'fs';
import path from 'path';
import { api } from '../src/services/api.ts';
import { Engine } from '../src/services/store.ts';

let passed = 0;
let failed = 0;

function check(label, cond, detail = '') {
  if (cond) {
    console.log(`PASS: ${label}`);
    passed++;
  } else {
    console.error(`FAIL: ${label}${detail ? ` -> ${detail}` : ''}`);
    failed++;
  }
}

const VALID_PW = 'ClearCampus@2026!';
const QR_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

async function run() {
  console.log('=== VERIFY AUTHORITATIVE TEACHER ATTENDANCE APPROVAL RULE ===\n');

  const facSrc = fs.readFileSync(path.resolve('src/pages/FacultyDashboard.tsx'), 'utf-8');
  check(
    'UI keeps 85% threshold informational with warning while never disabling Approve below threshold',
    !facSrc.includes('hasAttendanceEntered && isEligible && isMySubjectsAllApproved') &&
      !facSrc.includes('Blocked: Attendance ${displayAttendancePct}% is below') &&
      facSrc.includes('Warning: Below {threshold}%') &&
      facSrc.includes('WARNING (&lt;{threshold}%)')
  );

  const admin = Engine.getProfiles().find((p) => p.role === 'admin');
  const depts = Engine.getDepartments();
  const cse = depts.find((d) => d.code === 'CSE') || Engine.addDepartment('CSE', 'Computer Science & Engineering', admin.id);

  // Confirm default 85% threshold & condonation rule remains false by default
  await api.updateAttendanceThreshold(85, admin.id);
  await api.updateCondonationRule(false, admin.id);
  check('Default attendance threshold is 85%', (await api.getAttendanceThreshold()) === 85);

  const hodCse = await api.provisionStaff({
    fullName: 'HOD CSE Auth',
    email: 'hod.cse.auth@cit.edu.in',
    role: 'hod',
    departmentId: cse.id,
    password: VALID_PW,
  }, admin.id);

  await api.provisionStaff({
    fullName: 'Library Officer Auth',
    email: 'lib.auth@cit.edu.in',
    role: 'library_staff',
    departmentId: cse.id,
    password: VALID_PW,
  }, admin.id);

  await api.provisionStaff({
    fullName: 'Accounts Officer Auth',
    email: 'acc.auth@cit.edu.in',
    role: 'accounts_staff',
    departmentId: cse.id,
    password: VALID_PW,
  }, admin.id);

  await api.provisionStaff({
    fullName: 'Lab Officer Auth',
    email: 'lab.auth@cit.edu.in',
    role: 'lab_staff',
    departmentId: cse.id,
    password: VALID_PW,
  }, admin.id);

  await api.savePaymentQr({
    authority: 'department',
    department_id: cse.id,
    department_name: cse.name,
    title: 'CSE Shortage Fine Desk Auth',
    upi_id: 'cit.cse.auth@upi',
    qr_image_url: QR_PNG,
    instructions: 'Scan QR and upload screenshot + UTR',
    is_active: true,
  }, hodCse.id);

  const t1 = await api.provisionStaff({ fullName: 'Prof. Auth One', email: 't1.auth@cit.edu.in', role: 'faculty', departmentId: cse.id, password: VALID_PW }, admin.id);
  const t2 = await api.provisionStaff({ fullName: 'Prof. Auth Two', email: 't2.auth@cit.edu.in', role: 'faculty', departmentId: cse.id, password: VALID_PW }, admin.id);
  const t3 = await api.provisionStaff({ fullName: 'Prof. Auth Three', email: 't3.auth@cit.edu.in', role: 'faculty', departmentId: cse.id, password: VALID_PW }, admin.id);
  const t4 = await api.provisionStaff({ fullName: 'Prof. Auth Four', email: 't4.auth@cit.edu.in', role: 'faculty', departmentId: cse.id, password: VALID_PW }, admin.id);

  const sub1 = Engine.createSubject({ code: 'AU501', name: 'Algorithms Auth', departmentId: cse.id, departmentName: cse.name, semester: 5, academicYear: '2026-2027' });
  const sub2 = Engine.createSubject({ code: 'AU502', name: 'DBMS Auth', departmentId: cse.id, departmentName: cse.name, semester: 5, academicYear: '2026-2027' });
  const sub3 = Engine.createSubject({ code: 'AU503', name: 'Operating Systems Auth', departmentId: cse.id, departmentName: cse.name, semester: 5, academicYear: '2026-2027' });
  const sub4 = Engine.createSubject({ code: 'AU504', name: 'Computer Networks Auth', departmentId: cse.id, departmentName: cse.name, semester: 5, academicYear: '2026-2027' });

  await api.assignTeacherSubject({ facultyId: t1.id, departmentId: cse.id, subjectName: sub1.name, subjectCode: sub1.code, semester: 5, academicYear: '2026-2027', adminId: admin.id });
  await api.assignTeacherSubject({ facultyId: t2.id, departmentId: cse.id, subjectName: sub2.name, subjectCode: sub2.code, semester: 5, academicYear: '2026-2027', adminId: admin.id });
  await api.assignTeacherSubject({ facultyId: t3.id, departmentId: cse.id, subjectName: sub3.name, subjectCode: sub3.code, semester: 5, academicYear: '2026-2027', adminId: admin.id });
  await api.assignTeacherSubject({ facultyId: t4.id, departmentId: cse.id, subjectName: sub4.name, subjectCode: sub4.code, semester: 5, academicYear: '2026-2027', adminId: admin.id });

  // ----------------------------------------------------------------------------
  // CASE 1: 90% attendance + teacher approval -> Approved
  // ----------------------------------------------------------------------------
  const stu90 = await api.registerStudent({
    fullName: 'Student Ninety',
    studentId: '1CR24CS401',
    departmentId: cse.id,
    semester: 5,
    academicYear: '2026-2027',
    password: VALID_PW,
  });
  const req90 = await api.createNoDueRequest({
    studentId: stu90.id,
    academicYear: '2026-2027',
    semester: 5,
    subjectAssignments: [{ subject_id: sub1.id, subject_name: sub1.name, faculty_id: t1.id }],
  });
  const sr90 = Engine.getSubjectAttendanceForStudent(stu90.id, req90.id)[0];
  await api.recordSubjectAttendance({ subjectRecordId: sr90.id, classesHeld: 50, classesAttended: 45, facultyId: t1.id });
  const app90 = await api.approveSubjectAttendance(sr90.id, t1.id, 'Approved at 90%');
  check(
    'Case 1: 90% attendance + teacher approval -> Approved, zero payment, auto-routes Library/Accounts/Lab',
    app90.subjectRecord.attendance_percentage === 90 &&
      app90.subjectRecord.approval_status === 'APPROVED' &&
      !app90.request.attendance_shortage_payment_required &&
      app90.request.faculty_status === 'APPROVED' &&
      app90.request.clearance_items?.length === 3
  );

  // ----------------------------------------------------------------------------
  // CASE 2: 80% attendance + teacher approval -> Approved, no payment
  // ----------------------------------------------------------------------------
  const stu80 = await api.registerStudent({
    fullName: 'Student Eighty',
    studentId: '1CR24CS402',
    departmentId: cse.id,
    semester: 5,
    academicYear: '2026-2027',
    password: VALID_PW,
  });
  const req80 = await api.createNoDueRequest({
    studentId: stu80.id,
    academicYear: '2026-2027',
    semester: 5,
    subjectAssignments: [{ subject_id: sub2.id, subject_name: sub2.name, faculty_id: t2.id }],
  });
  const sr80 = Engine.getSubjectAttendanceForStudent(stu80.id, req80.id)[0];
  await api.recordSubjectAttendance({ subjectRecordId: sr80.id, classesHeld: 50, classesAttended: 40, facultyId: t2.id });
  const acad80 = Engine.getAcademicRecordForStudent(stu80.id, '2026-2027', 5);
  const app80 = await api.approveSubjectAttendance(sr80.id, t2.id, 'Teacher approved at 80%');
  check(
    'Case 2: 80% attendance displays below-85% informational flag (is_eligible=false), teacher approves -> Approved, no payment, auto-routes',
    acad80.is_eligible === false &&
      app80.subjectRecord.attendance_percentage === 80 &&
      app80.subjectRecord.approval_status === 'APPROVED' &&
      app80.subjectRecord.resolution_type === 'TEACHER_APPROVED' &&
      !app80.request.attendance_shortage_payment_required &&
      (app80.request.rejection_payment_obligations?.length || 0) === 0 &&
      app80.request.faculty_status === 'APPROVED' &&
      app80.request.status === 'IN_REVIEW' &&
      app80.request.clearance_items?.length === 3
  );

  // ----------------------------------------------------------------------------
  // CASE 3: 70% attendance + teacher approval -> Approved, no payment
  // ----------------------------------------------------------------------------
  const stu70 = await api.registerStudent({
    fullName: 'Student Seventy',
    studentId: '1CR24CS403',
    departmentId: cse.id,
    semester: 5,
    academicYear: '2026-2027',
    password: VALID_PW,
  });
  const req70 = await api.createNoDueRequest({
    studentId: stu70.id,
    academicYear: '2026-2027',
    semester: 5,
    subjectAssignments: [{ subject_id: sub3.id, subject_name: sub3.name, faculty_id: t3.id }],
  });
  const sr70 = Engine.getSubjectAttendanceForStudent(stu70.id, req70.id)[0];
  await api.recordSubjectAttendance({ subjectRecordId: sr70.id, classesHeld: 50, classesAttended: 35, facultyId: t3.id });
  const app70 = await api.approveSubjectAttendance(sr70.id, t3.id, 'Teacher approved at 70%');
  check(
    'Case 3: 70% attendance + teacher approval -> Approved without payment and auto-routes to Library/Accounts/Lab',
    app70.subjectRecord.attendance_percentage === 70 &&
      app70.subjectRecord.approval_status === 'APPROVED' &&
      app70.subjectRecord.resolution_type === 'TEACHER_APPROVED' &&
      !app70.request.attendance_shortage_payment_required &&
      app70.request.faculty_status === 'APPROVED' &&
      app70.request.clearance_items?.length === 3
  );

  // ----------------------------------------------------------------------------
  // CASE 4: 80% attendance + teacher rejection -> Rejected, payment workflow
  // ----------------------------------------------------------------------------
  const stu80Rej = await api.registerStudent({
    fullName: 'Student Eighty Reject',
    studentId: '1CR24CS404',
    departmentId: cse.id,
    semester: 5,
    academicYear: '2026-2027',
    password: VALID_PW,
  });
  const req80Rej = await api.createNoDueRequest({
    studentId: stu80Rej.id,
    academicYear: '2026-2027',
    semester: 5,
    subjectAssignments: [{ subject_id: sub4.id, subject_name: sub4.name, faculty_id: t4.id }],
  });
  const sr80Rej = Engine.getSubjectAttendanceForStudent(stu80Rej.id, req80Rej.id)[0];
  await api.recordSubjectAttendance({ subjectRecordId: sr80Rej.id, classesHeld: 50, classesAttended: 40, facultyId: t4.id });
  const rej80 = await api.processSubjectTeacherDecision({
    subjectRecordId: sr80Rej.id,
    facultyId: t4.id,
    decision: 'REJECT',
    rejectionCategory: 'attendance_shortage',
  });
  check(
    'Case 4: 80% attendance + teacher rejection -> Rejected with independent payment obligation',
    rej80.subjectRecord.attendance_percentage === 80 &&
      rej80.subjectRecord.approval_status === 'REJECTED' &&
      rej80.request.rejection_payment_obligations?.length === 1 &&
      (rej80.request.clearance_items?.length || 0) === 0
  );

  // ----------------------------------------------------------------------------
  // CASE 5 & CASE 6: Multiple subjects with mixed decisions (90% Approve, 80% Approve,
  // 70% Approve, 80% Reject) -> processed independently -> only 1 payment for rejected
  // subject -> verify -> all resolved -> automatically activate Library, Accounts, Lab!
  // ----------------------------------------------------------------------------
  const stuMixed = await api.registerStudent({
    fullName: 'Student Mixed Decisions',
    studentId: '1CR24CS405',
    departmentId: cse.id,
    semester: 5,
    academicYear: '2026-2027',
    password: VALID_PW,
  });
  const reqMixed = await api.createNoDueRequest({
    studentId: stuMixed.id,
    academicYear: '2026-2027',
    semester: 5,
    subjectAssignments: [
      { subject_id: sub1.id, subject_name: sub1.name, faculty_id: t1.id },
      { subject_id: sub2.id, subject_name: sub2.name, faculty_id: t2.id },
      { subject_id: sub3.id, subject_name: sub3.name, faculty_id: t3.id },
      { subject_id: sub4.id, subject_name: sub4.name, faculty_id: t4.id },
    ],
  });
  const mixedSubs = Engine.getSubjectAttendanceForStudent(stuMixed.id, reqMixed.id);
  const m1 = mixedSubs.find((s) => s.subject_id === sub1.id);
  const m2 = mixedSubs.find((s) => s.subject_id === sub2.id);
  const m3 = mixedSubs.find((s) => s.subject_id === sub3.id);
  const m4 = mixedSubs.find((s) => s.subject_id === sub4.id);

  await api.recordSubjectAttendance({ subjectRecordId: m1.id, classesHeld: 50, classesAttended: 45, facultyId: t1.id }); // 90%
  await api.recordSubjectAttendance({ subjectRecordId: m2.id, classesHeld: 50, classesAttended: 40, facultyId: t2.id }); // 80%
  await api.recordSubjectAttendance({ subjectRecordId: m3.id, classesHeld: 50, classesAttended: 35, facultyId: t3.id }); // 70%
  await api.recordSubjectAttendance({ subjectRecordId: m4.id, classesHeld: 50, classesAttended: 40, facultyId: t4.id }); // 80%

  await api.approveSubjectAttendance(m1.id, t1.id, '90% ok');
  await api.approveSubjectAttendance(m2.id, t2.id, '80% approved by teacher');
  // Reject m4 first, verify payment, THEN let t3 approve m3 (70%) LAST to test both orderings!
  await api.processSubjectTeacherDecision({ subjectRecordId: m4.id, facultyId: t4.id, decision: 'REJECT', rejectionCategory: 'attendance_shortage' });

  const midMixed = Engine.getRequestById(reqMixed.id);
  check(
    'Case 5a: Mixed decisions create payment obligation ONLY for rejected sub4 (none for 80% approved sub2)',
    midMixed.rejection_payment_obligations?.length === 1 &&
      midMixed.rejection_payment_obligations[0].subject_record_id === m4.id &&
      midMixed.faculty_status === 'PENDING' &&
      (midMixed.clearance_items?.length || 0) === 0
  );

  // Pay and verify sub4 obligation
  const m4Obl = midMixed.rejection_payment_obligations[0];
  const m4Pay = await api.uploadPaymentScreenshot({
    clearanceItemId: m4Obl.payment_target_id,
    requestId: reqMixed.id,
    rejectionId: m4Obl.id,
    subjectRecordId: m4.id,
    studentId: stuMixed.id,
    screenshotUrl: QR_PNG,
    transactionReference: 'UTR/AUTH/MIXED/04',
  });
  await api.reviewPaymentEvidence({ submissionId: m4Pay.id, reviewerId: hodCse.id, confirm: true, remarks: 'Sub4 verified' });

  const beforeLastTeacher = Engine.getRequestById(reqMixed.id);
  check(
    'Case 5b: While sub3 (70%) is still awaiting Teacher 3 decision, Faculty stays incomplete',
    Engine.getSubjectAttendanceForStudent(stuMixed.id, reqMixed.id).find((s) => s.id === m4.id)?.approval_status === 'APPROVED' &&
      beforeLastTeacher.faculty_status === 'PENDING' &&
      (beforeLastTeacher.clearance_items?.length || 0) === 0
  );

  // Now Teacher 3 approves sub3 at 70% -> NO payment needed -> automatically completes Faculty & routes Library/Accounts/Lab!
  const finalMixed = await api.approveSubjectAttendance(m3.id, t3.id, 'Teacher 3 approved 70%');
  check(
    'Case 6: Final teacher approving 70% without payment activates Library, Accounts & Lab in parallel cleanly',
    finalMixed.subjectRecord.approval_status === 'APPROVED' &&
      finalMixed.subjectRecord.resolution_type === 'TEACHER_APPROVED' &&
      finalMixed.request.faculty_status === 'APPROVED' &&
      finalMixed.request.status === 'IN_REVIEW' &&
      finalMixed.request.clearance_items?.length === 3 &&
      finalMixed.request.clearance_items.some((c) => c.authority === 'library' && c.status === 'PENDING') &&
      finalMixed.request.clearance_items.some((c) => c.authority === 'accounts' && c.status === 'PENDING') &&
      finalMixed.request.clearance_items.some((c) => c.authority === 'lab' && c.status === 'PENDING')
  );

  const logs = Engine.getAuditLogs();
  check(
    'Audit history preserves attendance records and below-threshold teacher approval audit',
    logs.some((l) => l.action === 'SUBJECT_TEACHER_APPROVE' && l.entity_id === m3.id) &&
      logs.some((l) => l.action === 'ATTENDANCE_THRESHOLD_WARNING_APPROVED' && l.entity_id === reqMixed.id)
  );

  console.log(`\n=== SUMMARY: ${passed} Passed, ${failed} Failed ===`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Unhandled error:', err);
  process.exit(1);
});
