import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { API_BASE_URL } from '@/lib/api-base';
import { canSeeLastLoginColumn, fmtIST } from '@/features/crm/access/access-api';
import { Search, RefreshCw, Plus, Pencil, Trash2, X, Copy, Link2 } from 'lucide-react';

interface FranchiseEmployee {
  id: number;
  username: string;
  email: string;
  contact: string;
  status: number;
  is_online: number;
  user_date: string;
  last_login_at?: string | null;
  added_by_name: string;
  ref_code: string;
  ref_url: string;
}

const emptyForm = { username: '', email: '', contact: '', password: '' };

export default function CrmFranchiseManageEmployee() {
  const { staffToken, activeRole } = useAuthStore();
  const showLastLogin = canSeeLastLoginColumn(activeRole);
  const [employees, setEmployees] = useState<FranchiseEmployee[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FranchiseEmployee | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<FranchiseEmployee | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [linkEmployee, setLinkEmployee] = useState<FranchiseEmployee | null>(null);

  const headers = () => ({
    Authorization: `Bearer ${staffToken}`,
    'Content-Type': 'application/json',
  });

  const fetchEmployees = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/v1/crm/franchise-manage-employee`, {
        headers: headers(),
      });
      const data = await res.json();
      if (data.success) setEmployees(data.data || []);
    } catch (e) {
      console.error('Error fetching franchise employees:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEmployees();
  }, []);

  const filtered = employees.filter((e) => {
    const q = searchTerm.toLowerCase();
    return (
      !q ||
      (e.username || '').toLowerCase().includes(q) ||
      (e.email || '').toLowerCase().includes(q) ||
      (e.contact || '').includes(q)
    );
  });

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm);
    setError('');
    setModalOpen(true);
  };

  const openEdit = (e: FranchiseEmployee) => {
    setEditing(e);
    setForm({
      username: e.username || '',
      email: e.email || '',
      contact: e.contact || '',
      password: '',
    });
    setError('');
    setModalOpen(true);
  };

  const saveEmployee = async () => {
    setSaving(true);
    setError('');
    try {
      const url = editing
        ? `${API_BASE_URL}/v1/crm/franchise-manage-employee/${editing.id}`
        : `${API_BASE_URL}/v1/crm/franchise-manage-employee`;
      const res = await fetch(url, {
        method: editing ? 'PUT' : 'POST',
        headers: headers(),
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (data.success) {
        setModalOpen(false);
        setSuccessMsg(
          editing
            ? 'Franchise partner updated successfully'
            : `Franchise partner added successfully${data.ref_url ? ` — Inquiry Link: ${data.ref_url}` : ''}`
        );
        fetchEmployees();
        setTimeout(() => setSuccessMsg(''), 6000);
      } else {
        setError(data.error || 'Something went wrong');
      }
    } catch (e) {
      setError('Request failed');
    } finally {
      setSaving(false);
    }
  };

  const deleteEmployee = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `${API_BASE_URL}/v1/crm/franchise-manage-employee/${deleteTarget.id}`,
        {
          method: 'DELETE',
          headers: headers(),
        }
      );
      const data = await res.json();
      if (data.success) {
        setDeleteTarget(null);
        fetchEmployees();
      }
    } catch (e) {
      console.error('Delete failed:', e);
    } finally {
      setDeleting(false);
    }
  };

  const fmtDate = (d: string) => {
    if (!d) return '—';
    const dt = new Date(d);
    return isNaN(dt.getTime()) ? '—' : dt.toLocaleDateString('en-GB');
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-800">Manage Franchise Employee's</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {employees.length} franchise partners registered
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search name, email, mobile..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-9 w-64 pl-9 pr-3 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20 bg-white"
            />
          </div>
          <button
            onClick={fetchEmployees}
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
          <button
            onClick={openAdd}
            className="flex items-center gap-1.5 h-9 px-4 text-xs font-bold rounded-lg bg-[#A40032] text-white hover:bg-[#8a0029] transition-colors"
          >
            <Plus className="w-4 h-4" /> Add New
          </button>
        </div>
      </div>

      {successMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg px-4 py-2.5 flex items-center justify-between">
          <span>{successMsg}</span>
          <button
            onClick={() => setSuccessMsg('')}
            className="text-emerald-600 hover:text-emerald-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Name
                </th>
                <th className="px-4 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Email
                </th>
                <th className="px-4 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Mobile
                </th>
                <th className="px-4 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-4 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Online
                </th>
                <th className="px-4 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Added By
                </th>
                <th className="px-4 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Date
                </th>
                {showLastLogin && (
                  <th className="px-4 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Last Login
                  </th>
                )}
                <th className="px-4 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Inquiry Link
                </th>
                <th className="px-4 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={showLastLogin ? 10 : 9}
                    className="px-4 py-10 text-center text-sm text-slate-500"
                  >
                    Loading...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={showLastLogin ? 10 : 9}
                    className="px-4 py-10 text-center text-sm text-slate-500"
                  >
                    No franchise partners found
                  </td>
                </tr>
              ) : (
                filtered.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-2.5 text-sm font-semibold text-slate-800">
                      {e.username || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">{e.email || '—'}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                      {e.contact || '—'}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                          Number(e.status) === 1
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {Number(e.status) === 1 ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`w-2 h-2 rounded-full inline-block ${
                          Number(e.is_online) === 1 ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                        title={Number(e.is_online) === 1 ? 'Online' : 'Offline'}
                      />
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">{e.added_by_name || '—'}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                      {fmtDate(e.user_date)}
                    </td>
                    {showLastLogin && (
                      <td className="px-4 py-2.5 text-xs text-slate-500 whitespace-nowrap">
                        {fmtIST(e.last_login_at)}
                      </td>
                    )}
                    <td className="px-4 py-2.5">
                      {e.ref_url ? (
                        <button
                          onClick={() => setLinkEmployee(e)}
                          className="flex items-center gap-1 text-xs font-semibold text-[#1B365D] hover:underline"
                        >
                          <Link2 className="w-3.5 h-3.5" /> {e.ref_code}
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => openEdit(e)}
                          className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600"
                          title="Edit"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setDeleteTarget(e)}
                          className="w-7 h-7 rounded-lg bg-red-50 hover:bg-red-100 flex items-center justify-center text-red-600"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
            <div
              className="px-5 py-3.5 flex items-center justify-between"
              style={{ backgroundColor: 'rgb(164, 0, 50)' }}
            >
              <h3 className="text-sm font-bold text-white">
                {editing ? 'Edit Franchise Partner' : 'Add New Franchise Partner'}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-white/20 flex items-center justify-center text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              {error && (
                <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {error}
                </div>
              )}
              <div>
                <label className="text-[11px] font-bold text-slate-500 uppercase">Name</label>
                <input
                  type="text"
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20"
                  placeholder="Partner name"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-500 uppercase">Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20"
                  placeholder="partner@email.com"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-500 uppercase">Mobile</label>
                <input
                  type="text"
                  value={form.contact}
                  onChange={(e) => setForm({ ...form, contact: e.target.value })}
                  className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20"
                  placeholder="9876543210"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-500 uppercase">
                  Password{' '}
                  {editing && (
                    <span className="normal-case font-normal text-slate-400">
                      (leave blank to keep)
                    </span>
                  )}
                </label>
                <input
                  type="text"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20"
                  placeholder={editing ? '••••••••' : 'Set password'}
                />
              </div>
              <button
                onClick={saveEmployee}
                disabled={saving || !form.username || !form.email || (!editing && !form.password)}
                className="w-full h-10 rounded-lg bg-[#A40032] text-white text-sm font-bold hover:bg-[#8a0029] disabled:opacity-50 transition-colors"
              >
                {saving ? 'Saving...' : editing ? 'Update Partner' : 'Add Partner'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirm */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl">
            <h3 className="text-sm font-bold text-slate-800">Delete Partner?</h3>
            <p className="text-xs text-slate-500 mt-2">
              Are you sure you want to delete <b>{deleteTarget.username}</b>? This will also remove
              their inquiry link.
            </p>
            <div className="flex gap-2 mt-4">
              <button
                onClick={() => setDeleteTarget(null)}
                className="flex-1 h-9 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={deleteEmployee}
                disabled={deleting}
                className="flex-1 h-9 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700 disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inquiry Link Modal */}
      {linkEmployee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl">
            <h3 className="text-sm font-bold text-slate-800">
              Inquiry Link — {linkEmployee.username}
            </h3>
            <p className="text-[11px] text-slate-500 mt-1">
              Share this link with the partner for customer inquiries.
            </p>
            <div className="mt-3 flex items-center gap-2">
              <input
                readOnly
                value={linkEmployee.ref_url}
                className="flex-1 h-10 px-3 text-xs border border-slate-200 rounded-lg bg-slate-50"
                onClick={(e) => (e.target as HTMLInputElement).select()}
              />
              <button
                onClick={() => {
                  navigator.clipboard.writeText(linkEmployee.ref_url);
                }}
                className="h-10 px-3 rounded-lg bg-[#1B365D] text-white flex items-center gap-1 text-xs font-bold hover:bg-[#14294a]"
              >
                <Copy className="w-3.5 h-3.5" /> Copy
              </button>
            </div>
            <button
              onClick={() => setLinkEmployee(null)}
              className="mt-4 w-full h-9 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
