import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileCheck2,
  CheckCircle2,
  Clock,
  RotateCcw,
  Search,
  RefreshCw,
  ArrowRight,
  X,
  Loader2,
  ListChecks,
} from 'lucide-react';
import { API_BASE_URL } from '@/lib/api-base';
import { useAuthStore } from '@/store/auth-store';
import { EmployeeWorkspaceBar } from './employee-workspace-bar';

const STATUS_MAP: Record<number, { label: string; cls: string }> = {
  1: { label: 'Not Started', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  2: { label: 'Work In Progress', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  3: { label: 'Pending From Client', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  4: { label: 'Invoiced', cls: 'bg-violet-50 text-violet-700 border-violet-200' },
  5: { label: 'Completed', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  6: { label: 'Return Back', cls: 'bg-cyan-50 text-cyan-700 border-cyan-200' },
  7: { label: 'Cancelled', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  8: { label: 'Fees Pending', cls: 'bg-orange-50 text-orange-700 border-orange-200' },
  9: { label: 'On Hold', cls: 'bg-amber-50 text-amber-900 border-amber-300' },
};

export default function QcReviewerDashboard() {
  const { staffToken, staffUser } = useAuthStore();
  const staffName = staffUser?.username || (staffUser as any)?.name || 'Operations Assistant';
  const [tasks, setTasks] = useState<any[]>([]);
  const [stats, setStats] = useState({
    total: 0,
    notstarted: 0,
    wip: 0,
    pendingfc: 0,
    completed: 0,
    overdues: 0,
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('active');
  const [selectedCase, setSelectedCase] = useState<any | null>(null);
  const [nextStatus, setNextStatus] = useState(5);
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const hdrs = { Authorization: `Bearer ${staffToken}` };
      const [tasksRes, statsRes] = await Promise.all([
        fetch(`${API_BASE_URL}/v1/crm/tasks?limit=80`, { headers: hdrs }),
        fetch(`${API_BASE_URL}/v1/crm/tasks/stats`, { headers: hdrs }),
      ]);
      const [tj, sj] = await Promise.all([tasksRes.json(), statsRes.json()]);
      if (tj?.success && Array.isArray(tj.data)) setTasks(tj.data);
      if (sj?.success && sj.data) setStats(sj.data);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, [staffToken]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openDecisionModal = (item: any, presetStatus: number) => {
    setSelectedCase(item);
    setNextStatus(presetStatus);
    setRemarks('');
  };

  const handleSubmitDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCase) return;
    setSaving(true);
    try {
      const res = await fetch(`${API_BASE_URL}/v1/crm/tasks/${selectedCase.task_id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${staffToken}`,
        },
        body: JSON.stringify({
          new_status: nextStatus,
          remarks: remarks || (nextStatus === 5 ? 'QC Approved' : 'Returned for corrections'),
          updated_by: staffName,
        }),
      });
      const j = await res.json();
      if (j?.success) {
        setSelectedCase(null);
        setRemarks('');
        loadData();
      }
    } catch {
      /* ignore */
    } finally {
      setSaving(false);
    }
  };

  const q = search.trim().toLowerCase();
  const filteredQueue = tasks.filter((t) => {
    const code = Number(t.actual_task_status || t.original_task_status || 1);
    if (statusFilter === 'active' && [5, 7].includes(code)) return false;
    if (statusFilter === 'wip' && code !== 2) return false;
    if (statusFilter === 'return' && code !== 6) return false;
    if (statusFilter === 'pending' && code !== 3) return false;
    if (!q) return true;
    return [
      t.task_name,
      t.customer_name,
      t.company_name,
      t.service_name,
      t.assigned_to_name,
      String(t.task_id),
    ].some((v) =>
      String(v || '')
        .toLowerCase()
        .includes(q)
    );
  });

  const passRate = stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#1B365D] tracking-tight">
                Operations Review & QC Desk — {staffName}
              </h1>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                Operations Assistant
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Pre-submission verification, status progression, and defect tracking across live
              operations filings.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <Link
              to="/crm/internal-tasks"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ListChecks className="w-3.5 h-3.5 text-amber-600" />
              Internal Tasks
            </Link>
            <Link
              to="/crm/operation-manage-tasks"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#1E3A8A] text-white text-xs font-semibold hover:bg-[#1B365D]"
            >
              Full Task Queue
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        <EmployeeWorkspaceBar />
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[
          {
            title: 'Active Filings (WIP)',
            value: stats.wip,
            sub: `${stats.notstarted} not started`,
            icon: FileCheck2,
            cls: 'bg-blue-50 text-[#1E3A8A]',
          },
          {
            title: 'Pending From Client',
            value: stats.pendingfc,
            sub: 'Awaiting client documents',
            icon: Clock,
            cls: 'bg-amber-50 text-amber-600',
          },
          {
            title: 'Overdue Attention',
            value: stats.overdues,
            sub: 'Needs immediate follow-up',
            icon: RotateCcw,
            cls: 'bg-rose-50 text-rose-600',
          },
          {
            title: 'Completed Filings',
            value: stats.completed,
            sub: `${passRate}% of ${stats.total} total tasks`,
            icon: CheckCircle2,
            cls: 'bg-emerald-50 text-emerald-600',
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.title}
              className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-500">{kpi.title}</span>
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${kpi.cls}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2.5">
                <p className="text-2xl font-extrabold text-slate-900 tabular-nums">{kpi.value}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">{kpi.sub}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Live Operations Inspection Queue */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 bg-slate-50/70 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-[#1B365D]">
              Live Filing Inspection Queue ({filteredQueue.length})
            </h2>
            <p className="text-[11px] text-slate-500">
              Approve completed filings or return tasks with correction notes directly to DB
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="text-xs bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-slate-700 font-medium"
            >
              <option value="active">Active Queue</option>
              <option value="wip">WIP Only</option>
              <option value="pending">Pending From Client</option>
              <option value="return">Return Back</option>
              <option value="all">All Loaded</option>
            </select>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search client, service, staff..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="text-xs bg-white border border-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-slate-800 w-52 focus:outline-none focus:ring-1 focus:ring-[#1E3A8A]"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[430px]">
          <table className="table-crm w-full text-left text-xs">
            <thead>
              <tr>
                <th>Client & Company</th>
                <th>Task / Filing</th>
                <th>Assigned Staff</th>
                <th>Status</th>
                <th className="text-right">QC Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="text-center py-10 text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1 text-[#1E3A8A]" />
                    Loading live filing queue...
                  </td>
                </tr>
              ) : filteredQueue.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-10 text-slate-400">
                    No tasks match your filter criteria.
                  </td>
                </tr>
              ) : (
                filteredQueue.slice(0, 20).map((item) => {
                  const code = Number(item.actual_task_status || item.original_task_status || 1);
                  const st = STATUS_MAP[code] || STATUS_MAP[1];
                  return (
                    <tr key={item.task_id}>
                      <td>
                        <p className="font-bold text-slate-900">{item.customer_name || 'Client'}</p>
                        <p className="text-[11px] text-slate-500">
                          {item.company_name || `Task #${item.task_id}`}
                        </p>
                      </td>
                      <td>
                        <p className="font-semibold text-slate-800">{item.task_name}</p>
                        <p className="text-[11px] text-slate-500">{item.service_name || '—'}</p>
                      </td>
                      <td className="font-medium text-slate-700">{item.assigned_to_name || '—'}</td>
                      <td>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${st.cls}`}
                        >
                          {st.label}
                        </span>
                      </td>
                      <td className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openDecisionModal(item, 5)}
                            className="px-2.5 py-1 rounded-lg bg-[#1E3A8A] text-white text-[11px] font-semibold hover:bg-[#1B365D] cursor-pointer"
                          >
                            QC Pass
                          </button>
                          <button
                            type="button"
                            onClick={() => openDecisionModal(item, 6)}
                            className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold hover:bg-rose-100 cursor-pointer"
                          >
                            Return
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Decision Modal */}
      {selectedCase && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-6 w-full max-w-lg shadow-2xl border border-[#EAE6DD] space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-extrabold text-base text-[#1B365D]">
                  {nextStatus === 5 ? 'Approve QC Pass' : 'Return Task for Corrections'} — #
                  {selectedCase.task_id}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedCase.customer_name} · {selectedCase.task_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCase(null)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitDecision} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-600 mb-1">Decision Remarks</label>
                <textarea
                  rows={3}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Add verification notes or requested corrections..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  required={nextStatus === 6}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedCase(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className={`px-4 py-2 rounded-xl text-white font-semibold disabled:opacity-60 ${
                    nextStatus === 5 ? 'bg-emerald-600' : 'bg-rose-600'
                  }`}
                >
                  {saving ? 'Saving...' : nextStatus === 5 ? 'Confirm QC Pass' : 'Confirm Return'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
