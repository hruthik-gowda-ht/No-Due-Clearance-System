// ==============================================================================
// Shared Multi-Subject Assignment Builder (Staff Registration & Admin Portal)
// Supports one teacher handling multiple subjects across multiple semesters
// ==============================================================================

import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { Subject, TeacherSubjectInput } from '../types/database';
import { BookOpen, Plus, X, AlertCircle } from 'lucide-react';

interface TeacherSubjectAssignmentsEditorProps {
  assignments: TeacherSubjectInput[];
  onChange: (next: TeacherSubjectInput[]) => void;
  departmentIdOrName?: string;
  academicYear?: string;
  defaultSemester?: number;
  disabled?: boolean;
}

export const TeacherSubjectAssignmentsEditor: React.FC<
  TeacherSubjectAssignmentsEditorProps
> = ({
  assignments,
  onChange,
  departmentIdOrName,
  academicYear = '2026-2027',
  defaultSemester = 5,
  disabled = false,
}) => {
  const [draftSubjectName, setDraftSubjectName] = useState('');
  const [draftSemester, setDraftSemester] = useState<number>(defaultSemester || 5);
  const [catalogSubjects, setCatalogSubjects] = useState<Subject[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadCatalog = async () => {
      if (!departmentIdOrName) {
        setCatalogSubjects([]);
        return;
      }
      try {
        const list = await api.getSubjects(departmentIdOrName, draftSemester);
        if (active) setCatalogSubjects(list);
      } catch {
        if (active) setCatalogSubjects([]);
      }
    };
    loadCatalog();
    return () => {
      active = false;
    };
  }, [departmentIdOrName, draftSemester]);

  const addSubjectEntries = (rawNames: string[], matchedCatalogSubj?: Subject) => {
    setErrorMsg(null);
    const next = [...assignments];
    const duplicates: string[] = [];

    for (const raw of rawNames) {
      const cleanName = raw.trim();
      if (!cleanName) continue;
      const sem = matchedCatalogSubj?.semester || draftSemester;
      const exists = next.some(
        (a) =>
          a.semester === sem &&
          a.subject_name.trim().toLowerCase() === cleanName.toLowerCase()
      );
      if (exists) {
        duplicates.push(`${cleanName} (Semester ${sem})`);
        continue;
      }
      next.push({
        subject_id: matchedCatalogSubj?.id,
        subject_code: matchedCatalogSubj?.code,
        subject_name: cleanName,
        semester: sem,
        academic_year: matchedCatalogSubj?.academic_year || academicYear,
      });
    }

    if (duplicates.length > 0 && next.length === assignments.length) {
      setErrorMsg(`Duplicate assignment prevented: ${duplicates.join(', ')} is already assigned.`);
      return;
    }

    onChange(next);
    setDraftSubjectName('');
    if (duplicates.length > 0) {
      setErrorMsg(`Skipped duplicate(s): ${duplicates.join(', ')}`);
    }
  };

  const handleAddClick = () => {
    const rawList = draftSubjectName
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (rawList.length === 0) {
      setErrorMsg('Enter a subject name or choose one from the catalog before adding.');
      return;
    }
    addSubjectEntries(rawList);
  };

  const handleRemove = (index: number) => {
    setErrorMsg(null);
    onChange(assignments.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
        <div className="sm:col-span-6">
          <label className="block text-[11px] text-slate-400 mb-1">
            Subject Name (or comma-separated)
          </label>
          <input
            type="text"
            disabled={disabled}
            value={draftSubjectName}
            onChange={(e) => {
              setDraftSubjectName(e.target.value);
              setErrorMsg(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddClick();
              }
            }}
            placeholder="e.g. Operating Systems, Networks"
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div className="sm:col-span-3">
          <label className="block text-[11px] text-slate-400 mb-1">Semester</label>
          <select
            disabled={disabled}
            value={draftSemester}
            onChange={(e) => {
              setDraftSemester(Number(e.target.value));
              setErrorMsg(null);
            }}
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-indigo-500"
          >
            {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
              <option key={s} value={s}>
                Semester {s}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-3 flex items-end">
          <button
            type="button"
            disabled={disabled}
            onClick={handleAddClick}
            className="w-full px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Subject</span>
          </button>
        </div>
      </div>

      {/* Existing department catalog quick picks for selected semester */}
      {catalogSubjects.length > 0 && (
        <div className="space-y-1">
          <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block">
            Available Department Subjects (Sem {draftSemester}) — Click to Assign:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {catalogSubjects.map((sub) => {
              const alreadyAdded = assignments.some(
                (a) =>
                  a.semester === sub.semester &&
                  a.subject_name.trim().toLowerCase() === sub.name.trim().toLowerCase()
              );
              return (
                <button
                  key={sub.id}
                  type="button"
                  disabled={disabled || alreadyAdded}
                  onClick={() => addSubjectEntries([sub.name], sub)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition ${
                    alreadyAdded
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 cursor-default'
                      : 'bg-slate-900 hover:bg-indigo-600/20 text-slate-300 hover:text-indigo-200 border-slate-700'
                  }`}
                >
                  {sub.name} ({sub.code}) {alreadyAdded ? '✓' : '+'}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="p-2.5 rounded-xl bg-amber-950/30 border border-amber-500/40 text-[11px] text-amber-200 flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Assigned Subjects List */}
      <div className="space-y-1.5">
        <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block">
          Assigned Subjects ({assignments.length})
        </span>
        {assignments.length === 0 ? (
          <p className="text-[11px] text-slate-500 italic">
            No subjects added yet. Use the inputs above to assign one or more subjects across semesters.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {assignments.map((item, idx) => (
              <span
                key={`${item.subject_name}-${item.semester}-${idx}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-indigo-500/15 text-indigo-200 border border-indigo-500/35 text-xs font-medium"
              >
                <BookOpen className="w-3 h-3 text-indigo-400" />
                <span>{item.subject_name}</span>
                <span className="px-1.5 py-0.2 rounded bg-slate-900/90 text-blue-300 font-mono text-[10px] border border-slate-700">
                  Sem {item.semester}
                </span>
                {!disabled && (
                  <button
                    type="button"
                    onClick={() => handleRemove(idx)}
                    className="ml-0.5 text-slate-400 hover:text-rose-400 transition"
                    title={`Remove ${item.subject_name}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
