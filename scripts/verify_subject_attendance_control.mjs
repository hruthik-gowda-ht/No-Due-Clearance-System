// ==============================================================================
// VERIFICATION SUITE: SUBJECT-WISE ATTENDANCE ENTRY AND APPROVAL CONTROL
// Tests:
//   1. UI & SQL guard parity (FacultyDashboard & migration 20261213000007)
//   2. Unique subject-wise records initialized with AWAITING_ENTRY & NULL pct
//   3. Attempt Approve or Reject WITHOUT saved valid attendance -> BLOCKED
//   4. Invalid counts (0 conducted, negative, decimal, attended > conducted,
//      or standalone percentage without counts) -> BLOCKED
//   5. Enter separate attendance for Computer Networks (45/50 -> 90%),
//      DBMS (30/40 -> 75%), Artificial Intelligence (32/35 -> 91.43%)
//   6. Update ONE subject (DBMS 34/40 -> 85%) -> CN & AI remain untouched
//   7. Approve CN -> marks ONLY CN as APPROVED + Completed + locked; blocks
//      ordinary edits/rejections on CN while DBMS (same teacher) remains Pending
//   8. Reject DBMS with reason -> ONLY DBMS becomes REJECTED; CN stays APPROVED;
//      empty rejection reason blocked; overall request remains Pending
//   9. Update rejected DBMS -> approve DBMS -> overall still Pending until AI
//      (Teacher 2) approves -> weighted overall (113/125 = 90.4%) & gate passes
// ==============================================================================

import fs from 'fs';
import path from 'path';
import { Engine, initializeEngine } from '../src/services/store.ts';
import { api } from '../src/services/api.ts';

console.log('====================================================================');
console.log('VERIFICATION SUITE: SUBJECT-WISE ATTENDANCE ENTRY & APPROVAL CONTROL');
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

  console.log('--- TEST GROUP 1: UI & SQL Guard Parity ---');
  const facultyDashSrc = fs.readFileSync(path.resolve('src/pages/FacultyDashboard.tsx'), 'utf-8');
  check('FacultyDashboard defines validateSubjectClassCounts integer/range helper',
    facultyDashSrc.includes('validateSubjectClassCounts') &&
    facultyDashSrc.includes('Number.isInteger(held)') &&
    facultyDashSrc.includes('attended > held')
  );
  check('FacultyDashboard disables Approve, Reject, and Correction until valid attendance is saved',
    facultyDashSrc.includes('onClick={() => handleDirectApproveSubject(sub)}') &&
    facultyDashSrc.includes("onClick={() => handleOpenSubjectDecision(sub, 'REJECT')}") &&
    facultyDashSrc.includes('Approval blocked: Enter and save valid attendance first.') &&
    facultyDashSrc.includes('Rejection blocked: Enter and save valid attendance first.') &&
    (facultyDashSrc.match(/disabled=\{!isEntered \|\| isApproved \|\| processingSubjectId === sub\.id\}/g) || []).length >= 3
  );
  check('FacultyDashboard processes approval directly and limits decision modal to Reject/Correction',
    !facultyDashSrc.includes("type: 'APPROVE' | 'REJECT'") &&
    facultyDashSrc.includes("(decisionType === 'REJECT' || decisionType === 'CORRECTION_REQUIRED')") &&
    facultyDashSrc.includes("subjectRejectionCategory === 'other' && (") &&
    !facultyDashSrc.includes('Additional Remarks (Optional)')
  );
  const rejectionModalSrc = fs.readFileSync(path.resolve('src/components/RejectionModal.tsx'), 'utf-8');
  check('RejectionModal displays explanation text field ONLY when Other is selected',
    rejectionModalSrc.includes('{isOther && (') &&
    !rejectionModalSrc.includes('Additional Remarks (Optional)')
  );
  check('FacultyDashboard removes attendance display beside teacher name while preserving teacher profile & eligibility logic',
    !facultyDashSrc.includes('Required Attendance Threshold') &&
    !facultyDashSrc.includes('Rule 7.2: Academic approvals strictly blocked below') &&
    facultyDashSrc.includes('{user.full_name}') &&
    facultyDashSrc.includes('Department of {user.department}') &&
    facultyDashSrc.includes('api.getAttendanceThreshold()')
  );
  check('FacultyDashboard disables inline Save button when counts are invalid',
    facultyDashSrc.includes('disabled={!inlineCountsCheck?.valid}')
  );
  check('FacultyDashboard shows Approved (Completed) & Completed lock state',
    facultyDashSrc.includes('Approved (Completed)') &&
    facultyDashSrc.includes('Completed') &&
    facultyDashSrc.includes('sub.is_locked')
  );

  const sqlMigration = fs.readFileSync(
    path.resolve('supabase/migrations/20261213000007_subject_attendance_strict_guards.sql'),
    'utf-8'
  );
  check('SQL migration enforces unique index & valid counts CHECK constraint',
    sqlMigration.includes('uq_subject_attendance_req_sub_fac_period') &&
    sqlMigration.includes('chk_subject_attendance_entered_valid_counts') &&
    sqlMigration.includes("NEW.approval_status IN ('APPROVED', 'REJECTED')")
  );

  console.log('\n--- TEST GROUP 2: Provision CSE Teachers & 3-Subject Request ---');
  const admin = Engine.getProfiles().find((p) => p.role === 'admin' && p.is_active) ||
    Engine.bootstrapInitialAdmin('admin@gmail.com', 'AdminPass@2026');
  const cseDept = Engine.getDepartments().find((d) => d.code === 'CSE') ||
    Engine.addDepartment('CSE', 'Computer Science and Engineering', admin.id);

  Engine.updateAttendanceThreshold(85, admin.id);

  const teacher1 = Engine.provisionStaff(
    {
      fullName: 'Prof. Multi-Subject Teacher 1',
      email: 'teacher1.subatt@cauvery.edu.in',
      role: 'faculty',
      departmentId: cseDept.id,
      designation: 'Associate Professor',
      password: 'Teacher1@Sub2026',
      subjects: ['Computer Networks (SAC)', 'DBMS (SAC)'],
      semester: 5,
      academicYear: '2026-2027',
    },
    admin.id
  );

  const teacher2 = Engine.provisionStaff(
    {
      fullName: 'Dr. AI Teacher 2',
      email: 'teacher2.subatt@cauvery.edu.in',
      role: 'faculty',
      departmentId: cseDept.id,
      designation: 'Professor',
      password: 'Teacher2@Sub2026',
      subjects: ['Artificial Intelligence (SAC)'],
      semester: 5,
      academicYear: '2026-2027',
    },
    admin.id
  );

  const student = Engine.registerStudent({
    fullName: 'Meghana S (SAC Test)',
    email: 'meghana.sac@cauvery.edu.in',
    studentId: '1CR24CS901',
    departmentId: cseDept.id,
    semester: 5,
    academicYear: '2026-2027',
    password: 'Student@SAC2026',
  });

  const eligible = Engine.getSubjectsWithEligibleTeachers({
    departmentIdOrName: cseDept.id,
    semester: 5,
    academicYear: '2026-2027',
  });
  const findSub = (name) => eligible.find((s) => s.subject.name === name);
  const cnSub = findSub('Computer Networks (SAC)');
  const dbmsSub = findSub('DBMS (SAC)');
  const aiSub = findSub('Artificial Intelligence (SAC)');
  check('All 3 subjects available with eligible teachers', !!cnSub && !!dbmsSub && !!aiSub);

  const req = await api.createNoDueRequest({
    studentId: student.id,
    department: cseDept.name,
    academicYear: '2026-2027',
    semester: 5,
    notes: 'Subject attendance control verification request',
    subjectAssignments: [
      { subject_id: cnSub.subject.id, subject_name: cnSub.subject.name, faculty_id: teacher1.id },
      { subject_id: dbmsSub.subject.id, subject_name: dbmsSub.subject.name, faculty_id: teacher1.id },
      { subject_id: aiSub.subject.id, subject_name: aiSub.subject.name, faculty_id: teacher2.id },
    ],
  });

  // Deduplication check: calling initializer again should not add duplicates
  Engine.initializeSubjectAttendanceForRequest(req);
  const initialRecords = Engine.getSubjectAttendanceForStudent(student.id, req.id);
  const cnRec = initialRecords.find((r) => r.subject_name === 'Computer Networks (SAC)');
  const dbmsRec = initialRecords.find((r) => r.subject_name === 'DBMS (SAC)');
  const aiRec = initialRecords.find((r) => r.subject_name === 'Artificial Intelligence (SAC)');

  check('Exactly 3 unique subject attendance records created (no duplicates)',
    initialRecords.length === 3 && !!cnRec && !!dbmsRec && !!aiRec &&
    cnRec.id !== dbmsRec.id && dbmsRec.id !== aiRec.id
  );
  check('Initial status AWAITING_ENTRY / WAITING_FOR_ATTENDANCE with NULL percentage',
    initialRecords.every((r) => r.status === 'AWAITING_ENTRY' && r.approval_status === 'WAITING_FOR_ATTENDANCE' && r.attendance_percentage === null)
  );

  console.log('\n--- TEST GROUP 3: Block Approve/Reject Before Attendance & Reject Invalid Counts ---');
  await expectThrows('Approve CN before attendance entry', async () => {
    await api.approveSubjectAttendance(cnRec.id, teacher1.id, 'Premature approve');
  });
  await expectThrows('Reject CN before attendance entry', async () => {
    await api.rejectSubjectAttendance(cnRec.id, teacher1.id, 'No assignment submitted', 'no_assignment');
  });

  await expectThrows('Zero classes conducted rejected', async () => {
    await api.recordSubjectAttendance({ subjectRecordId: cnRec.id, classesHeld: 0, classesAttended: 0, facultyId: teacher1.id });
  });
  await expectThrows('Negative classes conducted rejected', async () => {
    await api.recordSubjectAttendance({ subjectRecordId: cnRec.id, classesHeld: -5, classesAttended: 0, facultyId: teacher1.id });
  });
  await expectThrows('Negative classes attended rejected', async () => {
    await api.recordSubjectAttendance({ subjectRecordId: cnRec.id, classesHeld: 50, classesAttended: -1, facultyId: teacher1.id });
  });
  await expectThrows('Attended > Conducted rejected', async () => {
    await api.recordSubjectAttendance({ subjectRecordId: cnRec.id, classesHeld: 40, classesAttended: 42, facultyId: teacher1.id });
  });
  await expectThrows('Fractional classes conducted rejected', async () => {
    await api.recordSubjectAttendance({ subjectRecordId: cnRec.id, classesHeld: 40.5, classesAttended: 30, facultyId: teacher1.id });
  });
  await expectThrows('Fractional classes attended rejected', async () => {
    await api.recordSubjectAttendance({ subjectRecordId: cnRec.id, classesHeld: 40, classesAttended: 30.2, facultyId: teacher1.id });
  });
  await expectThrows('Standalone percentage without counts rejected', async () => {
    await api.recordSubjectAttendance({ subjectRecordId: cnRec.id, attendancePercentage: 90, facultyId: teacher1.id });
  });

  console.log('\n--- TEST GROUP 4: Independent Subject-Wise Attendance Entry & Updates ---');
  // 1) Computer Networks: 45 / 50 -> 90%
  const cnSave = await api.recordSubjectAttendance({
    subjectRecordId: cnRec.id,
    classesHeld: 50,
    classesAttended: 45,
    facultyId: teacher1.id,
    remarks: 'CN labs & classes recorded',
  });
  const afterCn = Engine.getSubjectAttendanceForStudent(student.id, req.id);
  check('CN saved as 45/50 = 90% while DBMS and AI stay AWAITING_ENTRY',
    cnSave.subjectRecord.attendance_percentage === 90 &&
    cnSave.subjectRecord.status === 'ENTERED' &&
    afterCn.find((r) => r.id === dbmsRec.id)?.status === 'AWAITING_ENTRY' &&
    afterCn.find((r) => r.id === aiRec.id)?.status === 'AWAITING_ENTRY'
  );

  // 2) DBMS: 30 / 40 -> 75%
  const dbmsSave = await api.recordSubjectAttendance({
    subjectRecordId: dbmsRec.id,
    classesHeld: 40,
    classesAttended: 30,
    facultyId: teacher1.id,
  });
  check('DBMS saved as 30/40 = 75% without altering CN (90%)',
    dbmsSave.subjectRecord.attendance_percentage === 75 &&
    Engine.getSubjectAttendanceForStudent(student.id, req.id).find((r) => r.id === cnRec.id)?.attendance_percentage === 90
  );

  // 3) Artificial Intelligence: 32 / 35 -> 91.43%
  const aiSave = await api.recordSubjectAttendance({
    subjectRecordId: aiRec.id,
    classesHeld: 35,
    classesAttended: 32,
    facultyId: teacher2.id,
  });
  check('AI saved as 32/35 = 91.43% without altering CN or DBMS',
    aiSave.subjectRecord.attendance_percentage === 91.43 &&
    Engine.getSubjectAttendanceForStudent(student.id, req.id).find((r) => r.id === cnRec.id)?.attendance_percentage === 90 &&
    Engine.getSubjectAttendanceForStudent(student.id, req.id).find((r) => r.id === dbmsRec.id)?.attendance_percentage === 75
  );

  // Update ONLY DBMS -> 34 / 40 = 85%; verify CN and AI untouched
  const dbmsUpdate = await api.recordSubjectAttendance({
    subjectRecordId: dbmsRec.id,
    classesHeld: 40,
    classesAttended: 34,
    facultyId: teacher1.id,
    remarks: 'Added remedial sessions',
  });
  const afterDbmsEdit = Engine.getSubjectAttendanceForStudent(student.id, req.id);
  check('Updating DBMS to 34/40 (85%) keeps CN (45/50=90%) and AI (32/35=91.43%) unchanged',
    dbmsUpdate.subjectRecord.attendance_percentage === 85 &&
    afterDbmsEdit.find((r) => r.id === cnRec.id)?.classes_held === 50 &&
    afterDbmsEdit.find((r) => r.id === cnRec.id)?.classes_attended === 45 &&
    afterDbmsEdit.find((r) => r.id === cnRec.id)?.attendance_percentage === 90 &&
    afterDbmsEdit.find((r) => r.id === aiRec.id)?.classes_held === 35 &&
    afterDbmsEdit.find((r) => r.id === aiRec.id)?.classes_attended === 32 &&
    afterDbmsEdit.find((r) => r.id === aiRec.id)?.attendance_percentage === 91.43
  );

  // Verify legacy Engine.updateAcademicRecord never overwrites subject rows
  const acadBeforeLegacyCall = Engine.getAcademicRecords().find(
    (a) => a.student_id === student.id && a.academic_year === '2026-2027' && Number(a.semester) === 5
  );
  if (acadBeforeLegacyCall) {
    Engine.updateAcademicRecord(acadBeforeLegacyCall.id, 60, 'Advisor memo', teacher1.id);
    const subsAfterLegacyCall = Engine.getSubjectAttendanceForStudent(student.id, req.id);
    check('updateAcademicRecord does not overwrite individual subject attendance rows',
      subsAfterLegacyCall.find((r) => r.id === cnRec.id)?.attendance_percentage === 90 &&
      subsAfterLegacyCall.find((r) => r.id === dbmsRec.id)?.attendance_percentage === 85 &&
      subsAfterLegacyCall.find((r) => r.id === aiRec.id)?.attendance_percentage === 91.43
    );
  }

  console.log('\n--- TEST GROUP 5: Independent Approval, Locking & Selective Rejection ---');
  // Teacher 1 approves ONLY Computer Networks
  await api.approveSubjectAttendance(cnRec.id, teacher1.id, 'CN attendance verified.');

  const t1DashAfterCn = await api.getFacultyDashboardData(teacher1.id);
  const subsAfterCnApprove = Engine.getSubjectAttendanceForStudent(student.id, req.id);
  const cnLocked = subsAfterCnApprove.find((r) => r.id === cnRec.id);
  const dbmsPending = subsAfterCnApprove.find((r) => r.id === dbmsRec.id);

  check('Only CN is APPROVED + is_locked = true; DBMS (same teacher) stays AWAITING_APPROVAL',
    cnLocked?.approval_status === 'APPROVED' &&
    cnLocked?.is_locked === true &&
    dbmsPending?.approval_status === 'AWAITING_APPROVAL' &&
    dbmsPending?.is_locked === false
  );
  check('Teacher 1 dashboard shows CN in Completed & DBMS still in Pending',
    t1DashAfterCn.completedSubjectTasks.some((s) => s.id === cnRec.id) &&
    !t1DashAfterCn.pendingSubjectTasks.some((s) => s.id === cnRec.id) &&
    t1DashAfterCn.pendingSubjectTasks.some((s) => s.id === dbmsRec.id)
  );
  await expectThrows('Approved & locked CN cannot be modified by teacher', async () => {
    await api.recordSubjectAttendance({
      subjectRecordId: cnRec.id,
      classesHeld: 50,
      classesAttended: 40,
      facultyId: teacher1.id,
    });
  });
  await expectThrows('Approved & locked CN cannot be rejected by ordinary teacher action', async () => {
    await api.rejectSubjectAttendance(cnRec.id, teacher1.id, 'Try rejecting locked subject', 'no_assignment');
  });

  // Overall request stays PENDING and overall gate blocks approval
  check('Overall request remains PENDING_FACULTY_REVIEW after CN approval alone',
    Engine.getRequestById(req.id)?.faculty_status === 'PENDING'
  );
  await expectThrows('Overall academic gate blocked while DBMS & AI unapproved', () => {
    Engine.verifyFacultyApproval(req.id, teacher1.id, 'Premature overall approval');
  });

  // Rejection requires reason; rejecting DBMS must NOT affect approved CN
  await expectThrows('Rejecting DBMS without reason blocked', async () => {
    await api.rejectSubjectAttendance(dbmsRec.id, teacher1.id, '   ', 'other');
  });

  await api.rejectSubjectAttendance(
    dbmsRec.id,
    teacher1.id,
    undefined,
    'no_assignment'
  );
  const subsAfterDbmsReject = Engine.getSubjectAttendanceForStudent(student.id, req.id);
  check('Rejecting DBMS marks ONLY DBMS as REJECTED while CN stays APPROVED & locked',
    subsAfterDbmsReject.find((r) => r.id === dbmsRec.id)?.approval_status === 'REJECTED' &&
    subsAfterDbmsReject.find((r) => r.id === cnRec.id)?.approval_status === 'APPROVED' &&
    subsAfterDbmsReject.find((r) => r.id === cnRec.id)?.is_locked === true
  );
  check('No Assignment rejection recorded cleanly without custom text in approval & rejection history',
    Engine.getTeacherApprovalDecisions(req.id).some(
      (d) => d.subject_record_id === dbmsRec.id && d.decision === 'REJECT' && d.rejection_category === 'no_assignment'
    ) &&
    Engine.getRejections().some(
      (h) => h.request_id === req.id && h.subject_name === 'DBMS (SAC)' && h.rejection_category === 'no_assignment'
    )
  );
  await expectThrows('Repeated reject on already-rejected DBMS blocked prior to resubmission', async () => {
    await api.rejectSubjectAttendance(dbmsRec.id, teacher1.id, 'Duplicate rejection attempt', 'other');
  });
  await api.resubmitRequest(req.id, student.id, 'Submitted initial DBMS assignment');
  await api.rejectSubjectAttendance(
    dbmsRec.id,
    teacher1.id,
    'Pending DBMS viva documentation',
    'other'
  );
  check('Other rejection reason saves custom explanation in rejection history',
    Engine.getRejections().some(
      (h) =>
        h.request_id === req.id &&
        h.subject_name === 'DBMS (SAC)' &&
        h.rejection_category === 'other' &&
        h.explanation.includes('Pending DBMS viva documentation')
    )
  );
  await expectThrows('Overall gate blocked while DBMS is rejected', () => {
    Engine.verifyFacultyApproval(req.id, teacher2.id, 'Cannot approve while rejected');
  });

  console.log('\n--- TEST GROUP 6: Re-enter Rejected DBMS After Resubmission, Direct Approve Remaining Subjects & Pass Gate ---');
  await api.resubmitRequest(req.id, student.id, 'Submitted DBMS viva documentation');
  await api.recordSubjectAttendance({
    subjectRecordId: dbmsRec.id,
    classesHeld: 40,
    classesAttended: 36, // 90%
    facultyId: teacher1.id,
    remarks: 'Condoned & updated attendance to 36/40',
  });
  await api.approveSubjectAttendance(dbmsRec.id, teacher1.id);

  const t1Final = await api.getFacultyDashboardData(teacher1.id);
  check('Teacher 1 now sees both CN and DBMS in Completed & 0 pending for this request',
    t1Final.completedSubjectTasks.some((s) => s.id === cnRec.id) &&
    t1Final.completedSubjectTasks.some((s) => s.id === dbmsRec.id) &&
    !t1Final.pendingSubjectTasks.some((s) => s.request_id === req.id)
  );

  // Still blocked because Teacher 2 has not approved AI yet
  check('Overall request STILL PENDING while AI (Teacher 2) is unapproved',
    Engine.getRequestById(req.id)?.faculty_status === 'PENDING'
  );
  await expectThrows('Overall gate blocked until AI teacher approves', () => {
    Engine.verifyFacultyApproval(req.id, teacher1.id, 'AI not yet approved');
  });

  // Teacher 2 directly approves AI without remarks or rejection fields
  await api.approveSubjectAttendance(aiRec.id, teacher2.id);

  // Verify overall weighted percentage: (45 + 36 + 32) / (50 + 40 + 35) = 113 / 125 = 90.4%
  const finalAcad = Engine.getAcademicRecords().find(
    (a) => a.student_id === student.id && a.academic_year === '2026-2027' && Number(a.semester) === 5
  );
  check('Weighted overall attendance recalculated accurately as 90.4% (113/125)',
    finalAcad?.attendance_percentage === 90.4 &&
    finalAcad?.total_classes_held === 125 &&
    finalAcad?.total_classes_attended === 113 &&
    finalAcad?.is_eligible === true
  );

  const finalReq = Engine.getRequestById(req.id);
  check('Overall academic clearance auto-completes ONLY after all required subjects are approved & eligible',
    finalReq.faculty_status === 'APPROVED' &&
    finalReq.status === 'IN_REVIEW' &&
    (finalReq.clearance_items || []).length === 3
  );

  console.log(`\n====================================================================`);
  console.log(`SUBJECT ATTENDANCE CONTROL VERIFICATION COMPLETE: ${passCount}/${totalCount} PASSED`);
  console.log(`====================================================================\n`);
}

runTests().catch((err) => {
  console.error('Verification suite aborted:', err);
  process.exit(1);
});
