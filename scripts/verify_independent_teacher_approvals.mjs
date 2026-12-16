// ==============================================================================
// VERIFICATION TEST SUITE: STUDENT HEADER CLEANUP & INDEPENDENT TEACHER APPROVALS
// Verifies:
//   1. Term Attendance summary box removed from StudentDashboard profile header
//      while preserving attendance calculations & subject breakdown
//   2. Independent per-teacher task status (Pending -> Completed on Approve only)
//   3. Approved tasks removed from teacher's pending list & recorded in history
//   4. Other assigned teachers remain Pending and unaffected
//   5. Overall student request remains PENDING_FACULTY_REVIEW / PENDING until ALL
//      required subject teachers enter attendance & approve
//   6. Backend/store isolation and audit integrity
// ==============================================================================

import fs from 'fs';
import path from 'path';
import { Engine, initializeEngine } from '../src/services/store.ts';
import { api } from '../src/services/api.ts';

console.log('====================================================================');
console.log('VERIFICATION SUITE: INDEPENDENT TEACHER APPROVAL STATUS');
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
  console.log(`✅ [PASS] ${desc}${extra ? ` (${extra}` : ''}`);
}

async function runTests() {
  initializeEngine();

  console.log('--- TEST GROUP 1: Student Dashboard Term Attendance Card Removal ---');
  const studentDashSrc = fs.readFileSync(path.resolve('src/pages/StudentDashboard.tsx'), 'utf-8');
  check('StudentDashboard removes Term Attendance heading', !studentDashSrc.includes('Term Attendance'));
  check('StudentDashboard keeps Student Name, USN, Department, Semester & Assigned Faculty',
    studentDashSrc.includes('{user.full_name}') &&
    studentDashSrc.includes('{user.student_id}') &&
    studentDashSrc.includes('{user.department}') &&
    studentDashSrc.includes('Semester {user.semester || 5}') &&
    studentDashSrc.includes('assigned_faculty_name')
  );
  check('StudentDashboard keeps Subject Attendance & Teacher Approvals section and eligibility logic intact',
    studentDashSrc.includes('Subject Attendance & Teacher Approvals') &&
    studentDashSrc.includes('isEligibleForAcademic') &&
    studentDashSrc.includes('WorkflowTimeline')
  );

  const facultyDashSrc = fs.readFileSync(path.resolve('src/pages/FacultyDashboard.tsx'), 'utf-8');
  check('FacultyDashboard separates Pending and Completed subject tasks + My Approval History and omits Overall Stage labels',
    facultyDashSrc.includes('Pending Subject Approval Tasks') &&
    facultyDashSrc.includes('Completed Subject Approvals') &&
    facultyDashSrc.includes('My Subject Approval History') &&
    facultyDashSrc.includes('My Approval Status') &&
    !facultyDashSrc.includes('Overall Stage:') &&
    !facultyDashSrc.includes('Pending Faculty Review') &&
    !facultyDashSrc.includes('Overall Academic Stage')
  );

  console.log('\n--- TEST GROUP 2: Provision 3 Subject Teachers & Student Request ---');
  const admin = Engine.getProfiles().find((p) => p.role === 'admin' && p.is_active) ||
    Engine.bootstrapInitialAdmin('admin@gmail.com', 'AdminPass@2026');
  const cseDept = Engine.getDepartments().find((d) => d.code === 'CSE') ||
    Engine.addDepartment('CSE', 'Computer Science and Engineering', admin.id);

  Engine.updateAttendanceThreshold(85, admin.id);

  const teacher1 = Engine.provisionStaff(
    {
      fullName: 'Teacher 1 (Indep OS)',
      email: 'teacher1.indep@cauvery.edu.in',
      role: 'faculty',
      departmentId: cseDept.id,
      designation: 'Associate Professor',
      password: 'Teacher1@Pass2026',
      subjects: ['Operating Systems (Indep)'],
      semester: 6,
    },
    admin.id
  );

  const teacher2 = Engine.provisionStaff(
    {
      fullName: 'Teacher 2 (Indep DBMS)',
      email: 'teacher2.indep@cauvery.edu.in',
      role: 'faculty',
      departmentId: cseDept.id,
      designation: 'Assistant Professor',
      password: 'Teacher2@Pass2026',
      subjects: ['DBMS (Indep)'],
      semester: 6,
    },
    admin.id
  );

  const teacher3 = Engine.provisionStaff(
    {
      fullName: 'Teacher 3 (Indep CN)',
      email: 'teacher3.indep@cauvery.edu.in',
      role: 'faculty',
      departmentId: cseDept.id,
      designation: 'Assistant Professor',
      password: 'Teacher3@Pass2026',
      subjects: ['Computer Networks (Indep)'],
      semester: 6,
    },
    admin.id
  );

  const student = Engine.registerStudent({
    fullName: 'Keerthi Rao (Indep Test)',
    email: 'keerthi.indep@cauvery.edu.in',
    studentId: '1CR24CS888',
    departmentId: cseDept.id,
    semester: 6,
    academicYear: '2026-2027',
    password: 'Student@Pass2026',
  });

  const req = Engine.createRequest(
    student.id,
    cseDept.name,
    '2026-2027',
    6,
    'Semester 6 Independent Approval Verification',
    [teacher1.id, teacher2.id, teacher3.id]
  );

  const allSubRecords = Engine.getSubjectAttendanceForStudent(student.id, req.id);
  const sub1 = allSubRecords.find((s) => s.faculty_id === teacher1.id);
  const sub2 = allSubRecords.find((s) => s.faculty_id === teacher2.id);
  const sub3 = allSubRecords.find((s) => s.faculty_id === teacher3.id);

  check('All 3 teachers have distinct subject attendance records on the same request',
    !!sub1 && !!sub2 && !!sub3 && sub1.id !== sub2.id && sub2.id !== sub3.id
  );

  // Initial state for all 3 teachers
  const t1Init = await api.getFacultyDashboardData(teacher1.id);
  const t2Init = await api.getFacultyDashboardData(teacher2.id);
  const t3Init = await api.getFacultyDashboardData(teacher3.id);

  check('Initially T1 sees pending task & 0 completed',
    t1Init.pendingSubjectTasks.some((s) => s.id === sub1.id) &&
    t1Init.completedSubjectTasks.length === 0 &&
    t1Init.independentRequestStatuses[req.id]?.teacher_status === 'PENDING'
  );
  check('Initially T2 & T3 see pending tasks & 0 completed',
    t2Init.pendingSubjectTasks.some((s) => s.id === sub2.id) &&
    t3Init.pendingSubjectTasks.some((s) => s.id === sub3.id) &&
    t2Init.independentRequestStatuses[req.id]?.teacher_status === 'PENDING' &&
    t3Init.independentRequestStatuses[req.id]?.teacher_status === 'PENDING'
  );

  console.log('\n--- TEST GROUP 3: Entering Attendance Does Not Prematurely Complete Approval Task ---');
  await api.recordSubjectAttendance({
    subjectRecordId: sub1.id,
    classesHeld: 50,
    classesAttended: 45, // 90%
    facultyId: teacher1.id,
    remarks: 'Entered 45/50 classes',
  });

  const t1AfterEntry = await api.getFacultyDashboardData(teacher1.id);
  const t1TaskAfterEntry = Engine.getFacultyReviewTasks(teacher1.id, req.id).find(
    (t) => t.task_type === 'subject_attendance' && t.subject_name === sub1.subject_name
  );
  check('After entering attendance ONLY, T1 task remains PENDING until explicit approval',
    t1AfterEntry.pendingSubjectTasks.some((s) => s.id === sub1.id) &&
    t1AfterEntry.completedSubjectTasks.length === 0 &&
    t1TaskAfterEntry?.status === 'PENDING' &&
    t1AfterEntry.independentRequestStatuses[req.id]?.teacher_status === 'PENDING'
  );

  console.log('\n--- TEST GROUP 4: Teacher 1 Approves Independently ---');
  await api.approveSubjectAttendance(sub1.id, teacher1.id, 'Teacher 1 approved OS attendance.');

  const t1AfterApprove = await api.getFacultyDashboardData(teacher1.id);
  const t2AfterT1 = await api.getFacultyDashboardData(teacher2.id);
  const t3AfterT1 = await api.getFacultyDashboardData(teacher3.id);
  const reqAfterT1 = Engine.getRequestById(req.id);
  const t1TaskAfterApprove = Engine.getFacultyReviewTasks(teacher1.id, req.id).find(
    (t) => t.task_type === 'subject_attendance' && t.subject_name === sub1.subject_name
  );

  check('T1 approved task NO LONGER appears in T1 pending tasks',
    !t1AfterApprove.pendingSubjectTasks.some((s) => s.id === sub1.id)
  );
  check('T1 sees task in Completed Subject Approvals marked APPROVED & locked',
    t1AfterApprove.completedSubjectTasks.some((s) => s.id === sub1.id && s.approval_status === 'APPROVED' && s.is_locked === true) &&
    t1TaskAfterApprove?.status === 'COMPLETED'
  );
  check('T1 sees own independent request status as APPROVED',
    t1AfterApprove.independentRequestStatuses[req.id]?.teacher_status === 'APPROVED' &&
    t1AfterApprove.independentRequestStatuses[req.id]?.is_completed_for_teacher === true
  );
  check('T1 sees immutable APPROVE record in own approval history',
    t1AfterApprove.teacherDecisions.length === 1 &&
    t1AfterApprove.teacherDecisions[0].faculty_id === teacher1.id &&
    t1AfterApprove.teacherDecisions[0].subject_record_id === sub1.id &&
    t1AfterApprove.teacherDecisions[0].decision === 'APPROVE'
  );
  check('Teacher 2 STILL sees own task as Pending (0 completed, 0 history)',
    t2AfterT1.pendingSubjectTasks.some((s) => s.id === sub2.id) &&
    t2AfterT1.completedSubjectTasks.length === 0 &&
    t2AfterT1.teacherDecisions.length === 0 &&
    t2AfterT1.independentRequestStatuses[req.id]?.teacher_status === 'PENDING'
  );
  check('Teacher 3 STILL sees own task as Pending (0 completed, 0 history)',
    t3AfterT1.pendingSubjectTasks.some((s) => s.id === sub3.id) &&
    t3AfterT1.completedSubjectTasks.length === 0 &&
    t3AfterT1.teacherDecisions.length === 0 &&
    t3AfterT1.independentRequestStatuses[req.id]?.teacher_status === 'PENDING'
  );
  check('Student overall request status remains PENDING_FACULTY_REVIEW and faculty_status PENDING',
    reqAfterT1.status === 'PENDING_FACULTY_REVIEW' &&
    reqAfterT1.faculty_status === 'PENDING' &&
    t1AfterApprove.independentRequestStatuses[req.id]?.overall_faculty_status === 'PENDING' &&
    t1AfterApprove.independentRequestStatuses[req.id]?.overall_subjects_approved === 1 &&
    t1AfterApprove.independentRequestStatuses[req.id]?.overall_subjects_total === 3
  );

  // Backend workflow gate must block overall Academic approval
  let blockedOverall = false;
  try {
    Engine.verifyFacultyApproval(req.id, teacher1.id, 'Premature approval attempt');
  } catch (err) {
    blockedOverall = true;
  }
  check('Backend blocks overall Academic Verification approval until Teacher 2 & 3 approve', blockedOverall);

  // Cross-teacher isolation check
  let blockedCrossTeacher = false;
  try {
    await api.recordSubjectAttendance({
      subjectRecordId: sub2.id,
      classesHeld: 50,
      classesAttended: 46,
      facultyId: teacher1.id,
    });
  } catch (err) {
    blockedCrossTeacher = true;
  }
  check('Backend prevents Teacher 1 from modifying Teacher 2 subject attendance/approval', blockedCrossTeacher);

  console.log('\n--- TEST GROUP 5: Teacher 2 & Teacher 3 Progress & Complete Workflow ---');
  await api.recordSubjectAttendance({
    subjectRecordId: sub2.id,
    classesHeld: 50,
    classesAttended: 44, // 88%
    facultyId: teacher2.id,
    remarks: 'DBMS labs checked',
  });
  await api.approveSubjectAttendance(sub2.id, teacher2.id, 'Teacher 2 approved DBMS.');

  const t2AfterApprove = await api.getFacultyDashboardData(teacher2.id);
  const t3AfterT2 = await api.getFacultyDashboardData(teacher3.id);
  const reqAfterT2 = Engine.getRequestById(req.id);

  check('After T2 approves: T2 sees Completed & removed from pending, T3 still Pending, overall still PENDING',
    !t2AfterApprove.pendingSubjectTasks.some((s) => s.id === sub2.id) &&
    t2AfterApprove.completedSubjectTasks.some((s) => s.id === sub2.id) &&
    t2AfterApprove.independentRequestStatuses[req.id]?.teacher_status === 'APPROVED' &&
    t3AfterT2.pendingSubjectTasks.some((s) => s.id === sub3.id) &&
    t3AfterT2.independentRequestStatuses[req.id]?.teacher_status === 'PENDING' &&
    reqAfterT2.faculty_status === 'PENDING' &&
    reqAfterT2.status === 'PENDING_FACULTY_REVIEW'
  );

  // Teacher 3 rejects first to test correction loop without breaking T1 or T2
  await api.recordSubjectAttendance({
    subjectRecordId: sub3.id,
    classesHeld: 50,
    classesAttended: 40, // 80%
    facultyId: teacher3.id,
    remarks: 'Initial count 40/50',
  });
  await api.requestSubjectAttendanceCorrection(sub3.id, teacher3.id, 'Verify lab attendance sheet');
  const t3AfterCorr = await api.getFacultyDashboardData(teacher3.id);
  const t1StillApproved = await api.getFacultyDashboardData(teacher1.id);
  check('T3 correction request keeps T3 in pending tasks while T1 stays Approved/Completed',
    t3AfterCorr.pendingSubjectTasks.some((s) => s.id === sub3.id && s.approval_status === 'CORRECTION_REQUIRED') &&
    t3AfterCorr.independentRequestStatuses[req.id]?.teacher_status === 'CORRECTION_REQUIRED' &&
    t1StillApproved.completedSubjectTasks.some((s) => s.id === sub1.id) &&
    t1StillApproved.independentRequestStatuses[req.id]?.teacher_status === 'APPROVED'
  );

  // Teacher 3 enters updated attendance and approves
  await api.recordSubjectAttendance({
    subjectRecordId: sub3.id,
    classesHeld: 50,
    classesAttended: 44, // 88%
    facultyId: teacher3.id,
    remarks: 'Updated to 44/50',
  });
  await api.approveSubjectAttendance(sub3.id, teacher3.id, 'Teacher 3 approved CN.');

  const t3Final = await api.getFacultyDashboardData(teacher3.id);
  check('T3 completed approval & has full own history (Correction + Approve) while T1 only has T1 history',
    !t3Final.pendingSubjectTasks.some((s) => s.id === sub3.id) &&
    t3Final.completedSubjectTasks.some((s) => s.id === sub3.id) &&
    t3Final.teacherDecisions.length === 2 &&
    t3Final.teacherDecisions.every((d) => d.faculty_id === teacher3.id) &&
    t1StillApproved.teacherDecisions.length === 1 &&
    t1StillApproved.teacherDecisions[0].faculty_id === teacher1.id
  );

  const finalReq = Engine.getRequestById(req.id);
  check('Overall Academic Verification auto-completes ONLY after all 3 teachers approved',
    finalReq.faculty_status === 'APPROVED' && finalReq.status === 'IN_REVIEW'
  );

  const t1FinalDashboard = await api.getFacultyDashboardData(teacher1.id);
  check('Overall stage and independent teacher status both reflect APPROVED after full completion',
    t1FinalDashboard.independentRequestStatuses[req.id]?.teacher_status === 'APPROVED' &&
    t1FinalDashboard.independentRequestStatuses[req.id]?.overall_faculty_status === 'APPROVED' &&
    t1FinalDashboard.independentRequestStatuses[req.id]?.all_teachers_approved === true
  );

  console.log(`\n🎉 ALL INDEPENDENT TEACHER APPROVAL TESTS PASSED (${passCount}/${totalCount} checks)!`);
}

runTests().catch((err) => {
  console.error('\n💥 Verification failed:', err);
  process.exit(1);
});
