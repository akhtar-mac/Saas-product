import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  TrendingUp,
  Handshake,
  CheckCircle2,
  Plus,
  MapPin,
  X,
  Copy,
  ClipboardList,
  Target,
  MessageSquare,
} from 'lucide-react';
import { useAuthStore } from '@/store/auth-store';
import { API_BASE_URL } from '@/lib/api-base';

const TIMELINE_STATUS: Record<number, { label: string; cls: string }> = {
  0: { label: 'Not Started', cls: 'bg-slate-100 text-slate-600' },
  1: { label: 'Work In Progress', cls: 'bg-amber-100 text-amber-800' },
  2: { label: 'Work In Progress', cls: 'bg-amber-100 text-amber-800' },
  3: { label: 'Pending From Client', cls: 'bg-red-100 text-red-800' },
  4: { label: 'Invoiced', cls: 'bg-slate-200 text-slate-700' },
  5: { label: 'Completed', cls: 'bg-emerald-100 text-emerald-800' },
  6: { label: 'Return Back', cls: 'bg-blue-100 text-blue-800' },
  7: { label: 'Cancelled', cls: 'bg-red-100 text-red-800' },
};

export default function FranchiseDashboard() {
  const { staffToken } = useAuthStore();
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [onboardOpen, setOnboardOpen] = useState(false);
  const [form, setForm] = useState({ username: '', email: '', contact: '', password: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [createdLink, setCreatedLink] = useState('');

  const headers = () => ({
    Authorization: `Bearer ${staffToken}`,
    'Content-Type': 'application/json',
  });

  const fetchStats = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/v1/crm/franchise-dashboard-stats`, {
        headers: { Authorization: `Bearer ${staffToken}` },
      });
      const data = await res.json();
      if (data.success) setStats(data.data);
    } catch (e) {
      console.error('Dashboard stats error:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  const onboardPartner = async () => {
    setSaving(true);
    setError('');
    setCreatedLink('');
    try {
      const res = await fetch(`${API_BASE_URL}/v1/crm/franchise-manage-employee`, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (data.success) {
        setCreatedLink(data.ref_url || '');
        setForm({ username: '', email: '', contact: '', password: '' });
        fetchStats();
      } else {
        setError(data.error || 'Failed to add partner');
      }
    } catch (e) {
      setError('Request failed');
    } finally {
      setSaving(false);
    }
  };

  const kpis = [
    {
      title: 'Active Franchise Partners',
      value: `${stats?.totalPartners ?? 0}`,
      sub: `${stats?.totalPartnerUsers ?? 0} total registered`,
      icon: Handshake,
      color: '#003A66',
      bg: 'rgba(0,58,102,0.08)',
    },
    {
      title: 'Partner Leads This Month',
      value: `${stats?.leadsThisMonth ?? 0}`,
      sub: 'Added by franchise partners',
      icon: Users,
      color: '#059669',
      bg: 'rgba(5,150,105,0.08)',
    },
    {
      title: 'Total Partner Leads',
      value: `${stats?.totalLeads ?? 0}`,
      sub: 'All time lead sourcing',
      icon: TrendingUp,
      color: '#D97706',
      bg: 'rgba(217,119,6,0.08)',
    },
    {
      title: 'Converted Deals',
      value: `${stats?.convertedLeads ?? 0}`,
      sub: 'Leads marked as customer',
      icon: CheckCircle2,
      color: '#7C3AED',
      bg: 'rgba(124,58,237,0.08)',
    },
  ];

  const topPartners = stats?.topPartners || [];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-display font-bold text-brand-navy">
              Franchise & Partner Ecosystem Portal
            </h1>
            <span className="badge badge-gold">{stats?.totalPartners ?? 0} Partners</span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Track franchise partner network, referral leads & regional lead pipelines.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            to="/crm/franchise-manage-employee"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Users className="w-3.5 h-3.5 text-[#1E3A8A]" /> Partners
          </Link>
          <Link
            to="/crm/franchise-partners-leads"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Target className="w-3.5 h-3.5 text-pink-600" /> Partner Leads
          </Link>
          <Link
            to="/crm/franchise-manage-partners-orders"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ClipboardList className="w-3.5 h-3.5 text-emerald-600" /> Orders
          </Link>
          <Link
            to="/crm/franchise-manage-inquiries"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <MessageSquare className="w-3.5 h-3.5 text-violet-600" /> Inquiries
          </Link>
          <button
            onClick={() => {
              setOnboardOpen(true);
              setCreatedLink('');
              setError('');
            }}
            className="btn btn-primary btn-sm flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" /> Onboard Partner
          </button>
        </div>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.title}
              className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">{kpi.title}</span>
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center"
                  style={{ background: kpi.bg }}
                >
                  <Icon className="w-4 h-4" style={{ color: kpi.color }} />
                </div>
              </div>
              <div className="mt-3">
                <p className="font-display font-bold text-2xl text-slate-800">
                  {loading ? '—' : kpi.value}
                </p>
                <p className="text-xs text-slate-400 mt-1">{kpi.sub}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Top Franchise Partners Table */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display font-bold text-base text-slate-800">
              Top Regional Franchise Partners
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Monthly lead sourcing volume and conversions
            </p>
          </div>
          <span className="badge badge-navy">Top Performers</span>
        </div>

        <div className="overflow-x-auto">
          <table className="table-crm">
            <thead>
              <tr>
                <th>Partner Name / Contact</th>
                <th>Leads Sourced</th>
                <th>Deals Converted</th>
                <th>Conv. Rate</th>
                <th>Joined On</th>
              </tr>
            </thead>
            <tbody>
              {topPartners.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center text-xs text-slate-400 py-6">
                    {loading ? 'Loading...' : 'No franchise partners yet'}
                  </td>
                </tr>
              ) : (
                topPartners.map((p: any) => {
                  const leads = Number(p.leadsSent || 0);
                  const conv = Number(p.converted || 0);
                  const rate = leads > 0 ? Math.round((conv / leads) * 100) : 0;
                  return (
                    <tr key={p.id}>
                      <td>
                        <p className="font-bold text-slate-800 text-xs">{p.username || '—'}</p>
                        <p className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                          <MapPin className="w-2.5 h-2.5" /> {p.contact || p.email || '—'}
                        </p>
                      </td>
                      <td className="text-xs text-slate-700 font-semibold">{leads}</td>
                      <td className="text-xs text-emerald-700 font-bold">{conv}</td>
                      <td className="text-xs text-slate-600 font-semibold">{rate}%</td>
                      <td className="text-xs text-slate-500">
                        {p.user_date ? new Date(p.user_date).toLocaleDateString('en-GB') : '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Chats & Service Updates — same as old FM dashboard */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <h3 className="font-display font-bold text-base text-slate-800 mb-3">Recent Chats</h3>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {(stats?.recentChats || []).length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No recent chats</p>
            ) : (
              stats.recentChats.map((c: any, i: number) => (
                <div key={i} className="p-2.5 bg-slate-50 rounded-lg">
                  <div className="flex justify-between items-center">
                    <p className="text-xs font-bold text-slate-700">
                      {c.customer_name || 'Customer'}
                    </p>
                    <span className="text-[10px] text-slate-400">
                      {c.date ? new Date(c.date).toLocaleDateString('en-GB') : ''}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{c.chat_msg}</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    {c.service_name || ''} • {c.sender_name || ''}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <h3 className="font-display font-bold text-base text-slate-800 mb-3">
            Latest Service Updates
          </h3>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {(stats?.recentServices || []).length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No recent updates</p>
            ) : (
              stats.recentServices.map((s: any, i: number) => (
                <div key={i} className="p-2.5 bg-slate-50 rounded-lg">
                  <div className="flex justify-between items-center">
                    <p className="text-xs font-bold text-slate-700">{s.name || 'Customer'}</p>
                    <span className="text-[10px] text-slate-400">
                      {s.date ? new Date(s.date).toLocaleDateString('en-GB') : ''}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {s.service_name || s.work || ''}
                  </p>
                  {s.status !== null && s.status !== undefined && s.status !== '' && (
                    <span
                      className={`inline-block mt-1 px-2 py-0.5 text-[10px] font-bold rounded ${
                        TIMELINE_STATUS[Number(s.status)]?.cls || 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {TIMELINE_STATUS[Number(s.status)]?.label || s.status}
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Onboard Partner Modal */}
      {onboardOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
            <div
              className="px-5 py-3.5 flex items-center justify-between"
              style={{ backgroundColor: 'rgb(164, 0, 50)' }}
            >
              <h3 className="text-sm font-bold text-white">Onboard Franchise Partner</h3>
              <button
                onClick={() => setOnboardOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-white/20 flex items-center justify-center text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              {error && (
                <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {error}
                </div>
              )}
              {createdLink && (
                <div className="text-xs bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg px-3 py-2">
                  <p className="font-bold mb-1">Partner added! Inquiry link:</p>
                  <div className="flex items-center gap-2">
                    <input
                      readOnly
                      value={createdLink}
                      className="flex-1 h-8 px-2 text-[11px] border border-emerald-200 rounded bg-white"
                    />
                    <button
                      onClick={() => navigator.clipboard.writeText(createdLink)}
                      className="h-8 px-2 rounded bg-emerald-600 text-white flex items-center gap-1 text-[11px] font-bold"
                    >
                      <Copy className="w-3 h-3" /> Copy
                    </button>
                  </div>
                </div>
              )}
              <div>
                <label className="text-[11px] font-bold text-slate-500 uppercase">Name</label>
                <input
                  type="text"
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20"
                  placeholder="Partner name"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-500 uppercase">Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20"
                  placeholder="partner@email.com"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-500 uppercase">Mobile</label>
                <input
                  type="text"
                  value={form.contact}
                  onChange={(e) => setForm({ ...form, contact: e.target.value })}
                  className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20"
                  placeholder="9876543210"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-500 uppercase">Password</label>
                <input
                  type="text"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20"
                  placeholder="Set login password"
                />
              </div>
              <button
                onClick={onboardPartner}
                disabled={saving || !form.username || !form.email || !form.password}
                className="w-full h-10 rounded-lg bg-[#A40032] text-white text-sm font-bold hover:bg-[#8a0029] disabled:opacity-50 transition-colors"
              >
                {saving ? 'Adding...' : 'Onboard Partner'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
