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
  BookOpen,
  Building,
  Calendar,
  CheckCircle2,
  Filter,
  GitBranch,
  Layers,
  Plus,
  Power,
  Search,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';

interface TeacherAcademicAssignmentPanelProps {
  adminId: string;
  profiles: UserProfile[];
  departments: Department[];
  onDataChanged: () => Promise<void> | void;
  onNotify: (msg: { type: 'success' | 'error'; text: string }) => void;
}

interface QueuedSubjectDraft {
  key: string;
  subjectId?: string;
  subjectCode?: string;
  subjectName: string;
}

export const TeacherAcademicAssignmentPanel: React.FC<TeacherAcademicAssignmentPanelProps> = ({
  adminId,
  profiles,
  departments,
  onDataChanged,
  onNotify,
}) => {
  const [assignments, setAssignments] = useState<StaffSubjectAssignment[]>([]);
  const [catalogSubjects, setCatalogSubjects] = useState<Subject[]>([]);
  const [academicPeriods, setAcademicPeriods] = useState<AcademicPeriod[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Assignment Builder Form State
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [selectedDeptId, setSelectedDeptId] = useState('');
  const [academicYear, setAcademicYear] = useState('2026-2027');
  const [semester, setSemester] = useState<number>(5);
  const [queuedSubjects, setQueuedSubjects] = useState<QueuedSubjectDraft[]>([]);
  const [customSubjectName, setCustomSubjectName] = useState('');
  const [customSubjectCode, setCustomSubjectCode] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Directory Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTeacherId, setFilterTeacherId] = useState('ALL');
  const [filterDeptId, setFilterDeptId] = useState('ALL');
  const [filterSemester, setFilterSemester] = useState<string>('ALL');
  const [filterYear, setFilterYear] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

  const verifiedTeachers = useMemo(
    () =>
      profiles
        .filter(
          (p) =>
            (p.role === 'faculty' || p.role === 'hod') &&
            p.is_active === true &&
            p.is_verified !== false &&
            p.verification_status === 'VERIFIED'
        )
        .sort((a, b) => a.full_name.localeCompare(b.full_name)),
    [profiles]
  );

  const loadAssignmentsData = async () => {
    try {
      setIsLoading(true);
      const [allAssigns, allSubs, periods] = await Promise.all([
        api.getStaffSubjectAssignments(),
        api.getSubjects(),
        api.getAcademicPeriods(),
      ]);
      setAssignments(allAssigns);
      setCatalogSubjects(allSubs);
      setAcademicPeriods(periods);
    } catch (err: any) {
      onNotify({ type: 'error', text: err.message || 'Failed to load teacher subject assignments.' });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAssignmentsData();
  }, []);

  useEffect(() => {
    if (!selectedTeacherId && verifiedTeachers.length > 0) {
      setSelectedTeacherId(verifiedTeachers[0].id);
      if (!selectedDeptId && verifiedTeachers[0].department_id) {
        setSelectedDeptId(verifiedTeachers[0].department_id);
      }
    }
  }, [verifiedTeachers]);

  useEffect(() => {
    if (!selectedDeptId && departments.length > 0) {
      setSelectedDeptId(departments[0].id);
    }
  }, [departments]);

  const academicYearOptions = useMemo(() => {
    const set = new Set<string>(['2026-2027', '2025-2026', '2024-2025']);
    academicPeriods.forEach((p) => {
      if (p.academic_year) set.add(p.academic_year);
    });
    assignments.forEach((a) => {
      if (a.academic_year) set.add(a.academic_year);
    });
    return Array.from(set).sort().reverse();
  }, [academicPeriods, assignments]);

  const selectedTeacher = useMemo(
    () => verifiedTeachers.find((t) => t.id === selectedTeacherId) || null,
    [verifiedTeachers, selectedTeacherId]
  );

  const selectedBranchObj = useMemo(
    () => departments.find((d) => d.id === selectedDeptId) || null,
    [departments, selectedDeptId]
  );

  const isCrossBranch = useMemo(() => {
    if (!selectedTeacher || !selectedBranchObj) return false;
    const teacherDept = (selectedTeacher.department_id || selectedTeacher.department || '').trim().toLowerCase();
    return (
      teacherDept !== selectedBranchObj.id.trim().toLowerCase() &&
      teacherDept !== selectedBranchObj.name.trim().toLowerCase() &&
      teacherDept !== selectedBranchObj.code.trim().toLowerCase()
    );
  }, [selectedTeacher, selectedBranchObj]);

  const resolveDeptName = (deptIdOrName?: string, explicitName?: string) => {
    if (explicitName) return explicitName;
    if (!deptIdOrName) return 'Unassigned';
    const match = departments.find(
      (d) =>
        d.id.toLowerCase() === deptIdOrName.toLowerCase() ||
        d.code.toLowerCase() === deptIdOrName.toLowerCase() ||
        d.name.toLowerCase() === deptIdOrName.toLowerCase()
    );
    return match ? `${match.code} — ${match.name}` : deptIdOrName;
  };

  // Existing catalog subjects for the chosen Branch + Semester + Academic Year
  const branchPeriodSubjects = useMemo(() => {
    if (!selectedDeptId) return [];
    const seen = new Set<string>();
    const branchMatch = (val?: string) => {
      if (!val || !selectedBranchObj) return false;
      const clean = val.trim().toLowerCase();
      return (
        clean === selectedBranchObj.id.toLowerCase() ||
        clean === selectedBranchObj.name.toLowerCase() ||
        clean === selectedBranchObj.code.toLowerCase()
      );
    };
    return catalogSubjects
      .filter((s) => {
        if (s.semester !== semester) return false;
        if (s.academic_year && s.academic_year !== academicYear) return false;
        if (!branchMatch(s.department_id) && !branchMatch(s.department_name)) return false;
        const key = s.name.trim().toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [catalogSubjects, selectedDeptId, selectedBranchObj, semester, academicYear]);

  // Active assignments for the selected teacher in the current (branch, year, semester)
  const existingTeacherPeriodSubjectNames = useMemo(() => {
    if (!selectedTeacherId || !selectedBranchObj) return new Set<string>();
    const branchMatch = (val?: string) => {
      if (!val) return false;
      const clean = val.trim().toLowerCase();
      return (
        clean === selectedBranchObj.id.toLowerCase() ||
        clean === selectedBranchObj.name.toLowerCase() ||
        clean === selectedBranchObj.code.toLowerCase()
      );
    };
    return new Set(
      assignments
        .filter(
          (a) =>
            a.faculty_id === selectedTeacherId &&
            a.is_active !== false &&
            a.semester === semester &&
            a.academic_year === academicYear &&
            (branchMatch(a.department_id) || branchMatch(a.department_name))
        )
        .map((a) => a.subject_name.trim().toLowerCase())
    );
  }, [assignments, selectedTeacherId, selectedBranchObj, semester, academicYear]);

  // Clear already-assigned items if teacher/branch/semester/year changes
  useEffect(() => {
    setQueuedSubjects((prev) =>
      prev.filter((item) => !existingTeacherPeriodSubjectNames.has(item.subjectName.trim().toLowerCase()))
    );
  }, [existingTeacherPeriodSubjectNames]);

  const toggleCatalogSubject = (subj: Subject) => {
    const cleanKey = subj.name.trim().toLowerCase();
    if (existingTeacherPeriodSubjectNames.has(cleanKey)) return;

    setQueuedSubjects((prev) => {
      const exists = prev.some((q) => q.subjectName.trim().toLowerCase() === cleanKey);
      if (exists) {
        return prev.filter((q) => q.subjectName.trim().toLowerCase() !== cleanKey);
      }
      return [
        ...prev,
        {
          key: `cat-${subj.id}`,
          subjectId: subj.id,
          subjectCode: subj.code,
          subjectName: subj.name,
        },
      ];
    });
  };

  const handleAddCustomSubject = () => {
    const cleanName = customSubjectName.trim();
    if (!cleanName) return;

    const parts = cleanName
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const nextItems: QueuedSubjectDraft[] = [];
    for (const part of parts) {
      const lower = part.toLowerCase();
      if (existingTeacherPeriodSubjectNames.has(lower)) {
        onNotify({
          type: 'error',
          text: `${selectedTeacher?.full_name || 'Teacher'} is already assigned to "${part}" for this branch, semester, and year.`,
        });
        continue;
      }
      if (
        queuedSubjects.some((q) => q.subjectName.trim().toLowerCase() === lower) ||
        nextItems.some((q) => q.subjectName.trim().toLowerCase() === lower)
      ) {
        continue;
      }
      const matchingCatalog = branchPeriodSubjects.find(
        (s) => s.name.trim().toLowerCase() === lower
      );
      nextItems.push({
        key: `custom-${Date.now()}-${lower}-${Math.random().toString(36).slice(2, 5)}`,
        subjectId: matchingCatalog?.id,
        subjectCode:
          parts.length === 1 && customSubjectCode.trim()
            ? customSubjectCode.trim().toUpperCase()
            : matchingCatalog?.code,
        subjectName: matchingCatalog?.name || part,
      });
    }

    if (nextItems.length > 0) {
      setQueuedSubjects((prev) => [...prev, ...nextItems]);
      setCustomSubjectName('');
      setCustomSubjectCode('');
    }
  };

  const handleSaveBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTeacherId || !selectedDeptId) {
      onNotify({ type: 'error', text: 'Please select both a Verified Teacher and a Department / Branch.' });
      return;
    }

    let subjectsToSave = [...queuedSubjects];
    if (subjectsToSave.length === 0 && customSubjectName.trim()) {
      subjectsToSave = customSubjectName
        .split(',')
        .map((n) => n.trim())
        .filter(Boolean)
        .map((n, idx) => ({
          key: `inline-${idx}`,
          subjectCode: idx === 0 && customSubjectCode.trim() ? customSubjectCode.trim().toUpperCase() : undefined,
          subjectName: n,
        }));
    }

    if (subjectsToSave.length === 0) {
      onNotify({ type: 'error', text: 'Select or enter at least one subject to assign.' });
      return;
    }

    try {
      setIsSaving(true);
      const created = await api.saveTeacherSubjectAssignmentsBatch({
        facultyId: selectedTeacherId,
        departmentId: selectedDeptId,
        academicYear,
        semester,
        subjects: subjectsToSave.map((s) => ({
          subjectId: s.subjectId,
          subjectCode: s.subjectCode,
          subjectName: s.subjectName,
        })),
        adminId,
      });

      setQueuedSubjects([]);
      setCustomSubjectName('');
      setCustomSubjectCode('');
      await Promise.all([loadAssignmentsData(), Promise.resolve(onDataChanged())]);
      onNotify({
        type: 'success',
        text: `Saved ${created.length} assignment${created.length === 1 ? '' : 's'} for ${selectedTeacher?.full_name || 'teacher'} (${selectedBranchObj?.code || selectedDeptId}, Sem ${semester}, ${academicYear}).`,
      });
    } catch (err: any) {
      onNotify({ type: 'error', text: err.message || 'Failed to save subject assignment.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleAssignment = async (a: StaffSubjectAssignment) => {
    const nextActive = a.is_active === false;
    try {
      await api.toggleTeacherSubjectAssignmentStatus({
        assignmentId: a.id,
        isActive: nextActive,
        adminId,
      });
      await Promise.all([loadAssignmentsData(), Promise.resolve(onDataChanged())]);
      onNotify({
        type: 'success',
        text: `${nextActive ? 'Activated' : 'Deactivated'} assignment: ${a.faculty_name} → ${a.subject_name} (Sem ${a.semester}).`,
      });
    } catch (err: any) {
      onNotify({ type: 'error', text: err.message || 'Failed to update assignment status.' });
    }
  };

  const handleRemoveAssignment = async (a: StaffSubjectAssignment) => {
    try {
      await api.removeTeacherSubjectAssignment({
        assignmentId: a.id,
        adminId,
      });
      await Promise.all([loadAssignmentsData(), Promise.resolve(onDataChanged())]);
      onNotify({
        type: 'success',
        text: `Removed future assignment "${a.subject_name}" (${resolveDeptName(a.department_id, a.department_name)}, Sem ${a.semester}) for ${a.faculty_name}. Historical submitted requests remain preserved.`,
      });
    } catch (err: any) {
      onNotify({ type: 'error', text: err.message || 'Failed to remove assignment.' });
    }
  };

  const filteredAssignments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...assignments]
      .filter((a) => {
        if (filterTeacherId !== 'ALL' && a.faculty_id !== filterTeacherId) return false;
        if (filterDeptId !== 'ALL') {
          const d = departments.find((item) => item.id === filterDeptId);
          const match =
            a.department_id === filterDeptId ||
            (d && (a.department_id === d.name || a.department_name === d.name || a.department_name === d.code));
          if (!match) return false;
        }
        if (filterSemester !== 'ALL' && a.semester !== Number(filterSemester)) return false;
        if (filterYear !== 'ALL' && a.academic_year !== filterYear) return false;
        if (filterStatus === 'ACTIVE' && a.is_active === false) return false;
        if (filterStatus === 'INACTIVE' && a.is_active !== false) return false;
        if (q) {
          const teacher = profiles.find((p) => p.id === a.faculty_id);
          const hay = `${a.faculty_name} ${teacher?.email || ''} ${teacher?.staff_id || ''} ${a.subject_name} ${a.subject_code} ${resolveDeptName(a.department_id, a.department_name)}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          (b.is_active !== false ? 1 : 0) - (a.is_active !== false ? 1 : 0) ||
          b.created_at.localeCompare(a.created_at)
      );
  }, [
    assignments,
    filterTeacherId,
    filterDeptId,
    filterSemester,
    filterYear,
    filterStatus,
    searchQuery,
    departments,
    profiles,
  ]);

  const teacherProfileAssignments = useMemo(() => {
    if (!selectedTeacher) return [];
    return assignments.filter((a) => a.faculty_id === selectedTeacher.id && a.is_active !== false);
  }, [assignments, selectedTeacher]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="glass-panel rounded-3xl p-6 border border-slate-700/80 shadow-2xl space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h3 className="text-lg font-bold text-slate-100 flex items-center gap-2">
              <Layers className="w-5 h-5 text-indigo-400" />
              Teacher Subject &amp; Academic Assignment
            </h3>
            <p className="text-xs text-slate-400 mt-1 max-w-3xl leading-relaxed">
              Control which verified teachers handle which subjects per branch, semester, and academic year.
              Students only see active Admin-assigned teachers for their exact branch, academic year, and semester (with faculty emails kept private).
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs flex-shrink-0">
            <span className="px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-bold">
              {assignments.filter((a) => a.is_active !== false).length} Active Assignments
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-indigo-500/10 border border-indigo-500/30 text-indigo-300 font-bold">
              {verifiedTeachers.length} Verified Teachers
            </span>
          </div>
        </div>

        {/* Assignment Creator Form */}
        <form onSubmit={handleSaveBatch} className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* 1. Verified Teacher */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1.5 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-indigo-400" />
                1. Verified Teacher <span className="text-rose-400">*</span>
              </label>
              <select
                aria-label="Select Verified Teacher"
                value={selectedTeacherId}
                onChange={(e) => setSelectedTeacherId(e.target.value)}
                required
                className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-indigo-500"
              >
                <option value="">-- Select Verified Teaching Staff --</option>
                {verifiedTeachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name} {t.role === 'hod' ? '[HOD] ' : ''}({t.department} • {t.staff_id || t.email})
                  </option>
                ))}
              </select>
              {selectedTeacher && (
                <p className="text-[10px] text-slate-400 mt-1 truncate">
                  {selectedTeacher.designation || 'Faculty'} • {selectedTeacher.email} • Home: {selectedTeacher.department}
                </p>
              )}
            </div>

            {/* 2. Department / Branch */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1.5 flex items-center gap-1.5">
                <Building className="w-3.5 h-3.5 text-blue-400" />
                2. Department / Branch <span className="text-rose-400">*</span>
              </label>
              <select
                aria-label="Select Department or Branch"
                value={selectedDeptId}
                onChange={(e) => setSelectedDeptId(e.target.value)}
                required
                className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-indigo-500"
              >
                <option value="">-- Select Branch --</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
              {isCrossBranch && selectedBranchObj && (
                <p className="text-[10px] text-amber-300 mt-1 flex items-center gap-1 font-medium">
                  <GitBranch className="w-3 h-3" />
                  Cross-branch authorization ({selectedTeacher?.department} → {selectedBranchObj.code})
                </p>
              )}
            </div>

            {/* 3. Academic Year */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1.5 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-cyan-400" />
                3. Academic Year <span className="text-rose-400">*</span>
              </label>
              <select
                aria-label="Select Academic Year"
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

            {/* 4. Semester */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1.5 flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
                4. Semester <span className="text-rose-400">*</span>
              </label>
              <select
                aria-label="Select Semester"
                value={semester}
                onChange={(e) => setSemester(Number(e.target.value))}
                required
                className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-indigo-500"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                  <option key={sem} value={sem}>
                    Semester {sem}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 5. Select One or Multiple Subjects */}
          <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  5. Select One or Multiple Subjects ({selectedBranchObj?.code || 'Branch'} • Sem {semester} • {academicYear})
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Click existing branch subjects below or add new subject titles to batch-assign them simultaneously.
                </p>
              </div>
              {queuedSubjects.length > 0 && (
                <button
                  type="button"
                  onClick={() => setQueuedSubjects([])}
                  className="text-[11px] text-slate-400 hover:text-white underline self-start sm:self-auto"
                >
                  Clear Queued ({queuedSubjects.length})
                </button>
              )}
            </div>

            {/* Catalog Subjects Multi-Select Chips */}
            {branchPeriodSubjects.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {branchPeriodSubjects.map((subj) => {
                  const cleanKey = subj.name.trim().toLowerCase();
                  const alreadyAssigned = existingTeacherPeriodSubjectNames.has(cleanKey);
                  const isQueued = queuedSubjects.some((q) => q.subjectName.trim().toLowerCase() === cleanKey);
                  return (
                    <button
                      key={subj.id}
                      type="button"
                      disabled={alreadyAssigned}
                      onClick={() => toggleCatalogSubject(subj)}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition flex items-center gap-1.5 ${
                        alreadyAssigned
                          ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300/70 cursor-not-allowed'
                          : isQueued
                          ? 'bg-indigo-600/30 border-indigo-400 text-white shadow-sm'
                          : 'bg-slate-950/70 border-slate-700 text-slate-300 hover:border-indigo-500/50 hover:text-white'
                      }`}
                    >
                      <span className="font-mono text-[10px] opacity-80">{subj.code}</span>
                      <span>{subj.name}</span>
                      {alreadyAssigned && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                          Assigned
                        </span>
                      )}
                      {isQueued && !alreadyAssigned && <CheckCircle2 className="w-3.5 h-3.5 text-indigo-300" />}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Add Subject Input Row */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-3">
                <label className="block text-[10px] font-semibold text-slate-400 mb-1 uppercase">
                  Subject Code (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. BCS502"
                  value={customSubjectCode}
                  onChange={(e) => setCustomSubjectCode(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-slate-100 text-xs font-mono uppercase focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div className="sm:col-span-6">
                <label className="block text-[10px] font-semibold text-slate-400 mb-1 uppercase">
                  Subject Name(s) — Comma-separated supported
                </label>
                <input
                  type="text"
                  placeholder="e.g. Computer Networks, DBMS"
                  value={customSubjectName}
                  onChange={(e) => setCustomSubjectName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomSubject();
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div className="sm:col-span-3 flex gap-2">
                <button
                  type="button"
                  onClick={handleAddCustomSubject}
                  className="flex-1 py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-xs font-bold transition flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add to Batch
                </button>
                <button
                  type="button"
                  title="Register subject directly into institutional Subject Catalog for this Branch, Year & Semester"
                  onClick={async () => {
                    const clean = customSubjectName.split(',')[0]?.trim();
                    if (!clean || !selectedDeptId || !selectedBranchObj) {
                      onNotify({ type: 'error', text: 'Enter a subject name and select branch/year/semester to add to the catalog.' });
                      return;
                    }
                    try {
                      const code = customSubjectCode.trim() || `${selectedBranchObj.code}${semester}0${catalogSubjects.length + 1}`;
                      await api.createSubject({
                        code,
                        name: clean,
                        departmentId: selectedBranchObj.id,
                        departmentName: selectedBranchObj.name,
                        semester,
                        academicYear,
                      });
                      setCustomSubjectName('');
                      setCustomSubjectCode('');
                      await loadAssignmentsData();
                      onNotify({ type: 'success', text: `Subject "${clean}" (${code}) added to Subject Catalog for ${selectedBranchObj.code} Sem ${semester}.` });
                    } catch (err: any) {
                      onNotify({ type: 'error', text: err.message || 'Failed to add subject to catalog.' });
                    }
                  }}
                  className="py-2 px-2.5 rounded-xl bg-emerald-950/60 hover:bg-emerald-900/70 border border-emerald-700/60 text-emerald-300 text-[11px] font-bold transition flex items-center justify-center gap-1 flex-shrink-0"
                >
                  Catalog+
                </button>
              </div>
            </div>

            {/* Queued Subjects Preview */}
            {queuedSubjects.length > 0 && (
              <div className="pt-2 border-t border-slate-800">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-indigo-300 mb-2">
                  Ready to Save ({queuedSubjects.length} subject{queuedSubjects.length === 1 ? '' : 's'})
                </span>
                <div className="flex flex-wrap gap-2">
                  {queuedSubjects.map((q) => (
                    <span
                      key={q.key}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/20 border border-indigo-500/40 text-indigo-200 text-xs font-semibold"
                    >
                      {q.subjectCode && <span className="font-mono text-[10px] text-indigo-300">{q.subjectCode}</span>}
                      <span>{q.subjectName}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setQueuedSubjects((prev) => prev.filter((item) => item.key !== q.key))
                        }
                        className="text-indigo-300 hover:text-white ml-0.5"
                        aria-label={`Remove ${q.subjectName} from queue`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <p className="text-[11px] text-slate-400">
              Note: Duplicate assignments for the same teacher, branch, semester, academic year, and subject are automatically blocked.
              Existing submitted requests keep their historical teachers.
            </p>
            <button
              type="submit"
              disabled={isSaving || !selectedTeacherId || !selectedDeptId}
              className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-lg shadow-indigo-900/30 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 flex-shrink-0"
            >
              <CheckCircle2 className="w-4 h-4" />
              {isSaving ? 'Saving Assignments...' : 'Save Subject Assignment(s)'}
            </button>
          </div>
        </form>

        {/* Active Profile Snapshot for Currently Selected Teacher */}
        {selectedTeacher && (
          <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800/90 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-200">
                Current Active Assignments — {selectedTeacher.full_name}
              </span>
              <span className="text-[11px] text-slate-400">
                {teacherProfileAssignments.length} active subject record{teacherProfileAssignments.length === 1 ? '' : 's'}
              </span>
            </div>
            {teacherProfileAssignments.length === 0 ? (
              <p className="text-xs text-slate-500 italic">
                No active subject assignments configured for {selectedTeacher.full_name} yet. Students cannot select this teacher until at least one active Admin assignment is saved.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {teacherProfileAssignments.map((a) => (
                  <span
                    key={a.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 text-[11px]"
                  >
                    <span className="font-mono text-[10px] text-indigo-300">{a.subject_code}</span>
                    <span className="font-semibold">{a.subject_name}</span>
                    <span className="text-[10px] text-slate-400">
                      ({resolveDeptName(a.department_id, a.department_name)} • Sem {a.semester} • {a.academic_year})
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Directory Table of All Configured Teacher Assignments */}
      <div className="glass-panel rounded-3xl p-6 border border-slate-700/80 shadow-2xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h4 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <Filter className="w-4 h-4 text-indigo-400" />
              Configured Teacher Subject &amp; Branch Mappings ({filteredAssignments.length})
            </h4>
            <p className="text-xs text-slate-400 mt-0.5">
              Deactivating or removing an assignment excludes it from future student requests while preserving already-submitted request records and approvals.
            </p>
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="lg:col-span-2 relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search teacher, email, code, or subject..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-indigo-500"
            />
          </div>
          <select
            aria-label="Filter by Teacher"
            value={filterTeacherId}
            onChange={(e) => setFilterTeacherId(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-indigo-500"
          >
            <option value="ALL">All Teachers</option>
            {verifiedTeachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.full_name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by Branch"
            value={filterDeptId}
            onChange={(e) => setFilterDeptId(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-indigo-500"
          >
            <option value="ALL">All Branches</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by Semester"
            value={filterSemester}
            onChange={(e) => setFilterSemester(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-indigo-500"
          >
            <option value="ALL">All Semesters</option>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
              <option key={s} value={String(s)}>
                Semester {s}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by Status"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-indigo-500"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active Only</option>
            <option value="INACTIVE">Inactive Only</option>
          </select>
        </div>

        {/* Table */}
        <div className="overflow-x-auto rounded-2xl border border-slate-800">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-900/90 border-b border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <th className="py-3 px-4">Teacher (Verified)</th>
                <th className="py-3 px-4">Subject</th>
                <th className="py-3 px-4">Branch</th>
                <th className="py-3 px-4">Year &amp; Sem</th>
                <th className="py-3 px-4">Assigned By</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-xs">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Loading teacher assignments...
                  </td>
                </tr>
              ) : filteredAssignments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    No teacher subject assignments match your current filter.
                  </td>
                </tr>
              ) : (
                filteredAssignments.map((a) => {
                  const teacher = profiles.find((p) => p.id === a.faculty_id);
                  const isActive = a.is_active !== false;
                  const isSelfAdded =
                    a.assignment_source === 'faculty_self' ||
                    a.assignment_source === 'hod_self' ||
                    (a.assigned_by && a.assigned_by === a.faculty_id);
                  const isHodStaff = teacher?.role === 'hod' || a.staff_role === 'hod';
                  const crossBranch =
                    teacher &&
                    teacher.department_id &&
                    a.department_id &&
                    teacher.department_id.toLowerCase() !== a.department_id.toLowerCase();
                  return (
                    <tr key={a.id} className="hover:bg-slate-900/50 transition">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <p className="font-bold text-slate-100">{a.faculty_name}</p>
                          {isHodStaff && (
                            <span className="px-1.5 py-0.5 rounded bg-purple-500/15 border border-purple-500/30 text-purple-300 text-[10px] font-bold">
                              HOD
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400">
                          {teacher?.email || 'No email'} {teacher?.staff_id ? `• ${teacher.staff_id}` : ''}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                            {a.subject_code}
                          </span>
                          <span className="font-semibold text-slate-200">{a.subject_name}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-slate-200 font-medium">
                          {resolveDeptName(a.department_id, a.department_name)}
                        </span>
                        {crossBranch && (
                          <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-semibold">
                            Cross-Branch
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-300 font-mono">
                        {a.academic_year} • Sem {a.semester}
                      </td>
                      <td className="py-3 px-4">
                        {a.assignment_source === 'faculty_created_approved' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold">
                            Faculty-Created / Admin-Approved
                          </span>
                        ) : isSelfAdded ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-300 border border-blue-500/30 text-[10px] font-bold">
                            Self-Added ({isHodStaff ? 'HOD' : 'Faculty'})
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 text-[10px] font-bold">
                            Admin{a.assigned_by_name ? ` (${a.assigned_by_name})` : ''}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            isActive
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : 'bg-slate-700/40 text-slate-400 border-slate-600'
                          }`}
                        >
                          {isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleToggleAssignment(a)}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition inline-flex items-center gap-1 ${
                            isActive
                              ? 'border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                          }`}
                        >
                          <Power className="w-3 h-3" />
                          {isActive ? 'Deactivate' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveAssignment(a)}
                          className="px-2.5 py-1 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 text-[11px] font-semibold transition inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" />
                          Remove
                        </button>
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
