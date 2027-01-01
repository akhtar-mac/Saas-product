import { useEffect, useMemo, useState } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { API_BASE_URL } from '@/lib/api-base';
import { Plus, Pencil, RefreshCw, X, Search } from 'lucide-react';

export default function CrmFranchiseServiceDocuments() {
  const { staffToken } = useAuthStore();
  const [items, setItems] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const limit = 15;
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({ s_id: '', sd_name: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/v1/crm/service-documents`, {
        headers: { Authorization: `Bearer ${staffToken}` },
      });
      const data = await response.json();
      if (data.success) {
        setItems(data.data.items || []);
        setServices(data.data.services || []);
      }
    } catch (err) {
      console.error('Error fetching service documents:', err);
    } finally {
      setLoading(false);
    }
  };

  const openAddModal = () => {
    setForm({ s_id: '', sd_name: '' });
    setError(null);
    setShowAddModal(true);
  };

  const openEditModal = (item: any) => {
    setEditing(item);
    setForm({ s_id: String(item.s_id), sd_name: item.sd_name });
    setError(null);
    setShowEditModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.s_id || !form.sd_name.trim()) {
      setError('Please select a service and enter document name');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const isEdit = showEditModal;
      const url = isEdit
        ? `${API_BASE_URL}/v1/crm/service-documents/${editing.id}`
        : `${API_BASE_URL}/v1/crm/service-documents`;
      const response = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: {
          Authorization: `Bearer ${staffToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ s_id: Number(form.s_id), sd_name: form.sd_name.trim() }),
      });
      const data = await response.json();
      if (data.success) {
        setShowAddModal(false);
        setShowEditModal(false);
        fetchData();
      } else {
        setError(data.error || 'Something went wrong');
      }
    } catch (err) {
      setError('Failed to save. Please try again.');
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const selectedServiceName =
    services.find((s) => String(s.service_id) === form.s_id)?.service_name || '';

  // Client-side search across ALL loaded records + pagination
  const filteredItems = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return items;
    return items.filter(
      (item) =>
        (item.service_name || '').toLowerCase().includes(term) ||
        (item.sd_name || '').toLowerCase().includes(term)
    );
  }, [items, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / limit));
  const paginatedItems = filteredItems.slice((currentPage - 1) * limit, currentPage * limit);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  const modal = (isEdit: boolean) => (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
      onClick={() => (isEdit ? setShowEditModal(false) : setShowAddModal(false))}
    >
      <div
        className="bg-white rounded-xl w-full max-w-md shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h3 className="font-semibold text-slate-900">
            {isEdit ? 'Edit Service Document' : 'Add Service Document'}
          </h3>
          <button
            onClick={() => (isEdit ? setShowEditModal(false) : setShowAddModal(false))}
            className="p-1 hover:bg-slate-100 rounded-lg"
          >
            <X className="w-5 h-5 text-slate-500" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-3 py-2">
              {error}
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Service</label>
            {isEdit ? (
              <input
                type="text"
                value={selectedServiceName}
                readOnly
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50 text-slate-500 text-sm"
              />
            ) : (
              <select
                value={form.s_id}
                onChange={(e) => setForm({ ...form, s_id: e.target.value })}
                required
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B365D] text-sm"
              >
                <option value="">Select Service</option>
                {services.map((s) => (
                  <option key={s.service_id} value={s.service_id}>
                    {s.service_name}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Document Name</label>
            <input
              type="text"
              value={form.sd_name}
              onChange={(e) => setForm({ ...form, sd_name: e.target.value })}
              required
              placeholder="e.g. PAN Card, Aadhaar Card"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B365D] text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => (isEdit ? setShowEditModal(false) : setShowAddModal(false))}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-[#1B365D] rounded-lg hover:bg-[#142a4a] disabled:opacity-50"
            >
              {saving ? 'Saving...' : isEdit ? 'Update' : 'Add'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Service Documents</h1>
          <p className="text-sm text-slate-500 mt-1">
            {filteredItems.length} of {items.length} document requirements
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchData}
            className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 text-sm font-medium text-slate-700"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
          <button
            onClick={openAddModal}
            className="flex items-center gap-2 px-4 py-2 bg-[#1B365D] text-white rounded-lg hover:bg-[#142a4a] text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            Add New
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input
          type="text"
          placeholder="Search by service name or document name..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pl-10 pr-4 py-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B365D] focus:border-transparent text-sm"
        />
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider w-16">
                  #
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  Service Name
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  Required Documents
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider w-24">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                    Loading...
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                    {searchTerm ? 'No matching documents found' : 'No service documents found'}
                  </td>
                </tr>
              ) : (
                paginatedItems.map((item, index) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-sm text-slate-500">
                      {(currentPage - 1) * limit + index + 1}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-900 font-medium">
                      {item.service_name || 'Unknown Service'}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600">{item.sd_name}</td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => openEditModal(item)}
                        className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-[#1B365D] rounded-lg hover:bg-[#142a4a]"
                      >
                        <Pencil className="w-3 h-3" />
                        Edit
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {filteredItems.length > 0 && (
          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between">
            <div className="text-sm text-slate-500">
              Showing {(currentPage - 1) * limit + 1} to{' '}
              {Math.min(currentPage * limit, filteredItems.length)} of {filteredItems.length}{' '}
              documents
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                disabled={currentPage === 1}
                className="px-3 py-1.5 text-sm border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <span className="text-sm text-slate-600">
                Page {currentPage} of {totalPages}
              </span>
              <button
                onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                disabled={currentPage === totalPages}
                className="px-3 py-1.5 text-sm border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {showAddModal && modal(false)}
      {showEditModal && modal(true)}
    </div>
  );
}
