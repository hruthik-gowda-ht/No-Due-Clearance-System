// ==============================================================================
// VERIFICATION SCRIPT: Predefined Rejection Reasons & Attendance Fine Payment
// Tests:
//   1. Predefined rejection reasons (No Assignment, Attendance Shortage, Other)
//   2. Mandatory explanation validation for "Other"
//   3. Dynamic Admin Department QR upload, payment amount, instructions & enable/disable
//   4. Department-scoped student QR isolation (no cross-department leakage)
//   5. Attendance Shortage payment workflow (upload never auto-verifies; verify never auto-approves)
//   6. Responsible department reviewer authorization isolation
//   7. Payment rejection with mandatory reason & resubmission preserving Request ID + history
//   8. Attendance eligibility non-bypass enforcement (default blocked; explicit condonation rule support)
//   9. Department desk (Accounts/Lab/Library) payment verification & separate approval
// ==============================================================================

import { Engine, initializeEngine } from '../src/services/store.ts';
import { api } from '../src/services/api.ts';

let passed = 0;
let failed = 0;

function check(label, condition, detail = '') {
  if (condition) {
    console.log(`✅ [PASS] ${label}`);
    passed++;
  } else {
    console.error(`❌ [FAIL] ${label}${detail ? ' -> ' + detail : ''}`);
    failed++;
  }
}

async function run() {
  console.log('\n=== VERIFY REJECTION REASONS & ATTENDANCE FINE PAYMENT WORKFLOW ===\n');
  initializeEngine();

  // Bootstrap Admin
  const tempPass = process.env.INITIAL_ADMIN_PASSWORD || 'TemporarySetupPass@2026';
  const admin = Engine.bootstrapInitialAdmin('admin@gmail.com', tempPass);
  const loggedAdmin = Engine.authenticateStaff('admin@gmail.com', tempPass);
  Engine.changePassword(loggedAdmin.id, tempPass, 'AdminSecure#2026');

  const depts = Engine.getDepartments();
  const cseDept = depts.find((d) => d.code === 'CSE');
  const eceDept = depts.find((d) => d.code === 'ECE');
  check('CSE & ECE departments available', Boolean(cseDept && eceDept));

  // Register & verify Faculty (CSE & ECE), HOD (CSE), Accounts Staff, Library Staff, Lab Staff
  const facCse1 = await api.registerStaff({
    fullName: 'Prof. Ananya CSE',
    email: 'ananya.cse@cauvery.edu.in',
    password: 'StrongPassword@123',
    staffId: 'FAC-CSE-PAY-1',
    departmentId: cseDept.id,
    designation: 'Assistant Professor',
    requestedRole: 'faculty',
    subjectAssignments: [
      { subject_name: 'Software Engineering', subject_code: 'BCS501', semester: 5 },
      { subject_name: 'Computer Networks', subject_code: 'BCS502', semester: 5 },
    ],
  });
  await api.verifyStaffRole({ staffId: facCse1.id, adminId: admin.id, approvedRole: 'faculty' });

  const facCse2 = await api.registerStaff({
    fullName: 'Prof. Unrelated CSE',
    email: 'unrelated.cse@cauvery.edu.in',
    password: 'StrongPassword@123',
    staffId: 'FAC-CSE-PAY-2',
    departmentId: cseDept.id,
    designation: 'Assistant Professor',
    requestedRole: 'faculty',
    subjectAssignments: [
      { subject_name: 'Cloud Computing', subject_code: 'BCS701', semester: 7 },
    ],
  });
  await api.verifyStaffRole({ staffId: facCse2.id, adminId: admin.id, approvedRole: 'faculty' });

  const facEce = await api.registerStaff({
    fullName: 'Prof. Kiran ECE',
    email: 'kiran.ece@cauvery.edu.in',
    password: 'StrongPassword@123',
    staffId: 'FAC-ECE-PAY-1',
    departmentId: eceDept.id,
    designation: 'Assistant Professor',
    requestedRole: 'faculty',
    subjectAssignments: [
      { subject_name: 'Digital Signal Processing', subject_code: 'BEC502', semester: 5 },
    ],
  });
  await api.verifyStaffRole({ staffId: facEce.id, adminId: admin.id, approvedRole: 'faculty' });

  const hodCse = await api.registerStaff({
    fullName: 'Dr. Ramesh HOD CSE',
    email: 'hod.cse.pay@cauvery.edu.in',
    password: 'StrongPassword@123',
    staffId: 'HOD-CSE-PAY-1',
    departmentId: cseDept.id,
    designation: 'Professor & HOD',
    requestedRole: 'hod',
  });
  await api.verifyStaffRole({ staffId: hodCse.id, adminId: admin.id, approvedRole: 'hod' });

  const accStaff = await api.registerStaff({
    fullName: 'Mr. Suresh Accounts',
    email: 'accounts.pay@cauvery.edu.in',
    password: 'StrongPassword@123',
    staffId: 'ACC-PAY-1',
    departmentId: cseDept.id,
    designation: 'Accounts Officer',
    requestedRole: 'accounts_staff',
  });
  await api.verifyStaffRole({ staffId: accStaff.id, adminId: admin.id, approvedRole: 'accounts_staff' });

  const libStaff = await api.registerStaff({
    fullName: 'Ms. Meera Library',
    email: 'library.pay@cauvery.edu.in',
    password: 'StrongPassword@123',
    staffId: 'LIB-PAY-1',
    departmentId: cseDept.id,
    designation: 'Chief Librarian',
    requestedRole: 'library_staff',
  });
  await api.verifyStaffRole({ staffId: libStaff.id, adminId: admin.id, approvedRole: 'library_staff' });

  const labStaffCse = await api.registerStaff({
    fullName: 'Mr. Vivek Lab CSE',
    email: 'lab.cse.pay@cauvery.edu.in',
    password: 'StrongPassword@123',
    staffId: 'LAB-CSE-PAY-1',
    departmentId: cseDept.id,
    designation: 'Lab Instructor',
    requestedRole: 'lab_staff',
  });
  await api.verifyStaffRole({ staffId: labStaffCse.id, adminId: admin.id, approvedRole: 'lab_staff' });

  // Register Student in CSE
  const studentCse = await api.registerStudent({
    fullName: 'Rahul Shetty',
    studentId: '1CR22CS099',
    departmentId: cseDept.id,
    academicYear: '2026-2027',
    semester: 5,
    email: 'rahul.cs099@cauvery.edu.in',
    password: 'StrongPassword@123',
  });

  // Load semester 5 CSE subjects & create No-Due Request
  const eligibleSubjects = await api.getSubjectsWithEligibleTeachers(cseDept.id, 5, '2026-2027');
  const seSub = eligibleSubjects.find((e) => e.subject.name.toLowerCase().includes('software engineering'))?.subject;
  const cnSub = eligibleSubjects.find((e) => e.subject.name.toLowerCase().includes('computer networks'))?.subject;
  check('Student finds Software Engineering & Computer Networks for Sem 5 CSE', Boolean(seSub && cnSub));

  const req = await api.createNoDueRequest({
    studentId: studentCse.id,
    department: cseDept.id,
    academicYear: '2026-2027',
    semester: 5,
    notes: 'Submitting 5th Sem Clearance',
    subjectAssignments: [
      { subject_id: seSub.id, subject_name: seSub.name, faculty_id: facCse1.id },
      { subject_id: cnSub.id, subject_name: cnSub.name, faculty_id: facCse1.id },
    ],
  });
  const originalRequestId = req.id;
  const originalRequestCode = req.request_code;
  check('Unique No-Due request ID generated cleanly', Boolean(originalRequestId && originalRequestCode.startsWith('ND-')));

  // Record attendance < 85% (72%) for both subjects
  const subRecords = Engine.getSubjectAttendanceForStudent(studentCse.id, req.id);
  for (const sr of subRecords) {
    await api.recordSubjectAttendance({
      subjectRecordId: sr.id,
      classesHeld: 50,
      classesAttended: 36, // 72%
      facultyId: facCse1.id,
      remarks: '36 of 50 classes attended (72%)',
    });
  }

  // 1. Verify triggering attendance_shortage fails cleanly when department payment option is disabled by Admin
  const cseDemoQr = (await api.getPaymentQrs()).find((q) => q.authority === 'department' && q.department_id === cseDept.id);
  await api.togglePaymentQrActive(cseDemoQr.id, false, admin.id);
  let shortageBlockedWhenDisabled = false;
  try {
    await api.rejectFacultyAcademic(req.id, facCse1.id, 'attendance_shortage', '');
  } catch (e) {
    shortageBlockedWhenDisabled = true;
  }
  await api.togglePaymentQrActive(cseDemoQr.id, true, admin.id);
  check('Attendance Shortage rejection blocked when Admin disabled department payment option', shortageBlockedWhenDisabled);

  // 2. Predefined rejection reason checks: "Other" mandatory explanation & "No Assignment"
  let otherEmptyBlocked = false;
  try {
    await api.rejectFacultyAcademic(req.id, facCse1.id, 'other', '   ');
  } catch (e) {
    otherEmptyBlocked = true;
  }
  check('Rejection with "Other" requires non-empty explanation', otherEmptyBlocked);

  let invalidCatBlocked = false;
  try {
    await api.rejectFacultyAcademic(req.id, facCse1.id, 'made_up_reason', 'test');
  } catch (e) {
    invalidCatBlocked = true;
  }
  check('Unknown/invalid rejection category rejected', invalidCatBlocked);

  const afterNoAssign = await api.rejectFacultyAcademic(req.id, facCse1.id, 'no_assignment', '');
  check(
    'No Assignment rejection saved cleanly in rejection history without payment requirement',
    afterNoAssign.rejections?.length === 1 &&
      afterNoAssign.rejections[0].rejection_category === 'no_assignment' &&
      afterNoAssign.rejections[0].payment_required === false
  );

  // Subject-teacher level rejection with "no_assignment" & "other" validation
  let subOtherEmptyBlocked = false;
  try {
    await api.rejectSubjectAttendance(subRecords[0].id, facCse1.id, '   ', 'other');
  } catch (e) {
    subOtherEmptyBlocked = true;
  }
  check('Subject teacher rejection with "Other" requires non-empty explanation', subOtherEmptyBlocked);

  const subRejRes = await api.rejectSubjectAttendance(subRecords[0].id, facCse1.id, '', 'no_assignment');
  check(
    'Subject teacher "No Assignment" rejection recorded in rejection history & teacher decision history',
    subRejRes.subjectRecord.approval_status === 'REJECTED' &&
      subRejRes.request.rejections?.some((r) => r.rejection_category === 'no_assignment' && r.subject_record_id === subRecords[0].id)
  );

  // Student resubmits after fixing assignment
  await api.resubmitRequest(req.id, studentCse.id, 'Submitted pending assignments in SE & CN');

  // 3. Admin configures separate QR codes & amounts for CSE (₹750) and ECE (₹500) using uploaded image data URLs
  const mockQrPngCse = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const mockQrPngEce = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

  const cseQr = await api.savePaymentQr(
    {
      authority: 'department',
      department_id: cseDept.id,
      department_name: cseDept.name,
      title: 'CSE Department Attendance Fine Desk',
      upi_id: 'cit.cse.dept@upi',
      qr_image_url: mockQrPngCse,
      payment_amount: 750,
      instructions: 'Pay CSE ₹750 attendance shortage fine with USN in remark and upload screenshot + UTR.',
      is_active: true,
    },
    admin.id
  );
  const eceQr = await api.savePaymentQr(
    {
      authority: 'department',
      department_id: eceDept.id,
      department_name: eceDept.name,
      title: 'ECE Department Attendance Fine Desk',
      upi_id: 'cit.ece.dept@upi',
      qr_image_url: mockQrPngEce,
      payment_amount: 500,
      instructions: 'Pay ECE ₹500 attendance shortage fine.',
      is_active: true,
    },
    admin.id
  );
  check(
    'Admin configured dynamic per-department QRs & amounts (no hardcoded values)',
    cseQr.payment_amount === 750 && eceQr.payment_amount === 500 && cseQr.qr_image_url === mockQrPngCse
  );

  // 4. Test Admin Enable/Disable department payment option toggle
  await api.togglePaymentQrActive(cseQr.id, false, admin.id);
  let blockedWhenDisabled = false;
  try {
    await api.rejectFacultyAcademic(req.id, facCse1.id, 'attendance_shortage', 'Below 85% threshold');
  } catch (e) {
    blockedWhenDisabled = true;
  }
  check('Disabled department payment option blocks Attendance Shortage payment workflow', blockedWhenDisabled);

  // Re-enable CSE department QR
  await api.togglePaymentQrActive(cseQr.id, true, admin.id);

  // 5. Faculty selects "Attendance Shortage" on CSE Student request
  const afterShortageRej = await api.rejectFacultyAcademic(
    req.id,
    facCse1.id,
    'attendance_shortage',
    'Overall attendance is 72% (minimum 85%). CSE attendance fine required.'
  );
  check(
    'Attendance Shortage links ONLY CSE department QR (₹750) and sets PENDING_PAYMENT status',
    afterShortageRej.attendance_shortage_payment_required === true &&
      afterShortageRej.attendance_shortage_payment_status === 'PENDING_PAYMENT' &&
      afterShortageRej.attendance_shortage_amount === 750 &&
      afterShortageRej.attendance_shortage_qr?.id === cseQr.id &&
      afterShortageRej.attendance_shortage_qr?.upi_id === 'cit.cse.dept@upi' &&
      afterShortageRej.attendance_shortage_department === cseDept.name &&
      afterShortageRej.rejections?.[0].rejection_category === 'attendance_shortage'
  );

  // Confirm student does NOT receive ECE QR anywhere on their request
  check(
    'Student sees strictly CSE QR and zero cross-department (ECE) QR details',
    afterShortageRej.attendance_shortage_qr?.id !== eceQr.id &&
      (await api.getActiveQrForDepartment(cseDept.id))?.id === cseQr.id
  );

  // 6. Wrong payment amount validation & valid screenshot upload (must NOT auto-verify!)
  let wrongAmtBlocked = false;
  try {
    await api.uploadPaymentScreenshot({
      clearanceItemId: afterShortageRej.attendance_shortage_target_id,
      requestId: req.id,
      studentId: studentCse.id,
      amount: 10,
      screenshotUrl: mockQrPngCse,
      transactionReference: 'UTR0001BADAMT',
    });
  } catch (e) {
    wrongAmtBlocked = true;
  }
  check('Backend rejects mismatched payment amount (₹10 vs ₹750 configured)', wrongAmtBlocked);

  const sub1 = await api.uploadPaymentScreenshot({
    clearanceItemId: afterShortageRej.attendance_shortage_target_id,
    requestId: req.id,
    studentId: studentCse.id,
    amount: 750,
    screenshotUrl: mockQrPngCse,
    transactionReference: 'UPI/CIT/2026/8801',
    notes: 'Paid via GPay (cropped screenshot attempt)',
  });

  const reqAfterUpload1 = Engine.getRequestById(req.id);
  check(
    'Screenshot upload creates PENDING_REVIEW with USN, Request ID & Dept, and does NOT auto-verify or approve',
    sub1.verification_status === 'PENDING_REVIEW' &&
      sub1.student_usn === '1CR22CS099' &&
      sub1.request_code === originalRequestCode &&
      sub1.department === cseDept.name &&
      reqAfterUpload1.attendance_shortage_payment_status === 'PENDING_REVIEW' &&
      reqAfterUpload1.faculty_status === 'REJECTED'
  );

  // 7. Strict Reviewer Authorization Checks
  const unauthorizedReviewers = [
    { name: 'Student self', id: studentCse.id },
    { name: 'Admin oversight', id: admin.id },
    { name: 'Accounts desk staff', id: accStaff.id },
    { name: 'Library desk staff', id: libStaff.id },
    { name: 'ECE Faculty (wrong dept)', id: facEce.id },
    { name: 'Unassigned CSE Faculty', id: facCse2.id },
  ];
  for (const actor of unauthorizedReviewers) {
    let blocked = false;
    try {
      await api.reviewPaymentEvidence({
        submissionId: sub1.id,
        reviewerId: actor.id,
        confirm: true,
        remarks: 'Unauthorized attempt',
      });
    } catch (e) {
      blocked = true;
    }
    check(`Unauthorized payment verification blocked for ${actor.name}`, blocked);
  }

  // Authorized reviewers (Assigned CSE Faculty & CSE HOD) DO see sub1 in their scoped queues, whereas ECE Fac / Accounts do NOT
  const cseFacQueue = await api.getDepartmentPaymentQueue(facCse1.id);
  const cseHodQueue = await api.getDepartmentPaymentQueue(hodCse.id);
  const accQueue = await api.getDepartmentPaymentQueue(accStaff.id);
  check(
    'Payment queue strictly scoped to responsible department reviewers',
    cseFacQueue.pendingPayments.some((p) => p.id === sub1.id) &&
      cseHodQueue.pendingPayments.some((p) => p.id === sub1.id) &&
      !accQueue.pendingPayments.some((p) => p.id === sub1.id)
  );

  // 8. Rejecting payment requires mandatory reason; Rejection allows resubmission preserving Request ID & History
  let missingPayRejReasonBlocked = false;
  try {
    await api.reviewPaymentEvidence({
      submissionId: sub1.id,
      reviewerId: facCse1.id,
      confirm: false,
      remarks: '   ',
    });
  } catch (e) {
    missingPayRejReasonBlocked = true;
  }
  check('Rejecting payment evidence requires mandatory rejection reason', missingPayRejReasonBlocked);

  const rejectedPay = await api.reviewPaymentEvidence({
    submissionId: sub1.id,
    reviewerId: facCse1.id,
    confirm: false,
    remarks: 'UTR transaction reference illegible in cropped image',
  });
  const reqAfterPayRej = Engine.getRequestById(req.id);
  check(
    'Payment rejected cleanly with reason saved & status REJECTED',
    rejectedPay.verification_status === 'REJECTED' &&
      rejectedPay.rejection_reason === 'UTR transaction reference illegible in cropped image' &&
      reqAfterPayRej.attendance_shortage_payment_status === 'REJECTED'
  );

  // Student resubmits corrected screenshot + UTR
  const sub2 = await api.uploadPaymentScreenshot({
    clearanceItemId: afterShortageRej.attendance_shortage_target_id,
    requestId: req.id,
    studentId: studentCse.id,
    amount: 750,
    screenshotUrl: mockQrPngCse,
    transactionReference: 'UPI/CIT/2026/8802',
    notes: 'Full uncropped receipt with visible UTR',
  });
  const reqAfterResubPay = Engine.getRequestById(req.id);
  check(
    'Resubmitted payment preserves original Request ID & Code and retains full payment history',
    sub2.id !== sub1.id &&
      sub2.resubmission_of === sub1.id &&
      reqAfterResubPay.id === originalRequestId &&
      reqAfterResubPay.request_code === originalRequestCode &&
      reqAfterResubPay.payment_history?.length === 2 &&
      reqAfterResubPay.payment_history.some((p) => p.id === sub1.id && p.verification_status === 'REJECTED') &&
      reqAfterResubPay.payment_history.some((p) => p.id === sub2.id && p.verification_status === 'PENDING_REVIEW')
  );

  // Authorized CSE HOD confirms resubmitted payment
  const confirmedPay = await api.reviewPaymentEvidence({
    submissionId: sub2.id,
    reviewerId: hodCse.id,
    confirm: true,
    remarks: 'UTR 8802 verified against CSE department account.',
  });
  const reqAfterPayConfirm = Engine.getRequestById(req.id);
  check(
    'Payment confirmation marks CONFIRMED and leaves academic/clearance approval separate (PENDING)',
    confirmedPay.verification_status === 'CONFIRMED' &&
      reqAfterPayConfirm.attendance_shortage_payment_status === 'CONFIRMED' &&
      reqAfterPayConfirm.faculty_status === 'PENDING' &&
      reqAfterPayConfirm.status === 'PENDING_FACULTY_REVIEW'
  );

  // 9. Payment confirmation keeps academic approval pending until explicit subject teacher decisions complete
  // Also confirm verifyFacultyApproval STILL blocks before subjects are approved, whereas explicit teacher approvals below 85% are authoritative!
  let prematureBlockedBeforeSubjectApprove = false;
  try {
    await api.verifyFacultyApproval(req.id, facCse1.id, 'Premature approval before subject teacher approves');
  } catch (e) {
    prematureBlockedBeforeSubjectApprove = true;
  }
  check(
    'Academic approval blocked before subject teachers explicitly approve (< 85% or pending)',
    prematureBlockedBeforeSubjectApprove
  );

  // Explicit subject teacher approvals below 85% are authoritative and complete Faculty clearance!
  let lastApproveRes;
  for (const sr of subRecords) {
    lastApproveRes = await api.approveSubjectAttendance(sr.id, facCse1.id, 'Authoritative teacher approval at 72%');
  }
  const reqCondoned = lastApproveRes?.request || Engine.getRequestById(req.id);
  check(
    'Explicit subject teacher approvals below 85% are authoritative and automatically complete Faculty clearance',
    reqCondoned.faculty_status === 'APPROVED' && reqCondoned.status === 'IN_REVIEW'
  );

  // 10. Department Desk (Accounts) Payment Verification & Separation from Clearance Approval
  await api.savePaymentQr(
    {
      id: 'qr-acc-01',
      authority: 'accounts',
      title: 'Office of Finance & Student Accounts',
      upi_id: 'citaccounts@vtu.upi',
      qr_image_url: mockQrPngCse,
      payment_amount: 1200,
      instructions: 'Pay Accounts lab/exam balance ₹1200 and upload screenshot.',
      is_active: true,
    },
    admin.id
  );

  const accItem = reqCondoned.clearance_items.find((i) => i.authority === 'accounts');
  await api.processClearanceDecision({
    itemId: accItem.id,
    reviewerId: accStaff.id,
    decision: 'reject',
    remarks: 'Exam fee balance ₹1200 due',
    rejectionCategory: 'other',
    paymentRequired: true,
    paymentAmount: 1200,
    paymentQrId: 'qr-acc-01',
    paymentInstructions: 'Scan Accounts QR & pay ₹1200',
  });

  const accPaySub = await api.uploadPaymentScreenshot({
    clearanceItemId: accItem.id,
    studentId: studentCse.id,
    amount: 1200,
    screenshotUrl: mockQrPngCse,
    transactionReference: 'UTR/ACC/9911',
  });

  // Faculty advisor cannot verify Accounts payment!
  let facAccBlocked = false;
  try {
    await api.verifyPaymentEvidence({
      submissionId: accPaySub.id,
      facultyId: facCse1.id,
      confirm: true,
      remarks: 'Unauthorized',
    });
  } catch (e) {
    facAccBlocked = true;
  }
  check('Faculty advisor blocked from verifying Accounts department payment', facAccBlocked);

  // Accounts staff verifies payment (must NOT auto-approve Accounts clearance!)
  await api.reviewPaymentEvidence({
    submissionId: accPaySub.id,
    reviewerId: accStaff.id,
    confirm: true,
    remarks: '₹1200 verified in Accounts ledger.',
  });
  const accItemPostPay = Engine.getClearanceItems().find((i) => i.id === accItem.id);
  check(
    'Accounts payment verified and clearance returned to PENDING (separate approval action required)',
    accItemPostPay.payment_status === 'CONFIRMED' && accItemPostPay.status === 'PENDING'
  );

  // Separate Approvals + HOD Final Clearance
  await api.processClearanceDecision({ itemId: accItem.id, reviewerId: accStaff.id, decision: 'approve', remarks: 'Accounts cleared.' });
  const libItem = reqCondoned.clearance_items.find((i) => i.authority === 'library');
  const labItem = reqCondoned.clearance_items.find((i) => i.authority === 'lab');
  await api.processClearanceDecision({ itemId: libItem.id, reviewerId: libStaff.id, decision: 'approve', remarks: 'Library cleared.' });
  await api.processClearanceDecision({ itemId: labItem.id, reviewerId: labStaffCse.id, decision: 'approve', remarks: 'CSE Lab cleared.' });

  const clearedFinal = await api.processHodFinalClearance({
    requestId: req.id,
    hodId: hodCse.id,
    decision: 'approve',
    remarks: 'Final No-Due Clearance granted.',
  });
  check(
    'Complete end-to-end clearance succeeds cleanly through HOD final approval & Hall Ticket eligibility',
    clearedFinal.status === 'CLEARED' && clearedFinal.hall_ticket_eligibility === 'ELIGIBLE' && Boolean(clearedFinal.verification_id)
  );

  // 11. Audit logs verify full trail
  const auditLogs = Engine.getAuditLogs();
  check(
    'Audit trail captures rejection reasons, QR config toggles, uploads, resubmissions, payment rejections & confirmations',
    auditLogs.some((l) => l.action === 'MANAGE_PAYMENT_QR') &&
      auditLogs.some((l) => l.action === 'TOGGLE_PAYMENT_QR') &&
      auditLogs.some((l) => l.action === 'REJECT_ACADEMIC_VERIFICATION') &&
      auditLogs.some((l) => l.action === 'UPLOAD_PAYMENT_EVIDENCE') &&
      auditLogs.some((l) => l.action === 'REJECT_PAYMENT_EVIDENCE') &&
      auditLogs.some((l) => l.action === 'RESUBMIT_PAYMENT_EVIDENCE') &&
      auditLogs.some((l) => l.action === 'CONFIRM_PAYMENT_EVIDENCE') &&
      auditLogs.some(
        (l) => l.action === 'ATTENDANCE_THRESHOLD_WARNING_APPROVED' || l.action === 'CONDONATION_ELIGIBILITY_APPLIED'
      )
  );

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Fatal test failure:', err);
  process.exit(1);
});
