// ==============================================================================
// VERIFICATION SUITE: AUTOMATIC DEPARTMENT ROUTING AFTER FACULTY APPROVAL
// Tests scenarios 1-7 + central Library & Accounts + department-scoped Lab +
// SQL & UI invariants + duplicate prevention across refreshes/retries.
// ==============================================================================

import fs from 'fs';
import path from 'path';
import { Engine, initializeEngine } from '../src/services/store.ts';
import { api } from '../src/services/api.ts';

console.log('====================================================================');
console.log('VERIFICATION SUITE: AUTOMATIC DEPARTMENT ROUTING AFTER FACULTY');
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
  initializeEngine();

  console.log('--- TEST GROUP 1: SQL, Registration UI & Central Unit Enforcement ---');
  const sqlMig = fs.readFileSync(
    path.resolve('supabase/migrations/20261215000003_automatic_department_routing.sql'),
    'utf-8'
  );
  const loginSrc = fs.readFileSync(path.resolve('src/pages/Login.tsx'), 'utf-8');
  const adminSrc = fs.readFileSync(path.resolve('src/pages/AdminDashboard.tsx'), 'utf-8');
  const newReqSrc = fs.readFileSync(path.resolve('src/pages/NewRequest.tsx'), 'utf-8');

  check('SQL migration creates route_request_to_departments & auto_complete_faculty_and_route_departments trigger',
    sqlMig.includes('CREATE OR REPLACE FUNCTION public.route_request_to_departments') &&
    sqlMig.includes('CREATE OR REPLACE FUNCTION public.auto_complete_faculty_and_route_departments') &&
    sqlMig.includes('ON CONFLICT (request_id, authority) DO NOTHING') &&
    sqlMig.includes('trg_enforce_central_unit_for_central_staff') &&
    sqlMig.includes('guard_clearance_item_pre_routing')
  );

  check('UI enforces Central Library / Central Accounts units & students never select Library/Accounts staff',
    loginSrc.includes('Central Library (One Institutional Unit)') &&
    loginSrc.includes('Central Accounts (One Institutional Unit)') &&
    adminSrc.includes('Central Library (Single Institutional Queue Across All Departments)') &&
    adminSrc.includes('Central Accounts (Single Institutional Queue Across All Departments)') &&
    !newReqSrc.includes('library_staff') &&
    !newReqSrc.includes('accounts_staff')
  );

  console.log('\n--- TEST GROUP 2: Setup Central Staff, Multi-Department Labs & 3 Subject Teachers ---');
  const admin = Engine.getProfiles().find((p) => p.role === 'admin' && p.is_active) ||
    Engine.bootstrapInitialAdmin('admin@gmail.com', 'AdminPass@2026');
  const cseDept = Engine.getDepartments().find((d) => d.code === 'CSE') ||
    Engine.addDepartment('CSE', 'Computer Science and Engineering', admin.id);
  const eceDept = Engine.getDepartments().find((d) => d.code === 'ECE') ||
    Engine.addDepartment('ECE', 'Electronics and Communication Engineering', admin.id);

  Engine.updateAttendanceThreshold(85, admin.id);

  // Register/provision multiple central Library & Accounts officers (even if branch ID passed!)
  const libStaff1 = Engine.registerStaff({
    fullName: 'Smt. Kavitha Central Library',
    staffId: 'CIT-LIB-AR01',
    email: 'lib1.autoroute@cauvery.edu.in',
    password: 'LibAutoPass@2026',
    confirmPassword: 'LibAutoPass@2026',
    requestedRole: 'library_staff',
    departmentId: cseDept.id, // must normalize to Central Library, NOT CSE!
    designation: 'Chief Librarian',
  });
  await api.verifyStaffRole({ staffId: libStaff1.id, adminId: admin.id, approvedRole: 'library_staff' });
  const libStaff2 = Engine.provisionStaff(
    { fullName: 'Sri Mahesh Central Library', email: 'lib2.autoroute@cauvery.edu.in', role: 'library_staff', password: 'LibAutoPass@2026' },
    admin.id
  );

  const accStaff1 = Engine.registerStaff({
    fullName: 'Sri Rajesh Central Accounts',
    staffId: 'CIT-ACC-AR01',
    email: 'acc1.autoroute@cauvery.edu.in',
    password: 'AccAutoPass@2026',
    confirmPassword: 'AccAutoPass@2026',
    requestedRole: 'accounts_staff',
    departmentId: eceDept.id, // must normalize to Central Accounts, NOT ECE!
    designation: 'Finance Officer',
  });
  await api.verifyStaffRole({ staffId: accStaff1.id, adminId: admin.id, approvedRole: 'accounts_staff' });
  const accStaff2 = Engine.provisionStaff(
    { fullName: 'Smt. Deepa Central Accounts', email: 'acc2.autoroute@cauvery.edu.in', role: 'accounts_staff', password: 'AccAutoPass@2026' },
    admin.id
  );

  check('All Library & Accounts staff map cleanly to SINGLE central institutional units',
    Engine.getProfileById(libStaff1.id)?.department === 'Central Library' &&
    libStaff2.department === 'Central Library' &&
    Engine.getProfileById(accStaff1.id)?.department === 'Central Accounts' &&
    accStaff2.department === 'Central Accounts'
  );

  const labStaffCse = Engine.provisionStaff(
    { fullName: 'CSE Lab Officer AR', email: 'lab.cse.ar@cauvery.edu.in', role: 'lab_staff', departmentId: cseDept.id, password: 'LabAutoPass@2026' },
    admin.id
  );
  const labStaffEce = Engine.provisionStaff(
    { fullName: 'ECE Lab Officer AR', email: 'lab.ece.ar@cauvery.edu.in', role: 'lab_staff', departmentId: eceDept.id, password: 'LabAutoPass@2026' },
    admin.id
  );
  const hodCse = Engine.provisionStaff(
    { fullName: 'Dr. HOD CSE AR', email: 'hod.cse.ar@cauvery.edu.in', role: 'hod', departmentId: cseDept.id, password: 'HodAutoPass@2026' },
    admin.id
  );
  const hodEce = Engine.provisionStaff(
    { fullName: 'Dr. HOD ECE AR', email: 'hod.ece.ar@cauvery.edu.in', role: 'hod', departmentId: eceDept.id, password: 'HodAutoPass@2026' },
    admin.id
  );

  const sub1Catalog = Engine.createSubject({
    code: '21CSAR1',
    name: 'Distributed Computing',
    departmentId: cseDept.id,
    departmentName: cseDept.name,
    semester: 5,
    academicYear: '2026-2027',
    adminId: admin.id,
  });
  const sub2Catalog = Engine.createSubject({
    code: '21CSAR2',
    name: 'Cloud Architecture',
    departmentId: cseDept.id,
    departmentName: cseDept.name,
    semester: 5,
    academicYear: '2026-2027',
    adminId: admin.id,
  });
  const sub3Catalog = Engine.createSubject({
    code: '21CSAR3',
    name: 'Information Retrieval',
    departmentId: cseDept.id,
    departmentName: cseDept.name,
    semester: 5,
    academicYear: '2026-2027',
    adminId: admin.id,
  });

  const teacher1 = Engine.provisionStaff({
    fullName: 'Teacher 1 AR',
    email: 't1.ar@cauvery.edu.in',
    role: 'faculty',
    departmentId: cseDept.id,
    password: 'FacAutoPass@2026',
    subjectAssignments: [{ subject_id: sub1Catalog.id, subject_code: sub1Catalog.code, subject_name: sub1Catalog.name, semester: 5, academic_year: '2026-2027' }],
  }, admin.id);
  const teacher2 = Engine.provisionStaff({
    fullName: 'Teacher 2 AR',
    email: 't2.ar@cauvery.edu.in',
    role: 'faculty',
    departmentId: cseDept.id,
    password: 'FacAutoPass@2026',
    subjectAssignments: [{ subject_id: sub2Catalog.id, subject_code: sub2Catalog.code, subject_name: sub2Catalog.name, semester: 5, academic_year: '2026-2027' }],
  }, admin.id);
  const teacher3 = Engine.provisionStaff({
    fullName: 'Teacher 3 AR',
    email: 't3.ar@cauvery.edu.in',
    role: 'faculty',
    departmentId: cseDept.id,
    password: 'FacAutoPass@2026',
    subjectAssignments: [{ subject_id: sub3Catalog.id, subject_code: sub3Catalog.code, subject_name: sub3Catalog.name, semester: 5, academic_year: '2026-2027' }],
  }, admin.id);

  // Also setup ECE teacher + ECE student to verify Central Library & Central Accounts accept ALL branches!
  const eceSubCatalog = Engine.createSubject({
    code: '21ECAR1',
    name: 'VLSI Testing',
    departmentId: eceDept.id,
    departmentName: eceDept.name,
    semester: 5,
    academicYear: '2026-2027',
    adminId: admin.id,
  });
  const eceTeacher = Engine.provisionStaff({
    fullName: 'ECE Teacher AR',
    email: 'ecet.ar@cauvery.edu.in',
    role: 'faculty',
    departmentId: eceDept.id,
    password: 'FacAutoPass@2026',
    subjectAssignments: [{ subject_id: eceSubCatalog.id, subject_code: eceSubCatalog.code, subject_name: eceSubCatalog.name, semester: 5, academic_year: '2026-2027' }],
  }, admin.id);

  const studentCse = Engine.registerStudent({
    fullName: 'Rohan AutoRoute CSE',
    email: 'rohan.ar.cse@cauvery.edu.in',
    studentId: '1CG23CS770',
    departmentId: cseDept.id,
    semester: 5,
    academicYear: '2026-2027',
    password: 'StuAutoPass@2026',
  });

  const cseReq = await api.createNoDueRequest({
    studentId: studentCse.id,
    department: cseDept.name,
    academicYear: '2026-2027',
    semester: 5,
    notes: 'Testing progressive multi-teacher routing',
    subjectAssignments: [
      { subject_id: sub1Catalog.id, subject_name: sub1Catalog.name, faculty_id: teacher1.id },
      { subject_id: sub2Catalog.id, subject_name: sub2Catalog.name, faculty_id: teacher2.id },
      { subject_id: sub3Catalog.id, subject_name: sub3Catalog.name, faculty_id: teacher3.id },
    ],
  });

  const subs = Engine.getSubjectAttendanceForStudent(studentCse.id, cseReq.id);
  const sr1 = subs.find((s) => s.faculty_id === teacher1.id);
  const sr2 = subs.find((s) => s.faculty_id === teacher2.id);
  const sr3 = subs.find((s) => s.faculty_id === teacher3.id);

  check('On submission BEFORE faculty approvals: ZERO department clearance items created & all department queues empty',
    (cseReq.clearance_items || []).length === 0 &&
    !(await api.getLibraryClearanceData(libStaff1.id)).items.some((i) => i.request_id === cseReq.id) &&
    !(await api.getAccountsClearanceData(accStaff1.id)).items.some((i) => i.request_id === cseReq.id) &&
    !(await api.getLabClearanceData(labStaffCse.id)).items.some((i) => i.request_id === cseReq.id)
  );

  await expectThrows('Direct manual call to routeRequestToDepartments blocked while faculty pending', async () => {
    await api.routeRequestToDepartments(cseReq.id, teacher1.id);
  });

  console.log('\n--- TEST GROUP 3: Progressive Approvals (T1 -> T2 -> T3 Rejection -> T3 Final Approve) ---');
  // 1. First teacher approves -> NO department routing yet!
  await api.recordSubjectAttendance({ subjectRecordId: sr1.id, classesHeld: 40, classesAttended: 36, facultyId: teacher1.id });
  const afterT1 = await api.approveSubjectAttendance(sr1.id, teacher1.id);
  check('Scenario 1: First teacher approves -> No department routing yet',
    afterT1.subjectRecord.approval_status === 'APPROVED' &&
    afterT1.request.faculty_status === 'PENDING' &&
    afterT1.request.status === 'PENDING_FACULTY_REVIEW' &&
    (afterT1.request.clearance_items || []).length === 0 &&
    !(await api.getLibraryClearanceData(libStaff1.id)).items.some((i) => i.request_id === cseReq.id)
  );

  // 2. Second teacher approves while T3 pending -> NO department routing yet!
  await api.recordSubjectAttendance({ subjectRecordId: sr2.id, classesHeld: 40, classesAttended: 36, facultyId: teacher2.id });
  const afterT2 = await api.approveSubjectAttendance(sr2.id, teacher2.id);
  check('Scenario 2: Second teacher approves while T3 remains pending -> No department routing yet',
    afterT2.subjectRecord.approval_status === 'APPROVED' &&
    afterT2.request.faculty_status === 'PENDING' &&
    (afterT2.request.clearance_items || []).length === 0 &&
    !(await api.getAccountsClearanceData(accStaff1.id)).items.some((i) => i.request_id === cseReq.id) &&
    !(await api.getLabClearanceData(labStaffCse.id)).items.some((i) => i.request_id === cseReq.id)
  );

  // Check rejection gating: T3 rejects -> still NO routing even after resubmit until explicit T3 approve!
  await api.recordSubjectAttendance({ subjectRecordId: sr3.id, classesHeld: 40, classesAttended: 37, facultyId: teacher3.id });
  const afterT3Rej = await api.rejectSubjectAttendance(sr3.id, teacher3.id, undefined, 'no_assignment');
  check('When T3 rejects -> No department routing triggered & T1/T2 remain APPROVED',
    afterT3Rej.request.faculty_status === 'PENDING' &&
    (afterT3Rej.request.clearance_items || []).length === 0 &&
    Engine.getSubjectAttendanceForStudent(studentCse.id, cseReq.id).filter((s) => s.approval_status === 'APPROVED').length === 2
  );
  await api.resubmitRequest(cseReq.id, studentCse.id, 'Submitted final Information Retrieval assignment');

  // 3. Final required teacher approves -> AUTOMATIC department routing triggers immediately!
  const afterT3Final = await api.approveSubjectAttendance(sr3.id, teacher3.id);
  check('Scenario 3: Final required teacher approves -> Automatically completes Academic Stage & creates Library, Accounts, Lab items',
    afterT3Final.subjectRecord.approval_status === 'APPROVED' &&
    afterT3Final.request.faculty_status === 'APPROVED' &&
    afterT3Final.request.faculty_auto_routed === true &&
    Boolean(afterT3Final.request.departments_routed_at) &&
    afterT3Final.request.status === 'IN_REVIEW' &&
    (afterT3Final.request.clearance_items || []).length === 3 &&
    afterT3Final.request.clearance_items.some((i) => i.authority === 'library' && i.status === 'PENDING' && i.department_name === 'Central Library') &&
    afterT3Final.request.clearance_items.some((i) => i.authority === 'accounts' && i.status === 'PENDING' && i.department_name === 'Central Accounts') &&
    afterT3Final.request.clearance_items.some((i) => i.authority === 'lab' && i.status === 'PENDING' && i.department_id === cseDept.id) &&
    Engine.getAuditLogs(cseReq.id).some((l) => l.action === 'AUTO_ROUTE_DEPARTMENTS')
  );

  console.log('\n--- TEST GROUP 4: Central Library/Accounts Visibility Across Branches & Lab Isolation ---');
  // Submit & auto-route an ECE request too, proving Central Library & Accounts serve BOTH CSE & ECE while Labs stay isolated!
  const studentEce = Engine.registerStudent({
    fullName: 'Meenakshi AutoRoute ECE',
    email: 'meenakshi.ar.ece@cauvery.edu.in',
    studentId: '1CG23EC771',
    departmentId: eceDept.id,
    semester: 5,
    academicYear: '2026-2027',
    password: 'StuAutoPass@2026',
  });
  const eceReq = await api.createNoDueRequest({
    studentId: studentEce.id,
    department: eceDept.name,
    academicYear: '2026-2027',
    semester: 5,
    subjectAssignments: [{ subject_id: eceSubCatalog.id, subject_name: eceSubCatalog.name, faculty_id: eceTeacher.id }],
  });
  const eceSubRec = Engine.getSubjectAttendanceForStudent(studentEce.id, eceReq.id)[0];
  await api.recordSubjectAttendance({ subjectRecordId: eceSubRec.id, classesHeld: 40, classesAttended: 38, facultyId: eceTeacher.id });
  await api.approveSubjectAttendance(eceSubRec.id, eceTeacher.id);

  const libDash1 = await api.getLibraryClearanceData(libStaff1.id);
  const libDash2 = await api.getLibraryClearanceData(libStaff2.id);
  const accDash1 = await api.getAccountsClearanceData(accStaff1.id);
  const accDash2 = await api.getAccountsClearanceData(accStaff2.id);
  const labDashCse = await api.getLabClearanceData(labStaffCse.id);
  const labDashEce = await api.getLabClearanceData(labStaffEce.id);

  check('Scenario 4: ALL eligible Central Library & Central Accounts staff receive BOTH CSE and ECE requests in single queues',
    libDash1.pendingItems.some((i) => i.request_id === cseReq.id) &&
    libDash1.pendingItems.some((i) => i.request_id === eceReq.id) &&
    libDash2.pendingItems.some((i) => i.request_id === cseReq.id) &&
    accDash1.pendingItems.some((i) => i.request_id === cseReq.id) &&
    accDash1.pendingItems.some((i) => i.request_id === eceReq.id) &&
    accDash2.pendingItems.some((i) => i.request_id === cseReq.id)
  );

  check('Scenario 5: CSE Lab receives ONLY CSE request & ECE Lab receives ONLY ECE request (strict isolation)',
    labDashCse.pendingItems.some((i) => i.request_id === cseReq.id) &&
    !labDashCse.items.some((i) => i.request_id === eceReq.id) &&
    labDashEce.pendingItems.some((i) => i.request_id === eceReq.id) &&
    !labDashEce.items.some((i) => i.request_id === cseReq.id)
  );

  console.log('\n--- TEST GROUP 5: Duplicate Prevention & Independent Parallel Approvals Through HOD ---');
  // Repeat routing calls simulate refresh / double trigger -> ZERO duplicates
  await api.routeRequestToDepartments(cseReq.id, teacher3.id);
  await api.routeRequestToDepartments(cseReq.id, teacher1.id);
  const allItemsCse = Engine.getClearanceItems().filter((i) => i.request_id === cseReq.id);
  check('Scenario 7: Repeated routing calls create ZERO duplicate Library, Accounts, or Lab tasks',
    allItemsCse.length === 3 &&
    allItemsCse.filter((i) => i.authority === 'library').length === 1 &&
    allItemsCse.filter((i) => i.authority === 'accounts').length === 1 &&
    allItemsCse.filter((i) => i.authority === 'lab').length === 1
  );

  await expectThrows('Duplicate manual Faculty approval blocked after auto-completion', async () => {
    await api.verifyFacultyApproval(cseReq.id, teacher1.id, 'Duplicate check');
  });

  const libItem = allItemsCse.find((i) => i.authority === 'library');
  const accItem = allItemsCse.find((i) => i.authority === 'accounts');
  const labItem = allItemsCse.find((i) => i.authority === 'lab');

  // Cross-department Lab block
  await expectThrows('ECE Lab staff blocked from deciding CSE Lab task', async () => {
    await api.processLabDecision({ itemId: labItem.id, reviewerId: labStaffEce.id, decision: 'approve', remarks: 'Cross-dept' });
  });

  // Independent parallel decisions: Library approves, Lab rejects & student resubmits without touching Library, Accounts approves
  await api.processLibraryDecision({ itemId: libItem.id, reviewerId: libStaff1.id, decision: 'approve', remarks: 'Books clear' });
  await api.processLabDecision({ itemId: labItem.id, reviewerId: labStaffCse.id, decision: 'reject', remarks: '', rejectionCategory: 'incomplete_lab_record' });

  const midCse = Engine.getRequestById(cseReq.id);
  check('Scenario 6a: Library APPROVED while Lab REJECTED & Accounts still PENDING independently',
    midCse.library_status === 'APPROVED' &&
    midCse.lab_status === 'REJECTED' &&
    midCse.accounts_status === 'PENDING'
  );

  await api.resubmitRequest(cseReq.id, studentCse.id, 'Submitted lab record notebook');
  await api.processLabDecision({ itemId: labItem.id, reviewerId: labStaffCse.id, decision: 'approve', remarks: 'Lab record verified' });
  await expectThrows('HOD still blocked while Central Accounts remains PENDING', async () => {
    await api.processHodFinalClearance({ requestId: cseReq.id, hodId: hodCse.id, decision: 'approve', remarks: 'Too early' });
  });

  // Accounts officer 2 approves (any eligible central accounts officer can process)
  await api.processAccountsDecision({ itemId: accItem.id, reviewerId: accStaff2.id, decision: 'approve', remarks: 'Tuition settled' });

  const readyForHod = Engine.getRequestById(cseReq.id);
  check('Scenario 6b: All 3 departments + Faculty complete -> advances to HOD_REVIEW',
    readyForHod.status === 'HOD_REVIEW' &&
    readyForHod.faculty_status === 'APPROVED' &&
    readyForHod.library_status === 'APPROVED' &&
    readyForHod.accounts_status === 'APPROVED' &&
    readyForHod.lab_status === 'APPROVED'
  );

  // Wrong HOD (ECE) blocked from CSE student!
  await expectThrows('ECE HOD blocked from finalizing CSE request', async () => {
    await api.processHodFinalClearance({ requestId: cseReq.id, hodId: hodEce.id, decision: 'approve', remarks: 'Wrong HOD' });
  });

  const cleared = await api.processHodFinalClearance({
    requestId: cseReq.id,
    hodId: hodCse.id,
    decision: 'approve',
    remarks: 'All stages complete.',
  });
  check('HOD completes final clearance and issues Verification ID cleanly',
    cleared.status === 'CLEARED' &&
    Boolean(cleared.verification_id?.startsWith('CIT-VTU-2026-')) &&
    cleared.hall_ticket_eligibility === 'ELIGIBLE'
  );

  console.log(`\n====================================================================`);
  console.log(`AUTOMATIC DEPARTMENT ROUTING VERIFICATION COMPLETE: ${passCount}/${totalCount} PASSED`);
  console.log(`====================================================================\n`);
}

runTests().catch((err) => {
  console.error('Verification suite aborted:', err);
  process.exit(1);
});
