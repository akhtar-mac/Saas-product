import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CalendarDays, Clock3, FileText, Plane } from 'lucide-react';
import { api, ddmmyyyy, fmtIST, LEAVE_LABEL, type LeaveRequest } from '../hrms-api';
import {
  INSUFFICIENT_LEAVE_BALANCE,
  openProtectedFile,
  uploadDocument,
  type LeaveBalance,
} from './ess-api';

function Banner({ tone, children }: { tone: 'red' | 'green' | 'amber'; children: string }) {
  const cls =
    tone === 'red'
      ? 'bg-rose-50 text-rose-800 border-rose-200'
      : tone === 'green'
        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
        : 'bg-amber-50 text-amber-800 border-amber-200';
  return (
    <p className={`text-xs font-semibold border rounded-full px-3 py-1.5 ${cls}`}>{children}</p>
  );
}

function Pill({
  children,
  tone,
}: {
  children: string;
  tone: 'green' | 'amber' | 'red' | 'slate' | 'blue';
}) {
  const cls = {
    green: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    amber: 'bg-amber-50 text-amber-800 border-amber-200',
    red: 'bg-rose-50 text-rose-800 border-rose-200',
    slate: 'bg-slate-50 text-slate-600 border-slate-200',
    blue: 'bg-blue-50 text-blue-800 border-blue-200',
  }[tone];
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold ${cls}`}
    >
      {children}
    </span>
  );
}

export function EssLeave() {
  const [pack, setPack] = useState<{
    requests: LeaveRequest[];
    balances: LeaveBalance[];
    quotas_ready: boolean;
    leave_types: { key: string; label: string }[];
    tables_ready: boolean;
    year: number;
  } | null>(null);
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    leave_type: 'CL',
    from_date: '',
    to_date: '',
    is_half_day: false,
    half_day_slot: 'first_half',
    reason: '',
  });
  const [preview, setPreview] = useState<{
    ok: boolean;
    days: number;
    message: string | null;
  } | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () =>
    api<{ data: NonNullable<typeof pack> }>('/v1/crm/profile/ess/leaves').then((r) =>
      setPack(r.data)
    );
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    if (!open || !form.from_date || !form.to_date) {
      setPreview(null);
      return;
    }
    const t = window.setTimeout(() => {
      api<{ data: { ok: boolean; days: number; message: string | null } }>(
        '/v1/crm/profile/ess/leave-preview',
        {
          method: 'POST',
          body: {
            ...form,
            to_date: form.is_half_day ? form.from_date : form.to_date,
            half_day_slot: form.is_half_day ? form.half_day_slot : null,
            reason: form.reason.trim().length >= 3 ? form.reason : 'preview reason',
          },
        }
      )
        .then((r) => setPreview(r.data))
        .catch((e) => setPreview({ ok: false, days: 0, message: e.message }));
    }, 300);
    return () => window.clearTimeout(t);
  }, [open, form]);
  const submit = async () => {
    setBusy(true);
    setErr('');
    try {
      await api('/v1/crm/profile/me/leaves', {
        method: 'POST',
        body: {
          ...form,
          to_date: form.is_half_day ? form.from_date : form.to_date,
          half_day_slot: form.is_half_day ? form.half_day_slot : null,
        },
      });
      setOpen(false);
      setForm({ ...form, reason: '' });
      await load();
    } catch (e: any) {
      setErr(e.message || INSUFFICIENT_LEAVE_BALANCE);
    } finally {
      setBusy(false);
    }
  };
  const rows = (pack?.requests || []).filter((r) => filter === 'all' || r.status === filter);
  const counts = {
    all: pack?.requests.length || 0,
    pending: pack?.requests.filter((r) => r.status === 'pending').length || 0,
    approved: pack?.requests.filter((r) => r.status === 'approved').length || 0,
    rejected: pack?.requests.filter((r) => r.status === 'rejected').length || 0,
  };
  const selected = pack?.balances.find((b) => b.key === form.leave_type);
  return (
    <div className="space-y-4">
      <h1 className="text-lg font-extrabold text-[#1E3A8A]">Leave</h1>
      {pack && !pack.tables_ready && (
        <Banner tone="amber">Leave requests are not switched on yet.</Banner>
      )}
      <section className="bg-white rounded-2xl border border-slate-200 p-4">
        <p className="text-xs font-semibold text-slate-500 mb-2">
          Available balance · {pack?.year}
        </p>
        {!pack?.quotas_ready ? (
          <p className="text-sm text-slate-500">No data yet</p>
        ) : (
          <ul className="space-y-1.5">
            {pack.balances
              .filter((b) => b.configured)
              .map((b) => (
                <li key={b.key} className="flex justify-between text-sm">
                  <span>{b.label}</span>
                  <span
                    className={`font-bold tabular-nums ${b.available != null && b.available < 0 ? 'text-rose-700' : ''}`}
                  >
                    {b.unlimited ? 'No limit' : `${b.available} / ${b.allocated}`}
                  </span>
                </li>
              ))}
            {!pack.balances.some((b) => b.configured) && (
              <li className="text-sm text-slate-500">No data yet</li>
            )}
          </ul>
        )}
        <p className="text-xs text-rose-700 mt-2 font-semibold">Pending leaves: {counts.pending}</p>
      </section>
      <div className="flex gap-1.5 overflow-x-auto">
        {(['all', 'pending', 'approved', 'rejected'] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${
              filter === k
                ? 'bg-[#1E3A8A] text-white'
                : 'bg-white border border-slate-200 text-slate-600'
            }`}
          >
            {k[0].toUpperCase() + k.slice(1)} ({counts[k]})
          </button>
        ))}
      </div>
      {!rows.length ? (
        <p className="text-sm text-slate-500 bg-white border border-slate-200 rounded-2xl p-6 text-center">
          No data yet
        </p>
      ) : (
        <ul className="space-y-2">
          {rows.map((l) => (
            <li key={l.id} className="bg-white border border-slate-200 rounded-2xl p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <b>{LEAVE_LABEL[l.leave_type] || l.leave_type}</b>
                <Pill
                  tone={
                    l.status === 'approved'
                      ? 'green'
                      : l.status === 'rejected'
                        ? 'red'
                        : l.status === 'pending'
                          ? 'amber'
                          : 'slate'
                  }
                >
                  {l.status.toUpperCase()}
                </Pill>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                {l.from_date} → {l.to_date} ({l.total_days} days)
              </p>
              <p className="text-xs text-slate-500">{l.reason}</p>
              {l.review_remark && (
                <p className="text-xs text-slate-500 mt-1">HR: {l.review_remark}</p>
              )}
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        disabled={!pack?.tables_ready}
        onClick={() => {
          setErr('');
          setOpen(true);
        }}
        className="fixed bottom-20 right-4 md:bottom-8 z-20 w-12 h-12 rounded-full bg-[#1E3A8A] text-white text-2xl shadow-lg disabled:opacity-40"
        aria-label="Apply for leave"
      >
        +
      </button>
      {open && (
        <div className="fixed inset-0 z-40 bg-slate-900/40 flex items-end md:items-center justify-center p-3">
          <div className="bg-white rounded-2xl w-full max-w-md p-4 space-y-3 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center gap-2 font-extrabold text-[#1E3A8A]">
              <Plane className="w-4 h-4" /> Apply for leave
            </div>
            {err && <Banner tone="red">{err}</Banner>}
            <label className="block text-xs font-semibold">
              Leave type
              <select
                className="mt-1 w-full border border-slate-200 rounded-lg px-2 py-2 text-sm"
                value={form.leave_type}
                onChange={(e) => setForm({ ...form, leave_type: e.target.value })}
              >
                {(pack?.leave_types || []).map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            <p
              className={`text-xs font-semibold ${selected && !selected.unlimited && (selected.available ?? 0) <= 0 ? 'text-rose-700' : 'text-slate-600'}`}
            >
              {selected?.unlimited
                ? 'Leave without pay has no balance limit.'
                : selected?.configured
                  ? `Available leave balance: ${selected.available} days`
                  : 'Available leave balance: not set'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs font-semibold">
                From
                <input
                  type="date"
                  className="mt-1 w-full border border-slate-200 rounded-lg px-2 py-2 text-sm"
                  value={form.from_date}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      from_date: e.target.value,
                      to_date: form.to_date || e.target.value,
                    })
                  }
                />
              </label>
              <label className="text-xs font-semibold">
                To
                <input
                  type="date"
                  className="mt-1 w-full border border-slate-200 rounded-lg px-2 py-2 text-sm"
                  value={form.is_half_day ? form.from_date : form.to_date}
                  disabled={form.is_half_day}
                  onChange={(e) => setForm({ ...form, to_date: e.target.value })}
                />
              </label>
            </div>
            <p
              className={`text-xs font-semibold ${preview && !preview.ok ? 'text-rose-700' : 'text-slate-600'}`}
            >
              Total days: {preview ? preview.days : '—'}
            </p>
            {preview?.message && <Banner tone="red">{preview.message}</Banner>}
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={form.is_half_day}
                onChange={(e) => setForm({ ...form, is_half_day: e.target.checked })}
              />
              Half-day leave
            </label>
            {form.is_half_day && (
              <select
                className="w-full border border-slate-200 rounded-lg px-2 py-2 text-sm"
                value={form.half_day_slot}
                onChange={(e) => setForm({ ...form, half_day_slot: e.target.value })}
              >
                <option value="first_half">First half</option>
                <option value="second_half">Second half</option>
              </select>
            )}
            <label className="block text-xs font-semibold">
              Reason
              <textarea
                className="mt-1 w-full border border-slate-200 rounded-lg px-2 py-2 text-sm"
                rows={3}
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
              />
            </label>
            <div className="flex gap-2 justify-end">
              <button type="button" className="px-3 py-2 text-sm" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || preview?.ok === false}
                onClick={submit}
                className="px-4 py-2 rounded-full bg-[#1E3A8A] text-white text-sm font-semibold disabled:opacity-40"
              >
                {busy ? 'Sending…' : 'Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function EssDocuments() {
  const [rows, setRows] = useState<any[] | null>(null);
  const [ready, setReady] = useState(true);
  const [types, setTypes] = useState<{ key: string; label: string }[]>([]);
  const [docType, setDocType] = useState('aadhaar');
  const [number, setNumber] = useState('');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const load = () =>
    api<{ data: any[]; tables_ready: boolean; types: { key: string; label: string }[] }>(
      '/v1/crm/profile/ess/documents'
    ).then((r) => {
      setRows(r.data);
      setReady(r.tables_ready);
      setTypes(r.types);
    });
  useEffect(() => {
    load().catch((e) => setErr(e.message));
  }, []);
  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setErr('');
    setMsg('');
    try {
      await uploadDocument(file, docType, number);
      setNumber('');
      setMsg('Uploaded. HR will verify it.');
      await load();
    } catch (e: any) {
      setErr(e.message);
    }
  };
  return (
    <div className="space-y-4">
      <h1 className="text-lg font-extrabold text-[#1E3A8A] flex items-center gap-2">
        <FileText className="w-5 h-5" /> Documents
      </h1>
      <p className="text-xs text-slate-500">
        Aadhaar and PAN numbers are masked. HR marks a file verified after checking it.
      </p>
      {!ready && <Banner tone="amber">The document wallet is not switched on yet.</Banner>}
      {err && <Banner tone="red">{err}</Banner>}
      {msg && <Banner tone="green">{msg}</Banner>}
      <div className="bg-white border border-slate-200 rounded-2xl p-3 space-y-2">
        <select
          className="w-full border border-slate-200 rounded-lg px-2 py-2 text-sm"
          value={docType}
          onChange={(e) => setDocType(e.target.value)}
        >
          {types.map((t) => (
            <option key={t.key} value={t.key}>
              {t.label}
            </option>
          ))}
        </select>
        {(docType === 'aadhaar' || docType === 'pan') && (
          <input
            className="w-full border border-slate-200 rounded-lg px-2 py-2 text-sm"
            placeholder={
              docType === 'aadhaar'
                ? 'Aadhaar number (stored, shown masked)'
                : 'PAN (stored, shown masked)'
            }
            value={number}
            onChange={(e) => setNumber(e.target.value)}
          />
        )}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          onChange={(e) => onFile(e.target.files?.[0])}
        />
      </div>
      {!rows?.length ? (
        <p className="text-sm text-slate-500 bg-white border border-dashed border-slate-200 rounded-2xl p-6 text-center">
          No documents yet
        </p>
      ) : (
        <ul className="space-y-2">
          {rows.map((d) => (
            <li
              key={d.id}
              className="bg-white border border-slate-200 rounded-2xl p-3 flex items-start justify-between gap-2"
            >
              <div>
                <p className="text-sm font-bold">{d.title}</p>
                <p className="text-xs text-slate-500">{d.number_masked || 'On file'}</p>
                {d.has_file && (
                  <button
                    type="button"
                    className="text-xs font-semibold text-[#1E3A8A]"
                    onClick={() =>
                      openProtectedFile(`/v1/crm/profile/ess/documents/${d.id}/file`).catch((e) =>
                        setErr(e.message)
                      )
                    }
                  >
                    Open file
                  </button>
                )}
              </div>
              <Pill tone={d.status === 'verified' ? 'green' : 'amber'}>
                {d.status === 'verified' ? 'VERIFIED' : 'Pending'}
              </Pill>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function EssHolidays() {
  const [rows, setRows] = useState<
    { holiday_date: string; title: string; holiday_type: string }[] | null
  >(null);
  const [ready, setReady] = useState(true);
  useEffect(() => {
    api<{ data: any[]; upcoming: any[]; tables_ready: boolean }>(
      '/v1/crm/profile/ess/holidays'
    ).then((r) => {
      setRows(r.upcoming?.length ? r.upcoming : r.data);
      setReady(r.tables_ready);
    });
  }, []);
  return (
    <div className="space-y-4">
      <h1 className="text-lg font-extrabold text-[#1E3A8A] flex items-center gap-2">
        <CalendarDays className="w-5 h-5" /> Holidays
      </h1>
      {!ready && <Banner tone="amber">The holiday calendar is not switched on yet.</Banner>}
      {!rows?.length ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
          <CalendarDays className="w-8 h-8 mx-auto text-[#1E3A8A]" />
          <p className="mt-2 font-semibold">No upcoming holidays scheduled</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {rows.map((h) => (
            <li
              key={h.holiday_date + h.title}
              className="bg-white border border-slate-200 rounded-2xl p-3 flex justify-between gap-2"
            >
              <div>
                <p className="text-sm font-bold">{h.title}</p>
                <p className="text-xs text-slate-500">{ddmmyyyy(h.holiday_date)}</p>
              </div>
              <Pill tone="blue">{h.holiday_type}</Pill>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function EssShift() {
  const [d, setD] = useState<any>(null);
  useEffect(() => {
    api<{ data: any }>('/v1/crm/profile/ess/shift').then((r) => setD(r.data));
  }, []);
  if (!d) return <p className="text-sm text-slate-500">Loading shift…</p>;
  return (
    <div className="space-y-4">
      <h1 className="text-lg font-extrabold text-[#1E3A8A] flex items-center gap-2">
        <Clock3 className="w-5 h-5" /> Shift
      </h1>
      <section className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-2">
        <Clock3 className="w-8 h-8 mx-auto text-[#1E3A8A]" />
        {d.label ? (
          <>
            <p className="font-extrabold text-[#1E3A8A]">{d.label}</p>
            <p className="text-xs text-slate-500">
              Grace {d.grace_minutes} min · Week off {d.weekly_off_days?.join(', ')}
            </p>
            <p className="text-xs text-slate-500">
              {d.branch ? `Assigned: ${d.branch.name}` : d.work_location || 'No office assigned'}
            </p>
          </>
        ) : (
          <p className="text-sm text-slate-500">No shift assigned yet</p>
        )}
        <p className="text-[11px] text-slate-400">Read only. HR sets the shift on Employees.</p>
      </section>
    </div>
  );
}

export function EssNotifications() {
  const [rows, setRows] = useState<any[] | null>(null);
  const [ready, setReady] = useState(true);
  const load = () =>
    api<{ data: any[]; tables_ready: boolean }>('/v1/crm/profile/ess/notifications').then((r) => {
      setRows(r.data);
      setReady(r.tables_ready);
    });
  useEffect(() => {
    load();
  }, []);
  const readAll = async () => {
    await api('/v1/crm/profile/ess/notifications/read', { method: 'POST', body: { id: 'all' } });
    load();
  };
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-extrabold text-[#1E3A8A] flex items-center gap-2">
          <Bell className="w-5 h-5" /> Notifications
        </h1>
        {!!rows?.some((r) => r.unread) && (
          <button type="button" className="text-xs font-semibold text-[#1E3A8A]" onClick={readAll}>
            Mark all read
          </button>
        )}
      </div>
      {!ready && <Banner tone="amber">Notifications are not switched on yet.</Banner>}
      {!rows?.length ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
          <Bell className="w-8 h-8 mx-auto text-[#1E3A8A]" />
          <p className="mt-2 font-semibold">No new notifications</p>
          <p className="text-xs text-slate-500 mt-1">
            Leave approvals, rejections and official updates will appear here.
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {rows.map((n) => (
            <li
              key={n.id}
              className={`bg-white border rounded-2xl p-3 ${n.unread ? 'border-[#1E3A8A]/30' : 'border-slate-200'}`}
            >
              <p className="text-sm font-bold">{n.title}</p>
              {n.body && <p className="text-xs text-slate-600 mt-0.5">{n.body}</p>}
              <p className="text-[10px] text-slate-400 mt-1">{fmtIST(n.created_at)}</p>
              {n.href && (
                <Link to={n.href} className="text-xs font-semibold text-[#1E3A8A]">
                  Open
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function EssProfile() {
  const [me, setMe] = useState<any>(null);
  useEffect(() => {
    api<{ data: any }>('/v1/crm/profile/me').then((r) => setMe(r.data));
  }, []);
  if (!me) return <p className="text-sm text-slate-500">Loading profile…</p>;
  const p = me.profile;
  return (
    <div className="space-y-3">
      <h1 className="text-lg font-extrabold text-[#1E3A8A]">My profile</h1>
      <p className="text-xs text-slate-500">Profile and documents</p>
      <section className="bg-white border border-slate-200 rounded-2xl p-4">
        <p className="font-extrabold text-[#1E3A8A]">{p.name}</p>
        <Pill tone="blue">
          {p.employee_code ? `Code: ${p.employee_code}` : 'No employee code yet'}
        </Pill>
        <dl className="mt-3 text-sm space-y-1">
          <Row k="Department" v={p.department} />
          <Row k="Designation" v={p.designation} />
          <Row k="Location" v={p.work_location} />
          <Row k="Mobile" v={p.phone} />
          <Row k="Email" v={p.email} />
        </dl>
        <Link to="/crm/profile" className="inline-block mt-3 text-xs font-semibold text-[#1E3A8A]">
          Open full ID card
        </Link>
      </section>
      <Link
        to="/crm/me/documents"
        className="block bg-white border border-slate-200 rounded-2xl p-4 text-sm font-semibold text-[#1E3A8A]"
      >
        Documents — Aadhaar, PAN and offer letter
      </Link>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string | null }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-slate-500">{k}</dt>
      <dd className="font-medium text-right">{v || 'Not available'}</dd>
    </div>
  );
}
