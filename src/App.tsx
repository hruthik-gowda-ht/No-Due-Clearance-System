// ==============================================================================
// COLLEGE NO-DUE CLEARANCE MANAGEMENT SYSTEM
// Main Application Router & Shell — Secure Role-Based Access Guards (Section 23)
// ==============================================================================

import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { UserRole } from './types/database';

import { Login } from './pages/Login';
import { StudentDashboard } from './pages/StudentDashboard';
import { NewRequest } from './pages/NewRequest';
import { FacultyDashboard } from './pages/FacultyDashboard';
import { LibraryDashboard } from './pages/LibraryDashboard';
import { AccountsDashboard } from './pages/AccountsDashboard';
import { LabDashboard } from './pages/LabDashboard';
import { HodDashboard } from './pages/HodDashboard';
import { AdminDashboard } from './pages/AdminDashboard';
import { PublicVerify } from './pages/PublicVerify';
import { StaffOnboarding } from './pages/StaffOnboarding';
import { PasswordChangeModal } from './components/PasswordChangeModal';

const VALID_AUTH_ROLES: UserRole[] = [
  'student',
  'faculty',
  'library_staff',
  'accounts_staff',
  'lab_staff',
  'hod',
  'admin',
];

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  AppErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected rendering error.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ClearCampus UI ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#050814] text-slate-100 p-6">
          <div className="max-w-lg w-full rounded-2xl bg-slate-900/90 border border-rose-500/40 p-6 space-y-4 shadow-2xl">
            <h1 className="text-lg font-bold text-rose-300">Application Recovery Notice</h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              ClearCampus encountered a runtime error while rendering this view:{' '}
              <span className="font-mono text-rose-200">{this.state.errorMessage}</span>
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition"
              >
                Reload Page
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.removeItem('cit_auth_active_user_id');
                  } catch {
                    // ignore
                  }
                  window.location.href = '/login';
                }}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition"
              >
                Sign Out &amp; Go to Login
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// Role-based home redirector
const HomeRedirect: React.FC = () => {
  const { user, isLoading, logout } = useAuth();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="relative flex items-center justify-center">
          <div className="w-11 h-11 rounded-full border-2 border-blue-500/20 border-t-blue-400 animate-spin" />
          <div
            className="absolute w-7 h-7 rounded-full border-2 border-indigo-500/20 border-b-indigo-400 animate-spin"
            style={{ animationDirection: 'reverse', animationDuration: '0.85s' }}
          />
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!VALID_AUTH_ROLES.includes(user.role)) {
    logout();
    return <Navigate to="/login" replace />;
  }

  // If staff member is unverified, route to onboarding/status screen (Section 28.F)
  if (user.role !== 'student' && user.role !== 'admin') {
    if (user.is_verified === false || user.verification_status === 'PENDING' || user.verification_status === 'REJECTED') {
      return <Navigate to="/staff/onboarding" replace />;
    }
  }

  switch (user.role) {
    case 'student':
      return <Navigate to="/student" replace />;
    case 'faculty':
      return <Navigate to="/faculty" replace />;
    case 'library_staff':
      return <Navigate to="/clearance/library" replace />;
    case 'accounts_staff':
      return <Navigate to="/clearance/accounts" replace />;
    case 'lab_staff':
      return <Navigate to="/clearance/lab" replace />;
    case 'hod':
      return <Navigate to="/hod" replace />;
    case 'admin':
      return <Navigate to="/admin" replace />;
    default:
      return <Navigate to="/login" replace />;
  }
};

// Protected Route Guard: Enforces authentic session and strict role authorization (Section 23.C & 28.F)
interface ProtectedRouteProps {
  allowedRoles?: UserRole[];
  allowUnverifiedStaff?: boolean;
  children: React.ReactNode;
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ allowedRoles, allowUnverifiedStaff, children }) => {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="relative flex items-center justify-center">
          <div className="w-11 h-11 rounded-full border-2 border-blue-500/20 border-t-blue-400 animate-spin" />
          <div
            className="absolute w-7 h-7 rounded-full border-2 border-indigo-500/20 border-b-indigo-400 animate-spin"
            style={{ animationDirection: 'reverse', animationDuration: '0.85s' }}
          />
        </div>
      </div>
    );
  }

  // Unauthenticated visitors are blocked and redirected to login
  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Block unverified staff from operational dashboards (Section 28.F)
  if (
    !allowUnverifiedStaff &&
    user.role !== 'student' &&
    user.role !== 'admin' &&
    (user.is_verified === false || user.verification_status === 'PENDING' || user.verification_status === 'REJECTED')
  ) {
    return <Navigate to="/staff/onboarding" replace />;
  }

  // Block unauthorized cross-role access (e.g. student accessing /admin or /faculty)
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};

export const App: React.FC = () => {
  return (
    <AppErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <div className="min-h-screen flex flex-col bg-[#050814] text-slate-100 font-sans selection:bg-blue-600 selection:text-white relative">
            {/* Global Atmospheric Background (Login + All Post-Login Views) */}
            <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden" aria-hidden="true">
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(30,58,138,0.18),transparent_60%)]" />
              <div className="ambient-grid absolute inset-0" />
              <div className="ambient-orb ambient-orb-1" />
              <div className="ambient-orb ambient-orb-2" />
              <div className="ambient-orb ambient-orb-3" />
              <div className="ambient-orb ambient-orb-4" />
            </div>

            <div className="relative z-10 flex flex-col min-h-screen">
              <Navbar />
              <PasswordChangeModal />
              <main className="flex-1 pb-16">
                <Routes>
                  {/* Home redirect based on authentication state and user role */}
                  <Route path="/" element={<HomeRedirect />} />

                  {/* Public Authentication Pages */}
                  <Route path="/login" element={<Login defaultMode="signin" />} />
                  <Route path="/register" element={<Login defaultMode="signup" />} />

                  {/* Protected Student Routes */}
                  <Route
                    path="/student"
                    element={
                      <ProtectedRoute allowedRoles={['student']}>
                        <StudentDashboard />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/student/new-request"
                    element={
                      <ProtectedRoute allowedRoles={['student']}>
                        <NewRequest />
                      </ProtectedRoute>
                    }
                  />

                  {/* Protected Faculty Advisor Route */}
                  <Route
                    path="/faculty"
                    element={
                      <ProtectedRoute allowedRoles={['faculty']}>
                        <FacultyDashboard />
                      </ProtectedRoute>
                    }
                  />

                  {/* Protected Independent Clearance Authorities Routes */}
                  <Route
                    path="/clearance/library"
                    element={
                      <ProtectedRoute allowedRoles={['library_staff']}>
                        <LibraryDashboard />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/clearance/accounts"
                    element={
                      <ProtectedRoute allowedRoles={['accounts_staff']}>
                        <AccountsDashboard />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/clearance/lab"
                    element={
                      <ProtectedRoute allowedRoles={['lab_staff']}>
                        <LabDashboard />
                      </ProtectedRoute>
                    }
                  />

                  {/* Protected HOD Final Review Route */}
                  <Route
                    path="/hod"
                    element={
                      <ProtectedRoute allowedRoles={['hod']}>
                        <HodDashboard />
                      </ProtectedRoute>
                    }
                  />

                  {/* Protected Admin Console Route */}
                  <Route
                    path="/admin"
                    element={
                      <ProtectedRoute allowedRoles={['admin']}>
                        <AdminDashboard />
                      </ProtectedRoute>
                    }
                  />

                  {/* Protected Staff Onboarding & Verification Route (Section 28.F) */}
                  <Route
                    path="/staff/onboarding"
                    element={
                      <ProtectedRoute
                        allowedRoles={['faculty', 'library_staff', 'accounts_staff', 'lab_staff', 'hod', 'admin']}
                        allowUnverifiedStaff={true}
                      >
                        <StaffOnboarding />
                      </ProtectedRoute>
                    }
                  />

                  {/* Public Verification Route — Accessible to everyone without login (Section 23.C) */}
                  <Route path="/verify" element={<PublicVerify />} />
                  <Route path="/verify/:id" element={<PublicVerify />} />

                  {/* Fallback Catch-all */}
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </main>
              <Footer />
            </div>
          </div>
        </AuthProvider>
      </BrowserRouter>
    </AppErrorBoundary>
  );
};

export default App;
