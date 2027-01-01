import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock3, Fingerprint, LayoutGrid, ArrowUpRight } from 'lucide-react';
import { API_BASE_URL } from '@/lib/api-base';
import { useAuthStore } from '@/store/auth-store';

interface EssSummary {
  session?: {
    state?: string;
    open?: boolean;
    check_in_label?: string;
    check_out_label?: string;
  };
  shift?: {
    label?: string | null;
    start?: string | null;
    end?: string | null;
  };
  unread_notifications?: number;
}

export function EmployeeWorkspaceBar() {
  const { staffToken } = useAuthStore();
  const [ess, setEss] = useState<EssSummary | null>(null);

  useEffect(() => {
    if (!staffToken || staffToken === 'demo-staff-token') return;
    fetch(`${API_BASE_URL}/v1/crm/profile/ess/dashboard`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.success && j.data) setEss(j.data);
      })
      .catch(() => {});
  }, [staffToken]);

  const checkedIn = ess?.session?.open || ess?.session?.state === 'checked_out';
  const statusText = !ess?.session
    ? 'Attendance status unavailable'
    : ess.session.open
      ? `Checked In (${ess.session.check_in_label || 'Active'})`
      : ess.session.state === 'checked_out'
        ? `Checked Out (${ess.session.check_out_label || 'Completed'})`
        : 'Not Punched In Today';

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-[#FAF9F5] border border-[#EAE6DD] text-xs">
      <div className="flex flex-wrap items-center gap-3">
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-semibold border ${
            ess?.session?.open
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : checkedIn
                ? 'bg-sky-50 text-sky-700 border-sky-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              ess?.session?.open
                ? 'bg-emerald-500 animate-pulse'
                : checkedIn
                  ? 'bg-sky-500'
                  : 'bg-amber-500'
            }`}
          />
          {statusText}
        </span>

        {ess?.shift?.start && ess?.shift?.end && (
          <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
            <Clock3 className="w-3.5 h-3.5 text-slate-400" />
            Shift: {ess.shift.start} – {ess.shift.end}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2">
        <Link
          to="/crm/me/attendance"
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#1E3A8A] text-white font-semibold hover:bg-[#1B365D] transition-colors"
        >
          <Fingerprint className="w-3.5 h-3.5" />
          {ess?.session?.open ? 'Punch Card' : 'Check In'}
        </Link>
        <Link
          to="/crm/me"
          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 transition-colors"
        >
          <LayoutGrid className="w-3.5 h-3.5 text-[#1E3A8A]" />
          My Workspace
          <ArrowUpRight className="w-3 h-3 text-slate-400" />
        </Link>
      </div>
    </div>
  );
}
