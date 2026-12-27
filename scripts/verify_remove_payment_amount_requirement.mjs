// Verification script: Optional Payment Amount Across QR Configuration & Rejection Workflow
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
  console.log('=== VERIFY PAYMENT AMOUNT REQUIREMENT REMOVED FROM QR & REJECTION ===\n');

  const adminSrc = fs.readFileSync(path.resolve('src/pages/AdminDashboard.tsx'), 'utf-8');
  const hodSrc = fs.readFileSync(path.resolve('src/pages/HodDashboard.tsx'), 'utf-8');
  const facSrc = fs.readFileSync(path.resolve('src/pages/FacultyDashboard.tsx'), 'utf-8');
  const rejModalSrc = fs.readFileSync(path.resolve('src/components/RejectionModal.tsx'), 'utf-8');

  check(
    'AdminDashboard QR form omits Configured Payment Amount field & amount validation',
    !adminSrc.includes('Configured Payment Amount (₹ INR)') &&
      !adminSrc.includes('Please configure a positive payment amount')
  );
  check(
    'HodDashboard QR modal omits Amount (₹ INR) field',
    !hodSrc.includes('Amount (₹ INR)')
  );
  check(
    'FacultyDashboard rejection modal does not check amt > 0 or display fine amount',
    !facSrc.includes('for configured fine of') && !facSrc.includes('set a positive fine amount')
  );
  check(
    'RejectionModal allows attendance_shortage without configuredAttendanceAmount > 0',
    !rejModalSrc.includes('if (!configuredAttendanceAmount || configuredAttendanceAmount <= 0)')
  );

  const admin = Engine.getProfiles().find((p) => p.role === 'admin');
  const depts = Engine.getDepartments();
  const cseDept = depts.find((d) => d.code === 'CSE') || Engine.addDepartment('CSE', 'Computer Science & Engineering', admin.id);

  const hodCse = await api.provisionStaff({
    fullName: 'Dr. HOD CSE NoAmt',
    email: 'hod.cse.noamt@cauvery.edu.in',
    role: 'hod',
    departmentId: cseDept.id,
    password: 'Staff@Pass2026!',
  }, admin.id);

  const fac = await api.provisionStaff({
    fullName: 'Prof. Madhu NoAmt',
    email: 'madhu.noamt@cauvery.edu.in',
    role: 'faculty',
    departmentId: cseDept.id,
    designation: 'Professor',
    password: 'Faculty@Pass2026!',
  }, admin.id);

  const sub = Engine.createSubject({
    code: 'NAM501',
    name: 'Software Testing NA',
    departmentId: cseDept.id,
    departmentName: cseDept.name,
    semester: 5,
    academicYear: '2026-2027',
  });
  await api.assignTeacherSubject({
    facultyId: fac.id,
    departmentId: cseDept.id,
    subjectName: sub.name,
    subjectCode: sub.code,
    semester: 5,
    academicYear: '2026-2027',
    adminId: admin.id,
  });

  const realQrImg = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

  // Tests 1-3: Admin & HOD save Accounts, Library, Department, and Lab QRs WITHOUT entering an amount!
  const accSaved = await api.savePaymentQr({
    authority: 'accounts',
    title: 'Central Accounts Official Desk',
    upi_id: 'cit.accounts@upi',
    qr_image_url: realQrImg,
    instructions: 'Scan Accounts QR & upload UTR screenshot.',
    is_active: true,
  }, admin.id);
  const libSaved = await api.savePaymentQr({
    authority: 'library',
    title: 'Central Library Official Desk',
    upi_id: 'cit.library@upi',
    qr_image_url: realQrImg,
    instructions: 'Scan Library QR & upload UTR screenshot.',
    is_active: true,
  }, admin.id);
  const deptSavedByHod = await api.savePaymentQr({
    authority: 'department',
    department_id: cseDept.id,
    department_name: cseDept.name,
    title: 'CSE Department Official Desk',
    upi_id: 'cit.cse.dept@upi',
    qr_image_url: realQrImg,
    instructions: 'Scan CSE QR & upload receipt + UTR.',
    is_active: true,
  }, hodCse.id);
  const labSavedByAdmin = await api.savePaymentQr({
    authority: 'lab',
    department_id: cseDept.id,
    department_name: cseDept.name,
    title: 'CSE Lab Official Desk',
    upi_id: 'cit.cse.lab@upi',
    qr_image_url: realQrImg,
    instructions: 'Scan CSE Lab QR & upload receipt + UTR.',
    is_active: true,
  }, admin.id);

  check(
    'Tests 1-3: Accounts, Library, Department & Lab QRs saved cleanly without entering an amount',
    accSaved.payment_amount === undefined &&
      libSaved.payment_amount === undefined &&
      deptSavedByHod.payment_amount === undefined &&
      labSavedByAdmin.payment_amount === undefined &&
      accSaved.upi_id === 'cit.accounts@upi' &&
      deptSavedByHod.upi_id === 'cit.cse.dept@upi'
  );

  // Test 7: Legacy QR record with an explicit historical amount loads cleanly & remains accessible
  const historicalQr = await api.savePaymentQr({
    authority: 'department',
    department_id: cseDept.id,
    department_name: cseDept.name,
    title: 'CSE Department Legacy Amount QR',
    upi_id: 'cit.cse.legacy@upi',
    qr_image_url: realQrImg,
    payment_amount: 500,
    instructions: 'Legacy configured fee QR',
    is_active: true,
  }, admin.id);
  check('Test 7: Historical QR with payment_amount continues loading cleanly', historicalQr.payment_amount === 500);

  // Now clear/overwrite without amount (realistic fresh no-amount setup) via HOD replacing QR without amount
  await api.removePaymentQr(historicalQr.id, admin.id);
  await api.savePaymentQr({
    authority: 'department',
    department_id: cseDept.id,
    department_name: cseDept.name,
    title: 'CSE Department QR (No Amount)',
    upi_id: 'cit.cse.noamt@upi',
    qr_image_url: realQrImg,
    instructions: 'Pay via CSE QR and attach receipt screenshot + UTR.',
    is_active: true,
  }, hodCse.id);

  // Tests 4-6: Faculty rejects with Attendance Shortage WITHOUT configured amount; Student uploads screenshot + UTR without forced amount!
  const stu = await api.registerStudent({
    fullName: 'Ananya NoAmount',
    studentId: '1CR24CS610',
    departmentId: cseDept.id,
    semester: 5,
    academicYear: '2026-2027',
    password: 'Student@Pass2026!',
  });

  const req = await api.createNoDueRequest({
    studentId: stu.id,
    academicYear: '2026-2027',
    semester: 5,
    subjectAssignments: [{ subject_id: sub.id, subject_name: sub.name, faculty_id: fac.id }],
  });

  const subRec = (await api.getFacultyDashboardData(fac.id)).pendingSubjectTasks.find((t) => t.request_id === req.id);
  await api.recordSubjectAttendance({
    subjectRecordId: subRec.id,
    classesHeld: 40,
    classesAttended: 26, // 65%
    facultyId: fac.id,
  });

  // Test 5: Predefined reason validation still works ('other' requires explanation)
  await expectError('Test 5: Other rejection reason still mandates explanation', () =>
    api.processSubjectTeacherDecision({
      subjectRecordId: subRec.id,
      facultyId: fac.id,
      decision: 'REJECT',
      rejectionCategory: 'other',
      remarks: '  ',
    })
  );

  // Test 4: Attendance shortage rejection succeeds cleanly WITHOUT configured amount or invented fee
  const rejected = await api.processSubjectTeacherDecision({
    subjectRecordId: subRec.id,
    facultyId: fac.id,
    decision: 'REJECT',
    rejectionCategory: 'attendance_shortage',
  });
  check(
    'Test 4: Faculty rejects Pending task for Attendance Shortage without any pre-configured or invented amount',
    rejected.subjectRecord.approval_status === 'REJECTED' &&
      rejected.request.attendance_shortage_payment_required === true &&
      rejected.request.attendance_shortage_amount === undefined &&
      rejected.request.attendance_shortage_qr?.upi_id === 'cit.cse.noamt@upi'
  );

  // Test 6: Student uploads screenshot + UTR without forced amount -> stays PENDING_REVIEW (not auto-approved!)
  const paySub = await api.uploadPaymentScreenshot({
    clearanceItemId: rejected.request.attendance_shortage_target_id,
    requestId: req.id,
    studentId: stu.id,
    screenshotUrl: realQrImg,
    transactionReference: 'UTR/NOAMT/2026/555',
    notes: 'Receipt uploaded',
  });
  const reqAfterUpload = Engine.getRequestById(req.id);
  check(
    'Test 6: Student uploads screenshot & UTR without amount and clearance does NOT auto-approve',
    paySub.verification_status === 'PENDING_REVIEW' &&
      paySub.amount === undefined &&
      paySub.transaction_reference === 'UTR/NOAMT/2026/555' &&
      reqAfterUpload.attendance_shortage_payment_status === 'PENDING_REVIEW' &&
      Engine.getSubjectAttendanceForStudent(stu.id, req.id)[0].approval_status === 'REJECTED'
  );

  // Verify payment & confirm linked rejection resolves and auto-routes when all subjects complete
  const verifiedPay = await api.reviewPaymentEvidence({
    submissionId: paySub.id,
    reviewerId: hodCse.id,
    confirm: true,
    remarks: 'Receipt verified without preset amount.',
  });
  const resolvedSub = Engine.getSubjectAttendanceForStudent(stu.id, req.id)[0];
  const progressedReq = Engine.getRequestById(req.id);
  check(
    'Payment evidence confirms cleanly, resolves subject rejection, and automatically progresses request',
    verifiedPay.verification_status === 'CONFIRMED' &&
      resolvedSub.approval_status === 'APPROVED' &&
      resolvedSub.resolution_type === 'PAYMENT_VERIFIED' &&
      progressedReq.faculty_status === 'APPROVED' &&
      progressedReq.status === 'IN_REVIEW' &&
      progressedReq.clearance_items?.length === 3
  );

  console.log(`\n=== SUMMARY: ${passed} Passed, ${failed} Failed ===`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Unhandled error:', err);
  process.exit(1);
});
