import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  Users,
  Scale,
  Settings,
  Lock,
  Mail,
  AlertCircle,
  LogOut,
  TrendingUp,
  Building,
  UserCheck,
  FileSpreadsheet,
  FileText,
  Megaphone,
} from 'lucide-react';
import DisputeQueue from './components/DisputeQueue.jsx';
import CaseFileView from './components/CaseFileView.jsx';
import ModerationQueue from './components/ModerationQueue.jsx';
import UserLookup from './components/UserLookup.jsx';

// Phase 9 Admin Portal Components
import AdminOverview from './components/admin/AdminOverview.jsx';
import AdminUsers from './components/admin/AdminUsers.jsx';
import AdminCommunities from './components/admin/AdminCommunities.jsx';
import AdminStaff from './components/admin/AdminStaff.jsx';
import AdminAppeals from './components/admin/AdminAppeals.jsx';
import AdminReconciliation from './components/admin/AdminReconciliation.jsx';
import AdminAuditLog from './components/admin/AdminAuditLog.jsx';
import AdminAds from './components/admin/AdminAds.jsx';

import { maskEmail } from './utils.js';

const PORTAL_PAGE_META = {
  'admin-overview': {
    title: 'Platform Overview | BorrowLoop Operations Portal',
    description: 'Monitor BorrowLoop liquidity, active bookings, and platform metrics.',
  },
  'admin-users': {
    title: 'User Management | BorrowLoop Operations Portal',
    description: 'Review user accounts, trust scores, and safety actions.',
  },
  'admin-communities': {
    title: 'Communities | BorrowLoop Operations Portal',
    description: 'Manage neighborhood circles and community moderation.',
  },
  'admin-staff': {
    title: 'Staff & Agents | BorrowLoop Operations Portal',
    description: 'Promote, manage, and audit BorrowLoop Care Agents and Admins.',
  },
  'admin-appeals': {
    title: 'Appeals | BorrowLoop Operations Portal',
    description: 'Review escalated user and dispute resolution appeals.',
  },
  'admin-reconciliation': {
    title: 'Ledger Reconciliation | BorrowLoop Operations Portal',
    description: 'Audit zero-sum double-entry wallet ledger reconciliation runs.',
  },
  'admin-audit': {
    title: 'Audit Log | BorrowLoop Operations Portal',
    description: 'Inspect immutable administrative and staff audit logs.',
  },
  'admin-ads': {
    title: 'Ads & Sponsorships | BorrowLoop Operations Portal',
    description: 'Manage BorrowLoop marketplace ad placements and campaigns.',
  },
  disputes: {
    title: 'Disputes Queue | BorrowLoop Operations Portal',
    description: 'Review evidence and execute binding double-entry dispute settlements.',
  },
  moderation: {
    title: 'Reports & Moderation | BorrowLoop Operations Portal',
    description: 'Triage user, item, and community safety reports.',
  },
  users: {
    title: 'User Lookup | BorrowLoop Operations Portal',
    description: 'Look up member profiles, trust history, and booking records.',
  },
  settings: {
    title: 'System Status | BorrowLoop Operations Portal',
    description: 'View BorrowLoop Operations Portal system configuration and status.',
  },
};

function BrandLogo({ className = 'w-8 h-8 text-white' }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <circle cx="16" cy="16" r="14" stroke="currentColor" strokeWidth="3" />
      <path d="M11 16a5 5 0 0 1 10 0 5 5 0 0 1-10 0Z" stroke="currentColor" strokeWidth="2.5" />
    </svg>
  );
}

export function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [token, setToken] = useState('');

  // Portal Navigation State
  const [activeNav, setActiveNav] = useState('disputes');
  const [selectedDisputeId, setSelectedDisputeId] = useState(null);

  const handleCredentialsSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email || !password) {
      setError('Email and password are required');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/v1/portal/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.message || data?.error?.message || 'Invalid credentials');
      }
      setIsAuthenticated(true);
      const user = data.user || { email, role: 'admin', name: 'Operations Team' };
      setCurrentUser(user);
      setToken(data.accessToken || '');

      // Admins land on Overview; Care agents land on Disputes
      if (user.role === 'admin') {
        setActiveNav('admin-overview');
      } else {
        setActiveNav('disputes');
      }
    } catch (err) {
      setError(err.message || 'Network error: failed to connect to portal service');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    setEmail('');
    setPassword('');
    setToken('');
    setCurrentUser(null);
    setError('');
    setActiveNav('disputes');
    setSelectedDisputeId(null);
  };

  const isAdmin = currentUser?.role === 'admin';

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const meta = !isAuthenticated
      ? {
          title: 'Sign In | BorrowLoop Operations Portal',
          description:
            'Sign in to the BorrowLoop Operations Portal for Care Agents and Platform Admins.',
        }
      : PORTAL_PAGE_META[activeNav] || {
          title: 'BorrowLoop Operations Portal | Staff & Admin Workspace',
          description: 'BorrowLoop Operations Portal for Care Agents and Platform Admins.',
        };

    document.title = meta.title;
    let descEl = document.querySelector('meta[name="description"]');
    if (!descEl) {
      descEl = document.createElement('meta');
      descEl.setAttribute('name', 'description');
      document.head.appendChild(descEl);
    }
    descEl.setAttribute('content', meta.description);
  }, [isAuthenticated, activeNav]);

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50 p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-neutral-200 shadow-sm p-8 space-y-6 animate-page-enter">
          <div className="flex items-center justify-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-black flex items-center justify-center text-white shrink-0">
              <BrandLogo className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="font-heading font-black text-lg text-black tracking-tight">
                BorrowLoop Operations
              </h1>
              <p className="text-xs text-neutral-500">Care Agent & Admin Portal</p>
            </div>
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleCredentialsSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-neutral-800 mb-1.5">
                Portal Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@borrowloop.test"
                  className="w-full text-xs pl-10 pr-3 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl outline-none focus:bg-white focus:border-black transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-800 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full text-xs pl-10 pr-3 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl outline-none focus:bg-white focus:border-black transition"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-black hover:bg-neutral-800 active:scale-[0.99] text-white font-bold rounded-xl text-xs transition disabled:opacity-50"
            >
              {loading ? 'Signing in...' : 'Log in to Portal'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-white text-black">
      <header className="sticky top-0 z-40 bg-black text-white border-b border-neutral-800 px-6 py-3.5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <BrandLogo className="w-7 h-7 text-white shrink-0" />
          <div>
            <h1 className="font-heading font-black text-base text-white tracking-tight">
              BorrowLoop Operations Portal
            </h1>
            <p className="text-[11px] text-neutral-400">
              {isAdmin ? 'Full Administrative Control' : 'Customer Care Workspace'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {isAdmin ? (
            <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-neutral-800 text-white border border-neutral-700">
              Admin
            </span>
          ) : (
            <span className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-neutral-800 text-neutral-200 border border-neutral-700">
              Care Agent
            </span>
          )}

          <span className="hidden sm:inline text-xs font-mono font-medium text-neutral-300">
            {maskEmail(currentUser?.email)}
          </span>

          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-300 hover:text-white border border-neutral-700 rounded-lg hover:bg-neutral-800 transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Log out</span>
          </button>
        </div>
      </header>

      <div className="flex-1 max-w-7xl w-full mx-auto p-6 grid grid-cols-1 md:grid-cols-4 gap-6">
        <aside className="bg-neutral-50 rounded-2xl p-4 border border-neutral-200 space-y-4 h-fit">
          {/* Admin Navigation Section (ONLY rendered for Admin users) */}
          {isAdmin && (
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-slate-400 px-3 block mb-1">
                Administration
              </span>
              <button
                type="button"
                onClick={() => {
                  setActiveNav('admin-overview');
                  setSelectedDisputeId(null);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded text-xs font-medium transition ${
                  activeNav === 'admin-overview'
                    ? 'text-white bg-black font-semibold rounded-xl'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <TrendingUp className="w-4 h-4" />
                <span>Overview & Analytics</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveNav('admin-users');
                  setSelectedDisputeId(null);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded text-xs font-medium transition ${
                  activeNav === 'admin-users'
                    ? 'text-white bg-black font-semibold rounded-xl'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>User Moderation</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveNav('admin-communities');
                  setSelectedDisputeId(null);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded text-xs font-medium transition ${
                  activeNav === 'admin-communities'
                    ? 'text-white bg-black font-semibold rounded-xl'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Building className="w-4 h-4" />
                <span>Communities</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveNav('admin-staff');
                  setSelectedDisputeId(null);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded text-xs font-medium transition ${
                  activeNav === 'admin-staff'
                    ? 'text-white bg-black font-semibold rounded-xl'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <UserCheck className="w-4 h-4" />
                <span>Staff Management</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveNav('admin-appeals');
                  setSelectedDisputeId(null);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded text-xs font-medium transition ${
                  activeNav === 'admin-appeals'
                    ? 'text-white bg-black font-semibold rounded-xl'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Scale className="w-4 h-4" />
                <span>Dispute Appeals</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveNav('admin-reconciliation');
                  setSelectedDisputeId(null);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded text-xs font-medium transition ${
                  activeNav === 'admin-reconciliation'
                    ? 'text-white bg-black font-semibold rounded-xl'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Ledger Reconciliation</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveNav('admin-audit');
                  setSelectedDisputeId(null);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded text-xs font-medium transition ${
                  activeNav === 'admin-audit'
                    ? 'text-white bg-black font-semibold rounded-xl'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <FileText className="w-4 h-4" />
                <span>Audit Trail</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveNav('admin-ads');
                  setSelectedDisputeId(null);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded text-xs font-medium transition ${
                  activeNav === 'admin-ads'
                    ? 'text-white bg-black font-semibold rounded-xl'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Megaphone className="w-4 h-4" />
                <span>Ads & Monetization</span>
              </button>
            </div>
          )}

          {/* Operations Section (Visible to both Care Agent & Admin) */}
          <div className="space-y-1">
            <span className="text-[10px] font-bold text-slate-400 px-3 block mb-1">
              Operations Care
            </span>
            <button
              type="button"
              onClick={() => {
                setActiveNav('disputes');
                setSelectedDisputeId(null);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded text-xs font-medium transition ${
                activeNav === 'disputes'
                  ? 'text-white bg-black font-semibold rounded-xl'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Scale className="w-4 h-4" />
              <span>Disputes Queue</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveNav('moderation');
                setSelectedDisputeId(null);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded text-xs font-medium transition ${
                activeNav === 'moderation'
                  ? 'text-white bg-black font-semibold rounded-xl'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <ShieldAlert className="w-4 h-4" />
              <span>Reports & Moderation</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveNav('users');
                setSelectedDisputeId(null);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded text-xs font-medium transition ${
                activeNav === 'users'
                  ? 'text-white bg-black font-semibold rounded-xl'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>User Lookup</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveNav('settings');
                setSelectedDisputeId(null);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded text-xs font-medium transition ${
                activeNav === 'settings'
                  ? 'text-white bg-black font-semibold rounded-xl'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Settings className="w-4 h-4" />
              <span>System Status</span>
            </button>
          </div>
        </aside>

        <main key={activeNav} className="md:col-span-3 animate-page-enter">
          {/* Admin Routes (Guarded: Only rendered if isAdmin) */}
          {isAdmin && activeNav === 'admin-overview' && <AdminOverview token={token} />}
          {isAdmin && activeNav === 'admin-users' && <AdminUsers token={token} />}
          {isAdmin && activeNav === 'admin-communities' && <AdminCommunities token={token} />}
          {isAdmin && activeNav === 'admin-staff' && <AdminStaff token={token} />}
          {isAdmin && activeNav === 'admin-appeals' && <AdminAppeals token={token} />}
          {isAdmin && activeNav === 'admin-reconciliation' && <AdminReconciliation token={token} />}
          {isAdmin && activeNav === 'admin-audit' && <AdminAuditLog token={token} />}
          {isAdmin && activeNav === 'admin-ads' && <AdminAds token={token} />}

          {/* Care Agent Routes */}
          {activeNav === 'disputes' && (
            <>
              {selectedDisputeId ? (
                <CaseFileView
                  disputeId={selectedDisputeId}
                  token={token}
                  currentUser={currentUser}
                  onBack={() => setSelectedDisputeId(null)}
                />
              ) : (
                <DisputeQueue token={token} onSelectDispute={(id) => setSelectedDisputeId(id)} />
              )}
            </>
          )}

          {activeNav === 'moderation' && <ModerationQueue token={token} />}

          {activeNav === 'users' && <UserLookup token={token} />}

          {activeNav === 'settings' && (
            <div className="bg-white rounded-lg p-6 border border-slate-200 shadow-sm space-y-4">
              <h2 className="text-lg font-bold text-slate-900">System Operations & Status</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-3 bg-slate-50 rounded border border-slate-200 space-y-1">
                  <span className="font-semibold text-slate-700">Environment</span>
                  <p className="text-slate-900 font-mono">BorrowLoop v0.1.0 • Phase 9 Active</p>
                </div>
                <div className="p-3 bg-slate-50 rounded border border-slate-200 space-y-1">
                  <span className="font-semibold text-slate-700">Audit Trail Enforcement</span>
                  <p className="text-emerald-700 font-bold">Enabled (writeAuditLogTx Strict)</p>
                </div>
                <div className="p-3 bg-slate-50 rounded border border-slate-200 space-y-1">
                  <span className="font-semibold text-slate-700">Ledger Monetary Integrity</span>
                  <p className="text-emerald-700 font-bold">Double-Entry Zero-Sum Guarded</p>
                </div>
                <div className="p-3 bg-slate-50 rounded border border-slate-200 space-y-1">
                  <span className="font-semibold text-slate-700">Security & Privacy Mode</span>
                  <p className="text-slate-900 font-mono">Masked Emails • No Coordinates Logged</p>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
