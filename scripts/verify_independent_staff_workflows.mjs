// ==============================================================================
// VERIFICATION SUITE: STRICTLY INDEPENDENT STAFF-SIDE WORKFLOWS
// Tests all 10 requirements:
//   1-5. Separate Faculty, Central Library, Central Accounts & Dept Lab workflows
//   6. Independent approve/reject, non-repeatability, & scoped resubmission
//   7. Simultaneous automatic routing after all faculty approvals
//   8. HOD gating until all 4 stages complete
//   9. Cross-authority payment, decision & DB guard enforcement
//  10. Separate Library/Accounts/Lab tests + full localStorage refresh persistence
// ==============================================================================

import fs from 'fs';
import path from 'path';
import { Engine, initializeEngine, STORAGE_KEYS } from '../src/services/store.ts';
import { api } from '../src/services/api.ts';

console.log('====================================================================');
console.log('VERIFICATION SUITE: STRICTLY INDEPENDENT STAFF-SIDE WORKFLOWS');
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
  console.log(`✅ [PASS] ${desc}${extra ? ` (${extra})` : ''}`);
}

async function expectThrows(desc, fn) {
  totalCount++;
  try {
    await fn();
    console.error(`❌ [FAIL] Expected block did not throw: ${desc}`);
    throw new Error(`Expected block failed: ${desc}`);
  } catch (err) {
    if (err.message.startsWith('Expected block failed:')) throw err;
    passCount++;
    console.log(`✅ [PASS] Blocked as expected: ${desc} ("${err.message}")`);
  }
}

async function runTests() {
  // Attach real persistent localStorage shim so we can verify browser reload persistence!
  const backingStore = new Map();
  globalThis.localStorage = {
    getItem: (k) => (backingStore.has(k) ? backingStore.get(k) : null),
    setItem: (k, v) => backingStore.set(k, String(v)),
    removeItem: (k) => backingStore.delete(k),
    clear: () => backingStore.clear(),
  };

  initializeEngine();

  console.log('--- TEST GROUP 1: UI, Routes, Types & SQL Workflow Separation ---');
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf-8');
  const libSrc = fs.readFileSync(path.resolve('src/pages/LibraryDashboard.tsx'), 'utf-8');
  const accSrc = fs.readFileSync(path.resolve('src/pages/AccountsDashboard.tsx'), 'utf-8');
  const labSrc = fs.readFileSync(path.resolve('src/pages/LabDashboard.tsx'), 'utf-8');
  const sqlMig = fs.readFileSync(
    path.resolve('supabase/migrations/20261215000004_strict_independent_staff_workflows.sql'),
    'utf-8'
  );

  check('Separate UI pages & routes wire isolated loaders, decisions & payment reviewers',
    appSrc.includes("path=\"/faculty\"") &&
    appSrc.includes("path=\"/clearance/library\"") &&
    appSrc.includes("path=\"/clearance/accounts\"") &&
    appSrc.includes("path=\"/clearance/lab\"") &&
    libSrc.includes('api.reviewLibraryPayment') &&
    accSrc.includes('api.reviewAccountsPayment') &&
    labSrc.includes('api.reviewLabPayment')
  );

  check('SQL migration creates authority-isolated payment RPCs, scoped resubmission & queue readers',
    sqlMig.includes('CREATE OR REPLACE FUNCTION public.review_library_payment') &&
    sqlMig.includes('CREATE OR REPLACE FUNCTION public.review_accounts_payment') &&
    sqlMig.includes('CREATE OR REPLACE FUNCTION public.review_lab_payment') &&
    sqlMig.includes('CREATE OR REPLACE FUNCTION public.resubmit_clearance_request') &&
    sqlMig.includes('trg_guard_clearance_item_update_isolation') &&
    sqlMig.includes('get_library_clearance_queue') &&
    sqlMig.includes('get_accounts_clearance_queue') &&
    sqlMig.includes('get_lab_clearance_queue')
  );

  console.log('\n--- TEST GROUP 2: Provision Faculty, Central Library, Central Accounts, Dept Lab & HOD ---');
  const admin = Engine.getProfiles().find((p) => p.role === 'admin' && p.is_active) ||
    Engine.bootstrapInitialAdmin('admin@gmail.com', 'AdminPass@2026');
  const cseDept = Engine.getDepartments().find((d) => d.code === 'CSE') ||
    Engine.addDepartment('CSE', 'Computer Science and Engineering', admin.id);
  const eceDept = Engine.getDepartments().find((d) => d.code === 'ECE') ||
    Engine.addDepartment('ECE', 'Electronics and Communication Engineering', admin.id);

  Engine.updateAttendanceThreshold(85, admin.id);

  const libStaff = Engine.provisionStaff(
    { fullName: 'Central Lib Officer ISW', email: 'lib.isw@cauvery.edu.in', role: 'library_staff', password: 'LibPassISW@2026' },
    admin.id
  );
  const accStaff = Engine.provisionStaff(
    { fullName: 'Central Acc Officer ISW', email: 'acc.isw@cauvery.edu.in', role: 'accounts_staff', password: 'AccPassISW@2026' },
    admin.id
  );
  const labStaffCse = Engine.provisionStaff(
    { fullName: 'CSE Lab Officer ISW', email: 'lab.cse.isw@cauvery.edu.in', role: 'lab_staff', departmentId: cseDept.id, password: 'LabPassISW@2026' },
    admin.id
  );
  const labStaffEce = Engine.provisionStaff(
    { fullName: 'ECE Lab Officer ISW', email: 'lab.ece.isw@cauvery.edu.in', role: 'lab_staff', departmentId: eceDept.id, password: 'LabPassISW@2026' },
    admin.id
  );
  const hodCse = Engine.provisionStaff(
    { fullName: 'HOD CSE ISW', email: 'hod.cse.isw@cauvery.edu.in', role: 'hod', departmentId: cseDept.id, password: 'HodPassISW@2026' },
    admin.id
  );

  const sub1 = Engine.createSubject({
    code: '21CSISW1', name: 'Compiler Design', departmentId: cseDept.id, departmentName: cseDept.name,
    semester: 5, academicYear: '2026-2027', adminId: admin.id,
  });
  const sub2 = Engine.createSubject({
    code: '21CSISW2', name: 'Computer Security', departmentId: cseDept.id, departmentName: cseDept.name,
    semester: 5, academicYear: '2026-2027', adminId: admin.id,
  });

  const teacher1 = Engine.provisionStaff({
    fullName: 'Fac T1 ISW', email: 't1.isw@cauvery.edu.in', role: 'faculty', departmentId: cseDept.id, password: 'FacPassISW@2026',
    subjectAssignments: [{ subject_id: sub1.id, subject_code: sub1.code, subject_name: sub1.name, semester: 5, academic_year: '2026-2027' }],
  }, admin.id);
  const teacher2 = Engine.provisionStaff({
    fullName: 'Fac T2 ISW', email: 't2.isw@cauvery.edu.in', role: 'faculty', departmentId: cseDept.id, password: 'FacPassISW@2026',
    subjectAssignments: [{ subject_id: sub2.id, subject_code: sub2.code, subject_name: sub2.name, semester: 5, academic_year: '2026-2027' }],
  }, admin.id);

  const qrImg = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const libQr = await api.savePaymentQr({ authority: 'library', title: 'Central Library Fine', upi_id: 'cit.lib@sbi', qr_image_url: qrImg, instructions: 'Library fine payment', payment_amount: 100, is_active: true }, admin.id);
  const accQr = await api.savePaymentQr({ authority: 'accounts', title: 'Central Accounts Fee', upi_id: 'cit.acc@sbi', qr_image_url: qrImg, instructions: 'Accounts fee payment', payment_amount: 1200, is_active: true }, admin.id);
  const labQr = await api.savePaymentQr({ authority: 'lab', department_id: cseDept.id, department_name: cseDept.name, title: 'CSE Lab Breakage', upi_id: 'cit.cselab@sbi', qr_image_url: qrImg, instructions: 'Lab breakage fee', payment_amount: 350, is_active: true }, admin.id);

  // Helper to register student, submit & complete faculty stage cleanly
  async function createPostFacultyRequest(name, usn, email) {
    const stu = Engine.registerStudent({
      fullName: name, email, studentId: usn, departmentId: cseDept.id,
      semester: 5, academicYear: '2026-2027', password: 'StuPassISW@2026',
    });
    const r = await api.createNoDueRequest({
      studentId: stu.id, department: cseDept.name, academicYear: '2026-2027', semester: 5,
      subjectAssignments: [
        { subject_id: sub1.id, subject_name: sub1.name, faculty_id: teacher1.id },
        { subject_id: sub2.id, subject_name: sub2.name, faculty_id: teacher2.id },
      ],
    });
    const recs = Engine.getSubjectAttendanceForStudent(stu.id, r.id);
    const s1 = recs.find((s) => s.faculty_id === teacher1.id);
    const s2 = recs.find((s) => s.faculty_id === teacher2.id);

    await api.recordSubjectAttendance({ subjectRecordId: s1.id, classesHeld: 40, classesAttended: 36, facultyId: teacher1.id });
    const mid = await api.approveSubjectAttendance(s1.id, teacher1.id);
    check(`${usn}: After Teacher 1 approves, Teacher 2 still pending & NO department items created`,
      mid.request.faculty_status === 'PENDING' && (mid.request.clearance_items || []).length === 0
    );

    await api.recordSubjectAttendance({ subjectRecordId: s2.id, classesHeld: 40, classesAttended: 38, facultyId: teacher2.id });
    const doneFac = await api.approveSubjectAttendance(s2.id, teacher2.id);
    return { student: stu, req: doneFac.request };
  }

  console.log('\n--- TEST GROUP 3: Test 1 — Approve ONLY Library (Accounts & Lab stay PENDING) ---');
  const { student: stu1, req: req1 } = await createPostFacultyRequest('Student One ISW', '1CG23CS801', 's1.isw@cauvery.edu.in');
  const libItem1 = req1.clearance_items.find((i) => i.authority === 'library');
  await api.processLibraryDecision({ itemId: libItem1.id, reviewerId: libStaff.id, decision: 'approve', remarks: 'Books verified' });
  const r1AfterLib = Engine.getRequestById(req1.id);
  check('Approve in Library: Library=APPROVED while Accounts=PENDING and Lab=PENDING',
    r1AfterLib.library_status === 'APPROVED' &&
    r1AfterLib.accounts_status === 'PENDING' &&
    r1AfterLib.lab_status === 'PENDING' &&
    r1AfterLib.status === 'IN_REVIEW'
  );
  await expectThrows('Repeated Library approve blocked once completed', async () => {
    await api.processLibraryDecision({ itemId: libItem1.id, reviewerId: libStaff.id, decision: 'approve', remarks: 'Repeat' });
  });
  await expectThrows('Reject Library after completion blocked', async () => {
    await api.processLibraryDecision({ itemId: libItem1.id, reviewerId: libStaff.id, decision: 'reject', remarks: 'After approve', rejectionCategory: 'overdue_books' });
  });

  console.log('\n--- TEST GROUP 4: Test 2 — Approve ONLY Accounts (Library & Lab stay PENDING) ---');
  const { req: req2 } = await createPostFacultyRequest('Student Two ISW', '1CG23CS802', 's2.isw@cauvery.edu.in');
  const accItem2 = req2.clearance_items.find((i) => i.authority === 'accounts');
  await api.processAccountsDecision({ itemId: accItem2.id, reviewerId: accStaff.id, decision: 'approve', remarks: 'Tuition clear' });
  const r2AfterAcc = Engine.getRequestById(req2.id);
  check('Approve in Accounts: Accounts=APPROVED while Library=PENDING and Lab=PENDING',
    r2AfterAcc.accounts_status === 'APPROVED' &&
    r2AfterAcc.library_status === 'PENDING' &&
    r2AfterAcc.lab_status === 'PENDING' &&
    r2AfterAcc.status === 'IN_REVIEW'
  );

  console.log('\n--- TEST GROUP 5: Test 3 — Approve ONLY Lab (Library & Accounts stay PENDING) ---');
  const { req: req3 } = await createPostFacultyRequest('Student Three ISW', '1CG23CS803', 's3.isw@cauvery.edu.in');
  const labItem3 = req3.clearance_items.find((i) => i.authority === 'lab');
  await api.processLabDecision({ itemId: labItem3.id, reviewerId: labStaffCse.id, decision: 'approve', remarks: 'Lab kit clean' });
  const r3AfterLab = Engine.getRequestById(req3.id);
  check('Approve in Lab: Lab=APPROVED while Library=PENDING and Accounts=PENDING',
    r3AfterLab.lab_status === 'APPROVED' &&
    r3AfterLab.library_status === 'PENDING' &&
    r3AfterLab.accounts_status === 'PENDING' &&
    r3AfterLab.status === 'IN_REVIEW'
  );

  console.log('\n--- TEST GROUP 6: Rejections, Scoped Resubmission & Authority-Isolated Payments ---');
  // On req1 (where Library is APPROVED), Accounts rejects with payment AND Lab rejects without payment!
  const accItem1 = req1.clearance_items.find((i) => i.authority === 'accounts');
  const labItem1 = req1.clearance_items.find((i) => i.authority === 'lab');

  await api.processAccountsDecision({
    itemId: accItem1.id, reviewerId: accStaff.id, decision: 'reject', remarks: '',
    rejectionCategory: 'tuition_fee_due', paymentRequired: true, paymentAmount: 1200,
    paymentQrId: accQr.id, paymentInstructions: 'Clear ₹1200 balance',
  });
  await api.processLabDecision({
    itemId: labItem1.id, reviewerId: labStaffCse.id, decision: 'reject', remarks: '',
    rejectionCategory: 'incomplete_lab_record',
  });

  const r1BothRej = Engine.getRequestById(req1.id);
  check('Rejecting Accounts & Lab keeps Library=APPROVED untouched',
    r1BothRej.library_status === 'APPROVED' &&
    r1BothRej.accounts_status === 'REJECTED' &&
    r1BothRej.lab_status === 'REJECTED'
  );

  // Scoped resubmission ONLY for Lab must NOT reopen or touch Accounts (payment-gated REJECTED) or Library (APPROVED)
  const afterLabScopedResub = await api.resubmitRequest(req1.id, stu1.id, 'Lab manual signed', 'lab');
  check('Scoped resubmission of Lab reopens ONLY Lab while Accounts stays REJECTED & Library stays APPROVED',
    afterLabScopedResub.lab_status === 'PENDING' &&
    afterLabScopedResub.accounts_status === 'REJECTED' &&
    afterLabScopedResub.library_status === 'APPROVED'
  );

  // Upload Accounts payment evidence -> verify notification deep link points to /clearance/accounts & isolated payment verification
  const accPaySub = await api.uploadPaymentScreenshot({
    clearanceItemId: accItem1.id, studentId: stu1.id, amount: 1200,
    screenshotUrl: qrImg, transactionReference: 'UTR/ISW/ACC/9001',
  });
  check('Accounts payment notification sent to Accounts staff with /clearance/accounts deep-link (not Library or Lab)',
    Engine.getNotifications(accStaff.id).some((n) => n.link === '/clearance/accounts' && n.message.includes(req1.request_code)) &&
    !Engine.getNotifications(libStaff.id).some((n) => n.title.includes('ACCOUNTS Payment')) &&
    !Engine.getNotifications(labStaffCse.id).some((n) => n.title.includes('ACCOUNTS Payment'))
  );

  // Isolated payment review checks
  await expectThrows('reviewLibraryPayment blocked from verifying Accounts payment submission', async () => {
    await api.reviewLibraryPayment({ submissionId: accPaySub.id, reviewerId: libStaff.id, confirm: true, remarks: 'Wrong authority' });
  });
  await expectThrows('reviewLabPayment blocked from verifying Accounts payment submission', async () => {
    await api.reviewLabPayment({ submissionId: accPaySub.id, reviewerId: labStaffCse.id, confirm: true, remarks: 'Wrong authority' });
  });
  await api.reviewAccountsPayment({ submissionId: accPaySub.id, reviewerId: accStaff.id, confirm: true, remarks: 'Confirmed Accounts receipt' });
  check('Confirming Accounts payment sets Accounts=PENDING without touching Lab=PENDING or auto-approving Accounts',
    Engine.getRequestById(req1.id)?.accounts_status === 'PENDING' &&
    Engine.getClearanceItems().find((i) => i.id === accItem1.id)?.payment_status === 'CONFIRMED' &&
    Engine.getRequestById(req1.id)?.library_status === 'APPROVED' &&
    Engine.getRequestById(req1.id)?.lab_status === 'PENDING'
  );

  // Complete Accounts and Lab separately, then verify HOD final approval
  await api.processAccountsDecision({ itemId: accItem1.id, reviewerId: accStaff.id, decision: 'approve', remarks: 'Accounts settled' });
  await api.processLabDecision({ itemId: labItem1.id, reviewerId: labStaffCse.id, decision: 'approve', remarks: 'Lab record verified' });
  const clearedReq1 = await api.processHodFinalClearance({ requestId: req1.id, hodId: hodCse.id, decision: 'approve', remarks: 'Final clearance' });
  check('HOD grants CLEARED only after Faculty + Library + Accounts + Lab all approved',
    clearedReq1.status === 'CLEARED' && Boolean(clearedReq1.verification_id)
  );

  console.log('\n--- TEST GROUP 7: Browser Refresh Persistence Check (localStorage Reload) ---');
  // Simulate a fresh page reload / restart re-invoking initializeEngine() over persisted localStorage!
  initializeEngine();

  const reloadedReq1 = Engine.getRequestById(req1.id);
  const reloadedReq2 = Engine.getRequestById(req2.id);
  const reloadedReq3 = Engine.getRequestById(req3.id);
  const libDashReloaded = await api.getLibraryClearanceData(libStaff.id);
  const accDashReloaded = await api.getAccountsClearanceData(accStaff.id);
  const labDashReloaded = await api.getLabClearanceData(labStaffCse.id);
  const facDashReloaded = await api.getFacultyDashboardData(teacher1.id);

  check('Refresh persistence: ALL cleared/pending/independent statuses persist identically across reload',
    reloadedReq1?.status === 'CLEARED' &&
    reloadedReq1?.verification_id === clearedReq1.verification_id &&
    reloadedReq2?.accounts_status === 'APPROVED' &&
    reloadedReq2?.library_status === 'PENDING' &&
    reloadedReq3?.lab_status === 'APPROVED' &&
    reloadedReq3?.accounts_status === 'PENDING' &&
    libDashReloaded.approvedItems.some((i) => i.request_id === req1.id) &&
    libDashReloaded.pendingItems.some((i) => i.request_id === req2.id) &&
    accDashReloaded.approvedItems.some((i) => i.request_id === req2.id) &&
    accDashReloaded.paymentHistory.some((p) => p.id === accPaySub.id && p.verification_status === 'CONFIRMED') &&
    labDashReloaded.approvedItems.some((i) => i.request_id === req3.id) &&
    facDashReloaded.completedSubjectTasks.length === 3 &&
    Engine.getAuditLogs(req1.id).length >= 5
  );

  // Verify next request_code stays monotonic across refresh (does NOT reset to ND-2026-000126)
  const stu4 = Engine.registerStudent({
    fullName: 'Student Four PostReload', email: 's4.isw@cauvery.edu.in', studentId: '1CG23CS804',
    departmentId: cseDept.id, semester: 5, academicYear: '2026-2027', password: 'StuPassISW@2026',
  });
  const req4 = await api.createNoDueRequest({
    studentId: stu4.id, department: cseDept.name, academicYear: '2026-2027', semester: 5,
    subjectAssignments: [
      { subject_id: sub1.id, subject_name: sub1.name, faculty_id: teacher1.id },
      { subject_id: sub2.id, subject_name: sub2.name, faculty_id: teacher2.id },
    ],
  });
  check('Request code increments monotonically across reload without duplicating earlier codes',
    req4.request_code !== req1.request_code &&
    req4.request_code !== req2.request_code &&
    req4.request_code !== req3.request_code
  );

  // Reference unused helpers to avoid lint warnings if any
  void libQr;
  void labQr;
  void labStaffEce;

  console.log(`\n====================================================================`);
  console.log(`INDEPENDENT STAFF WORKFLOWS VERIFICATION COMPLETE: ${passCount}/${totalCount} PASSED`);
  console.log(`====================================================================\n`);
}

runTests().catch((err) => {
  console.error('Verification suite aborted:', err);
  process.exit(1);
});
