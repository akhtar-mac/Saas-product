import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Briefcase,
  Users,
  IndianRupee,
  CheckCircle2,
  Clock,
  Search,
  RefreshCw,
  ArrowRight,
  Loader2,
  ClipboardList,
  MessageSquare,
  LifeBuoy,
  Inbox,
  UserPlus,
  Layers,
  Link2,
  PlayCircle,
  Flame,
} from 'lucide-react';
import { API_BASE_URL } from '@/lib/api-base';
import { useAuthStore } from '@/store/auth-store';
import { EmployeeWorkspaceBar } from './employee-workspace-bar';

const TASK_STATUS_LABEL: Record<number, { label: string; cls: string }> = {
  1: { label: 'Not Started', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  2: { label: 'WIP', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  3: { label: 'Pending Client', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  4: { label: 'Invoiced', cls: 'bg-violet-50 text-violet-700 border-violet-200' },
  5: { label: 'Completed', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  8: { label: 'Fees Pending', cls: 'bg-orange-50 text-orange-700 border-orange-200' },
};

const fmtCurrency = (val: unknown) =>
  `₹${Number(val || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

export default function FranchiseAgentDashboard() {
  const { staffToken, staffUser } = useAuthStore();
  const staffName = staffUser?.username || (staffUser as any)?.name || 'Franchise Partner';
  const [stats, setStats] = useState<any>(null);
  const [leadStats, setLeadStats] = useState<any>(null);
  const [orders, setOrders] = useState<any[]>([]);
  const [inquiries, setInquiries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<
    'orders' | 'inquiries' | 'services' | 'chats' | 'tickets'
  >('orders');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const hdrs = { Authorization: `Bearer ${staffToken}` };
      const [statsRes, leadStatsRes, ordersRes, inqRes] = await Promise.all([
        fetch(`${API_BASE_URL}/v1/crm/franchise-employee-dashboard-stats`, { headers: hdrs }),
        fetch(`${API_BASE_URL}/v1/crm/franchise-employee-leads-stats`, { headers: hdrs }),
        fetch(`${API_BASE_URL}/v1/crm/franchise-employee-orders?limit=20`, { headers: hdrs }),
        fetch(`${API_BASE_URL}/v1/crm/franchise-employee-inquiries?limit=15`, { headers: hdrs }),
      ]);
      const [sj, ljj, oj, ij] = await Promise.all([
        statsRes.json().catch(() => null),
        leadStatsRes.json().catch(() => null),
        ordersRes.json().catch(() => null),
        inqRes.json().catch(() => null),
      ]);
      if (sj?.success && sj.data) setStats(sj.data);
      if (ljj?.success && ljj.data) setLeadStats(ljj.data);
      if (oj?.success && Array.isArray(oj.data) && oj.data.length > 0) {
        setOrders(oj.data);
      } else {
        // Fall back to unified partner orders if this account has no direct added_by partner orders
        const fallbackRes = await fetch(`${API_BASE_URL}/v1/crm/franchise-partners-orders`, {
          headers: hdrs,
        });
        const fj = await fallbackRes.json().catch(() => null);
        if (fj?.success && Array.isArray(fj.data)) setOrders(fj.data);
        else if (oj?.success && Array.isArray(oj.data)) setOrders(oj.data);
      }
      if (ij?.success && Array.isArray(ij.data)) setInquiries(ij.data);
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
  const filteredOrders = orders.filter((o) => {
    if (!q) return true;
    return [o.order_ref, o.order_id, o.name, o.contact, o.service_name, o.added_by_name].some((v) =>
      String(v || '')
        .toLowerCase()
        .includes(q)
    );
  });

  const filteredInquiries = inquiries.filter((inq) => {
    if (!q) return true;
    return [inq.name, inq.contact, inq.email, inq.service_name, inq.cust_query, inq.city].some(
      (v) =>
        String(v || '')
          .toLowerCase()
          .includes(q)
    );
  });

  const kpis = [
    {
      title: 'My Partner Leads',
      value: Number(leadStats?.totalLeads || 0).toLocaleString('en-IN'),
      sub: `${Number(leadStats?.followupToday || 0)} follow-ups due today`,
      icon: Flame,
      cls: 'bg-blue-50 text-[#1E3A8A]',
    },
    {
      title: 'Approved Customers',
      value: Number(stats?.total_customers || 0).toLocaleString('en-IN'),
      sub: `${orders.length} orders • ${inquiries.length} inquiries`,
      icon: Users,
      cls: 'bg-indigo-50 text-indigo-700',
    },
    {
      title: 'Collected Revenue',
      value: fmtCurrency(stats?.collected_amount),
      sub: `of ${fmtCurrency(stats?.total_sells)} order volume`,
      icon: CheckCircle2,
      cls: 'bg-emerald-50 text-emerald-700',
    },
    {
      title: 'Pending Collection',
      value: fmtCurrency(stats?.uncollected_amount),
      sub: 'Outstanding balance',
      icon: Clock,
      cls: 'bg-amber-50 text-amber-700',
    },
  ];

  const leadPills = [
    {
      label: 'Total Leads',
      val: leadStats?.totalLeads || 0,
      tone: 'text-[#1E3A8A] bg-blue-50 border-blue-200',
    },
    {
      label: 'New',
      val: leadStats?.newLeads || 0,
      tone: 'text-sky-700 bg-sky-50 border-sky-200',
    },
    {
      label: 'Interested',
      val: leadStats?.intrestedLeads || 0,
      tone: 'text-indigo-700 bg-indigo-50 border-indigo-200',
    },
    {
      label: 'Hot',
      val: leadStats?.hotLeads || 0,
      tone: 'text-rose-700 bg-rose-50 border-rose-200',
    },
    {
      label: 'Quotation',
      val: leadStats?.quotationLeads || 0,
      tone: 'text-violet-700 bg-violet-50 border-violet-200',
    },
    {
      label: 'Negotiation',
      val: leadStats?.negotiationLeads || 0,
      tone: 'text-amber-800 bg-amber-50 border-amber-200',
    },
    {
      label: 'Converted',
      val: leadStats?.customerLeads || 0,
      tone: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    },
    {
      label: 'Follow-ups Today',
      val: leadStats?.followupToday || 0,
      tone: 'text-orange-700 bg-orange-50 border-orange-200',
    },
  ];

  const taskPills = [
    {
      label: 'Total Tasks',
      val: stats?.totalTasks || 0,
      tone: 'text-[#1E3A8A] bg-blue-50 border-blue-200',
    },
    {
      label: 'Not Started',
      val: stats?.notstarted || 0,
      tone: 'text-rose-700 bg-rose-50 border-rose-200',
    },
    { label: 'WIP', val: stats?.wip || 0, tone: 'text-sky-700 bg-sky-50 border-sky-200' },
    {
      label: 'Pending Client',
      val: stats?.pendingfromclient || 0,
      tone: 'text-amber-800 bg-amber-50 border-amber-200',
    },
    {
      label: 'Invoiced',
      val: stats?.invoiced || 0,
      tone: 'text-violet-700 bg-violet-50 border-violet-200',
    },
    {
      label: 'Fees Pending',
      val: stats?.paymentpending || 0,
      tone: 'text-orange-700 bg-orange-50 border-orange-200',
    },
    {
      label: 'Completed',
      val: stats?.completed || 0,
      tone: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    },
    {
      label: 'Unassigned',
      val: stats?.notassign || 0,
      tone: 'text-slate-700 bg-slate-100 border-slate-200',
    },
  ];

  const quickActions = [
    {
      label: 'Manage Leads',
      to: '/crm/franchise-employee-manage-leads',
      icon: UserPlus,
      cls: 'bg-[#1E3A8A] text-white border-[#1E3A8A] hover:bg-[#1B365D]',
    },
    {
      label: 'Customer Orders',
      to: '/crm/franchise-employee-customer-orders',
      icon: IndianRupee,
      cls: 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50',
    },
    {
      label: 'Manage Inquiries',
      to: '/crm/franchise-employee-manage-inquiries',
      icon: Inbox,
      cls: 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50',
    },
    {
      label: 'All Services',
      to: '/crm/franchise-all-services',
      icon: Layers,
      cls: 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50',
    },
    {
      label: 'Inquiry Link',
      to: '/crm/franchise-inquiry-form-link',
      icon: Link2,
      cls: 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50',
    },
    {
      label: 'Training Videos',
      to: '/crm/franchise-training-videos',
      icon: PlayCircle,
      cls: 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50',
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
                Franchise Partner Desk — {staffName}
              </h1>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                <Briefcase className="w-3 h-3" /> Franchise Partner
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Manage leads, partner customer orders, public inquiries, service milestones, and fee
              collections in real time.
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
              to="/crm/franchise-employee-customer-orders"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#1E3A8A] text-white text-xs font-semibold hover:bg-[#1B365D]"
            >
              Customer Orders
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Quick Navigation Strip */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {quickActions.map((act) => {
            const Icon = act.icon;
            return (
              <Link
                key={act.to}
                to={act.to}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${act.cls}`}
              >
                <Icon className="w-3.5 h-3.5" />
                {act.label}
              </Link>
            );
          })}
        </div>

        <EmployeeWorkspaceBar />
      </div>

      {/* KPI Grid */}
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

      {/* Partner Lead Pipeline */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            My Lead Pipeline
          </span>
          <Link
            to="/crm/franchise-employee-manage-leads"
            className="text-xs font-semibold text-[#1E3A8A] hover:underline inline-flex items-center gap-1"
          >
            Open Lead Desk <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          {leadPills.map((p) => (
            <div key={p.label} className={`rounded-xl border px-3 py-2.5 ${p.tone}`}>
              <p className="text-[10px] font-bold uppercase tracking-wide">{p.label}</p>
              <p className="text-lg font-extrabold mt-1 tabular-nums">{p.val}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Operations Task Breakdown Strip */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-4 space-y-3">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Service Fulfillment Pipeline
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          {taskPills.map((p) => (
            <div key={p.label} className={`rounded-xl border px-3 py-2.5 ${p.tone}`}>
              <p className="text-[10px] font-bold uppercase tracking-wide">{p.label}</p>
              <p className="text-lg font-extrabold mt-1 tabular-nums">{p.val}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Tabbed Orders, Inquiries & Activity Panel */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 bg-slate-50/70 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'orders', label: `Partner Orders (${filteredOrders.length})`, icon: Briefcase },
              {
                id: 'inquiries',
                label: `Inquiries (${filteredInquiries.length})`,
                icon: Inbox,
              },
              {
                id: 'services',
                label: `Recent Services (${stats?.recent_services?.length || 0})`,
                icon: ClipboardList,
              },
              {
                id: 'chats',
                label: `Client Chats (${stats?.recent_chats?.length || 0})`,
                icon: MessageSquare,
              },
              {
                id: 'tickets',
                label: `Support Tickets (${stats?.recent_tickets?.length || 0})`,
                icon: LifeBuoy,
              },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id as any)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                    activeTab === t.id
                      ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {(activeTab === 'orders' || activeTab === 'inquiries') && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder={
                  activeTab === 'orders'
                    ? 'Search order, client, service...'
                    : 'Search inquiry, client, city...'
                }
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="text-xs bg-white border border-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-slate-800 w-56 focus:outline-none focus:ring-1 focus:ring-[#1E3A8A]"
              />
            </div>
          )}
        </div>

        <div className="p-4">
          {loading ? (
            <div className="text-center py-10 text-xs text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1 text-[#1E3A8A]" />
              Loading live franchise data...
            </div>
          ) : activeTab === 'orders' ? (
            <div className="overflow-x-auto max-h-[380px]">
              <table className="table-crm w-full text-left text-xs">
                <thead>
                  <tr>
                    <th>Order ID</th>
                    <th>Client & Mobile</th>
                    <th>Service</th>
                    <th>Total / Category</th>
                    <th>Amount Paid / Due</th>
                    <th className="text-right">Approval</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-8 text-slate-400">
                        No partner orders found.
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.slice(0, 20).map((ord, idx) => (
                      <tr key={ord.orderID || ord.order_id || idx}>
                        <td className="font-mono font-bold text-[#1E3A8A]">
                          #{ord.order_ref || ord.order_id || ord.orderID}
                        </td>
                        <td>
                          <p className="font-bold text-slate-900">{ord.name}</p>
                          <p className="text-[11px] text-slate-500">{ord.contact || ord.email}</p>
                        </td>
                        <td className="text-slate-700 font-medium">{ord.service_name || '—'}</td>
                        <td className="text-slate-600">
                          {ord.added_by_name
                            ? ord.added_by_name
                            : ord.category_name || fmtCurrency(ord.order_total)}
                        </td>
                        <td className="font-mono text-xs">
                          <span className="text-emerald-700 font-bold">
                            {fmtCurrency(ord.emi_paid_amount)}
                          </span>
                          {Number(ord.emi_unpaid_amount || 0) > 0 && (
                            <span className="text-rose-600 ml-1">
                              / Due {fmtCurrency(ord.emi_unpaid_amount)}
                            </span>
                          )}
                        </td>
                        <td className="text-right">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                              ord.is_approve
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {ord.is_approve ? 'Approved' : 'Pending'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : activeTab === 'inquiries' ? (
            <div className="overflow-x-auto max-h-[380px]">
              <table className="table-crm w-full text-left text-xs">
                <thead>
                  <tr>
                    <th>Inquiry #</th>
                    <th>Client</th>
                    <th>Location</th>
                    <th>Service</th>
                    <th>Query</th>
                    <th className="text-right">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredInquiries.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-8 text-slate-400">
                        No partner inquiries found.
                      </td>
                    </tr>
                  ) : (
                    filteredInquiries.map((inq, idx) => (
                      <tr key={inq.inq_id || idx}>
                        <td className="font-mono font-bold text-[#1E3A8A]">#{inq.inq_id}</td>
                        <td>
                          <p className="font-bold text-slate-900">{inq.name || '—'}</p>
                          <p className="text-[11px] text-slate-500">{inq.contact || inq.email}</p>
                        </td>
                        <td className="text-slate-600">
                          {[inq.city, inq.state].filter(Boolean).join(', ') || '—'}
                        </td>
                        <td className="text-slate-700 font-medium">{inq.service_name || '—'}</td>
                        <td className="text-slate-600 max-w-xs truncate">
                          {inq.cust_query || '—'}
                        </td>
                        <td className="text-right text-slate-500 font-mono">
                          {inq.inq_date ? String(inq.inq_date).split('T')[0] : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : activeTab === 'services' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(stats?.recent_services || []).length === 0 ? (
                <p className="text-xs text-slate-400 py-6 col-span-2 text-center">
                  No recent service updates.
                </p>
              ) : (
                stats.recent_services.map((s: any, idx: number) => {
                  const st = TASK_STATUS_LABEL[Number(s.status)] || {
                    label: `Status #${s.status}`,
                    cls: 'bg-slate-100 text-slate-700 border-slate-200',
                  };
                  return (
                    <div
                      key={idx}
                      className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-xs text-slate-900 truncate">{s.name}</p>
                        <p className="text-xs text-slate-600 truncate">{s.service_name || '—'}</p>
                        {s.work && (
                          <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">{s.work}</p>
                        )}
                      </div>
                      <span
                        className={`inline-flex shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${st.cls}`}
                      >
                        {st.label}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          ) : activeTab === 'chats' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(stats?.recent_chats || []).length === 0 ? (
                <p className="text-xs text-slate-400 py-6 col-span-2 text-center">
                  No recent customer chats.
                </p>
              ) : (
                stats.recent_chats.map((c: any, idx: number) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-900">
                        {c.customer_name || 'Client'}
                      </span>
                      <span className="text-[10px] text-slate-400">{c.sender_name || 'Staff'}</span>
                    </div>
                    <p className="text-xs text-slate-600 line-clamp-2">{c.chat_msg}</p>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(stats?.recent_tickets || []).length === 0 ? (
                <p className="text-xs text-slate-400 py-6 col-span-2 text-center">
                  No recent support tickets.
                </p>
              ) : (
                stats.recent_tickets.map((t: any, idx: number) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex items-start justify-between gap-3"
                  >
                    <div>
                      <p className="font-bold text-xs text-slate-900">{t.name || 'Client'}</p>
                      <p className="text-xs text-slate-600 mt-0.5">{t.ticket_msg}</p>
                    </div>
                    <span
                      className={`inline-flex shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                        t.is_open
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                    >
                      {t.is_open ? 'Open' : 'Closed'}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
