/** Day-by-day attendance history for the signed-in employee. */
import { useEffect, useState } from 'react';
import { History } from 'lucide-react';
import { api, CalendarDay, ddmmyyyy, MonthSummary, monthLabel, time12, todayIST } from './hrms-api';
import { Card, MonthPicker, Notice, PageHeader, StatusBadge } from './hrms-ui';

export default function EmployeeHistoryPage() {
  const [month, setMonth] = useState(todayIST().slice(0, 7));
  const [days, setDays] = useState<CalendarDay[]>([]);
  const [summary, setSummary] = useState<MonthSummary | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    api<{ data: { days: CalendarDay[]; summary: MonthSummary } }>('/v1/crm/profile/me/attendance', {
      query: { month },
    })
      .then((r) => {
        setDays([...r.data.days].reverse().filter((d) => d.status !== 'upcoming'));
        setSummary(r.data.summary);
        setErr('');
      })
      .catch((e) => setErr(e.message));
  }, [month]);
  return (
    <div className="space-y-4">
      <PageHeader
        icon={<History className="w-5 h-5" />}
        title="History"
        subtitle={
          summary ? `${monthLabel(month)} · ${summary.hours ?? 0} hours` : monthLabel(month)
        }
        actions={<MonthPicker value={month} onChange={setMonth} />}
      />
      {err && <Notice tone="rose">{err}</Notice>}
      <Card pad={false}>
        <ul className="divide-y divide-[#F3F1EC]">
          {days.map((d) => (
            <li key={d.date} className="px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[#1B365D]">
                  {ddmmyyyy(d.date)}
                  <span className="font-medium text-slate-400"> · {d.weekday.slice(0, 3)}</span>
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {d.check_in ? `${time12(d.check_in)} – ${time12(d.check_out)}` : 'No punch'}
                  {d.late_minutes ? ` · ${d.late_minutes} min late` : ''}
                  {d.holiday ? ` · ${d.holiday}` : ''}
                </p>
              </div>
              <StatusBadge status={d.status} />
            </li>
          ))}
          {!days.length && (
            <li className="px-4 py-8 text-center text-xs text-slate-400">
              Nothing in this month yet.
            </li>
          )}
        </ul>
      </Card>
    </div>
  );
}
