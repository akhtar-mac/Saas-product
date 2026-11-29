/** HR review of the document wallet. Numbers are always masked. */
import { useEffect, useState } from 'react';
import { FileBadge } from 'lucide-react';
import { api } from './hrms-api';
import { Card, Empty, Notice, PageHeader, useToast } from './hrms-ui';

interface Doc {
  id: number;
  name: string;
  employee_code: string | null;
  doc_type: string;
  masked_number: string;
  status: 'PENDING' | 'VERIFIED' | 'REJECTED';
  review_remark: string | null;
}

export default function HrDocumentsPage() {
  const [rows, setRows] = useState<Doc[]>([]);
  const [err, setErr] = useState('');
  const [status, setStatus] = useState('PENDING');
  const toast = useToast();
  const load = () => {
    api<{ data: Doc[] }>('/v1/crm/hrms/documents', { query: { status } })
      .then((r) => {
        setRows(r.data);
        setErr('');
      })
      .catch((e) => setErr(e.message));
  };
  useEffect(load, [status]);
  const decide = async (id: number, kind: 'verify' | 'reject') => {
    const remark = kind === 'reject' ? window.prompt('Reason for rejecting') || '' : '';
    if (kind === 'reject' && remark.trim().length < 3) return;
    try {
      await api(`/v1/crm/hrms/documents/${id}/${kind}`, { method: 'POST', body: { remark } });
      toast.ok(kind === 'verify' ? 'Verified' : 'Rejected');
      load();
    } catch (e: any) {
      toast.err(e.message);
    }
  };
  return (
    <div className="space-y-4">
      <PageHeader
        icon={<FileBadge className="w-5 h-5" />}
        title="Document wallet"
        subtitle="Verify or reject. The full number is never shown."
      />
      {err && <Notice tone="rose">{err}</Notice>}
      <div className="flex gap-1.5">
        {['PENDING', 'VERIFIED', 'REJECTED', ''].map((s) => (
          <button
            key={s || 'all'}
            className={`etx-filter-pill py-1 px-3 text-[11.5px] ${status === s ? 'is-selected' : ''}`}
            onClick={() => setStatus(s)}
          >
            {s === 'PENDING'
              ? 'Pending'
              : s === ''
                ? 'All'
                : s === 'VERIFIED'
                  ? 'Verified'
                  : 'Rejected'}
          </button>
        ))}
      </div>
      <Card pad={false}>
        {!rows.length ? (
          <Empty icon={<FileBadge className="w-6 h-6" />} text="Nothing in this list." />
        ) : (
          <ul className="divide-y divide-[#F3F1EC]">
            {rows.map((d) => (
              <li
                key={d.id}
                className="px-4 py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <p className="text-xs font-bold text-[#1B365D]">
                    {d.name}
                    {d.employee_code ? (
                      <span className="text-slate-400 font-medium"> · {d.employee_code}</span>
                    ) : null}
                  </p>
                  <p className="text-xs text-slate-600 capitalize mt-0.5">
                    {d.doc_type.replace(/_/g, ' ')} ·{' '}
                    <span className="font-mono">{d.masked_number || '—'}</span>
                  </p>
                </div>
                {d.status === 'PENDING' ? (
                  <div className="flex gap-2">
                    <button
                      className="btn-multicolor btn-sm"
                      onClick={() => decide(d.id, 'verify')}
                    >
                      Verify
                    </button>
                    <button className="btn-outline btn-sm" onClick={() => decide(d.id, 'reject')}>
                      Reject
                    </button>
                  </div>
                ) : (
                  <span className="text-[11px] font-bold text-slate-500">
                    {d.status === 'VERIFIED' ? 'Verified' : 'Rejected'}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
      {toast.node}
    </div>
  );
}
