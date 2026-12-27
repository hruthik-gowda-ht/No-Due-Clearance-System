// Verification script: Faculty Dashboard Remarks Removal & Workflow Preservation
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
  console.log('=== VERIFY FACULTY ATTENDANCE DASHBOARD WITHOUT REMARKS ===\n');

  const facSrc = fs.readFileSync(path.resolve('src/pages/FacultyDashboard.tsx'), 'utf-8').replace(/\r\n/g, '\n');

  // 1-3 & 7: Structural checks on Pending, Completed, and Rejected subject approval tables
  check(
    'FacultyDashboard removes inline editSubjectRemarks state & remarks payload from attendance save',
    !facSrc.includes('editSubjectRemarks') && !facSrc.includes('placeholder="Remarks..."')
  );
  check(
    'Pending, Completed, and Rejected subject task tables have no Remarks header column',
    !facSrc.includes('>Remarks</th>') &&
      facSrc.includes("renderGroupedSubjectTaskSection(\n              pendingGroupedBySubject,\n              'pending'") &&
      facSrc.includes("renderGroupedSubjectTaskSection(\n              completedGroupedBySubject,\n              'completed'") &&
      facSrc.includes("renderGroupedSubjectTaskSection(\n              rejectedGroupedBySubject,\n              'rejected'")
  );

  // Check exact <th> and <td> counts inside renderGroupedSubjectTaskSection / renderSubjectTaskRow
  const taskSectionStart = facSrc.indexOf('const renderGroupedSubjectTaskSection');
  const taskSectionEnd = facSrc.indexOf('const renderSubjectTaskRow');
  const taskRowEnd = facSrc.indexOf('\n  };\n\n  return (\n    <div className={embeddedTeachingMode', taskSectionEnd);
  const theadBlock = facSrc.slice(taskSectionStart, taskSectionEnd);
  const rowBlock = facSrc.slice(taskSectionEnd, taskRowEnd);
  const thCount = (theadBlock.match(/<th\b/g) || []).length;
  const tdCount = (rowBlock.match(/<td\b/g) || []).length;
  check(
    'Subject task table headers match row cell count cleanly (6 headers === 6 cells) across Pending/Completed/Rejected',
    thCount === 6 && tdCount === 6,
    `th=${thCount}, td=${tdCount}`
  );
  check(
    'Balanced column widths applied on remaining 6 columns',
    theadBlock.includes('w-[18%]') &&
      theadBlock.includes('w-[22%]') &&
      theadBlock.includes('w-[13%]') &&
      theadBlock.includes('w-[19%]') &&
      theadBlock.includes('w-[14%]')
  );

  // Check Rejection Modal still collects Rejection Reason & mandatory explanation for "Other"
  check(
    'Reject modal retains Rejection Reason selector and mandatory explanation for "Other"',
    facSrc.includes('Rejection Reason *') &&
      facSrc.includes('REJECTION_REASON_OPTIONS') &&
      facSrc.includes("subjectRejectionCategory === 'other' && !decisionRemarks.trim()")
  );

  // 4-6: Functional flow test (attendance save without remarks, approval, rejection reason enforcement)
  const admin = Engine.getProfiles().find((p) => p.role === 'admin');
  const dept = Engine.getDepartments().find((d) => d.code === 'CSE') || Engine.addDepartment('CSE', 'Computer Science & Engineering', admin.id);

  const fac = await api.provisionStaff({
    fullName: 'Prof. NoRemarks Test',
    email: 'norem.fac@cauvery.edu.in',
    role: 'faculty',
    departmentId: dept.id,
    designation: 'Assistant Professor',
    password: 'Faculty@Pass2026!',
  }, admin.id);

  const sub1 = Engine.createSubject({
    code: 'NR501',
    name: 'Compiler Design NR',
    departmentId: dept.id,
    departmentName: dept.name,
    semester: 5,
    academicYear: '2026-2027',
  });
  const sub2 = Engine.createSubject({
    code: 'NR502',
    name: 'Cloud Computing NR',
    departmentId: dept.id,
    departmentName: dept.name,
    semester: 5,
    academicYear: '2026-2027',
  });

  await api.saveTeacherSubjectAssignmentsBatch({
    facultyId: fac.id,
    departmentId: dept.id,
    academicYear: '2026-2027',
    semester: 5,
    subjects: [
      { subjectName: sub1.name, subjectCode: sub1.code },
      { subjectName: sub2.name, subjectCode: sub2.code },
    ],
    adminId: admin.id,
  });

  const stu = await api.registerStudent({
    fullName: 'Student NoRemarks',
    studentId: '1CR24CS650',
    departmentId: dept.id,
    semester: 5,
    academicYear: '2026-2027',
    password: 'Student@Pass2026!',
  });

  const req = await api.createNoDueRequest({
    studentId: stu.id,
    academicYear: '2026-2027',
    semester: 5,
    subjectAssignments: [
      { subject_id: sub1.id, subject_name: sub1.name, faculty_id: fac.id },
      { subject_id: sub2.id, subject_name: sub2.name, faculty_id: fac.id },
    ],
  });

  const initialDash = await api.getFacultyDashboardData(fac.id);
  const task1 = initialDash.pendingSubjectTasks.find((t) => t.request_id === req.id && t.subject_name === sub1.name);
  const task2 = initialDash.pendingSubjectTasks.find((t) => t.request_id === req.id && t.subject_name === sub2.name);

  // Enter & save attendance WITHOUT remarks -> percentage auto-calculated
  const saved1 = await api.recordSubjectAttendance({
    subjectRecordId: task1.id,
    classesHeld: 40,
    classesAttended: 36,
    facultyId: fac.id,
  });
  check(
    'Attendance saved without remarks and percentage calculated (36/40 = 90%)',
    saved1.subjectRecord.status === 'ENTERED' && saved1.subjectRecord.attendance_percentage === 90
  );

  // Approve subject 1 directly -> appears in Completed Subject Approvals
  await api.approveSubjectAttendance(task1.id, fac.id);
  const dashAfterApprove = await api.getFacultyDashboardData(fac.id);
  check(
    'Approved task moves from Pending to Completed Subject Approvals',
    dashAfterApprove.completedSubjectTasks.some((t) => t.id === task1.id && t.approval_status === 'APPROVED') &&
      !dashAfterApprove.pendingSubjectTasks.some((t) => t.id === task1.id)
  );

  // Save attendance on subject 2 -> verify rejection validation still enforces reason & Other explanation
  await api.recordSubjectAttendance({
    subjectRecordId: task2.id,
    classesHeld: 40,
    classesAttended: 24,
    facultyId: fac.id,
  });

  await expectError('Blocks rejection without a rejection reason category', () =>
    api.processSubjectTeacherDecision({
      subjectRecordId: task2.id,
      facultyId: fac.id,
      decision: 'REJECT',
    })
  );

  await expectError('Blocks "Other" rejection without explanation', () =>
    api.processSubjectTeacherDecision({
      subjectRecordId: task2.id,
      facultyId: fac.id,
      decision: 'REJECT',
      rejectionCategory: 'other',
      remarks: '   ',
    })
  );

  const rejected2 = await api.processSubjectTeacherDecision({
    subjectRecordId: task2.id,
    facultyId: fac.id,
    decision: 'REJECT',
    rejectionCategory: 'no_assignment',
  });
  const dashAfterReject = await api.getFacultyDashboardData(fac.id);
  check(
    'Subject rejection saves rejection reason and moves task to Rejected table',
    rejected2.subjectRecord.approval_status === 'REJECTED' &&
      dashAfterReject.rejectedSubjectTasks.some((t) => t.id === task2.id) &&
      dashAfterReject.teacherDecisions.some((d) => d.subject_record_id === task2.id && d.rejection_category === 'no_assignment')
  );

  console.log(`\n=== SUMMARY: ${passed} Passed, ${failed} Failed ===`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Unhandled error:', err);
  process.exit(1);
});
