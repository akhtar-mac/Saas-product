/** Who is in, out, late or on leave today. */
import { useEffect, useState } from 'react';
import { api, ddmmyyyy, time12, todayIST } from './hrms-api';
import { Card, Empty, Notice } from './hrms-ui';

interface Row {
  source: string;
  id: number;
  name: string;
  department: string | null;
  employee_code: string | null;
  bucket: string;
  still_in: boolean;
  check_in: string | null;
  check_out: string | null;
  late_minutes: number | null;
  early_leave_minutes: number | null;
  address: string | null;
  branch: string | null;
  leave_type: string | null;
}

const LABEL: Record<string, string> = {
  in: 'In',
  out: 'Out',
  late: 'Late',
  leave: 'On leave',
  absent: 'Absent',
  holiday: 'Holiday',
  off: 'Week off',
  unmarked: 'Not in',
};

export default function HrTodayBoard() {
  const [date, setDate] = useState(todayIST());
  const [rows, setRows] = useState<Row[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [filter, setFilter] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => {
    api<{ data: { rows: Row[]; counts: Record<string, number> } }>('/v1/crm/hrms/today', {
      query: { date },
    })
      .then((r) => {
        setRows(r.data.rows);
        setCounts(r.data.counts);
        setErr('');
      })
      .catch((e) => setErr(e.message));
  }, [date]);
  const shown = filter ? rows.filter((r) => r.bucket === filter) : rows;
  return (
    <div className="space-y-3">
      {err && <Notice tone="rose">{err}</Notice>}
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="date"
          className="px-3 py-1.5 text-xs border border-[#E6E3DC] rounded-lg bg-white"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        {['', 'in', 'out', 'late', 'leave'].map((k) => (
          <button
            key={k || 'all'}
            className={`etx-filter-pill py-1 px-3 text-[11.5px] ${filter === k ? 'is-selected' : ''}`}
            onClick={() => setFilter(k)}
          >
            {k ? `${LABEL[k]} ${counts[k] ?? 0}` : `All ${rows.length}`}
          </button>
        ))}
      </div>
      <Card pad={false} title={`Today board · ${ddmmyyyy(date)}`}>
        {!shown.length ? (
          <Empty text="No one in this list." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[10.5px] uppercase tracking-wider text-slate-400 border-b border-[#EFECE6]">
                  <th className="px-4 py-2">Name</th>
                  <th className="px-2 py-2">State</th>
                  <th className="px-2 py-2">In</th>
                  <th className="px-2 py-2">Out</th>
                  <th className="px-2 py-2">Branch</th>
                  <th className="px-4 py-2">Where</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={`${r.source}:${r.id}`} className="border-b border-[#F3F1EC]">
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-slate-800">{r.name}</div>
                      <div className="text-[10.5px] text-slate-400">
                        {r.employee_code || r.department || ''}
                      </div>
                    </td>
                    <td className="px-2 py-2.5 font-semibold text-[#1B365D]">
                      {LABEL[r.bucket] || r.bucket}
                      {r.still_in && r.bucket === 'late' ? ' · still in' : ''}
                      {r.late_minutes ? ` · ${r.late_minutes}m` : ''}
                      {r.early_leave_minutes ? ` · left ${r.early_leave_minutes}m early` : ''}
                      {r.leave_type ? ` · ${r.leave_type}` : ''}
                    </td>
                    <td className="px-2 py-2.5">{time12(r.check_in)}</td>
                    <td className="px-2 py-2.5">{time12(r.check_out)}</td>
                    <td className="px-2 py-2.5 text-slate-500">{r.branch || '—'}</td>
                    <td className="px-4 py-2.5 text-slate-500 max-w-[240px]">{r.address || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
