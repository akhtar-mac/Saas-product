import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { API_BASE_URL } from '@/lib/api-base';
import { useAuthStore } from '@/store/auth-store';
import {
  Users,
  TrendingUp,
  DollarSign,
  Briefcase,
  Layers,
  ShieldCheck,
  Database,
  UserCheck,
  FileCheck2,
  PhoneCall,
  Server,
  Zap,
  Clock,
  ArrowRight,
  Globe,
  BarChart3,
  Cpu,
  Wifi,
  Target,
} from 'lucide-react';
import {
  LeadAcquisitionChart,
  MultiBrandRevenueDonut,
  TaskFunnelChart,
  SalesVelocityChart,
  type AnalyticsData,
} from '../components/crm-analytics-charts';

/* ─── Live stats from API ─── */
interface DashStats {
  totalLeads: number;
  totalCustomers: number;
  totalTasks: number;
  totalOrders: number;
  totalQuotations: number;
  totalCalls: number;
  totalServices: number;
  totalAppointments?: number;
  monthlyRevenue?: number;
  activeStaff?: number;
  onlineNow?: number;
  franchisePartners?: number;
  leadsByBrand?: Record<string, number> | null;
  dbTables?: number;
}

interface StaffMember {
  source: string;
  id: number;
  name: string;
  email: string | null;
  role_name: string;
  role_category: string;
  department: string | null;
  designation: string | null;
  employee_code: string | null;
  is_online: boolean;
  active: boolean;
  last_login_at: string | null;
}

interface FranchisePartner {
  id: number;
  username: string | null;
  email: string | null;
  contact: string | null;
  status: number;
  is_online: number;
  last_login_at: string | null;
}

interface AuditEntry {
  id: number;
  actor_name: string;
  action: string;
  summary: string;
  module: string | null;
  created_at: string;
}

function timeAgo(iso: string): string {
  const t = new Date(iso).getTime();
  if (!t || Number.isNaN(t)) return '';
  const s = Math.max(0, Math.floor((Date.now() - t) / 1000));
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
}

const AVATAR_COLORS = [
  '#003A66',
  '#059669',
  '#7C3AED',
  '#D97706',
  '#0891B2',
  '#BE185D',
  '#4F46E5',
  '#0D9488',
];

/* ─── KPI Card ─── */
function KpiCard({ title, value, sub, change, icon: Icon, color, bg, to, isPositive = true }: any) {
  return (
    <Link
      to={to || '#'}
      className="group bg-white p-5 rounded-2xl border border-slate-200 hover:border-slate-300 hover:shadow-md transition-all duration-200 flex flex-col justify-between cursor-pointer"
    >
      <div className="flex items-start justify-between">
        <div className="space-y-0.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{title}</p>
        </div>
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
          style={{ background: bg }}
        >
          <Icon className="w-4.5 h-4.5" style={{ color }} />
        </div>
      </div>
      <div className="mt-4">
        <p className="font-display font-bold text-2xl text-slate-900 leading-none">{value}</p>
        <div className="flex items-center justify-between mt-2 text-xs">
          <span className="text-slate-400 font-medium">{sub}</span>
          {change ? (
            <span
              className={`font-bold flex items-center gap-0.5 ${isPositive ? 'text-emerald-600' : 'text-red-500'}`}
            >
              <TrendingUp className="w-3 h-3" /> {change}
            </span>
          ) : null}
        </div>
      </div>
      <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400 group-hover:text-brand-navy transition-colors">
        <span className="font-semibold">View details</span>
        <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
      </div>
    </Link>
  );
}

/* ─── Status Pill ─── */
function StatusPill({
  label,
  status,
  detail,
}: {
  label: string;
  status: 'green' | 'amber' | 'red';
  detail: string;
}) {
  const colors = {
    green: {
      dot: 'bg-emerald-500',
      bg: 'bg-emerald-50',
      text: 'text-emerald-700',
      border: 'border-emerald-200',
    },
    amber: {
      dot: 'bg-amber-500',
      bg: 'bg-amber-50',
      text: 'text-amber-700',
      border: 'border-amber-200',
    },
    red: { dot: 'bg-red-500', bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-200' },
  };
  const c = colors[status];
  return (
    <div className={`flex items-center gap-2 px-3 py-2 rounded-xl border ${c.bg} ${c.border}`}>
      <span
        className={`w-2 h-2 rounded-full ${c.dot} ${status === 'green' ? 'animate-pulse' : ''}`}
      />
      <div>
        <p className={`text-[10px] font-bold ${c.text}`}>{label}</p>
        <p className="text-[9px] text-slate-400">{detail}</p>
      </div>
    </div>
  );
}

/* ─── Live status pill ─── */
const STATUS_MAP: Record<string, { bg: string; dot: string }> = {
  Online: { bg: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500 animate-pulse' },
  Offline: { bg: 'bg-slate-100 text-slate-500', dot: 'bg-slate-400' },
};

const AUDIT_ICONS: Record<string, any> = {
  lead: Target,
  task: FileCheck2,
  payment: DollarSign,
  call: PhoneCall,
  auth: ShieldCheck,
  user: Users,
};
function auditIcon(module: string | null, action: string) {
  const key = `${module || ''} ${action}`.toLowerCase();
  if (key.includes('lead')) return AUDIT_ICONS.lead;
  if (key.includes('task') || key.includes('follow')) return AUDIT_ICONS.task;
  if (key.includes('payment') || key.includes('order') || key.includes('disburse'))
    return AUDIT_ICONS.payment;
  if (key.includes('call')) return AUDIT_ICONS.call;
  if (key.includes('login') || key.includes('auth') || key.includes('logout'))
    return AUDIT_ICONS.auth;
  if (key.includes('user') || key.includes('staff') || key.includes('profile'))
    return AUDIT_ICONS.user;
  return Zap;
}
const AUDIT_COLORS = ['#003A66', '#059669', '#7C3AED', '#D97706', '#0891B2', '#BE185D'];

export default function SuperAdminDashboard() {
  const [stats, setStats] = useState<DashStats | null>(null);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [partners, setPartners] = useState<FranchisePartner[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [rosterTab, setRosterTab] = useState<'staff' | 'partners'>('staff');
  const [apiDown, setApiDown] = useState(false);
  const staffToken = useAuthStore((s) => s.staffToken);
  const authHeaders: Record<string, string> = staffToken
    ? { Authorization: `Bearer ${staffToken}` }
    : {};

  useEffect(() => {
    fetch(`${API_BASE_URL}/v1/crm/stats`, { headers: authHeaders })
      .then((r) => r.json())
      .then((d) => {
        if (d?.success) setStats(d.data);
        else setApiDown(true);
      })
      .catch(() => setApiDown(true));
    fetch(`${API_BASE_URL}/v1/crm/hrms/employees`, { headers: authHeaders })
      .then((r) => r.json())
      .then((d) => {
        if (d?.success && Array.isArray(d.data)) setStaff(d.data);
      })
      .catch(() => {});
    fetch(`${API_BASE_URL}/v1/crm/franchise-manage-employee`, { headers: authHeaders })
      .then((r) => r.json())
      .then((d) => {
        if (d?.success && Array.isArray(d.data)) setPartners(d.data);
      })
      .catch(() => {});
    fetch(`${API_BASE_URL}/v1/crm/audit-logs?limit=8`, { headers: authHeaders })
      .then((r) => r.json())
      .then((d) => {
        if (d?.success && Array.isArray(d.data)) setAudit(d.data);
      })
      .catch(() => {});
    fetch(`${API_BASE_URL}/v1/crm/analytics`, { headers: authHeaders })
      .then((r) => r.json())
      .then((d) => {
        if (d?.success && d.data) setAnalytics(d.data);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staffToken]);

  const fmt = (n?: number | null, fallback = '—') =>
    n != null ? n.toLocaleString('en-IN') : fallback;
  const brandTotal = stats?.leadsByBrand
    ? (stats.leadsByBrand.etaxwala || 0) +
      (stats.leadsByBrand.sahakar || 0) +
      (stats.leadsByBrand.udyami || 0)
    : 0;
  const brandPct = (n?: number) => (brandTotal ? Math.round(((n || 0) / brandTotal) * 100) : 0);

  return (
    <div className="space-y-6 max-w-7xl mx-auto font-sans">
      {/* ── Hero Header ── */}
      <div className="relative overflow-hidden bg-gradient-to-r from-brand-navy via-[#004d87] to-[#003A66] p-7 rounded-2xl shadow-lg">
        {/* Grid overlay */}
        <div
          className="absolute inset-0 opacity-[0.05]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,0.6) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,0.6) 1px,transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        />
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 bg-white/15 rounded-xl flex items-center justify-center">
                <Cpu className="w-5 h-5 text-white" />
              </div>
              <div>
                <p className="text-white/50 text-[10px] font-bold uppercase tracking-widest">
                  Super Admin Console
                </p>
                <h1 className="text-xl font-display font-bold text-white leading-tight">
                  Executive Master Cockpit
                </h1>
              </div>
              <span className="ml-1 px-2.5 py-0.5 bg-brand-gold/20 border border-brand-gold/30 rounded-full text-brand-gold-light text-[10px] font-bold uppercase tracking-wider">
                Platform Master
              </span>
            </div>
            <p className="text-white/55 text-xs max-w-xl">
              Real-time unified intelligence across ETaxwala CRM · Udyami Kisan · Sahakar Samriddhi
              · {fmt(stats?.dbTables)} DB tables
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Link
              to="/crm/leads"
              className="flex items-center gap-2 px-4 py-2 btn-multicolor rounded-xl text-xs font-bold transition-colors shadow-sm"
            >
              <Users className="w-3.5 h-3.5" />
              All Leads ({fmt(stats?.totalLeads, '—')})
            </Link>
            <Link
              to="/crm/tasks"
              className="flex items-center gap-2 px-4 py-2 btn-multicolor border border-white/20 rounded-xl text-xs font-bold transition-colors"
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              Tasks ({fmt(stats?.totalTasks, '—')})
            </Link>
            <Link
              to="/crm/workforce"
              className="flex items-center gap-2 px-4 py-2 btn-multicolor border border-white/20 rounded-xl text-xs font-bold transition-colors"
            >
              <UserCheck className="w-3.5 h-3.5" />
              HR & Staff
            </Link>
          </div>
        </div>

        {/* System status pills row — live values */}
        <div className="relative mt-5 flex items-center gap-2 flex-wrap">
          <StatusPill
            label={apiDown ? 'API Offline' : 'API Online'}
            status={apiDown ? 'red' : 'green'}
            detail={apiDown ? 'Check server' : 'Node API connected'}
          />
          <StatusPill
            label="Staff Online"
            status={(stats?.onlineNow ?? 0) > 0 ? 'green' : 'amber'}
            detail={`${fmt(stats?.onlineNow, '0')} of ${fmt(stats?.activeStaff, '0')} active now`}
          />
          <StatusPill
            label="Database"
            status="green"
            detail={`${fmt(stats?.dbTables)} tables · MySQL`}
          />
          <StatusPill
            label="Franchise Partners"
            status="green"
            detail={`${fmt(stats?.franchisePartners, '0')} registered`}
          />
        </div>
      </div>

      {/* ── KPI Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Total Leads in Database"
          value={fmt(stats?.totalLeads)}
          sub="Across 3 brands"
          icon={Users}
          color="#003A66"
          bg="rgba(0,58,102,0.08)"
          to="/crm/leads"
        />
        <KpiCard
          title="Active Customers"
          value={fmt(stats?.totalCustomers)}
          sub="Registered clients"
          icon={UserCheck}
          color="#059669"
          bg="rgba(5,150,105,0.08)"
          to="/crm/accounts"
        />
        <KpiCard
          title="Sales Orders Closed"
          value={fmt(stats?.totalOrders)}
          sub={
            stats?.monthlyRevenue
              ? `₹${(stats.monthlyRevenue / 100000).toFixed(1)}L recent sales`
              : 'Total invoiced'
          }
          icon={DollarSign}
          color="#D97706"
          bg="rgba(217,119,6,0.08)"
          to="/crm/quotations"
        />
        <KpiCard
          title="Operations Task Queue"
          value={fmt(stats?.totalTasks)}
          sub={`${fmt(stats?.activeStaff, '0')} active staff`}
          icon={FileCheck2}
          color="#7C3AED"
          bg="rgba(124,58,237,0.08)"
          to="/crm/tasks"
        />
      </div>

      {/* ── Secondary KPIs ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          {
            label: 'Total Quotations',
            value: fmt(stats?.totalQuotations),
            icon: Briefcase,
            color: '#0891B2',
          },
          {
            label: 'Call Logs Recorded',
            value: fmt(stats?.totalCalls),
            icon: PhoneCall,
            color: '#7C3AED',
          },
          {
            label: 'Services Catalogue',
            value: fmt(stats?.totalServices),
            icon: BarChart3,
            color: '#D97706',
          },
          {
            label: 'Franchise Partners',
            value: fmt(stats?.franchisePartners, '0'),
            icon: Globe,
            color: '#BE185D',
          },
          {
            label: 'Staff Online Now',
            value: fmt(stats?.onlineNow, '0'),
            icon: Wifi,
            color: '#059669',
          },
        ].map((s) => (
          <div
            key={s.label}
            className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-3"
          >
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: `${s.color}15` }}
            >
              <s.icon className="w-4 h-4" style={{ color: s.color }} />
            </div>
            <div>
              <p className="font-display font-bold text-slate-900 text-base leading-none">
                {s.value}
              </p>
              <p className="text-[10px] text-slate-400 font-medium mt-0.5">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* ── Analytics Charts ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <LeadAcquisitionChart data={analytics} />
        <MultiBrandRevenueDonut data={analytics} />
        <TaskFunnelChart data={analytics} />
        <SalesVelocityChart data={analytics} />
      </div>

      {/* ── Operational Intelligence Row ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Multi-brand breakdown */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display font-bold text-sm text-slate-800">
                Multi-Brand Lead Split
              </h3>
              <p className="text-[10px] text-slate-400 mt-0.5">
                {fmt(brandTotal)} leads across 3 brands
              </p>
            </div>
            <Layers className="w-4 h-4 text-brand-navy" />
          </div>
          <div className="space-y-4 text-xs">
            {[
              {
                label: 'ETaxwala Main CRM',
                count: stats?.leadsByBrand?.etaxwala,
                color: '#003A66',
                bg: 'bg-brand-navy',
              },
              {
                label: 'Udyami Kisan Hub',
                count: stats?.leadsByBrand?.udyami,
                color: '#059669',
                bg: 'bg-emerald-600',
              },
              {
                label: 'Sahakar Samriddhi (PACS)',
                count: stats?.leadsByBrand?.sahakar,
                color: '#D97706',
                bg: 'bg-brand-gold',
              },
            ].map((b) => {
              const pct = brandPct(b.count);
              return (
                <div key={b.label}>
                  <div className="flex justify-between font-semibold mb-1.5">
                    <span className="font-bold" style={{ color: b.color }}>
                      {b.label}
                    </span>
                    <span className="text-slate-500">
                      {pct}% · {fmt(b.count, '0')}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${b.bg} rounded-full transition-all duration-700`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* System & API Health */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display font-bold text-sm text-slate-800">System & API Health</h3>
              <p className="text-[10px] text-slate-400 mt-0.5">Live infrastructure status</p>
            </div>
            <Server className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="space-y-2.5 text-xs">
            {[
              {
                icon: Database,
                label: 'MySQL Database',
                detail: 'Shared CRM database',
                status: apiDown ? 'red' : 'green',
                val: `${fmt(stats?.dbTables)} tables`,
              },
              {
                icon: Wifi,
                label: 'API Gateway (Express)',
                detail: 'Node API · JWT auth',
                status: apiDown ? 'red' : 'green',
                val: apiDown ? 'Down' : 'Online',
              },
              {
                icon: UserCheck,
                label: 'Active Staff',
                detail: 'Excluding franchise partners',
                status: 'green',
                val: fmt(stats?.activeStaff, '0'),
              },
              {
                icon: Globe,
                label: 'Franchise Partners',
                detail: 'Separate partner network',
                status: 'green',
                val: fmt(stats?.franchisePartners, '0'),
              },
              {
                icon: Clock,
                label: 'Staff Online Now',
                detail: 'Logged in & active',
                status: (stats?.onlineNow ?? 0) > 0 ? 'green' : 'amber',
                val: fmt(stats?.onlineNow, '0'),
              },
            ].map((item, i) => (
              <div
                key={i}
                className="flex items-center justify-between p-2.5 rounded-xl bg-[#F7F8FA] border border-slate-200"
              >
                <div className="flex items-center gap-2.5">
                  <item.icon className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <div>
                    <p className="font-semibold text-slate-700 text-[11px]">{item.label}</p>
                    <p className="text-[9px] text-slate-400">{item.detail}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      item.status === 'green'
                        ? 'bg-emerald-500 animate-pulse'
                        : item.status === 'amber'
                          ? 'bg-amber-500'
                          : 'bg-red-500'
                    }`}
                  />
                  <span
                    className={`text-[10px] font-bold ${
                      item.status === 'green'
                        ? 'text-emerald-700'
                        : item.status === 'amber'
                          ? 'text-amber-700'
                          : 'text-red-600'
                    }`}
                  >
                    {item.val}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Live Audit Stream */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display font-bold text-sm text-slate-800">Live Audit Stream</h3>
              <p className="text-[10px] text-slate-400 mt-0.5">Recent staff & system activity</p>
            </div>
            <Zap className="w-4 h-4 text-brand-gold" />
          </div>
          <div className="space-y-2.5 text-xs">
            {audit.length === 0 && (
              <p className="text-[11px] text-slate-400 px-1">
                {apiDown ? 'API offline — no activity.' : 'No recent activity.'}
              </p>
            )}
            {audit.map((log, i) => {
              const Icon = auditIcon(log.module, log.action);
              const color = AUDIT_COLORS[i % AUDIT_COLORS.length];
              return (
                <div
                  key={log.id}
                  className="flex gap-3 p-2.5 rounded-xl bg-[#F7F8FA] border border-slate-200/80"
                >
                  <div
                    className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
                    style={{ background: `${color}15` }}
                  >
                    <Icon className="w-3.5 h-3.5" style={{ color }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <span className="text-[10px] font-bold" style={{ color }}>
                        {log.action}
                      </span>
                      <span className="text-[9px] text-slate-400 shrink-0 flex items-center gap-0.5">
                        <Clock className="w-2.5 h-2.5" /> {timeAgo(log.created_at)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-700 leading-tight line-clamp-2">
                      {log.summary}
                    </p>
                    <p className="text-[9px] text-slate-400 mt-0.5">
                      {log.module ? `${log.module} · ` : ''}by {log.actor_name}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Staff Roster ── */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-display font-bold text-sm text-slate-800">
              Staff Department Roster & Live Status
            </h3>
            <p className="text-[10px] text-slate-400 mt-0.5">
              {fmt(stats?.activeStaff, String(staff.length))} staff ·{' '}
              {fmt(stats?.franchisePartners, String(partners.length))} franchise partners
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-xl border border-slate-200 overflow-hidden text-[11px] font-bold">
              <button
                onClick={() => setRosterTab('staff')}
                className={`px-3 py-1.5 ${rosterTab === 'staff' ? 'bg-brand-navy text-white' : 'bg-white text-slate-500'}`}
              >
                Staff ({staff.length})
              </button>
              <button
                onClick={() => setRosterTab('partners')}
                className={`px-3 py-1.5 ${rosterTab === 'partners' ? 'bg-brand-navy text-white' : 'bg-white text-slate-500'}`}
              >
                Franchise ({partners.length})
              </button>
            </div>
            <Link to="/crm/workforce" className="btn btn-outline btn-sm text-xs btn-multicolor">
              Full HR Page <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="table-crm">
            <thead>
              <tr>
                <th>Member</th>
                <th>Role</th>
                <th>Department</th>
                <th>Designation</th>
                <th className="text-right">Live Status</th>
              </tr>
            </thead>
            <tbody>
              {rosterTab === 'staff'
                ? staff.slice(0, 50).map((s, i) => {
                    const status = s.is_online ? 'Online' : 'Offline';
                    const sc = STATUS_MAP[status];
                    const color = AVATAR_COLORS[i % AVATAR_COLORS.length];
                    return (
                      <tr key={`${s.source}:${s.id}`}>
                        <td>
                          <div className="flex items-center gap-2.5">
                            <div
                              className="w-7 h-7 rounded-lg text-white flex items-center justify-center text-[10px] font-bold shrink-0"
                              style={{ background: color }}
                            >
                              {initialsOf(s.name)}
                            </div>
                            <div>
                              <span className="font-bold text-slate-800 text-xs block">
                                {s.name}
                              </span>
                              {s.employee_code && (
                                <span className="text-[9px] text-slate-400">{s.employee_code}</span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="text-xs font-semibold text-brand-navy">{s.role_name}</td>
                        <td className="text-xs text-slate-500">{s.department || '—'}</td>
                        <td className="text-xs text-slate-500">{s.designation || '—'}</td>
                        <td className="text-right">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${sc.bg}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${sc.dot}`} />
                            {status}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                : partners.slice(0, 50).map((p, i) => {
                    const online = Number(p.is_online) === 1 && Number(p.status) === 1;
                    const status = online ? 'Online' : 'Offline';
                    const sc = STATUS_MAP[status];
                    const color = AVATAR_COLORS[i % AVATAR_COLORS.length];
                    const name = p.username || p.email || `Partner #${p.id}`;
                    return (
                      <tr key={p.id}>
                        <td>
                          <div className="flex items-center gap-2.5">
                            <div
                              className="w-7 h-7 rounded-lg text-white flex items-center justify-center text-[10px] font-bold shrink-0"
                              style={{ background: color }}
                            >
                              {initialsOf(name)}
                            </div>
                            <div>
                              <span className="font-bold text-slate-800 text-xs block">{name}</span>
                              {p.contact && (
                                <span className="text-[9px] text-slate-400">{p.contact}</span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="text-xs font-semibold text-brand-navy">Franchise Partner</td>
                        <td className="text-xs text-slate-500">Partners</td>
                        <td className="text-xs text-slate-500">{p.email || '—'}</td>
                        <td className="text-right">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${sc.bg}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${sc.dot}`} />
                            {status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
              {(rosterTab === 'staff' ? staff.length === 0 : partners.length === 0) && (
                <tr>
                  <td colSpan={5} className="text-center text-xs text-slate-400 py-8">
                    {apiDown ? 'API offline — could not load.' : 'No records found.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="px-5 py-3 bg-[#F7F8FA] border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
          <span>
            Showing {Math.min(rosterTab === 'staff' ? staff.length : partners.length, 50)} of{' '}
            {rosterTab === 'staff' ? staff.length : partners.length}{' '}
            {rosterTab === 'staff' ? 'staff' : 'franchise partners'}
          </span>
          <Link
            to="/crm/workforce"
            className="text-brand-navy font-semibold hover:underline flex items-center gap-1"
          >
            View Full Roster <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      </div>
    </div>
  );
}
