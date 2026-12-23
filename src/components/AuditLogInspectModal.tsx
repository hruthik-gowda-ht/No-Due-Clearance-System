import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  AuditLog,
  formatAuditActionLabel,
  getAuditActivityCategory,
} from '../types/database';
import { AlertTriangle, ArrowLeft, Loader2, ShieldAlert, X } from 'lucide-react';

interface AuditLogInspectModalProps {
  isOpen: boolean;
  isLoading: boolean;
  error: string | null;
  log: AuditLog | null;
  onClose: () => void;
}

function safeText(value: unknown, fallback = 'N/A'): string {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  try {
    return JSON.stringify(value);
  } catch {
    return fallback;
  }
}

function safeFormatDate(value: unknown): string {
  if (!value || (typeof value !== 'string' && typeof value !== 'number')) {
    return 'Timestamp unavailable';
  }
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) {
    return safeText(value, 'Timestamp unavailable');
  }
  return dt.toLocaleString();
}

function safePrettyJson(value: unknown): string {
  if (value === undefined) return 'null';
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
      try {
        return JSON.stringify(JSON.parse(trimmed), null, 2);
      } catch {
        return value;
      }
    }
  }
  const seen = new WeakSet<object>();
  try {
    return JSON.stringify(
      value ?? null,
      (_key, val) => {
        if (typeof val === 'bigint') return val.toString();
        if (val && typeof val === 'object') {
          if (seen.has(val)) return '[Circular]';
          seen.add(val);
        }
        return val;
      },
      2
    );
  } catch {
    return String(value);
  }
}

function asRecord(val: unknown): Record<string, any> | null {
  if (!val) return null;
  if (typeof val === 'object' && !Array.isArray(val)) {
    return val as Record<string, any>;
  }
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, any>;
      }
    } catch {
      return null;
    }
  }
  return null;
}

class AuditInspectErrorBoundary extends React.Component<
  { children: React.ReactNode; onClose: () => void },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode; onClose: () => void }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(err: Error) {
    return {
      hasError: true,
      message: err?.message || 'Unable to display this audit log record.',
    };
  }

  componentDidCatch(err: Error, info: React.ErrorInfo): void {
    console.error('AuditLogInspectModal error boundary caught:', err, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 space-y-4 text-xs">
          <div className="p-4 rounded-2xl bg-rose-950/50 border border-rose-500/50 text-rose-200 flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-rose-400 flex-shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold text-rose-100">Audit Inspection Render Fallback</p>
              <p className="text-rose-300/90 leading-relaxed">{this.state.message}</p>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={this.props.onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold border border-slate-700 transition inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Audit Log
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export const AuditLogInspectModal: React.FC<AuditLogInspectModalProps> = ({
  isOpen,
  isLoading,
  error,
  log,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const newStateObj = log ? asRecord(log.new_state) : null;
  const actionLabel = log ? safeText(log.action_label || formatAuditActionLabel(log.action), 'Audit Event') : 'Audit Log Inspection';
  const activityCategory = log ? log.activity_category || getAuditActivityCategory(log.action) : 'system_settings';

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="audit-inspect-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl overflow-y-auto max-h-[90vh] flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900/95 sticky top-0 z-10">
          <div className="min-w-0 pr-4">
            <h3 id="audit-inspect-modal-title" className="text-base font-bold text-slate-100 truncate">
              {isLoading ? 'Inspecting Audit Log Entry...' : error || !log ? 'Audit Record Unavailable' : actionLabel}
            </h3>
            {log && !isLoading && !error && (
              <p className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                Audit ID: {safeText(log.id)} • Code: {safeText(log.action)}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspection"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition flex-shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <AuditInspectErrorBoundary key={log?.id || (error ? 'err' : 'loading')} onClose={onClose}>
          {isLoading ? (
            <div className="p-10 flex flex-col items-center justify-center text-center space-y-3">
              <Loader2 className="w-8 h-8 text-purple-400 animate-spin" />
              <p className="text-xs font-semibold text-slate-200">Retrieving audit record details...</p>
              <p className="text-[11px] text-slate-400">Verifying administrator permissions and loading snapshot.</p>
            </div>
          ) : error || !log ? (
            <div className="p-6 space-y-4 text-xs">
              <div className="p-4 rounded-2xl bg-rose-950/50 border border-rose-500/50 text-rose-200 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-rose-400 flex-shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold text-rose-100">Unable to Inspect Audit Log Entry</p>
                  <p className="text-rose-300/90 leading-relaxed">
                    {error || 'The requested audit log record is missing or unavailable.'}
                  </p>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold border border-slate-700 transition inline-flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Audit Log
                </button>
              </div>
            </div>
          ) : (
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-950/75 border border-slate-800 space-y-1">
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Actor</span>
                  <p className="font-bold text-slate-100">
                    {safeText(log.user_name || newStateObj?.full_name, 'System Process')}
                  </p>
                  <p className="font-mono text-blue-300 text-[11px]">
                    USN / Staff ID: {safeText(log.user_identifier || newStateObj?.identifier || newStateObj?.student_id || newStateObj?.staff_id)}
                  </p>
                  <p className="text-slate-400">
                    Role: <span className="uppercase text-slate-200 font-semibold">{safeText(log.user_role, 'system')}</span>
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950/75 border border-slate-800 space-y-1">
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Timestamp &amp; Scope</span>
                  <p className="font-mono text-slate-200">{safeFormatDate(log.created_at)}</p>
                  <p className="text-slate-400">
                    Department: <span className="text-slate-200">{safeText(log.department || newStateObj?.department, 'Institutional / N/A')}</span>
                  </p>
                  <p className="text-slate-400 break-words">
                    Affected Entity:{' '}
                    <span className="font-mono text-slate-300">
                      {safeText(log.entity_type, 'record')} ({safeText(log.entity_id)})
                    </span>
                  </p>
                </div>
              </div>

              {(activityCategory === 'account_creation' || Boolean(newStateObj?.created_by_mode)) && (
                <div className="p-4 rounded-xl bg-emerald-950/25 border border-emerald-500/30 text-xs space-y-1.5">
                  <span className="text-[10px] uppercase font-bold text-emerald-400 block">
                    Account Creation Details
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-300">
                    <p>Full Name: <strong>{safeText(newStateObj?.full_name || log.user_name)}</strong></p>
                    <p>USN / Staff ID: <strong className="font-mono">{safeText(newStateObj?.identifier || log.user_identifier)}</strong></p>
                    <p>Account Role: <strong className="uppercase">{safeText(newStateObj?.role || log.user_role)}</strong></p>
                    <p>Department: <strong>{safeText(newStateObj?.department || log.department, 'Institutional')}</strong></p>
                    <p>Created By: <strong>{safeText(newStateObj?.created_by_mode, 'Authorized Process')}</strong></p>
                    <p>Verification Status: <strong>{safeText(newStateObj?.verification_status, 'VERIFIED')}</strong></p>
                    <p>Activation Status: <strong>{newStateObj?.is_active !== false ? 'Active' : 'Inactive'}</strong></p>
                    <p>Created At: <strong className="font-mono">{safeFormatDate(newStateObj?.created_at || log.created_at)}</strong></p>
                  </div>
                </div>
              )}

              {log.summary && (
                <div className="p-3.5 rounded-xl bg-slate-950/75 border border-slate-800 text-xs text-slate-200">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Summary</span>
                  <p className="leading-relaxed">{safeText(log.summary)}</p>
                </div>
              )}

              {(log.ip_address || log.user_agent) && (
                <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 text-[11px] text-slate-400 flex flex-wrap gap-x-4 gap-y-1">
                  {log.ip_address && (
                    <span>
                      Origin: <span className="font-mono text-slate-300">{safeText(log.ip_address)}</span>
                    </span>
                  )}
                  {log.user_agent && (
                    <span className="truncate max-w-full">
                      Client: <span className="font-mono text-slate-300">{safeText(log.user_agent)}</span>
                    </span>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px] font-mono">
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Previous State</span>
                  <pre className="whitespace-pre-wrap break-all text-slate-400">
                    {safePrettyJson(log.previous_state)}
                  </pre>
                </div>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Recorded State / Event Data</span>
                  <pre className="whitespace-pre-wrap break-all text-emerald-300">
                    {safePrettyJson(log.new_state)}
                  </pre>
                </div>
              </div>

              <div className="flex justify-end pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold border border-slate-700 transition inline-flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Audit Log
                </button>
              </div>
            </div>
          )}
        </AuditInspectErrorBoundary>
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};
