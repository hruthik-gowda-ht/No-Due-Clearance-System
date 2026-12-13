// ==============================================================================
// CAUVERY INSTITUTE OF TECHNOLOGY (Affiliated to VTU)
// COLLEGE NO-DUE CLEARANCE MANAGEMENT SYSTEM
// Canonical Password Security Policy (Shared Frontend & Backend Enforcement)
// ==============================================================================

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_SPECIAL_CHAR_REGEX = /[!@#$%^&*]/;

export type PasswordStrength = 'Weak' | 'Medium' | 'Strong';

export type PasswordRequirementId =
  | 'minLength'
  | 'uppercase'
  | 'lowercase'
  | 'number'
  | 'special';

export interface PasswordRequirementCheck {
  id: PasswordRequirementId;
  label: string;
  met: boolean;
}

export interface PasswordPolicyEvaluation {
  isValid: boolean;
  metCount: number;
  totalCount: number;
  strength: PasswordStrength;
  checks: PasswordRequirementCheck[];
  errorMessage: string | null;
}

/**
 * Evaluates a candidate password against all institutional password requirements:
 * - Minimum 12 characters
 * - At least 1 uppercase letter (A-Z)
 * - At least 1 lowercase letter (a-z)
 * - At least 1 number (0-9)
 * - At least 1 special character (! @ # $ % ^ & *)
 */
export function evaluatePasswordPolicy(password: string): PasswordPolicyEvaluation {
  const value = typeof password === 'string' ? password : '';

  const checks: PasswordRequirementCheck[] = [
    {
      id: 'minLength',
      label: 'Minimum 12 characters',
      met: value.length >= PASSWORD_MIN_LENGTH,
    },
    {
      id: 'uppercase',
      label: 'At least 1 uppercase letter (A–Z)',
      met: /[A-Z]/.test(value),
    },
    {
      id: 'lowercase',
      label: 'At least 1 lowercase letter (a–z)',
      met: /[a-z]/.test(value),
    },
    {
      id: 'number',
      label: 'At least 1 number (0–9)',
      met: /[0-9]/.test(value),
    },
    {
      id: 'special',
      label: 'At least 1 special character (! @ # $ % ^ & *)',
      met: PASSWORD_SPECIAL_CHAR_REGEX.test(value),
    },
  ];

  const metCount = checks.filter((c) => c.met).length;
  const isValid = metCount === checks.length;

  let strength: PasswordStrength = 'Weak';
  if (isValid) {
    strength = 'Strong';
  } else if (metCount >= 3) {
    strength = 'Medium';
  }

  const unmet = checks.filter((c) => !c.met).map((c) => c.label);
  const errorMessage = isValid
    ? null
    : `Password does not satisfy security requirements: ${unmet.join('; ')}.`;

  return {
    isValid,
    metCount,
    totalCount: checks.length,
    strength,
    checks,
    errorMessage,
  };
}

/**
 * Throws a descriptive validation Error if the password violates the security policy.
 * Used across all backend, service, and authentication boundaries for new accounts,
 * password changes, and password resets.
 */
export function assertPasswordPolicy(password: string): void {
  if (typeof password !== 'string' || password.length === 0) {
    throw new Error(
      'Password is required and must be at least 12 characters with uppercase, lowercase, number, and special character (! @ # $ % ^ & *).'
    );
  }
  const evaluation = evaluatePasswordPolicy(password);
  if (!evaluation.isValid) {
    throw new Error(evaluation.errorMessage!);
  }
}
