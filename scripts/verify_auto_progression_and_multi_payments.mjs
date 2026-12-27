// ==============================================================================
// VERIFICATION SUITE: Automatic Clearance Progression & Independent 1-to-1
// Rejection Payments (All 12 Mandatory Test Cases)
// ==============================================================================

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

async function expectError(label, fn) {
  try {
    await fn();
    console.error(`FAIL: ${label} (expected error, succeeded)`);
    failed++;
  } catch {
    console.log(`PASS: ${label}`);
    passed++;
  }
}

const VALID_PW = 'ClearCampus@2026!';
const QR_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

async function run() {
  console.log('=== VERIFY AUTOMATIC PROGRESSION & MULTI-REJECTION PAYMENTS ===\n');

  const admin = Engine.getProfiles().find((p) => p.role === 'admin');
  const depts = Engine.getDepartments();
  const cse = depts.find((d) => d.code === 'CSE') || Engine.addDepartment('CSE', 'Computer Science & Engineering', admin.id);
  const ise = depts.find((d) => d.code === 'ISE') || Engine.addDepartment('ISE', 'Information Science & Engineering', admin.id);

  const hodCse = await api.provisionStaff({
    fullName: 'HOD CSE Auto',
    email: 'hod.cse.auto@cit.edu.in',
    role: 'hod',
    departmentId: cse.id,
    password: VALID_PW,
  }, admin.id);

  const hodIse = await api.provisionStaff({
    fullName: 'HOD ISE Auto',
    email: 'hod.ise.auto@cit.edu.in',
    role: 'hod',
    departmentId: ise.id,
    password: VALID_PW,
  }, admin.id);

  const libStaff = await api.provisionStaff({
    fullName: 'Library Officer Auto',
    email: 'lib.auto@cit.edu.in',
    role: 'library_staff',
    departmentId: cse.id,
    password: VALID_PW,
  }, admin.id);

  const accStaff = await api.provisionStaff({
    fullName: 'Accounts Officer Auto',
    email: 'acc.auto@cit.edu.in',
    role: 'accounts_staff',
    departmentId: cse.id,
    password: VALID_PW,
  }, admin.id);

  const labCse = await api.provisionStaff({
    fullName: 'Lab Officer CSE Auto',
    email: 'lab.cse.auto@cit.edu.in',
    role: 'lab_staff',
    departmentId: cse.id,
    password: VALID_PW,
  }, admin.id);

  await api.savePaymentQr({
    authority: 'department',
    department_id: cse.id,
    department_name: cse.name,
    title: 'CSE Shortage Fine Desk',
    upi_id: 'cit.cse.shortage@upi',
    qr_image_url: QR_PNG,
    instructions: 'Pay via UPI and upload screenshot + UTR',
    is_active: true,
  }, hodCse.id);

  const t1 = await api.provisionStaff({
    fullName: 'Teacher One Auto',
    email: 't1.auto@cit.edu.in',
    role: 'faculty',
    departmentId: cse.id,
    designation: 'Assistant Professor',
    password: VALID_PW,
  }, admin.id);

  const t2 = await api.provisionStaff({
    fullName: 'Teacher Two Auto',
    email: 't2.auto@cit.edu.in',
    role: 'faculty',
    departmentId: cse.id,
    designation: 'Associate Professor',
    password: VALID_PW,
  }, admin.id);

  const t3Ise = await api.provisionStaff({
    fullName: 'Teacher Three CrossDept Auto',
    email: 't3.ise.auto@cit.edu.in',
    role: 'faculty',
    departmentId: ise.id,
    designation: 'Professor',
    password: VALID_PW,
  }, admin.id);

  const subCnCatalog = Engine.createSubject({
    code: 'AP501',
    name: 'Computer Networks Auto',
    departmentId: cse.id,
    departmentName: cse.name,
    semester: 5,
    academicYear: '2026-2027',
  });
  const subAiCatalog = Engine.createSubject({
    code: 'AP502',
    name: 'Artificial Intelligence Auto',
    departmentId: cse.id,
    departmentName: cse.name,
    semester: 5,
    academicYear: '2026-2027',
  });
  const subSeCatalog = Engine.createSubject({
    code: 'AP503',
    name: 'Software Engineering Auto',
    departmentId: cse.id,
    departmentName: cse.name,
    semester: 5,
    academicYear: '2026-2027',
  });

  await api.assignTeacherSubject({
    facultyId: t1.id,
    departmentId: cse.id,
    subjectName: subCnCatalog.name,
    subjectCode: subCnCatalog.code,
    semester: 5,
    academicYear: '2026-2027',
    adminId: admin.id,
  });
  await api.assignTeacherSubject({
    facultyId: t2.id,
    departmentId: cse.id,
    subjectName: subAiCatalog.name,
    subjectCode: subAiCatalog.code,
    semester: 5,
    academicYear: '2026-2027',
    adminId: admin.id,
  });
  await api.assignTeacherSubject({
    facultyId: t3Ise.id,
    departmentId: ise.id,
    subjectName: subSeCatalog.name,
    subjectCode: subSeCatalog.code,
    semester: 5,
    academicYear: '2026-2027',
    adminId: admin.id,
  });
  await api.assignTeacherSubject({
    facultyId: t3Ise.id,
    departmentId: cse.id,
    subjectName: subSeCatalog.name,
    subjectCode: subSeCatalog.code,
    semester: 5,
    academicYear: '2026-2027',
    adminId: admin.id,
  });

  // ----------------------------------------------------------------------------
  // TEST 1 & TEST 2: Single rejection -> 1 payment -> upload doesn't auto-approve
  // -> authorized verify resolves & auto-routes Library/Accounts/Lab
  // ----------------------------------------------------------------------------
  const stuSingle = await api.registerStudent({
    fullName: 'Student Single Auto',
    studentId: '1CR24CS301',
    departmentId: cse.id,
    semester: 5,
    academicYear: '2026-2027',
    password: VALID_PW,
  });

  const reqSingle = await api.createNoDueRequest({
    studentId: stuSingle.id,
    academicYear: '2026-2027',
    semester: 5,
    subjectAssignments: [{ subject_id: subCnCatalog.id, subject_name: subCnCatalog.name, faculty_id: t1.id }],
  });
  const subSingle = Engine.getSubjectAttendanceForStudent(stuSingle.id, reqSingle.id)[0];

  await api.recordSubjectAttendance({
    subjectRecordId: subSingle.id,
    classesHeld: 50,
    classesAttended: 32,
    facultyId: t1.id,
  });
  const rejSingleRes = await api.processSubjectTeacherDecision({
    subjectRecordId: subSingle.id,
    facultyId: t1.id,
    decision: 'REJECT',
    rejectionCategory: 'attendance_shortage',
  });
  const oblSingle = rejSingleRes.request.rejection_payment_obligations?.[0];
  check(
    'Test 2a: Single teacher rejection creates 1 independent payment obligation linked to subject & teacher',
    rejSingleRes.request.rejection_payment_obligations?.length === 1 &&
      oblSingle?.subject_record_id === subSingle.id &&
      oblSingle?.faculty_id === t1.id &&
      Boolean(oblSingle?.payment_target_id?.startsWith('rej-pay-')) &&
      rejSingleRes.request.faculty_stage_state === 'PENDING_PAYMENT'
  );

  const paySingle = await api.uploadPaymentScreenshot({
    clearanceItemId: oblSingle.payment_target_id,
    requestId: reqSingle.id,
    rejectionId: oblSingle.id,
    subjectRecordId: subSingle.id,
    studentId: stuSingle.id,
    screenshotUrl: QR_PNG,
    transactionReference: 'UTR/SINGLE/001',
  });
  const afterUploadSingle = Engine.getRequestById(reqSingle.id);
  check(
    'Test 2b: Uploading screenshot sets PAYMENT_VERIFICATION_PENDING and does NOT auto-approve or auto-route',
    paySingle.verification_status === 'PENDING_REVIEW' &&
      afterUploadSingle.status === 'PAYMENT_VERIFICATION_PENDING' &&
      afterUploadSingle.faculty_stage_state === 'PAYMENT_VERIFICATION_PENDING' &&
      afterUploadSingle.faculty_status === 'PENDING' &&
      (afterUploadSingle.clearance_items?.length || 0) === 0
  );

  await expectError('Test 8a: Duplicate payment upload blocked while PENDING_REVIEW', () =>
    api.uploadPaymentScreenshot({
      clearanceItemId: oblSingle.payment_target_id,
      requestId: reqSingle.id,
      rejectionId: oblSingle.id,
      studentId: stuSingle.id,
      screenshotUrl: QR_PNG,
      transactionReference: 'UTR/SINGLE/DUP',
    })
  );

  const verSingle = await api.reviewPaymentEvidence({
    submissionId: paySingle.id,
    reviewerId: t1.id,
    confirm: true,
    remarks: 'Confirmed CN fine',
  });
  const afterVerSingle = Engine.getRequestById(reqSingle.id);
  const subSingleAfter = Engine.getSubjectAttendanceForStudent(stuSingle.id, reqSingle.id)[0];
  check(
    'Test 2c: Authorized payment verification resolves rejection & automatically starts Library, Accounts, Lab in parallel',
    verSingle.verification_status === 'CONFIRMED' &&
      subSingleAfter.approval_status === 'APPROVED' &&
      subSingleAfter.resolution_type === 'PAYMENT_VERIFIED' &&
      afterVerSingle.faculty_status === 'APPROVED' &&
      afterVerSingle.faculty_stage_state === 'COMPLETED' &&
      afterVerSingle.status === 'IN_REVIEW' &&
      afterVerSingle.clearance_items?.length === 3 &&
      afterVerSingle.clearance_items.some((c) => c.authority === 'library' && c.status === 'PENDING') &&
      afterVerSingle.clearance_items.some((c) => c.authority === 'accounts' && c.status === 'PENDING') &&
      afterVerSingle.clearance_items.some((c) => c.authority === 'lab' && c.status === 'PENDING')
  );

  await expectError('Test 8b: Duplicate payment verification blocked on already CONFIRMED submission', () =>
    api.reviewPaymentEvidence({
      submissionId: paySingle.id,
      reviewerId: t1.id,
      confirm: true,
      remarks: 'Double verify attempt',
    })
  );
  await expectError('Test 8c: Duplicate upload blocked on already CONFIRMED obligation', () =>
    api.uploadPaymentScreenshot({
      clearanceItemId: oblSingle.payment_target_id,
      requestId: reqSingle.id,
      rejectionId: oblSingle.id,
      studentId: stuSingle.id,
      screenshotUrl: QR_PNG,
      transactionReference: 'UTR/SINGLE/AFTER',
    })
  );

  // ----------------------------------------------------------------------------
  // TEST 3, 4, 5, 6, 7, 9, 10, 11, 12: Multi-Teacher (CN=t1, AI=t2, SE=t3Ise)
  // ----------------------------------------------------------------------------
  const stuMulti = await api.registerStudent({
    fullName: 'Student Multi Auto',
    studentId: '1CR24CS302',
    departmentId: cse.id,
    semester: 5,
    academicYear: '2026-2027',
    password: VALID_PW,
  });

  const reqMulti = await api.createNoDueRequest({
    studentId: stuMulti.id,
    academicYear: '2026-2027',
    semester: 5,
    subjectAssignments: [
      { subject_id: subCnCatalog.id, subject_name: subCnCatalog.name, faculty_id: t1.id },
      { subject_id: subAiCatalog.id, subject_name: subAiCatalog.name, faculty_id: t2.id },
      { subject_id: subSeCatalog.id, subject_name: subSeCatalog.name, faculty_id: t3Ise.id },
    ],
  });
  const subsMulti = Engine.getSubjectAttendanceForStudent(stuMulti.id, reqMulti.id);
  const subCn = subsMulti.find((s) => s.subject_name === subCnCatalog.name);
  const subAi = subsMulti.find((s) => s.subject_name === subAiCatalog.name);
  const subSe = subsMulti.find((s) => s.subject_name === subSeCatalog.name);

  await api.recordSubjectAttendance({ subjectRecordId: subSe.id, classesHeld: 50, classesAttended: 46, facultyId: t3Ise.id });
  const afterT3Approve = await api.approveSubjectAttendance(subSe.id, t3Ise.id, 'SE OK (92%)');
  check(
    'Test 1/5a: Single teacher (SE) approval leaves overall request incomplete & unrouted while CN and AI pending',
    afterT3Approve.subjectRecord.approval_status === 'APPROVED' &&
      afterT3Approve.request.faculty_status === 'PENDING' &&
      (afterT3Approve.request.clearance_items?.length || 0) === 0
  );

  await api.recordSubjectAttendance({ subjectRecordId: subCn.id, classesHeld: 50, classesAttended: 30, facultyId: t1.id });
  await api.recordSubjectAttendance({ subjectRecordId: subAi.id, classesHeld: 40, classesAttended: 24, facultyId: t2.id });

  await api.processSubjectTeacherDecision({ subjectRecordId: subCn.id, facultyId: t1.id, decision: 'REJECT', rejectionCategory: 'attendance_shortage' });
  const afterBothRej = await api.processSubjectTeacherDecision({ subjectRecordId: subAi.id, facultyId: t2.id, decision: 'REJECT', rejectionCategory: 'attendance_shortage' });

  const reqMultiAfterRejs = Engine.getRequestById(reqMulti.id);
  const cnObl = reqMultiAfterRejs.rejection_payment_obligations?.find((o) => o.subject_record_id === subCn.id);
  const aiObl = reqMultiAfterRejs.rejection_payment_obligations?.find((o) => o.subject_record_id === subAi.id);
  check(
    'Test 3/5b: 2 rejected teachers create 2 distinct payment obligations (not 1, not 3) with unique targets',
    reqMultiAfterRejs.rejection_payment_obligations?.length === 2 &&
      Boolean(cnObl?.payment_target_id) &&
      Boolean(aiObl?.payment_target_id) &&
      cnObl.payment_target_id !== aiObl.payment_target_id &&
      afterBothRej.request.faculty_status === 'PENDING'
  );

  await expectError('Test 6: Ambiguous generic dept-shortage payment blocked when 2 separate rejections exist', () =>
    api.uploadPaymentScreenshot({
      clearanceItemId: `dept-shortage-${reqMulti.id}`,
      requestId: reqMulti.id,
      studentId: stuMulti.id,
      screenshotUrl: QR_PNG,
      transactionReference: 'UTR/AMBIG/999',
    })
  );

  const payCn = await api.uploadPaymentScreenshot({
    clearanceItemId: cnObl.payment_target_id,
    requestId: reqMulti.id,
    rejectionId: cnObl.id,
    subjectRecordId: subCn.id,
    studentId: stuMulti.id,
    screenshotUrl: QR_PNG,
    transactionReference: 'UTR/MULTI/CN/01',
  });

  const blockedActors = [stuMulti.id, libStaff.id, accStaff.id, labCse.id, admin.id, hodIse.id, t2.id, t3Ise.id];
  let allBlocked = true;
  for (const actorId of blockedActors) {
    try {
      await api.reviewPaymentEvidence({ submissionId: payCn.id, reviewerId: actorId, confirm: true, remarks: 'Unauthorized' });
      allBlocked = false;
    } catch {
      // expected
    }
  }
  check('Test 9: Student, Admin, Lib/Acc/Lab, wrong HOD, and non-owning teachers (t2/t3) are all blocked from verifying CN payment', allBlocked);

  await api.reviewPaymentEvidence({ submissionId: payCn.id, reviewerId: t1.id, confirm: true, remarks: 'CN fine confirmed' });
  const midMulti = Engine.getRequestById(reqMulti.id);
  const subsMid = Engine.getSubjectAttendanceForStudent(stuMulti.id, reqMulti.id);
  check(
    'Test 3b/6b: Paying & verifying CN resolves ONLY CN; AI remains REJECTED/PENDING_PAYMENT and request stays blocked before routing',
    subsMid.find((s) => s.id === subCn.id)?.approval_status === 'APPROVED' &&
      subsMid.find((s) => s.id === subAi.id)?.approval_status === 'REJECTED' &&
      midMulti.rejection_payment_obligations?.find((o) => o.id === cnObl.id)?.resolved === true &&
      midMulti.rejection_payment_obligations?.find((o) => o.id === aiObl.id)?.resolved === false &&
      midMulti.faculty_status === 'PENDING' &&
      midMulti.status === 'ACTION_REQUIRED' &&
      (midMulti.clearance_items?.length || 0) === 0
  );

  const payAiBad = await api.uploadPaymentScreenshot({
    clearanceItemId: aiObl.payment_target_id,
    requestId: reqMulti.id,
    rejectionId: aiObl.id,
    subjectRecordId: subAi.id,
    studentId: stuMulti.id,
    screenshotUrl: QR_PNG,
    transactionReference: 'UTR/AI/BAD/01',
  });
  const rejAiPay = await api.reviewPaymentEvidence({
    submissionId: payAiBad.id,
    reviewerId: hodCse.id,
    confirm: false,
    remarks: 'Screenshot cropped, UTR illegible',
  });
  const reqAfterPayRej = Engine.getRequestById(reqMulti.id);
  check(
    'Test 7a: Rejected AI payment keeps AI unresolved, Faculty incomplete, and allows student re-upload for AI',
    rejAiPay.verification_status === 'REJECTED' &&
      reqAfterPayRej.rejection_payment_obligations?.find((o) => o.id === aiObl.id)?.payment_status === 'REJECTED' &&
      reqAfterPayRej.rejection_payment_obligations?.find((o) => o.id === aiObl.id)?.resolved === false &&
      reqAfterPayRej.faculty_status === 'PENDING' &&
      (reqAfterPayRej.clearance_items?.length || 0) === 0
  );

  const payAiGood = await api.uploadPaymentScreenshot({
    clearanceItemId: aiObl.payment_target_id,
    requestId: reqMulti.id,
    rejectionId: aiObl.id,
    subjectRecordId: subAi.id,
    studentId: stuMulti.id,
    screenshotUrl: QR_PNG,
    transactionReference: 'UTR/AI/GOOD/02',
  });
  check('Test 7b: Resubmitted payment preserves resubmission_of reference', payAiGood.resubmission_of === payAiBad.id);

  await api.reviewPaymentEvidence({
    submissionId: payAiGood.id,
    reviewerId: t2.id,
    confirm: true,
    remarks: 'AI fine UTR confirmed',
  });
  const routedMulti = Engine.getRequestById(reqMulti.id);
  check(
    'Test 4/5c: After final AI payment verification, Faculty completes & Library, Accounts, Lab activate simultaneously',
    routedMulti.faculty_status === 'APPROVED' &&
      routedMulti.faculty_stage_state === 'COMPLETED' &&
      routedMulti.status === 'IN_REVIEW' &&
      routedMulti.clearance_items?.length === 3 &&
      routedMulti.clearance_items.every((c) => c.status === 'PENDING')
  );

  // ----------------------------------------------------------------------------
  // TEST 10: Cross-department teacher rejects FIRST, payment verified FIRST,
  // THEN remaining pending CSE teacher approves -> Auto-progression triggers!
  // ----------------------------------------------------------------------------
  const stuCross = await api.registerStudent({
    fullName: 'Student Cross Order Auto',
    studentId: '1CR24CS303',
    departmentId: cse.id,
    semester: 5,
    academicYear: '2026-2027',
    password: VALID_PW,
  });
  const reqCross = await api.createNoDueRequest({
    studentId: stuCross.id,
    academicYear: '2026-2027',
    semester: 5,
    subjectAssignments: [
      { subject_id: subCnCatalog.id, subject_name: subCnCatalog.name, faculty_id: t1.id },
      { subject_id: subSeCatalog.id, subject_name: subSeCatalog.name, faculty_id: t3Ise.id },
    ],
  });
  const crossSubs = Engine.getSubjectAttendanceForStudent(stuCross.id, reqCross.id);
  const cCn = crossSubs.find((s) => s.subject_name === subCnCatalog.name);
  const cSe = crossSubs.find((s) => s.subject_name === subSeCatalog.name);

  await api.recordSubjectAttendance({ subjectRecordId: cSe.id, classesHeld: 50, classesAttended: 31, facultyId: t3Ise.id });
  const cRej = await api.processSubjectTeacherDecision({ subjectRecordId: cSe.id, facultyId: t3Ise.id, decision: 'REJECT', rejectionCategory: 'attendance_shortage' });
  const cObl = cRej.request.rejection_payment_obligations?.[0];
  const cPay = await api.uploadPaymentScreenshot({
    clearanceItemId: cObl.payment_target_id,
    requestId: reqCross.id,
    rejectionId: cObl.id,
    subjectRecordId: cSe.id,
    studentId: stuCross.id,
    screenshotUrl: QR_PNG,
    transactionReference: 'UTR/CROSS/SE/01',
  });
  await api.reviewPaymentEvidence({ submissionId: cPay.id, reviewerId: t3Ise.id, confirm: true, remarks: 'Cross-dept teacher verified SE' });
  const midCross = Engine.getRequestById(reqCross.id);
  check(
    'Test 10a: Cross-dept teacher payment verification resolves SE but waits while CN is still Pending',
    Engine.getSubjectAttendanceForStudent(stuCross.id, reqCross.id).find((s) => s.id === cSe.id)?.approval_status === 'APPROVED' &&
      midCross.faculty_status === 'PENDING' &&
      (midCross.clearance_items?.length || 0) === 0
  );

  await api.recordSubjectAttendance({ subjectRecordId: cCn.id, classesHeld: 50, classesAttended: 46, facultyId: t1.id });
  const finalCross = await api.approveSubjectAttendance(cCn.id, t1.id, 'CN OK');
  check(
    'Test 10b: Last pending teacher (CN) approving after SE payment verification triggers immediate auto-routing',
    finalCross.request.faculty_status === 'APPROVED' &&
      finalCross.request.status === 'IN_REVIEW' &&
      finalCross.request.clearance_items?.length === 3
  );

  // ----------------------------------------------------------------------------
  // TEST 11 & TEST 12: Parallel Library/Accounts/Lab -> HOD Final Approval ->
  // Verification ID + Persistence + Audit History Check
  // ----------------------------------------------------------------------------
  const libItem = routedMulti.clearance_items.find((c) => c.authority === 'library');
  const accItem = routedMulti.clearance_items.find((c) => c.authority === 'accounts');
  const labItem = routedMulti.clearance_items.find((c) => c.authority === 'lab');

  await api.processLibraryDecision({ itemId: libItem.id, reviewerId: libStaff.id, decision: 'approve', remarks: 'Library clear' });
  await api.processAccountsDecision({ itemId: accItem.id, reviewerId: accStaff.id, decision: 'approve', remarks: 'Accounts clear' });
  await api.processLabDecision({ itemId: labItem.id, reviewerId: labCse.id, decision: 'approve', remarks: 'Lab clear' });

  const readyForHod = Engine.getRequestById(reqMulti.id);
  check('Test 11a: Parallel clearances complete -> status unlocks HOD_REVIEW', readyForHod.status === 'HOD_REVIEW');

  const clearedReq = await api.processHodFinalClearance({
    requestId: reqMulti.id,
    hodId: hodCse.id,
    decision: 'approve',
    remarks: 'Final No-Due Clearance Approved',
  });
  check(
    'Test 11b: HOD Final Clearance generates Verification ID and sets Hall Ticket ELIGIBLE',
    clearedReq.status === 'CLEARED' &&
      Boolean(clearedReq.verification_id) &&
      clearedReq.hall_ticket_eligibility === 'ELIGIBLE'
  );

  const reloadedReq = Engine.getRequestById(reqMulti.id);
  const logs = Engine.getAuditLogs();
  check(
    'Test 12: Reload state intact (same ID, 3 clearance items, 3 payment submissions, complete audit trail)',
    reloadedReq?.id === reqMulti.id &&
      reloadedReq?.clearance_items?.length === 3 &&
      reloadedReq?.payment_history?.length === 3 &&
      logs.some((l) => l.action === 'SUBJECT_REJECTION_RESOLVED_BY_PAYMENT' && l.new_state?.request_id === reqMulti.id) &&
      logs.some((l) => l.action === 'AUTO_ROUTE_DEPARTMENTS' && l.entity_id === reqMulti.id)
  );

  console.log(`\n=== SUMMARY: ${passed} Passed, ${failed} Failed ===`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Unhandled error:', err);
  process.exit(1);
});
