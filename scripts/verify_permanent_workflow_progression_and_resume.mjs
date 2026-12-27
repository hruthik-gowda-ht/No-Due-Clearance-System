// ==============================================================================
// VERIFICATION SUITE: Permanent Automatic Workflow Progression & Resume
// Covers ALL 15 Scenarios + Stale Screenshot Request Recovery & Multi-Request Isolation
// ==============================================================================

const memBacking = new Map();
globalThis.localStorage = {
  getItem: (k) => (memBacking.has(k) ? memBacking.get(k) : null),
  setItem: (k, v) => memBacking.set(k, String(v)),
  removeItem: (k) => memBacking.delete(k),
  clear: () => memBacking.clear(),
  key: (i) => Array.from(memBacking.keys())[i] || null,
  get length() {
    return memBacking.size;
  },
};

import { api } from '../src/services/api.ts';
import { Engine, STORAGE_KEYS } from '../src/services/store.ts';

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

function snapshotStorage() {
  const out = {};
  for (const [k, v] of memBacking.entries()) out[k] = v;
  return JSON.stringify(out);
}

function restoreStorageAfterSimulatedRestart(serialized) {
  memBacking.clear();
  const parsed = JSON.parse(serialized);
  for (const [k, v] of Object.entries(parsed)) {
    memBacking.set(k, String(v));
  }
}

const VALID_PW = 'ClearCampus@2026!';
const QR_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

async function run() {
  console.log('=== VERIFY PERMANENT WORKFLOW PROGRESSION & AUTOMATIC RESUME ===\n');

  const admin = Engine.getProfiles().find((p) => p.role === 'admin');
  const depts = Engine.getDepartments();
  const cse = depts.find((d) => d.code === 'CSE') || Engine.addDepartment('CSE', 'Computer Science & Engineering', admin.id);

  await api.updateAttendanceThreshold(85, admin.id);

  const hodCse = await api.provisionStaff({ fullName: 'HOD CSE Perm', email: 'hod.cse.perm@cit.edu.in', role: 'hod', departmentId: cse.id, password: VALID_PW }, admin.id);
  const libStaff = await api.provisionStaff({ fullName: 'Lib Perm', email: 'lib.perm@cit.edu.in', role: 'library_staff', departmentId: cse.id, password: VALID_PW }, admin.id);
  const accStaff = await api.provisionStaff({ fullName: 'Acc Perm', email: 'acc.perm@cit.edu.in', role: 'accounts_staff', departmentId: cse.id, password: VALID_PW }, admin.id);
  const labStaff = await api.provisionStaff({ fullName: 'Lab Perm', email: 'lab.perm@cit.edu.in', role: 'lab_staff', departmentId: cse.id, password: VALID_PW }, admin.id);

  await api.savePaymentQr({
    authority: 'department',
    department_id: cse.id,
    department_name: cse.name,
    title: 'CSE Shortage Desk Perm',
    upi_id: 'cit.cse.perm@upi',
    qr_image_url: QR_PNG,
    instructions: 'Scan & upload UTR',
    is_active: true,
  }, hodCse.id);

  const t1 = await api.provisionStaff({ fullName: 'Prof. Perm 1', email: 't1.perm@cit.edu.in', role: 'faculty', departmentId: cse.id, password: VALID_PW }, admin.id);
  const t2 = await api.provisionStaff({ fullName: 'Prof. Perm 2', email: 't2.perm@cit.edu.in', role: 'faculty', departmentId: cse.id, password: VALID_PW }, admin.id);

  const subCn = Engine.createSubject({ code: 'PM501', name: 'Computer Networks Perm', departmentId: cse.id, departmentName: cse.name, semester: 5, academicYear: '2026-2027' });
  const subSe = Engine.createSubject({ code: 'PM502', name: 'Software Engg Perm', departmentId: cse.id, departmentName: cse.name, semester: 5, academicYear: '2026-2027' });
  const subLegacy = Engine.createSubject({ code: 'PM301', name: 'Old Sem3 Subject', departmentId: cse.id, departmentName: cse.name, semester: 3, academicYear: '2025-2026' });

  await api.assignTeacherSubject({ facultyId: t1.id, departmentId: cse.id, subjectName: subCn.name, subjectCode: subCn.code, semester: 5, academicYear: '2026-2027', adminId: admin.id });
  await api.assignTeacherSubject({ facultyId: t2.id, departmentId: cse.id, subjectName: subSe.name, subjectCode: subSe.code, semester: 5, academicYear: '2026-2027', adminId: admin.id });
  await api.assignTeacherSubject({ facultyId: t1.id, departmentId: cse.id, subjectName: subLegacy.name, subjectCode: subLegacy.code, semester: 3, academicYear: '2025-2026', adminId: admin.id });

  // ----------------------------------------------------------------------------
  // SCENARIOS 1, 2, 3, 7-14 + MULTI-REQUEST STUDENT ISOLATION:
  // Create a student who ALREADY had an earlier unapproved Sem 3 request!
  // Previously getSubjectAttendanceForStudent(stu.id, req2.id) leaked req1's unapproved subjects!
  // ----------------------------------------------------------------------------
  const stuMain = await api.registerStudent({
    fullName: 'Student Resume Main',
    studentId: '1CR24CS501',
    departmentId: cse.id,
    semester: 5,
    academicYear: '2026-2027',
    password: VALID_PW,
  });

  // Older unapproved request for same student (must NEVER block Sem 5 request!)
  await api.createNoDueRequest({
    studentId: stuMain.id,
    academicYear: '2025-2026',
    semester: 3,
    subjectAssignments: [{ subject_id: subLegacy.id, subject_name: subLegacy.name, faculty_id: t1.id }],
  });

  const reqMain = await api.createNoDueRequest({
    studentId: stuMain.id,
    academicYear: '2026-2027',
    semester: 5,
    subjectAssignments: [
      { subject_id: subCn.id, subject_name: subCn.name, faculty_id: t1.id },
      { subject_id: subSe.id, subject_name: subSe.name, faculty_id: t2.id },
    ],
  });

  const reqMainSubs = await api.getSubjectAttendanceForStudent(stuMain.id, reqMain.id);
  check('Multi-request isolation: getSubjectAttendanceForStudent(stu, reqMain.id) returns ONLY 2 subjects of reqMain', reqMainSubs.length === 2);

  const recCn = reqMainSubs.find((s) => s.subject_id === subCn.id);
  const recSe = reqMainSubs.find((s) => s.subject_id === subSe.id);

  // Test 1 + Test 3: T1 approves with 76% attendance (< 85%); Faculty must stay pending until T2 decides!
  await api.recordSubjectAttendance({ subjectRecordId: recCn.id, classesHeld: 50, classesAttended: 38, facultyId: t1.id }); // 76%
  const afterT1 = await api.approveSubjectAttendance(recCn.id, t1.id, 'Approved below 85% authoritatively');
  check(
    'Tests 1 & 3: Below-85% teacher approval sets APPROVED without payment, while Faculty stays PENDING awaiting T2',
    afterT1.subjectRecord.approval_status === 'APPROVED' &&
      !afterT1.request.attendance_shortage_payment_required &&
      afterT1.request.faculty_status === 'PENDING' &&
      afterT1.request.status === 'PENDING_FACULTY_REVIEW'
  );

  // Test 2: T2 approves at 90% -> ALL 2/2 teachers approved -> Faculty COMPLETED & Library/Accounts/Lab active simultaneously!
  await api.recordSubjectAttendance({ subjectRecordId: recSe.id, classesHeld: 50, classesAttended: 45, facultyId: t2.id });
  const afterT2 = await api.approveSubjectAttendance(recSe.id, t2.id, 'Approved SE 90%');
  check(
    'Test 2: Final teacher approval completes Faculty (COMPLETED) and activates Library, Accounts, Lab simultaneously',
    afterT2.request.faculty_status === 'APPROVED' &&
      afterT2.request.faculty_stage_state === 'COMPLETED' &&
      afterT2.request.status === 'IN_REVIEW' &&
      afterT2.request.clearance_items?.length === 3 &&
      afterT2.request.clearance_items.every((c) => c.status === 'PENDING')
  );

  // Test 12 & 13 (Stage 2 boot/refresh resume): Simulate close & reopen at Stage 2!
  const snapAfterFac = snapshotStorage();
  restoreStorageAfterSimulatedRestart(snapAfterFac);
  const resumedStage2 = (await api.getRequestsForStudent(stuMain.id)).find((r) => r.id === reqMain.id);
  check(
    'Tests 12 & 13 (Stage 2 Resume): Refresh/restart resumes at active Library/Accounts/Lab with 2/2 teachers still APPROVED',
    resumedStage2?.faculty_status === 'APPROVED' &&
      resumedStage2?.status === 'IN_REVIEW' &&
      resumedStage2?.clearance_items?.length === 3
  );

  // Test 14: Re-running reconcile / routeRequestToDepartments produces zero duplicate tasks!
  Engine.reconcileAndProgressWorkflow(reqMain.id, admin.id);
  await api.routeRequestToDepartments(reqMain.id, admin.id);
  const itemsAfterDup = Engine.getClearanceItems().filter((i) => i.request_id === reqMain.id);
  check('Test 14a: Repeated reconciliation/routing creates zero duplicate Library/Accounts/Lab tasks', itemsAfterDup.length === 3);

  // Tests 7, 8, 9 & Mid-Stage Resume: Library & Lab approve, Accounts remains PENDING -> simulate close & reopen!
  const libItem = itemsAfterDup.find((i) => i.authority === 'library');
  const accItem = itemsAfterDup.find((i) => i.authority === 'accounts');
  const labItem = itemsAfterDup.find((i) => i.authority === 'lab');

  await api.processLibraryDecision({ itemId: libItem.id, reviewerId: libStaff.id, decision: 'approve', remarks: 'Books returned' });
  await api.processLabDecision({ itemId: labItem.id, reviewerId: labStaff.id, decision: 'approve', remarks: 'Lab apparatus cleared' });

  restoreStorageAfterSimulatedRestart(snapshotStorage());
  const resumedMidDept = (await api.getRequestsForStudent(stuMain.id)).find((r) => r.id === reqMain.id);
  check(
    'Tests 7/9/12/13: After restart with Library & Lab approved and Accounts pending, Library/Lab stay APPROVED & Accounts stays PENDING',
    resumedMidDept?.library_status === 'APPROVED' &&
      resumedMidDept?.lab_status === 'APPROVED' &&
      resumedMidDept?.accounts_status === 'PENDING' &&
      resumedMidDept?.status === 'IN_REVIEW' &&
      resumedMidDept?.hod_status === 'PENDING'
  );

  // Test 8 & 10: Accounts approves -> HOD unlocks automatically!
  await api.processAccountsDecision({ itemId: accItem.id, reviewerId: accStaff.id, decision: 'approve', remarks: 'Tuition balance 0' });
  restoreStorageAfterSimulatedRestart(snapshotStorage());
  const resumedHodReady = (await api.getRequestsForStudent(stuMain.id)).find((r) => r.id === reqMain.id);
  check(
    'Tests 8 & 10 + Resume: When all three approve, HOD review unlocks automatically & persists across restart',
    resumedHodReady?.accounts_status === 'APPROVED' &&
      resumedHodReady?.status === 'HOD_REVIEW'
  );

  // Test 11: HOD approves -> CLEARED + verification_id + ELIGIBLE!
  const hodCleared = await api.processHodFinalClearance({ requestId: reqMain.id, hodId: hodCse.id, decision: 'approve', remarks: 'Final seal' });
  restoreStorageAfterSimulatedRestart(snapshotStorage());
  const resumedFinal = (await api.getRequestsForStudent(stuMain.id)).find((r) => r.id === reqMain.id);
  check(
    'Test 11 + Test 14b: HOD approval sets CLEARED + unique verification_id + ELIGIBLE and persists without regenerating ID on resume',
    resumedFinal?.status === 'CLEARED' &&
      resumedFinal?.verification_id === hodCleared.verification_id &&
      resumedFinal?.hall_ticket_eligibility === 'ELIGIBLE'
  );

  // ----------------------------------------------------------------------------
  // SCENARIOS 4, 5, 6: Multiple rejections -> separate payments -> auto-complete
  // ----------------------------------------------------------------------------
  const stuRejs = await api.registerStudent({
    fullName: 'Student Rejs Resume',
    studentId: '1CR24CS502',
    departmentId: cse.id,
    semester: 5,
    academicYear: '2026-2027',
    password: VALID_PW,
  });
  const reqRejs = await api.createNoDueRequest({
    studentId: stuRejs.id,
    academicYear: '2026-2027',
    semester: 5,
    subjectAssignments: [
      { subject_id: subCn.id, subject_name: subCn.name, faculty_id: t1.id },
      { subject_id: subSe.id, subject_name: subSe.name, faculty_id: t2.id },
    ],
  });
  const rejSubs = await api.getSubjectAttendanceForStudent(stuRejs.id, reqRejs.id);
  const rCn = rejSubs.find((s) => s.subject_id === subCn.id);
  const rSe = rejSubs.find((s) => s.subject_id === subSe.id);

  await api.recordSubjectAttendance({ subjectRecordId: rCn.id, classesHeld: 50, classesAttended: 30, facultyId: t1.id });
  await api.recordSubjectAttendance({ subjectRecordId: rSe.id, classesHeld: 50, classesAttended: 31, facultyId: t2.id });

  await api.processSubjectTeacherDecision({ subjectRecordId: rCn.id, facultyId: t1.id, decision: 'REJECT', rejectionCategory: 'attendance_shortage' });
  const reqAfterR1 = Engine.getRequestById(reqRejs.id);
  check('Test 4: First rejection creates exactly 1 payment obligation', reqAfterR1?.rejection_payment_obligations?.length === 1);

  await api.processSubjectTeacherDecision({ subjectRecordId: rSe.id, facultyId: t2.id, decision: 'REJECT', rejectionCategory: 'attendance_shortage' });
  const reqAfterR2 = Engine.getRequestById(reqRejs.id);
  const obl1 = reqAfterR2?.rejection_payment_obligations?.find((o) => o.subject_record_id === rCn.id);
  const obl2 = reqAfterR2?.rejection_payment_obligations?.find((o) => o.subject_record_id === rSe.id);
  check('Test 5: Second rejection creates 2nd separate obligation', reqAfterR2?.rejection_payment_obligations?.length === 2);

  const p1 = await api.uploadPaymentScreenshot({ clearanceItemId: obl1.payment_target_id, requestId: reqRejs.id, rejectionId: obl1.id, subjectRecordId: rCn.id, studentId: stuRejs.id, screenshotUrl: QR_PNG, transactionReference: 'UTR/PERM/R1' });
  const p2 = await api.uploadPaymentScreenshot({ clearanceItemId: obl2.payment_target_id, requestId: reqRejs.id, rejectionId: obl2.id, subjectRecordId: rSe.id, studentId: stuRejs.id, screenshotUrl: QR_PNG, transactionReference: 'UTR/PERM/R2' });

  await api.reviewPaymentEvidence({ submissionId: p1.id, reviewerId: t1.id, confirm: true, remarks: 'OK 1' });
  await api.reviewPaymentEvidence({ submissionId: p2.id, reviewerId: t2.id, confirm: true, remarks: 'OK 2' });
  restoreStorageAfterSimulatedRestart(snapshotStorage());
  const reqRejsDone = (await api.getRequestsForStudent(stuRejs.id))[0];
  check(
    'Test 6: Once all rejection payments verified, Faculty completes & Library/Accounts/Lab activate cleanly across reload',
    reqRejsDone?.faculty_status === 'APPROVED' &&
      reqRejsDone?.status === 'IN_REVIEW' &&
      reqRejsDone?.clearance_items?.length === 3
  );

  // Duplicate verify rejected cleanly
  await expectError('Test 14c: Duplicate payment verify throws without creating extra tasks', () =>
    api.reviewPaymentEvidence({ submissionId: p2.id, reviewerId: t2.id, confirm: true, remarks: 'Dup' })
  );

  // ----------------------------------------------------------------------------
  // SCENARIO 15: EXISTING STALE REQUEST RECOVERY (Screenshot Exact Scenario)
  // Corrupt stored parent request back to stale faculty_status='PENDING',
  // status='PENDING_FACULTY_REVIEW', ZERO clearance_items while 2/2 subjects remain APPROVED!
  // Reading getRequestsForStudent() (like StudentDashboard load/refresh) must automatically
  // reconcile it to Faculty COMPLETED, IN_REVIEW, with all 3 department items ACTIVE!
  // ----------------------------------------------------------------------------
  const stuStale = await api.registerStudent({
    fullName: 'Student Stale Screenshot',
    studentId: '1CR24CS503',
    departmentId: cse.id,
    semester: 5,
    academicYear: '2026-2027',
    password: VALID_PW,
  });
  const reqStale = await api.createNoDueRequest({
    studentId: stuStale.id,
    academicYear: '2026-2027',
    semester: 5,
    subjectAssignments: [
      { subject_id: subCn.id, subject_name: subCn.name, faculty_id: t1.id },
      { subject_id: subSe.id, subject_name: subSe.name, faculty_id: t2.id },
    ],
  });

  // Directly simulate pre-fix stale DB state: 2/2 subjects APPROVED, parent request STALE PENDING, ZERO clearance items!
  const storedSubs = JSON.parse(memBacking.get(STORAGE_KEYS.SUBJECT_ATTENDANCE));
  storedSubs.forEach((s) => {
    if (s.request_id === reqStale.id) {
      s.classes_held = 50;
      s.classes_conducted = 50;
      s.classes_attended = 42;
      s.attendance_percentage = 84; // Below 85% too!
      s.status = 'ENTERED';
      s.approval_status = 'APPROVED';
      s.approved_by = s.faculty_id;
      s.approved_by_name = s.faculty_name;
      s.approved_at = new Date().toISOString();
      s.is_locked = true;
    }
  });
  memBacking.set(STORAGE_KEYS.SUBJECT_ATTENDANCE, JSON.stringify(storedSubs));

  const storedReqs = JSON.parse(memBacking.get(STORAGE_KEYS.REQUESTS));
  const staleIdx = storedReqs.findIndex((r) => r.id === reqStale.id);
  storedReqs[staleIdx].faculty_status = 'PENDING';
  storedReqs[staleIdx].faculty_stage_state = 'PENDING';
  storedReqs[staleIdx].status = 'PENDING_FACULTY_REVIEW';
  storedReqs[staleIdx].faculty_reviewed_at = undefined;
  storedReqs[staleIdx].departments_routed_at = undefined;
  memBacking.set(STORAGE_KEYS.REQUESTS, JSON.stringify(storedReqs));

  const storedItems = JSON.parse(memBacking.get(STORAGE_KEYS.CLEARANCE_ITEMS)).filter(
    (ci) => ci.request_id !== reqStale.id
  );
  memBacking.set(STORAGE_KEYS.CLEARANCE_ITEMS, JSON.stringify(storedItems));

  // Simulate student refreshing dashboard (getRequestsForStudent + getAcademicRecordForStudent):
  const loadedStaleReqs = await api.getRequestsForStudent(stuStale.id);
  const loadedStaleReq = loadedStaleReqs[0];
  const loadedAcad = await api.getAcademicRecordForStudent(stuStale.id, '2026-2027', 5, loadedStaleReq?.id);
  check(
    'Test 15: Stale existing request with 2/2 approved teachers automatically reconciles on dashboard load to Faculty APPROVED, IN_REVIEW & 3 active depts',
    loadedStaleReq?.id === reqStale.id &&
      loadedStaleReq?.faculty_status === 'APPROVED' &&
      loadedStaleReq?.faculty_stage_state === 'COMPLETED' &&
      loadedStaleReq?.status === 'IN_REVIEW' &&
      loadedStaleReq?.clearance_items?.length === 3 &&
      loadedStaleReq.clearance_items.some((i) => i.authority === 'library' && i.status === 'PENDING') &&
      loadedStaleReq.clearance_items.some((i) => i.authority === 'accounts' && i.status === 'PENDING') &&
      loadedStaleReq.clearance_items.some((i) => i.authority === 'lab' && i.status === 'PENDING') &&
      loadedAcad?.subject_entries?.length === 2 &&
      loadedAcad.subject_entries.every((s) => s.approval_status === 'APPROVED')
  );

  // Also test Library/Accounts/Lab staff queues immediately see the reconciled stale request!
  const libQueue = await api.getLibraryClearanceData(libStaff.id);
  const accQueue = await api.getAccountsClearanceData(accStaff.id);
  const labQueue = await api.getLabClearanceData(labStaff.id);
  check(
    'Reconciled request is immediately visible in Library, Accounts, and Lab staff dashboards',
    libQueue.items.some((i) => i.request_id === reqStale.id) &&
      accQueue.items.some((i) => i.request_id === reqStale.id) &&
      labQueue.items.some((i) => i.request_id === reqStale.id)
  );

  console.log(`\n=== SUMMARY: ${passed} Passed, ${failed} Failed ===`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Unhandled error:', err);
  process.exit(1);
});
