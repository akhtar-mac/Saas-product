/** GPS punch and the month calendar for the signed-in employee. */
import { useCallback, useEffect, useState } from 'react';
import { MapPin, MapPinOff } from 'lucide-react';
import { api, CalendarDay, MonthSummary, monthLabel, todayIST } from './hrms-api';
import {
  AttendanceCalendar,
  Card,
  Legend,
  MonthPicker,
  Notice,
  PageHeader,
  useToast,
} from './hrms-ui';

interface Session {
  open: boolean;
  check_in: string | null;
  check_out: string | null;
  late_minutes: number | null;
  early_leave_minutes: number | null;
  address: string | null;
  geofence_status: string | null;
  elapsed_seconds: number;
  punched_in_at: string | null;
}

function clock(total: number) {
  const s = Math.max(0, total);
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}

function locate(): Promise<{ latitude: number; longitude: number; accuracy?: number }> {
  if (!('geolocation' in navigator)) {
    return Promise.reject(
      Object.assign(new Error('This browser cannot share your location.'), { code: 'UNSUPPORTED' })
    );
  }
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (p) =>
        resolve({
          latitude: p.coords.latitude,
          longitude: p.coords.longitude,
          accuracy: p.coords.accuracy,
        }),
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(
            Object.assign(
              new Error(
                'Location permission is off. Allow location for this site in the browser settings, then try the punch again.'
              ),
              { code: 'DENIED' }
            )
          );
        } else if (err.code === err.TIMEOUT) {
          reject(new Error('Location timed out. Move near a window and try again.'));
        } else {
          reject(new Error('Could not read your location. Try again.'));
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  });
}

export default function EmployeeAttendancePage() {
  const [month, setMonth] = useState(todayIST().slice(0, 7));
  const [days, setDays] = useState<CalendarDay[]>([]);
  const [summary, setSummary] = useState<MonthSummary | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [busy, setBusy] = useState(false);
  const [locErr, setLocErr] = useState('');
  const [denied, setDenied] = useState(false);
  const [tick, setTick] = useState(0);
  const [loadErr, setLoadErr] = useState('');
  const toast = useToast();

  const load = useCallback(() => {
    api<{ data: { days: CalendarDay[]; summary: MonthSummary } }>('/v1/crm/profile/me/attendance', {
      query: { month },
    })
      .then((r) => {
        setDays(r.data.days);
        setSummary(r.data.summary);
        setLoadErr('');
      })
      .catch((e) => setLoadErr(e.message));
    api<{ data: { session: Session } }>('/v1/crm/profile/me/home')
      .then((r) => setSession(r.data.session))
      .catch(() => undefined);
  }, [month]);
  useEffect(load, [load]);
  useEffect(() => {
    if (!session?.open) return;
    const t = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(t);
  }, [session?.open, session?.punched_in_at]);

  const elapsed = (() => {
    if (!session?.open) return 0;
    if (session.punched_in_at) {
      const start = Date.parse(session.punched_in_at);
      if (!Number.isNaN(start)) return Math.max(0, Math.floor((Date.now() - start) / 1000));
    }
    return (session.elapsed_seconds || 0) + tick;
  })();

  const punch = async () => {
    setBusy(true);
    setLocErr('');
    try {
      const pos = await locate();
      setDenied(false);
      const action = session?.open ? 'out' : 'in';
      const r = await api<{ data: { warning: string | null; session: Session } }>(
        '/v1/crm/profile/me/punch',
        { method: 'POST', body: { action, ...pos } }
      );
      setSession(r.data.session);
      if (r.data.warning) toast.err(r.data.warning);
      else toast.ok(action === 'in' ? 'Punched in' : 'Punched out');
      load();
    } catch (e: any) {
      if (e?.code === 'DENIED') setDenied(true);
      setLocErr(e.message || 'Punch failed');
    } finally {
      setBusy(false);
    }
  };

  const open = !!session?.open;
  return (
    <div className="space-y-4">
      <PageHeader
        icon={<MapPin className="w-5 h-5" />}
        title="Attendance"
        subtitle="Punch uses this browser’s location. Dates are DD-MM-YYYY, times are IST."
      />
      <Card>
        <div className="flex flex-col items-center text-center gap-3 py-2">
          <p className="text-4xl font-extrabold text-[#1B365D] tabular-nums">
            {clock(open ? elapsed : 0)}
          </p>
          <p className="text-xs text-slate-500">
            {open
              ? 'Session running'
              : session?.check_out
                ? 'Today is complete'
                : 'Ready to punch in'}
          </p>
          {session?.address && <p className="text-xs text-slate-500 max-w-md">{session.address}</p>}
          {session?.geofence_status && session.geofence_status !== 'skipped' && (
            <p className="text-[11px] font-semibold text-slate-500 capitalize">
              Geofence: {session.geofence_status}
            </p>
          )}
          <button
            type="button"
            disabled={busy || denied || (!open && !!session?.check_out)}
            onClick={punch}
            className={`w-44 h-44 rounded-full text-white text-xl font-extrabold shadow-lg disabled:opacity-50 ${
              open ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'
            }`}
          >
            {busy ? 'Reading location…' : open ? 'Punch out' : 'Punch in'}
          </button>
          {denied && (
            <div className="flex items-start gap-2 text-left max-w-md rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
              <MapPinOff className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <p className="text-xs text-amber-900">{locErr}</p>
            </div>
          )}
          {!denied && locErr && <p className="text-xs text-rose-600 max-w-md">{locErr}</p>}
        </div>
      </Card>

      <Card
        title={monthLabel(month)}
        icon={<MapPin className="w-4 h-4" />}
        actions={<MonthPicker value={month} onChange={setMonth} />}
      >
        <div className="space-y-3">
          <AttendanceCalendar days={days} />
          <Legend />
          {summary && (
            <p className="text-xs text-slate-500">
              Present {summary.counts.present} · Late {summary.counts.late} · Leave{' '}
              {summary.counts.leave} · Absent {summary.counts.absent} · {summary.hours ?? 0} hours
            </p>
          )}
        </div>
      </Card>
      {loadErr && <Notice tone="rose">{loadErr}</Notice>}
      {toast.node}
    </div>
  );
}
