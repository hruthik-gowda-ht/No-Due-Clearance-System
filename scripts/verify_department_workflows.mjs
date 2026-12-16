// ==============================================================================
// VERIFICATION SUITE: INDEPENDENT DEPARTMENT WORKFLOWS & DASHBOARD CLEANUP
// Verifies:
//   1. Right-side rules/info panels removed from HOD, Faculty, Library, Accounts, Lab
//   2. Separate Library, Accounts, Lab pages, routes, API handlers, & SQL RPCs
//   3. Department-specific rejection reason catalogs & cross-category blocking
//   4. Parallel & independent Library, Accounts, Lab approvals, dues, payments,
//      resubmission isolation, decision history, and audit isolation
//   5. HOD review gating requiring Faculty + Library + Accounts + Lab completion
// ==============================================================================

import fs from 'fs';
import path from 'path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import { Engine, initializeEngine } from '../src/services/store.ts';
import { api } from '../src/services/api.ts';
import { AuthProvider } from '../src/contexts/AuthContext.tsx';
import { HodDashboard } from '../src/pages/HodDashboard.tsx';
import { FacultyDashboard } from '../src/pages/FacultyDashboard.tsx';
import { LibraryDashboard } from '../src/pages/LibraryDashboard.tsx';
import { AccountsDashboard } from '../src/pages/AccountsDashboard.tsx';
import { LabDashboard } from '../src/pages/LabDashboard.tsx';

console.log('====================================================================');
console.log('VERIFICATION SUITE: DEPARTMENT WORKFLOWS & DASHBOARD CLEANUP');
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

  console.log('--- TEST GROUP 1: Right-Side Rules Removal & Separate Department Architecture ---');
  const hodSrc = fs.readFileSync(path.resolve('src/pages/HodDashboard.tsx'), 'utf-8');
  const facSrc = fs.readFileSync(path.resolve('src/pages/FacultyDashboard.tsx'), 'utf-8');
  const clrSrc = fs.readFileSync(path.resolve('src/pages/ClearanceDashboard.tsx'), 'utf-8');
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf-8');
  const libSrc = fs.readFileSync(path.resolve('src/pages/LibraryDashboard.tsx'), 'utf-8');
  const accSrc = fs.readFileSync(path.resolve('src/pages/AccountsDashboard.tsx'), 'utf-8');
  const labSrc = fs.readFileSync(path.resolve('src/pages/LabDashboard.tsx'), 'utf-8');
  const sqlMig = fs.readFileSync(
    path.resolve('supabase/migrations/20261215000002_department_specific_workflows_and_isolation.sql'),
    'utf-8'
  );

  check('Right-side rules panel removed from HOD dashboard',
    !hodSrc.includes('Strict Precondition Enforcement') && !hodSrc.includes('Rule 2.8:')
  );
  check('Rule banners removed from Faculty & Library/Accounts/Lab dashboards',
    !facSrc.includes('Rule 4.2:') &&
    !clrSrc.includes('Institutional Payment QR not yet configured by HOD.') &&
    !clrSrc.includes('Authorized Department Payment Verification')
  );
  check('Separate LibraryDashboard, AccountsDashboard, LabDashboard pages routed cleanly in App.tsx',
    appSrc.includes('<LibraryDashboard />') &&
    appSrc.includes('<AccountsDashboard />') &&
    appSrc.includes('<LabDashboard />') &&
    libSrc.includes('LIBRARY_REJECTION_REASON_OPTIONS') &&
    accSrc.includes('ACCOUNTS_REJECTION_REASON_OPTIONS') &&
    labSrc.includes('LAB_REJECTION_REASON_OPTIONS')
  );
  check('Staff dashboards remove Overall Stage / Pending Faculty Review labels while Student & Admin retain overall status',
    !facSrc.includes('Overall Stage:') &&
    !facSrc.includes('Pending Faculty Review') &&
    !facSrc.includes('Overall Academic Stage') &&
    !clrSrc.includes('Overall Stage:') &&
    !clrSrc.includes('Pending Faculty Review') &&
    !hodSrc.includes('Overall Request Status') &&
    !hodSrc.includes('Pending Faculty Review') &&
    fs.readFileSync(path.resolve('src/pages/StudentDashboard.tsx'), 'utf-8').includes('StatusBadge') &&
    fs.readFileSync(path.resolve('src/pages/AdminDashboard.tsx'), 'utf-8').includes('Workflow Status') &&
    fs.readFileSync(path.resolve('src/pages/AdminDashboard.tsx'), 'utf-8').includes('{r.status}')
  );
  check('SQL migration creates dedicated process_library_clearance, process_accounts_clearance & process_lab_clearance RPCs',
    sqlMig.includes('CREATE OR REPLACE FUNCTION public.process_library_clearance') &&
    sqlMig.includes('CREATE OR REPLACE FUNCTION public.process_accounts_clearance') &&
    sqlMig.includes('CREATE OR REPLACE FUNCTION public.process_lab_clearance') &&
    sqlMig.includes("'overdue_books'") &&
    sqlMig.includes("'tuition_fee_due'") &&
    sqlMig.includes("'unreturned_equipment'")
  );

  console.log('\n--- TEST GROUP 2: Setup Department Staff, Faculty, HOD & Student Request ---');
  const admin = Engine.getProfiles().find((p) => p.role === 'admin' && p.is_active) ||
    Engine.bootstrapInitialAdmin('admin@gmail.com', 'AdminPass@2026');
  const cseDept = Engine.getDepartments().find((d) => d.code === 'CSE') ||
    Engine.addDepartment('CSE', 'Computer Science and Engineering', admin.id);
  const eceDept = Engine.getDepartments().find((d) => d.code === 'ECE') ||
    Engine.addDepartment('ECE', 'Electronics and Communication Engineering', admin.id);

  Engine.updateAttendanceThreshold(85, admin.id);

  const fac = Engine.provisionStaff(
    {
      fullName: 'Prof. Dept Test CSE',
      email: 'fac.deptwf@cauvery.edu.in',
      role: 'faculty',
      departmentId: cseDept.id,
      designation: 'Associate Professor',
      password: 'DeptPass@2026',
      subjects: ['Software Architecture'],
      semester: 7,
      academicYear: '2026-2027',
    },
    admin.id
  );
  const libStaff = Engine.provisionStaff(
    { fullName: 'Librarian DeptWF', email: 'lib.deptwf@cauvery.edu.in', role: 'library_staff', designation: 'Librarian', password: 'DeptPass@2026' },
    admin.id
  );
  const accStaff = Engine.provisionStaff(
    { fullName: 'Accounts Officer DeptWF', email: 'acc.deptwf@cauvery.edu.in', role: 'accounts_staff', designation: 'Accountant', password: 'DeptPass@2026' },
    admin.id
  );
  const labStaffCse = Engine.provisionStaff(
    { fullName: 'CSE Lab Officer DeptWF', email: 'labcse.deptwf@cauvery.edu.in', role: 'lab_staff', departmentId: cseDept.id, designation: 'Lab Instructor', password: 'DeptPass@2026' },
    admin.id
  );
  const labStaffEce = Engine.provisionStaff(
    { fullName: 'ECE Lab Officer DeptWF', email: 'labece.deptwf@cauvery.edu.in', role: 'lab_staff', departmentId: eceDept.id, designation: 'Lab Instructor', password: 'DeptPass@2026' },
    admin.id
  );
  const hod = Engine.provisionStaff(
    { fullName: 'HOD CSE DeptWF', email: 'hodcse.deptwf@cauvery.edu.in', role: 'hod', departmentId: cseDept.id, designation: 'HOD', password: 'DeptPass@2026' },
    admin.id
  );

  const qrImg = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  await api.saveCommonPaymentQr({ title: 'Institutional UPI QR', upi_id: 'cit@sbi', qr_image_url: qrImg, instructions: 'Pay fee & attach UTR', is_active: true }, hod.id);
  const libQr = await api.savePaymentQr({ authority: 'library', title: 'Library Fine Desk', upi_id: 'cit.lib@sbi', qr_image_url: qrImg, instructions: 'Library dues', payment_amount: 150, is_active: true }, admin.id);
  const accQr = await api.savePaymentQr({ authority: 'accounts', title: 'Accounts Fee Desk', upi_id: 'cit.acc@sbi', qr_image_url: qrImg, instructions: 'Accounts fees', payment_amount: 2500, is_active: true }, admin.id);
  const labQr = await api.savePaymentQr({ authority: 'lab', department_id: cseDept.id, department_name: cseDept.name, title: 'CSE Lab Breakage Desk', upi_id: 'cit.cselab@sbi', qr_image_url: qrImg, instructions: 'Lab breakage fee', payment_amount: 400, is_active: true }, admin.id);

  const student = Engine.registerStudent({
    fullName: 'Meera DeptWorkflow',
    email: 'meera.dwf@cauvery.edu.in',
    studentId: '1CG23CS990',
    departmentId: cseDept.id,
    semester: 7,
    academicYear: '2026-2027',
    password: 'DeptPass@2026',
  });

  const eligible = Engine.getSubjectsWithEligibleTeachers({ departmentIdOrName: cseDept.id, semester: 7, academicYear: '2026-2027' });
  const subInfo = eligible.find((s) => s.subject.name === 'Software Architecture');

  const req = await api.createNoDueRequest({
    studentId: student.id,
    department: cseDept.name,
    academicYear: '2026-2027',
    semester: 7,
    notes: 'Testing independent dept workflows',
    subjectAssignments: [{ subject_id: subInfo.subject.id, subject_name: subInfo.subject.name, faculty_id: fac.id }],
  });

  const subRec = Engine.getSubjectAttendanceForStudent(student.id, req.id)[0];
  await api.recordSubjectAttendance({ subjectRecordId: subRec.id, classesHeld: 40, classesAttended: 38, facultyId: fac.id });
  await api.approveSubjectAttendance(subRec.id, fac.id);
  const readyDeptsReq = Engine.getRequestById(req.id);

  const libItem = readyDeptsReq.clearance_items.find((i) => i.authority === 'library');
  const accItem = readyDeptsReq.clearance_items.find((i) => i.authority === 'accounts');
  const labItem = readyDeptsReq.clearance_items.find((i) => i.authority === 'lab');

  console.log('\n--- TEST GROUP 3: Cross-Department Rejection Category & Authority Enforcement ---');
  await expectThrows('Library rejects Accounts-only category tuition_fee_due', async () => {
    await api.processLibraryDecision({ itemId: libItem.id, reviewerId: libStaff.id, decision: 'reject', remarks: '', rejectionCategory: 'tuition_fee_due' });
  });
  await expectThrows('Accounts rejects Lab-only category unreturned_equipment', async () => {
    await api.processAccountsDecision({ itemId: accItem.id, reviewerId: accStaff.id, decision: 'reject', remarks: '', rejectionCategory: 'unreturned_equipment' });
  });
  await expectThrows('Lab rejects Library-only category overdue_books', async () => {
    await api.processLabDecision({ itemId: labItem.id, reviewerId: labStaffCse.id, decision: 'reject', remarks: '', rejectionCategory: 'overdue_books' });
  });
  await expectThrows('Library workflow rejects Accounts item ID even with valid staff', async () => {
    await api.processLibraryDecision({ itemId: accItem.id, reviewerId: libStaff.id, decision: 'approve', remarks: 'Wrong authority' });
  });
  await expectThrows('ECE Lab staff blocked from CSE Lab decision', async () => {
    await api.processLabDecision({ itemId: labItem.id, reviewerId: labStaffEce.id, decision: 'approve', remarks: 'Wrong dept lab' });
  });

  console.log('\n--- TEST GROUP 4: Parallel Independent Library, Accounts & Lab Executions ---');
  // 1) Library rejects using overdue_books (non-payment resubmission flow) -> Accounts & Lab stay PENDING
  await api.processLibraryDecision({
    itemId: libItem.id,
    reviewerId: libStaff.id,
    decision: 'reject',
    remarks: '',
    rejectionCategory: 'overdue_books',
  });
  const afterLibRej = Engine.getRequestById(req.id);
  check('Library overdue_books rejection sets ONLY library_status=REJECTED; Accounts & Lab remain PENDING',
    afterLibRej.library_status === 'REJECTED' &&
    afterLibRej.accounts_status === 'PENDING' &&
    afterLibRej.lab_status === 'PENDING' &&
    afterLibRej.rejections?.some((r) => r.authority_or_stage === 'library' && r.rejection_category === 'overdue_books')
  );

  // 2) Accounts rejects using tuition_fee_due with ₹2500 fee settlement required
  await api.processAccountsDecision({
    itemId: accItem.id,
    reviewerId: accStaff.id,
    decision: 'reject',
    remarks: '',
    rejectionCategory: 'tuition_fee_due',
    paymentRequired: true,
    paymentAmount: 2500,
    paymentQrId: accQr.id,
    paymentInstructions: 'Pay semester fee ₹2500',
  });
  const accItemRej = Engine.getClearanceItems().find((i) => i.id === accItem.id);
  check('Accounts tuition_fee_due sets fee payment required without changing Library or Lab',
    accItemRej?.status === 'REJECTED' &&
    accItemRej?.payment_required === true &&
    accItemRej?.payment_amount === 2500 &&
    Engine.getRequestById(req.id)?.lab_status === 'PENDING'
  );

  // 3) Lab approves independently with unreturned/apparatus verified while Library & Accounts are REJECTED!
  await api.processLabDecision({
    itemId: labItem.id,
    reviewerId: labStaffCse.id,
    decision: 'approve',
    remarks: 'CSE workstation and components verified intact.',
  });
  const afterLabApprove = Engine.getRequestById(req.id);
  check('Lab approves independently -> ONLY lab_status=APPROVED; Library & Accounts remain REJECTED; HOD still blocked',
    afterLabApprove.lab_status === 'APPROVED' &&
    afterLabApprove.library_status === 'REJECTED' &&
    afterLabApprove.accounts_status === 'REJECTED'
  );
  await expectThrows('HOD still blocked while Library & Accounts remain unapproved', async () => {
    await api.processHodFinalClearance({ requestId: req.id, hodId: hod.id, decision: 'approve', remarks: 'Early HOD attempt' });
  });

  // 4) Student pays Accounts fee & uploads screenshot; Accounts confirms payment; Lab remains APPROVED!
  const accPaySub = await api.uploadPaymentScreenshot({
    clearanceItemId: accItem.id,
    studentId: student.id,
    amount: 2500,
    screenshotUrl: qrImg,
    transactionReference: 'UTR/ACC/DEPTWF/501',
  });
  await expectThrows('Library officer blocked from verifying Accounts payment submission', async () => {
    await api.reviewPaymentEvidence({ submissionId: accPaySub.id, reviewerId: libStaff.id, confirm: true, remarks: 'Cross desk' });
  });
  await api.reviewPaymentEvidence({
    submissionId: accPaySub.id,
    reviewerId: accStaff.id,
    confirm: true,
    remarks: 'Tuition fee receipt verified.',
  });
  await api.processAccountsDecision({
    itemId: accItem.id,
    reviewerId: accStaff.id,
    decision: 'approve',
    remarks: 'Accounts cleared after fee verification.',
  });

  // 5) Student resubmits Library overdue_books -> preserves Accounts APPROVED & Lab APPROVED!
  const afterLibResub = await api.resubmitRequest(req.id, student.id, 'Returned all overdue textbooks to Central Library');
  check('Resubmitting Library reopens ONLY Library while preserving Accounts APPROVED & Lab APPROVED',
    afterLibResub.library_status === 'PENDING' &&
    afterLibResub.accounts_status === 'APPROVED' &&
    afterLibResub.lab_status === 'APPROVED' &&
    afterLibResub.status === 'IN_REVIEW'
  );

  // 6) Library approves -> advances request to HOD_REVIEW!
  await api.processLibraryDecision({
    itemId: libItem.id,
    reviewerId: libStaff.id,
    decision: 'approve',
    remarks: 'Books returned cleanly.',
  });
  const readyHod = Engine.getRequestById(req.id);
  check('Only after Faculty + Library + Accounts + Lab approve does request enter HOD_REVIEW',
    readyHod.status === 'HOD_REVIEW' &&
    readyHod.faculty_status === 'APPROVED' &&
    readyHod.library_status === 'APPROVED' &&
    readyHod.accounts_status === 'APPROVED' &&
    readyHod.lab_status === 'APPROVED'
  );

  // Check isolated dashboard datasets & SSR rendering for all 5 staff dashboards
  const libDash = await api.getLibraryClearanceData(libStaff.id);
  const accDash = await api.getAccountsClearanceData(accStaff.id);
  const labDash = await api.getLabClearanceData(labStaffCse.id);
  const eceLabDash = await api.getLabClearanceData(labStaffEce.id);

  check('Each department dashboard loader returns strictly scoped items, decisions, and payments',
    libDash.approvedItems.some((i) => i.id === libItem.id) &&
    libDash.decisions.every((d) => d.authority === 'library') &&
    libDash.paymentHistory.length === 0 &&
    accDash.approvedItems.some((i) => i.id === accItem.id) &&
    accDash.decisions.every((d) => d.authority === 'accounts') &&
    accDash.paymentHistory.some((p) => p.id === accPaySub.id) &&
    labDash.approvedItems.some((i) => i.id === labItem.id) &&
    labDash.decisions.every((d) => d.authority === 'lab') &&
    !eceLabDash.items.some((i) => i.id === labItem.id)
  );

  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
    clear: () => mem.clear(),
  };
  for (const [usr, Comp, loc] of [
    [hod, HodDashboard, '/hod'],
    [fac, FacultyDashboard, '/faculty'],
    [libStaff, LibraryDashboard, '/clearance/library'],
    [accStaff, AccountsDashboard, '/clearance/accounts'],
    [labStaffCse, LabDashboard, '/clearance/lab'],
  ]) {
    globalThis.localStorage.setItem('cit_session', JSON.stringify(usr));
    const html = renderToString(
      React.createElement(StaticRouter, { location: loc },
        React.createElement(AuthProvider, null, React.createElement(Comp))
      )
    );
    if (!html || html.length < 100) throw new Error(`SSR failed for ${loc}`);
  }
  passCount++;
  totalCount++;
  console.log('✅ [PASS] SSR renders HOD, Faculty, Library, Accounts, and Lab dashboards cleanly');

  console.log(`\n====================================================================`);
  console.log(`DEPARTMENT WORKFLOWS VERIFICATION COMPLETE: ${passCount}/${totalCount} PASSED`);
  console.log(`====================================================================\n`);
}

runTests().catch((err) => {
  console.error('Verification suite aborted:', err);
  process.exit(1);
});
