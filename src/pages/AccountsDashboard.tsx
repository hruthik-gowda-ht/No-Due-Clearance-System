// ==============================================================================
// COLLEGE NO-DUE CLEARANCE MANAGEMENT SYSTEM
// Dedicated Accounts & Finance Clearance Workflow Page
// Isolated strictly to Accounts queue, fee rejection reasons & ledger verification
// ==============================================================================

import React from 'react';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';
import { ACCOUNTS_REJECTION_REASON_OPTIONS } from '../types/database';
import { ClearanceDashboard } from './ClearanceDashboard';

export const AccountsDashboard: React.FC = () => {
  const { user } = useAuth();

  if (!user || (user.role !== 'accounts_staff' && user.role !== 'admin')) {
    return (
      <div className="max-w-4xl mx-auto py-12 px-4 text-center">
        <p className="text-slate-400">
          Unauthorized: Only Accounts staff can access the Finance &amp; Student Accounts Desk.
        </p>
      </div>
    );
  }

  return (
    <ClearanceDashboard
      authority="accounts"
      reasonOptions={ACCOUNTS_REJECTION_REASON_OPTIONS}
      loadDepartmentData={(userId) => api.getAccountsClearanceData(userId)}
      submitDepartmentDecision={(params) => api.processAccountsDecision(params)}
      submitPaymentReview={(params) => api.reviewAccountsPayment(params)}
    />
  );
};
