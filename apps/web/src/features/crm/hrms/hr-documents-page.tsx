/** HR verifies employee documents. Numbers are masked. */
import { useEffect, useState } from 'react';
import { BadgeCheck, FileText } from 'lucide-react';
import { api } from './hrms-api';
import { openProtectedFile } from './ess/ess-api';
import { Card, Empty, Notice, PageHeader, useToast } from './hrms-ui';

interface DocRow {
  id: number;
  name: string | null;
  employee_code: string | null;
  title: string;
  number_masked: string | null;
  status: 'pending' | 'verified';
  has_file: boolean;
}

export default function HrDocumentsPage() {
  const [rows, setRows] = useState<DocRow[] | null>(null);
  const [ready, setReady] = useState(true);
  const [filter, setFilter] = useState<'pending' | 'verified' | 'all'>('pending');
  const toast = useToast();
  const load = () =>
    api<{ data: DocRow[]; tables_ready: boolean }>('/v1/crm/hrms/documents').then((r) => {
      setRows(r.data);
      setReady(r.tables_ready);
    });
  useEffect(() => {
    load().catch((e) => toast.err(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const verify = async (id: number) => {
    try {
      await api(`/v1/crm/hrms/documents/${id}/verify`, { method: 'POST', body: {} });
      toast.ok('Marked verified');
      load();
    } catch (e: any) {
      toast.err(e.message);
    }
  };
  const shown = (rows || []).filter((r) => filter === 'all' || r.status === filter);
  return (
    <div className="space-y-4">
      <PageHeader
        icon={<FileText className="w-5 h-5" />}
        title="Employee documents"
        subtitle="Aadhaar and PAN numbers stay masked. Verify a file after you have checked it."
      />
      {!ready && <Notice>The document wallet is not switched on yet.</Notice>}
      <div className="flex gap-1.5">
        {(['pending', 'verified', 'all'] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={`px-3 py-1 rounded-full text-xs font-semibold ${filter === k ? 'bg-[#1E3A8A] text-white' : 'bg-white border'}`}
          >
            {k[0].toUpperCase() + k.slice(1)}
          </button>
        ))}
      </div>
      <Card pad={false}>
        {!shown.length ? (
          <Empty
            text={filter === 'pending' ? 'Nothing waiting for verification.' : 'No data yet'}
          />
        ) : (
          <ul className="divide-y">
            {shown.map((d) => (
              <li key={d.id} className="px-4 py-3 flex flex-wrap items-center gap-3 text-sm">
                <div className="flex-1 min-w-[200px]">
                  <p className="font-bold">{d.name || 'Staff'}</p>
                  <p className="text-xs text-slate-500">
                    {d.employee_code || ''} · {d.title}
                    {d.number_masked ? ` · ${d.number_masked}` : ''}
                  </p>
                </div>
                <span
                  className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-bold ${
                    d.status === 'verified'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  {d.status === 'verified' ? 'VERIFIED' : 'Pending'}
                </span>
                {d.has_file && (
                  <button
                    type="button"
                    className="text-xs font-semibold text-[#1E3A8A]"
                    onClick={() =>
                      openProtectedFile(`/v1/crm/hrms/documents/${d.id}/file`).catch((e) =>
                        toast.err(e.message)
                      )
                    }
                  >
                    Open
                  </button>
                )}
                {d.status === 'pending' && (
                  <button
                    type="button"
                    className="btn-outline btn-sm inline-flex items-center gap-1"
                    onClick={() => verify(d.id)}
                  >
                    <BadgeCheck className="w-3.5 h-3.5" /> Verify
                  </button>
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
