// ==============================================================================
// VERIFICATION SCRIPT: HOD Common Payment QR Management & Complete Audit Logs
// Tests:
//   1. Zero fake/sample seed audit logs on initialization
//   2. HOD Common Payment QR upload, replace/update, preview metadata & persistence
//   3. Strict access control: only verified HOD manages common QR; staff & Admin read-only
//   4. Common QR shared across departments while preserving separate amount & department info
//   5. Complete Account Creation Logs (self-reg, admin provision, authorized bootstrap)
//   6. Activity Logs across logins, failed logins, logouts, password resets (no secrets!),
//      verifications, activation/deactivation, subject assignments, requests, attendance,
//      rejections, payments, QR changes, reassignments, HOD clearance & system settings
//   7. Append-only persistence, newest-first sorting & search/filter verification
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
  console.log('\n=== VERIFY HOD COMMON PAYMENT QR & COMPLETE AUDIT LOG SYSTEM ===\n');
  initializeEngine();

  // 1. Verify NO fake/sample seed audit records exist initially
  const initialLogs = Engine.getAuditLogs();
  check('Zero fake or sample seed audit logs created initially', initialLogs.length === 0, `count=${initialLogs.length}`);

  // 2. Authorized initial Admin bootstrap log
  const tempPass = process.env.INITIAL_ADMIN_PASSWORD || 'TemporarySetupPass@2026';
  const admin = Engine.bootstrapInitialAdmin('admin@gmail.com', tempPass);
  const bootstrapLogs = Engine.getAuditLogs().filter((l) => l.action === 'INITIAL_ADMIN_BOOTSTRAP');
  check(
    'Authorized Admin bootstrap logged with full creation details',
    bootstrapLogs.length === 1 &&
      bootstrapLogs[0].new_state?.created_by_mode === 'Account created through an authorized process' &&
      bootstrapLogs[0].new_state?.identifier === 'CIT-ADM-001'
  );

  // Admin login + password change + logout
  const loggedAdmin = await api.loginWithStaffEmail('admin@gmail.com', tempPass);
  const newAdminPass = 'AdminVault#2026';
  await api.changePassword(loggedAdmin.id, tempPass, newAdminPass);

  const depts = Engine.getDepartments();
  const cseDept = depts.find((d) => d.code === 'CSE');
  const eceDept = depts.find((d) => d.code === 'ECE');

  // 3. Register accounts (self-reg & Admin provision) and verify creation logs
  const unverifiedHod = await api.registerStaff({
    fullName: 'Dr. HOD Pending Verification',
    email: 'pending.hod@cauvery.edu.in',
    password: 'StrongPassword@123',
    staffId: 'HOD-PEND-01',
    departmentId: cseDept.id,
    designation: 'HOD',
    requestedRole: 'hod',
  });

  const hodCse = await api.provisionStaff(
    {
      fullName: 'Dr. Anand HOD CSE',
      email: 'hod.cse.audit@cauvery.edu.in',
      role: 'hod',
      departmentId: cseDept.id,
      designation: 'Professor & Head',
      password: 'StrongPassword@123',
    },
    admin.id
  );

  const facCse = await api.provisionStaff(
    {
      fullName: 'Prof. Kavya CSE',
      email: 'kavya.cse.audit@cauvery.edu.in',
      role: 'faculty',
      departmentId: cseDept.id,
      designation: 'Assistant Professor',
      password: 'StrongPassword@123',
      subjectAssignments: [
        { subject_name: 'Operating Systems', subject_code: 'BCS503', semester: 5 },
      ],
    },
    admin.id
  );

  const facReplacement = await api.provisionStaff(
    {
      fullName: 'Prof. Deepak CSE',
      email: 'deepak.cse.audit@cauvery.edu.in',
      role: 'faculty',
      departmentId: cseDept.id,
      designation: 'Associate Professor',
      password: 'StrongPassword@123',
      subjectAssignments: [
        { subject_name: 'Operating Systems', subject_code: 'BCS503', semester: 5 },
      ],
    },
    admin.id
  );

  const libStaff = await api.registerStaff({
    fullName: 'Ms. Asha Library',
    email: 'asha.lib.audit@cauvery.edu.in',
    password: 'StrongPassword@123',
    staffId: 'LIB-AUD-01',
    departmentId: cseDept.id,
    designation: 'Librarian',
    requestedRole: 'library_staff',
  });
  await api.verifyStaffRole({ staffId: libStaff.id, adminId: admin.id, approvedRole: 'library_staff' });
  await api.rejectStaffVerification({ staffId: unverifiedHod.id, reason: 'Duplicate HOD application', adminId: admin.id });

  const accStaff = await api.provisionStaff(
    {
      fullName: 'Mr. Mohan Accounts',
      email: 'mohan.acc.audit@cauvery.edu.in',
      role: 'accounts_staff',
      departmentId: cseDept.id,
      password: 'StrongPassword@123',
    },
    admin.id
  );
  const labStaff = await api.provisionStaff(
    {
      fullName: 'Mr. Ravi Lab CSE',
      email: 'ravi.lab.audit@cauvery.edu.in',
      role: 'lab_staff',
      departmentId: cseDept.id,
      password: 'StrongPassword@123',
    },
    admin.id
  );

  const selfRegStudent = await api.registerStudent({
    fullName: 'Neha Rao',
    studentId: '1CR22CS150',
    departmentId: cseDept.id,
    academicYear: '2026-2027',
    semester: 5,
    email: 'neha.cs150@cauvery.edu.in',
    password: 'StrongPassword@123',
  });

  const adminStudent = await api.provisionStudent(
    {
      fullName: 'Arjun Nair',
      studentId: '1CR22EC044',
      departmentId: eceDept.id,
      semester: 5,
      initialAttendance: 90,
      facultyId: facCse.id,
    },
    admin.id
  );
  check('Accounts provisioned across all institutional roles', Boolean(hodCse.id && selfRegStudent.id && adminStudent.id));

  // Verify account creation logs capture all mandatory fields
  const logsAfterCreate = Engine.getAuditLogs();
  const selfStuLog = logsAfterCreate.find((l) => l.action === 'STUDENT_SELF_REGISTRATION' && l.entity_id === selfRegStudent.id);
  const adminStuLog = logsAfterCreate.find((l) => l.action === 'PROVISION_STUDENT' && l.entity_id === adminStudent.id);
  const staffRegLog = logsAfterCreate.find((l) => l.action === 'STAFF_SELF_REGISTRATION' && l.entity_id === libStaff.id);
  const adminStaffLog = logsAfterCreate.find((l) => l.action === 'PROVISION_STAFF_ACCOUNT' && l.entity_id === facCse.id);

  check(
    'Student self-registration audit captures name, USN, role, department, timestamp & self-reg origin',
    Boolean(
      selfStuLog &&
        selfStuLog.new_state?.full_name === 'Neha Rao' &&
        selfStuLog.user_identifier === '1CR22CS150' &&
        selfStuLog.user_role === 'student' &&
        selfStuLog.department === cseDept.name &&
        selfStuLog.new_state?.created_by_mode === 'Self-registration by the user' &&
        selfStuLog.new_state?.created_at
    )
  );
  check(
    'Admin-created student & staff audits capture Admin creator, USN/Staff ID, verification & activation status',
    Boolean(
      adminStuLog?.new_state?.created_by_mode === 'Account created by Admin' &&
        adminStuLog?.new_state?.identifier === '1CR22EC044' &&
        staffRegLog?.new_state?.verification_status === 'PENDING' &&
        adminStaffLog?.new_state?.verification_status === 'VERIFIED' &&
        adminStaffLog?.new_state?.is_active === true
    )
  );

  // 4. HOD Common Payment QR Management & Access Control
  check('Common Institutional QR is initially null (unconfigured cleanly)', (await api.getCommonPaymentQr()) === null);

  const qrImg1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const qrImg2 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

  for (const unauthorizedActor of [
    { label: 'Admin', id: admin.id },
    { label: 'Faculty', id: facCse.id },
    { label: 'Library Staff', id: libStaff.id },
    { label: 'Accounts Staff', id: accStaff.id },
    { label: 'Lab Staff', id: labStaff.id },
    { label: 'Student', id: selfRegStudent.id },
    { label: 'Rejected/Unverified HOD', id: unverifiedHod.id },
  ]) {
    let blocked = false;
    try {
      await api.saveCommonPaymentQr(
        {
          upi_id: 'unauthorized@upi',
          qr_image_url: qrImg1,
          instructions: 'Attempt',
        },
        unauthorizedActor.id
      );
    } catch (e) {
      blocked = true;
    }
    check(`Non-HOD upload of common institutional QR blocked (${unauthorizedActor.label})`, blocked);
  }

  // Verified HOD uploads Common Institutional QR
  const commonQrV1 = await api.saveCommonPaymentQr(
    {
      title: 'CIT Common UPI Desk',
      upi_id: 'cit.common@upi',
      qr_image_url: qrImg1,
      instructions: 'Scan common institutional QR, pay department fee & upload UTR screenshot.',
      is_active: true,
    },
    hodCse.id
  );
  check('Verified HOD uploaded common institutional QR successfully', commonQrV1.upi_id === 'cit.common@upi' && commonQrV1.is_common === true);

  // HOD updates / replaces Common Institutional QR
  const commonQrV2 = await api.saveCommonPaymentQr(
    {
      title: 'CIT Institutional Common QR 2026',
      upi_id: 'cit.institutional2026@upi',
      qr_image_url: qrImg2,
      instructions: 'Use updated 2026 institutional UPI QR and include USN in remarks.',
      is_active: true,
    },
    hodCse.id
  );
  check(
    'HOD updated common QR & persisted cleanly for Admin and department staff read-only access',
    commonQrV2.upi_id === 'cit.institutional2026@upi' &&
      (await api.getCommonPaymentQr())?.qr_image_url === qrImg2 &&
      (await api.getAdminDashboardData()).commonQr?.upi_id === 'cit.institutional2026@upi' &&
      (await api.getAuthorityClearanceData('accounts', accStaff.id)).commonQr?.upi_id === 'cit.institutional2026@upi'
  );

  // Configure separate department fine amounts (CSE ₹800, ECE ₹600) — NO individual QR image needed when HOD common QR active!
  await api.savePaymentQr(
    {
      authority: 'department',
      department_id: cseDept.id,
      department_name: cseDept.name,
      title: 'CSE Dept Attendance Fine Config',
      upi_id: 'cit.institutional2026@upi',
      payment_amount: 800,
      instructions: 'CSE Department fine amount ₹800.',
      is_active: true,
    },
    admin.id
  );
  await api.savePaymentQr(
    {
      authority: 'department',
      department_id: eceDept.id,
      department_name: eceDept.name,
      title: 'ECE Dept Attendance Fine Config',
      upi_id: 'cit.institutional2026@upi',
      payment_amount: 600,
      instructions: 'ECE Department fine amount ₹600.',
      is_active: true,
    },
    admin.id
  );

  // 5. Full Workflow + Auth Events + Audit Log Checks
  // Login & Failed Login & Logout
  await api.loginWithStudentId('1CR22CS150', 'StrongPassword@123');
  let badLoginCaught = false;
  try {
    await api.loginWithStudentId('1CR22CS150', 'WrongPassword!123');
  } catch (e) {
    badLoginCaught = true;
  }
  check('Failed student login caught & logged cleanly', badLoginCaught);

  let badStaffCaught = false;
  try {
    await api.loginWithStaffEmail('hod.cse.audit@cauvery.edu.in', 'BadPass#999');
  } catch (e) {
    badStaffCaught = true;
  }
  check('Failed staff login caught & logged cleanly', badStaffCaught);
  await api.logoutUser(selfRegStudent.id);

  // Reset password + activate/deactivate + system settings + teacher subject assignment
  await api.resetUserPassword({
    targetUserId: selfRegStudent.id,
    newPassword: 'ResetStrong@Password2026',
    performedByAdminId: admin.id,
  });
  await api.toggleUserActive(adminStudent.id, false, admin.id);
  await api.toggleUserActive(adminStudent.id, true, admin.id);
  await api.updateAttendanceThreshold(85, admin.id);
  await api.updateCondonationRule(true, admin.id);

  // Create request -> reassign teacher -> record attendance -> reject attendance shortage -> pay via HOD Common QR -> verify -> clear
  const sem5 = await api.getSubjectsWithEligibleTeachers(cseDept.id, 5, '2026-2027');
  const osEntry = sem5.find((e) => e.subject.name === 'Operating Systems');
  const req = await api.createNoDueRequest({
    studentId: selfRegStudent.id,
    department: cseDept.id,
    academicYear: '2026-2027',
    semester: 5,
    subjectAssignments: [
      { subject_id: osEntry.subject.id, subject_name: osEntry.subject.name, faculty_id: facCse.id },
    ],
  });

  // Teacher Reassignment
  await api.reassignTeacher({
    requestId: req.id,
    userId: selfRegStudent.id,
    role: 'student',
    subjectAssignments: [
      { subject_id: osEntry.subject.id, subject_name: osEntry.subject.name, faculty_id: facReplacement.id },
    ],
    reason: 'Moving to Prof. Deepak batch',
  });

  const subRec = Engine.getSubjectAttendanceForStudent(selfRegStudent.id, req.id)[0];
  await api.recordSubjectAttendance({
    subjectRecordId: subRec.id,
    classesHeld: 50,
    classesAttended: 38,
    facultyId: facReplacement.id,
  });

  const rejShortageReq = await api.rejectFacultyAcademic(req.id, facReplacement.id, 'attendance_shortage', 'Shortage in Sem 5 OS');
  check(
    'Student request displays HOD Common Institutional Payment QR alongside CSE amount ₹800 separately',
    rejShortageReq.attendance_shortage_qr?.id === 'qr-institutional-common' &&
      rejShortageReq.attendance_shortage_qr?.qr_image_url === qrImg2 &&
      rejShortageReq.attendance_shortage_amount === 800 &&
      rejShortageReq.attendance_shortage_department === cseDept.name
  );

  // Student submits payment using Common Institutional QR
  const paySub = await api.uploadPaymentScreenshot({
    clearanceItemId: rejShortageReq.attendance_shortage_target_id,
    requestId: req.id,
    studentId: selfRegStudent.id,
    amount: 800,
    screenshotUrl: qrImg1,
    transactionReference: 'UTR/COMMON/2026/7712',
  });
  await api.reviewPaymentEvidence({
    submissionId: paySub.id,
    reviewerId: hodCse.id,
    confirm: true,
    remarks: 'Verified in institutional account.',
  });
  await api.approveSubjectAttendance(subRec.id, facReplacement.id, 'Condoned subject attendance approved.');
  await api.verifyFacultyApproval(req.id, facReplacement.id, 'Academic approved under condonation.');
  await api.updateCondonationRule(false, admin.id);

  // Clear Library, Accounts, Lab, and HOD final clearance
  const postFac = Engine.getRequestById(req.id);
  await api.processClearanceDecision({ itemId: postFac.clearance_items.find((c) => c.authority === 'library').id, reviewerId: libStaff.id, decision: 'approve', remarks: 'Library OK' });
  await api.processClearanceDecision({ itemId: postFac.clearance_items.find((c) => c.authority === 'accounts').id, reviewerId: accStaff.id, decision: 'approve', remarks: 'Accounts OK' });
  await api.processClearanceDecision({ itemId: postFac.clearance_items.find((c) => c.authority === 'lab').id, reviewerId: labStaff.id, decision: 'approve', remarks: 'Lab OK' });
  await api.processHodFinalClearance({ requestId: req.id, hodId: hodCse.id, decision: 'approve', remarks: 'HOD Final Approved' });

  // 6. Comprehensive Audit Ledger Verification
  const allLogs = Engine.getAuditLogs();
  const requiredActions = [
    'INITIAL_ADMIN_BOOTSTRAP',
    'ADMIN_PASSWORD_CHANGED',
    'STUDENT_SELF_REGISTRATION',
    'PROVISION_STUDENT',
    'STAFF_SELF_REGISTRATION',
    'PROVISION_STAFF_ACCOUNT',
    'STAFF_ROLE_VERIFIED',
    'STAFF_ROLE_REJECTED',
    'LOGIN_SUCCESS',
    'LOGIN_FAILED',
    'USER_LOGOUT',
    'ADMIN_RESET_USER_PASSWORD',
    'DEACTIVATE_USER',
    'ACTIVATE_USER',
    'UPDATE_SYSTEM_SETTING',
    'UPDATE_CONDONATION_RULE',
    'HOD_UPLOAD_COMMON_QR',
    'HOD_UPDATE_COMMON_QR',
    'SUBMIT_CLEARANCE_REQUEST',
    'REASSIGN_REQUEST_TEACHER',
    'ENTER_SUBJECT_ATTENDANCE',
    'REJECT_ACADEMIC_VERIFICATION',
    'UPLOAD_PAYMENT_EVIDENCE',
    'CONFIRM_PAYMENT_EVIDENCE',
    'SUBJECT_TEACHER_APPROVE',
    'APPROVE_ACADEMIC_VERIFICATION',
    'CLEARANCE_DECISION_APPROVE',
    'FINAL_NO_DUE_CLEARED',
  ];

  for (const act of requiredActions) {
    check(`Audit log contains required event: ${act}`, allLogs.some((l) => l.action === act));
  }

  // Verify newest-first ordering
  let isSortedDesc = true;
  for (let i = 1; i < allLogs.length; i++) {
    if (new Date(allLogs[i - 1].created_at).getTime() < new Date(allLogs[i].created_at).getTime()) {
      isSortedDesc = false;
      break;
    }
  }
  check('Audit logs strictly sorted newest-first', isSortedDesc);

  // Verify NO password string appears anywhere in serialized audit logs!
  const serializedAllLogs = JSON.stringify(allLogs);
  check(
    'Audit logs never record raw passwords or secrets anywhere',
    !serializedAllLogs.includes('StrongPassword@123') &&
      !serializedAllLogs.includes('ResetStrong@Password2026') &&
      !serializedAllLogs.includes(newAdminPass) &&
      !serializedAllLogs.includes('WrongPassword!123') &&
      !serializedAllLogs.includes('BadPass#999')
  );

  // Verify search / filter simulation consistency
  const nehaLogs = allLogs.filter((l) => l.user_identifier === '1CR22CS150');
  const hodQrLogs = allLogs.filter((l) => l.activity_category === 'qr_management');
  check(
    'Logs support USN filtering & QR management activity category filtering cleanly',
    nehaLogs.length >= 3 && hodQrLogs.length >= 4
  );

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Fatal test failure:', err);
  process.exit(1);
});
