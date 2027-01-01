/**
 * Shared list export used by every CRM toolbar (Copy, Excel, CSV, PDF, Print).
 * Phone columns stay text so Excel keeps leading zeros and avoids scientific notation.
 * The Action column is always blank so staff can fill it in by hand.
 */

export interface ExportColumn<T> {
  header: string;
  value: (row: T) => string | number | null | undefined;
  /** Force a text cell (phone numbers). */
  text?: boolean;
}

export type ExportAction = 'copy' | 'excel' | 'csv' | 'pdf' | 'print';

export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

/** Page size sent to the toolbar. Negative means "All". */
export const ALL_PAGE_SIZE = -1;

const ACTION_HEADER = 'Action';

export function standardCrmColumns<T>(pick: {
  customerName: (row: T) => string | number | null | undefined;
  phone: (row: T) => string | number | null | undefined;
  taskOrService: (row: T) => string | number | null | undefined;
  assignedTo: (row: T) => string | number | null | undefined;
  assignedBy: (row: T) => string | number | null | undefined;
  status: (row: T) => string | number | null | undefined;
}): ExportColumn<T>[] {
  return [
    { header: 'Customer Name', value: pick.customerName },
    { header: 'Phone No', value: pick.phone, text: true },
    { header: 'Task / Service Name', value: pick.taskOrService },
    { header: 'Assigned To', value: pick.assignedTo },
    { header: 'Assigned By', value: pick.assignedBy },
    { header: 'Status', value: pick.status },
    { header: ACTION_HEADER, value: () => '' },
  ];
}

export function withBlankAction<T>(columns: ExportColumn<T>[]): ExportColumn<T>[] {
  if (columns.some((col) => col.header === ACTION_HEADER)) return columns;
  return [...columns, { header: ACTION_HEADER, value: () => '' }];
}

export function cellText(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  return String(value);
}

export function exportStamp(date = new Date(), timeZone = 'Asia/Kolkata'): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function exportTitleDate(date = new Date(), timeZone = 'Asia/Kolkata'): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function exportFileName(dashboard: string, ext: string, date = new Date()): string {
  const slug = dashboard
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'export'}-${exportStamp(date)}.${ext.replace(/^\./, '')}`;
}

export function buildMatrix<T>(columns: ExportColumn<T>[], rows: T[]): string[][] {
  const cols = withBlankAction(columns);
  const header = cols.map((col) => col.header);
  const body = rows.map((row) => cols.map((col) => cellText(col.value(row))));
  return [header, ...body];
}

function csvField(value: string, asText: boolean): string {
  if (asText && value !== '') {
    const safe = value.replace(/"/g, '""');
    return `"=""${safe}"""`;
  }
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

/** UTF-8 CSV with a BOM so Excel opens Marathi and Hindi names correctly. */
export function toCsv<T>(columns: ExportColumn<T>[], rows: T[]): string {
  const cols = withBlankAction(columns);
  const lines = [
    cols.map((col) => csvField(col.header, false)).join(','),
    ...rows.map((row) =>
      cols.map((col) => csvField(cellText(col.value(row)), Boolean(col.text))).join(',')
    ),
  ];
  return `\uFEFF${lines.join('\r\n')}`;
}

export function toTsv<T>(columns: ExportColumn<T>[], rows: T[]): string {
  const matrix = buildMatrix(columns, rows);
  return matrix
    .map((line) => line.map((cell) => cell.replace(/\t/g, ' ').replace(/\r?\n/g, ' ')).join('\t'))
    .join('\n');
}

export interface PageResult<T> {
  rows: T[];
  total?: number;
}

/**
 * Walk every server page that matches the current query.
 * Stops when a short page comes back, the reported total is reached, or the cap is hit.
 */
export async function fetchAllPages<T>(options: {
  urlForPage: (page: number, limit: number) => string;
  init?: RequestInit;
  limit?: number;
  maxPages?: number;
  fetchImpl?: typeof fetch;
  readPage: (payload: unknown) => PageResult<T>;
}): Promise<T[]> {
  const limit = options.limit ?? 200;
  const maxPages = options.maxPages ?? 200;
  const fetchImpl = options.fetchImpl ?? fetch;
  const collected: T[] = [];
  let total = Number.POSITIVE_INFINITY;

  for (let page = 1; page <= maxPages && collected.length < total; page += 1) {
    const response = await fetchImpl(options.urlForPage(page, limit), options.init);
    if (!response.ok) {
      throw new Error(`Export request failed (${response.status})`);
    }
    const payload: unknown = await response.json();
    const parsed = options.readPage(payload);
    if (typeof parsed.total === 'number' && Number.isFinite(parsed.total)) {
      total = parsed.total;
    }
    if (!parsed.rows.length) break;
    collected.push(...parsed.rows);
    if (parsed.rows.length < limit) break;
  }

  return collected;
}

function htmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function printDocumentHtml(options: {
  title: string;
  dateLabel: string;
  columns: string[];
  rows: string[][];
}): string {
  const actionIndex = options.columns.findIndex((header) => header === ACTION_HEADER);
  const head = options.columns
    .map(
      (header, index) =>
        `<th class="${index === actionIndex ? 'action' : ''}">${htmlEscape(header)}</th>`
    )
    .join('');
  const body = options.rows
    .map((row) => {
      const cells = options.columns
        .map((_, index) => {
          const value = row[index] ?? '';
          const cls = index === actionIndex ? ' class="action"' : '';
          return `<td${cls}>${htmlEscape(value)}</td>`;
        })
        .join('');
      return `<tr>${cells}</tr>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${htmlEscape(options.title)}</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; }
    body { margin: 0; color: #0f172a; font-family: "Nirmala UI", "Noto Sans Devanagari", "Mangal", Arial, sans-serif; }
    h1 { margin: 0 0 4px; font-size: 16px; color: #003A66; }
    p.meta { margin: 0 0 12px; font-size: 11px; color: #475569; }
    table { border-collapse: collapse; width: 100%; font-size: 11px; }
    th { background: #1E3A8A; color: #fff; text-align: left; padding: 6px 8px; font-weight: 700; }
    td { border: 1px solid #cbd5e1; padding: 6px 8px; vertical-align: top; }
    tr:nth-child(even) td { background: #f8fafc; }
    th.action, td.action { min-width: 160px; width: 160px; }
    td.action { height: 28px; }
  </style>
</head>
<body>
  <h1>${htmlEscape(options.title)}</h1>
  <p class="meta">${htmlEscape(options.dateLabel)} · ${options.rows.length} rows</p>
  <table>
    <thead><tr>${head}</tr></thead>
    <tbody>${body}</tbody>
  </table>
</body>
</html>`;
}

async function workbookBlob<T>(
  columns: ExportColumn<T>[],
  rows: T[],
  sheetName: string
): Promise<Blob> {
  const XLSX = await import('xlsx');
  const cols = withBlankAction(columns);
  const matrix = buildMatrix(cols, rows);
  const sheet = XLSX.utils.aoa_to_sheet(matrix);
  rows.forEach((row, rowIndex) => {
    cols.forEach((col, colIndex) => {
      if (!col.text) return;
      const address = XLSX.utils.encode_cell({ r: rowIndex + 1, c: colIndex });
      sheet[address] = { t: 's', v: cellText(col.value(row)), z: '@' };
    });
  });
  sheet['!cols'] = cols.map((col) => ({
    wch: col.header === ACTION_HEADER ? 36 : Math.min(42, Math.max(col.header.length + 2, 16)),
  }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, sheetName.slice(0, 31) || 'Export');
  const buffer = XLSX.write(book, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

async function pdfBlob<T>(options: {
  columns: ExportColumn<T>[];
  rows: T[];
  title: string;
  dateLabel: string;
}): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const autoTableMod = await import('jspdf-autotable');
  const autoTableExport = autoTableMod.default as
    | ((doc: InstanceType<typeof jsPDF>, options: Record<string, unknown>) => void)
    | { default?: (doc: InstanceType<typeof jsPDF>, options: Record<string, unknown>) => void };
  const autoTable =
    typeof autoTableExport === 'function' ? autoTableExport : autoTableExport.default;
  if (typeof autoTable !== 'function') throw new Error('Could not load the PDF table plugin');
  const cols = withBlankAction(options.columns);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(0, 58, 102);
  doc.text(options.title, 10, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`${options.dateLabel}  ·  ${options.rows.length} rows`, 10, 18);

  const actionIndex = cols.findIndex((col) => col.header === ACTION_HEADER);
  const columnStyles: Record<number, { cellWidth: number; minCellHeight: number }> = {};
  if (actionIndex >= 0) columnStyles[actionIndex] = { cellWidth: 48, minCellHeight: 9 };

  autoTable(doc, {
    startY: 22,
    margin: { left: 8, right: 8 },
    head: [cols.map((col) => col.header)],
    body: options.rows.map((row) => cols.map((col) => cellText(col.value(row)))),
    styles: { fontSize: 8, cellPadding: 1.6, overflow: 'linebreak', textColor: [15, 23, 42] },
    headStyles: { fillColor: [30, 58, 138], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles,
  });

  return doc.output('blob');
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function copyWithSelection(text: string) {
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', 'true');
  area.style.position = 'fixed';
  area.style.top = '0';
  area.style.left = '0';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.focus();
  area.select();
  const ok = document.execCommand('copy');
  area.remove();
  if (!ok) throw new Error('Clipboard is not available');
}

async function copyText(text: string) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
  } catch {
    /* The async clipboard API rejects without a focused permission grant. */
  }
  copyWithSelection(text);
}

export async function runListExport<T>(
  action: ExportAction,
  options: {
    dashboard: string;
    title: string;
    columns: ExportColumn<T>[];
    rows: T[];
    now?: Date;
  }
): Promise<{ count: number; message: string }> {
  const now = options.now ?? new Date();
  const dateLabel = exportTitleDate(now);
  const count = options.rows.length;
  const cols = withBlankAction(options.columns);

  if (action === 'copy') {
    await copyText(toTsv(cols, options.rows));
    return { count, message: `Copied ${count} rows` };
  }

  if (action === 'csv') {
    const filename = exportFileName(options.dashboard, 'csv', now);
    downloadBlob(
      new Blob([toCsv(cols, options.rows)], { type: 'text/csv;charset=utf-8' }),
      filename
    );
    return { count, message: `Downloaded ${filename}` };
  }

  if (action === 'excel') {
    const filename = exportFileName(options.dashboard, 'xlsx', now);
    downloadBlob(await workbookBlob(cols, options.rows, options.title), filename);
    return { count, message: `Downloaded ${filename}` };
  }

  if (action === 'pdf') {
    const filename = exportFileName(options.dashboard, 'pdf', now);
    downloadBlob(
      await pdfBlob({ columns: cols, rows: options.rows, title: options.title, dateLabel }),
      filename
    );
    return { count, message: `Downloaded ${filename}` };
  }

  const matrix = buildMatrix(cols, options.rows);
  const html = printDocumentHtml({
    title: options.title,
    dateLabel,
    columns: matrix[0],
    rows: matrix.slice(1),
  });
  const popup = window.open('', '_blank', 'width=1100,height=800');
  if (!popup) throw new Error('Allow pop-ups to print this list');
  popup.document.open();
  popup.document.write(html);
  popup.document.close();
  popup.onload = () => popup.print();
  window.setTimeout(() => {
    try {
      popup.focus();
      popup.print();
    } catch {
      /* the load handler already printed */
    }
  }, 250);
  return { count, message: `Print view opened for ${count} rows` };
}
