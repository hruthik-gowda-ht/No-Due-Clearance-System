// ==============================================================================
// VERIFICATION SUITE: ADMIN AUDIT LOG INSPECT & BLACK-SCREEN PREVENTION
// ==============================================================================

import fs from 'fs';
import path from 'path';
import { api } from '../src/services/api.ts';
import { Engine, STORAGE_KEYS, initializeEngine } from '../src/services/store.ts';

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
    console.error(`FAIL: ${label} -> Expected error, succeeded`);
    failed++;
  } catch (err) {
    console.log(`PASS: ${label} (Blocked: ${err.message})`);
    passed++;
  }
}

async function run() {
  console.log('=== VERIFY ADMIN AUDIT LOG INSPECT & BLACK-SCREEN FIX ===\n');

  const cssSrc = fs.readFileSync(path.resolve('src/index.css'), 'utf-8');
  const adminSrc = fs.readFileSync(path.resolve('src/pages/AdminDashboard.tsx'), 'utf-8');
  const modalSrc = fs.readFileSync(path.resolve('src/components/AuditLogInspectModal.tsx'), 'utf-8');

  check(
    'index.css .animate-in.fade-in avoids transform containing-block traps on fixed modals',
    cssSrc.includes('fadeInOpacity') && !cssSrc.includes('.animate-in.fade-in {\r\n  animation: fadeInUp') && !cssSrc.includes('.animate-in.fade-in {\n  animation: fadeInUp')
  );
  check(
    'AuditLogInspectModal renders via React Portal with ErrorBoundary, loading, error, and Back/Close controls',
    modalSrc.includes('createPortal') &&
      modalSrc.includes('AuditInspectErrorBoundary') &&
      modalSrc.includes('Retrieving audit record details') &&
      modalSrc.includes('Back to Audit Log') &&
      modalSrc.includes('safePrettyJson')
  );
  check(
    'AdminDashboard wires Inspect button to handleInspectAuditLog(log.id) -> api.getAuditLogById',
    adminSrc.includes('handleInspectAuditLog(log.id)') &&
      adminSrc.includes('api.getAuditLogById') &&
      adminSrc.includes('<AuditLogInspectModal')
  );

  initializeEngine();
  const admin =
    Engine.getProfiles().find((p) => p.role === 'admin' && p.is_active) ||
    Engine.bootstrapInitialAdmin('admin@gmail.com', 'AdminPass@2026!');
  const dept = Engine.getDepartments()[0];

  const student = await api.registerStudent({
    fullName: 'Audit Inspect Student',
    studentId: '1CR24CS777',
    departmentId: dept.id,
    semester: 5,
    academicYear: '2026-2027',
    password: 'Student@Pass2026!',
  });

  const faculty = await api.provisionStaff(
    {
      fullName: 'Prof. Audit Reviewer',
      email: 'audit.fac@cauvery.edu.in',
      role: 'faculty',
      departmentId: dept.id,
      designation: 'Assistant Professor',
      password: 'Teacher@Pass2026!',
      subjectAssignments: [
        { subject_name: 'Operating Systems', subject_code: 'BCS503', semester: 5 },
      ],
    },
    admin.id
  );

  const logsBefore = await api.getAuditLogs();
  check('Genuine audit log records created automatically', logsBefore.length >= 2);

  // Inspect two different entries sequentially by actual ID
  const studentRegLog = logsBefore.find((l) => l.action === 'STUDENT_SELF_REGISTRATION' && l.entity_id === student.id);
  const staffProvLog = logsBefore.find((l) => l.action === 'PROVISION_STAFF_ACCOUNT' && l.entity_id === faculty.id);
  check('Found distinct Student Registration & Staff Provisioning audit logs', Boolean(studentRegLog && staffProvLog));

  const inspectedStudentLog = await api.getAuditLogById(studentRegLog.id, admin.id);
  const inspectedStaffLog = await api.getAuditLogById(staffProvLog.id, admin.id);

  check(
    'Inspect returns exact details for first entry (Student Self-Registration)',
    inspectedStudentLog.id === studentRegLog.id &&
      inspectedStudentLog.action === 'STUDENT_SELF_REGISTRATION' &&
      inspectedStudentLog.user_role === 'student' &&
      inspectedStudentLog.entity_id === student.id &&
      Boolean(inspectedStudentLog.created_at) &&
      inspectedStudentLog.new_state?.full_name === 'Audit Inspect Student'
  );
  check(
    'Inspect returns exact details for second entry (Staff Account Created by Admin)',
    inspectedStaffLog.id === staffProvLog.id &&
      inspectedStaffLog.action === 'PROVISION_STAFF_ACCOUNT' &&
      inspectedStaffLog.user_role === 'admin' &&
      inspectedStaffLog.entity_id === faculty.id &&
      inspectedStaffLog.new_state?.full_name === 'Prof. Audit Reviewer'
  );

  // Re-inspect first log after switching entries to verify clean reopen
  const reInspectedStudentLog = await api.getAuditLogById(studentRegLog.id, admin.id);
  check('Re-opening earlier entry returns identical preserved details', reInspectedStudentLog.id === studentRegLog.id);

  // Verify existing audit log count & records are untouched by inspection
  const logsAfterInspect = await api.getAuditLogs();
  check('Inspecting entries does not mutate or delete any audit log records', logsAfterInspect.length === logsBefore.length);

  // Verify stringified JSON state handling without crash
  Engine.logAudit(
    admin.id,
    'admin',
    'UPDATE_SYSTEM_SETTING',
    'system_settings',
    'test-setting',
    JSON.stringify({ threshold: 80 }),
    JSON.stringify({ threshold: 85 }),
    { summary: 'Stringified state compatibility check' }
  );
  const latestWithStr = (await api.getAuditLogs()).find((l) => l.entity_id === 'test-setting');
  const parsedInspect = await api.getAuditLogById(latestWithStr.id, admin.id);
  check(
    'Safely parses stringified previous_state and new_state JSON during inspect',
    parsedInspect.previous_state?.threshold === 80 && parsedInspect.new_state?.threshold === 85
  );

  // Missing / unavailable audit ID returns clear error gracefully
  await expectError('Missing audit log ID returns clear unavailable error', () =>
    api.getAuditLogById('non-existent-audit-id-9999', admin.id)
  );
  await expectError('Blank audit log ID rejected gracefully', () =>
    api.getAuditLogById('   ', admin.id)
  );

  // Authorization checks: non-admin roles MUST NOT inspect audit records
  await expectError('Student blocked from inspecting audit log details', () =>
    api.getAuditLogById(studentRegLog.id, student.id)
  );
  await expectError('Faculty blocked from inspecting audit log details', () =>
    api.getAuditLogById(staffProvLog.id, faculty.id)
  );
  await expectError('Unauthenticated empty requester blocked from inspecting audit logs', () =>
    api.getAuditLogById(studentRegLog.id, '')
  );

  console.log(`\nSUMMARY: ${passed} Passed, ${failed} Failed`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Unhandled error in verify_audit_inspect:', err);
  process.exit(1);
});
