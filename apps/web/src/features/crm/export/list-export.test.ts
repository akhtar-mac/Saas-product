import { describe, expect, it } from 'vitest';
import { exportFileName, fetchAllPages, standardCrmColumns, toCsv, toTsv } from './list-export';

interface Sample {
  name: string;
  phone: string;
  service: string;
  assignTo: string;
  assignBy: string;
  status: string;
}

const columns = standardCrmColumns<Sample>({
  customerName: (row) => row.name,
  phone: (row) => row.phone,
  taskOrService: (row) => row.service,
  assignedTo: (row) => row.assignTo,
  assignedBy: (row) => row.assignBy,
  status: (row) => row.status,
});

const rows: Sample[] = [
  {
    name: 'राजेश शर्मा',
    phone: '09876543210',
    service: 'GST Registration',
    assignTo: 'Priya Kulkarni',
    assignBy: 'Amit Deshmukh',
    status: 'Work In Progress',
  },
];

describe('list export', () => {
  it('keeps the operations column order and a blank Action cell', () => {
    const tsv = toTsv(columns, rows);
    const [header, line] = tsv.split('\n');
    expect(header.split('\t')).toEqual([
      'Customer Name',
      'Phone No',
      'Task / Service Name',
      'Assigned To',
      'Assigned By',
      'Status',
      'Action',
    ]);
    expect(line.endsWith('\t')).toBe(true);
    expect(line.split('\t')[6]).toBe('');
    expect(line.startsWith('राजेश शर्मा\t')).toBe(true);
  });

  it('writes a UTF-8 BOM and keeps phone numbers as Excel text', () => {
    const csv = toCsv(columns, rows);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('राजेश शर्मा');
    expect(csv).toContain('"=""09876543210"""');
    expect(csv).not.toContain('9.87654');
  });

  it('names files with the dashboard and the date', () => {
    const stamp = new Date('2026-12-08T08:30:00.000Z');
    expect(exportFileName('Operations Customers', 'xlsx', stamp)).toBe(
      'operations-customers-2026-12-08.xlsx'
    );
  });

  it('fetches every server page that matches the query', async () => {
    const pages = [[{ id: 1 }, { id: 2 }], [{ id: 3 }, { id: 4 }], [{ id: 5 }]];
    const seen: string[] = [];
    const all = await fetchAllPages<{ id: number }>({
      limit: 2,
      urlForPage: (page, limit) => {
        seen.push(`${page}:${limit}`);
        return `https://export.test/rows?page=${page}&limit=${limit}`;
      },
      fetchImpl: async () =>
        ({
          ok: true,
          json: async () => ({}),
        }) as Response,
      readPage: () => {
        const rows = pages.shift() || [];
        return { rows, total: 5 };
      },
    });
    expect(seen).toEqual(['1:2', '2:2', '3:2']);
    expect(all.map((row) => row.id)).toEqual([1, 2, 3, 4, 5]);
  });
});
