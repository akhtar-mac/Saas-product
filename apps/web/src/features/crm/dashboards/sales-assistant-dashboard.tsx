import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Sparkles,
  Flame,
  CalendarClock,
  CheckCircle2,
  Search,
  RefreshCw,
  ArrowRight,
  Loader2,
  Phone,
} from 'lucide-react';
import { API_BASE_URL } from '@/lib/api-base';
import { useAuthStore } from '@/store/auth-store';
import { EmployeeWorkspaceBar } from './employee-workspace-bar';

const LEAD_STATUS_META: Record<number, { label: string; cls: string }> = {
  0: { label: 'New', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  1: { label: 'Not Interested', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  2: { label: 'Interested', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  3: { label: 'Quotation', cls: 'bg-violet-50 text-violet-700 border-violet-200' },
  4: { label: 'Hot', cls: 'bg-orange-50 text-orange-700 border-orange-200' },
  5: { label: 'Won / Customer', cls: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  6: { label: 'Not Connected', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  7: { label: 'Negotiation', cls: 'bg-purple-50 text-purple-700 border-purple-200' },
  8: { label: 'Prospected', cls: 'bg-teal-50 text-teal-700 border-teal-200' },
  10: { label: 'Meetings', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
};

export default function SalesAssistantDashboard() {
  const { staffToken, staffUser } = useAuthStore();
  const staffName = staffUser?.username || (staffUser as any)?.name || 'Sales Assistant';
  const [leads, setLeads] = useState<any[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const hdrs = { Authorization: `Bearer ${staffToken}` };
      const [leadsRes, countsRes] = await Promise.all([
        fetch(`${API_BASE_URL}/v1/crm/leads?limit=30`, { headers: hdrs }),
        fetch(`${API_BASE_URL}/v1/crm/leads/counts`, { headers: hdrs }),
      ]);
      const [lj, cj] = await Promise.all([leadsRes.json(), countsRes.json()]);
      if (lj?.success && Array.isArray(lj.data)) setLeads(lj.data);
      if (cj?.success && cj.counts) setCounts(cj.counts);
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
  const filteredLeads = leads.filter((lead) => {
    const code = Number(lead.effective_status ?? lead.lead_status ?? lead.lead_type ?? 0);
    if (statusFilter !== 'all' && String(code) !== statusFilter) return false;
    if (!q) return true;
    return [
      lead.name,
      lead.contact,
      lead.email,
      lead.city,
      lead.service_name,
      lead.service,
      lead.source,
    ].some((v) =>
      String(v || '')
        .toLowerCase()
        .includes(q)
    );
  });

  const kpis = [
    {
      title: 'Assigned Leads',
      value: counts.all ?? leads.length,
      sub: `${counts['0'] || 0} new awaiting outreach`,
      icon: Users,
      cls: 'bg-blue-50 text-[#1E3A8A]',
    },
    {
      title: 'Hot & Interested',
      value: (counts['4'] || 0) + (counts['2'] || 0),
      sub: `${counts['4'] || 0} hot · ${counts['2'] || 0} interested`,
      icon: Flame,
      cls: 'bg-orange-50 text-orange-600',
    },
    {
      title: "Today's Follow-ups",
      value: counts.followup_today || 0,
      sub: `${counts.followup_tomorrow || 0} scheduled tomorrow`,
      icon: CalendarClock,
      cls: 'bg-amber-50 text-amber-600',
    },
    {
      title: 'Converted / Won',
      value: counts['5'] || 0,
      sub: `${counts['3'] || 0} in quotation stage`,
      icon: CheckCircle2,
      cls: 'bg-emerald-50 text-emerald-600',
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
                Sales Assistance Desk — {staffName}
              </h1>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                <Sparkles className="w-3 h-3" /> Sales Assistant
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Verify inbound inquiries, prioritize today&apos;s follow-ups, and track warm & hot
              leads cleanly.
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
              to="/crm/leads"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#1E3A8A] text-white text-xs font-semibold hover:bg-[#1B365D]"
            >
              Open Leads Workspace
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        <EmployeeWorkspaceBar />
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {kpis.map((kpi) => {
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

      {/* Leads Queue Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 bg-slate-50/70 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-[#1B365D]">
              Active Leads Queue ({filteredLeads.length})
            </h2>
            <p className="text-[11px] text-slate-500">
              Live leads from your pipeline ready for verification & follow-up
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="text-xs bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-slate-700 font-medium"
            >
              <option value="all">All Statuses</option>
              <option value="0">New</option>
              <option value="2">Interested</option>
              <option value="4">Hot</option>
              <option value="3">Quotation</option>
            </select>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search lead, phone, city..."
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
                <th>Lead / Contact</th>
                <th>Service</th>
                <th>City</th>
                <th>Source</th>
                <th>Status</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1 text-[#1E3A8A]" />
                    Loading live leads...
                  </td>
                </tr>
              ) : filteredLeads.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-slate-400">
                    No matching leads in your queue right now.
                  </td>
                </tr>
              ) : (
                filteredLeads.map((lead) => {
                  const code = Number(
                    lead.effective_status ?? lead.lead_status ?? lead.lead_type ?? 0
                  );
                  const st = LEAD_STATUS_META[code] || LEAD_STATUS_META[0];
                  return (
                    <tr key={lead.id}>
                      <td>
                        <p className="font-bold text-slate-900">{lead.name}</p>
                        <p className="text-[11px] font-mono text-[#1E3A8A] flex items-center gap-1">
                          <Phone className="w-3 h-3" /> {lead.contact || '—'}
                        </p>
                      </td>
                      <td className="text-slate-700 font-medium">
                        {lead.service_name || lead.service || '—'}
                      </td>
                      <td className="text-slate-600">{lead.city || 'India'}</td>
                      <td>
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700">
                          {lead.source || 'Website'}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${st.cls}`}
                        >
                          {st.label}
                        </span>
                      </td>
                      <td className="text-right">
                        <Link
                          to="/crm/leads"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1E3A8A] text-white text-[11px] font-semibold hover:bg-[#1B365D]"
                        >
                          Update Lead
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
