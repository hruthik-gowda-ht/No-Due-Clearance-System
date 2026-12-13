// ==============================================================================
// COLLEGE NO-DUE CLEARANCE MANAGEMENT SYSTEM
// Mandatory Password Change Modal (Section 30: Requirement 9)
// Enforces changing temporary credentials on first login before console access
// ==============================================================================

import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { KeyRound, ShieldAlert, CheckCircle2, Lock, LogOut } from 'lucide-react';
import { evaluatePasswordPolicy } from '../utils/passwordPolicy';
import { PasswordRequirements, PasswordInput } from './PasswordRequirements';

export const PasswordChangeModal: React.FC = () => {
  const { user, changePassword, logout } = useAuth();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Only render if user exists and has must_change_password flag set
  if (!user || !user.must_change_password) {
    return null;
  }

  const newPasswordEval = evaluatePasswordPolicy(newPassword.trim());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleanCurr = currentPassword.trim();
    const cleanNew = newPassword.trim();
    const cleanConf = confirmPassword.trim();

    if (!cleanCurr) {
      setErrorMsg('Please enter your current temporary password.');
      return;
    }

    if (!newPasswordEval.isValid) {
      setErrorMsg(newPasswordEval.errorMessage || 'New password does not meet security requirements.');
      return;
    }

    if (cleanNew === cleanCurr) {
      setErrorMsg('New permanent password must be different from your temporary password.');
      return;
    }

    if (cleanNew !== cleanConf) {
      setErrorMsg('New passwords do not match. Please verify and re-enter.');
      return;
    }

    try {
      setIsLoading(true);
      await changePassword(cleanCurr, cleanNew);
      setSuccessMsg('Your permanent password has been saved. Continuing...');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update password. Please verify your current password.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      id="modal-change-temp-password"
      className="fixed inset-0 z-[100] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="glass-panel max-w-lg w-full rounded-3xl p-6 sm:p-8 border border-amber-500/40 shadow-2xl space-y-6 animate-in fade-in zoom-in-95 my-8">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex-shrink-0">
            <KeyRound className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-100">
                First-Time Login: Set Permanent Password
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Institutional Security Policy: Your account (
              <span className="text-amber-300 font-mono font-semibold">{user.email}</span>) currently requires a permanent password update before continuing.
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-950/60 border border-rose-500/50 text-rose-300 text-xs flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 flex-shrink-0 text-rose-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-500/50 text-emerald-300 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-emerald-400" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Current Temporary Password
            </label>
            <PasswordInput
              id="input-current-password"
              required
              value={currentPassword}
              onChange={setCurrentPassword}
              placeholder="Enter current temporary password"
              autoComplete="current-password"
              leadingIcon={<Lock className="w-4 h-4" />}
              className="w-full py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              New Permanent Password
            </label>
            <PasswordInput
              id="input-new-password"
              required
              value={newPassword}
              onChange={setNewPassword}
              placeholder="Minimum 12 characters with A-Z, a-z, 0-9, !@#$%^&*"
              autoComplete="new-password"
              leadingIcon={<Lock className="w-4 h-4" />}
              className="w-full py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-amber-500"
            />
            <PasswordRequirements password={newPassword.trim()} idPrefix="change-pwd" />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Confirm New Password
            </label>
            <PasswordInput
              id="input-confirm-password"
              required
              value={confirmPassword}
              onChange={setConfirmPassword}
              placeholder="Re-enter new permanent password"
              autoComplete="new-password"
              leadingIcon={<Lock className="w-4 h-4" />}
              className="w-full py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="pt-2 flex items-center justify-between border-t border-slate-800">
            <button
              type="button"
              onClick={logout}
              className="text-xs text-slate-400 hover:text-slate-200 flex items-center gap-1.5 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Log out</span>
            </button>

            <button
              id="btn-update-temp-password"
              type="submit"
              disabled={isLoading || !newPasswordEval.isValid}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-bold text-xs shadow-lg shadow-amber-500/20 transition flex items-center gap-2"
            >
              {isLoading ? (
                <>
                  <div className="w-3 h-3 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                  <span>Updating...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Update Password &amp; Continue</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
