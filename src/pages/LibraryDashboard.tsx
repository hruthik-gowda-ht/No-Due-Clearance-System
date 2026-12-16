// ==============================================================================
// COLLEGE NO-DUE CLEARANCE MANAGEMENT SYSTEM
// Dedicated Central Library Clearance Workflow Page
// Isolated strictly to Library queue, Library rejection reasons & Library dues
// ==============================================================================

import React from 'react';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';
import { LIBRARY_REJECTION_REASON_OPTIONS } from '../types/database';
import { ClearanceDashboard } from './ClearanceDashboard';

export const LibraryDashboard: React.FC = () => {
  const { user } = useAuth();

  if (!user || (user.role !== 'library_staff' && user.role !== 'admin')) {
    return (
      <div className="max-w-4xl mx-auto py-12 px-4 text-center">
        <p className="text-slate-400">
          Unauthorized: Only Library staff can access the Central Library Clearance Desk.
        </p>
      </div>
    );
  }

  return (
    <ClearanceDashboard
      authority="library"
      reasonOptions={LIBRARY_REJECTION_REASON_OPTIONS}
      loadDepartmentData={(userId) => api.getLibraryClearanceData(userId)}
      submitDepartmentDecision={(params) => api.processLibraryDecision(params)}
      submitPaymentReview={(params) => api.reviewLibraryPayment(params)}
    />
  );
};
