// ==============================================================================
// CAUVERY INSTITUTE OF TECHNOLOGY (Affiliated to VTU)
// COLLEGE NO-DUE CLEARANCE MANAGEMENT SYSTEM
// Live Password Requirements Checklist, Strength Meter & Visibility Input
// ==============================================================================

import React, { useState } from 'react';
import { CheckCircle2, XCircle, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { evaluatePasswordPolicy, PasswordStrength } from '../utils/passwordPolicy';

interface PasswordRequirementsProps {
  password: string;
  idPrefix?: string;
}

const STRENGTH_STYLES: Record<
  PasswordStrength,
  { badge: string; barCount: number; barColor: string }
> = {
  Weak: {
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
    barCount: 1,
    barColor: 'bg-rose-500',
  },
  Medium: {
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    barCount: 2,
    barColor: 'bg-amber-400',
  },
  Strong: {
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    barCount: 3,
    barColor: 'bg-emerald-500',
  },
};

/**
 * Displays live password strength (Weak / Medium / Strong) and per-rule indicators
 * directly beneath a password input field.
 */
export const PasswordRequirements: React.FC<PasswordRequirementsProps> = ({
  password,
  idPrefix = 'pwd',
}) => {
  const evaluation = evaluatePasswordPolicy(password);
  const style = STRENGTH_STYLES[evaluation.strength];
  const hasTyped = password.length > 0;

  return (
    <div
      id={`${idPrefix}-requirements`}
      className="mt-2.5 p-3.5 rounded-xl bg-slate-950/80 border border-slate-800/90 space-y-2.5 text-xs"
    >
      {/* Strength Indicator */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
            <span>Password Strength</span>
          </span>
          <span
            id={`${idPrefix}-strength-label`}
            className={`px-2 py-0.5 rounded-full border text-[10px] font-bold tracking-wide uppercase ${style.badge}`}
          >
            {evaluation.strength}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
          {[1, 2, 3].map((segment) => {
            const active = hasTyped ? segment <= style.barCount : false;
            return (
              <div
                key={segment}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  active ? style.barColor : 'bg-slate-800'
                }`}
              />
            );
          })}
        </div>
      </div>

      {/* Live Requirements Checklist */}
      <ul className="space-y-1.5 pt-1 border-t border-slate-800/80">
        {evaluation.checks.map((req) => (
          <li
            key={req.id}
            id={`${idPrefix}-req-${req.id}`}
            data-met={req.met ? 'true' : 'false'}
            className={`flex items-center gap-2 text-[11px] transition-colors ${
              req.met
                ? 'text-emerald-300 font-medium'
                : hasTyped
                ? 'text-rose-300'
                : 'text-slate-400'
            }`}
          >
            {req.met ? (
              <CheckCircle2
                className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0"
                aria-label="Satisfied"
              />
            ) : (
              <XCircle
                className={`w-3.5 h-3.5 flex-shrink-0 ${
                  hasTyped ? 'text-rose-400' : 'text-slate-500'
                }`}
                aria-label="Not satisfied"
              />
            )}
            <span>{req.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};

interface PasswordInputProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  className?: string;
  leadingIcon?: React.ReactNode;
  autoComplete?: string;
}

/**
 * Reusable password input with integrated show/hide visibility toggle.
 */
export const PasswordInput: React.FC<PasswordInputProps> = ({
  id,
  value,
  onChange,
  placeholder = '••••••••••••',
  required = false,
  className = '',
  leadingIcon,
  autoComplete,
}) => {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      {leadingIcon && (
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 flex items-center">
          {leadingIcon}
        </span>
      )}
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className={`${className} ${leadingIcon ? 'pl-10' : 'pl-3.5'} pr-10`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        title={visible ? 'Hide password' : 'Show password'}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition"
      >
        {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
};
