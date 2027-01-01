import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Clock, PhoneCall, UserCheck, CheckCircle2, FileSpreadsheet } from 'lucide-react';
import { useAuthStore } from '@/store/auth-store';
import { API_BASE_URL } from '@/lib/api-base';

interface Appointment {
  id: number;
  name: string;
  email: string | null;
  mobile: string | null;
  city: string | null;
  message: string | null;
  ap_date: string | null;
  ap_time: string | null;
  ap_mode: string | null;
  is_complete: number;
  payment_status: number;
  amount: number | null;
  conduct_by: string | null;
  date: string;
}

const inr = (n?: number | null) =>
  '₹' + (Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

const todayStr = () => new Date().toISOString().slice(0, 10);

export default function ConsultationDashboard() {
  const staffToken = useAuthStore((s) => s.staffToken);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const headers: Record<string, string> = staffToken
      ? { Authorization: `Bearer ${staffToken}` }
      : {};
    fetch(`${API_BASE_URL}/v1/crm/consultations?limit=100`, { headers })
      .then((r) => r.json())
      .then((d) => {
        if (d?.success && Array.isArray(d.data)) setAppointments(d.data);
        else setError(true);
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [staffToken]);

  const today = todayStr();
  const upcoming = appointments.filter(
    (a) => !a.is_complete && (!a.ap_date || String(a.ap_date).slice(0, 10) >= today)
  );
  const todayCount = upcoming.filter((a) => String(a.ap_date || '').slice(0, 10) === today).length;
  const completed = appointments.filter((a) => Number(a.is_complete) === 1);
  const pipelineValue = appointments
    .filter((a) => Number(a.payment_status) !== 1)
    .reduce((sum, a) => sum + (Number(a.amount) || 0), 0);

  const kpis = [
    {
      title: 'Appointments Today',
      value: `${todayCount}`,
      sub: `${upcoming.length} upcoming total`,
      icon: Calendar,
      color: '#003A66',
      bg: 'rgba(0,58,102,0.08)',
    },
    {
      title: 'Upcoming Sessions',
      value: `${upcoming.length}`,
      sub: 'Scheduled advisory calls',
      icon: Clock,
      color: '#059669',
      bg: 'rgba(5,150,105,0.08)',
    },
    {
      title: 'Completed',
      value: `${completed.length}`,
      sub: 'Sessions marked done',
      icon: UserCheck,
      color: '#7C3AED',
      bg: 'rgba(124,58,237,0.08)',
    },
    {
      title: 'Pipeline Value',
      value: inr(pipelineValue),
      sub: 'Unpaid consultation amounts',
      icon: CheckCircle2,
      color: '#D97706',
      bg: 'rgba(217,119,6,0.08)',
    },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-display font-bold text-brand-navy">
              Consultation & Client Appointment Desk
            </h1>
            <span className="badge badge-gold">Advisory Hub</span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Manage booked business consultations, advisory video calls, and convert advisory clients
            into services.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link to="/crm/quotations" className="btn btn-gold btn-sm">
            <FileSpreadsheet className="w-3.5 h-3.5" /> Quotations
          </Link>
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold px-4 py-3 rounded-xl">
          Could not load appointments. Please retry after some time.
        </div>
      )}

      {/* KPI Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.title}
              className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">{kpi.title}</span>
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center"
                  style={{ background: kpi.bg }}
                >
                  <Icon className="w-4 h-4" style={{ color: kpi.color }} />
                </div>
              </div>
              <div className="mt-3">
                <p className="font-display font-bold text-2xl text-slate-800">
                  {loading ? '…' : kpi.value}
                </p>
                <p className="text-xs text-slate-400 mt-1">{kpi.sub}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Scheduled Appointments Table */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display font-bold text-base text-slate-800">
              Upcoming Advisory Appointments
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Booked consultations from the appointments module
            </p>
          </div>
          <span className="badge badge-navy">Appointments</span>
        </div>

        <div className="overflow-x-auto">
          <table className="table-crm">
            <thead>
              <tr>
                <th>Client Name / Phone</th>
                <th>Topic / Message</th>
                <th>Schedule</th>
                <th>Mode</th>
                <th>Status</th>
                <th className="text-right">Contact</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={6} className="text-center text-xs text-slate-400 py-8">
                    Loading…
                  </td>
                </tr>
              )}
              {!loading && upcoming.length === 0 && (
                <tr>
                  <td colSpan={6} className="text-center text-xs text-slate-400 py-8">
                    No upcoming appointments.
                  </td>
                </tr>
              )}
              {upcoming.map((a) => (
                <tr key={a.id}>
                  <td>
                    <p className="font-bold text-slate-800 text-xs">{a.name}</p>
                    <p className="text-[10px] font-mono text-brand-navy font-bold">
                      {a.mobile || '—'}
                    </p>
                  </td>
                  <td className="text-xs text-slate-700 font-medium max-w-[220px] truncate">
                    {a.message || a.city || '—'}
                  </td>
                  <td className="text-xs text-slate-600 font-semibold">
                    {a.ap_date ? String(a.ap_date).slice(0, 10) : '—'}
                    {a.ap_time ? ` · ${a.ap_time}` : ''}
                  </td>
                  <td>
                    <span className="badge badge-navy text-[10px]">{a.ap_mode || '—'}</span>
                  </td>
                  <td>
                    <span
                      className={`badge text-[10px] ${
                        Number(a.payment_status) === 1 ? 'badge-green' : 'badge-gold'
                      }`}
                    >
                      {Number(a.is_complete) === 1
                        ? 'Completed'
                        : Number(a.payment_status) === 1
                          ? 'Paid'
                          : 'Scheduled'}
                    </span>
                  </td>
                  <td className="text-right">
                    {a.mobile && (
                      <a
                        href={`tel:${a.mobile}`}
                        className="btn btn-primary btn-sm inline-flex items-center gap-1"
                      >
                        <PhoneCall className="w-3.5 h-3.5" /> Call
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
