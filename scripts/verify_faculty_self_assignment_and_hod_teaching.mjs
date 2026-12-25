// ==============================================================================
// VERIFICATION SUITE: FACULTY SELF-ASSIGNMENT, HOD TEACHING ROLE & DASHBOARDS
// Covers all 10 scenarios + catalog restrictions, duplicate/inactive/unverified
// guards, active-request removal locks, audit logs, Admin source attribution,
// separate HOD Teaching vs Final Clearance dashboards, and count isolation.
// ==============================================================================

import fs from 'fs';
import path from 'path';
import { api } from '../src/services/api.ts';
import { Engine, initializeEngine } from '../src/services/store.ts';

let passed = 0;
let failed = 0;

function check(label, condition, detail = '') {
  if (condition) {
    console.log(`PASS: ${label}`);
    passed++;
  } else {
    console.error(`FAIL: ${label}${detail ? ' -> ' + detail : ''}`);
    failed++;
  }
}

async function expectError(label, fn) {
  try {
    await fn();
    console.error(`FAIL: ${label} -> expected error, but succeeded`);
    failed++;
  } catch (err) {
    console.log(`PASS: ${label} (${err.message})`);
    passed++;
  }
}

async function run() {
  console.log('=== VERIFY FACULTY SELF-ASSIGNMENT & HOD TEACHING RESPONSIBILITIES ===\n');

  initializeEngine();

  // UI/Component structure assertions
  const facDashSrc = fs.readFileSync(path.resolve('src/pages/FacultyDashboard.tsx'), 'utf-8');
  const hodDashSrc = fs.readFileSync(path.resolve('src/pages/HodDashboard.tsx'), 'utf-8');
  const selfPanelSrc = fs.readFileSync(path.resolve('src/components/MyTeachingSubjectsPanel.tsx'), 'utf-8');
  const adminPanelSrc = fs.readFileSync(path.resolve('src/components/TeacherAcademicAssignmentPanel.tsx'), 'utf-8');

  check(
    'FacultyDashboard includes My Teaching Subjects section & embeddedTeachingMode for HOD',
    facDashSrc.includes('MyTeachingSubjectsPanel') &&
      facDashSrc.includes('My Teaching Subjects') &&
      facDashSrc.includes('embeddedTeachingMode') &&
      selfPanelSrc.includes('Select Subject from Catalog')
  );
  check(
    'HodDashboard renders two separate sections: Dashboard A Teaching & Dashboard B HOD Final Clearance cleanly',
    hodDashSrc.includes('Dashboard A: Teaching / Subject Approval') &&
      hodDashSrc.includes('Dashboard B: HOD Final Clearance') &&
      hodDashSrc.includes('<FacultyDashboard') &&
      !hodDashSrc.includes('Overall Request Status') &&
      !hodDashSrc.includes('Pending Faculty Review')
  );
  check(
    'Admin assignment table shows Self-Added vs Admin creator attribution & includes verified HODs',
    adminPanelSrc.includes('Self-Added') &&
      adminPanelSrc.includes('Assigned By') &&
      adminPanelSrc.includes("p.role === 'hod'")
  );

  const admin =
    Engine.getProfiles().find((p) => p.role === 'admin' && p.is_active) ||
    Engine.bootstrapInitialAdmin('admin@gmail.com', 'AdminPass@2026!');
  const depts = Engine.getDepartments();
  const iseDept = depts.find((d) => d.code === 'ISE');
  const cseDept = depts.find((d) => d.code === 'CSE');

  // Seed Institutional Subject Catalog entries
  const subCN = await api.createSubject({
    code: 'BIS502',
    name: 'Computer Networks',
    departmentId: iseDept.id,
    departmentName: iseDept.name,
    semester: 5,
    academicYear: '2026-2027',
  });
  const subAI = await api.createSubject({
    code: 'BIS503',
    name: 'Artificial Intelligence',
    departmentId: iseDept.id,
    departmentName: iseDept.name,
    semester: 5,
    academicYear: '2026-2027',
  });
  const subDBMS = await api.createSubject({
    code: 'BIS504',
    name: 'Database Management Systems',
    departmentId: iseDept.id,
    departmentName: iseDept.name,
    semester: 5,
    academicYear: '2026-2027',
  });
  const subMistake = await api.createSubject({
    code: 'BIS509',
    name: 'Compiler Electives',
    departmentId: iseDept.id,
    departmentName: iseDept.name,
    semester: 5,
    academicYear: '2026-2027',
  });
  const cseSub = await api.createSubject({
    code: 'BCS502',
    name: 'Computer Networks (CSE)',
    departmentId: cseDept.id,
    departmentName: cseDept.name,
    semester: 5,
    academicYear: '2026-2027',
  });

  // Provision verified & unverified staff, plus Library, Accounts, and Lab staff for full clearance test
  const facVerified = await api.provisionStaff(
    {
      fullName: 'Prof. Arjun Faculty',
      email: `arjun.self.${Date.now()}@cauvery.edu.in`,
      role: 'faculty',
      departmentId: iseDept.id,
      designation: 'Assistant Professor',
      password: 'Teacher@Pass2026!',
      academicYear: '2026-2027',
    },
    admin.id
  );
  const facPeer = await api.provisionStaff(
    {
      fullName: 'Prof. Kavitha Peer',
      email: `kavitha.peer.${Date.now()}@cauvery.edu.in`,
      role: 'faculty',
      departmentId: iseDept.id,
      designation: 'Associate Professor',
      password: 'Teacher@Pass2026!',
      academicYear: '2026-2027',
    },
    admin.id
  );
  const hodDual = await api.provisionStaff(
    {
      fullName: 'Shivani Ms',
      email: `shivani.hodteach.${Date.now()}@cauvery.edu.in`,
      role: 'hod',
      departmentId: iseDept.id,
      designation: 'Head of Department (ISE)',
      password: 'HodPassword@2026!',
      academicYear: '2026-2027',
    },
    admin.id
  );
  const facUnverified = await api.registerStaff({
    fullName: 'Unverified Self Applicant',
    staffId: `CIT-UNVER-${Date.now().toString().slice(-4)}`,
    email: `unver.self.${Date.now()}@cauvery.edu.in`,
    requestedRole: 'faculty',
    departmentId: iseDept.id,
    designation: 'Lecturer',
    password: 'Teacher@Pass2026!',
    confirmPassword: 'Teacher@Pass2026!',
  });

  const libStaff = await api.provisionStaff(
    { fullName: 'Central Librarian Test', email: `lib.self.${Date.now()}@cauvery.edu.in`, role: 'library_staff', departmentId: iseDept.id, password: 'Staff@Pass2026!' },
    admin.id
  );
  const accStaff = await api.provisionStaff(
    { fullName: 'Central Accounts Test', email: `acc.self.${Date.now()}@cauvery.edu.in`, role: 'accounts_staff', departmentId: iseDept.id, password: 'Staff@Pass2026!' },
    admin.id
  );
  const labStaff = await api.provisionStaff(
    { fullName: 'ISE Lab Staff Test', email: `lab.self.${Date.now()}@cauvery.edu.in`, role: 'lab_staff', departmentId: iseDept.id, password: 'Staff@Pass2026!' },
    admin.id
  );

  // Admin assigns DBMS to Peer faculty (so Admin vs Self attribution is testable)
  const adminAssignDbms = await api.assignTeacherSubject({
    facultyId: facVerified.id,
    departmentId: iseDept.id,
    academicYear: '2026-2027',
    semester: 5,
    subjectId: subDBMS.id,
    subjectName: subDBMS.name,
    adminId: admin.id,
  });

  // TEST 1: Faculty self-adds CN from Subject Catalog
  const selfCn = await api.addSelfTeachingSubject({
    staffId: facVerified.id,
    subjectId: subCN.id,
    departmentId: iseDept.id,
    semester: 5,
    academicYear: '2026-2027',
  });
  check(
    'Scenario 1: Verified faculty adds catalog subject CN cleanly with audit attribution',
    selfCn.subject_name === 'Computer Networks' &&
      selfCn.assignment_source === 'faculty_self' &&
      selfCn.assigned_by === facVerified.id &&
      Engine.getAuditLogs().some(
        (l) =>
          l.action === 'ADD_SELF_TEACHING_SUBJECT' &&
          l.entity_id === selfCn.id &&
          l.user_id === facVerified.id
      )
  );

  // Check Admin sees Admin-assigned vs Self-Added distinction
  const allMappings = await api.getStaffSubjectAssignments();
  const dbAdminMapping = allMappings.find((a) => a.id === adminAssignDbms.id);
  const dbSelfMapping = allMappings.find((a) => a.id === selfCn.id);
  check(
    'Admin distinguishes Admin-created assignments vs Faculty/HOD Self-Added assignments',
    dbAdminMapping?.assignment_source === 'admin' && dbSelfMapping?.assignment_source === 'faculty_self'
  );

  // Guards: Outside catalog / mismatched dept/sem/yr / unverified / inactive / duplicate
  await expectError('Scenario 2a: Blocks non-catalog subject ID outside existing catalog', () =>
    api.addSelfTeachingSubject({
      staffId: facVerified.id,
      subjectId: 'non-existent-subject-id',
      departmentId: iseDept.id,
      semester: 5,
      academicYear: '2026-2027',
    })
  );
  await expectError('Scenario 2b: Blocks wrong semester mismatch against catalog subject', () =>
    api.addSelfTeachingSubject({
      staffId: facVerified.id,
      subjectId: subCN.id,
      departmentId: iseDept.id,
      semester: 3,
      academicYear: '2026-2027',
    })
  );
  await expectError('Scenario 2c: Blocks wrong branch mismatch against catalog subject', () =>
    api.addSelfTeachingSubject({
      staffId: facVerified.id,
      subjectId: cseSub.id,
      departmentId: iseDept.id,
      semester: 5,
      academicYear: '2026-2027',
    })
  );
  await expectError('Scenario 2d: Unverified staff cannot self-assign teaching subjects', () =>
    api.addSelfTeachingSubject({
      staffId: facUnverified.id,
      subjectId: subCN.id,
      departmentId: iseDept.id,
      semester: 5,
      academicYear: '2026-2027',
    })
  );
  await expectError('Scenario 2e: Duplicate self-assignment for same subject/branch/sem/year rejected', () =>
    api.addSelfTeachingSubject({
      staffId: facVerified.id,
      subjectId: subCN.id,
      departmentId: iseDept.id,
      semester: 5,
      academicYear: '2026-2027',
    })
  );

  // Unused incorrect self-added assignment CAN be removed cleanly (whereas Admin-assigned CANNOT be self-removed)
  const selfMistake = await api.addSelfTeachingSubject({
    staffId: facVerified.id,
    subjectId: subMistake.id,
    departmentId: iseDept.id,
    semester: 5,
    academicYear: '2026-2027',
  });
  await expectError('Faculty cannot self-remove an Admin-assigned subject', () =>
    api.removeSelfTeachingSubject({ assignmentId: adminAssignDbms.id, staffId: facVerified.id })
  );
  await api.removeSelfTeachingSubject({ assignmentId: selfMistake.id, staffId: facVerified.id });
  check(
    'Unused incorrect self-added assignment removed cleanly and audited',
    !(await api.getTeacherAssignedSubjects(facVerified.id)).some((a) => a.id === selfMistake.id) &&
      Engine.getAuditLogs().some((l) => l.action === 'REMOVE_SELF_TEACHING_SUBJECT' && l.entity_id === selfMistake.id)
  );

  // Also test inactive staff blocked
  Engine.updateProfileStatus(facVerified.id, false, admin.id);
  await expectError('Inactive faculty blocked from adding teaching subjects', () =>
    api.addSelfTeachingSubject({
      staffId: facVerified.id,
      subjectId: subAI.id,
      departmentId: iseDept.id,
      semester: 5,
      academicYear: '2026-2027',
    })
  );
  Engine.updateProfileStatus(facVerified.id, true, admin.id);

  // Peer faculty teaches Mistake subject so all 4 catalog subjects have teachers if needed (we'll pick CN, AI, DBMS, Mistake)
  await api.assignTeacherSubject({
    facultyId: facPeer.id,
    departmentId: iseDept.id,
    academicYear: '2026-2027',
    semester: 5,
    subjectId: subMistake.id,
    subjectName: subMistake.name,
    adminId: admin.id,
  });

  // TEST 5 & 6: HOD adds AI as their own teaching subject (single account: HOD + Teaching)
  const hodSelfAi = await api.addSelfTeachingSubject({
    staffId: hodDual.id,
    subjectId: subAI.id,
    departmentId: iseDept.id,
    semester: 5,
    academicYear: '2026-2027',
  });
  check(
    'Scenario 5: Active verified HOD adds catalog subject AI with hod_self source attribution',
    hodSelfAi.faculty_id === hodDual.id &&
      hodSelfAi.subject_name === 'Artificial Intelligence' &&
      hodSelfAi.assignment_source === 'hod_self' &&
      hodSelfAi.staff_role === 'hod'
  );

  // TEST 3 & 4: Matching ISE student sees self-added CN & HOD's AI; CSE student does NOT
  const iseStudent = await api.registerStudent({
    fullName: 'Nikhil ISE Dual',
    studentId: `4CA24IS3${Math.floor(10 + Math.random() * 89)}`,
    email: `nikhil.isedual.${Date.now()}@cauvery.edu.in`,
    departmentId: iseDept.id,
    semester: 5,
    academicYear: '2026-2027',
    password: 'Student@Pass2026!',
  });
  const cseStudent = await api.registerStudent({
    fullName: 'Priya CSE Only',
    studentId: `4CA24CS3${Math.floor(10 + Math.random() * 89)}`,
    email: `priya.cseonly.${Date.now()}@cauvery.edu.in`,
    departmentId: cseDept.id,
    semester: 5,
    academicYear: '2026-2027',
    password: 'Student@Pass2026!',
  });

  const iseEligible = await api.getSubjectsWithEligibleTeachers(iseDept.id, 5, '2026-2027');
  const cseEligible = await api.getSubjectsWithEligibleTeachers(cseDept.id, 5, '2026-2027');

  const iseCnEntry = iseEligible.find((e) => e.subject.id === subCN.id);
  const iseAiEntry = iseEligible.find((e) => e.subject.id === subAI.id);
  check(
    'Scenario 3: ISE Sem 5 student sees self-added CN faculty AND HOD teaching AI without email exposure',
    Boolean(iseCnEntry?.teachers.some((t) => t.id === facVerified.id)) &&
      Boolean(iseAiEntry?.teachers.some((t) => t.id === hodDual.id)) &&
      !JSON.stringify(iseEligible).includes('@cauvery.edu.in')
  );
  check(
    'Scenario 4: CSE Sem 5 student CANNOT see ISE self-added CN or HOD AI assignments',
    !cseEligible.some((e) => e.teachers.some((t) => t.id === facVerified.id || t.id === hodDual.id))
  );

  // Submit ISE student request across all applicable ISE Sem 5 subjects
  const selections = iseEligible
    .filter((e) => e.teachers.length > 0)
    .map((e) => {
      if (e.subject.id === subCN.id || e.subject.id === subDBMS.id) {
        return { subject_id: e.subject.id, subject_code: e.subject.code, subject_name: e.subject.name, faculty_id: facVerified.id };
      }
      if (e.subject.id === subAI.id) {
        return { subject_id: e.subject.id, subject_code: e.subject.code, subject_name: e.subject.name, faculty_id: hodDual.id };
      }
      return { subject_id: e.subject.id, subject_code: e.subject.code, subject_name: e.subject.name, faculty_id: e.teachers[0].id };
    });

  const req = await api.createNoDueRequest({
    studentId: iseStudent.id,
    department: iseDept.id,
    academicYear: '2026-2027',
    semester: 5,
    subjectAssignments: selections,
  });

  // Cannot remove self-added subject while used in active request!
  let blockedActiveRemovalMsg = '';
  try {
    await api.removeSelfTeachingSubject({ assignmentId: selfCn.id, staffId: facVerified.id });
  } catch (err) {
    blockedActiveRemovalMsg = err.message || '';
  }
  check(
    'Self-added subject CN cannot be removed while used in an active clearance request',
    blockedActiveRemovalMsg.includes('Removal Blocked'),
    blockedActiveRemovalMsg
  );

  // TEST 6 & 7: HOD Dashboard A (Teaching) vs Dashboard B (Final Clearance) separation
  const hodTeachingView = await api.getFacultyDashboardData(hodDual.id);
  const hodFinalView = await api.getHodDashboardData(hodDual.id);

  check(
    'Scenario 6 & 7: HOD Dashboard A shows ONLY AI (1 subject); Dashboard B shows full final clearance view',
    hodTeachingView.pendingSubjectTasks.filter((t) => t.request_id === req.id).length === 1 &&
      hodTeachingView.pendingSubjectTasks.find((t) => t.request_id === req.id)?.subject_name === 'Artificial Intelligence' &&
      !JSON.stringify(hodTeachingView.academicRecords).includes('Computer Networks') &&
      hodFinalView.some((r) => r.id === req.id)
  );

  // Regular faculty still BLOCKED from HOD final clearance
  await expectError('Regular teaching faculty blocked from HOD Final Clearance permission', () =>
    api.processHodFinalClearance({ requestId: req.id, hodId: facVerified.id, decision: 'approve', remarks: 'Unauthorized' })
  );

  // HOD CANNOT enter or approve another teacher's subject (CN belonging to Prof. Arjun)
  const arjunCnTask = (await api.getFacultyDashboardData(facVerified.id)).pendingSubjectTasks.find(
    (s) => s.request_id === req.id && s.subject_name === 'Computer Networks'
  );
  await expectError('HOD cannot enter attendance for another teacher subject (CN)', () =>
    api.recordSubjectAttendance({ subjectRecordId: arjunCnTask.id, classesHeld: 50, classesAttended: 48, facultyId: hodDual.id })
  );

  // TEST 8: HOD enters attendance and approves AI on Dashboard A
  const hodAiTask = hodTeachingView.pendingSubjectTasks.find((s) => s.request_id === req.id && s.subject_name === 'Artificial Intelligence');
  await api.recordSubjectAttendance({
    subjectRecordId: hodAiTask.id,
    classesHeld: 50,
    classesAttended: 47,
    facultyId: hodDual.id,
  });
  await api.approveSubjectAttendance(hodAiTask.id, hodDual.id, 'AI approved by HOD as subject teacher');

  const hodTeachAfterAi = await api.getFacultyDashboardData(hodDual.id);
  const reqAfterHodAi = Engine.getRequestById(req.id);
  check(
    'Scenario 8: Approving AI shows 1/1 APPROVED/COMPLETED in HOD Teaching Dashboard without granting HOD Final Clearance',
    hodTeachAfterAi.independentRequestStatuses[req.id]?.my_subjects_approved === 1 &&
      hodTeachAfterAi.independentRequestStatuses[req.id]?.my_subjects_total === 1 &&
      hodTeachAfterAi.independentRequestStatuses[req.id]?.teacher_status === 'APPROVED' &&
      reqAfterHodAi.hod_status === 'PENDING' &&
      reqAfterHodAi.faculty_status === 'PENDING' &&
      reqAfterHodAi.status === 'PENDING_FACULTY_REVIEW'
  );

  // HOD still blocked from granting Final Clearance while remaining faculty & departments are pending
  await expectError('HOD Final Clearance still blocked until remaining teachers & Library/Accounts/Lab finish', () =>
    api.processHodFinalClearance({ requestId: req.id, hodId: hodDual.id, decision: 'approve', remarks: 'Too early' })
  );

  // Complete remaining subject teachers (Prof. Arjun CN + DBMS, Prof. Kavitha Compiler Electives, etc.)
  const remainingSubs = Engine.getSubjectAttendanceForStudent(iseStudent.id, req.id).filter(
    (s) => s.approval_status !== 'APPROVED'
  );
  for (const s of remainingSubs) {
    await api.recordSubjectAttendance({
      subjectRecordId: s.id,
      classesHeld: 50,
      classesAttended: 46,
      facultyId: s.faculty_id,
    });
    await api.approveSubjectAttendance(s.id, s.faculty_id, 'Approved');
  }

  // Approve Library, Accounts, Lab independently
  const clearanceItems = Engine.getClearanceItems(req.id);
  const libItem = clearanceItems.find((c) => c.authority === 'library');
  const accItem = clearanceItems.find((c) => c.authority === 'accounts');
  const labItem = clearanceItems.find((c) => c.authority === 'lab');

  await api.processLibraryDecision({ itemId: libItem.id, reviewerId: libStaff.id, decision: 'approve', remarks: 'Library OK' });
  await api.processAccountsDecision({ itemId: accItem.id, reviewerId: accStaff.id, decision: 'approve', remarks: 'Accounts OK' });
  await api.processLabDecision({ itemId: labItem.id, reviewerId: labStaff.id, decision: 'approve', remarks: 'Lab OK' });

  // TEST 9: Grant Final Clearance in HOD Dashboard B -> verify subject approval records remain completely unmodified
  const aiSubBeforeHodFinal = Engine.getSubjectAttendanceForStudent(iseStudent.id, req.id).find((s) => s.id === hodAiTask.id);
  const clearedReq = await api.processHodFinalClearance({
    requestId: req.id,
    hodId: hodDual.id,
    decision: 'approve',
    remarks: 'All 4 stages verified.',
  });
  const aiSubAfterHodFinal = Engine.getSubjectAttendanceForStudent(iseStudent.id, req.id).find((s) => s.id === hodAiTask.id);

  check(
    'Scenario 9 & 10: HOD Final Clearance issues CLEARED + Verification ID without modifying subject approval records',
    clearedReq.status === 'CLEARED' &&
      clearedReq.hod_status === 'APPROVED' &&
      Boolean(clearedReq.verification_id) &&
      aiSubAfterHodFinal.approval_status === 'APPROVED' &&
      aiSubAfterHodFinal.approved_at === aiSubBeforeHodFinal.approved_at &&
      aiSubAfterHodFinal.classes_attended === 47
  );

  // Removing historical self-assignment now (only affects future requests; existing cleared req keeps its records)
  await api.removeSelfTeachingSubject({ assignmentId: selfCn.id, staffId: facVerified.id });
  const clearedReqSubs = Engine.getSubjectAttendanceForStudent(iseStudent.id, req.id);
  check(
    'Removing assignment after request clears does not modify historical student request or subject attendance records',
    clearedReqSubs.some((s) => s.subject_name === 'Computer Networks' && s.approval_status === 'APPROVED')
  );

  console.log(`\n=== SUMMARY: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
