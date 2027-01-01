/** Company leave quotas for the year. Empty until HR saves them. */
import { useEffect, useState } from 'react';
import { api, LEAVE_LABEL } from './hrms-api';
import { Card, inputCls, Notice, useToast } from './hrms-ui';

interface Quota {
  key: string;
  label: string;
  allocated: number | null;
  unlimited: boolean;
}

export default function HrLeaveQuotas() {
  const [year, setYear] = useState(new Date().getFullYear());
  const [rows, setRows] = useState<Quota[]>([]);
  const [ready, setReady] = useState(true);
  const toast = useToast();
  const load = (y = year) =>
    api<{ data: { year: number; tables_ready: boolean; types: Quota[] } }>(
      '/v1/crm/hrms/leave-quotas',
      {
        query: { year: y },
      }
    ).then((r) => {
      setReady(r.data.tables_ready);
      setRows(r.data.types);
    });
  useEffect(() => {
    load().catch((e) => toast.err(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year]);
  const save = async () => {
    try {
      await api('/v1/crm/hrms/leave-quotas', {
        method: 'PUT',
        body: {
          year,
          items: rows.map((r) => ({
            leave_type: r.key,
            allocated: r.allocated ?? 0,
            unlimited: r.unlimited,
          })),
        },
      });
      toast.ok(`Quotas saved for ${year}`);
      load();
    } catch (e: any) {
      toast.err(e.message);
    }
  };
  return (
    <Card
      title={`Leave quotas · ${year}`}
      actions={
        <input
          type="number"
          className={inputCls + ' w-24'}
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
        />
      }
    >
      {!ready && (
        <Notice>
          Leave quotas are not switched on yet. Applications are not limited until they are.
        </Notice>
      )}
      <div className="grid sm:grid-cols-2 gap-2">
        {rows.map((r) => (
          <label key={r.key} className="flex items-center gap-2 text-xs">
            <span className="w-40 font-semibold">{LEAVE_LABEL[r.key] || r.label}</span>
            <input
              type="number"
              min={0}
              step="0.5"
              disabled={r.unlimited || !ready}
              className={inputCls}
              value={r.allocated ?? ''}
              placeholder="Not set"
              onChange={(e) =>
                setRows(
                  rows.map((x) =>
                    x.key === r.key
                      ? { ...x, allocated: e.target.value === '' ? null : Number(e.target.value) }
                      : x
                  )
                )
              }
            />
            <label className="inline-flex items-center gap-1 whitespace-nowrap">
              <input
                type="checkbox"
                checked={r.unlimited}
                disabled={!ready || r.key === 'LWP'}
                onChange={(e) =>
                  setRows(
                    rows.map((x) => (x.key === r.key ? { ...x, unlimited: e.target.checked } : x))
                  )
                }
              />
              No limit
            </label>
          </label>
        ))}
      </div>
      <button type="button" className="btn-multicolor btn-sm mt-3" disabled={!ready} onClick={save}>
        Save quotas
      </button>
      {toast.node}
    </Card>
  );
}
