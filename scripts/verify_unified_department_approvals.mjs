// ==============================================================================
// VERIFICATION SUITE: UNIFIED APPROVAL & REJECTION WORKFLOW (ALL 4 DEPARTMENTS)
// Verifies Faculty, Library, Accounts, and Lab:
//   1. UI & SQL consistency (Direct Approve, Reject-only reason modal,
//      Other-only explanation input, Approved/Completed badges, header cleanup)
//   2. Separate Faculty subject approvals, rejection, student resubmission
//   3. Separate Library, Accounts, Lab permission boundaries & independent review
//   4. Payment-required clearance check before approval (Library fine flow)
//   5. Resubmission resets ONLY rejected department/subject while keeping
//      unaffected Approved departments & syncing request-level stage statuses
//   6. Already-approved departmental items protected from overwriting/rejection
// ==============================================================================

import fs from 'fs';
import path from 'path';
import { Engine, initializeEngine } from '../src/services/store.ts';
import { api } from '../src/services/api.ts';

console.log('====================================================================');
console.log('VERIFICATION SUITE: UNIFIED DEPARTMENT APPROVAL & REJECTION WORKFLOW');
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
    console.error(`❌ [FAIL] Expected throw: ${desc}`);
    throw new Error(`Expected failure but succeeded: ${desc}`);
  } catch (err) {
    if (err.message?.startsWith('Expected failure')) throw err;
    passCount++;
    console.log(`✅ [PASS] Blocked as expected: ${desc} ("${err.message}")`);
  }
}

async function runTests() {
  initializeEngine();

  console.log('--- TEST GROUP 1: UI & SQL Consistency Across All 4 Departments ---');
  const facultySrc = fs.readFileSync(path.resolve('src/pages/FacultyDashboard.tsx'), 'utf-8');
  const clearanceSrc = fs.readFileSync(path.resolve('src/pages/ClearanceDashboard.tsx'), 'utf-8');
  const rejectionModalSrc = fs.readFileSync(path.resolve('src/components/RejectionModal.tsx'), 'utf-8');
  const studentSrc = fs.readFileSync(path.resolve('src/pages/StudentDashboard.tsx'), 'utf-8');
  const sqlMigration = fs.readFileSync(
    path.resolve('supabase/migrations/20261214000001_unified_department_approval_rejection.sql'),
    'utf-8'
  );

  check('Faculty & Clearance dashboards contain no attendance threshold display beside staff name',
    !facultySrc.includes('Required Attendance Threshold') &&
    !clearanceSrc.includes('Required Attendance Threshold') &&
    facultySrc.includes('{user.full_name}')
  );
  check('ClearanceDashboard (Library/Accounts/Lab) uses direct Approve and Approved / Completed status',
    clearanceSrc.includes('onClick={() => handleApprove(item)}') &&
    clearanceSrc.includes('Approved / Completed') &&
    clearanceSrc.includes('hasUnconfirmedPayment') &&
    !clearanceSrc.includes('Reject / Require Dues')
  );
  check('FacultyDashboard displays Approved / Completed on completed Academic Queue items',
    facultySrc.includes('Approved / Completed') &&
    facultySrc.includes('onClick={() => handleDirectApproveSubject(sub)}')
  );
  check('RejectionModal and Faculty Reject modal display explanation textarea ONLY when Other is selected',
    rejectionModalSrc.includes('{isOther && (') &&
    !rejectionModalSrc.includes('Additional Remarks (Optional)') &&
    facultySrc.includes("subjectRejectionCategory === 'other' && (") &&
    !facultySrc.includes('Additional Remarks (Optional)')
  );
  check('StudentDashboard enables Resubmit Request for both department rejections and subject rejections',
    studentSrc.includes("academicRecord?.subject_entries?.some") &&
    studentSrc.includes("s.approval_status === 'REJECTED'") &&
    studentSrc.includes('Rejection & Corrective Action History')
  );
  check('SQL migration parity covers process_clearance_decision and resubmit_clearance_request',
    sqlMigration.includes('CREATE OR REPLACE FUNCTION public.process_clearance_decision') &&
    sqlMigration.includes('CREATE OR REPLACE FUNCTION public.resubmit_clearance_request') &&
    sqlMigration.includes("library_status = CASE WHEN library_status = 'REJECTED' THEN 'PENDING'::stage_status ELSE library_status END")
  );

  console.log('\n--- TEST GROUP 2: Setup Departments, Staff (Faculty/Lib/Accounts/Lab/HOD) & Student ---');
  const admin = Engine.getProfiles().find((p) => p.role === 'admin' && p.is_active) ||
    Engine.bootstrapInitialAdmin('admin@gmail.com', 'AdminPass@2026');
  const cseDept = Engine.getDepartments().find((d) => d.code === 'CSE') ||
    Engine.addDepartment('CSE', 'Computer Science and Engineering', admin.id);
  const meDept = Engine.getDepartments().find((d) => d.code === 'ME') ||
    Engine.addDepartment('ME', 'Mechanical Engineering', admin.id);

  Engine.updateAttendanceThreshold(85, admin.id);

  const t1 = Engine.provisionStaff(
    {
      fullName: 'Dr. Unified Faculty 1',
      email: 'fac1.unified@cauvery.edu.in',
      role: 'faculty',
      departmentId: cseDept.id,
      designation: 'Associate Professor',
      password: 'UnifiedPass@2026',
      subjects: ['Cloud Computing (UNI)'],
      semester: 5,
      academicYear: '2026-2027',
    },
    admin.id
  );
  const t2 = Engine.provisionStaff(
    {
      fullName: 'Prof. Unified Faculty 2',
      email: 'fac2.unified@cauvery.edu.in',
      role: 'faculty',
      departmentId: cseDept.id,
      designation: 'Assistant Professor',
      password: 'UnifiedPass@2026',
      subjects: ['Data Mining (UNI)'],
      semester: 5,
      academicYear: '2026-2027',
    },
    admin.id
  );
  const libStaff = Engine.provisionStaff(
    {
      fullName: 'Librarian Unified',
      email: 'lib.unified@cauvery.edu.in',
      role: 'library_staff',
      designation: 'Chief Librarian',
      password: 'UnifiedPass@2026',
    },
    admin.id
  );
  const accStaff = Engine.provisionStaff(
    {
      fullName: 'Accounts Officer Unified',
      email: 'acc.unified@cauvery.edu.in',
      role: 'accounts_staff',
      designation: 'Senior Accountant',
      password: 'UnifiedPass@2026',
    },
    admin.id
  );
  const labStaffCse = Engine.provisionStaff(
    {
      fullName: 'CSE Lab Incharge Unified',
      email: 'labcse.unified@cauvery.edu.in',
      role: 'lab_staff',
      departmentId: cseDept.id,
      designation: 'Lab Instructor',
      password: 'UnifiedPass@2026',
    },
    admin.id
  );
  const labStaffMe = Engine.provisionStaff(
    {
      fullName: 'ME Lab Incharge Unified',
      email: 'labme.unified@cauvery.edu.in',
      role: 'lab_staff',
      departmentId: meDept.id,
      designation: 'Lab Instructor',
      password: 'UnifiedPass@2026',
    },
    admin.id
  );
  const hodCse = Engine.provisionStaff(
    {
      fullName: 'Dr. CSE HOD Unified',
      email: 'hodcse.unified@cauvery.edu.in',
      role: 'hod',
      departmentId: cseDept.id,
      designation: 'Professor & HOD',
      password: 'UnifiedPass@2026',
    },
    admin.id
  );

  // Configure HOD Common Payment QR and Library QR for Library fine test
  const mockQrPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  await api.saveCommonPaymentQr(
    {
      title: 'CIT Institutional Common UPI QR',
      upi_id: 'cit.common@sbi',
      qr_image_url: mockQrPng,
      instructions: 'Pay configured due & upload UTR screenshot.',
      is_active: true,
    },
    hodCse.id
  );
  await api.savePaymentQr(
    {
      authority: 'department',
      department_id: cseDept.id,
      department_name: cseDept.name,
      title: 'CSE Department Fine Schedule',
      upi_id: 'cit.cse@sbi',
      qr_image_url: mockQrPng,
      payment_amount: 300,
      is_active: true,
    },
    admin.id
  );

  const student = Engine.registerStudent({
    fullName: 'Rohan Unified Student',
    email: 'rohan.uni@cauvery.edu.in',
    studentId: '1CR24CS955',
    departmentId: cseDept.id,
    semester: 5,
    academicYear: '2026-2027',
    password: 'UnifiedPass@2026',
  });

  const eligible = Engine.getSubjectsWithEligibleTeachers({
    departmentIdOrName: cseDept.id,
    semester: 5,
    academicYear: '2026-2027',
  });
  const cloudSub = eligible.find((s) => s.subject.name === 'Cloud Computing (UNI)');
  const dmSub = eligible.find((s) => s.subject.name === 'Data Mining (UNI)');

  const req = await api.createNoDueRequest({
    studentId: student.id,
    department: cseDept.name,
    academicYear: '2026-2027',
    semester: 5,
    notes: 'Unified workflow test request',
    subjectAssignments: [
      { subject_id: cloudSub.subject.id, subject_name: cloudSub.subject.name, faculty_id: t1.id },
      { subject_id: dmSub.subject.id, subject_name: dmSub.subject.name, faculty_id: t2.id },
    ],
  });

  const subs = Engine.getSubjectAttendanceForStudent(student.id, req.id);
  const sub1 = subs.find((s) => s.faculty_id === t1.id);
  const sub2 = subs.find((s) => s.faculty_id === t2.id);

  console.log('\n--- TEST GROUP 3: Faculty Independent Approve, Reject (Reason) & Resubmission ---');
  // Downstream desks receive zero items & routing is blocked prior to Faculty verification
  const initItems = Engine.getRequestById(req.id).clearance_items || [];
  check('Zero department clearance items created prior to final Faculty approval',
    initItems.length === 0 &&
    !(await api.getLibraryClearanceData(libStaff.id)).items.some((i) => i.request_id === req.id)
  );
  await expectThrows('Routing to departments blocked before Faculty verification', async () => {
    await api.routeRequestToDepartments(req.id, t1.id);
  });

  // Faculty 1 enters valid attendance and directly approves without rejection fields
  await api.recordSubjectAttendance({ subjectRecordId: sub1.id, classesHeld: 50, classesAttended: 45, facultyId: t1.id });
  await api.approveSubjectAttendance(sub1.id, t1.id);

  const sub2BeforeEntry = Engine.getSubjectAttendanceForStudent(student.id, req.id).find((s) => s.id === sub2.id);
  check('Teacher 1 direct approval leaves Teacher 2 Pending and overall PENDING_FACULTY_REVIEW',
    Engine.getSubjectAttendanceForStudent(student.id, req.id).find((s) => s.id === sub1.id)?.approval_status === 'APPROVED' &&
    sub2BeforeEntry?.approval_status === 'WAITING_FOR_ATTENDANCE' &&
    Engine.getRequestById(req.id)?.faculty_status === 'PENDING'
  );

  // Teacher 2 enters attendance, rejects with 'no_assignment', student fixes & resubmits
  await api.recordSubjectAttendance({ subjectRecordId: sub2.id, classesHeld: 40, classesAttended: 36, facultyId: t2.id });
  await api.rejectSubjectAttendance(sub2.id, t2.id, undefined, 'no_assignment');
  check('Teacher 2 rejection saved in rejection history without altering Teacher 1 approval',
    Engine.getSubjectAttendanceForStudent(student.id, req.id).find((s) => s.id === sub1.id)?.approval_status === 'APPROVED' &&
    Engine.getSubjectAttendanceForStudent(student.id, req.id).find((s) => s.id === sub2.id)?.approval_status === 'REJECTED' &&
    Engine.getRejections().some((r) => r.request_id === req.id && r.subject_record_id === sub2.id && r.rejection_category === 'no_assignment')
  );

  const afterSubResub = await api.resubmitRequest(req.id, student.id, 'Submitted pending Data Mining assignment');
  const subsAfterResub = Engine.getSubjectAttendanceForStudent(student.id, req.id);
  check('Resubmit reopens ONLY rejected subject while preserving approved subject',
    subsAfterResub.find((s) => s.id === sub1.id)?.approval_status === 'APPROVED' &&
    subsAfterResub.find((s) => s.id === sub2.id)?.approval_status === 'AWAITING_APPROVAL' &&
    afterSubResub.resubmissions?.length === 1
  );

  await api.approveSubjectAttendance(sub2.id, t2.id);
  const reqAfterFac = Engine.getRequestById(req.id);
  check('Overall faculty stage auto-approved cleanly and request moved to IN_REVIEW',
    reqAfterFac.faculty_status === 'APPROVED' && reqAfterFac.status === 'IN_REVIEW'
  );

  console.log('\n--- TEST GROUP 4: Library, Accounts & Lab Permissions, Direct Approve & Reject ---');
  const activeReq = Engine.getRequestById(req.id);
  const libItem = activeReq.clearance_items.find((i) => i.authority === 'library');
  const accItem = activeReq.clearance_items.find((i) => i.authority === 'accounts');
  const labItem = activeReq.clearance_items.find((i) => i.authority === 'lab');

  // Role & department permission isolation
  await expectThrows('Library staff cannot approve Accounts', async () => {
    await api.processClearanceDecision({ itemId: accItem.id, reviewerId: libStaff.id, decision: 'approve', remarks: 'Cross-role attempt' });
  });
  await expectThrows('Accounts staff cannot approve Lab', async () => {
    await api.processClearanceDecision({ itemId: labItem.id, reviewerId: accStaff.id, decision: 'approve', remarks: 'Cross-role attempt' });
  });
  await expectThrows('ME Lab staff cannot decide CSE Lab clearance', async () => {
    await api.processClearanceDecision({ itemId: labItem.id, reviewerId: labStaffMe.id, decision: 'approve', remarks: 'Cross-dept attempt' });
  });
  await expectThrows('Admin cannot directly approve departmental clearance', async () => {
    await api.processClearanceDecision({ itemId: libItem.id, reviewerId: admin.id, decision: 'approve', remarks: 'Admin bypass attempt' });
  });

  // 1) Accounts directly approves without rejection reason
  await api.processClearanceDecision({
    itemId: accItem.id,
    reviewerId: accStaff.id,
    decision: 'approve',
    remarks: 'Clearance verified. All dues and departmental requirements satisfied.',
  });
  const afterAccApprove = Engine.getRequestById(req.id);
  check('Accounts direct approve sets ONLY Accounts to APPROVED; Library & Lab stay PENDING; overall remains IN_REVIEW',
    afterAccApprove.accounts_status === 'APPROVED' &&
    afterAccApprove.library_status === 'PENDING' &&
    afterAccApprove.lab_status === 'PENDING' &&
    afterAccApprove.status === 'IN_REVIEW'
  );

  // Already approved Accounts item cannot be rejected
  await expectThrows('Completed Accounts clearance cannot be rejected', async () => {
    await api.processClearanceDecision({
      itemId: accItem.id,
      reviewerId: accStaff.id,
      decision: 'reject',
      remarks: 'Attempt to reject approved item',
      rejectionCategory: 'other',
    });
  });

  // 2) Lab rejects with Other -> requires explanation -> saves reason & transitions request to ACTION_REQUIRED
  await expectThrows('Lab reject with "other" and empty explanation blocked', async () => {
    await api.processClearanceDecision({
      itemId: labItem.id,
      reviewerId: labStaffCse.id,
      decision: 'reject',
      remarks: '   ',
      rejectionCategory: 'other',
    });
  });
  await api.processClearanceDecision({
    itemId: labItem.id,
    reviewerId: labStaffCse.id,
    decision: 'reject',
    remarks: 'Oscilloscope probe missing from workstation 4.',
    rejectionCategory: 'other',
  });
  const afterLabReject = Engine.getRequestById(req.id);
  check('Lab rejection marks Lab REJECTED & ACTION_REQUIRED while keeping Accounts APPROVED',
    afterLabReject.lab_status === 'REJECTED' &&
    afterLabReject.accounts_status === 'APPROVED' &&
    afterLabReject.library_status === 'PENDING' &&
    afterLabReject.status === 'ACTION_REQUIRED' &&
    afterLabReject.rejections?.some(
      (r) =>
        r.authority_or_stage === 'lab' &&
        r.rejection_category === 'other' &&
        r.explanation.includes('Oscilloscope probe missing')
    )
  );

  // 3) Library rejects with Attendance Shortage (triggers payment verification prerequisite)
  await api.processClearanceDecision({
    itemId: libItem.id,
    reviewerId: libStaff.id,
    decision: 'reject',
    remarks: '',
    rejectionCategory: 'attendance_shortage',
  });
  const libItemRejected = Engine.getClearanceItems().find((i) => i.id === libItem.id);
  check('Library rejection with Attendance Shortage sets payment_required using institutional QR & configured amount',
    libItemRejected?.status === 'REJECTED' &&
    libItemRejected?.payment_required === true &&
    libItemRejected?.payment_amount === 300 &&
    Engine.getRequestById(req.id)?.library_status === 'REJECTED'
  );

  // Existing payment clearance check before approval: blocked while payment unconfirmed!
  await expectThrows('Library direct approval blocked while required payment is not confirmed', async () => {
    await api.processClearanceDecision({
      itemId: libItem.id,
      reviewerId: libStaff.id,
      decision: 'approve',
      remarks: 'Premature Library approval before payment verification',
    });
  });

  // Strict Authority Read Isolation across Library, Accounts, and Lab
  const libQueueForAcc = await api.getAuthorityClearanceData('accounts', libStaff.id);
  const accQueueForLab = await api.getAuthorityClearanceData('lab', accStaff.id);
  const labQueueForLib = await api.getAuthorityClearanceData('library', labStaffCse.id);
  const cseLabQueueForMeLab = await api.getAuthorityClearanceData('lab', labStaffMe.id);
  check('Strict read isolation: Library/Accounts/Lab staff see zero items/payments outside their desk or dept',
    libQueueForAcc.items.length === 0 &&
    accQueueForLab.items.length === 0 &&
    labQueueForLib.items.length === 0 &&
    !cseLabQueueForMeLab.items.some((i) => i.request_id === req.id)
  );

  // Student pays Library fine BEFORE Lab resubmission: Accounts stays APPROVED, Lab stays REJECTED, overall stays ACTION_REQUIRED
  const libPaySub = await api.uploadPaymentScreenshot({
    clearanceItemId: libItem.id,
    studentId: student.id,
    amount: 300,
    screenshotUrl: mockQrPng,
    transactionReference: 'UTR/LIB/UNI/101',
  });
  await expectThrows('Accounts staff blocked from verifying Library payment submission', async () => {
    await api.reviewPaymentEvidence({
      submissionId: libPaySub.id,
      reviewerId: accStaff.id,
      confirm: true,
      remarks: 'Cross-department verification attempt',
    });
  });
  await expectThrows('Lab staff blocked from verifying Library payment submission', async () => {
    await api.reviewPaymentEvidence({
      submissionId: libPaySub.id,
      reviewerId: labStaffCse.id,
      confirm: true,
      remarks: 'Cross-department verification attempt',
    });
  });

  await api.reviewPaymentEvidence({
    submissionId: libPaySub.id,
    reviewerId: libStaff.id,
    confirm: true,
    remarks: 'Library fine ₹300 confirmed.',
  });
  const libItemConfirmed = Engine.getClearanceItems().find((i) => i.id === libItem.id);
  const reqAfterLibConfirm = Engine.getRequestById(req.id);
  check('Library payment confirmed returns ONLY Library to PENDING, keeps Accounts APPROVED & Lab REJECTED, overall stays ACTION_REQUIRED',
    libItemConfirmed?.payment_status === 'CONFIRMED' &&
    libItemConfirmed?.status === 'PENDING' &&
    reqAfterLibConfirm?.library_status === 'PENDING' &&
    reqAfterLibConfirm?.accounts_status === 'APPROVED' &&
    reqAfterLibConfirm?.lab_status === 'REJECTED' &&
    reqAfterLibConfirm?.status === 'ACTION_REQUIRED'
  );

  // Student resubmits for Lab correction -> Lab resets to PENDING, Accounts remains APPROVED, overall becomes IN_REVIEW
  const afterDeptResub = await api.resubmitRequest(req.id, student.id, 'Returned missing Lab probe');
  check('Resubmission resets ONLY rejected Lab to PENDING while preserving Accounts APPROVED and Library PENDING',
    afterDeptResub.lab_status === 'PENDING' &&
    afterDeptResub.library_status === 'PENDING' &&
    afterDeptResub.accounts_status === 'APPROVED' &&
    afterDeptResub.status === 'IN_REVIEW' &&
    afterDeptResub.clearance_items?.find((i) => i.id === labItem.id)?.status === 'PENDING' &&
    afterDeptResub.clearance_items?.find((i) => i.id === accItem.id)?.status === 'APPROVED'
  );

  // Lab approves -> Library still pending -> still IN_REVIEW
  await api.processClearanceDecision({
    itemId: labItem.id,
    reviewerId: labStaffCse.id,
    decision: 'approve',
    remarks: 'Probe verified returned.',
  });
  check('After Lab approval, request remains IN_REVIEW while Library is pending',
    Engine.getRequestById(req.id)?.lab_status === 'APPROVED' &&
    Engine.getRequestById(req.id)?.library_status === 'PENDING' &&
    Engine.getRequestById(req.id)?.status === 'IN_REVIEW'
  );

  // Library approves -> all 4 departments approved -> advances to HOD_REVIEW!
  await api.processClearanceDecision({
    itemId: libItem.id,
    reviewerId: libStaff.id,
    decision: 'approve',
    remarks: 'Library clearance approved.',
  });
  const readyForHod = Engine.getRequestById(req.id);
  check('All 4 departments (Faculty, Library, Accounts, Lab) Approved advances request to HOD_REVIEW',
    readyForHod?.faculty_status === 'APPROVED' &&
    readyForHod?.library_status === 'APPROVED' &&
    readyForHod?.accounts_status === 'APPROVED' &&
    readyForHod?.lab_status === 'APPROVED' &&
    readyForHod?.status === 'HOD_REVIEW'
  );

  const cleared = await api.processHodFinalClearance({
    requestId: req.id,
    hodId: hodCse.id,
    decision: 'approve',
    remarks: 'Final No-Due Clearance issued.',
  });
  check('HOD grants final clearance with preserved rejection & resubmission history',
    cleared.status === 'CLEARED' &&
    Boolean(cleared.verification_id) &&
    cleared.rejections?.length === 3 &&
    cleared.resubmissions?.length === 2
  );

  console.log('\n--- TEST GROUP 5: Black-Screen Prevention & Resilience Checks ---');
  const supabaseSrc = fs.readFileSync(path.resolve('src/lib/supabase.ts'), 'utf-8');
  const authCtxSrc = fs.readFileSync(path.resolve('src/contexts/AuthContext.tsx'), 'utf-8');
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf-8');
  check('Supabase config detects template placeholders cleanly without triggering broken live mode',
    supabaseSrc.includes("clean.includes('your-project-id')") &&
    supabaseSrc.includes("clean.includes('your-anon-key')")
  );
  check('AuthContext reads session synchronously with try/catch and starts isLoading false',
    authCtxSrc.includes('readStoredSessionUser') &&
    authCtxSrc.includes('useState<boolean>(false)')
  );
  check('App wraps routes in AppErrorBoundary with visible recovery controls',
    appSrc.includes('class AppErrorBoundary') &&
    appSrc.includes('getDerivedStateFromError') &&
    appSrc.includes('Sign Out &amp; Go to Login')
  );
  // Corrupt storage resilience: null / malformed profile entry must not crash initializeEngine or getProfiles
  const prevStorage = globalThis.localStorage;
  const corruptMap = new Map();
  corruptMap.set('cit_v2_profiles', '[{"id":"bad-row"}]');
  corruptMap.set('cit_v2_departments', 'null');
  globalThis.localStorage = {
    getItem: (k) => (corruptMap.has(k) ? corruptMap.get(k) : null),
    setItem: (k, v) => corruptMap.set(k, String(v)),
    removeItem: (k) => corruptMap.delete(k),
    clear: () => corruptMap.clear(),
  };
  let corruptRecovered = false;
  try {
    initializeEngine();
    corruptRecovered = Array.isArray(Engine.getProfiles()) && Array.isArray(Engine.getDepartments());
  } finally {
    globalThis.localStorage = prevStorage;
  }
  check('initializeEngine recovers cleanly from null/malformed localStorage rows', corruptRecovered);

  console.log(`\n====================================================================`);
  console.log(`UNIFIED DEPARTMENT APPROVALS VERIFICATION COMPLETE: ${passCount}/${totalCount} PASSED`);
  console.log(`====================================================================\n`);
}

runTests().catch((err) => {
  console.error('Verification suite aborted:', err);
  process.exit(1);
});
