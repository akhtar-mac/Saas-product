import { useEffect, useState, type ReactNode } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { CalendarDays, FileText, Fingerprint, Plane } from 'lucide-react';
import type { EssOutlet } from './ess-shell';
import { elapsedLabel, type EssSession } from './ess-api';

function Pill({
  tone,
  children,
}: {
  tone: 'green' | 'amber' | 'red' | 'blue';
  children: ReactNode;
}) {
  const cls = {
    green: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    amber: 'bg-amber-50 text-amber-800 border-amber-200',
    red: 'bg-rose-50 text-rose-800 border-rose-200',
    blue: 'bg-blue-50 text-blue-800 border-blue-200',
  }[tone];
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${cls}`}
    >
      {children}
    </span>
  );
}

export function StatusPill({ session }: { session: EssSession | null | undefined }) {
  if (!session || session.state === 'not_checked_in') {
    return <Pill tone="red">Session status: Not checked in</Pill>;
  }
  if (session.open) return <Pill tone="green">Session status: Present · Check out pending</Pill>;
  return <Pill tone="green">Session status: Present · Checked out</Pill>;
}

export default function EssHome() {
  const { dash } = useOutletContext<EssOutlet>();
  const [tick, setTick] = useState(Date.now());
  useEffect(() => {
    if (!dash?.session.open || !dash.session.check_in_at) return;
    const t = window.setInterval(() => setTick(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [dash?.session.open, dash?.session.check_in_at]);

  if (!dash) return <p className="text-sm text-slate-500">Loading your day…</p>;
  const p = dash.profile;
  const org = [p.department || 'No department', p.work_location || 'No branch'].join(' · ');
  const balances = dash.leave_balances.filter(
    (b) => b.configured || b.approved > 0 || b.pending > 0
  );
  const tiles = [
    { to: '/crm/me/attendance', label: 'Attendance', icon: Fingerprint },
    { to: '/crm/me/leave', label: 'Leave', icon: Plane },
    { to: '/crm/me/documents', label: 'Documents', icon: FileText },
    { to: '/crm/me/holidays', label: 'Holidays', icon: CalendarDays },
  ];

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs text-slate-500">Welcome back</p>
        <h1 className="text-xl font-extrabold text-[#1E3A8A]">{p.name}</h1>
        <p className="text-xs text-slate-500">{org}</p>
      </div>
      <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-[#1E3A8A]">Today&apos;s attendance</h2>
          <Link to="/crm/me/attendance" className="text-xs font-semibold text-[#1E3A8A]">
            Punch card
          </Link>
        </div>
        <StatusPill session={dash.session} />
        {dash.session.open && dash.session.check_in_at && (
          <p className="text-lg font-bold tabular-nums text-emerald-700">
            {elapsedLabel(dash.session.check_in_at, tick)}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-slate-50 px-3 py-2">
            <p className="text-[11px] font-semibold text-emerald-700">Check in</p>
            <p className="text-sm font-bold">{dash.session.check_in_time || 'Not punched'}</p>
          </div>
          <div className="rounded-xl bg-slate-50 px-3 py-2">
            <p className="text-[11px] font-semibold text-rose-700">Check out</p>
            <p className="text-sm font-bold">{dash.session.check_out_time || 'Pending'}</p>
          </div>
        </div>
        {!dash.tables.punches && (
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-full px-3 py-1">
            GPS punch is not switched on yet.
          </p>
        )}
      </section>
      <section>
        <p className="text-[11px] font-semibold text-slate-500 mb-2">Frequently used</p>
        <div className="grid grid-cols-4 gap-2">
          {tiles.map((t) => (
            <Link
              key={t.to}
              to={t.to}
              className="bg-white border border-slate-200 rounded-2xl py-3 px-1 flex flex-col items-center gap-1 text-center"
            >
              <t.icon className="w-5 h-5 text-[#1E3A8A]" />
              <span className="text-[10px] font-semibold leading-tight">{t.label}</span>
            </Link>
          ))}
        </div>
      </section>
      <section className="bg-white rounded-2xl border border-slate-200 p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-extrabold text-[#1E3A8A]">This month</h2>
          <Link to="/crm/me/history" className="text-xs font-semibold text-[#1E3A8A]">
            Calendar
          </Link>
        </div>
        {dash.month ? (
          <div className="grid grid-cols-4 gap-2 text-center">
            <Count n={dash.month.present} label="Present" cls="text-emerald-700" />
            <Count n={dash.month.absent} label="Absent" cls="text-rose-700" />
            <Count n={dash.month.leave} label="Leave" cls="text-violet-700" />
            <Count n={dash.month.holiday} label="Holidays" cls="text-blue-700" />
          </div>
        ) : (
          <p className="text-sm text-slate-500">No data yet</p>
        )}
      </section>
      <section className="bg-white rounded-2xl border border-slate-200 p-4">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-extrabold text-[#1E3A8A]">Leave balances</h2>
          <Link to="/crm/me/leave" className="text-xs font-semibold text-[#1E3A8A]">
            Manage
          </Link>
        </div>
        {!dash.quotas_ready ? (
          <p className="text-sm text-slate-500">No data yet. Leave quotas are not switched on.</p>
        ) : balances.length === 0 ? (
          <p className="text-sm text-slate-500">No data yet. HR has not set a leave quota.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {balances.slice(0, 4).map((b) => (
              <li key={b.key} className="flex items-center justify-between py-2 text-sm">
                <span>{b.label}</span>
                <span className="font-bold tabular-nums">
                  {b.unlimited
                    ? 'No limit'
                    : b.available == null
                      ? 'No quota'
                      : `${b.available} / ${b.allocated}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Count({ n, label, cls }: { n: number; label: string; cls: string }) {
  return (
    <div>
      <p className={`text-xl font-extrabold ${cls}`}>{n}</p>
      <p className="text-[10px] font-semibold text-slate-500">{label}</p>
    </div>
  );
}
