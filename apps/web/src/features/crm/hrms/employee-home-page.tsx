/** Employee home: open session, quick actions, this month, leave balances, in-app notes. */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CalendarCheck2, Clock3, FileBadge, Plane } from 'lucide-react';
import { api, LeaveUsed, time12 } from './hrms-api';
import { Card, Notice, PageHeader, StatTile } from './hrms-ui';

interface HomeData {
  today: string;
  session: {
    open: boolean;
    status: string | null;
    check_in: string | null;
    check_out: string | null;
    late_minutes: number | null;
    early_leave_minutes: number | null;
    address: string | null;
    elapsed_seconds: number;
    punched_in_at: string | null;
  };
  shift: { name: string | null; start: string | null; end: string | null; grace: number };
  branch: { name: string; mode: string; radius_meters: number } | null;
  month: {
    present: number;
    absent: number;
    late: number;
    leave: number;
    half_day: number;
    hours: number;
  };
  balances: LeaveUsed[];
  notifications: {
    id: number;
    title: string;
    body: string;
    is_read: boolean;
    created_at: string;
  }[];
  unread: number;
}

function clock(total: number) {
  const s = Math.max(0, total);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return [h, m, sec].map((n) => String(n).padStart(2, '0')).join(':');
}

function useRunning(session: HomeData['session'] | undefined) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!session?.open) return;
    const t = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(t);
  }, [session?.open, session?.punched_in_at]);
  if (!session?.open) return 0;
  if (session.punched_in_at) {
    const start = Date.parse(session.punched_in_at);
    if (!Number.isNaN(start)) return Math.max(0, Math.floor((Date.now() - start) / 1000));
  }
  return (session.elapsed_seconds || 0) + tick;
}

export default function EmployeeHomePage() {
  const [data, setData] = useState<HomeData | null>(null);
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const elapsed = useRunning(data?.session);
  const load = () => {
    api<{ data: HomeData }>('/v1/crm/profile/me/home')
      .then((r) => setData(r.data))
      .catch((e) => setErr(e.message));
    api<{ data: { profile: { name: string } } }>('/v1/crm/profile/me')
      .then((r) => setName(r.data.profile.name))
      .catch(() => undefined);
  };
  useEffect(load, []);
  const markRead = async (id?: number) => {
    await api('/v1/crm/profile/me/notifications/read', { method: 'POST', body: id ? { id } : {} });
    load();
  };
  if (err) return <Notice tone="rose">{err}</Notice>;
  if (!data) return <p className="text-sm text-slate-500">Loading your day…</p>;
  const s = data.session;
  const stateLabel = s.open ? 'Punched in' : s.check_out ? 'Punched out' : 'Not punched in';
  return (
    <div className="space-y-4">
      <PageHeader
        icon={<Clock3 className="w-5 h-5" />}
        title={name ? `Hello, ${name.split(' ')[0]}` : 'My day'}
        subtitle={
          data.shift.start
            ? `${data.shift.name || 'Shift'} ${time12(data.shift.start)} – ${time12(data.shift.end)} · grace ${data.shift.grace} min`
            : 'No shift assigned yet'
        }
      />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Today</p>
            <p className="text-3xl font-extrabold text-[#1B365D] tabular-nums mt-1">
              {clock(elapsed)}
            </p>
            <p className="text-sm font-semibold text-slate-700 mt-1">{stateLabel}</p>
            <p className="text-xs text-slate-500 mt-1">
              In {time12(s.check_in)} · Out {time12(s.check_out)}
              {s.late_minutes ? ` · ${s.late_minutes} min late` : ''}
              {s.early_leave_minutes ? ` · left ${s.early_leave_minutes} min early` : ''}
            </p>
            {s.address && <p className="text-xs text-slate-500 mt-1">{s.address}</p>}
            {data.branch && (
              <p className="text-[11px] text-slate-400 mt-1">
                {data.branch.name} · geofence {data.branch.mode} · {data.branch.radius_meters} m
              </p>
            )}
          </div>
          <Link
            to="/crm/me/attendance"
            className="btn-multicolor px-5 py-3 rounded-2xl text-sm font-bold"
          >
            {s.open ? 'Punch out' : 'Punch in'}
          </Link>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-2.5">
        {[
          { to: '/crm/me/attendance', label: 'Attendance', icon: CalendarCheck2 },
          { to: '/crm/profile?tab=leave', label: 'Apply leave', icon: Plane },
          { to: '/crm/me/documents', label: 'Documents', icon: FileBadge },
          { to: '/crm/me/history', label: 'History', icon: Clock3 },
        ].map((a) => {
          const Icon = a.icon;
          return (
            <Link
              key={a.to}
              to={a.to}
              className="bg-[#FCFCFA] border border-[#E6E3DC] rounded-2xl p-4 flex items-center gap-3 shadow-sm hover:border-[#1B365D]/30"
            >
              <span className="w-9 h-9 rounded-xl bg-[#EEF2F7] text-[#1B365D] flex items-center justify-center">
                <Icon className="w-4 h-4" />
              </span>
              <span className="text-sm font-bold text-[#1B365D]">{a.label}</span>
            </Link>
          );
        })}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
        <StatTile label="Present" value={data.month.present} tone="emerald" />
        <StatTile label="Absent" value={data.month.absent} tone="rose" />
        <StatTile label="Late" value={data.month.late} tone="amber" />
        <StatTile
          label="Leave"
          value={data.month.leave}
          tone="sky"
          sub={`${data.month.hours || 0} h this month`}
        />
      </div>

      <Card title="Leave balances" icon={<Plane className="w-4 h-4" />}>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5">
          {data.balances.map((b) => (
            <StatTile
              key={b.key}
              label={b.label}
              tone={b.key === 'CL' ? 'navy' : 'slate'}
              value={b.allocated == null ? b.used : (b.remaining ?? 0)}
              sub={
                b.allocated == null
                  ? `${b.used} used · no quota`
                  : `${b.used} used · ${b.pending || 0} pending · ${b.allocated} quota`
              }
            />
          ))}
        </div>
      </Card>

      <Card
        title="Notifications"
        icon={<Bell className="w-4 h-4" />}
        actions={
          data.unread > 0 ? (
            <button className="btn-outline btn-sm" onClick={() => markRead()}>
              Mark all read
            </button>
          ) : null
        }
      >
        {!data.notifications.length ? (
          <p className="text-xs text-slate-500">
            No notes yet. Leave decisions and document checks show up here.
          </p>
        ) : (
          <ul className="space-y-2">
            {data.notifications.slice(0, 8).map((n) => (
              <li
                key={n.id}
                className={`rounded-xl border px-3 py-2 ${n.is_read ? 'border-[#EFECE6] bg-white' : 'border-sky-200 bg-sky-50'}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[#1B365D]">{n.title}</p>
                    <p className="text-xs text-slate-600 mt-0.5">{n.body}</p>
                  </div>
                  {!n.is_read && (
                    <button
                      className="text-[11px] font-bold text-[#0084D1]"
                      onClick={() => markRead(n.id)}
                    >
                      Read
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
