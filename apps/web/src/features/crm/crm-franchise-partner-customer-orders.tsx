import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/store/auth-store';
import { API_BASE_URL } from '@/lib/api-base';
import { Search, RefreshCw, UserPlus } from 'lucide-react';
import FranchiseCustomerOrderModal from './components/franchise-customer-order-modal';

const TYPE_BADGES: Record<number, { label: string; cls: string }> = {
  1: { label: 'Basic', cls: 'bg-emerald-100 text-emerald-700' },
  2: { label: 'Standard', cls: 'bg-slate-200 text-slate-700' },
  3: { label: 'Premium', cls: 'bg-amber-100 text-amber-700' },
  4: { label: 'Diamond', cls: 'bg-red-100 text-red-700' },
};

const APPROVE_BADGES: Record<number, { label: string; cls: string }> = {
  0: { label: 'Pending', cls: 'bg-amber-100 text-amber-700' },
  1: { label: 'Approved', cls: 'bg-emerald-100 text-emerald-700' },
  2: { label: 'Rejected', cls: 'bg-red-100 text-red-700' },
};

const inr = (n: any) => `Rs. ${Number(n || 0).toLocaleString('en-IN')}`;

function fmtDate(d: any) {
  if (!d) return 'N/A';
  const dt = new Date(String(d).replace(' ', 'T'));
  if (isNaN(dt.getTime())) return 'N/A';
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  return `${dd}-${mm}-${dt.getFullYear()}`;
}

export default function CrmFranchisePartnerCustomerOrders() {
  const { staffToken } = useAuthStore();
  const navigate = useNavigate();
  const [rows, setRows] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const limit = 20;

  // Filters — same as old customer_orders page (category, package type, approve status)
  const [filterCategory, setFilterCategory] = useState('0');
  const [filterType, setFilterType] = useState('0');
  const [filterStatus, setFilterStatus] = useState('');

  const [orderOpen, setOrderOpen] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setCurrentPage(1);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    fetchOrders();
  }, [debouncedSearch, currentPage, filterCategory, filterType, filterStatus]);

  useEffect(() => {
    fetchCategories();
  }, []);

  const headers = () => ({ Authorization: `Bearer ${staffToken}` });

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(currentPage),
        limit: String(limit),
        category_id: filterCategory,
        package_type: filterType,
      });
      if (filterStatus !== '') params.set('status', filterStatus);
      if (debouncedSearch) params.set('search', debouncedSearch);
      const res = await fetch(`${API_BASE_URL}/v1/crm/franchise-employee-orders?${params}`, {
        headers: headers(),
      });
      const data = await res.json();
      if (data.success) {
        setRows(data.data);
        setTotal(data.pagination.total);
        setTotalPages(data.pagination.totalPages);
      }
    } catch (error) {
      console.error('Error fetching orders:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchCategories = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/v1/crm/categories`, { headers: headers() });
      const data = await res.json();
      if (data.success) setCategories(data.data || []);
    } catch (error) {
      console.error('Error fetching categories:', error);
    }
  };

  const openService = (row: any) => {
    // Old flow: service click → franchise-single-service page (chat + timeline + docs)
    navigate(
      `/crm/franchise-single-service-fm?service_id=${row.service_id || row.cp_title}&customer_id=${row.customer_id}`
    );
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-[#FCFCFD]">
          <div className="flex items-center gap-2.5">
            <h6 className="text-sm font-bold text-slate-800">Customer Orders</h6>
            <span className="text-[11px] text-slate-400">{total.toLocaleString()} orders</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={filterCategory}
              onChange={(e) => {
                setFilterCategory(e.target.value);
                setCurrentPage(1);
              }}
              className="h-9 px-3 text-xs font-semibold border border-slate-200 rounded-lg bg-white text-slate-700"
            >
              <option value="0">All Categories</option>
              {categories.map((c) => (
                <option key={c.category_id} value={c.category_id}>
                  {c.category_name}
                </option>
              ))}
            </select>
            <select
              value={filterType}
              onChange={(e) => {
                setFilterType(e.target.value);
                setCurrentPage(1);
              }}
              className="h-9 px-3 text-xs font-semibold border border-slate-200 rounded-lg bg-white text-slate-700"
            >
              <option value="0">All Types</option>
              <option value="1">Basic</option>
              <option value="2">Standard</option>
              <option value="3">Premium</option>
              <option value="4">Diamond</option>
            </select>
            <select
              value={filterStatus}
              onChange={(e) => {
                setFilterStatus(e.target.value);
                setCurrentPage(1);
              }}
              className="h-9 px-3 text-xs font-semibold border border-slate-200 rounded-lg bg-white text-slate-700"
            >
              <option value="">All Status</option>
              <option value="0">Pending</option>
              <option value="1">Approved</option>
              <option value="2">Rejected</option>
            </select>
            <button
              onClick={() => setOrderOpen(true)}
              className="h-9 px-3 text-xs font-bold text-white bg-[#1B365D] rounded-lg hover:bg-[#14304f] flex items-center gap-1.5"
            >
              <UserPlus className="w-4 h-4" /> Add New Order
            </button>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search name, contact, service..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-9 w-56 pl-9 pr-3 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20 bg-white"
              />
            </div>
            <button
              onClick={fetchOrders}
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

        <div className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-280px)]">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 z-10">
              <tr>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider w-10">
                  #
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Name
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Mobile
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Category
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Service
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Type
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Total
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Paid
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Unpaid
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Due
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Approve
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={11} className="px-4 py-10 text-center text-sm text-slate-500">
                    Loading orders...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-10 text-center text-sm text-slate-500">
                    No orders found
                  </td>
                </tr>
              ) : (
                rows.map((r, idx) => {
                  const typeInfo = TYPE_BADGES[Number(r.cp_type)];
                  const approveInfo =
                    APPROVE_BADGES[Number(r.is_approve ?? 0)] || APPROVE_BADGES[0];
                  const unpaid = Number(r.emi_unpaid_amount || 0);
                  return (
                    <tr
                      key={`${r.order_id}-${r.customer_id}`}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="px-3 py-2.5 text-xs text-slate-400">
                        {(currentPage - 1) * limit + idx + 1}
                      </td>
                      <td className="px-3 py-2.5">
                        <button
                          onClick={() => openService(r)}
                          className="text-sm font-semibold text-[#1B365D] hover:underline text-left"
                        >
                          {r.name || 'N/A'}
                        </button>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-600">{r.contact || 'N/A'}</td>
                      <td className="px-3 py-2.5 text-xs text-slate-600">
                        {r.category_name || 'N/A'}
                      </td>
                      <td className="px-3 py-2.5">
                        <button
                          onClick={() => openService(r)}
                          className="text-xs font-medium text-[#1B365D] hover:underline text-left"
                        >
                          {r.service_name || 'N/A'}
                        </button>
                      </td>
                      <td className="px-3 py-2.5">
                        {typeInfo ? (
                          <span
                            className={`px-2 py-1 rounded text-[11px] font-semibold ${typeInfo.cls}`}
                          >
                            {typeInfo.label}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-700 font-medium">
                        {inr(r.emi_total_amount ?? r.order_total)}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-emerald-600 font-medium">
                        {inr(r.emi_paid_amount)}
                      </td>
                      <td className="px-3 py-2.5 text-xs">
                        {unpaid > 0 && r.link_url ? (
                          <a
                            href={r.link_url}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2 py-1 rounded text-[11px] font-semibold bg-sky-100 text-sky-700 hover:bg-sky-200"
                          >
                            Pay {inr(unpaid)}
                          </a>
                        ) : unpaid > 0 ? (
                          <span className="text-red-600 font-medium">{inr(unpaid)}</span>
                        ) : (
                          <span className="px-2 py-1 rounded text-[11px] font-semibold bg-slate-100 text-slate-500">
                            No Due
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-600">
                        {fmtDate(r.emi_due_date)}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`px-2 py-1 rounded text-[11px] font-semibold ${approveInfo.cls}`}
                        >
                          {approveInfo.label}
                        </span>
                      </td>
                    </tr>
                  );
                })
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

      {/* Add New Order — category → package → customer form (old addCustomer modal) */}
      <FranchiseCustomerOrderModal
        open={orderOpen}
        onClose={() => setOrderOpen(false)}
        onSuccess={fetchOrders}
        categories={categories}
        title="Add New Order"
      />
    </div>
  );
}
