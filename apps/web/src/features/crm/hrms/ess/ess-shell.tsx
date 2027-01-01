/**
 * Employee workspace shell. Mobile: bottom tabs (Home, Attendance, History, Profile)
 * and a drawer for the rest. Desktop: the same links in a top bar.
 */
import { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarDays,
  CalendarRange,
  Clock3,
  FileText,
  Fingerprint,
  History,
  Home,
  Menu,
  Plane,
  UserRound,
  X,
} from 'lucide-react';
import { api, type DashboardData } from './ess-api';

const linkCls = ({ isActive }: { isActive: boolean }) =>
  `flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] font-semibold ${
    isActive ? 'text-[#1E3A8A]' : 'text-slate-500'
  }`;

export interface EssOutlet {
  dash: DashboardData | null;
  reload: () => void;
}

export default function EssShell() {
  const [open, setOpen] = useState(false);
  const [dash, setDash] = useState<DashboardData | null>(null);
  const [err, setErr] = useState('');
  const navigate = useNavigate();
  const load = useCallback(() => {
    api<{ data: DashboardData }>('/v1/crm/profile/ess/dashboard')
      .then((r) => {
        setDash(r.data);
        setErr('');
      })
      .catch((e) => setErr(e.message || 'Could not load your workspace.'));
  }, []);
  useEffect(load, [load]);

  const go = (to: string) => {
    setOpen(false);
    navigate(to);
  };
  const drawer = [
    ['/crm/me', 'Home', Home],
    ['/crm/me/attendance', 'Attendance', Fingerprint],
    ['/crm/me/history', 'Attendance History', History],
    ['/crm/me/leave', 'Leave', Plane],
    ['/crm/me/documents', 'Documents', FileText],
    ['/crm/me/holidays', 'Holidays', CalendarDays],
    ['/crm/me/shift', 'Shift', Clock3],
    ['/crm/me/notifications', 'Notifications', Bell],
    ['/crm/me/profile', 'Profile', UserRound],
    ['/crm/profile', 'Full ID card', UserRound],
  ] as const;

  return (
    <div className="-mx-4 -mt-4 sm:-mx-6 sm:-mt-6 lg:-mx-8 lg:-mt-8 min-h-[calc(100dvh-7.5rem)] bg-[#F8FAFC] text-slate-800 pb-20 md:pb-8">
      <div className="sticky -top-4 sm:-top-6 lg:-top-8 z-20 bg-white border-b border-slate-200 shadow-2xs">
        <div className="flex items-center gap-3 px-4 py-3">
          <button
            type="button"
            className="md:hidden p-1.5 rounded-lg text-[#1E3A8A]"
            aria-label="Open menu"
            onClick={() => setOpen(true)}
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold text-slate-500 leading-none">
              Employee workspace
            </p>
            <p className="text-sm font-extrabold text-[#1E3A8A] truncate">
              {dash?.profile.name || '…'}
            </p>
          </div>
          <button
            type="button"
            className="relative p-2 rounded-full text-[#1E3A8A] hover:bg-slate-100"
            aria-label="Notifications"
            onClick={() => navigate('/crm/me/notifications')}
          >
            <Bell className="w-5 h-5" />
            {!!dash?.unread_notifications && (
              <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold leading-4 text-center">
                {dash.unread_notifications > 9 ? '9+' : dash.unread_notifications}
              </span>
            )}
          </button>
        </div>
        <nav className="hidden md:flex flex-wrap items-center gap-1.5 px-4 py-2 bg-slate-50/70 border-t border-slate-100">
          {drawer.slice(0, 9).map(([to, label]) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/crm/me'}
              className={({ isActive }) =>
                `whitespace-nowrap px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                  isActive
                    ? 'bg-[#1E3A8A] text-white border-[#1E3A8A] shadow-2xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 hover:text-[#1E3A8A]'
                }`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
      </div>
      {err && (
        <p className="mx-4 mt-3 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-full px-3 py-1.5">
          {err}
        </p>
      )}
      <div className="px-4 py-4 max-w-3xl mx-auto">
        <Outlet context={{ dash, reload: load } satisfies EssOutlet} />
      </div>
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-20 bg-white border-t border-slate-200 pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-4">
          <NavLink to="/crm/me" end className={linkCls}>
            <Home className="w-5 h-5" />
            Home
          </NavLink>
          <NavLink to="/crm/me/attendance" className={linkCls}>
            <Fingerprint className="w-5 h-5" />
            Attendance
          </NavLink>
          <NavLink to="/crm/me/history" className={linkCls}>
            <CalendarRange className="w-5 h-5" />
            History
          </NavLink>
          <NavLink to="/crm/me/profile" className={linkCls}>
            <UserRound className="w-5 h-5" />
            Profile
          </NavLink>
        </div>
      </nav>
      {open && (
        <div className="md:hidden fixed inset-0 z-40">
          <button
            className="absolute inset-0 bg-slate-900/40"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-[78%] max-w-xs bg-white shadow-xl flex flex-col">
            <div className="px-4 py-4 border-b border-slate-100 flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-[#1E3A8A] text-white flex items-center justify-center font-bold">
                {(dash?.profile.name || '?').charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] text-slate-500">ETaxwala HR</p>
                <p className="font-extrabold text-[#1E3A8A] truncate">{dash?.profile.name}</p>
                <p className="text-xs text-slate-500 truncate">
                  {dash?.profile.designation || 'Staff'}
                </p>
              </div>
              <button type="button" aria-label="Close" onClick={() => setOpen(false)}>
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-2">
              {drawer.map(([to, label, Icon]) => (
                <button
                  key={to + label}
                  type="button"
                  onClick={() => go(to)}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Icon className="w-4 h-4 text-[#1E3A8A]" />
                  {label}
                </button>
              ))}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
