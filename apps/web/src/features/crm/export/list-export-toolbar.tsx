import { useState } from 'react';
import {
  ALL_PAGE_SIZE,
  PAGE_SIZE_OPTIONS,
  runListExport,
  type ExportAction,
  type ExportColumn,
} from './list-export';

const ACTIONS: { id: ExportAction; label: string }[] = [
  { id: 'copy', label: 'Copy' },
  { id: 'excel', label: 'Excel' },
  { id: 'csv', label: 'CSV' },
  { id: 'pdf', label: 'PDF' },
  { id: 'print', label: 'Print' },
];

export function ListExportToolbar<T>({
  dashboard,
  title,
  columns,
  loadRows,
  pageSize,
  onPageSizeChange,
  buttonClassName = 'px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded shadow-2xs',
  entriesLabel = false,
}: {
  dashboard: string;
  title: string;
  columns: ExportColumn<T>[];
  /** Every row matching the current filters, including rows on other server pages. */
  loadRows: () => Promise<T[]>;
  pageSize: number;
  onPageSizeChange: (size: number) => void;
  buttonClassName?: string;
  entriesLabel?: boolean;
}) {
  const [busy, setBusy] = useState<ExportAction | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  const showToast = (text: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ text, tone });
    window.setTimeout(() => setToast(null), 2800);
  };

  const onExport = async (action: ExportAction) => {
    if (busy) return;
    setBusy(action);
    try {
      const rows = await loadRows();
      const result = await runListExport(action, { dashboard, title, columns, rows });
      showToast(result.message, 'ok');
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Export failed';
      showToast(detail, 'err');
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <div className="flex items-center gap-1.5 text-xs text-slate-600">
        <span>Show</span>
        <select
          value={pageSize}
          onChange={(event) => onPageSizeChange(Number(event.target.value))}
          className="bg-white border border-slate-300 rounded px-2 py-1 text-xs font-semibold focus:outline-none"
          aria-label="Rows per page"
        >
          {PAGE_SIZE_OPTIONS.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
          <option value={ALL_PAGE_SIZE}>All</option>
        </select>
        {entriesLabel ? <span>entries</span> : null}
      </div>
      <div className="flex items-center gap-1">
        {ACTIONS.map((action) => (
          <button
            key={action.id}
            type="button"
            disabled={busy !== null}
            onClick={() => onExport(action.id)}
            className={`${buttonClassName} disabled:opacity-60 disabled:cursor-wait`}
          >
            {action.label}
          </button>
        ))}
      </div>
      {toast ? (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-[70] px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold border ${
            toast.tone === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {toast.text}
        </div>
      ) : null}
    </>
  );
}
