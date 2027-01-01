import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useAuthStore } from '../../store/auth-store';
import { API_BASE_URL } from '@/lib/api-base';
import { ListExportToolbar } from './export/list-export-toolbar';
import { fetchAllPages, standardCrmColumns } from './export/list-export';

const customerDetailExportColumns = standardCrmColumns<{
  name?: string;
  contact?: string;
  service?: string;
  added_by_name?: string;
}>({
  customerName: (row) => row.name || '',
  phone: (row) => row.contact || '',
  taskOrService: (row) => row.service || '',
  assignedTo: () => '',
  assignedBy: (row) => row.added_by_name || '',
  status: () => '',
});

// Customer Details Page - Customer-centric listing (not order-centric)
export default function CrmCustomerDetailsPage() {
  const { staffUser, staffToken } = useAuthStore();
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchCustomers();
    }, 500); // Debounce search by 500ms
    return () => clearTimeout(timer);
  }, [currentPage, pageSize, searchTerm]);

  const fetchCustomers = async () => {
    try {
      if (searchTerm) {
        setSearchLoading(true);
      } else {
        setLoading(true);
      }
      const limitParam = pageSize === -1 ? 'all' : pageSize;
      const searchParam = searchTerm ? `&search=${encodeURIComponent(searchTerm)}` : '';
      const response = await fetch(
        `${API_BASE_URL}/v1/crm/customer-details-list?limit=${limitParam}&page=${currentPage}${searchParam}`,
        {
          headers: {
            Authorization: `Bearer ${staffToken}`,
          },
        }
      );
      const data = await response.json();
      if (data.success) {
        setCustomers(data.data);
        if (data.total !== undefined) setTotalCount(Number(data.total));
      }
    } catch (error) {
      console.error('Error fetching customers:', error);
    } finally {
      setLoading(false);
      setSearchLoading(false);
    }
  };

  const filteredCustomers = customers; // API already filters

  const showingAll = pageSize < 0;
  const totalPages = showingAll ? 1 : Math.max(1, Math.ceil(totalCount / Math.max(pageSize, 1)));
  const rangeStart = totalCount === 0 ? 0 : showingAll ? 1 : (currentPage - 1) * pageSize + 1;
  const rangeEnd = showingAll ? totalCount : Math.min(currentPage * pageSize, totalCount);
  const displayedCustomers = filteredCustomers;

  if (loading && !searchLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-slate-500">Loading...</div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* ─── Main Card: CUSTOMER DETAILS LIST ─── */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Card Header */}
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#003A66]">
            CUSTOMER DETAILS
          </h2>
          <Link
            to="/crm/operation-manage-customer"
            className="w-8 h-8 rounded-full bg-[#003A66] hover:bg-[#002B4D] text-white flex items-center justify-center shadow-xs transition-colors"
            title="Back to Manage Customer"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
        </div>

        {/* Export Toolbar */}
        <div className="p-3 bg-slate-50/70 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <ListExportToolbar
              dashboard="customer-details"
              title="Customer Details"
              columns={customerDetailExportColumns}
              pageSize={pageSize}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setCurrentPage(1);
              }}
              loadRows={async () => {
                const searchParam = searchTerm ? `&search=${encodeURIComponent(searchTerm)}` : '';
                return fetchAllPages<{
                  name?: string;
                  contact?: string;
                  service?: string;
                  added_by_name?: string;
                }>({
                  init: { headers: { Authorization: `Bearer ${staffToken}` } },
                  urlForPage: (page, limit) =>
                    `${API_BASE_URL}/v1/crm/customer-details-list?limit=${limit}&page=${page}${searchParam}`,
                  readPage: (payload) => {
                    const body = payload as {
                      success?: boolean;
                      data?: {
                        name?: string;
                        contact?: string;
                        service?: string;
                        added_by_name?: string;
                      }[];
                      total?: number;
                      message?: string;
                    };
                    if (!body?.success || !Array.isArray(body.data)) {
                      throw new Error(
                        body?.message || 'Failed to load customer details for export'
                      );
                    }
                    return { rows: body.data, total: Number(body.total ?? body.data.length) };
                  },
                });
              }}
            />
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder="Search Data..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="text-xs bg-white border border-slate-300 rounded px-3 py-1 text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-[#003A66] w-48"
            />
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-[#1E3A8A] text-white uppercase text-[11px] tracking-wider sticky top-0 z-10">
                <th className="py-2.5 px-3 font-bold text-left">Name</th>
                <th className="py-2.5 px-3 font-bold text-left">Mobile</th>
                <th className="py-2.5 px-3 font-bold text-left">Email</th>
                <th className="py-2.5 px-3 font-bold text-left">Password</th>
                <th className="py-2.5 px-3 font-bold text-left">State</th>
                <th className="py-2.5 px-3 font-bold text-left">City</th>
                <th className="py-2.5 px-3 font-bold text-left">Service</th>
                <th className="py-2.5 px-3 font-bold text-left">Amount</th>
                <th className="py-2.5 px-3 font-bold text-left">Added By</th>
                <th className="py-2.5 px-3 font-bold text-left">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading || searchLoading ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-xs text-slate-500">
                    <div className="flex items-center justify-center gap-2">
                      <div className="w-4 h-4 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
                      {searchLoading
                        ? 'Searching...'
                        : 'Loading live SQL customer records from database...'}
                    </div>
                  </td>
                </tr>
              ) : displayedCustomers.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-xs text-slate-400">
                    No customers found matching your filter.
                  </td>
                </tr>
              ) : (
                displayedCustomers.map((customer, idx) => (
                  <tr
                    key={customer.id || idx}
                    className={
                      idx % 2 === 0
                        ? 'bg-white hover:bg-sky-50/40'
                        : 'bg-[#F9FAFB] hover:bg-sky-50/40'
                    }
                  >
                    <td className="py-2.5 px-3 font-medium text-slate-900">
                      {customer.name || '-'}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700">
                      {customer.contact || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{customer.email || '-'}</td>
                    <td className="py-2.5 px-3 text-slate-600">{customer.password || '-'}</td>
                    <td className="py-2.5 px-3 text-slate-600">{customer.state || '-'}</td>
                    <td className="py-2.5 px-3 text-slate-600">{customer.city || '-'}</td>
                    <td className="py-2.5 px-3 text-slate-800 font-medium">
                      {customer.service || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{customer.service_price || '-'}</td>
                    <td className="py-2.5 px-3 text-slate-600">{customer.added_by_name || '-'}</td>
                    <td className="py-2.5 px-3 text-slate-600">
                      {customer.date ? new Date(customer.date).toLocaleDateString('en-GB') : '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="p-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>
            Showing {rangeStart} to {rangeEnd} of {totalCount} entries
          </span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
              disabled={currentPage === 1 || showingAll}
              className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Previous
            </button>
            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
              const pageNum = i + 1;
              return (
                <button
                  key={pageNum}
                  onClick={() => setCurrentPage(pageNum)}
                  className={`px-2.5 py-1 rounded ${
                    currentPage === pageNum
                      ? 'bg-[#1E3A8A] text-white font-bold'
                      : 'border border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  {pageNum}
                </button>
              );
            })}
            {totalPages > 5 && <span className="px-1 text-slate-400">...</span>}
            {totalPages > 5 && (
              <button
                onClick={() => setCurrentPage(totalPages)}
                className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
              >
                {totalPages}
              </button>
            )}
            <button
              onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
              disabled={currentPage === totalPages || showingAll}
              className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
