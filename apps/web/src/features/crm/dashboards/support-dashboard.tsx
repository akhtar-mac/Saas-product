import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  MessageSquare,
  Fingerprint,
  Plane,
  FileText,
  UserRound,
  CalendarDays,
  RefreshCw,
  ArrowUpRight,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { API_BASE_URL } from '@/lib/api-base';
import { useAuthStore } from '@/store/auth-store';
import { EmployeeWorkspaceBar } from './employee-workspace-bar';

export default function SupportDashboard() {
  const { staffToken, staffUser } = useAuthStore();
  const staffName = staffUser?.username || (staffUser as any)?.name || 'Staff Member';
  const [notifications, setNotifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/v1/crm/notifications`, {
        headers: { Authorization: `Bearer ${staffToken}` },
      });
      const j = await res.json();
      if (j?.success && Array.isArray(j.data)) setNotifications(j.data);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, [staffToken]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const quickTools = [
    {
      to: '/crm/me/attendance',
      title: 'Attendance Punch',
      desc: 'Clock in/out with GPS verification and daily shift timer',
      icon: Fingerprint,
      tone: 'bg-blue-50 text-[#1E3A8A]',
    },
    {
      to: '/crm/me/leave',
      title: 'Leave Requests',
      desc: 'Apply for leave and track approval status & balances',
      icon: Plane,
      tone: 'bg-amber-50 text-amber-600',
    },
    {
      to: '/crm/me/documents',
      title: 'Document Wallet',
      desc: 'Upload and view KYC & HR verification records',
      icon: FileText,
      tone: 'bg-emerald-50 text-emerald-600',
    },
    {
      to: '/crm/me/holidays',
      title: 'Holiday Calendar',
      desc: 'Upcoming company & regional holidays for this year',
      icon: CalendarDays,
      tone: 'bg-violet-50 text-violet-600',
    },
    {
      to: '/crm/chat',
      title: 'Team Staff Chat',
      desc: 'Coordinate directly with operations, sales & managers',
      icon: MessageSquare,
      tone: 'bg-sky-50 text-sky-600',
    },
    {
      to: '/crm/profile',
      title: 'My Profile & ID Card',
      desc: 'View designation, reporting manager, shift & branch info',
      icon: UserRound,
      tone: 'bg-slate-100 text-slate-700',
    },
  ];

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#1B365D] tracking-tight">
                Staff Workstation — {staffName}
              </h1>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-[#1E3A8A] border border-sky-200">
                <CheckCircle2 className="w-3 h-3" /> Active Staff
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Central workspace for attendance, team communication, HR self-service, and live system
              alerts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <Link
              to="/crm/chat"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#1E3A8A] text-white text-xs font-semibold hover:bg-[#1B365D]"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Open Staff Chat
            </Link>
          </div>
        </div>

        <EmployeeWorkspaceBar />
      </div>

      {/* Quick Tools Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {quickTools.map((tool) => {
          const Icon = tool.icon;
          return (
            <Link
              key={tool.to}
              to={tool.to}
              className="group bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs hover:border-[#1E3A8A]/40 hover:shadow-sm transition-all flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${tool.tone}`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 group-hover:text-[#1E3A8A]">
                    {tool.title}
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">{tool.desc}</p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-slate-300 group-hover:text-[#1E3A8A] shrink-0" />
            </Link>
          );
        })}
      </div>

      {/* Live Notifications Feed */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#1E3A8A]" />
            <h2 className="text-sm font-extrabold text-[#1B365D]">
              Recent Alerts & Updates ({notifications.length})
            </h2>
          </div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-[#1E3A8A] border border-blue-200">
            {unreadCount} Unread
          </span>
        </div>

        <div className="p-4">
          {loading ? (
            <div className="text-center py-8 text-xs text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1 text-[#1E3A8A]" />
              Loading alerts...
            </div>
          ) : notifications.length === 0 ? (
            <p className="text-center py-8 text-xs text-slate-400">
              No recent alerts — you are all caught up.
            </p>
          ) : (
            <div className="space-y-2.5">
              {notifications.slice(0, 12).map((n, idx) => (
                <div
                  key={n.id || idx}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex items-start justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900">
                      {n.title || n.type || 'Notification'}
                    </p>
                    <p className="text-slate-600 mt-0.5">{n.message || n.body || '—'}</p>
                  </div>
                  {!n.is_read && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800 shrink-0">
                      New
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
