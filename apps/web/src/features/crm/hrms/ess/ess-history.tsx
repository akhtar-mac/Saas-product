import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { api, shiftMonth, todayIST } from '../hrms-api';
import type { PunchView } from './ess-api';

interface Day {
  date: string;
  weekday: string;
  status: string;
  holiday?: string | null;
  check_in?: string | null;
  check_out?: string | null;
  late_minutes?: number | null;
  punches?: PunchView[];
}

const LEGEND: { key: string; label: string; bar: string; cell: string }[] = [
  {
    key: 'present',
    label: 'Present',
    bar: 'bg-emerald-500',
    cell: 'bg-emerald-50 text-emerald-800',
  },
  { key: 'absent', label: 'Absent', bar: 'bg-rose-500', cell: 'bg-rose-50 text-rose-800' },
  { key: 'leave', label: 'Leave', bar: 'bg-violet-500', cell: 'bg-violet-50 text-violet-800' },
  { key: 'holiday', label: 'Holiday', bar: 'bg-blue-500', cell: 'bg-blue-50 text-blue-800' },
  { key: 'half_day', label: 'Half-day', bar: 'bg-amber-500', cell: 'bg-amber-50 text-amber-800' },
  { key: 'late', label: 'Late', bar: 'bg-orange-500', cell: 'bg-orange-50 text-orange-800' },
];
const EXTRA: Record<string, { label: string; cell: string }> = {
  wfh: { label: 'Work from home', cell: 'bg-sky-50 text-sky-800' },
  week_off: { label: 'Week off', cell: 'bg-slate-100 text-slate-600' },
};
const tone = (status: string) =>
  LEGEND.find((l) => l.key === status)?.cell || EXTRA[status]?.cell || '';

export default function EssHistory() {
  const [month, setMonth] = useState(todayIST().slice(0, 7));
  const [days, setDays] = useState<Day[]>([]);
  const [ready, setReady] = useState(true);
  const [picked, setPicked] = useState(todayIST());
  const [err, setErr] = useState('');
  const load = () => {
    api<{ data: { days: Day[]; tables_ready: boolean } }>('/v1/crm/profile/ess/attendance', {
      query: { month },
    })
      .then((r) => {
        setDays(r.data.days);
        setReady(r.data.tables_ready);
        setErr('');
      })
      .catch((e) => setErr(e.message));
  };
  useEffect(load, [month]);
  const day = days.find((d) => d.date === picked);
  const lead = useMemo(() => {
    if (!days[0]) return 0;
    const js = new Date(days[0].date + 'T00:00:00Z').getUTCDay();
    return (js + 6) % 7;
  }, [days]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-extrabold text-[#1E3A8A]">Attendance calendar</h1>
        <button type="button" aria-label="Refresh" onClick={load} className="p-2 text-[#1E3A8A]">
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {LEGEND.map((l) => (
          <span
            key={l.key}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 whitespace-nowrap"
          >
            <span className={`w-4 h-1 rounded-full ${l.bar}`} />
            {l.label}
          </span>
        ))}
      </div>
      {!ready && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-full px-3 py-1">
          The attendance sheet is not switched on yet.
        </p>
      )}
      {err && <p className="text-xs text-rose-700">{err}</p>}
      <div className="bg-white rounded-2xl border border-slate-200 p-3">
        <div className="flex items-center justify-between mb-2">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => setMonth(shiftMonth(month, -1))}
          >
            <ChevronLeft className="w-5 h-5 text-[#1E3A8A]" />
          </button>
          <p className="text-sm font-extrabold text-[#1E3A8A]">
            {new Date(month + '-01T00:00:00').toLocaleDateString('en-IN', {
              month: 'long',
              year: 'numeric',
            })}
          </p>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => setMonth(shiftMonth(month, 1))}
          >
            <ChevronRight className="w-5 h-5 text-[#1E3A8A]" />
          </button>
        </div>
        <div className="grid grid-cols-7 text-center text-[10px] font-semibold text-slate-400 mb-1">
          {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: lead }).map((_, i) => (
            <span key={`e${i}`} />
          ))}
          {days.map((d) => (
            <button
              key={d.date}
              type="button"
              onClick={() => setPicked(d.date)}
              className={`h-9 rounded-lg text-xs font-semibold ${tone(d.status)} ${d.date === picked ? 'ring-2 ring-[#1E3A8A]' : ''}`}
            >
              {Number(d.date.slice(8))}
            </button>
          ))}
        </div>
      </div>
      <section className="bg-white rounded-2xl border border-slate-200 p-4 text-sm">
        <p className="font-semibold text-[#1E3A8A]">
          {day
            ? new Date(day.date + 'T00:00:00').toLocaleDateString('en-IN', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })
            : 'Pick a date'}
        </p>
        {!day || day.status === 'unmarked' || day.status === 'upcoming' ? (
          <div className="mt-2">
            <span className="inline-flex whitespace-nowrap rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
              No record
            </span>
            <p className="text-xs text-slate-500 mt-2">
              No attendance activity recorded for this date.
            </p>
          </div>
        ) : (
          <div className="mt-2 space-y-1 text-xs text-slate-600">
            <span
              className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 font-semibold ${tone(day.status)} border-transparent`}
            >
              {LEGEND.find((l) => l.key === day.status)?.label ||
                EXTRA[day.status]?.label ||
                day.status}
            </span>
            {day.holiday && <p>Holiday: {day.holiday}</p>}
            {day.check_in && (
              <p>
                In {day.check_in}
                {day.check_out ? ` · Out ${day.check_out}` : ''}
              </p>
            )}
            {day.late_minutes ? <p>{day.late_minutes} min late</p> : null}
            {day.punches?.map((p) => (
              <p key={p.type}>
                GPS {p.type}: {p.address || 'No address'} {p.time ? `· ${p.time}` : ''}
              </p>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
