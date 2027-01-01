import { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Check, Fingerprint, Loader2, MapPin, RefreshCw } from 'lucide-react';
import type { EssOutlet } from './ess-shell';
import { api, deviceLabel, elapsedLabel, readBrowserLocation, type PunchView } from './ess-api';
import { coarseLocationNotice, type BrowserFix } from './ess-location';
import { StatusPill } from './ess-home';

export default function EssPunch() {
  const { dash, reload } = useOutletContext<EssOutlet>();
  const [tab, setTab] = useState<'in' | 'out'>('in');
  const [loc, setLoc] = useState<BrowserFix | null>(null);
  const [place, setPlace] = useState('');
  const [fallback, setFallback] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [punches, setPunches] = useState<PunchView[]>([]);
  const [tick, setTick] = useState(Date.now());

  const applyFix = async (got: BrowserFix) => {
    setLoc(got);
    if (!got.ok) {
      setPlace('');
      return got;
    }
    try {
      const r = await api<{ data: { address: string; fallback: boolean } }>(
        '/v1/crm/profile/ess/geocode',
        {
          query: { lat: got.lat, lng: got.lng },
        }
      );
      setPlace(r.data.address);
      setFallback(r.data.fallback);
    } catch {
      setPlace(`${got.lat.toFixed(6)}, ${got.lng.toFixed(6)}`);
      setFallback(true);
    }
    return got;
  };

  const locate = async () => {
    setLoc(null);
    setPlace('');
    const got = await readBrowserLocation();
    return applyFix(got);
  };

  useEffect(() => {
    locate();
  }, []);
  useEffect(() => {
    if (dash?.session.checked_in && !dash.session.checked_out) setTab('out');
  }, [dash?.session.checked_in, dash?.session.checked_out]);
  useEffect(() => {
    if (!dash?.session.open || !dash.session.check_in_at) return;
    const t = window.setInterval(() => setTick(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [dash?.session.open, dash?.session.check_in_at]);

  const punch = async () => {
    setErr('');
    setMsg('');
    setBusy(true);
    try {
      const got = await applyFix(await readBrowserLocation());
      const usable = Boolean(got?.ok);
      const rough = Boolean(got && !got.ok && got.unusable && got.lat != null && got.lng != null);
      const r = await api<{ data: { punches: PunchView[]; session: { open: boolean } } }>(
        '/v1/crm/profile/ess/punch',
        {
          method: 'POST',
          body: {
            type: tab,
            lat: usable || rough ? got!.lat : null,
            lng: usable || rough ? got!.lng : null,
            accuracy: got && 'accuracy' in got ? (got.accuracy ?? null) : null,
            device_label: deviceLabel(),
          },
        }
      );
      setPunches(r.data.punches);
      setMsg(tab === 'in' ? 'Punch in recorded.' : 'Punch out recorded.');
      setTab(r.data.session.open ? 'out' : 'in');
      reload();
    } catch (e: any) {
      setErr(e.message || 'Punch could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  const coarseNotice =
    loc && !loc.ok && loc.unusable
      ? coarseLocationNotice({
          exactLocationAsked: true,
          accuracy: loc.accuracy,
        })
      : null;
  const today = dash?.today
    ? new Date(dash.today + 'T00:00:00').toLocaleDateString('en-IN', {
        weekday: 'long',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '';

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-lg font-extrabold text-[#1E3A8A]">Attendance</h1>
          <p className="text-xs text-slate-500">{today}</p>
        </div>
        <div className="flex items-center gap-2">
          {dash?.session.open && dash.session.check_in_at && (
            <span className="inline-flex whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800 tabular-nums">
              {elapsedLabel(dash.session.check_in_at, tick)}
            </span>
          )}
          <button
            type="button"
            aria-label="Refresh location"
            onClick={() => locate()}
            className="p-2 text-[#1E3A8A]"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>
      {dash && <StatusPill session={dash.session} />}
      <div className="flex gap-2">
        {(['in', 'out'] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`px-4 py-1.5 rounded-full text-sm font-semibold ${tab === k ? 'bg-[#1E3A8A] text-white' : 'text-slate-500'}`}
          >
            {k === 'in' ? 'Check in' : 'Check out'}
          </button>
        ))}
      </div>
      <div className="flex flex-col items-center py-2">
        <button
          type="button"
          disabled={busy || !dash?.tables.punches}
          onClick={punch}
          className="w-40 h-40 rounded-full bg-[#1E3A8A] text-white shadow-lg flex items-center justify-center disabled:opacity-50"
          aria-label={tab === 'in' ? 'Check in' : 'Check out'}
        >
          {busy ? (
            <Loader2 className="w-16 h-16 animate-spin" />
          ) : (
            <Fingerprint className="w-16 h-16" />
          )}
        </button>
        <p className="mt-3 text-sm font-semibold text-slate-700">
          {busy
            ? 'Saving attendance…'
            : tab === 'in'
              ? 'Tap to check in'
              : 'Tap to check out'}
        </p>
        {msg && (
          <p className="mt-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-full px-3 py-1">
            {msg}
          </p>
        )}
        {err && (
          <p className="mt-2 text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-200 rounded-full px-3 py-1 text-center">
            {err}
          </p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Mini label="Check in" value={dash?.session.check_in_time || 'Not punched'} tone="green" />
        <Mini label="Check out" value={dash?.session.check_out_time || 'Pending'} tone="amber" />
      </div>
      <section className="bg-white rounded-2xl border border-slate-200 p-4 text-sm">
        <div className="flex items-center gap-2 font-semibold text-[#1E3A8A]">
          <MapPin className="w-4 h-4" />
          {loc == null && 'Checking location…'}
          {loc && !loc.ok && !loc.unusable && 'Location not available'}
          {coarseNotice && coarseNotice.tone === 'ok' && (
            <span className="inline-flex items-center gap-1 text-emerald-700">
              <Check className="w-4 h-4" /> {coarseNotice.title}
            </span>
          )}
          {coarseNotice && coarseNotice.tone !== 'ok' && coarseNotice.title}
          {loc?.ok && (
            <span className="inline-flex items-center gap-1 text-emerald-700">
              <Check className="w-4 h-4" /> Exact location captured
            </span>
          )}
        </div>
        {loc == null && (
          <p className="text-xs text-slate-500 mt-1">
            Location is saved when it is available. You can punch even if it is not.
          </p>
        )}
        {loc && !loc.ok && !loc.unusable && (
          <p className="text-xs text-rose-700 mt-1">{loc.message}</p>
        )}
        {coarseNotice && (
          <p
            className={`text-xs mt-1 ${
              coarseNotice.tone === 'error'
                ? 'text-rose-700'
                : coarseNotice.tone === 'ok'
                  ? 'text-emerald-800'
                  : 'text-slate-600'
            }`}
          >
            {coarseNotice.detail}
          </p>
        )}
        {loc?.ok && (
          <div className="mt-2 text-xs text-slate-600 space-y-0.5">
            <p>Latitude {loc.lat.toFixed(6)}</p>
            <p>Longitude {loc.lng.toFixed(6)}</p>
            {loc.accuracy != null && <p>Accuracy {Math.round(loc.accuracy)} m</p>}
            <p>{place || 'Looking up the address…'}</p>
            {fallback && place && (
              <p className="text-slate-400">
                Address lookup is off or did not answer, so coordinates are shown.
              </p>
            )}
          </div>
        )}
        {loc && !loc.ok && !loc.unusable && (
          <p className="mt-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-full px-3 py-1">
            You can punch from anywhere. Attendance is saved even if location is off.
          </p>
        )}
        {coarseNotice && (
          <p className="mt-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-full px-3 py-1">
            You can punch from anywhere. The city-level guess will not be saved as your location.
          </p>
        )}
      </section>
      {!!punches.length && (
        <ul className="text-xs text-slate-600 space-y-1">
          {punches.map((p) => (
            <li key={p.type}>
              {p.type === 'in' ? 'In' : 'Out'} {p.time}
              {p.late_minutes ? ` · ${p.late_minutes} min late` : ''}
              {p.early_minutes ? ` · ${p.early_minutes} min early` : ''}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Mini({ label, value, tone }: { label: string; value: string; tone: 'green' | 'amber' }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl px-3 py-2">
      <p
        className={`text-[11px] font-semibold ${tone === 'green' ? 'text-emerald-700' : 'text-amber-700'}`}
      >
        {label}
      </p>
      <p className="text-sm font-bold">{value}</p>
    </div>
  );
}
