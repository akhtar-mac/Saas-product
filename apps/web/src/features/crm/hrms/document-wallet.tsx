/** Document wallet. Numbers are sent once and only the mask comes back. */
import { useCallback, useEffect, useState } from 'react';
import { FileBadge } from 'lucide-react';
import { api } from './hrms-api';
import { Card, Empty, inputCls, labelCls, Notice, useToast } from './hrms-ui';

const TYPES = [
  { key: 'aadhaar', label: 'Aadhaar', hint: '12 digits' },
  { key: 'pan', label: 'PAN', hint: 'ABCDE1234F' },
  { key: 'offer_letter', label: 'Offer letter', hint: 'Optional reference' },
  { key: 'passport', label: 'Passport', hint: 'Number' },
  { key: 'bank', label: 'Bank proof', hint: 'Last digits are enough to show' },
  { key: 'other', label: 'Other', hint: 'Optional number' },
];

interface Doc {
  id: number;
  doc_type: string;
  label: string | null;
  masked_number: string;
  status: 'PENDING' | 'VERIFIED' | 'REJECTED';
  review_remark: string | null;
}

const TONE: Record<Doc['status'], string> = {
  VERIFIED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  PENDING: 'bg-amber-50 text-amber-800 border-amber-200',
  REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
};

export default function DocumentWallet() {
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [err, setErr] = useState('');
  const [docType, setDocType] = useState('aadhaar');
  const [number, setNumber] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const load = useCallback(() => {
    api<{ data: Doc[] }>('/v1/crm/profile/me/documents')
      .then((r) => setDocs(r.data))
      .catch((e) => setErr(e.message));
  }, []);
  useEffect(load, [load]);
  const save = async () => {
    setBusy(true);
    try {
      await api('/v1/crm/profile/me/documents', {
        method: 'POST',
        body: { doc_type: docType, number },
      });
      setNumber('');
      toast.ok('Saved. HR will see only the masked number.');
      load();
    } catch (e: any) {
      toast.err(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-4">
      {err && <Notice tone="rose">{err}</Notice>}
      <Card title="Add a document" icon={<FileBadge className="w-4 h-4" />}>
        <div className="grid sm:grid-cols-[1fr_1fr_auto] gap-3 items-end">
          <label>
            <span className={labelCls}>Type</span>
            <select
              className={inputCls}
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
            >
              {TYPES.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className={labelCls}>Number · {TYPES.find((t) => t.key === docType)?.hint}</span>
            <input
              className={inputCls}
              value={number}
              autoComplete="off"
              onChange={(e) => setNumber(e.target.value)}
              placeholder="Shown to you and HR as a mask"
            />
          </label>
          <button className="btn-multicolor btn-sm" disabled={busy} onClick={save}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
        <p className="text-[11px] text-slate-400 mt-2">
          The full number is not stored. You will always see a mask such as XXXX-XXXX-1234.
        </p>
      </Card>
      <Card title="Wallet" icon={<FileBadge className="w-4 h-4" />} pad={false}>
        {!docs?.length ? (
          <Empty icon={<FileBadge className="w-6 h-6" />} text="No documents yet." />
        ) : (
          <ul className="divide-y divide-[#F3F1EC]">
            {docs.map((d) => (
              <li key={d.id} className="px-4 py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-[#1B365D] capitalize">
                    {d.doc_type.replace(/_/g, ' ')}
                  </p>
                  <p className="text-sm font-mono tracking-wide text-slate-700 mt-0.5">
                    {d.masked_number || '—'}
                  </p>
                  {d.review_remark && (
                    <p className="text-[11px] text-slate-500 mt-0.5">{d.review_remark}</p>
                  )}
                </div>
                <span
                  className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full border ${TONE[d.status]}`}
                >
                  {d.status === 'PENDING'
                    ? 'Pending'
                    : d.status === 'VERIFIED'
                      ? 'Verified'
                      : 'Rejected'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {toast.node}
    </div>
  );
}
