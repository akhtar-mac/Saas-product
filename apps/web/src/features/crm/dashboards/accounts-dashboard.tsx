import React, { useEffect, useState } from 'react';
import {
  CreditCard,
  DollarSign,
  TrendingUp,
  Download,
  Clock,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { useAuthStore } from '@/store/auth-store';
import { API_BASE_URL } from '@/lib/api-base';

interface AccountsSummary {
  collections_this_month: number;
  outstanding_dues: number;
  payments_this_month: number;
  paid_orders: number;
  pending_orders: number;
  total_collected: number;
  total_pending: number;
}

interface CollectionRow {
  id: number;
  paid_amount: number;
  unpaid_amount: number;
  is_approve: number;
  date: string;
  payment_screenshot: string | null;
  customer_name: string | null;
  customer_contact: string | null;
  order_id: number | null;
  company_name: string | null;
  order_amount: number | null;
  payment_status: number | null;
  service_name: string | null;
}

const inr = (n?: number | null) =>
  '₹' + (Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

const fmtDate = (d?: string | null) => {
  if (!d) return '—';
  const dt = new Date(d);
  return isNaN(dt.getTime())
    ? String(d)
    : dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

export default function AccountsDashboard() {
  const staffToken = useAuthStore((s) => s.staffToken);
  const [summary, setSummary] = useState<AccountsSummary | null>(null);
  const [rows, setRows] = useState<CollectionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const headers: Record<string, string> = staffToken
      ? { Authorization: `Bearer ${staffToken}` }
      : {};
    Promise.all([
      fetch(`${API_BASE_URL}/v1/crm/accounts/summary`, { headers }).then((r) => r.json()),
      fetch(`${API_BASE_URL}/v1/crm/accounts/collections?limit=25`, { headers }).then((r) =>
        r.json()
      ),
    ])
      .then(([s, c]) => {
        if (s?.success) setSummary(s.data);
        if (c?.success) setRows(c.data || []);
        if (!s?.success && !c?.success) setError(true);
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [staffToken]);

  const kpis = summary
    ? [
        {
          title: 'Collections This Month',
          value: inr(summary.collections_this_month),
          sub: `${summary.payments_this_month} payments received`,
          icon: DollarSign,
          color: '#059669',
          bg: 'rgba(5,150,105,0.08)',
        },
        {
          title: 'Outstanding Dues',
          value: inr(summary.outstanding_dues),
          sub: `${summary.pending_orders} orders pending payment`,
          icon: Clock,
          color: '#D97706',
          bg: 'rgba(217,119,6,0.08)',
        },
        {
          title: 'Total Collected (Orders)',
          value: inr(summary.total_collected),
          sub: `${summary.paid_orders} paid orders`,
          icon: CreditCard,
          color: '#003A66',
          bg: 'rgba(0,58,102,0.08)',
        },
        {
          title: 'Pending Order Value',
          value: inr(summary.total_pending),
          sub: `${summary.pending_orders} unpaid orders`,
          icon: TrendingUp,
          color: '#7C3AED',
          bg: 'rgba(124,58,237,0.08)',
        },
      ]
    : [];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-display font-bold text-brand-navy">
              Accounts, Invoicing & Billing Ledger
            </h1>
            <span className="badge badge-gold">Finance & Accounts</span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Customer dues collections, order payments & outstanding receivables — live from orders &
            EMI records.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            className="btn btn-primary btn-sm"
            onClick={() => window.print()}
            disabled={loading}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Export / Print
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold px-4 py-3 rounded-xl">
          Could not load accounts data. Please retry after some time.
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

      {/* Recent Collections Table */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display font-bold text-base text-slate-800">
              Recent Dues Collections & Payments
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Customer EMI / dues payments recorded against orders
            </p>
          </div>
          <span className="badge badge-navy">Live Transactions</span>
        </div>

        <div className="overflow-x-auto">
          <table className="table-crm">
            <thead>
              <tr>
                <th>Ref ID</th>
                <th>Customer</th>
                <th>Order / Service</th>
                <th>Paid</th>
                <th>Pending</th>
                <th>Date</th>
                <th>Approval</th>
                <th className="text-right">Proof</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={8} className="text-center text-xs text-slate-400 py-8">
                    Loading…
                  </td>
                </tr>
              )}
              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="text-center text-xs text-slate-400 py-8">
                    No collections found.
                  </td>
                </tr>
              )}
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="font-mono text-xs font-bold text-brand-navy">
                    {r.order_id ? `ORD-${r.order_id}` : `DUES-${r.id}`}
                  </td>
                  <td>
                    <p className="text-xs font-bold text-slate-800">
                      {r.customer_name || r.company_name || '—'}
                    </p>
                    {r.customer_contact && (
                      <p className="text-[10px] text-slate-400">{r.customer_contact}</p>
                    )}
                  </td>
                  <td className="text-xs text-slate-600 font-medium">
                    {r.service_name || r.company_name || '—'}
                    {r.order_amount != null && (
                      <span className="text-slate-400"> · order {inr(r.order_amount)}</span>
                    )}
                  </td>
                  <td className="text-xs font-mono text-emerald-700 font-bold">
                    {inr(r.paid_amount)}
                  </td>
                  <td className="text-xs font-mono text-rose-600 font-semibold">
                    {Number(r.unpaid_amount) > 0 ? inr(r.unpaid_amount) : '—'}
                  </td>
                  <td className="text-xs text-slate-500">{fmtDate(r.date)}</td>
                  <td>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        Number(r.is_approve) === 1
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {Number(r.is_approve) === 1 ? (
                        <>
                          <CheckCircle2 className="w-3 h-3" /> Approved
                        </>
                      ) : (
                        <>
                          <AlertCircle className="w-3 h-3" /> Pending
                        </>
                      )}
                    </span>
                  </td>
                  <td className="text-right">
                    {r.payment_screenshot ? (
                      <a
                        href={`${API_BASE_URL}/v1/crm/emi-proofs/${r.payment_screenshot}`}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-outline btn-sm text-xs btn-multicolor inline-flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" /> Proof
                      </a>
                    ) : (
                      <span className="text-[11px] text-slate-300">—</span>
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
