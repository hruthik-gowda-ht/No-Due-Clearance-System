// ==============================================================================
// COLLEGE NO-DUE CLEARANCE MANAGEMENT SYSTEM
// NewRequest Page — Structured 5-Step Subject & Multi-Teacher Selection Flow
// ==============================================================================

import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';
import {
  AcademicPeriod,
  EligibleSubjectWithTeachers,
  NoDueRequest,
  SubjectTeacherSelection,
} from '../types/database';
import {
  GraduationCap,
  Calendar,
  AlertCircle,
  ArrowRight,
  ShieldAlert,
  CheckCircle2,
  Building,
  UserCheck,
  RefreshCw,
  BookOpen,
  Search,
  Check,
  Users,
  ClipboardCheck,
} from 'lucide-react';

export const NewRequest: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const normalizeYearStr = (val?: string) =>
    String(val || '2026-2027')
      .trim()
      .replace(/[\u2010-\u2015\u2212]/g, '-')
      .replace(/\s+/g, '');

  // Step 1 & 2: Academic Period Selections
  const [academicPeriods, setAcademicPeriods] = useState<AcademicPeriod[]>([]);
  const [academicYear, setAcademicYear] = useState<string>(normalizeYearStr(user?.academic_year || '2026-2027'));
  const [semester, setSemester] = useState<number | ''>(user?.semester || 5);

  // Step 3 & 4: Dynamic Subjects & Eligible Teachers
  const [applicableEntries, setApplicableEntries] = useState<EligibleSubjectWithTeachers[]>([]);
  const [selectedSubjectKeys, setSelectedSubjectKeys] = useState<string[]>([]);
  const [subjectTeacherMap, setSubjectTeacherMap] = useState<Record<string, string[]>>({});
  const [subjectSearch, setSubjectSearch] = useState('');
  const [isLoadingSubjects, setIsLoadingSubjects] = useState(false);
  const [subjectLoadError, setSubjectLoadError] = useState<string | null>(null);

  // Existing requests guard
  const [existingRequests, setExistingRequests] = useState<NoDueRequest[]>([]);

  // Step 5: Notes & Submission State
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (user && user.role === 'student') {
      if (user.academic_year) {
        setAcademicYear(normalizeYearStr(user.academic_year));
      }
      if (user.semester) {
        setSemester(user.semester);
      }
      loadInitialMetadata();
    }
  }, [user?.id]);

  useEffect(() => {
    if (user && user.role === 'student') {
      loadSubjectsAndTeachers();
    }
  }, [user, academicYear, semester]);

  const loadInitialMetadata = async () => {
    if (!user) return;
    try {
      const [periods, reqs] = await Promise.all([
        api.getAcademicPeriods(),
        api.getRequestsForStudent(user.id),
      ]);
      setAcademicPeriods(periods);
      setExistingRequests(reqs);
    } catch (err) {
      console.error('Failed to load academic metadata:', err);
    }
  };

  const loadSubjectsAndTeachers = async () => {
    if (!user) return;
    if (!academicYear || !semester || Number(semester) < 1 || Number(semester) > 8) {
      setApplicableEntries([]);
      setSelectedSubjectKeys([]);
      setSubjectTeacherMap({});
      return;
    }

    try {
      setIsLoadingSubjects(true);
      setSubjectLoadError(null);
      setSubmitError(null);

      const entries = await api.getSubjectsWithEligibleTeachers(
        user.department_id || user.department,
        Number(semester),
        normalizeYearStr(academicYear),
        user.department
      );
      setApplicableEntries(entries);

      // Clean out stale selections no longer applicable for this academic year/semester
      const validKeys = new Set(entries.map((e) => e.subject.id));
      setSelectedSubjectKeys((prev) => prev.filter((k) => validKeys.has(k)));
      setSubjectTeacherMap((prev) => {
        const next: Record<string, string[]> = {};
        entries.forEach((e) => {
          const prevIds = prev[e.subject.id] || [];
          const validIds = Array.from(
            new Set(prevIds.filter((tid) => e.teachers.some((t) => t.id === tid)))
          );
          if (validIds.length > 0) {
            next[e.subject.id] = validIds;
          }
        });
        return next;
      });
    } catch (err: any) {
      console.error('Failed to query semester subjects and eligible teachers:', err);
      setSubjectLoadError(err.message || 'Database error while loading subjects and verified teachers.');
    } finally {
      setIsLoadingSubjects(false);
    }
  };

  const academicYearOptions = useMemo(() => {
    const years = new Set<string>(['2026-2027', '2025-2026', '2024-2025']);
    academicPeriods.forEach((p) => {
      if (p.academic_year) years.add(normalizeYearStr(p.academic_year));
    });
    if (user?.academic_year) years.add(normalizeYearStr(user.academic_year));
    return Array.from(years).sort().reverse();
  }, [academicPeriods, user?.academic_year]);

  const filteredApplicableEntries = useMemo(() => {
    const q = subjectSearch.trim().toLowerCase();
    if (!q) return applicableEntries;
    return applicableEntries.filter(
      (e) =>
        e.subject.name.toLowerCase().includes(q) ||
        e.subject.code.toLowerCase().includes(q)
    );
  }, [applicableEntries, subjectSearch]);

  const selectedEntries = useMemo(
    () => applicableEntries.filter((e) => selectedSubjectKeys.includes(e.subject.id)),
    [applicableEntries, selectedSubjectKeys]
  );

  const missingApplicableEntries = useMemo(
    () => applicableEntries.filter((e) => !selectedSubjectKeys.includes(e.subject.id)),
    [applicableEntries, selectedSubjectKeys]
  );

  const entriesMissingTeacher = useMemo(
    () =>
      selectedEntries.filter((e) => {
        const chosenIds = subjectTeacherMap[e.subject.id] || [];
        return chosenIds.filter((tid) => e.teachers.some((t) => t.id === tid)).length === 0;
      }),
    [selectedEntries, subjectTeacherMap]
  );

  const duplicatePeriodRequest = useMemo(() => {
    if (!semester || !academicYear) return undefined;
    return existingRequests.find(
      (r) =>
        r.academic_year === academicYear &&
        r.semester === Number(semester) &&
        r.status !== 'REJECTED'
    );
  }, [existingRequests, academicYear, semester]);

  const uniqueSelectedTeachers = useMemo(() => {
    const seen = new Map<string, string>();
    selectedEntries.forEach((e) => {
      const tids = subjectTeacherMap[e.subject.id] || [];
      tids.forEach((tid) => {
        const t = e.teachers.find((teacher) => teacher.id === tid);
        if (t) seen.set(t.id, t.full_name);
      });
    });
    return Array.from(seen.entries()).map(([id, name]) => ({ id, name }));
  }, [selectedEntries, subjectTeacherMap]);

  if (!user || user.role !== 'student') {
    return (
      <div className="max-w-4xl mx-auto py-12 px-4 text-center">
        <p className="text-slate-400">Please sign in with your student credentials to submit a clearance request.</p>
      </div>
    );
  }

  const toggleSubject = (subjectId: string) => {
    setSubmitError(null);
    setSelectedSubjectKeys((prev) => {
      if (prev.includes(subjectId)) {
        const next = prev.filter((id) => id !== subjectId);
        setSubjectTeacherMap((mapPrev) => {
          const copy = { ...mapPrev };
          delete copy[subjectId];
          return copy;
        });
        return next;
      }
      return [...prev, subjectId];
    });
  };

  const handleSelectAllApplicableSubjects = () => {
    setSubmitError(null);
    setSelectedSubjectKeys(applicableEntries.map((e) => e.subject.id));
  };

  const handleClearSubjects = () => {
    setSubmitError(null);
    setSelectedSubjectKeys([]);
    setSubjectTeacherMap({});
  };

  const handleToggleTeacherForSubject = (subjectId: string, facultyId: string) => {
    setSubmitError(null);
    setSubjectTeacherMap((prev) => {
      const current = prev[subjectId] || [];
      const exists = current.includes(facultyId);
      const updated = exists
        ? current.filter((id) => id !== facultyId)
        : [...current, facultyId];
      return {
        ...prev,
        [subjectId]: updated,
      };
    });
  };

  const getValidationIssues = (): string[] => {
    const issues: string[] = [];
    if (!academicYear) issues.push('Select an Academic Year (Step 1).');
    if (!semester || Number(semester) < 1 || Number(semester) > 8) {
      issues.push('Select a Semester (Step 2).');
      return issues;
    }
    if (duplicatePeriodRequest) {
      issues.push(
        `An active or cleared request (${duplicatePeriodRequest.request_code}) already exists for ${academicYear} Semester ${semester}.`
      );
    }
    if (applicableEntries.length === 0) {
      issues.push(
        `No eligible subjects or Admin-verified teachers found for ${user.department} Semester ${semester} (${academicYear}).`
      );
      return issues;
    }
    if (selectedEntries.length === 0) {
      issues.push('Select all applicable subjects for your semester (Step 3).');
    } else if (missingApplicableEntries.length > 0) {
      issues.push(
        `All applicable subjects must be selected. Missing: ${missingApplicableEntries
          .map((m) => m.subject.name)
          .join(', ')}.`
      );
    }

    const noTeacherSubjects = selectedEntries.filter((e) => e.teachers.length === 0);
    if (noTeacherSubjects.length > 0) {
      issues.push(
        `No verified teacher is currently assigned in the department for: ${noTeacherSubjects
          .map((s) => s.subject.name)
          .join(', ')}.`
      );
    }

    const unassignedByUser = entriesMissingTeacher.filter((e) => e.teachers.length > 0);
    if (unassignedByUser.length > 0) {
      issues.push(
        `Select a teacher for: ${unassignedByUser.map((s) => s.subject.name).join(', ')} (Step 4).`
      );
    }

    return issues;
  };

  const validationIssues = getValidationIssues();
  const isStep1Done = Boolean(academicYear);
  const isStep2Done = Boolean(semester && Number(semester) >= 1 && Number(semester) <= 8);
  const isStep3Done =
    isStep2Done && applicableEntries.length > 0 && missingApplicableEntries.length === 0;
  const isStep4Done =
    isStep3Done && selectedEntries.length > 0 && entriesMissingTeacher.length === 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const issues = getValidationIssues();
    if (issues.length > 0) {
      setSubmitError(issues.join(' '));
      return;
    }

    const subjectAssignments: SubjectTeacherSelection[] = [];
    selectedEntries.forEach((entry) => {
      const fids = Array.from(
        new Set(
          (subjectTeacherMap[entry.subject.id] || []).filter((fid) =>
            entry.teachers.some((t) => t.id === fid)
          )
        )
      );
      fids.forEach((fid) => {
        const teacher = entry.teachers.find((t) => t.id === fid);
        subjectAssignments.push({
          subject_id: entry.subject.id,
          subject_code: entry.subject.code,
          subject_name: entry.subject.name,
          faculty_id: fid,
          faculty_name: teacher?.full_name,
        });
      });
    });

    const selectedFacultyIds = Array.from(new Set(subjectAssignments.map((s) => s.faculty_id)));

    setSubmitError(null);
    try {
      setIsSubmitting(true);
      await api.createNoDueRequest({
        studentId: user.id,
        department: user.department,
        academicYear,
        semester: Number(semester),
        notes: notes.trim() || undefined,
        selectedFacultyId: selectedFacultyIds,
        subjectAssignments,
      });
      navigate('/student');
    } catch (err: any) {
      setSubmitError(err.message || 'Failed to submit clearance request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto py-10 px-4 sm:px-6 lg:px-8 animate-in fade-in">
      <div className="glass-panel rounded-3xl p-6 sm:p-10 border border-slate-700/70 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 left-8 right-8 h-px bg-gradient-to-r from-transparent via-blue-400/50 to-transparent pointer-events-none" />
        <div className="absolute -top-16 right-0 w-72 h-72 bg-blue-600/12 rounded-full blur-3xl pointer-events-none" />

        {/* Header */}
        <div className="pb-6 border-b border-slate-700/60 mb-6 relative z-10">
          <div className="flex items-center gap-3.5 mb-3">
            <div className="p-3 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-500/25 border border-white/15">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-blue-400">
                Cauvery Institute of Technology • VTU
              </span>
              <h1 className="text-xl sm:text-2xl font-black text-slate-100">
                Submit No-Due Clearance Request
              </h1>
              <p className="text-xs text-slate-400">
                Select your academic year, semester, applicable subjects, and verified subject teachers
              </p>
            </div>
          </div>

          {/* 5-Step Progress Indicator */}
          <div className="flex flex-wrap items-center gap-2 mt-4 text-[11px] font-semibold">
            {[
              { label: '1. Academic Year', done: isStep1Done },
              { label: '2. Semester', done: isStep2Done },
              { label: '3. Subjects', done: isStep3Done },
              { label: '4. Teachers', done: isStep4Done },
              { label: '5. Review & Submit', done: isStep4Done && !duplicatePeriodRequest },
            ].map((step, i) => (
              <React.Fragment key={step.label}>
                <span
                  className={`px-2.5 py-1 rounded-full flex items-center gap-1.5 border transition ${
                    step.done
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                      : 'bg-slate-800/80 text-slate-300 border-slate-700'
                  }`}
                >
                  {step.done && <Check className="w-3 h-3 text-emerald-400" />}
                  <span>{step.label}</span>
                </span>
                {i < 4 && <span className="text-slate-600 hidden sm:inline">/</span>}
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* Verified Student Summary */}
        <div className="mb-6 p-4 rounded-2xl bg-slate-900/80 border border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <span className="text-slate-400 flex items-center gap-1">
              <UserCheck className="w-3.5 h-3.5 text-blue-400" />
              Student Name
            </span>
            <p className="font-bold text-slate-100 mt-0.5">{user.full_name}</p>
          </div>
          <div>
            <span className="text-slate-400">Registration Number (USN)</span>
            <p className="font-mono font-bold text-blue-400 mt-0.5">{user.student_id}</p>
          </div>
          <div>
            <span className="text-slate-400 flex items-center gap-1">
              <Building className="w-3.5 h-3.5 text-indigo-400" />
              Department
            </span>
            <p className="font-semibold text-slate-200 mt-0.5">{user.department}</p>
          </div>
        </div>

        {submitError && (
          <div className="mb-6 p-4 rounded-2xl bg-rose-950/40 border border-rose-500/50 text-rose-300 text-xs flex items-start gap-3">
            <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Please Complete Required Selections</p>
              <p className="mt-0.5 leading-relaxed">{submitError}</p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* STEP 1: SELECT ACADEMIC YEAR */}
          <section className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-blue-600/20 text-blue-400 border border-blue-500/30 flex items-center justify-center text-xs font-black">
                  1
                </span>
                Select Academic Year
              </h2>
              {isStep1Done && (
                <span className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {academicYear}
                </span>
              )}
            </div>

            <div>
              <label htmlFor="academic-year-select" className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                Academic Year <span className="text-blue-400">*</span>
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
                <select
                  id="academic-year-select"
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-blue-500"
                >
                  <option value="">-- Select Academic Year --</option>
                  {academicYearOptions.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* STEP 2: SELECT SEMESTER */}
          <section className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-blue-600/20 text-blue-400 border border-blue-500/30 flex items-center justify-center text-xs font-black">
                  2
                </span>
                Select Semester
              </h2>
              {isStep2Done && (
                <span className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Semester {semester}
                </span>
              )}
            </div>

            <div>
              <label htmlFor="semester-select" className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                Current / Applying Semester <span className="text-blue-400">*</span>
              </label>
              <select
                id="semester-select"
                value={semester}
                onChange={(e) => setSemester(e.target.value ? Number(e.target.value) : '')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-blue-500"
              >
                <option value="">-- Select Semester --</option>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                  <option key={s} value={s}>
                    Semester {s}
                  </option>
                ))}
              </select>
            </div>

            {duplicatePeriodRequest && (
              <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/40 text-xs text-amber-200 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
                <p>
                  You already have request <strong>{duplicatePeriodRequest.request_code}</strong> ({duplicatePeriodRequest.status}) for {academicYear} Semester {semester}.
                </p>
              </div>
            )}
          </section>

          {/* STEP 3: SELECT SUBJECTS */}
          <section className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                  <span className="w-6 h-6 rounded-lg bg-blue-600/20 text-blue-400 border border-blue-500/30 flex items-center justify-center text-xs font-black">
                    3
                  </span>
                  Select Subjects ({user.department}{isStep2Done ? ` • Sem ${semester}` : ''})
                </h2>
                <p className="text-[11px] text-slate-400 mt-1">
                  All applicable subjects for your department and selected semester must be selected.
                </p>
              </div>

              {applicableEntries.length > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSelectAllApplicableSubjects}
                    className="px-3 py-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 text-xs font-bold transition"
                  >
                    Select All ({applicableEntries.length})
                  </button>
                  {selectedSubjectKeys.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearSubjects}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}
            </div>

            {!isStep2Done ? (
              <div className="p-5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-slate-400">
                Select an Academic Year and Semester above to load your applicable subjects.
              </div>
            ) : isLoadingSubjects ? (
              <div className="p-6 text-center rounded-xl bg-slate-950/60 border border-slate-800 flex flex-col items-center gap-2">
                <RefreshCw className="w-5 h-5 text-blue-400 animate-spin" />
                <p className="text-xs text-slate-300">
                  Loading subjects and verified faculty for {user.department} Semester {semester}...
                </p>
              </div>
            ) : subjectLoadError ? (
              <div className="p-4 rounded-xl bg-rose-950/40 border border-rose-500/50 text-xs text-rose-300 space-y-2">
                <p className="font-bold">{subjectLoadError}</p>
                <button
                  type="button"
                  onClick={loadSubjectsAndTeachers}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry
                </button>
              </div>
            ) : applicableEntries.length === 0 ? (
              <div className="p-5 rounded-xl bg-amber-950/30 border border-amber-500/40 text-xs text-amber-200 flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-sm text-amber-100">No Subjects or Eligible Teachers Found</p>
                  <p className="mt-1 leading-relaxed">
                    No active, Admin-verified teachers are assigned to subjects for {user.department} Semester {semester} ({academicYear}). Please contact your administrator or verify your semester selection.
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-2.5" />
                  <input
                    type="text"
                    value={subjectSearch}
                    onChange={(e) => setSubjectSearch(e.target.value)}
                    placeholder="Search subjects by name or code..."
                    className="w-full pl-10 pr-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {filteredApplicableEntries.map((entry) => {
                    const isChecked = selectedSubjectKeys.includes(entry.subject.id);
                    const hasTeachers = entry.teachers.length > 0;
                    return (
                      <div
                        key={entry.subject.id}
                        id={`subject-option-${entry.subject.id}`}
                        onClick={() => toggleSubject(entry.subject.id)}
                        className={`p-3.5 rounded-xl border cursor-pointer transition flex items-start justify-between gap-3 ${
                          isChecked
                            ? 'bg-blue-600/15 border-blue-500 ring-1 ring-blue-500/50'
                            : 'bg-slate-950/70 border-slate-700/80 hover:border-slate-600'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono text-[10px] font-bold text-blue-300">
                              {entry.subject.code}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              Sem {entry.subject.semester}
                            </span>
                          </div>
                          <p className="font-bold text-slate-100 text-xs sm:text-sm">
                            {entry.subject.name}
                          </p>
                          <p className={`text-[11px] ${hasTeachers ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {hasTeachers
                              ? `${entry.teachers.length} verified teacher${entry.teachers.length > 1 ? 's' : ''} available`
                              : 'No verified teacher assigned yet'}
                          </p>
                        </div>

                        <div
                          className={`w-5 h-5 rounded-md border flex items-center justify-center flex-shrink-0 mt-0.5 transition ${
                            isChecked
                              ? 'bg-blue-600 border-blue-500 text-white'
                              : 'border-slate-600 bg-slate-800'
                          }`}
                        >
                          {isChecked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {missingApplicableEntries.length > 0 && (
                  <p className="text-xs text-amber-300 flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    <span>
                      Select remaining subject(s): {missingApplicableEntries.map((m) => m.subject.name).join(', ')}
                    </span>
                  </p>
                )}
              </>
            )}
          </section>

          {/* STEP 4: SELECT TEACHERS FOR EACH SUBJECT */}
          <section className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                  <span className="w-6 h-6 rounded-lg bg-blue-600/20 text-blue-400 border border-blue-500/30 flex items-center justify-center text-xs font-black">
                    4
                  </span>
                  Select Teachers for Each Subject
                </h2>
                <p className="text-[11px] text-slate-400 mt-1">
                  Only active, Admin-verified teachers assigned to your department, semester, and respective subject are listed.
                </p>
              </div>
              {selectedEntries.length > 0 && (
                <span className="text-[11px] font-mono text-slate-300">
                  {selectedEntries.length - entriesMissingTeacher.length} / {selectedEntries.length} assigned
                </span>
              )}
            </div>

            {selectedEntries.length === 0 ? (
              <div className="p-5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-slate-400">
                Select one or more subjects in Step 3 to choose the corresponding subject teacher(s).
              </div>
            ) : (
              <div className="space-y-3">
                {selectedEntries.map((entry) => {
                  const selectedIds = Array.from(
                    new Set(
                      (subjectTeacherMap[entry.subject.id] || []).filter((tid) =>
                        entry.teachers.some((t) => t.id === tid)
                      )
                    )
                  );
                  const selectedTeachers = entry.teachers.filter((t) => selectedIds.includes(t.id));
                  return (
                    <div
                      key={entry.subject.id}
                      className={`p-4 rounded-xl border transition grid grid-cols-1 md:grid-cols-12 gap-4 items-start ${
                        selectedTeachers.length > 0
                          ? 'bg-slate-950/80 border-emerald-500/40'
                          : 'bg-slate-950/80 border-amber-500/40'
                      }`}
                    >
                      <div className="md:col-span-5 space-y-1">
                        <div className="flex items-center gap-2">
                          <BookOpen className="w-3.5 h-3.5 text-indigo-400" />
                          <span className="font-mono text-[10px] text-indigo-300 font-bold">
                            {entry.subject.code}
                          </span>
                        </div>
                        <p className="font-bold text-slate-100 text-xs sm:text-sm">
                          {entry.subject.name}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {entry.subject.department_name} • Semester {entry.subject.semester}
                        </p>
                      </div>

                      <div className="md:col-span-7 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Assigned Subject Teacher(s) <span className="text-blue-400">*</span>
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {selectedTeachers.length} of {entry.teachers.length} selected
                          </span>
                        </div>
                        {entry.teachers.length === 0 ? (
                          <div className="p-2.5 rounded-lg bg-rose-950/40 border border-rose-500/40 text-xs text-rose-300">
                            No active, Admin-verified teacher available for {entry.subject.name}.
                          </div>
                        ) : (
                          <>
                            <div
                              id={`teacher-select-${entry.subject.id}`}
                              role="group"
                              aria-label={`Select teachers for ${entry.subject.name}`}
                              className="space-y-1.5"
                            >
                              {entry.teachers.map((t) => {
                                const isChecked = selectedIds.includes(t.id);
                                return (
                                  <label
                                    key={t.id}
                                    className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border cursor-pointer transition text-xs ${
                                      isChecked
                                        ? 'bg-emerald-950/35 border-emerald-500/60 text-slate-100'
                                        : 'bg-slate-900 border-slate-700/80 text-slate-300 hover:border-slate-500'
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() =>
                                        handleToggleTeacherForSubject(entry.subject.id, t.id)
                                      }
                                      className="h-4 w-4 rounded border-slate-600 bg-slate-950 text-emerald-500 focus:ring-blue-500"
                                    />
                                    <span className="font-semibold text-slate-100">
                                      {t.full_name}
                                    </span>
                                    {t.designation && (
                                      <span className="text-[11px] text-slate-400">
                                        ({t.designation})
                                      </span>
                                    )}
                                  </label>
                                );
                              })}
                            </div>

                            {selectedTeachers.length > 0 ? (
                              <p className="text-[11px] text-emerald-400 flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                                Assigned to {selectedTeachers.map((t) => t.full_name).join(', ')} (Active &amp; Verified)
                              </p>
                            ) : (
                              <p className="text-[11px] text-amber-300">
                                Please select one or more teachers for {entry.subject.name}.
                              </p>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* STEP 5: REVIEW AND SUBMIT REQUEST */}
          <section className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
            <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-blue-600/20 text-blue-400 border border-blue-500/30 flex items-center justify-center text-xs font-black">
                5
              </span>
              Review and Submit Request
            </h2>

            <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
                <div className="flex items-center gap-2 text-slate-300 font-semibold">
                  <ClipboardCheck className="w-4 h-4 text-blue-400" />
                  <span>
                    {user.department} • {academicYear || 'Year N/A'} • Semester {semester || 'N/A'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-indigo-300 font-semibold">
                  <Users className="w-4 h-4" />
                  <span>
                    {uniqueSelectedTeachers.length} Unique Teacher{uniqueSelectedTeachers.length === 1 ? '' : 's'} Selected
                  </span>
                </div>
              </div>

              {selectedEntries.length === 0 ? (
                <p className="text-slate-500 italic">No subjects selected yet.</p>
              ) : (
                <div className="space-y-2">
                  {selectedEntries.map((entry) => {
                    const chosenIds = Array.from(
                      new Set(
                        (subjectTeacherMap[entry.subject.id] || []).filter((tid) =>
                          entry.teachers.some((t) => t.id === tid)
                        )
                      )
                    );
                    const selectedTeachers = entry.teachers.filter((t) => chosenIds.includes(t.id));
                    return (
                      <div
                        key={entry.subject.id}
                        className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                      >
                        <div>
                          <span className="font-mono text-[10px] text-blue-400 mr-2">
                            {entry.subject.code}
                          </span>
                          <span className="font-bold text-slate-100">{entry.subject.name}</span>
                        </div>
                        <span
                          className={`text-xs font-semibold ${
                            selectedTeachers.length > 0 ? 'text-emerald-300' : 'text-amber-300'
                          }`}
                        >
                          {selectedTeachers.length > 0
                            ? selectedTeachers
                                .map((t) =>
                                  t.designation ? `${t.full_name} • ${t.designation}` : t.full_name
                                )
                                .join(', ')
                            : 'Pending teacher selection'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="clearance-notes"
                className="block text-xs font-semibold text-slate-300 mb-1.5 uppercase tracking-wider"
              >
                Purpose / Student Remarks for Clearance
              </label>
              <textarea
                id="clearance-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. End-Term Examination Hall Ticket clearance..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-blue-500 placeholder:text-slate-500"
              />
            </div>

            {validationIssues.length > 0 && (
              <div className="p-3.5 rounded-xl bg-amber-950/25 border border-amber-500/30 text-xs text-amber-200 space-y-1">
                <p className="font-bold">Before you submit:</p>
                <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                  {validationIssues.map((msg) => (
                    <li key={msg}>{msg}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex items-center justify-between pt-3 border-t border-slate-800">
              <Link
                to="/student"
                className="text-xs font-semibold text-slate-400 hover:text-slate-200 transition"
              >
                Cancel and Return
              </Link>

              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-shine px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-xs sm:text-sm shadow-lg shadow-blue-900/40 border border-white/10 transition flex items-center gap-2 disabled:opacity-50"
              >
                <span>{isSubmitting ? 'Submitting Request...' : 'Submit No-Due Request'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </section>
        </form>
      </div>
    </div>
  );
};
