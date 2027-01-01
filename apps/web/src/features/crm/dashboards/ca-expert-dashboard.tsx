import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  CalendarDays,
  Clock,
  CheckCircle2,
  Search,
  RefreshCw,
  ArrowRight,
  Phone,
  Loader2,
} from 'lucide-react';
import { API_BASE_URL } from '@/lib/api-base';
import { useAuthStore } from '@/store/auth-store';
import { EmployeeWorkspaceBar } from './employee-workspace-bar';

const STATUS_BADGES: Record<string, string> = {
  Pending: 'bg-amber-50 text-amber-800 border-amber-200',
  Confirmed: 'bg-sky-50 text-sky-700 border-sky-200',
  Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
};

export default function CaExpertDashboard() {
  const { staffToken, staffUser } = useAuthStore();
  const staffName = staffUser?.username || (staffUser as any)?.name || 'Consultation Expert';
  const [appointments, setAppointments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/v1/crm/appointments`, {
        headers: { Authorization: `Bearer ${staffToken}` },
      });
      const j = await res.json();
      if (j?.success && Array.isArray(j.data)) setAppointments(j.data);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, [staffToken]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const q = search.trim().toLowerCase();
  const filtered = appointments.filter((a) => {
    const st = String(a.status || 'Pending');
    if (statusFilter !== 'all' && st.toLowerCase() !== statusFilter) return false;
    if (!q) return true;
    return [a.name, a.mobile, a.contact, a.email, a.city, a.message, a.mode, st].some((v) =>
      String(v || '')
        .toLowerCase()
        .includes(q)
    );
  });

  const pendingCnt = appointments.filter(
    (a) => String(a.status || 'Pending').toLowerCase() === 'pending'
  ).length;
  const confirmedCnt = appointments.filter(
    (a) => String(a.status || '').toLowerCase() === 'confirmed'
  ).length;
  const completedCnt = appointments.filter(
    (a) => String(a.status || '').toLowerCase() === 'completed'
  ).length;

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#1B365D] tracking-tight">
                CA & Consultation Desk — {staffName}
              </h1>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <ShieldCheck className="w-3 h-3" /> Advisory & Tax Expert
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Manage client consultation bookings, statutory advisory calls, and scheduled expert
              reviews.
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
              to="/crm/appointments"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#1E3A8A] text-white text-xs font-semibold hover:bg-[#1B365D]"
            >
              Manage Appointments
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        <EmployeeWorkspaceBar />
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[
          {
            title: 'Total Consultations',
            value: appointments.length,
            sub: 'All scheduled advisory sessions',
            icon: CalendarDays,
            cls: 'bg-blue-50 text-[#1E3A8A]',
          },
          {
            title: 'Pending Review',
            value: pendingCnt,
            sub: 'Awaiting slot confirmation',
            icon: Clock,
            cls: 'bg-amber-50 text-amber-600',
          },
          {
            title: 'Confirmed Calls',
            value: confirmedCnt,
            sub: 'Ready for client session',
            icon: Phone,
            cls: 'bg-sky-50 text-sky-600',
          },
          {
            title: 'Completed Advisories',
            value: completedCnt,
            sub: 'Closed consultations',
            icon: CheckCircle2,
            cls: 'bg-emerald-50 text-emerald-600',
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.title}
              className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-500">{kpi.title}</span>
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${kpi.cls}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2.5">
                <p className="text-2xl font-extrabold text-slate-900 tabular-nums">{kpi.value}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">{kpi.sub}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Consultation Queue Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 bg-slate-50/70 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-[#1B365D]">
              Consultation Schedule ({filtered.length})
            </h2>
            <p className="text-[11px] text-slate-500">
              Live appointments synced with your consultation desk
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="text-xs bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-slate-700 font-medium"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="confirmed">Confirmed</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search client, phone, topic..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="text-xs bg-white border border-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-slate-800 w-52 focus:outline-none focus:ring-1 focus:ring-[#1E3A8A]"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[420px]">
          <table className="table-crm w-full text-left text-xs">
            <thead>
              <tr>
                <th>Client & Contact</th>
                <th>Consultation Topic</th>
                <th>City / Mode</th>
                <th>Schedule</th>
                <th>Status</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1 text-[#1E3A8A]" />
                    Loading consultation schedule...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-slate-400">
                    No appointments match your filter criteria.
                  </td>
                </tr>
              ) : (
                filtered.slice(0, 25).map((item, idx) => {
                  const st = String(item.status || 'Pending');
                  const badgeCls =
                    STATUS_BADGES[st] || 'bg-slate-100 text-slate-700 border-slate-200';
                  return (
                    <tr key={item.id || idx}>
                      <td>
                        <p className="font-bold text-slate-900">{item.name || 'Client'}</p>
                        <p className="text-[11px] font-mono text-slate-500">
                          {item.mobile || item.contact || item.email || '—'}
                        </p>
                      </td>
                      <td className="text-slate-700 font-medium max-w-xs truncate">
                        {item.message || item.service || 'Tax & Business Advisory'}
                      </td>
                      <td className="text-slate-600">
                        {[item.city, item.mode].filter(Boolean).join(' · ') || '—'}
                      </td>
                      <td className="whitespace-nowrap text-slate-700 font-semibold">
                        {[item.date, item.time].filter(Boolean).join(' ') || '—'}
                      </td>
                      <td>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${badgeCls}`}
                        >
                          {st}
                        </span>
                      </td>
                      <td className="text-right">
                        <Link
                          to="/crm/appointments"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1E3A8A] text-white text-[11px] font-semibold hover:bg-[#1B365D]"
                        >
                          Open Desk
                        </Link>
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
}
