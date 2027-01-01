import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { API_BASE_URL } from '@/lib/api-base';
import { Search, RefreshCw, X } from 'lucide-react';

// Status KPI pills — order & labels match old FM client_list page
const STATUS_KPIS = [
  { id: 'all', label: 'Total', statKey: 'totalLeads', cBase: '#1B365D' },
  { id: 0, label: 'New', statKey: 'newLeads', cBase: '#10B981' },
  { id: 1, label: 'Not Intrested', statKey: 'notInterestedLeads', cBase: '#EF4444' },
  { id: 7, label: 'Negotiation', statKey: 'negotiationLeads', cBase: '#A855F7' },
  { id: 6, label: 'Not Connected', statKey: 'notConnectedLeads', cBase: '#6366F1' },
  { id: 2, label: 'Intrested', statKey: 'interestedLeads', cBase: '#06B6D4' },
  { id: 8, label: 'Prospected', statKey: 'prospectedLeads', cBase: '#059669' },
  { id: 3, label: 'Quotation', statKey: 'quotationLeads', cBase: '#7C3AED' },
  { id: 4, label: 'Hot', statKey: 'hotLeads', cBase: '#EA580C' },
  { id: 5, label: 'Customer', statKey: 'customerLeads', cBase: '#8B5CF6' },
];

const LEAD_STATUS_LABELS: Record<number, { label: string; color: string }> = {
  0: { label: 'New', color: 'bg-emerald-100 text-emerald-700' },
  1: { label: 'Not-Intrested', color: 'bg-sky-100 text-sky-700' },
  2: { label: 'Intrested', color: 'bg-amber-100 text-amber-700' },
  3: { label: 'Quotation', color: 'bg-slate-200 text-slate-700' },
  4: { label: 'Hot', color: 'bg-red-100 text-red-700' },
  5: { label: 'Customer', color: 'bg-green-100 text-green-700' },
  6: { label: 'Not Connected', color: 'bg-slate-200 text-slate-600' },
  7: { label: 'Negotiation', color: 'bg-amber-100 text-amber-700' },
  8: { label: 'Prospected', color: 'bg-blue-100 text-blue-700' },
};

function fmtDate(d: any) {
  if (!d) return 'N/A';
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return 'N/A';
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

export default function CrmFranchisePartnersLeads() {
  const { staffToken } = useAuthStore();
  const [leads, setLeads] = useState<any[]>([]);
  const [stats, setStats] = useState<Record<string, number>>({});
  const [partners, setPartners] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [activeStatus, setActiveStatus] = useState<string | number>('all');
  const [partnerId, setPartnerId] = useState('all');
  const [followups, setFollowups] = useState<any[] | null>(null);
  const [followupsLoading, setFollowupsLoading] = useState(false);
  const [remarksLead, setRemarksLead] = useState<any | null>(null);
  const [remarksData, setRemarksData] = useState<any | null>(null);
  const [remarksLoading, setRemarksLoading] = useState(false);
  const limit = 20;

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setCurrentPage(1);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    fetchLeads();
  }, [debouncedSearch, currentPage, activeStatus, partnerId]);

  useEffect(() => {
    fetchStats();
    fetchPartners();
  }, []);

  const headers = () => ({ Authorization: `Bearer ${staffToken}` });

  const fetchLeads = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(currentPage),
        limit: String(limit),
      });
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (activeStatus !== 'all') params.set('lead_status', String(activeStatus));
      if (partnerId !== 'all') params.set('partner_id', partnerId);

      const response = await fetch(`${API_BASE_URL}/v1/crm/franchise-partners-leads?${params}`, {
        headers: headers(),
      });
      const data = await response.json();
      if (data.success) {
        setLeads(data.data);
        setTotal(data.pagination.total);
        setTotalPages(data.pagination.totalPages);
      }
    } catch (error) {
      console.error('Error fetching partners leads:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/v1/crm/franchise-partners-leads-stats`, {
        headers: headers(),
      });
      const data = await response.json();
      if (data.success) setStats(data.data || {});
    } catch (error) {
      console.error('Error fetching stats:', error);
    }
  };

  const fetchPartners = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/v1/crm/franchise-partners-leads-partners`, {
        headers: headers(),
      });
      const data = await response.json();
      if (data.success) setPartners(data.data || []);
    } catch (error) {
      console.error('Error fetching partners:', error);
    }
  };

  const openFollowups = async () => {
    setFollowupsLoading(true);
    setFollowups([]);
    try {
      const response = await fetch(`${API_BASE_URL}/v1/crm/franchise-partners-leads-followups`, {
        headers: headers(),
      });
      const data = await response.json();
      if (data.success) setFollowups(data.data || []);
    } catch (error) {
      console.error('Error fetching followups:', error);
      setFollowups([]);
    } finally {
      setFollowupsLoading(false);
    }
  };

  const openRemarks = async (lead: any) => {
    setRemarksLead(lead);
    setRemarksData(null);
    setRemarksLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/v1/crm/leads/${lead.id}/remarks`, {
        headers: headers(),
      });
      const data = await response.json();
      if (data.success) setRemarksData(data);
    } catch (error) {
      console.error('Error fetching remarks:', error);
    } finally {
      setRemarksLoading(false);
    }
  };

  const getLeadStatusBadge = (status: any) => {
    const code = Number(status);
    const info = LEAD_STATUS_LABELS[code] || {
      label: status ?? 'New',
      color: 'bg-green-100 text-green-700',
    };
    return (
      <span className={`px-2 py-1 rounded text-xs font-medium whitespace-nowrap ${info.color}`}>
        {info.label}
      </span>
    );
  };

  const refreshAll = () => {
    fetchLeads();
    fetchStats();
  };

  return (
    <div className="space-y-4">
      {/* Status KPI Pills — same style as Sales Manage Leads */}
      <div className="flex flex-wrap items-center gap-2">
        {STATUS_KPIS.map((kpi) => (
          <button
            key={String(kpi.id)}
            type="button"
            onClick={() => {
              setActiveStatus(kpi.id);
              setCurrentPage(1);
            }}
            className={`etx-filter-pill py-1 px-3 ${activeStatus === kpi.id ? 'is-selected' : ''}`}
            aria-pressed={activeStatus === kpi.id}
            title={`Filter leads by ${kpi.label}`}
          >
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-extrabold uppercase tracking-tight">
                {kpi.label}
              </span>
              <span
                className="etx-pill-count text-[11px] font-mono font-bold px-1.5 rounded-full"
                style={{ '--tone': kpi.cBase } as React.CSSProperties}
              >
                {stats[kpi.statKey] != null ? Number(stats[kpi.statKey]).toLocaleString() : '--'}
              </span>
            </div>
          </button>
        ))}
        <button
          type="button"
          onClick={openFollowups}
          className="etx-filter-pill py-1 px-3"
          title="Show Today's Followup Calls"
        >
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-extrabold uppercase tracking-tight">
              Today's Followup
            </span>
            <span
              className="etx-pill-count text-[11px] font-mono font-bold px-1.5 rounded-full"
              style={{ '--tone': '#0EA5E9' } as React.CSSProperties}
            >
              {stats.followupToday != null ? Number(stats.followupToday).toLocaleString() : '--'}
            </span>
          </div>
        </button>
        {activeStatus !== 'all' && (
          <button
            onClick={() => {
              setActiveStatus('all');
              setCurrentPage(1);
            }}
            className="text-[10px] font-bold text-red-500 hover:text-red-700 underline px-1"
          >
            × Clear Filter
          </button>
        )}
      </div>

      {/* Main Table Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Card Header */}
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-[#FCFCFD]">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h6 className="text-sm font-bold text-slate-800">Manage Leads</h6>
            <span className="text-[11px] text-slate-400">
              {total.toLocaleString()} leads added by franchise partners
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {/* Partner Filter — same as old "Select Partner" dropdown */}
            <select
              value={partnerId}
              onChange={(e) => {
                setPartnerId(e.target.value);
                setCurrentPage(1);
              }}
              className="h-9 px-3 text-xs font-semibold border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20"
            >
              <option value="all">Select Partner</option>
              {partners.map((p) => (
                <option key={p.id} value={String(p.id)}>
                  {p.username}
                </option>
              ))}
            </select>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search name, email, contact, city..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-9 w-64 pl-9 pr-3 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20 bg-white"
              />
            </div>
            <button
              onClick={refreshAll}
              className="btn-multicolor w-9 h-9 shadow-2xs flex items-center justify-center"
              style={
                {
                  '--c-base': '#64748B',
                  '--c-light': '#94A3B8',
                  '--c-dark': '#334155',
                } as React.CSSProperties
              }
              title="Refresh"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Table — columns same as old client_list */}
        <div className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-280px)]">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 z-10">
              <tr>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider w-10">
                  #
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Name
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  FDate
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Email
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Contact
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  State
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  City
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Service
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Added By
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Assigned date
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={11} className="px-4 py-10 text-center text-sm text-slate-500">
                    Loading leads...
                  </td>
                </tr>
              ) : leads.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-10 text-center text-sm text-slate-500">
                    No leads found
                  </td>
                </tr>
              ) : (
                leads.map((lead, idx) => (
                  <tr key={lead.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-3 py-2.5 text-xs text-slate-400">
                      {(currentPage - 1) * limit + idx + 1}
                    </td>
                    <td className="px-3 py-2.5">
                      <button
                        onClick={() => openRemarks(lead)}
                        className="text-sm font-semibold text-[#1B365D] hover:underline text-left"
                      >
                        {lead.name || 'N/A'}
                      </button>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                      {fmtDate(lead.followup_date)}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">{lead.email || 'N/A'}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                      {lead.contact || 'N/A'}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">{lead.state || 'N/A'}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">{lead.city || 'N/A'}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-600 max-w-[180px] truncate">
                      {lead.service_name || 'N/A'}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">
                      {lead.added_by_name || 'N/A'}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                      {fmtDate(lead.assign_date)}
                    </td>
                    <td className="px-3 py-2.5">{getLeadStatusBadge(lead.lead_status)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between">
            <div className="text-xs text-slate-500">
              Showing {((currentPage - 1) * limit + 1).toLocaleString()} to{' '}
              {Math.min(currentPage * limit, total).toLocaleString()} of {total.toLocaleString()}{' '}
              leads
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                disabled={currentPage === 1}
                className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <span className="text-xs text-slate-600">
                Page {currentPage} of {totalPages}
              </span>
              <button
                onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                disabled={currentPage === totalPages}
                className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Today's Followup Calls Modal */}
      {followups !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[80vh] overflow-hidden shadow-2xl flex flex-col">
            <div className="px-5 py-3.5 flex items-center justify-between border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-800">
                Today's Followup Calls ({followups.length})
              </h3>
              <button
                onClick={() => setFollowups(null)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-auto flex-1">
              {followupsLoading ? (
                <div className="p-8 text-center text-sm text-slate-500">Loading...</div>
              ) : followups.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No followup calls scheduled for today
                </div>
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 sticky top-0">
                    <tr>
                      <th className="px-4 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase">
                        Client Name
                      </th>
                      <th className="px-4 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase">
                        Contact No
                      </th>
                      <th className="px-4 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase">
                        Date
                      </th>
                      <th className="px-4 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase">
                        Remark
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {followups.map((f) => (
                      <tr key={f.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 text-xs font-medium text-slate-800">
                          {f.name || 'N/A'}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                          {f.contact || 'N/A'}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                          {fmtDate(f.followup_date)}
                          {f.followup_time ? ` ${f.followup_time}` : ''}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-600">
                          {f.followup_remark || 'N/A'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Lead Remarks Modal */}
      {remarksLead && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[80vh] overflow-hidden shadow-2xl flex flex-col">
            <div
              className="px-5 py-3.5 flex items-center justify-between"
              style={{ backgroundColor: 'rgb(164, 0, 50)' }}
            >
              <h3 className="text-sm font-bold text-white">Lead Remarks — {remarksLead.name}</h3>
              <button
                onClick={() => {
                  setRemarksLead(null);
                  setRemarksData(null);
                }}
                className="w-8 h-8 rounded-lg hover:bg-white/20 flex items-center justify-center text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-auto flex-1 p-4 space-y-4">
              {remarksLoading ? (
                <div className="text-center text-sm text-slate-500 py-8">Loading...</div>
              ) : (
                <>
                  {(remarksData?.data || []).length > 0 && (
                    <div>
                      <h4 className="text-xs font-bold text-slate-500 uppercase mb-2">Remarks</h4>
                      <div className="space-y-2">
                        {remarksData.data.map((r: any, i: number) => (
                          <div key={i} className="p-3 bg-slate-50 rounded-lg text-xs">
                            <div className="flex justify-between text-slate-400 mb-1">
                              <span>{r.staff_name || 'Staff'}</span>
                              <span>{fmtDate(r.date)}</span>
                            </div>
                            <div className="text-slate-700">{r.lead_remark || r.remark || '—'}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {(remarksData?.followups || []).length > 0 && (
                    <div>
                      <h4 className="text-xs font-bold text-slate-500 uppercase mb-2">
                        Follow-ups
                      </h4>
                      <div className="space-y-2">
                        {remarksData.followups.map((f: any, i: number) => (
                          <div key={i} className="p-3 bg-slate-50 rounded-lg text-xs">
                            <div className="flex justify-between text-slate-400 mb-1">
                              <span>{f.staff_name || 'Staff'}</span>
                              <span>
                                {fmtDate(f.followup_date)}
                                {f.followup_time ? ` ${f.followup_time}` : ''}
                              </span>
                            </div>
                            <div className="text-slate-700">
                              {f.followup_remark || f.remark || '—'}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {remarksData &&
                    !(remarksData?.data || []).length &&
                    !(remarksData?.followups || []).length && (
                      <div className="text-center text-sm text-slate-500 py-8">
                        No remarks or follow-ups found
                      </div>
                    )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
