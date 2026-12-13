// ==============================================================================
// COLLEGE NO-DUE CLEARANCE MANAGEMENT SYSTEM
// Footer Component
// ==============================================================================

import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';

export const Footer: React.FC = () => {
  return (
    <footer className="mt-auto relative border-t border-slate-800/80 bg-[#050814]/80 backdrop-blur-xl py-6 text-xs text-slate-500">
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-blue-500/35 to-transparent pointer-events-none" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2">
          <span className="inline-flex items-center gap-2 text-slate-200 font-semibold">
            <span className="w-5 h-5 rounded-md bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-sm">
              <ShieldCheck className="w-3 h-3" />
            </span>
            Cauvery Institute of Technology
          </span>
          <span className="hidden sm:inline text-slate-700">•</span>
          <span className="text-slate-400">Affiliated to VTU</span>
          <span className="hidden sm:inline text-slate-700">•</span>
          <span className="text-slate-500">College No-Due Clearance Management System (2026–2027)</span>
        </div>

        <div className="flex items-center gap-3 text-[11px]">
          <Link
            to="/verify"
            className="px-2.5 py-1 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 text-blue-300 border border-blue-500/25 transition font-medium"
          >
            Public Verification Lookup
          </Link>
          <span className="text-slate-700">•</span>
          <span className="text-slate-400">
            Office of Academic Affairs
          </span>
          <span className="text-slate-700">•</span>
          <span className="text-slate-500">All rights reserved &copy; {new Date().getFullYear()}</span>
        </div>
      </div>
    </footer>
  );
};
