import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { API_BASE_URL } from '@/lib/api-base';
import { Search, RefreshCw } from 'lucide-react';

function fmtDate(d: any) {
  if (!d) return 'N/A';
  const dt = new Date(String(d).replace(' ', 'T'));
  if (isNaN(dt.getTime())) return 'N/A';
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  return `${dd}-${mm}-${dt.getFullYear()}`;
}

export default function CrmFranchisePartnerManageInquiries() {
  const { staffToken } = useAuthStore();
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const limit = 20;

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setCurrentPage(1);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    fetchInquiries();
  }, [debouncedSearch, currentPage]);

  const fetchInquiries = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(currentPage), limit: String(limit) });
      if (debouncedSearch) params.set('search', debouncedSearch);
      const res = await fetch(`${API_BASE_URL}/v1/crm/franchise-employee-inquiries?${params}`, {
        headers: { Authorization: `Bearer ${staffToken}` },
      });
      const data = await res.json();
      if (data.success) {
        setRows(data.data);
        setTotal(data.pagination.total);
        setTotalPages(data.pagination.totalPages);
      }
    } catch (error) {
      console.error('Error fetching inquiries:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-[#FCFCFD]">
          <div className="flex items-center gap-2.5">
            <h6 className="text-sm font-bold text-slate-800">Manage Inquiries</h6>
            <span className="text-[11px] text-slate-400">{total.toLocaleString()} inquiries</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search name, email, contact, query..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-9 w-72 pl-9 pr-3 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20 bg-white"
              />
            </div>
            <button
              onClick={fetchInquiries}
              className="btn-multicolor w-9 h-9 shadow-2xs flex items-center justify-center"
              style={
                {
                  '--c-base': '#64748B',
                  '--c-light': '#94A3B8',
                  '--c-dark': '#334155',
                } as React.CSSProperties
              }
              title="Refresh"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider w-10">
                  #
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Name
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Email
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Contact
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  State
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  City
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Service
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Query
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Date
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-sm text-slate-500">
                    Loading inquiries...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-sm text-slate-500">
                    No inquiries found
                  </td>
                </tr>
              ) : (
                rows.map((r, idx) => (
                  <tr key={r.inq_id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-3 py-2.5 text-xs text-slate-400">
                      {(currentPage - 1) * limit + idx + 1}
                    </td>
                    <td className="px-3 py-2.5 text-xs font-semibold text-slate-700">
                      {r.name || 'N/A'}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">{r.email || 'N/A'}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">{r.contact || 'N/A'}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">{r.state || 'N/A'}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">{r.city || 'N/A'}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">
                      {r.service_name || 'N/A'}
                    </td>
                    <td
                      className="px-3 py-2.5 text-xs text-slate-600 max-w-[240px] truncate"
                      title={r.cust_query}
                    >
                      {r.cust_query || '—'}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">{fmtDate(r.inq_date)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between">
            <span className="text-[11px] text-slate-500">
              Showing {((currentPage - 1) * limit + 1).toLocaleString()} to{' '}
              {Math.min(currentPage * limit, total).toLocaleString()} of {total.toLocaleString()}
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="h-8 px-3 text-xs font-semibold border border-slate-200 rounded-lg disabled:opacity-40 hover:bg-slate-50"
              >
                Previous
              </button>
              <span className="text-xs text-slate-600">
                Page {currentPage} of {totalPages}
              </span>
              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="h-8 px-3 text-xs font-semibold border border-slate-200 rounded-lg disabled:opacity-40 hover:bg-slate-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
