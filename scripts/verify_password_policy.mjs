// ==============================================================================
// VERIFICATION TEST SUITE: PASSWORD SECURITY POLICY
// Validates 12-char complexity rules, strength meter, registration, login,
// password change, password reset, and existing-account preservation.
// ==============================================================================

// Provide lightweight in-memory localStorage for Node CLI test runner before loading store
if (typeof globalThis.localStorage === 'undefined') {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
    clear: () => mem.clear(),
  };
}

const { Engine, initializeEngine, STORAGE_KEYS } = await import('../src/services/store.ts');
const { api } = await import('../src/services/api.ts');
const { evaluatePasswordPolicy } = await import('../src/utils/passwordPolicy.ts');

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

async function runTests() {
  console.log('====================================================================');
  console.log('VERIFICATION TEST SUITE: PASSWORD SECURITY POLICY');
  console.log('====================================================================\n');

  initializeEngine();

  // --------------------------------------------------------------------------
  // 1. POLICY RULES & STRENGTH EVALUATION
  // --------------------------------------------------------------------------
  console.log('--- TEST GROUP 1: Password Rules & Strength Evaluation ---');

  const emptyEval = evaluatePasswordPolicy('');
  check('Empty password is invalid and Weak', !emptyEval.isValid && emptyEval.strength === 'Weak' && emptyEval.metCount === 0);

  const weakEval = evaluatePasswordPolicy('abc');
  check('Short lowercase password is Weak (1/5 met)', !weakEval.isValid && weakEval.strength === 'Weak' && weakEval.metCount === 1);

  const mediumEval = evaluatePasswordPolicy('Abcdefgh1234'); // 12 chars, upper, lower, digit, missing special
  check('12-char password missing special char is Medium & invalid', !mediumEval.isValid && mediumEval.strength === 'Medium' && mediumEval.metCount === 4);

  const elevenChars = evaluatePasswordPolicy('Abcd1234!@#');
  check('11-character password rejected (min 12 required)', !elevenChars.isValid && !elevenChars.checks.find((c) => c.id === 'minLength')?.met);

  const noUpper = evaluatePasswordPolicy('abcd1234!@#x');
  check('Password without uppercase letter rejected', !noUpper.isValid && !noUpper.checks.find((c) => c.id === 'uppercase')?.met);

  const noLower = evaluatePasswordPolicy('ABCD1234!@#X');
  check('Password without lowercase letter rejected', !noLower.isValid && !noLower.checks.find((c) => c.id === 'lowercase')?.met);

  const noNumber = evaluatePasswordPolicy('AbcdEfgh!@#x');
  check('Password without number rejected', !noNumber.isValid && !noNumber.checks.find((c) => c.id === 'number')?.met);

  const noSpecial = evaluatePasswordPolicy('Abcd12345678');
  check('Password without special char rejected', !noSpecial.isValid && !noSpecial.checks.find((c) => c.id === 'special')?.met);

  const unsupportedSpecialOnly = evaluatePasswordPolicy('Abcd1234567_');
  check('Special char outside ! @ # $ % ^ & * alone is rejected', !unsupportedSpecialOnly.isValid);

  for (const ch of ['!', '@', '#', '$', '%', '^', '&', '*']) {
    const valid = evaluatePasswordPolicy(`Campus2026${ch}x`);
    check(`Valid 12-char password with "${ch}" is Strong & accepted`, valid.isValid && valid.strength === 'Strong' && valid.metCount === 5);
  }

  // --------------------------------------------------------------------------
  // 2. EXISTING ACCOUNT PRESERVATION (Req 4)
  // --------------------------------------------------------------------------
  console.log('\n--- TEST GROUP 2: Existing Accounts Unchanged & Able to Log In ---');

  // Simulate pre-existing legacy student & staff stored before policy upgrade
  const existingProfiles = Engine.getProfiles();
  const legacyStudentId = 'usr-legacy-stu-01';
  const legacyStaffId = 'usr-legacy-fac-01';
  const legacyStudentProfile = {
    id: legacyStudentId,
    role: 'student',
    full_name: 'Legacy Student',
    student_id: '1CR21CS001',
    email: 'legacy.student@cauvery.edu.in',
    department: 'Computer Science & Engineering',
    department_id: 'dept-cse',
    academic_year: '2026-2027',
    semester: 5,
    is_active: true,
    created_at: new Date().toISOString(),
  };
  const legacyStaffProfile = {
    id: legacyStaffId,
    role: 'faculty',
    full_name: 'Legacy Faculty',
    staff_id: 'CIT-LEG-001',
    email: 'legacy.faculty@cauvery.edu.in',
    department: 'Computer Science & Engineering',
    department_id: 'dept-cse',
    is_active: true,
    is_verified: true,
    verification_status: 'VERIFIED',
    created_at: new Date().toISOString(),
  };
  localStorageMockSet(STORAGE_KEYS.PROFILES, [...existingProfiles, legacyStudentProfile, legacyStaffProfile]);
  const existingCreds = getStoredCreds();
  localStorageMockSet(STORAGE_KEYS.CREDENTIALS, [
    ...existingCreds,
    { userId: legacyStudentId, identifier: '1CR21CS001', passwordHash: 'oldpass' },
    { userId: legacyStudentId, identifier: 'legacy.student@cauvery.edu.in', passwordHash: 'oldpass' },
    { userId: legacyStaffId, identifier: 'legacy.faculty@cauvery.edu.in', passwordHash: 'staff1' },
  ]);

  // Re-run engine initialization to verify existing records/passwords are untouched
  initializeEngine();

  const authLegacyStu = Engine.authenticateStudent('1CR21CS001', 'oldpass');
  check('Existing student logs in with legacy password without forced change', authLegacyStu.id === legacyStudentId && !authLegacyStu.must_change_password);

  const authLegacyStaff = Engine.authenticateStaff('legacy.faculty@cauvery.edu.in', 'staff1');
  check('Existing staff logs in with legacy password without forced change', authLegacyStaff.id === legacyStaffId && !authLegacyStaff.must_change_password);

  // --------------------------------------------------------------------------
  // 3. STUDENT & STAFF REGISTRATION ENFORCEMENT
  // --------------------------------------------------------------------------
  console.log('\n--- TEST GROUP 3: Student & Staff Registration Enforcement ---');

  const depts = Engine.getDepartments();
  const cseDept = depts.find((d) => d.code === 'CSE') || depts[0];

  const invalidPasswords = ['short1!A', 'nouppercase1!a', 'NOLOWERCASE1!A', 'NoNumbersHere!@', 'NoSpecialChar12'];

  for (const badPwd of invalidPasswords) {
    let apiStuBlocked = false;
    try {
      await api.registerStudent({
        fullName: 'Bad Pwd Student',
        studentId: '1CR25CS901',
        departmentId: cseDept.id,
        password: badPwd,
      });
    } catch {
      apiStuBlocked = true;
    }
    check(`api.registerStudent rejects invalid password "${badPwd}"`, apiStuBlocked);

    let apiStaffBlocked = false;
    try {
      await api.registerStaff({
        fullName: 'Bad Pwd Staff',
        staffId: 'CIT-BAD-901',
        email: 'badstaff@cauvery.edu.in',
        password: badPwd,
        confirmPassword: badPwd,
        requestedRole: 'faculty',
        departmentId: cseDept.id,
        designation: 'Assistant Professor',
      });
    } catch {
      apiStaffBlocked = true;
    }
    check(`api.registerStaff rejects invalid password "${badPwd}"`, apiStaffBlocked);
  }

  check('Failed student registrations did not create orphan profile', !Engine.getProfileByStudentId('1CR25CS901'));
  check('Failed staff registrations did not create orphan profile', !Engine.getProfileByEmail('badstaff@cauvery.edu.in'));

  const validStuPwd = 'StudentPass@2026';
  const createdStudent = await api.registerStudent({
    fullName: 'Aarav Rao',
    studentId: '1CR25CS101',
    departmentId: cseDept.id,
    semester: 5,
    password: validStuPwd,
  });
  check('Valid student registration succeeds', createdStudent.student_id === '1CR25CS101');
  const loggedInNewStudent = await api.loginWithStudentId('1CR25CS101', validStuPwd);
  check('Newly registered student logs in with USN and strong password', loggedInNewStudent.id === createdStudent.id);

  const validStaffPwd = 'FacultyPass#2026';
  const createdStaff = await api.registerStaff({
    fullName: 'Prof. Ananya Kulkarni',
    staffId: 'CIT-FAC-777',
    email: 'ananya.policy@cauvery.edu.in',
    password: validStaffPwd,
    confirmPassword: validStaffPwd,
    requestedRole: 'faculty',
    departmentId: cseDept.id,
    designation: 'Assistant Professor',
    subjects: ['Algorithms'],
    semester: 5,
  });
  check('Valid staff registration succeeds', createdStaff.email === 'ananya.policy@cauvery.edu.in');
  const loggedInNewStaff = await api.loginWithStaffEmail('ananya.policy@cauvery.edu.in', validStaffPwd);
  check('Newly registered staff logs in with email and strong password', loggedInNewStaff.id === createdStaff.id);

  // --------------------------------------------------------------------------
  // 4. ADMIN STAFF PROVISIONING ENFORCEMENT
  // --------------------------------------------------------------------------
  console.log('\n--- TEST GROUP 4: Admin Staff Provisioning Enforcement ---');

  const admin = Engine.bootstrapInitialAdmin('admin@gmail.com', 'InitAdmin@2026');
  check('Admin bootstrapped', !!admin);

  let weakProvBlocked = false;
  try {
    await api.provisionStaff(
      {
        fullName: 'Weak Prov Staff',
        email: 'weak.prov@cauvery.edu.in',
        role: 'library_staff',
        departmentId: cseDept.id,
        password: 'weakpassword',
      },
      admin.id
    );
  } catch {
    weakProvBlocked = true;
  }
  check('api.provisionStaff rejects weak password', weakProvBlocked);
  check('Rejected staff provisioning leaves no partial profile', !Engine.getProfileByEmail('weak.prov@cauvery.edu.in'));

  const provisionedStaff = await api.provisionStaff(
    {
      fullName: 'Verified Librarian',
      email: 'lib.policy@cauvery.edu.in',
      role: 'library_staff',
      departmentId: cseDept.id,
      password: 'LibraryPass$2026',
    },
    admin.id
  );
  check('Valid admin staff provisioning succeeds', provisionedStaff.email === 'lib.policy@cauvery.edu.in');
  const loggedInProv = await api.loginWithStaffEmail('lib.policy@cauvery.edu.in', 'LibraryPass$2026');
  check('Provisioned staff logs in successfully', loggedInProv.id === provisionedStaff.id);

  // --------------------------------------------------------------------------
  // 5. PASSWORD CHANGE ENFORCEMENT
  // --------------------------------------------------------------------------
  console.log('\n--- TEST GROUP 5: Password Change Enforcement ---');

  let weakChangeBlocked = false;
  try {
    await api.changePassword(admin.id, 'InitAdmin@2026', 'WeakPass123');
  } catch {
    weakChangeBlocked = true;
  }
  check('api.changePassword rejects weak new password (missing special char)', weakChangeBlocked);

  const newAdminPwd = 'AdminStrong^2026';
  const updatedAdmin = await api.changePassword(admin.id, 'InitAdmin@2026', newAdminPwd);
  check('api.changePassword accepts strong new password', updatedAdmin.must_change_password === false);
  const authNewAdmin = await api.loginWithStaffEmail('admin@gmail.com', newAdminPwd);
  check('Admin authenticates with new strong password', authNewAdmin.id === admin.id);

  // --------------------------------------------------------------------------
  // 6. ADMIN PASSWORD RESET ENFORCEMENT
  // --------------------------------------------------------------------------
  console.log('\n--- TEST GROUP 6: Password Reset Enforcement ---');

  let nonAdminResetBlocked = false;
  try {
    await api.resetUserPassword({
      targetUserId: createdStudent.id,
      newPassword: 'ResetStrong!2026',
      performedByAdminId: createdStaff.id,
    });
  } catch {
    nonAdminResetBlocked = true;
  }
  check('Non-admin user cannot reset another user password', nonAdminResetBlocked);

  let weakResetBlocked = false;
  try {
    await api.resetUserPassword({
      targetUserId: createdStudent.id,
      newPassword: 'TooShort1!',
      performedByAdminId: admin.id,
    });
  } catch {
    weakResetBlocked = true;
  }
  check('Admin password reset rejects weak password', weakResetBlocked);

  // Original password still works after failed reset attempt
  const stillWorks = await api.loginWithStudentId('1CR25CS101', validStuPwd);
  check('Target user password preserved after rejected reset attempt', stillWorks.id === createdStudent.id);

  const resetPwd = 'ResetStudent*2026';
  await api.resetUserPassword({
    targetUserId: createdStudent.id,
    newPassword: resetPwd,
    performedByAdminId: admin.id,
    requirePasswordChange: false,
  });

  let oldStuPwdFailed = false;
  try {
    await api.loginWithStudentId('1CR25CS101', validStuPwd);
  } catch {
    oldStuPwdFailed = true;
  }
  check('Old student password rejected after admin reset', oldStuPwdFailed);

  const authAfterReset = await api.loginWithStudentId('1CR25CS101', resetPwd);
  check('Student logs in with reset strong password', authAfterReset.id === createdStudent.id);

  // Verify legacy user was NOT modified by any of the above operations
  const legacyStillLogsIn = Engine.authenticateStudent('1CR21CS001', 'oldpass');
  check('Unrelated existing user credentials remain completely intact', legacyStillLogsIn.id === legacyStudentId);

  console.log('\n====================================================================');
  console.log(`🎉 PASSWORD POLICY VERIFICATION COMPLETE: ${passCount}/${totalCount} PASSED`);
  console.log('====================================================================');
}

function getStoredCreds() {
  // Helper for Node CLI test runner using store memory/localStorage
  try {
    if (typeof localStorage !== 'undefined') {
      return JSON.parse(localStorage.getItem(STORAGE_KEYS.CREDENTIALS) || '[]');
    }
  } catch {
    // ignore
  }
  return [];
}

function localStorageMockSet(key, val) {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(key, JSON.stringify(val));
  }
}

runTests().catch((err) => {
  console.error('❌ Test suite failed:', err);
  process.exit(1);
});
