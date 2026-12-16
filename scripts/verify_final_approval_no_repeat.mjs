// ==============================================================================
// VERIFICATION TEST SUITE: PREVENT REPEATED APPROVAL OR REJECTION AFTER COMPLETION
// Covers all 7 requirement sections & all 9 explicit scenarios across:
//   - Faculty (subject-wise + overall Academic stage)
//   - Library
//   - Accounts
//   - Laboratory
// ==============================================================================

import fs from 'fs';
import path from 'path';
import { Engine, initializeEngine } from '../src/services/store.ts';
import { api } from '../src/services/api.ts';

console.log('====================================================================');
console.log('VERIFICATION SUITE: FINAL APPROVAL & NON-REPEATABLE DECISIONS');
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

  console.log('--- TEST GROUP 1: UI, Service & PostgreSQL Migration Parity Checks ---');
  const facultySrc = fs.readFileSync(path.resolve('src/pages/FacultyDashboard.tsx'), 'utf-8');
  const clearanceSrc = fs.readFileSync(path.resolve('src/pages/ClearanceDashboard.tsx'), 'utf-8');
  const sqlMigration = fs.readFileSync(
    path.resolve('supabase/migrations/20261215000001_final_approval_and_duplicate_guards.sql'),
    'utf-8'
  );

  check('FacultyDashboard separates Pending, Completed, and Rejected subject views cleanly',
    facultySrc.includes('Pending Subject Approval Tasks') &&
    facultySrc.includes('Completed Subject Approvals') &&
    facultySrc.includes('Rejected Subject Tasks (Awaiting Resubmission)') &&
    facultySrc.includes('My Subject Approval History')
  );
  check('FacultyDashboard removes Approve/Reject action buttons for completed and rejected items',
    facultySrc.includes("mode === 'completed' || isApproved") &&
    facultySrc.includes("mode === 'rejected' || isRejected") &&
    facultySrc.includes("myStatus !== 'APPROVED'") &&
    facultySrc.includes("req.faculty_status?.toUpperCase() === 'REJECTED' || myStatus === 'REJECTED'")
  );
  check('ClearanceDashboard separates Pending/Completed/Rejected sections, locks Rejected actions, and renders Approval History',
    clearanceSrc.includes('Pending Clearance Tasks') &&
    clearanceSrc.includes('Approved / Completed Clearances') &&
    clearanceSrc.includes('Rejected Clearances (Awaiting Resubmission / Payment)') &&
    clearanceSrc.includes('Staff Activity &amp; Approval History') &&
    clearanceSrc.includes("Rejected (Awaiting Resubmission)")
  );
  check('SQL migration enforces row locks (FOR UPDATE), unique cycle constraints, and immutable completed stages',
    sqlMigration.includes('FOR UPDATE') &&
    sqlMigration.includes('uq_teacher_decision_per_cycle') &&
    sqlMigration.includes('uq_clearance_decision_per_cycle') &&
    sqlMigration.includes('enforce_final_stage_status_immutability')
  );

  console.log('\n--- TEST GROUP 2: Setup Teachers (Madhushree Cs: AI + CN, Peer: DBMS), Dept Staff & Student ---');
  const admin = Engine.getProfiles().find((p) => p.role === 'admin' && p.is_active) ||
    Engine.bootstrapInitialAdmin('admin@gmail.com', 'AdminPass@2026');
  const cseDept = Engine.getDepartments().find((d) => d.code === 'CSE') ||
    Engine.addDepartment('CSE', 'Computer Science and Engineering', admin.id);

  Engine.updateAttendanceThreshold(85, admin.id);

  const madhushree = Engine.provisionStaff(
    {
      fullName: 'Madhushree Cs',
      email: 'madhushree.cse@cauvery.edu.in',
      role: 'faculty',
      departmentId: cseDept.id,
      designation: 'Assistant Professor',
      password: 'MadhuPass@2026',
      subjects: ['AI', 'CN'],
      semester: 6,
      academicYear: '2026-2027',
    },
    admin.id
  );
  const peerTeacher = Engine.provisionStaff(
    {
      fullName: 'Prof. Ramesh K',
      email: 'ramesh.dbms@cauvery.edu.in',
      role: 'faculty',
      departmentId: cseDept.id,
      designation: 'Associate Professor',
      password: 'RameshPass@2026',
      subjects: ['DBMS'],
      semester: 6,
      academicYear: '2026-2027',
    },
    admin.id
  );
  const libStaff = Engine.provisionStaff(
    { fullName: 'Library Officer', email: 'lib.nrep@cauvery.edu.in', role: 'library_staff', designation: 'Librarian', password: 'LibPass@2026' },
    admin.id
  );
  const accStaff = Engine.provisionStaff(
    { fullName: 'Accounts Officer', email: 'acc.nrep@cauvery.edu.in', role: 'accounts_staff', designation: 'Accountant', password: 'AccPass@2026' },
    admin.id
  );
  const labStaff = Engine.provisionStaff(
    { fullName: 'CSE Lab Officer', email: 'lab.nrep@cauvery.edu.in', role: 'lab_staff', departmentId: cseDept.id, designation: 'Lab Instructor', password: 'LabPass@2026' },
    admin.id
  );

  const student = Engine.registerStudent({
    fullName: 'Aarav NoRepeat Student',
    email: 'aarav.nrep@cauvery.edu.in',
    studentId: '1CG23CS401',
    departmentId: cseDept.id,
    semester: 6,
    academicYear: '2026-2027',
    password: 'StudentPass@2026',
  });

  const eligible = Engine.getSubjectsWithEligibleTeachers({
    departmentIdOrName: cseDept.id,
    semester: 6,
    academicYear: '2026-2027',
  });
  const aiSub = eligible.find((e) => e.subject.name === 'AI');
  const cnSub = eligible.find((e) => e.subject.name === 'CN');
  const dbmsSub = eligible.find((e) => e.subject.name === 'DBMS');

  const req = await api.createNoDueRequest({
    studentId: student.id,
    department: cseDept.name,
    academicYear: '2026-2027',
    semester: 6,
    notes: 'Testing AI, CN, DBMS finality',
    subjectAssignments: [
      { subject_id: aiSub.subject.id, subject_name: aiSub.subject.name, faculty_id: madhushree.id },
      { subject_id: cnSub.subject.id, subject_name: cnSub.subject.name, faculty_id: madhushree.id },
      { subject_id: dbmsSub.subject.id, subject_name: dbmsSub.subject.name, faculty_id: peerTeacher.id },
    ],
  });

  const subs = Engine.getSubjectAttendanceForStudent(student.id, req.id);
  const aiRec = subs.find((s) => s.subject_name === 'AI');
  const cnRec = subs.find((s) => s.subject_name === 'CN');
  const dbmsRec = subs.find((s) => s.subject_name === 'DBMS');

  console.log('\n--- TEST GROUP 3: Scenarios 1, 2, 3, 4 & 8 — Faculty Subject-Wise Finality ---');
  // Scenario 1: Faculty approves AI -> AI becomes Completed
  await api.recordSubjectAttendance({ subjectRecordId: aiRec.id, classesHeld: 50, classesAttended: 46, facultyId: madhushree.id });
  await api.approveSubjectAttendance(aiRec.id, madhushree.id, 'AI attendance cleared');

  const afterAi = await api.getFacultyDashboardData(madhushree.id);
  check('Scenario 1: AI moved to Completed and removed from Pending; CN remains Pending',
    afterAi.completedSubjectTasks.some((s) => s.id === aiRec.id && s.approval_status === 'APPROVED') &&
    !afterAi.pendingSubjectTasks.some((s) => s.id === aiRec.id) &&
    afterAi.pendingSubjectTasks.some((s) => s.id === cnRec.id) &&
    afterAi.independentRequestStatuses[req.id]?.my_subjects_approved === 1 &&
    afterAi.independentRequestStatuses[req.id]?.my_subjects_total === 2
  );

  // Scenario 2: Faculty tries to approve AI again -> Blocked
  await expectThrows('Scenario 2: Repeated approval on completed AI blocked', async () => {
    await api.approveSubjectAttendance(aiRec.id, madhushree.id, 'Duplicate AI approval');
  });

  // Scenario 3: Faculty tries to reject (or correct/edit) AI after approval -> Blocked
  await expectThrows('Scenario 3a: Reject on completed AI blocked', async () => {
    await api.rejectSubjectAttendance(aiRec.id, madhushree.id, 'Try rejecting after approve', 'no_assignment');
  });
  await expectThrows('Scenario 3b: Correction request on completed AI blocked', async () => {
    await api.requestSubjectAttendanceCorrection(aiRec.id, madhushree.id, 'Try correction after approve');
  });
  await expectThrows('Scenario 3c: Editing attendance counts on completed AI blocked', async () => {
    await api.recordSubjectAttendance({ subjectRecordId: aiRec.id, classesHeld: 50, classesAttended: 30, facultyId: madhushree.id });
  });
  check('AI decision count remains exactly 1 (no duplicate approval records)',
    Engine.getTeacherApprovalDecisions(req.id, aiRec.id).length === 1
  );

  // Scenario 4: Faculty approves CN -> CN becomes Completed independently (2/2 Approved)
  await api.recordSubjectAttendance({ subjectRecordId: cnRec.id, classesHeld: 40, classesAttended: 36, facultyId: madhushree.id });
  await api.approveSubjectAttendance(cnRec.id, madhushree.id, 'CN attendance cleared');

  const afterCn = await api.getFacultyDashboardData(madhushree.id);
  const peerBeforeDbms = await api.getFacultyDashboardData(peerTeacher.id);
  check('Scenario 4: Madhushree sees 2/2 Approved (AI & CN Completed) while Prof. Ramesh still sees DBMS Pending',
    afterCn.completedSubjectTasks.length === 2 &&
    afterCn.pendingSubjectTasks.length === 0 &&
    afterCn.independentRequestStatuses[req.id]?.teacher_status === 'APPROVED' &&
    afterCn.independentRequestStatuses[req.id]?.my_subjects_approved === 2 &&
    afterCn.independentRequestStatuses[req.id]?.my_subjects_total === 2 &&
    peerBeforeDbms.pendingSubjectTasks.some((s) => s.id === dbmsRec.id) &&
    Engine.getRequestById(req.id)?.faculty_status === 'PENDING'
  );

  // Madhushree cannot reject the student request after completing her 2/2 subjects
  await expectThrows('Teacher who approved 2/2 subjects blocked from rejecting request', async () => {
    await api.rejectFacultyAcademic(req.id, madhushree.id, 'no_assignment', '');
  });

  // Repeated approve on CN blocked too
  await expectThrows('Repeated approve on completed CN blocked', async () => {
    await api.approveSubjectAttendance(cnRec.id, madhushree.id);
  });

  // Scenario 9 (Faculty part): Peer teacher rejects DBMS -> cannot approve/reject again until student resubmits
  await api.recordSubjectAttendance({ subjectRecordId: dbmsRec.id, classesHeld: 40, classesAttended: 36, facultyId: peerTeacher.id });
  await api.rejectSubjectAttendance(dbmsRec.id, peerTeacher.id, undefined, 'no_assignment');

  const peerAfterRej = await api.getFacultyDashboardData(peerTeacher.id);
  check('Rejected DBMS moves out of Pending into Rejected view (preserving Madhushree AI & CN)',
    !peerAfterRej.pendingSubjectTasks.some((s) => s.id === dbmsRec.id) &&
    peerAfterRej.rejectedSubjectTasks.some((s) => s.id === dbmsRec.id && s.approval_status === 'REJECTED') &&
    Engine.getSubjectAttendanceForFaculty(madhushree.id).every((s) => s.approval_status === 'APPROVED')
  );

  await expectThrows('Repeated reject on already-rejected DBMS blocked before resubmission', async () => {
    await api.rejectSubjectAttendance(dbmsRec.id, peerTeacher.id, 'Another reject attempt', 'other');
  });
  await expectThrows('Direct approve on already-rejected DBMS blocked before resubmission', async () => {
    await api.approveSubjectAttendance(dbmsRec.id, peerTeacher.id, 'Bypass resubmission');
  });

  // Student resubmits -> reopens ONLY DBMS while AI & CN remain APPROVED & locked
  await api.resubmitRequest(req.id, student.id, 'Submitted pending DBMS assignment');
  await api.approveSubjectAttendance(dbmsRec.id, peerTeacher.id, 'DBMS approved after resubmission');
  const reqAfterFac = Engine.getRequestById(req.id);

  check('Overall academic stage automatically transitions to IN_REVIEW only after all 3 subjects approved',
    reqAfterFac.faculty_status === 'APPROVED' && reqAfterFac.status === 'IN_REVIEW'
  );
  await expectThrows('Repeated overall Faculty approve blocked', async () => {
    await api.verifyFacultyApproval(req.id, madhushree.id, 'Duplicate academic approval');
  });
  await expectThrows('Rejecting overall Faculty stage after approval blocked', async () => {
    await api.rejectFacultyAcademic(req.id, madhushree.id, 'other', 'Too late');
  });

  console.log('\n--- TEST GROUP 4: Scenarios 5, 6, 7, 8 & 9 — Library, Accounts & Lab Finality ---');
  const libItem = reqAfterFac.clearance_items.find((i) => i.authority === 'library');
  const accItem = reqAfterFac.clearance_items.find((i) => i.authority === 'accounts');
  const labItem = reqAfterFac.clearance_items.find((i) => i.authority === 'lab');

  // Scenario 5: Library approves -> does NOT affect Accounts/Lab; no repeat allowed
  await api.processClearanceDecision({ itemId: libItem.id, reviewerId: libStaff.id, decision: 'approve', remarks: 'Books cleared' });
  const afterLib = Engine.getRequestById(req.id);
  check('Scenario 5: Library Approved while Accounts & Lab remain PENDING and overall remains IN_REVIEW',
    afterLib.library_status === 'APPROVED' &&
    afterLib.accounts_status === 'PENDING' &&
    afterLib.lab_status === 'PENDING' &&
    afterLib.status === 'IN_REVIEW'
  );
  await expectThrows('Repeated approve on completed Library clearance blocked', async () => {
    await api.processClearanceDecision({ itemId: libItem.id, reviewerId: libStaff.id, decision: 'approve', remarks: 'Duplicate' });
  });
  await expectThrows('Reject on completed Library clearance blocked', async () => {
    await api.processClearanceDecision({ itemId: libItem.id, reviewerId: libStaff.id, decision: 'reject', remarks: 'Late', rejectionCategory: 'no_assignment' });
  });

  // Scenario 6: Accounts approves -> does NOT affect Lab; no repeat allowed
  await api.processClearanceDecision({ itemId: accItem.id, reviewerId: accStaff.id, decision: 'approve', remarks: 'Fees paid' });
  const afterAcc = Engine.getRequestById(req.id);
  check('Scenario 6: Accounts Approved while Lab stays PENDING and overall stays IN_REVIEW',
    afterAcc.library_status === 'APPROVED' &&
    afterAcc.accounts_status === 'APPROVED' &&
    afterAcc.lab_status === 'PENDING' &&
    afterAcc.status === 'IN_REVIEW'
  );
  await expectThrows('Repeated approve on completed Accounts clearance blocked', async () => {
    await api.processClearanceDecision({ itemId: accItem.id, reviewerId: accStaff.id, decision: 'approve', remarks: 'Duplicate' });
  });
  await expectThrows('Reject on completed Accounts clearance blocked', async () => {
    await api.processClearanceDecision({ itemId: accItem.id, reviewerId: accStaff.id, decision: 'reject', remarks: 'Late', rejectionCategory: 'other' });
  });

  // Scenario 9 (Dept part): Lab rejects -> cannot repeat approve/reject until student resubmits; preserves Library & Accounts
  await api.processClearanceDecision({
    itemId: labItem.id,
    reviewerId: labStaff.id,
    decision: 'reject',
    remarks: 'Lab record signature missing',
    rejectionCategory: 'other',
  });
  await expectThrows('Repeated reject on already-rejected Lab blocked prior to resubmission', async () => {
    await api.processClearanceDecision({ itemId: labItem.id, reviewerId: labStaff.id, decision: 'reject', remarks: 'Twice', rejectionCategory: 'no_assignment' });
  });
  await expectThrows('Direct approve on already-rejected Lab blocked prior to resubmission', async () => {
    await api.processClearanceDecision({ itemId: labItem.id, reviewerId: labStaff.id, decision: 'approve', remarks: 'Bypass resubmission' });
  });

  await api.resubmitRequest(req.id, student.id, 'Got lab manual signed');
  const afterLabResub = Engine.getRequestById(req.id);
  check('Scenario 9: Resubmission reopens ONLY Lab while preserving approved Library, Accounts & Faculty',
    afterLabResub.faculty_status === 'APPROVED' &&
    afterLabResub.library_status === 'APPROVED' &&
    afterLabResub.accounts_status === 'APPROVED' &&
    afterLabResub.lab_status === 'PENDING'
  );

  // Scenario 7 & 8: Lab approves -> advances to HOD_REVIEW; no repeat on Lab
  await api.processClearanceDecision({ itemId: labItem.id, reviewerId: labStaff.id, decision: 'approve', remarks: 'Lab cleared' });
  const afterLabApp = Engine.getRequestById(req.id);
  check('Scenarios 7 & 8: Only after all Faculty subjects + Library + Accounts + Lab approve does request enter HOD_REVIEW',
    afterLabApp.status === 'HOD_REVIEW' &&
    afterLabApp.library_status === 'APPROVED' &&
    afterLabApp.accounts_status === 'APPROVED' &&
    afterLabApp.lab_status === 'APPROVED'
  );
  await expectThrows('Repeated approve on completed Lab blocked', async () => {
    await api.processClearanceDecision({ itemId: labItem.id, reviewerId: labStaff.id, decision: 'approve', remarks: 'Duplicate' });
  });

  console.log('\n--- TEST GROUP 5: Complete Staff Decision History Verification ---');
  const libData = await api.getAuthorityClearanceData('library', libStaff.id);
  const accData = await api.getAuthorityClearanceData('accounts', accStaff.id);
  const labData = await api.getAuthorityClearanceData('lab', labStaff.id);
  const madhuHistory = afterCn.teacherDecisions;

  check('Library, Accounts, Lab and Faculty all persist exact non-duplicated decision histories',
    libData.decisions.length === 1 && libData.decisions[0].decision === 'APPROVED' &&
    libData.decisions[0].student_code === '1CG23CS401' &&
    libData.decisions[0].reviewer_name === 'Library Officer' &&
    accData.decisions.length === 1 && accData.decisions[0].decision === 'APPROVED' &&
    labData.decisions.length === 2 &&
    labData.decisions.some((d) => d.decision === 'REJECTED' && d.remarks.includes('Lab record signature missing')) &&
    labData.decisions.some((d) => d.decision === 'APPROVED' && d.current_task_status === 'APPROVED') &&
    madhuHistory.length === 2 &&
    madhuHistory.every((d) => d.decision === 'APPROVE' && d.faculty_name === 'Madhushree Cs')
  );

  console.log(`\n====================================================================`);
  console.log(`FINAL APPROVAL NO-REPEAT VERIFICATION COMPLETE: ${passCount}/${totalCount} PASSED`);
  console.log(`====================================================================\n`);
}

runTests().catch((err) => {
  console.error('Verification suite aborted:', err);
  process.exit(1);
});
