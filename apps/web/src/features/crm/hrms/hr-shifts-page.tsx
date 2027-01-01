/** Shift definitions, branch geofences, and who they belong to. */
import { useEffect, useState } from 'react';
import { Clock3, MapPin } from 'lucide-react';
import { api, StaffProfile, time12 } from './hrms-api';
import { Card, inputCls, labelCls, Notice, PageHeader, useToast } from './hrms-ui';

interface Shift {
  id: number;
  name: string;
  start_time: string;
  end_time: string;
  grace_minutes: number;
}
interface Branch {
  id: number;
  name: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  radius_meters: number;
  geofence_mode: 'off' | 'flag' | 'block';
  office_networks?: string | null;
}

export default function HrShiftsPage() {
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [staff, setStaff] = useState<StaffProfile[]>([]);
  const [err, setErr] = useState('');
  const toast = useToast();
  const [shift, setShift] = useState({
    name: '',
    start_time: '09:30',
    end_time: '18:30',
    grace_minutes: 30,
  });
  const [branch, setBranch] = useState({
    name: '',
    address: '',
    latitude: '',
    longitude: '',
    radius_meters: 150,
    geofence_mode: 'flag' as Branch['geofence_mode'],
    office_networks: '',
  });
  const [policy, setPolicy] = useState({ require_location: false, allow_office_network: true });
  const [who, setWho] = useState('');
  const [shiftId, setShiftId] = useState('');
  const [branchId, setBranchId] = useState('');

  const load = () => {
    Promise.all([
      api<{ data: Shift[] }>('/v1/crm/hrms/shifts'),
      api<{ data: Branch[] }>('/v1/crm/hrms/branches'),
      api<{ data: StaffProfile[] }>('/v1/crm/hrms/employees'),
      api<{ data: { require_location: boolean; allow_office_network: boolean } }>(
        '/v1/crm/hrms/attendance/settings'
      ),
    ])
      .then(([s, b, p, settings]) => {
        setShifts(s.data);
        setBranches(b.data);
        setStaff(p.data);
        setPolicy(settings.data);
        setErr('');
      })
      .catch((e) => setErr(e.message));
  };
  useEffect(load, []);

  const addShift = async () => {
    try {
      await api('/v1/crm/hrms/shifts', { method: 'POST', body: shift });
      setShift({ name: '', start_time: '09:30', end_time: '18:30', grace_minutes: 30 });
      toast.ok('Shift saved');
      load();
    } catch (e: any) {
      toast.err(e.message);
    }
  };
  const addBranch = async () => {
    try {
      await api('/v1/crm/hrms/branches', {
        method: 'POST',
        body: {
          ...branch,
          latitude: branch.latitude === '' ? null : Number(branch.latitude),
          longitude: branch.longitude === '' ? null : Number(branch.longitude),
        },
      });
      setBranch({
        name: '',
        address: '',
        latitude: '',
        longitude: '',
        radius_meters: 150,
        geofence_mode: 'flag',
        office_networks: '',
      });
      toast.ok('Branch saved');
      load();
    } catch (e: any) {
      toast.err(e.message);
    }
  };
  const assign = async () => {
    const [source, id] = who.split(':');
    try {
      if (shiftId) {
        await api('/v1/crm/hrms/shifts/assign', {
          method: 'POST',
          body: { user_source: source, user_id: Number(id), shift_id: Number(shiftId) },
        });
      }
      if (branchId) {
        await api('/v1/crm/hrms/branches/assign', {
          method: 'POST',
          body: { user_source: source, user_id: Number(id), branch_id: Number(branchId) },
        });
      }
      toast.ok('Assignment saved');
    } catch (e: any) {
      toast.err(e.message);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        icon={<Clock3 className="w-5 h-5" />}
        title="Shifts & branches"
        subtitle="A shift has a start, an end and grace minutes. A branch can block or flag punches outside its radius."
      />
      {err && <Notice tone="rose">{err}</Notice>}
      <Card title="Punch rules" icon={<MapPin className="w-4 h-4" />}>
        <div className="flex flex-wrap gap-4 text-xs">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={policy.require_location}
              onChange={async (e) => {
                const next = { ...policy, require_location: e.target.checked };
                setPolicy(next);
                try {
                  await api('/v1/crm/hrms/attendance/settings', { method: 'PUT', body: next });
                  toast.ok('Punch rules saved');
                } catch (err: any) {
                  toast.err(err.message);
                }
              }}
            />
            Require a location unless the punch is on an office network
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={policy.allow_office_network}
              onChange={async (e) => {
                const next = { ...policy, allow_office_network: e.target.checked };
                setPolicy(next);
                try {
                  await api('/v1/crm/hrms/attendance/settings', { method: 'PUT', body: next });
                  toast.ok('Punch rules saved');
                } catch (err: any) {
                  toast.err(err.message);
                }
              }}
            />
            Accept a coarse punch from a saved office network
          </label>
        </div>
      </Card>
      <div className="grid lg:grid-cols-2 gap-4">
        <Card title="Shifts" icon={<Clock3 className="w-4 h-4" />}>
          <ul className="space-y-2 mb-4">
            {shifts.map((s) => (
              <li
                key={s.id}
                className="flex justify-between text-xs border border-[#EFECE6] rounded-xl px-3 py-2"
              >
                <span className="font-bold text-[#1B365D]">{s.name}</span>
                <span className="text-slate-500">
                  {time12(s.start_time)} – {time12(s.end_time)} · {s.grace_minutes} min grace
                </span>
              </li>
            ))}
            {!shifts.length && <li className="text-xs text-slate-400">No shifts yet.</li>}
          </ul>
          <div className="grid grid-cols-2 gap-2">
            <label className="col-span-2">
              <span className={labelCls}>Name</span>
              <input
                className={inputCls}
                value={shift.name}
                onChange={(e) => setShift({ ...shift, name: e.target.value })}
              />
            </label>
            <label>
              <span className={labelCls}>Start</span>
              <input
                className={inputCls}
                value={shift.start_time}
                onChange={(e) => setShift({ ...shift, start_time: e.target.value })}
              />
            </label>
            <label>
              <span className={labelCls}>End</span>
              <input
                className={inputCls}
                value={shift.end_time}
                onChange={(e) => setShift({ ...shift, end_time: e.target.value })}
              />
            </label>
            <label>
              <span className={labelCls}>Grace minutes</span>
              <input
                className={inputCls}
                type="number"
                min={0}
                max={120}
                value={shift.grace_minutes}
                onChange={(e) => setShift({ ...shift, grace_minutes: Number(e.target.value) })}
              />
            </label>
            <div className="flex items-end">
              <button className="btn-multicolor btn-sm w-full" onClick={addShift}>
                Add shift
              </button>
            </div>
          </div>
        </Card>

        <Card title="Branches" icon={<MapPin className="w-4 h-4" />}>
          <ul className="space-y-2 mb-4">
            {branches.map((b) => (
              <li key={b.id} className="text-xs border border-[#EFECE6] rounded-xl px-3 py-2">
                <div className="flex justify-between">
                  <span className="font-bold text-[#1B365D]">{b.name}</span>
                  <span className="capitalize text-slate-500">{b.geofence_mode}</span>
                </div>
                <p className="text-slate-500 mt-0.5">
                  {b.latitude ?? '—'}, {b.longitude ?? '—'} · {b.radius_meters} m
                  {b.office_networks ? ` · networks ${b.office_networks}` : ''}
                </p>
              </li>
            ))}
            {!branches.length && <li className="text-xs text-slate-400">No branches yet.</li>}
          </ul>
          <div className="grid grid-cols-2 gap-2">
            <label className="col-span-2">
              <span className={labelCls}>Name</span>
              <input
                className={inputCls}
                value={branch.name}
                onChange={(e) => setBranch({ ...branch, name: e.target.value })}
              />
            </label>
            <label className="col-span-2">
              <span className={labelCls}>Address</span>
              <input
                className={inputCls}
                value={branch.address}
                onChange={(e) => setBranch({ ...branch, address: e.target.value })}
              />
            </label>
            <label>
              <span className={labelCls}>Latitude</span>
              <input
                className={inputCls}
                value={branch.latitude}
                onChange={(e) => setBranch({ ...branch, latitude: e.target.value })}
              />
            </label>
            <label>
              <span className={labelCls}>Longitude</span>
              <input
                className={inputCls}
                value={branch.longitude}
                onChange={(e) => setBranch({ ...branch, longitude: e.target.value })}
              />
            </label>
            <label>
              <span className={labelCls}>Radius (m)</span>
              <input
                className={inputCls}
                type="number"
                value={branch.radius_meters}
                onChange={(e) => setBranch({ ...branch, radius_meters: Number(e.target.value) })}
              />
            </label>
            <label>
              <span className={labelCls}>Outside the fence</span>
              <select
                className={inputCls}
                value={branch.geofence_mode}
                onChange={(e) =>
                  setBranch({ ...branch, geofence_mode: e.target.value as Branch['geofence_mode'] })
                }
              >
                <option value="off">Off</option>
                <option value="flag">Flag the punch</option>
                <option value="block">Block the punch</option>
              </select>
            </label>
            <label className="col-span-2">
              <span className={labelCls}>Office network IPs</span>
              <input
                className={inputCls}
                placeholder="203.0.113.10, 203.0.113.11"
                value={branch.office_networks}
                onChange={(e) => setBranch({ ...branch, office_networks: e.target.value })}
              />
            </label>
            <div className="col-span-2">
              <button className="btn-multicolor btn-sm" onClick={addBranch}>
                Add branch
              </button>
            </div>
          </div>
        </Card>
      </div>

      <Card title="Assign to an employee">
        <div className="grid md:grid-cols-4 gap-2 items-end">
          <label className="md:col-span-2">
            <span className={labelCls}>Employee</span>
            <select className={inputCls} value={who} onChange={(e) => setWho(e.target.value)}>
              <option value="">Select</option>
              {staff.map((s) => (
                <option key={`${s.source}:${s.id}`} value={`${s.source}:${s.id}`}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className={labelCls}>Shift</span>
            <select
              className={inputCls}
              value={shiftId}
              onChange={(e) => setShiftId(e.target.value)}
            >
              <option value="">No change</option>
              {shifts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className={labelCls}>Branch</span>
            <select
              className={inputCls}
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
            >
              <option value="">No change</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <div className="md:col-span-4">
            <button className="btn-multicolor btn-sm" disabled={!who} onClick={assign}>
              Save assignment
            </button>
          </div>
        </div>
      </Card>
      {toast.node}
    </div>
  );
}
