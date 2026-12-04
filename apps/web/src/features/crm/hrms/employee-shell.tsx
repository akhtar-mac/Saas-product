/**
 * Employee HRMS chrome. On a phone: bottom tabs (Home, Attendance, History, Profile)
 * and a side drawer. From the md breakpoint up, the normal CRM sidebar is the navigation.
 */
import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  CalendarCheck2,
  CalendarDays,
  FileBadge,
  History,
  Home,
  Menu,
  Plane,
  UserRound,
  X,
} from 'lucide-react';
import { useBrand } from '@/lib/branding';

const TABS = [
  { to: '/crm/me', label: 'Home', icon: Home, end: true },
  { to: '/crm/me/attendance', label: 'Attendance', icon: CalendarCheck2, end: false },
  { to: '/crm/me/history', label: 'History', icon: History, end: false },
  { to: '/crm/profile', label: 'Profile', icon: UserRound, end: false },
];

const DRAWER = [
  ...TABS,
  { to: '/crm/profile?tab=leave', label: 'Leave', icon: Plane, end: false },
  { to: '/crm/me/documents', label: 'Documents', icon: FileBadge, end: false },
  { to: '/crm/profile?tab=holidays', label: 'Holidays', icon: CalendarDays, end: false },
];

export default function EmployeeShell() {
  const brand = useBrand();
  const [open, setOpen] = useState(false);
  return (
    <div>
      <div className="md:hidden flex items-center justify-between mb-3">
        <button
          type="button"
          aria-label="Open menu"
          onClick={() => setOpen(true)}
          className="w-9 h-9 rounded-xl border border-[#E6E3DC] bg-white text-[#1B365D] flex items-center justify-center"
        >
          <Menu className="w-4 h-4" />
        </button>
        <p className="text-sm font-extrabold text-[#1B365D] truncate px-2">{brand.companyName}</p>
        <span className="w-9" />
      </div>

      {open && (
        <div className="md:hidden fixed inset-0 z-50">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-[#1B365D]/30"
            onClick={() => setOpen(false)}
          />
          <aside className="relative h-full w-72 max-w-[82%] bg-[#FFFDF9] border-r border-[#E6E3DC] shadow-xl p-4 flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  My HR
                </p>
                <p className="text-sm font-extrabold text-[#1B365D]">{brand.companyName}</p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="space-y-1">
              {DRAWER.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold ${
                        isActive ? 'bg-[#1B365D] text-white' : 'text-slate-700 hover:bg-slate-100'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </NavLink>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      <div className="pb-20 md:pb-0">
        <Outlet />
      </div>

      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[#E6E3DC] bg-[#FFFDF9] grid grid-cols-4">
        {TABS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 py-2 text-[10px] font-bold ${
                  isActive ? 'text-[#1B365D]' : 'text-slate-400'
                }`
              }
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
