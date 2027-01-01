import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Eye,
  RefreshCw,
  Search,
  Wallet,
  XCircle,
} from 'lucide-react';
import { DisbursementRequest, DisbursementWallet, RoleType } from '@etaxwala/types';
import { useAuthStore } from '@/store/auth-store';
import { API_BASE_URL } from '@/lib/api-base';
import { FulfillPaymentModal } from './components/fulfill-payment-modal';

const API_BASE = API_BASE_URL;

type Period = 'today' | 'week' | 'month' | 'custom' | 'all';
type StatusFilter = 'ALL' | 'ACCEPTED' | 'PAID' | 'REJECTED';

interface Totals {
  count: number;
  amount: number;
  byStatus: Record<string, { count: number; amount: number }>;
}

function formatInr(amount: number) {
  return `₹${Number(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
}

function formatWhen(value?: string | null) {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export default function CrmDisbursementsPage() {
  const { staffUser, staffToken } = useAuthStore();
  const [wallet, setWallet] = useState<DisbursementWallet | null>(null);
  const [officerId, setOfficerId] = useState<number | null>(null);
  const [pending, setPending] = useState<DisbursementRequest[]>([]);
  const [requests, setRequests] = useState<DisbursementRequest[]>([]);
  const [totals, setTotals] = useState<Totals>({ count: 0, amount: 0, byStatus: {} });
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [period, setPeriod] = useState<Period>('month');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [status, setStatus] = useState<StatusFilter>('ALL');
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [fulfillRequest, setFulfillRequest] = useState<DisbursementRequest | null>(null);
  const [previewProofUrl, setPreviewProofUrl] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const userRoleIds: Array<string | number> = Array.isArray(staffUser?.roles)
    ? staffUser!.roles
    : staffUser?.role
      ? [staffUser.role]
      : [];
  const isAdmin =
    userRoleIds.includes(1) ||
    userRoleIds.includes(2) ||
    userRoleIds.includes(RoleType.ADMIN) ||
    userRoleIds.includes(RoleType.SUPER_ADMIN) ||
    staffUser?.role === RoleType.ADMIN ||
    staffUser?.role === RoleType.SUPER_ADMIN ||
    (staffUser?.roleIds || []).includes(1) ||
    (staffUser?.roleIds || []).includes(2);

  const isOfficer =
    officerId !== null && Number.isFinite(officerId) && officerId === Number(staffUser?.id);
  const canManage = isAdmin || isOfficer;

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${staffToken}`,
    }),
    [staffToken]
  );

  const loadData = useCallback(async () => {
    if (!staffToken) return;
    setLoading(true);
    setActionError(null);
    try {
      const officerRes = await fetch(`${API_BASE}/v1/disbursements/officer`, {
        headers: authHeaders,
      });
      const officerJson = await officerRes.json();
      const currentOfficerId =
        officerJson?.data?.id !== undefined && officerJson?.data?.id !== null
          ? Number(officerJson.data.id)
          : null;
      setOfficerId(currentOfficerId);

      const allowed =
        isAdmin ||
        (currentOfficerId !== null &&
          Number.isFinite(currentOfficerId) &&
          currentOfficerId === Number(staffUser?.id));
      if (!allowed) {
        setAccessDenied(true);
        setPending([]);
        setRequests([]);
        return;
      }
      setAccessDenied(false);

      const params = new URLSearchParams({
        scope: 'tracking',
        limit: '200',
        period,
      });
      if (status !== 'ALL') params.set('status', status);
      if (search.trim()) params.set('q', search.trim());
      if (period === 'custom') {
        if (fromDate) params.set('from', fromDate);
        if (toDate) params.set('to', toDate);
      }

      const [walletRes, pendingRes, listRes] = await Promise.all([
        fetch(`${API_BASE}/v1/disbursements/wallet`, { headers: authHeaders }),
        fetch(`${API_BASE}/v1/disbursements/requests?status=PENDING&limit=100`, {
          headers: authHeaders,
        }),
        fetch(`${API_BASE}/v1/disbursements/requests?${params.toString()}`, {
          headers: authHeaders,
        }),
      ]);

      const [walletJson, pendingJson, listJson] = await Promise.all([
        walletRes.json(),
        pendingRes.json(),
        listRes.json(),
      ]);

      if (walletJson.success) setWallet(walletJson.data);
      if (pendingJson.success && Array.isArray(pendingJson.data)) setPending(pendingJson.data);
      if (listJson.success && Array.isArray(listJson.data)) {
        setRequests(listJson.data);
        setTotals(
          listJson.totals || {
            count: listJson.data.length,
            amount: listJson.data.reduce(
              (sum: number, row: DisbursementRequest) => sum + Number(row.amount || 0),
              0
            ),
            byStatus: {},
          }
        );
      }
    } catch (err: any) {
      setActionError(err.message || 'Failed to load disbursement tracker.');
    } finally {
      setLoading(false);
    }
  }, [staffToken, authHeaders, isAdmin, staffUser?.id, period, status, search, fromDate, toDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAccept = async (id: number) => {
    setActionError(null);
    const res = await fetch(`${API_BASE}/v1/disbursements/requests/${id}/accept`, {
      method: 'POST',
      headers: authHeaders,
    });
    const data = await res.json();
    if (!data.success) {
      setActionError(data.error || 'Could not accept this request.');
      return;
    }
    await loadData();
  };

  const handleReject = async (request: DisbursementRequest) => {
    const reason = window.prompt(
      request.status === 'PAID'
        ? 'This request is already paid. Enter a reason to reject it and refund the Accounts float:'
        : 'Please enter the reason for rejecting this request:'
    );
    if (!reason || !reason.trim()) return;
    setActionError(null);
    const res = await fetch(`${API_BASE}/v1/disbursements/requests/${request.id}/reject`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ reason: reason.trim() }),
    });
    const data = await res.json();
    if (!data.success) {
      setActionError(data.error || 'Could not reject this request.');
      return;
    }
    await loadData();
  };

  if (accessDenied) {
    return (
      <div className="p-8 text-center">
        <h1 className="text-xl font-bold text-[#1B365D]">Disbursement Tracker</h1>
        <p className="text-sm text-slate-500 mt-2">
          This page is only for the designated Accounts Officer and Admin.
        </p>
        <Link to="/crm/chat" className="inline-block mt-4 text-sm font-bold text-[#0084D1]">
          Back to Staff Chat
        </Link>
      </div>
    );
  }

  const acceptedCount = totals.byStatus.ACCEPTED?.count || 0;
  const paidCount = totals.byStatus.PAID?.count || 0;
  const rejectedCount = totals.byStatus.REJECTED?.count || 0;
  const paidAmount = totals.byStatus.PAID?.amount || 0;

  return (
    <div className="p-6 bg-[#FAF9F5] min-h-screen text-slate-800">
      <div className="h-1.5 w-full bg-gradient-to-r from-[#0084D1] via-[#7C3AED] via-[#E11D48] to-[#F97316] rounded-full mb-5" />

      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl font-bold text-[#1B365D]">Accounts Disbursement Tracker</h1>
          <p className="text-sm text-slate-500">
            Accept staff money requests, record UTR after payment, and track daily, weekly, and
            monthly payouts in India time.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/crm/chat"
            className="px-3 py-2 rounded-xl border border-[#EAE6DD] bg-white text-xs font-bold text-[#1B365D] hover:bg-slate-50"
          >
            Open Staff Chat
          </Link>
          <button
            type="button"
            onClick={loadData}
            className="px-3 py-2 rounded-xl bg-[#1B365D] text-white text-xs font-bold flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {actionError && (
        <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
          {actionError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-5">
        <div className="p-4 bg-white border border-[#EAE6DD] rounded-2xl">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Float Balance
          </span>
          <div
            className={`text-2xl font-black mt-1 ${wallet?.isLowBalance ? 'text-rose-600' : 'text-[#1B365D]'}`}
          >
            {formatInr(wallet?.balance || 0)}
          </div>
          {Number(wallet?.balance || 0) <= 0 && (
            <p className="text-[11px] text-amber-700 mt-1 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" /> Ask Admin to top up before paying.
            </p>
          )}
        </div>
        <div className="p-4 bg-white border border-[#EAE6DD] rounded-2xl">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Period Count
          </span>
          <div className="text-2xl font-black text-[#1B365D] mt-1">{totals.count}</div>
          <p className="text-[11px] text-slate-500 mt-1">
            Accepted {acceptedCount} · Paid {paidCount} · Rejected {rejectedCount}
          </p>
        </div>
        <div className="p-4 bg-white border border-[#EAE6DD] rounded-2xl">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Period Amount
          </span>
          <div className="text-2xl font-black text-[#1B365D] mt-1">{formatInr(totals.amount)}</div>
          <p className="text-[11px] text-slate-500 mt-1">All matching requests in this filter</p>
        </div>
        <div className="p-4 bg-white border border-[#EAE6DD] rounded-2xl">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Paid In Period
          </span>
          <div className="text-2xl font-black text-emerald-700 mt-1">{formatInr(paidAmount)}</div>
          <p className="text-[11px] text-slate-500 mt-1">{paidCount} paid request(s)</p>
        </div>
      </div>

      {canManage && pending.length > 0 && (
        <div className="mb-5 bg-white border border-[#EAE6DD] rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#EAE6DD] flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#1B365D]">Pending requests waiting for accept</h2>
            <span className="text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
              {pending.length} pending
            </span>
          </div>
          <div className="divide-y divide-[#EAE6DD]">
            {pending.map((r) => (
              <div key={r.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#1B365D]">
                      #{r.requestCode}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                      PENDING
                    </span>
                  </div>
                  <p className="text-sm font-black text-[#1B365D] mt-1">{formatInr(r.amount)}</p>
                  <p className="text-xs text-slate-500">
                    {r.requesterName} · {r.purposeCategory}
                    {r.clientRef ? ` · ${r.clientRef}` : ''}
                  </p>
                  <p className="text-[11px] text-slate-600 mt-1">
                    {[
                      r.upiId ? `UPI: ${r.upiId}` : null,
                      r.payeePhone ? `Phone: ${r.payeePhone}` : null,
                      r.qrCodeUrl ? 'QR attached' : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'No payment destination'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleAccept(r.id)}
                    className="px-3 py-2 rounded-xl bg-[#1B365D] text-white text-xs font-bold"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReject(r)}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white border border-[#EAE6DD] rounded-2xl p-4 mb-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['today', 'Today'],
              ['week', 'This week'],
              ['month', 'This month'],
              ['custom', 'Custom range'],
              ['all', 'All dates'],
            ] as Array<[Period, string]>
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setPeriod(value)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                period === value
                  ? 'bg-[#1B365D] text-white border-[#1B365D]'
                  : 'bg-[#FAF9F5] text-slate-600 border-[#EAE6DD]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {period === 'custom' && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#EAE6DD] text-xs"
            />
            <span className="text-xs text-slate-400">to</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#EAE6DD] text-xs"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {(['ALL', 'ACCEPTED', 'PAID', 'REJECTED'] as StatusFilter[]).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatus(s)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                status === s
                  ? 'bg-[#1B365D] text-white border-[#1B365D]'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              {s}
            </button>
          ))}
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setSearch(e.target.value);
              }}
              placeholder="Search code, staff, UTR, client ref..."
              className="w-full pl-9 pr-3 py-2 bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl text-xs"
            />
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#EAE6DD] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#1B365D] text-white">
              <tr>
                <th className="px-4 py-3 text-left font-semibold">Request</th>
                <th className="px-4 py-3 text-left font-semibold">Staff</th>
                <th className="px-4 py-3 text-left font-semibold">Amount</th>
                <th className="px-4 py-3 text-left font-semibold">Purpose</th>
                <th className="px-4 py-3 text-left font-semibold">Status</th>
                <th className="px-4 py-3 text-left font-semibold">UTR / Proof</th>
                <th className="px-4 py-3 text-left font-semibold">Updated (IST)</th>
                <th className="px-4 py-3 text-left font-semibold">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    Loading disbursement tracker...
                  </td>
                </tr>
              ) : requests.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-500">
                    <CreditCard className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                    No accepted, paid, or rejected requests in this filter.
                  </td>
                </tr>
              ) : (
                requests.map((r) => (
                  <tr key={r.id} className="border-t border-[#EAE6DD] align-top">
                    <td className="px-4 py-3">
                      <div className="font-mono font-bold text-[#1B365D]">#{r.requestCode}</div>
                      <div className="text-[10px] text-slate-400">{formatWhen(r.createdAt)}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-800">{r.requesterName}</div>
                      <div className="text-[10px] text-slate-400">{r.requesterEmail}</div>
                    </td>
                    <td className="px-4 py-3 font-black text-[#1B365D]">{formatInr(r.amount)}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold">{r.purposeCategory}</div>
                      <div className="text-[11px] text-slate-500 max-w-[220px]">
                        {r.purposeDescription}
                      </div>
                      {r.clientRef && (
                        <div className="text-[10px] text-slate-400">Ref: {r.clientRef}</div>
                      )}
                      {r.upiId && (
                        <div className="text-[10px] font-mono text-slate-600 mt-1">UPI: {r.upiId}</div>
                      )}
                      {r.payeePhone && (
                        <div className="text-[10px] font-mono text-slate-600">
                          Phone: {r.payeePhone}
                        </div>
                      )}
                      {r.qrCodeUrl && (
                        <a
                          href={`${API_BASE}${r.qrCodeUrl}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[10px] text-[#0084D1] font-bold"
                        >
                          View QR
                        </a>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          r.status === 'PAID'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : r.status === 'REJECTED'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-sky-50 text-sky-700 border-sky-200'
                        }`}
                      >
                        {r.status === 'PAID' && <CheckCircle2 className="w-3 h-3" />}
                        {r.status === 'REJECTED' && <XCircle className="w-3 h-3" />}
                        {r.status === 'ACCEPTED' && <Wallet className="w-3 h-3" />}
                        {r.status}
                      </span>
                      {r.rejectionReason && (
                        <p className="text-[10px] text-rose-600 mt-1 max-w-[160px]">
                          {r.rejectionReason}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono">{r.utrNumber || '—'}</div>
                      {r.paymentProofUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewProofUrl(`${API_BASE}${r.paymentProofUrl}`)}
                          className="mt-1 text-[#0084D1] font-bold flex items-center gap-1"
                        >
                          <Eye className="w-3 h-3" /> View proof
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {formatWhen(r.paidAt || r.updatedAt)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1.5">
                        {r.status === 'ACCEPTED' && (
                          <button
                            type="button"
                            onClick={() => setFulfillRequest(r)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold"
                          >
                            Record payment
                          </button>
                        )}
                        {(r.status === 'ACCEPTED' || r.status === 'PAID') && (
                          <button
                            type="button"
                            onClick={() => handleReject(r)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 font-bold text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                          >
                            {r.status === 'PAID' ? 'Reject & refund' : 'Reject'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <FulfillPaymentModal
        isOpen={!!fulfillRequest}
        onClose={() => setFulfillRequest(null)}
        request={fulfillRequest}
        onSuccess={() => {
          setFulfillRequest(null);
          loadData();
        }}
      />

      {previewProofUrl && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm">Payment proof</span>
              <button type="button" onClick={() => setPreviewProofUrl(null)}>
                ✕
              </button>
            </div>
            <img src={previewProofUrl} alt="Payment proof" className="max-h-[70vh] mx-auto" />
          </div>
        </div>
      )}
    </div>
  );
}
