/** HR: today's GPS attendance, office geofence and punch CSV. */
import { useEffect, useRef, useState } from 'react';
import { Download, MapPin } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { api, download, todayIST } from './hrms-api';
import { Card, Empty, inputCls, labelCls, Notice, PageHeader, useToast } from './hrms-ui';

interface BoardRow {
  source: string;
  id: number;
  name: string;
  employee_code: string | null;
  department: string | null;
  shift: string | null;
  state: 'not_checked_in' | 'present' | 'checked_out';
  check_in: string | null;
  check_out: string | null;
  late_minutes: number | null;
  early_minutes: number | null;
  lat: number | null;
  lng: number | null;
  address: string | null;
  address_fallback: boolean | null;
  inside_geofence: boolean | null;
  distance_m: number | null;
}
interface Office {
  id: number;
  name: string;
  address: string | null;
  lat: number;
  lng: number;
  radius_m: number;
  is_active: boolean;
}
const pill = (state: BoardRow['state']) =>
  state === 'present'
    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
    : state === 'checked_out'
      ? 'bg-blue-50 text-blue-800 border-blue-200'
      : 'bg-rose-50 text-rose-800 border-rose-200';
const label = (state: BoardRow['state']) =>
  state === 'present' ? 'Present' : state === 'checked_out' ? 'Checked out' : 'Not checked in';

export default function HrLiveBoard() {
  const [date, setDate] = useState(todayIST());
  const [search, setSearch] = useState('');
  const [who, setWho] = useState('');
  const [data, setData] = useState<{
    rows: BoardRow[];
    offices: Office[];
    tables_ready: boolean;
    can_manage: boolean;
    policy: { require_location: boolean; enforce_geofence: boolean; ready: boolean };
  } | null>(null);
  const [office, setOffice] = useState({
    name: '',
    address: '',
    lat: '',
    lng: '',
    radius_m: '150',
  });
  const [assign, setAssign] = useState({ who: '', branch_id: '' });
  const toast = useToast();
  const mapRef = useRef<HTMLDivElement | null>(null);
  const load = () =>
    api<{ data: any }>('/v1/crm/hrms/attendance/board', { query: { date, search } }).then((r) =>
      setData(r.data)
    );
  useEffect(() => {
    load().catch((e) => toast.err(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, search]);
  const points = (data?.rows || []).filter((r) => r.lat != null && r.lng != null);
  const pointKey = points.map((p) => `${p.source}:${p.id}:${p.lat}`).join('|');
  useEffect(() => {
    if (!mapRef.current || !points.length) return;
    const map = L.map(mapRef.current).setView(
      [points[0].lat as number, points[0].lng as number],
      13
    );
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);
    const bounds: [number, number][] = [];
    points.forEach((p) => {
      const icon = L.divIcon({
        className: '',
        html: `<div style="background:#1E3A8A;color:#fff;border-radius:999px;width:26px;height:26px;line-height:26px;text-align:center;font-size:11px;font-weight:700;border:2px solid #fff">${p.name.charAt(0)}</div>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      });
      L.marker([p.lat as number, p.lng as number], { icon })
        .addTo(map)
        .bindPopup(`<b>${escapeHtml(p.name)}</b><br/>${escapeHtml(p.address || '')}`);
      bounds.push([p.lat as number, p.lng as number]);
    });
    if (bounds.length > 1) map.fitBounds(bounds, { padding: [24, 24] });
    return () => {
      map.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointKey]);
  const savePolicy = async (patch: { require_location: boolean; enforce_geofence: boolean }) => {
    try {
      await api('/v1/crm/hrms/attendance/settings', { method: 'PUT', body: patch });
      toast.ok('Punch rules saved');
      load();
    } catch (e: any) {
      toast.err(e.message);
    }
  };
  const addOffice = async () => {
    try {
      await api('/v1/crm/hrms/offices', {
        method: 'POST',
        body: {
          name: office.name,
          address: office.address || null,
          lat: office.lat === '' ? null : Number(office.lat),
          lng: office.lng === '' ? null : Number(office.lng),
          radius_m: Number(office.radius_m),
          is_active: true,
        },
      });
      setOffice({ name: '', address: '', lat: '', lng: '', radius_m: '150' });
      toast.ok('Office saved');
      load();
    } catch (e: any) {
      toast.err(e.message);
    }
  };
  const assignOffice = async () => {
    const [source, id] = assign.who.split(':');
    try {
      await api('/v1/crm/hrms/staff-branch', {
        method: 'PUT',
        body: {
          user_source: source,
          user_id: Number(id),
          branch_id: assign.branch_id ? Number(assign.branch_id) : null,
        },
      });
      toast.ok('Office assignment saved');
    } catch (e: any) {
      toast.err(e.message);
    }
  };
  return (
    <div className="space-y-4">
      <PageHeader
        icon={<MapPin className="w-5 h-5" />}
        title="Today's attendance"
        subtitle="GPS punches with address. People with no punch today show as not checked in."
        actions={
          <button
            type="button"
            className="btn-outline btn-sm inline-flex items-center gap-1"
            onClick={() =>
              download(
                '/v1/crm/hrms/attendance/punches/export',
                { month: date.slice(0, 7) },
                `attendance-punches-${date.slice(0, 7)}.csv`
              ).catch((e) => toast.err(e.message))
            }
          >
            <Download className="w-3.5 h-3.5" /> Punch CSV
          </button>
        }
      />
      {data && !data.tables_ready && (
        <Notice>
          GPS attendance is not switched on yet — run MIGRATION-HRMS-ATTENDANCE.sql, then restart
          the API.
        </Notice>
      )}
      <div className="flex flex-wrap gap-2">
        <input
          type="date"
          className={inputCls + ' max-w-[180px]'}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <input
          className={inputCls + ' max-w-xs'}
          placeholder="Search name or code"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className={inputCls + ' max-w-[220px]'}
          value={who}
          onChange={(e) => setWho(e.target.value)}
        >
          <option value="">All employees</option>
          {(data?.rows || []).map((r) => (
            <option key={`${r.source}:${r.id}`} value={`${r.source}:${r.id}`}>
              {r.name}
            </option>
          ))}
        </select>
      </div>
      {points.length ? (
        <div ref={mapRef} className="h-64 rounded-2xl border border-slate-200 overflow-hidden" />
      ) : (
        <Empty text={data?.tables_ready ? 'No GPS punches for this date.' : 'No data yet'} />
      )}
      <Card pad={false}>
        {!data?.rows.length ? (
          <Empty text="No data yet" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[10px] uppercase tracking-wider text-slate-400 border-b">
                  <th className="px-3 py-2">Staff</th>
                  <th className="px-2 py-2">Status</th>
                  <th className="px-2 py-2">In / Out</th>
                  <th className="px-2 py-2">Late / Early</th>
                  <th className="px-3 py-2">Address</th>
                </tr>
              </thead>
              <tbody>
                {data.rows
                  .filter((r) => !who || `${r.source}:${r.id}` === who)
                  .map((r) => (
                    <tr key={`${r.source}:${r.id}`} className="border-b border-slate-100 align-top">
                      <td className="px-3 py-2">
                        <div className="font-bold">{r.name}</div>
                        <div className="text-slate-400">
                          {r.employee_code || '—'} {r.department ? `· ${r.department}` : ''}
                        </div>
                      </td>
                      <td className="px-2 py-2">
                        <span
                          className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 font-semibold ${pill(r.state)}`}
                        >
                          {label(r.state)}
                        </span>
                      </td>
                      <td className="px-2 py-2 whitespace-nowrap">
                        {r.check_in || '—'}
                        <div className="text-slate-400">{r.check_out || ''}</div>
                      </td>
                      <td className="px-2 py-2 whitespace-nowrap">
                        {r.late_minutes ? `${r.late_minutes} late` : '—'}
                        <div className="text-slate-400">
                          {r.early_minutes ? `${r.early_minutes} early` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-2 max-w-[280px]">
                        {r.address || '—'}
                        {r.address_fallback && r.address ? (
                          <div className="text-slate-400">Coordinates</div>
                        ) : null}
                        {r.inside_geofence === false && (
                          <div className="text-amber-700">{r.distance_m} m outside the office</div>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {data?.can_manage && (
        <div className="grid lg:grid-cols-2 gap-3">
          <Card title="Punch rules">
            {!data.policy.ready && (
              <Notice>Settings table is not added yet. Location is required until it is.</Notice>
            )}
            <label className="flex items-center gap-2 text-xs font-semibold mb-2">
              <input
                type="checkbox"
                checked={data.policy.require_location}
                onChange={(e) => savePolicy({ ...data.policy, require_location: e.target.checked })}
              />
              Block punch if location is denied
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={data.policy.enforce_geofence}
                onChange={(e) => savePolicy({ ...data.policy, enforce_geofence: e.target.checked })}
              />
              Block punch outside the office radius
            </label>
          </Card>
          <Card title="Offices">
            <ul className="text-xs space-y-1 mb-3">
              {data.offices.length === 0 && <li className="text-slate-500">No offices yet</li>}
              {data.offices.map((o) => (
                <li key={o.id}>
                  <b>{o.name}</b> · {o.radius_m} m {o.is_active ? '' : '(off)'}
                </li>
              ))}
            </ul>
            <div className="grid grid-cols-2 gap-2">
              <label className="col-span-2">
                <span className={labelCls}>Name</span>
                <input
                  className={inputCls}
                  value={office.name}
                  onChange={(e) => setOffice({ ...office, name: e.target.value })}
                />
              </label>
              <label>
                <span className={labelCls}>Latitude</span>
                <input
                  className={inputCls}
                  value={office.lat}
                  onChange={(e) => setOffice({ ...office, lat: e.target.value })}
                />
              </label>
              <label>
                <span className={labelCls}>Longitude</span>
                <input
                  className={inputCls}
                  value={office.lng}
                  onChange={(e) => setOffice({ ...office, lng: e.target.value })}
                />
              </label>
              <label>
                <span className={labelCls}>Radius (m)</span>
                <input
                  className={inputCls}
                  value={office.radius_m}
                  onChange={(e) => setOffice({ ...office, radius_m: e.target.value })}
                />
              </label>
              <label className="flex items-end">
                <button type="button" className="btn-multicolor btn-sm" onClick={addOffice}>
                  Add office
                </button>
              </label>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <select
                className={inputCls + ' max-w-[220px]'}
                value={assign.who}
                onChange={(e) => setAssign({ ...assign, who: e.target.value })}
              >
                <option value="">Staff…</option>
                {data.rows.map((r) => (
                  <option key={`${r.source}:${r.id}`} value={`${r.source}:${r.id}`}>
                    {r.name}
                  </option>
                ))}
              </select>
              <select
                className={inputCls + ' max-w-[180px]'}
                value={assign.branch_id}
                onChange={(e) => setAssign({ ...assign, branch_id: e.target.value })}
              >
                <option value="">Any office</option>
                {data.offices.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn-outline btn-sm"
                disabled={!assign.who}
                onClick={assignOffice}
              >
                Assign
              </button>
            </div>
          </Card>
        </div>
      )}
      {toast.node}
    </div>
  );
}

function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] || c
  );
}
