// Verification script: Faculty Rejection Workflow Fix & QR Permission / Demo QR Rules
import fs from 'fs';
import path from 'path';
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
  console.log('=== VERIFY FACULTY REJECTION FIX & QR PERMISSIONS / DEMO QRs ===\n');

  const facSrc = fs.readFileSync(path.resolve('src/pages/FacultyDashboard.tsx'), 'utf-8');
  const hodSrc = fs.readFileSync(path.resolve('src/pages/HodDashboard.tsx'), 'utf-8');
  const adminSrc = fs.readFileSync(path.resolve('src/pages/AdminDashboard.tsx'), 'utf-8');
  const clearSrc = fs.readFileSync(path.resolve('src/pages/ClearanceDashboard.tsx'), 'utf-8');

  check(
    'FacultyDashboard guards Confirm Rejection against double-submit',
    facSrc.includes('isSubmittingDecision') && facSrc.includes('Submitting Rejection...')
  );
  check(
    'HodDashboard & AdminDashboard expose Department/Lab QR controls & TEST QR banner while ClearanceDashboard is read-only',
    hodSrc.includes('Department &amp; Lab Payment QRs') &&
      adminSrc.includes('handleRemoveQr') &&
      clearSrc.includes('TEST QR – NOT VALID FOR PAYMENT') &&
      !clearSrc.includes('savePaymentQr')
  );

  const admin = Engine.getProfiles().find((p) => p.role === 'admin');
  const depts = Engine.getDepartments();
  const iseDept = depts.find((d) => d.code === 'ISE') || Engine.addDepartment('ISE', 'Information Science & Engineering', admin.id);
  const cseDept = depts.find((d) => d.code === 'CSE') || Engine.addDepartment('CSE', 'Computer Science & Engineering', admin.id);

  // Provision actors
  const facRm = await api.provisionStaff({
    fullName: 'Prof. Madhu RM',
    email: 'madhu.rm.fix@cauvery.edu.in',
    role: 'faculty',
    departmentId: iseDept.id,
    designation: 'Assistant Professor',
    password: 'Faculty@Pass2026!',
  }, admin.id);

  const hodIse = await api.provisionStaff({
    fullName: 'Dr. HOD ISE QR',
    email: 'hod.ise.qr@cauvery.edu.in',
    role: 'hod',
    departmentId: iseDept.id,
    password: 'Staff@Pass2026!',
  }, admin.id);

  const hodCse = await api.provisionStaff({
    fullName: 'Dr. HOD CSE QR',
    email: 'hod.cse.qr@cauvery.edu.in',
    role: 'hod',
    departmentId: cseDept.id,
    password: 'Staff@Pass2026!',
  }, admin.id);

  const accStaff = await api.provisionStaff({
    fullName: 'Accounts Staff QR',
    email: 'acc.qr@cauvery.edu.in',
    role: 'accounts_staff',
    departmentId: iseDept.id,
    password: 'Staff@Pass2026!',
  }, admin.id);

  const libStaff = await api.provisionStaff({
    fullName: 'Library Staff QR',
    email: 'lib.qr@cauvery.edu.in',
    role: 'library_staff',
    departmentId: iseDept.id,
    password: 'Staff@Pass2026!',
  }, admin.id);

  const labIseStaff = await api.provisionStaff({
    fullName: 'Lab Staff ISE QR',
    email: 'lab.ise.qr@cauvery.edu.in',
    role: 'lab_staff',
    departmentId: iseDept.id,
    password: 'Staff@Pass2026!',
  }, admin.id);

  // 10. Verify Temporary Demo QR Placeholders across Accounts, Library, each Department & each Lab
  const allDemoQrs = await api.getPaymentQrs();
  const demoAcc = allDemoQrs.find((q) => q.authority === 'accounts' && !q.department_id);
  const demoLib = allDemoQrs.find((q) => q.authority === 'library' && !q.department_id);
  const demoIseDept = allDemoQrs.find((q) => q.authority === 'department' && q.department_id === iseDept.id);
  const demoIseLab = allDemoQrs.find((q) => q.authority === 'lab' && q.department_id === iseDept.id);
  const demoCseDept = allDemoQrs.find((q) => q.authority === 'department' && q.department_id === cseDept.id);
  const demoCseLab = allDemoQrs.find((q) => q.authority === 'lab' && q.department_id === cseDept.id);

  const demoList = [demoAcc, demoLib, demoIseDept, demoIseLab, demoCseDept, demoCseLab];
  check(
    'Test 10: Temporary Demo QR placeholders exist for Accounts, Library, each Department & each Lab and display TEST QR banner with safe non-real UPI',
    demoList.every(
      (q) =>
        Boolean(q) &&
        q.is_demo === true &&
        q.demo_banner === 'TEST QR – NOT VALID FOR PAYMENT' &&
        q.upi_id.endsWith('@test.invalid') &&
        decodeURIComponent(q.qr_image_url).includes('TEST QR')
    )
  );

  // Verify Accounts staff & Library staff can VIEW but CANNOT modify/replace/remove their central QRs
  const accView = await api.getAuthorityClearanceData('accounts', accStaff.id);
  const libView = await api.getAuthorityClearanceData('library', libStaff.id);
  check(
    'Test 4 & 5 (View): Accounts & Library staff have read-only visibility of their central QRs',
    accView.activeQr?.id === demoAcc.id && libView.activeQr?.id === demoLib.id
  );

  const realQrPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const altQrPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

  await expectError('Test 4: Accounts staff blocked from modifying Central Accounts QR', () =>
    api.savePaymentQr({
      id: demoAcc.id,
      authority: 'accounts',
      title: 'Hijack Accounts QR',
      upi_id: 'unauthorized@upi',
      qr_image_url: realQrPng,
      instructions: 'Pay me',
    }, accStaff.id)
  );
  await expectError('Test 4: Accounts staff blocked from removing Central Accounts QR', () =>
    api.removePaymentQr(demoAcc.id, accStaff.id)
  );
  await expectError('Test 5: Library staff blocked from modifying Central Library QR', () =>
    api.savePaymentQr({
      id: demoLib.id,
      authority: 'library',
      title: 'Hijack Library QR',
      upi_id: 'unauthorized@upi',
      qr_image_url: realQrPng,
      instructions: 'Pay me',
    }, libStaff.id)
  );
  await expectError('Test 5: Library staff blocked from toggling/removing Central Library QR', () =>
    api.togglePaymentQrActive(demoLib.id, false, libStaff.id)
  );
  await expectError('HOD blocked from modifying Central Accounts QR', () =>
    api.savePaymentQr({
      id: demoAcc.id,
      authority: 'accounts',
      title: 'HOD Central Accounts',
      upi_id: 'hod@upi',
      qr_image_url: realQrPng,
      instructions: 'Attempt',
    }, hodIse.id)
  );

  // Test 6: Admin CAN upload, replace, and remove both Central Accounts QR & Central Library QR
  const savedAcc = await api.savePaymentQr({
    id: demoAcc.id,
    authority: 'accounts',
    title: 'CIT Official Accounts Desk',
    upi_id: 'cit.accounts.official@upi',
    qr_image_url: realQrPng,
    payment_amount: 1500,
    instructions: 'Official Accounts QR',
    is_active: true,
  }, admin.id);
  const savedLib = await api.savePaymentQr({
    id: demoLib.id,
    authority: 'library',
    title: 'CIT Official Library Desk',
    upi_id: 'cit.library.official@upi',
    qr_image_url: realQrPng,
    payment_amount: 200,
    instructions: 'Official Library QR',
    is_active: true,
  }, admin.id);
  check(
    'Test 6: Admin uploaded actual QRs replacing both Central Accounts & Library demo placeholders',
    savedAcc.is_demo === false &&
      savedAcc.upi_id === 'cit.accounts.official@upi' &&
      savedLib.is_demo === false &&
      savedLib.upi_id === 'cit.library.official@upi'
  );

  // Remove & verify Demo placeholder restores cleanly + Audit logged
  const removedLib = await api.removePaymentQr(savedLib.id, admin.id);
  check(
    'Admin removePaymentQr restores labeled Demo placeholder & writes REMOVE_PAYMENT_QR audit',
    removedLib.is_demo === true &&
      removedLib.demo_banner === 'TEST QR – NOT VALID FOR PAYMENT' &&
      Engine.getAuditLogs().some((l) => l.action === 'REMOVE_PAYMENT_QR' && l.entity_id === savedLib.id && l.user_id === admin.id)
  );

  // Test 7 & 8: Department HOD CAN change their OWN Dept QR & Lab QR, CANNOT change ANOTHER dept's QR or Lab QR!
  const hodUpdatedIseDeptQr = await api.savePaymentQr({
    id: demoIseDept.id,
    authority: 'department',
    department_id: iseDept.id,
    department_name: iseDept.name,
    title: 'ISE Department Attendance Fine Desk',
    upi_id: 'cit.ise.dept@upi',
    qr_image_url: realQrPng,
    payment_amount: 500,
    instructions: 'Pay ISE fine ₹500',
    is_active: true,
  }, hodIse.id);

  const hodUpdatedIseLabQr = await api.savePaymentQr({
    id: demoIseLab.id,
    authority: 'lab',
    department_id: iseDept.id,
    department_name: iseDept.name,
    title: 'ISE Computing Lab Desk',
    upi_id: 'cit.ise.lab@upi',
    qr_image_url: altQrPng,
    payment_amount: 350,
    instructions: 'Pay ISE Lab breakage fee ₹350',
    is_active: true,
  }, hodIse.id);

  check(
    'Test 7: ISE HOD uploaded actual ISE Department QR & ISE Lab QR successfully',
    hodUpdatedIseDeptQr.is_demo === false &&
      hodUpdatedIseDeptQr.upi_id === 'cit.ise.dept@upi' &&
      hodUpdatedIseLabQr.is_demo === false &&
      hodUpdatedIseLabQr.upi_id === 'cit.ise.lab@upi'
  );

  // Verify CSE HOD CANNOT touch ISE Department QR or ISE Lab QR
  await expectError('Test 8: CSE HOD blocked from modifying ISE Department QR', () =>
    api.savePaymentQr({
      id: demoIseDept.id,
      authority: 'department',
      department_id: iseDept.id,
      title: 'Tamper ISE',
      upi_id: 'evil@upi',
      qr_image_url: realQrPng,
      instructions: 'Tamper',
    }, hodCse.id)
  );
  await expectError('Test 8: CSE HOD blocked from removing ISE Department QR', () =>
    api.removePaymentQr(demoIseDept.id, hodCse.id)
  );
  await expectError('Test 8: CSE HOD blocked from modifying ISE Lab QR', () =>
    api.savePaymentQr({
      id: demoIseLab.id,
      authority: 'lab',
      department_id: iseDept.id,
      title: 'Tamper ISE Lab',
      upi_id: 'evil@upi',
      qr_image_url: realQrPng,
      instructions: 'Tamper',
    }, hodCse.id)
  );
  await expectError('Lab staff blocked from modifying their own Lab QR', () =>
    api.savePaymentQr({
      id: demoIseLab.id,
      authority: 'lab',
      department_id: iseDept.id,
      title: 'Lab Staff Modify',
      upi_id: 'lab@upi',
      qr_image_url: realQrPng,
      instructions: 'Unauthorized',
    }, labIseStaff.id)
  );
  // Confirm existing valid ISE QRs were untouched!
  const checkIntactIse = Engine.getPaymentQrs().find((q) => q.id === demoIseDept.id);
  check('Existing valid ISE Department QR preserved untouched after unauthorized attempts', checkIntactIse?.upi_id === 'cit.ise.dept@upi');

  // Test 9: Admin CAN update Department QR & Lab QR across departments
  const adminUpdatedCseLab = await api.savePaymentQr({
    id: demoCseLab.id,
    authority: 'lab',
    department_id: cseDept.id,
    department_name: cseDept.name,
    title: 'CSE Lab Official QR (Admin)',
    upi_id: 'cit.cse.lab@upi',
    qr_image_url: realQrPng,
    payment_amount: 450,
    instructions: 'CSE Lab dues',
    is_active: true,
  }, admin.id);
  check('Test 9: Admin updated CSE Lab QR cleanly', adminUpdatedCseLab.upi_id === 'cit.cse.lab@upi' && !adminUpdatedCseLab.is_demo);

  // Tests 1-3: Faculty Rejection Workflow Fix (RM subject test)
  const rmSubj = Engine.createSubject({
    code: 'BRM557',
    name: 'RM',
    departmentId: cseDept.id,
    departmentName: cseDept.name,
    semester: 5,
    academicYear: '2026-2027',
  });
  await api.assignTeacherSubject({
    facultyId: facRm.id,
    departmentId: cseDept.id,
    subjectName: 'RM',
    subjectCode: 'BRM557',
    semester: 5,
    academicYear: '2026-2027',
    adminId: admin.id,
  });

  const stu = await api.registerStudent({
    fullName: 'Rakshith RM Test',
    studentId: '1CR24CS777',
    departmentId: cseDept.id,
    semester: 5,
    academicYear: '2026-2027',
    password: 'Student@Pass2026!',
  });

  const req = await api.createNoDueRequest({
    studentId: stu.id,
    academicYear: '2026-2027',
    semester: 5,
    subjectAssignments: [{ subject_id: rmSubj.id, subject_name: 'RM', faculty_id: facRm.id }],
  });

  const rmRec = (await api.getFacultyDashboardData(facRm.id)).pendingSubjectTasks.find((t) => t.request_id === req.id);
  await api.recordSubjectAttendance({
    subjectRecordId: rmRec.id,
    classesHeld: 40,
    classesAttended: 28, // 70%
    facultyId: facRm.id,
  });

  // CRITICAL ATOMICITY CHECK: Suppose CSE Dept QR is disabled when faculty picks 'attendance_shortage'
  // Previously, processSubjectTeacherDecision saved approval_status = 'REJECTED' BEFORE throwing, corrupting RM!
  await api.togglePaymentQrActive(demoCseDept.id, false, hodCse.id);
  await expectError('Failed attendance_shortage rejection (disabled dept QR) throws cleanly without corrupting RM state', () =>
    api.processSubjectTeacherDecision({
      subjectRecordId: rmRec.id,
      facultyId: facRm.id,
      decision: 'REJECT',
      rejectionCategory: 'attendance_shortage',
    })
  );
  await api.togglePaymentQrActive(demoCseDept.id, true, hodCse.id);
  const afterFailedAttempt = (await api.getFacultyDashboardData(facRm.id)).pendingSubjectTasks.find((t) => t.id === rmRec.id);
  check(
    'RM stays cleanly in Pending tasks after failed attendance_shortage pre-check (can immediately reject cleanly next!)',
    Boolean(afterFailedAttempt) && afterFailedAttempt.approval_status === 'AWAITING_APPROVAL'
  );

  // Test 1: Faculty rejects Pending subject RM with 'other' requiring mandatory explanation
  await expectError('Other rejection requires explanation', () =>
    api.processSubjectTeacherDecision({
      subjectRecordId: rmRec.id,
      facultyId: facRm.id,
      decision: 'REJECT',
      rejectionCategory: 'other',
      remarks: '',
    })
  );

  const rej1 = await api.processSubjectTeacherDecision({
    subjectRecordId: rmRec.id,
    facultyId: facRm.id,
    decision: 'REJECT',
    rejectionCategory: 'other',
    remarks: 'Research methodology report signatures incomplete.',
  });
  check(
    'Test 1: Pending subject RM rejected cleanly with reason, audit entry, and student notification',
    rej1.subjectRecord.approval_status === 'REJECTED' &&
      rej1.request.rejections?.some((r) => r.subject_record_id === rmRec.id && r.rejection_category === 'other') &&
      Engine.getAuditLogs().some((l) => l.action === 'SUBJECT_TEACHER_REJECT' && l.entity_id === rmRec.id) &&
      Engine.getNotifications(stu.id).some((n) => n.message.includes('RM'))
  );

  // Test 2: Duplicate rejection & direct approve on rejected task are blocked before resubmission
  await expectError('Test 2: Duplicate rejection blocked on already-rejected RM', () =>
    api.processSubjectTeacherDecision({
      subjectRecordId: rmRec.id,
      facultyId: facRm.id,
      decision: 'REJECT',
      rejectionCategory: 'no_assignment',
    })
  );

  // Test 3: After student resubmits RM, teacher can process a fresh decision (e.g. reject for shortage once CSE HOD sets dept fine, pay/verify, then approve)
  await api.resubmitRequest(req.id, stu.id, 'Attached signed Research Methodology report');
  const reopenedRm = (await api.getFacultyDashboardData(facRm.id)).pendingSubjectTasks.find((t) => t.id === rmRec.id);
  check(
    'Test 3a: After valid student resubmission, RM reopens cleanly back into Pending tasks (cycle 2)',
    Boolean(reopenedRm) && reopenedRm.approval_status === 'AWAITING_APPROVAL' && reopenedRm.decision_cycle === 2
  );

  // CSE HOD sets CSE Department QR & amount, then teacher rejects RM for 'attendance_shortage'
  await api.savePaymentQr({
    id: demoCseDept.id,
    authority: 'department',
    department_id: cseDept.id,
    department_name: cseDept.name,
    title: 'CSE Dept Attendance Fine Desk',
    upi_id: 'cit.cse.dept@upi',
    qr_image_url: realQrPng,
    payment_amount: 600,
    instructions: 'Pay CSE ₹600 fine',
    is_active: true,
  }, hodCse.id);

  const rejShortage = await api.processSubjectTeacherDecision({
    subjectRecordId: rmRec.id,
    facultyId: facRm.id,
    decision: 'REJECT',
    rejectionCategory: 'attendance_shortage',
  });
  check('Teacher rejects reopened RM with attendance_shortage successfully', rejShortage.subjectRecord.approval_status === 'REJECTED');

  // Resubmission without paying shortage fee must be blocked
  await expectError('Blocks faculty resubmission while required attendance_shortage payment is unpaid', () =>
    api.resubmitRequest(req.id, stu.id, 'Trying to skip fine payment', 'faculty')
  );

  // Student pays shortage fine -> CSE HOD verifies payment -> RM resolves & auto-routes!
  const paySub = await api.uploadPaymentScreenshot({
    clearanceItemId: rejShortage.request.attendance_shortage_target_id,
    requestId: req.id,
    studentId: stu.id,
    amount: 600,
    screenshotUrl: realQrPng,
    transactionReference: 'UTR/RM/2026/101',
  });
  await api.reviewPaymentEvidence({
    submissionId: paySub.id,
    reviewerId: hodCse.id,
    confirm: true,
    remarks: 'Verified ₹600 shortage fine',
  });
  const afterPayVerifyDash = await api.getFacultyDashboardData(facRm.id);
  const resolvedRmRec = afterPayVerifyDash.completedSubjectTasks.find((t) => t.id === rmRec.id);
  const autoRoutedReq = Engine.getRequestById(req.id);
  check(
    'Test 3b: After shortage payment verification, RM resolves cleanly & request auto-routes to Library/Accounts/Lab',
    Boolean(resolvedRmRec) &&
      resolvedRmRec.approval_status === 'APPROVED' &&
      resolvedRmRec.resolution_type === 'PAYMENT_VERIFIED' &&
      autoRoutedReq.faculty_status === 'APPROVED' &&
      autoRoutedReq.status === 'IN_REVIEW' &&
      autoRoutedReq.clearance_items?.length === 3
  );

  // Duplicate approval/rejection AFTER completion blocked cleanly
  await expectError('Completed RM task cannot be approved again manually', () =>
    api.approveSubjectAttendance(rmRec.id, facRm.id, 'Duplicate manual approval')
  );

  // Duplicate rejection AFTER completion blocked cleanly
  await expectError('Completed RM task cannot be rejected again', () =>
    api.processSubjectTeacherDecision({
      subjectRecordId: rmRec.id,
      facultyId: facRm.id,
      decision: 'REJECT',
      rejectionCategory: 'no_assignment',
    })
  );

  console.log(`\n=== SUMMARY: ${passed} Passed, ${failed} Failed ===`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Unhandled error:', err);
  process.exit(1);
});
