// ==============================================================================
// COLLEGE NO-DUE CLEARANCE MANAGEMENT SYSTEM
// Dedicated Department Laboratory Clearance Workflow Page
// Isolated strictly to Lab queue (department-scoped), apparatus/breakage reasons & dues
// ==============================================================================

import React from 'react';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';
import { LAB_REJECTION_REASON_OPTIONS } from '../types/database';
import { ClearanceDashboard } from './ClearanceDashboard';

export const LabDashboard: React.FC = () => {
  const { user } = useAuth();

  if (!user || (user.role !== 'lab_staff' && user.role !== 'admin')) {
    return (
      <div className="max-w-4xl mx-auto py-12 px-4 text-center">
        <p className="text-slate-400">
          Unauthorized: Only Laboratory staff can access the Department Laboratory Clearance Desk.
        </p>
      </div>
    );
  }

  return (
    <ClearanceDashboard
      authority="lab"
      reasonOptions={LAB_REJECTION_REASON_OPTIONS}
      loadDepartmentData={(userId) => api.getLabClearanceData(userId)}
      submitDepartmentDecision={(params) => api.processLabDecision(params)}
      submitPaymentReview={(params) => api.reviewLabPayment(params)}
    />
  );
};
