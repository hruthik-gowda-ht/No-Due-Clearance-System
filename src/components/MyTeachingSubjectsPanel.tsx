import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../services/api';
import {
  AcademicPeriod,
  Department,
  StaffSubjectAssignment,
  Subject,
  UserProfile,
} from '../types/database';
import {
  AlertTriangle,
  BookOpen,
  Building,
  Calendar,
  CheckCircle2,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';

interface MyTeachingSubjectsPanelProps {
  user: UserProfile;
  assignedSubjects: StaffSubjectAssignment[];
  onAssignmentsChanged: () => Promise<void> | void;
  onNotify?: (msg: { type: 'success' | 'error'; text: string }) => void;
}

export const MyTeachingSubjectsPanel: React.FC<MyTeachingSubjectsPanelProps> = ({
  user,
  assignedSubjects,
  onAssignmentsChanged,
  onNotify,
}) => {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [academicPeriods, setAcademicPeriods] = useState<AcademicPeriod[]>([]);
  const [catalogSubjects, setCatalogSubjects] = useState<Subject[]>([]);

  const [selectedDeptId, setSelectedDeptId] = useState<string>(user.department_id || '');
  const [academicYear, setAcademicYear] = useState<string>(user.academic_year || '2026-2027');
  const [semester, setSemester] = useState<number>(user.semester || 5);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');

  const [isLoadingCatalog, setIsLoadingCatalog] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [panelFeedback, setPanelFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const normalizeYear = (yr?: string) =>
    (yr || '').replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\s+/g, '');

  const isEligibleVerifiedAccount =
    user.is_active === true &&
    user.is_verified !== false &&
    user.verification_status === 'VERIFIED' &&
    (user.role === 'faculty' || user.role === 'hod');

  useEffect(() => {
    loadMetadata();
  }, [user.id]);

  useEffect(() => {
    loadCatalogForSelection();
  }, [selectedDeptId, semester, academicYear]);

  const loadMetadata = async () => {
    try {
      const [depts, periods] = await Promise.all([
        api.getDepartments(),
        api.getAcademicPeriods(),
      ]);
      const activeDepts = depts.filter((d) => d.is_active);
      setDepartments(activeDepts);
      setAcademicPeriods(periods);

      if (!selectedDeptId && activeDepts.length > 0) {
        const homeDept = activeDepts.find(
          (d) =>
            d.id === user.department_id ||
            d.name.toLowerCase() === (user.department || '').toLowerCase() ||
            d.code.toLowerCase() === (user.department || '').toLowerCase()
        );
        setSelectedDeptId(homeDept?.id || activeDepts[0].id);
      }
      if (user.academic_year) {
        setAcademicYear(normalizeYear(user.academic_year));
      }
    } catch (err) {
      console.error('Failed to load teaching metadata:', err);
    }
  };

  const loadCatalogForSelection = async () => {
    if (!selectedDeptId || !semester || !academicYear) {
      setCatalogSubjects([]);
      setSelectedSubjectId('');
      return;
    }
    try {
      setIsLoadingCatalog(true);
      const list = await api.getSubjects(selectedDeptId, semester, normalizeYear(academicYear));
      setCatalogSubjects(list);
      setSelectedSubjectId((prev) => (list.some((s) => s.id === prev) ? prev : ''));
    } catch (err) {
      console.error('Failed to load catalog subjects:', err);
      setCatalogSubjects([]);
    } finally {
      setIsLoadingCatalog(false);
    }
  };

  const academicYearOptions = useMemo(() => {
    const set = new Set<string>(['2026-2027', '2025-2026', '2024-2025']);
    academicPeriods.forEach((p) => {
      if (p.academic_year) set.add(normalizeYear(p.academic_year));
    });
    if (user.academic_year) set.add(normalizeYear(user.academic_year));
    return Array.from(set).sort().reverse();
  }, [academicPeriods, user.academic_year]);

  const activeAssignedKeys = useMemo(() => {
    return new Set(
      assignedSubjects.map(
        (a) =>
          `${a.subject_id}::${a.semester}::${normalizeYear(a.academic_year)}`
      )
    );
  }, [assignedSubjects]);

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    setPanelFeedback(null);
    if (!selectedSubjectId) {
      const msg = 'Please select an existing subject from the Subject Catalog.';
      setPanelFeedback({ type: 'error', text: msg });
      onNotify?.({ type: 'error', text: msg });
      return;
    }

    try {
      setIsSubmitting(true);
      const created = await api.addSelfTeachingSubject({
        staffId: user.id,
        subjectId: selectedSubjectId,
        departmentId: selectedDeptId,
        semester,
        academicYear: normalizeYear(academicYear),
      });
      setSelectedSubjectId('');
      const msg = `Added "${created.subject_name}" (${created.department_name || selectedDeptId}, Sem ${created.semester}, ${created.academic_year}) to your teaching subjects.`;
      setPanelFeedback({ type: 'success', text: msg });
      onNotify?.({ type: 'success', text: msg });
      await onAssignmentsChanged();
    } catch (err: any) {
      const msg = err.message || 'Unable to add teaching subject.';
      setPanelFeedback({ type: 'error', text: msg });
      onNotify?.({ type: 'error', text: msg });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemoveSelfSubject = async (assignment: StaffSubjectAssignment) => {
    setPanelFeedback(null);
    try {
      setRemovingId(assignment.id);
      await api.removeSelfTeachingSubject({
        assignmentId: assignment.id,
        staffId: user.id,
      });
      const msg = `Removed self-added teaching subject "${assignment.subject_name}" (Sem ${assignment.semester}, ${assignment.academic_year}).`;
      setPanelFeedback({ type: 'success', text: msg });
      onNotify?.({ type: 'success', text: msg });
      await onAssignmentsChanged();
    } catch (err: any) {
      const msg = err.message || 'Cannot remove teaching subject assignment.';
      setPanelFeedback({ type: 'error', text: msg });
      onNotify?.({ type: 'error', text: msg });
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Add Catalog Subject Card */}
      <div className="glass-panel rounded-3xl p-6 border border-slate-700/80 shadow-2xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-indigo-400" />
              My Teaching Subjects
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Add subjects you teach directly from the institutional Subject Catalog if they have not been assigned yet. Matching students can select you immediately after saving.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-[11px] font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            Catalog-Restricted Self-Assignment
          </span>
        </div>

        {panelFeedback && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
              panelFeedback.type === 'success'
                ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                : 'bg-rose-950/40 border-rose-500/40 text-rose-300'
            }`}
          >
            {panelFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-400 flex-shrink-0" />
            )}
            <span>{panelFeedback.text}</span>
          </div>
        )}

        {!isEligibleVerifiedAccount ? (
          <div className="p-4 rounded-xl bg-amber-950/30 border border-amber-500/40 text-xs text-amber-200 flex items-center gap-2">
            <Lock className="w-4 h-4 text-amber-400 flex-shrink-0" />
            <span>
              Only active, Admin-verified Faculty or HOD accounts can add teaching subject assignments.
            </span>
          </div>
        ) : (
          <form onSubmit={handleAddSubject} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {/* Department / Branch */}
              <div>
                <label
                  htmlFor="self-sub-dept"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1.5 flex items-center gap-1.5"
                >
                  <Building className="w-3.5 h-3.5 text-blue-400" />
                  Department / Branch
                </label>
                <select
                  id="self-sub-dept"
                  value={selectedDeptId}
                  onChange={(e) => setSelectedDeptId(e.target.value)}
                  required
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-indigo-500"
                >
                  <option value="">-- Select Department --</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Academic Year */}
              <div>
                <label
                  htmlFor="self-sub-year"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1.5 flex items-center gap-1.5"
                >
                  <Calendar className="w-3.5 h-3.5 text-cyan-400" />
                  Academic Year
                </label>
                <select
                  id="self-sub-year"
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  required
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-indigo-500"
                >
                  {academicYearOptions.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>

              {/* Semester */}
              <div>
                <label
                  htmlFor="self-sub-sem"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1.5 flex items-center gap-1.5"
                >
                  <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
                  Semester
                </label>
                <select
                  id="self-sub-sem"
                  value={semester}
                  onChange={(e) => setSemester(Number(e.target.value))}
                  required
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-indigo-500"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                    <option key={s} value={s}>
                      Semester {s}
                    </option>
                  ))}
                </select>
              </div>

              {/* Subject from Institutional Catalog */}
              <div>
                <label
                  htmlFor="self-sub-catalog"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1.5 flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5 text-indigo-400" />
                  Catalog Subject
                </label>
                <select
                  id="self-sub-catalog"
                  value={selectedSubjectId}
                  onChange={(e) => setSelectedSubjectId(e.target.value)}
                  disabled={isLoadingCatalog || catalogSubjects.length === 0}
                  required
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-indigo-500 disabled:opacity-60"
                >
                  <option value="">
                    {isLoadingCatalog
                      ? 'Loading catalog...'
                      : catalogSubjects.length === 0
                      ? 'No catalog subjects found'
                      : '-- Select Subject from Catalog --'}
                  </option>
                  {catalogSubjects.map((sub) => {
                    const already = activeAssignedKeys.has(
                      `${sub.id}::${semester}::${normalizeYear(academicYear)}`
                    );
                    return (
                      <option key={sub.id} value={sub.id} disabled={already}>
                        {sub.code} — {sub.name}{already ? ' (Already Assigned)' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-slate-400">
                Only subjects configured in the institutional Subject Catalog for the selected department, semester, and academic year can be added.
              </p>
              <button
                type="submit"
                disabled={isSubmitting || !selectedSubjectId}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-lg shadow-indigo-900/30 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 flex-shrink-0"
              >
                <Plus className="w-4 h-4" />
                {isSubmitting ? 'Adding Subject...' : 'Add Teaching Subject'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Currently Assigned Teaching Subjects Table */}
      <div className="glass-panel rounded-3xl border border-slate-700/80 shadow-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-800 bg-slate-900/60 flex items-center justify-between">
          <h4 className="text-sm font-bold text-slate-100">
            My Currently Assigned Subjects ({assignedSubjects.length})
          </h4>
          <span className="text-[11px] text-slate-400">
            Self-added subjects unused by active clearance requests may be removed cleanly
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/80 text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
              <tr>
                <th className="p-4">Subject</th>
                <th className="p-4">Department / Branch</th>
                <th className="p-4">Year &amp; Semester</th>
                <th className="p-4">Assignment Origin</th>
                <th className="p-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {assignedSubjects.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-500">
                    No active teaching subjects assigned to your account yet. Add a subject above from the catalog.
                  </td>
                </tr>
              ) : (
                assignedSubjects.map((a) => {
                  const isSelfAdded =
                    a.assignment_source === 'faculty_self' ||
                    a.assignment_source === 'hod_self' ||
                    a.assigned_by === user.id;
                  return (
                    <tr key={a.id} className="hover:bg-slate-800/30 transition">
                      <td className="p-4">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 font-mono text-[10px]">
                            {a.subject_code}
                          </span>
                          <span className="font-bold text-slate-100">{a.subject_name}</span>
                        </div>
                      </td>
                      <td className="p-4 text-slate-300">
                        {a.department_name || a.department_id}
                      </td>
                      <td className="p-4 font-mono text-slate-300">
                        {a.academic_year} • Sem {a.semester}
                      </td>
                      <td className="p-4">
                        {isSelfAdded ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-blue-500/15 text-blue-300 border border-blue-500/30 text-[10px] font-bold">
                            Self-Added
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold">
                            Admin-Assigned
                          </span>
                        )}
                      </td>
                      <td className="p-4 text-right">
                        {isSelfAdded ? (
                          <button
                            type="button"
                            onClick={() => handleRemoveSelfSubject(a)}
                            disabled={removingId === a.id}
                            className="px-3 py-1 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 border border-rose-700/50 text-rose-300 text-[11px] font-semibold inline-flex items-center gap-1 transition disabled:opacity-50"
                          >
                            <Trash2 className="w-3 h-3" />
                            {removingId === a.id ? 'Removing...' : 'Remove'}
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                            <Lock className="w-3 h-3" />
                            Admin Managed
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
