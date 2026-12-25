// ==============================================================================
// VERIFICATION SUITE: CREATE NEW SUBJECT REQUESTS & ADMIN CATALOG APPROVAL
// Tests all 11 scenarios + security, duplicate-code prevention, Admin approval
// & rejection workflows, automatic Faculty-Created / Admin-Approved assignment,
// multi-teacher assignment on new subject, student visibility isolation, and
// HOD teaching request vs separate Final Clearance permissions.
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
  console.log('=== VERIFY CREATE NEW SUBJECT WHEN MISSING FROM SUBJECT CATALOG ===\n');

  initializeEngine();

  // Component & UI structure checks
  const selfPanelSrc = fs.readFileSync(path.resolve('src/components/MyTeachingSubjectsPanel.tsx'), 'utf-8');
  const adminPanelSrc = fs.readFileSync(path.resolve('src/components/NewSubjectRequestsPanel.tsx'), 'utf-8');
  const adminDashSrc = fs.readFileSync(path.resolve('src/pages/AdminDashboard.tsx'), 'utf-8');
  const assignPanelSrc = fs.readFileSync(path.resolve('src/components/TeacherAcademicAssignmentPanel.tsx'), 'utf-8');

  check(
    'MyTeachingSubjectsPanel provides Select Existing Subject and + Create New Subject options with 5-field form',
    selfPanelSrc.includes('Select Existing Subject') &&
      selfPanelSrc.includes('+ Create New Subject') &&
      selfPanelSrc.includes('Subject Name') &&
      selfPanelSrc.includes('Subject Code') &&
      selfPanelSrc.includes('Department / Branch') &&
      selfPanelSrc.includes('Academic Year') &&
      selfPanelSrc.includes('Semester') &&
      selfPanelSrc.includes('Faculty-Created / Admin-Approved')
  );
  check(
    'AdminDashboard integrates New Subject Requests panel with duplicate check, Approve, Reject & attribution',
    adminDashSrc.includes('New Subject Requests') &&
      adminDashSrc.includes('NewSubjectRequestsPanel') &&
      adminPanelSrc.includes('Pending Admin Approval') &&
      adminPanelSrc.includes('Duplicate') &&
      adminPanelSrc.includes('Reject New Subject Request') &&
      assignPanelSrc.includes('Faculty-Created / Admin-Approved')
  );

  const admin =
    Engine.getProfiles().find((p) => p.role === 'admin' && p.is_active) ||
    Engine.bootstrapInitialAdmin('admin@gmail.com', 'AdminPass@2026!');
  const depts = Engine.getDepartments();
  const iseDept = depts.find((d) => d.code === 'ISE');
  const cseDept = depts.find((d) => d.code === 'CSE');

  // Seed 1 existing subject in catalog (Computer Networks - BIS502)
  const existingCn = await api.createSubject({
    code: 'BIS502',
    name: 'Computer Networks',
    departmentId: iseDept.id,
    departmentName: iseDept.name,
    semester: 5,
    academicYear: '2026-2027',
  });

  // Provision verified faculty, peer verified faculty, unverified faculty, and verified HOD
  const facReq = await api.provisionStaff(
    {
      fullName: 'Prof. Nikitha ISE',
      email: `nikitha.newsub.${Date.now()}@cauvery.edu.in`,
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
      fullName: 'Prof. Vikram ISE',
      email: `vikram.newsub.${Date.now()}@cauvery.edu.in`,
      role: 'faculty',
      departmentId: iseDept.id,
      designation: 'Associate Professor',
      password: 'Teacher@Pass2026!',
      academicYear: '2026-2027',
    },
    admin.id
  );
  const hodUser = await api.provisionStaff(
    {
      fullName: 'Shivani Ms',
      email: `shivani.hodnewsub.${Date.now()}@cauvery.edu.in`,
      role: 'hod',
      departmentId: iseDept.id,
      designation: 'HOD (ISE)',
      password: 'HodPassword@2026!',
      academicYear: '2026-2027',
    },
    admin.id
  );
  const unverifiedFac = await api.registerStaff({
    fullName: 'Unverified Subject Req Staff',
    staffId: `CIT-UNVSUB-${Date.now().toString().slice(-4)}`,
    email: `unver.newsub.${Date.now()}@cauvery.edu.in`,
    requestedRole: 'faculty',
    departmentId: iseDept.id,
    designation: 'Lecturer',
    password: 'Teacher@Pass2026!',
    confirmPassword: 'Teacher@Pass2026!',
  });

  // Scenario 1: Faculty selects & assigns existing catalog subject CN cleanly
  const selfCnAssign = await api.addSelfTeachingSubject({
    staffId: facReq.id,
    subjectId: existingCn.id,
    departmentId: iseDept.id,
    semester: 5,
    academicYear: '2026-2027',
  });
  check(
    'Scenario 1: Faculty searches & self-assigns existing catalog subject Computer Networks cleanly',
    selfCnAssign.subject_id === existingCn.id && selfCnAssign.faculty_id === facReq.id
  );

  // Scenario 2 & 3: Faculty requests missing subject "Artificial Intelligence" (ISE503) & duplicate/auth checks
  await expectError('Scenario 3a: Duplicate code against existing catalog (BIS502) is rejected', () =>
    api.requestNewCatalogSubject({
      staffId: facReq.id,
      subjectName: 'Another Subject Name',
      subjectCode: 'BIS502',
      departmentId: iseDept.id,
      academicYear: '2026-2027',
      semester: 5,
    })
  );
  await expectError('Security: Unverified faculty blocked from requesting new catalog subject', () =>
    api.requestNewCatalogSubject({
      staffId: unverifiedFac.id,
      subjectName: 'Artificial Intelligence',
      subjectCode: 'ISE503',
      departmentId: iseDept.id,
      academicYear: '2026-2027',
      semester: 5,
    })
  );

  const aiReq = await api.requestNewCatalogSubject({
    staffId: facReq.id,
    subjectName: 'Artificial Intelligence',
    subjectCode: 'ISE503',
    departmentId: iseDept.id,
    academicYear: '2026–2027', // en-dash variant handled cleanly
    semester: 5,
  });

  check(
    'Scenario 2: Missing subject request saved as PENDING_ADMIN_APPROVAL with requester & audit log',
    aiReq.status === 'PENDING_ADMIN_APPROVAL' &&
      aiReq.subject_code === 'ISE503' &&
      aiReq.subject_name === 'Artificial Intelligence' &&
      aiReq.academic_year === '2026-2027' &&
      aiReq.requested_by_id === facReq.id &&
      Engine.getAuditLogs().some((l) => l.action === 'REQUEST_NEW_SUBJECT' && l.entity_id === aiReq.id)
  );

  await expectError('Scenario 3b: Duplicate code against pending Admin approval request (ISE503) is rejected', () =>
    api.requestNewCatalogSubject({
      staffId: facPeer.id,
      subjectName: 'AI Duplicate Request',
      subjectCode: 'ise503',
      departmentId: iseDept.id,
      academicYear: '2026-2027',
      semester: 5,
    })
  );

  // Register a matching ISE Sem 5 student + CSE Sem 5 student + ISE Sem 3 student
  const iseSem5Student = await api.registerStudent({
    fullName: 'Aarav ISE Sem5',
    studentId: `4CA24IS4${Math.floor(10 + Math.random() * 89)}`,
    email: `aarav.isesem5.${Date.now()}@cauvery.edu.in`,
    departmentId: iseDept.id,
    semester: 5,
    academicYear: '2026-2027',
    password: 'Student@Pass2026!',
  });
  const cseSem5Student = await api.registerStudent({
    fullName: 'Riya CSE Sem5',
    studentId: `4CA24CS4${Math.floor(10 + Math.random() * 89)}`,
    email: `riya.csesem5.${Date.now()}@cauvery.edu.in`,
    departmentId: cseDept.id,
    semester: 5,
    academicYear: '2026-2027',
    password: 'Student@Pass2026!',
  });
  const iseSem3Student = await api.registerStudent({
    fullName: 'Kiran ISE Sem3',
    studentId: `4CA25IS1${Math.floor(10 + Math.random() * 89)}`,
    email: `kiran.isesem3.${Date.now()}@cauvery.edu.in`,
    departmentId: iseDept.id,
    semester: 3,
    academicYear: '2026-2027',
    password: 'Student@Pass2026!',
  });

  // Unapproved subject must NOT appear in catalog or student selection!
  const beforeApproveCatalog = await api.getSubjects(iseDept.id, 5, '2026-2027');
  const beforeApproveStudentEntries = await api.getSubjectsWithEligibleTeachers(
    iseSem5Student.department_id || iseSem5Student.department,
    5,
    '2026-2027'
  );
  check(
    'Unapproved pending subject does NOT appear in official catalog or student New Request selection',
    !beforeApproveCatalog.some((s) => s.code === 'ISE503') &&
      !beforeApproveStudentEntries.some((e) => e.subject.code === 'ISE503')
  );

  // Scenario 4: Admin receives notification & sees pending request; non-admin blocked from approving
  const adminDashBefore = await api.getAdminDashboardData();
  const adminNotifs = await api.getNotifications(admin.id);
  check(
    'Scenario 4: Admin receives notification and sees request in New Subject Requests queue',
    adminDashBefore.subjectCreationRequests.some(
      (r) => r.id === aiReq.id && r.status === 'PENDING_ADMIN_APPROVAL'
    ) && adminNotifs.some((n) => n.message.includes('ISE503'))
  );

  await expectError('Security: Faculty blocked from self-approving catalog subject request', () =>
    api.approveNewSubjectRequest({ requestId: aiReq.id, adminId: facReq.id })
  );
  await expectError('Security: Student blocked from inspecting faculty/admin subject creation requests', async () =>
    api.getSubjectCreationRequests({ requesterId: iseSem5Student.id })
  );

  // Test rejection workflow with mandatory reason on a separate request
  const badSubReq = await api.requestNewCatalogSubject({
    staffId: facReq.id,
    subjectName: 'Obsolete Syllabus Subject',
    subjectCode: 'ISE599',
    departmentId: iseDept.id,
    academicYear: '2026-2027',
    semester: 5,
  });
  await expectError('Rejecting subject request without reason is blocked', () =>
    api.rejectNewSubjectRequest({ requestId: badSubReq.id, adminId: admin.id, reason: '   ' })
  );
  const rejectedRes = await api.rejectNewSubjectRequest({
    requestId: badSubReq.id,
    adminId: admin.id,
    reason: 'Discontinued under 2026 scheme.',
  });
  check(
    'Admin rejects invalid subject request with reason; never enters catalog or student view',
    rejectedRes.status === 'REJECTED' &&
      rejectedRes.rejection_reason === 'Discontinued under 2026 scheme.' &&
      !(await api.getSubjects(iseDept.id, 5, '2026-2027')).some((s) => s.code === 'ISE599') &&
      Engine.getAuditLogs().some((l) => l.action === 'REJECT_NEW_SUBJECT_REQUEST' && l.entity_id === badSubReq.id)
  );

  // Scenario 5, 6 & 7: Admin approves ISE503 -> added to official catalog + Faculty-Created / Admin-Approved auto-assignment
  const approvedRes = await api.approveNewSubjectRequest({
    requestId: aiReq.id,
    adminId: admin.id,
  });
  const afterApproveCatalog = await api.getSubjects(iseDept.id, 5, '2026-2027');
  const facAssignmentsAfterApprove = await api.getTeacherAssignedSubjects(facReq.id);

  check(
    'Scenario 5 & 6: Admin approval adds ISE503 to official institutional Subject Catalog (is_catalog = true)',
    approvedRes.request.status === 'APPROVED' &&
      approvedRes.subject.code === 'ISE503' &&
      approvedRes.subject.is_catalog === true &&
      afterApproveCatalog.some((s) => s.id === approvedRes.subject.id && s.code === 'ISE503')
  );
  check(
    'Scenario 7: Requesting faculty auto-assigned with Faculty-Created / Admin-Approved attribution & audit log',
    approvedRes.assignment.faculty_id === facReq.id &&
      approvedRes.assignment.assignment_source === 'faculty_created_approved' &&
      facAssignmentsAfterApprove.some(
        (a) =>
          a.subject_id === approvedRes.subject.id &&
          a.assignment_source === 'faculty_created_approved'
      ) &&
      Engine.getAuditLogs().some((l) => l.action === 'APPROVE_NEW_SUBJECT_REQUEST' && l.entity_id === aiReq.id)
  );

  // Scenario 8: Another eligible verified teacher (Prof. Vikram ISE) can also be assigned to ISE503
  const peerSelfAiAssign = await api.addSelfTeachingSubject({
    staffId: facPeer.id,
    subjectId: approvedRes.subject.id,
    departmentId: iseDept.id,
    semester: 5,
    academicYear: '2026-2027',
  });
  check(
    'Scenario 8: Other eligible teachers can also be assigned to newly approved subject ISE503',
    peerSelfAiAssign.subject_id === approvedRes.subject.id && peerSelfAiAssign.faculty_id === facPeer.id
  );

  // Scenario 9 & 10: Matching ISE Sem 5 student sees ISE503 with both teachers; wrong dept & wrong sem do NOT
  const iseSem5Entries = await api.getSubjectsWithEligibleTeachers(iseDept.id, 5, '2026-2027');
  const cseSem5Entries = await api.getSubjectsWithEligibleTeachers(cseDept.id, 5, '2026-2027');
  const iseSem3Entries = await api.getSubjectsWithEligibleTeachers(iseDept.id, 3, '2026-2027');

  const aiStudentEntry = iseSem5Entries.find((e) => e.subject.id === approvedRes.subject.id);
  check(
    'Scenario 9: Matching ISE Sem 5 student sees approved AI (ISE503) & both assigned teachers independently',
    Boolean(aiStudentEntry) &&
      aiStudentEntry.teachers.some((t) => t.id === facReq.id) &&
      aiStudentEntry.teachers.some((t) => t.id === facPeer.id)
  );
  check(
    'Scenario 10: Unrelated CSE Sem 5 and ISE Sem 3 students CANNOT see ISE Sem 5 Artificial Intelligence',
    !cseSem5Entries.some((e) => e.subject.code === 'ISE503') &&
      !iseSem3Entries.some((e) => e.subject.code === 'ISE503')
  );

  // Scenario 11: HOD requests new catalog subject ("Deep Learning" ISE507), Admin approves, HOD approves teaching without auto-granting HOD final clearance
  const hodNewSubReq = await api.requestNewCatalogSubject({
    staffId: hodUser.id,
    subjectName: 'Deep Learning',
    subjectCode: 'ISE507',
    departmentId: iseDept.id,
    academicYear: '2026-2027',
    semester: 5,
  });
  check(
    'Scenario 11a: HOD submits new subject request ISE507 while hidden from students pre-approval',
    hodNewSubReq.status === 'PENDING_ADMIN_APPROVAL' &&
      !(await api.getSubjectsWithEligibleTeachers(iseDept.id, 5, '2026-2027')).some(
        (e) => e.subject.code === 'ISE507'
      )
  );

  const hodApprovedRes = await api.approveNewSubjectRequest({
    requestId: hodNewSubReq.id,
    adminId: admin.id,
  });

  // Matching student now selects Prof. Nikitha (CN + AI) + Prof. Vikram (AI) + HOD Shivani Ms (Deep Learning)
  const studentRequest = await api.createNoDueRequest({
    studentId: iseSem5Student.id,
    department: iseDept.id,
    academicYear: '2026-2027',
    semester: 5,
    subjectAssignments: [
      { subject_id: existingCn.id, subject_code: existingCn.code, subject_name: existingCn.name, faculty_id: facReq.id },
      { subject_id: approvedRes.subject.id, subject_code: approvedRes.subject.code, subject_name: approvedRes.subject.name, faculty_id: facReq.id },
      { subject_id: approvedRes.subject.id, subject_code: approvedRes.subject.code, subject_name: approvedRes.subject.name, faculty_id: facPeer.id },
      { subject_id: hodApprovedRes.subject.id, subject_code: hodApprovedRes.subject.code, subject_name: hodApprovedRes.subject.name, faculty_id: hodUser.id },
    ],
  });

  // Check HOD Teaching Dashboard vs HOD Final Clearance Dashboard separation
  const hodTeachingData = await api.getFacultyDashboardData(hodUser.id);
  const hodDlTask = hodTeachingData.pendingSubjectTasks.find(
    (t) => t.request_id === studentRequest.id && t.subject_code === 'ISE507'
  );
  check(
    'Scenario 11b: HOD sees ONLY their newly approved Deep Learning (ISE507) task in Dashboard A',
    Boolean(hodDlTask) &&
      hodTeachingData.pendingSubjectTasks.filter((t) => t.request_id === studentRequest.id).length === 1 &&
      !JSON.stringify(hodTeachingData.academicRecords).includes('Computer Networks')
  );

  await api.recordSubjectAttendance({
    subjectRecordId: hodDlTask.id,
    classesHeld: 50,
    classesAttended: 48,
    facultyId: hodUser.id,
  });
  await api.approveSubjectAttendance(hodDlTask.id, hodUser.id, 'DL approved by HOD teacher');

  const reqAfterHodTeach = Engine.getRequestById(studentRequest.id);
  check(
    'Scenario 11c: Approving Deep Learning on HOD Teaching Dashboard does NOT grant HOD Final Clearance',
    reqAfterHodTeach.hod_status === 'PENDING' &&
      reqAfterHodTeach.faculty_status === 'PENDING' &&
      reqAfterHodTeach.status === 'PENDING_FACULTY_REVIEW'
  );

  // Also test duplicate subject detection if Admin creates matching catalog subject before approving pending request
  const qcReq = await api.requestNewCatalogSubject({
    staffId: facPeer.id,
    subjectName: 'Quantum Computing',
    subjectCode: 'ISE510',
    departmentId: iseDept.id,
    academicYear: '2026-2027',
    semester: 5,
  });
  await api.createSubject({
    code: 'ISE510',
    name: 'Quantum Computing',
    departmentId: iseDept.id,
    departmentName: iseDept.name,
    semester: 5,
    academicYear: '2026-2027',
  });
  let dupApproveMsg = '';
  try {
    await api.approveNewSubjectRequest({ requestId: qcReq.id, adminId: admin.id });
  } catch (err) {
    dupApproveMsg = err.message || '';
  }
  check(
    'Duplicate detection blocks Admin approving a pending request when catalog subject was already added',
    dupApproveMsg.includes('Duplicate Subject Detected'),
    dupApproveMsg
  );

  console.log(`\n=== SUMMARY: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
