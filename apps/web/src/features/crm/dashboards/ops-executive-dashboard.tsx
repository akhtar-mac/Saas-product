import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '@/store/auth-store';
import { API_BASE_URL } from '@/lib/api-base';
import {
  X,
  Play,
  Square,
  Clock,
  Upload,
  Search,
  AlertTriangle,
  RefreshCw,
  CheckCircle2,
  Eye,
  Loader2,
  ClipboardList,
  ArrowRight,
  ListChecks,
  Hourglass,
  FileWarning,
  Receipt,
  PauseCircle,
  Sparkles,
  Pencil,
  Save,
} from 'lucide-react';
import { EmployeeWorkspaceBar } from './employee-workspace-bar';

const API_BASE = API_BASE_URL;

const STATUS_LABELS: Record<number, string> = {
  1: 'Not Started',
  2: 'Work In Progress',
  3: 'Pending From Client',
  4: 'Invoiced',
  5: 'Completed',
  6: 'Return Back',
  7: 'Cancelled',
  8: 'Fees Pending',
  9: 'On Hold',
};

const STATUS_BADGE_CLS: Record<number, string> = {
  1: 'bg-rose-50 text-rose-700 border-rose-200',
  2: 'bg-sky-50 text-sky-700 border-sky-200',
  3: 'bg-amber-50 text-amber-800 border-amber-200',
  4: 'bg-violet-50 text-violet-700 border-violet-200',
  5: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  6: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  7: 'bg-slate-100 text-slate-600 border-slate-200',
  8: 'bg-orange-50 text-orange-700 border-orange-200',
  9: 'bg-amber-50 text-amber-900 border-amber-300',
};

function StatusBadge({ status }: { status: number }) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap border text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
        STATUS_BADGE_CLS[status] || 'bg-slate-100 text-slate-700 border-slate-200'
      }`}
    >
      {STATUS_LABELS[status] || 'Unknown'}
    </span>
  );
}

function fmtTime(sec: number) {
  const h = Math.floor(sec / 3600),
    m = Math.floor((sec % 3600) / 60),
    s = sec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function fmtDate(d: string) {
  if (!d) return '—';
  const parts = d.split('T')[0].split('-');
  return parts.length === 3 ? `${parts[2]}-${parts[1]}-${parts[0]}` : d;
}

function isOverdue(due: string, status: number) {
  if ([4, 5, 6, 7].includes(status) || !due) return false;
  return new Date(due) < new Date(new Date().toDateString());
}

interface OETask {
  ta_id: number;
  task_id: number;
  task_name: string;
  customer_id: number;
  customer_name: string;
  company_name: string;
  contact: string;
  email: string;
  state: string;
  city: string;
  service_id: number;
  service_name: string;
  assign_date: string;
  due_date: string;
  actual_task_status: number;
  sub_customer_name: string;
  assign_by: string;
  added_by_name: string;
}

interface TLEntry {
  id: number;
  status: number;
  work: string;
  date: string;
  time: string;
  username: string;
  start_time?: string;
  end_time?: string;
  work_seconds?: number;
}

interface Doc {
  cd_id: number;
  cd_name: string;
  cd_doc: string;
  cd_from: number;
  cd_to: number;
}

export default function OpsExecutiveDashboard() {
  const { staffUser, staffToken } = useAuthStore();
  const userId = (staffUser as any)?.id || (staffUser as any)?.userId || 0;
  const staffName = staffUser?.username || (staffUser as any)?.name || 'Operations Executive';
  const authH = { Authorization: `Bearer ${staffToken}` };

  const [tasks, setTasks] = useState<OETask[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('');
  const [taskStatus, setTaskStatus] = useState(0);
  const [categoryId, setCategoryId] = useState(0);
  const [categories, setCategories] = useState<{ category_id: number; category_name: string }[]>(
    []
  );
  const [counts, setCounts] = useState({
    overdues: 0,
    onhold: 0,
    todays: 0,
    tomorrows: 0,
    next7days: 0,
    next15days: 0,
    notstarted: 0,
    wip: 0,
    pendingfc: 0,
    invoiced: 0,
    completed: 0,
    feespending: 0,
    total: 0,
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<'details' | 'timeline'>('details');
  const [clientInfo, setClientInfo] = useState<any>(null);
  const [clientLoading, setClientLoading] = useState(false);
  const [curTask, setCurTask] = useState<OETask | null>(null);

  const [workStatus, setWorkStatus] = useState(0);
  const [workText, setWorkText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitMsg, setSubmitMsg] = useState('');

  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [startDisp, setStartDisp] = useState('--:--:--');
  const [endDisp, setEndDisp] = useState('--:--:--');
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerDisp, setTimerDisp] = useState('00:00:00');
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [tlOpen, setTlOpen] = useState(false);
  const [timeline, setTimeline] = useState<TLEntry[]>([]);
  const [tlLoading, setTlLoading] = useState(false);
  const [editingTlId, setEditingTlId] = useState<number | null>(null);
  const [editingTlWork, setEditingTlWork] = useState('');
  const [editingTlSaving, setEditingTlSaving] = useState(false);
  const [editingTlError, setEditingTlError] = useState('');

  const [sentDocs, setSentDocs] = useState<Doc[]>([]);
  const [rcvDocs, setRcvDocs] = useState<Doc[]>([]);
  const [docsName, setDocsName] = useState('');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const fetchTasks = useCallback(
    async (ft = filterType, ts = taskStatus, cat = categoryId, s = search) => {
      if (!userId) return;
      setLoading(true);
      try {
        const p = new URLSearchParams({ user_id: String(userId) });
        if (ft) p.set('filterType', ft);
        if (ts) p.set('task_status', String(ts));
        if (cat) p.set('category_id', String(cat));
        if (s) p.set('search', s);
        const r = await fetch(`${API_BASE}/v1/crm/ops-employee/tasks?${p}`, { headers: authH });
        const j = await r.json();
        setTasks(j.data || []);
      } catch {
        setTasks([]);
      } finally {
        setLoading(false);
      }
    },
    [userId, staffToken]
  );

  const fetchStats = useCallback(async () => {
    if (!userId) return;
    try {
      const r = await fetch(`${API_BASE}/v1/crm/tasks/stats?employee_id=${userId}`, {
        headers: authH,
      });
      const j = await r.json();
      if (j.success) setCounts(j.data);
    } catch {
      /* ignore */
    }
  }, [userId, staffToken]);

  const fetchCats = useCallback(async () => {
    try {
      const r = await fetch(`${API_BASE}/v1/crm/ops-employee/categories`, { headers: authH });
      const j = await r.json();
      if (j.success) setCategories(j.data || []);
    } catch {
      /* ignore */
    }
  }, [staffToken]);

  useEffect(() => {
    fetchTasks();
    fetchStats();
    fetchCats();
  }, [fetchTasks, fetchStats, fetchCats]);

  const startTimer = () => {
    const now = new Date();
    const t = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    setStartTime(t);
    setStartDisp(t);
    setEndTime('');
    setEndDisp('--:--:--');
    setTimerRunning(true);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      const n = new Date(),
        td2 = n.toISOString().split('T')[0];
      setTimerDisp(
        fmtTime(Math.max(0, Math.floor((n.getTime() - new Date(`${td2} ${t}`).getTime()) / 1000)))
      );
    }, 1000);
  };

  const stopTimer = () => {
    if (!startTime) return;
    if (timerRef.current) clearInterval(timerRef.current);
    const now = new Date();
    const t = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    setEndTime(t);
    setEndDisp(t);
    setTimerRunning(false);
    const td2 = now.toISOString().split('T')[0];
    setTimerDisp(
      fmtTime(
        Math.max(0, Math.floor((now.getTime() - new Date(`${td2} ${startTime}`).getTime()) / 1000))
      )
    );
  };

  const resetTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setStartTime('');
    setEndTime('');
    setStartDisp('--:--:--');
    setEndDisp('--:--:--');
    setTimerDisp('00:00:00');
    setTimerRunning(false);
  };

  useEffect(
    () => () => {
      if (timerRef.current) clearInterval(timerRef.current);
    },
    []
  );

  const openClientInfo = async (task: OETask) => {
    setCurTask(task);
    setModalOpen(true);
    setModalTab('details');
    setClientLoading(true);
    setClientInfo(null);
    setSubmitMsg('');
    resetTimer();
    setWorkText('');
    setSentDocs([]);
    setRcvDocs([]);
    try {
      const p = new URLSearchParams({
        cust_id: String(task.customer_id),
        service_id: String(task.service_id),
        task_id: String(task.task_id),
      });
      const r = await fetch(`${API_BASE}/v1/crm/ops-employee/client-info?${p}`, {
        headers: authH,
      });
      const j = await r.json();
      if (j.success) {
        setClientInfo(j.data);
        setWorkStatus(j.data.actual_task_status || task.actual_task_status || 1);
        if (j.data.start_time && !j.data.end_time) {
          setStartTime(j.data.start_time);
          setStartDisp(j.data.start_time);
          setTimerRunning(true);
          if (timerRef.current) clearInterval(timerRef.current);
          const st = j.data.start_time as string;
          timerRef.current = setInterval(() => {
            const n = new Date(),
              td2 = n.toISOString().split('T')[0];
            setTimerDisp(
              fmtTime(
                Math.max(0, Math.floor((n.getTime() - new Date(`${td2} ${st}`).getTime()) / 1000))
              )
            );
          }, 1000);
        }
      }
    } catch {
      /* ignore */
    } finally {
      setClientLoading(false);
    }
    try {
      const dp = new URLSearchParams({
        customer_id: String(task.customer_id),
        service_id: String(task.service_id),
      });
      const dr = await fetch(`${API_BASE}/v1/crm/ops-employee/documents?${dp}`, {
        headers: authH,
      });
      const dj = await dr.json();
      if (dj.success) {
        const d: Doc[] = dj.data || [];
        setSentDocs(d.filter((x) => x.cd_from !== task.customer_id));
        setRcvDocs(d.filter((x) => x.cd_from === task.customer_id));
      }
    } catch {
      /* ignore */
    }
  };

  const openTimeline = async (task: OETask) => {
    setCurTask(task);
    setTlOpen(true);
    setTlLoading(true);
    setTimeline([]);
    setEditingTlId(null);
    setEditingTlError('');
    try {
      const r = await fetch(
        `${API_BASE}/v1/crm/ops-employee/work-timeline?task_id=${task.task_id}`,
        { headers: authH }
      );
      const j = await r.json();
      if (j.success) setTimeline(j.data || []);
    } catch {
      /* ignore */
    } finally {
      setTlLoading(false);
    }
  };

  const saveTimelineEdit = async (tlId: number) => {
    const trimmed = editingTlWork.trim();
    if (!trimmed) {
      setEditingTlError('Comment cannot be empty.');
      return;
    }
    setEditingTlSaving(true);
    setEditingTlError('');
    try {
      const r = await fetch(`${API_BASE}/v1/crm/ops-employee/work-timeline/${tlId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authH },
        body: JSON.stringify({ work: trimmed }),
      });
      const j = await r.json();
      if (!r.ok || !j?.success) {
        setEditingTlError(j?.message || 'Failed to save comment.');
        return;
      }
      setTimeline((prev) =>
        prev.map((row) => (Number(row.id) === Number(tlId) ? { ...row, work: trimmed } : row))
      );
      setEditingTlId(null);
    } catch {
      setEditingTlError('Network error while saving comment.');
    } finally {
      setEditingTlSaving(false);
    }
  };

  const submitEffort = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!curTask || !userId) return;
    setSubmitting(true);
    setSubmitMsg('');
    try {
      const r = await fetch(`${API_BASE}/v1/crm/ops-employee/add-work-effort`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authH },
        body: JSON.stringify({
          cust_id: curTask.customer_id,
          task_id: curTask.task_id,
          status: workStatus,
          work: workText,
          work_service_id: curTask.service_id,
          start_time: startTime,
          end_time: endTime,
          user_id: userId,
        }),
      });
      const j = await r.json();
      if (j.success) {
        setSubmitMsg('Status updated successfully!');
        setWorkText('');
        resetTimer();
        setTasks((p) =>
          p.map((t) =>
            t.task_id === curTask.task_id ? { ...t, actual_task_status: workStatus } : t
          )
        );
        fetchTasks(filterType, taskStatus, categoryId, search);
        fetchStats();
        if (workStatus === 5) setTimeout(() => setModalOpen(false), 900);
      } else {
        setSubmitMsg('Error: ' + (j.message || 'Something went wrong'));
      }
    } catch {
      setSubmitMsg('Network error');
    } finally {
      setSubmitting(false);
    }
  };

  const uploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!curTask || !docFile || !userId) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('customer_docs', docFile);
      fd.append('doc_cust_id', String(curTask.customer_id));
      fd.append('docs_name', docsName || docFile.name);
      fd.append('cd_service_id', String(curTask.service_id));
      fd.append('user_id', String(userId));
      const r = await fetch(`${API_BASE}/v1/crm/ops-employee/upload-document`, {
        method: 'POST',
        headers: authH,
        body: fd,
      });
      const j = await r.json();
      if (j.success) {
        setDocsName('');
        setDocFile(null);
        const dp = new URLSearchParams({
          customer_id: String(curTask.customer_id),
          service_id: String(curTask.service_id),
        });
        const dr = await fetch(`${API_BASE}/v1/crm/ops-employee/documents?${dp}`, {
          headers: authH,
        });
        const dj = await dr.json();
        if (dj.success) {
          const d: Doc[] = dj.data || [];
          setSentDocs(d.filter((x) => x.cd_from !== curTask.customer_id));
          setRcvDocs(d.filter((x) => x.cd_from === curTask.customer_id));
        }
      }
    } catch {
      /* ignore */
    } finally {
      setUploading(false);
    }
  };

  const applyFilter = (ft: string) => {
    const next = filterType === ft ? '' : ft;
    setFilterType(next);
    setTaskStatus(0);
    fetchTasks(next, 0, categoryId, search);
  };
  const applyStatus = (ts: number) => {
    const next = taskStatus === ts ? 0 : ts;
    setTaskStatus(next);
    setFilterType('');
    fetchTasks('', next, categoryId, search);
  };
  const applyCat = (cat: number) => {
    setCategoryId(cat);
    fetchTasks(filterType, taskStatus, cat, search);
  };

  const q = search.trim().toLowerCase();
  const displayed = tasks.filter((t) => {
    if (!q) return true;
    return [
      t.customer_name,
      t.company_name,
      t.task_name,
      t.service_name,
      t.contact,
      t.added_by_name,
      t.assign_by,
      STATUS_LABELS[t.actual_task_status],
      String(t.task_id),
    ].some((v) =>
      String(v || '')
        .toLowerCase()
        .includes(q)
    );
  });

  const completionPct =
    counts.total > 0 ? Math.min(100, Math.round((counts.completed / counts.total) * 100)) : 0;

  const statusCards = [
    {
      label: 'Total Tasks',
      count: counts.total,
      statusCode: 0,
      icon: ClipboardList,
      tone: 'border-l-[#1E3A8A] text-[#1E3A8A]',
      iconBg: 'bg-blue-50 text-[#1E3A8A]',
    },
    {
      label: 'Not Started',
      count: counts.notstarted,
      statusCode: 1,
      icon: Sparkles,
      tone: 'border-l-rose-500 text-rose-600',
      iconBg: 'bg-rose-50 text-rose-600',
    },
    {
      label: 'Work In Progress',
      count: counts.wip,
      statusCode: 2,
      icon: Hourglass,
      tone: 'border-l-sky-600 text-sky-700',
      iconBg: 'bg-sky-50 text-sky-600',
    },
    {
      label: 'Pending From Client',
      count: counts.pendingfc,
      statusCode: 3,
      icon: FileWarning,
      tone: 'border-l-amber-500 text-amber-700',
      iconBg: 'bg-amber-50 text-amber-600',
    },
    {
      label: 'Invoiced',
      count: counts.invoiced,
      statusCode: 4,
      icon: Receipt,
      tone: 'border-l-violet-600 text-violet-700',
      iconBg: 'bg-violet-50 text-violet-600',
    },
    {
      label: 'Payment Pending',
      count: counts.feespending,
      statusCode: 8,
      icon: PauseCircle,
      tone: 'border-l-orange-500 text-orange-600',
      iconBg: 'bg-orange-50 text-orange-600',
    },
    {
      label: 'Completed',
      count: counts.completed,
      statusCode: 5,
      icon: CheckCircle2,
      tone: 'border-l-emerald-600 text-emerald-700',
      iconBg: 'bg-emerald-50 text-emerald-600',
    },
  ];

  const schedulePills = [
    { key: 'overdues', label: 'Overdues', count: counts.overdues, dot: 'bg-rose-500' },
    { key: 'onhold', label: 'On Hold', count: counts.onhold, dot: 'bg-red-600' },
    { key: 'todays', label: "Today's Tasks", count: counts.todays, dot: 'bg-slate-800' },
    { key: 'tomorrows', label: "Tomorrow's", count: counts.tomorrows, dot: 'bg-emerald-600' },
    { key: 'nextweeks', label: 'Next 7 Days', count: counts.next7days, dot: 'bg-orange-500' },
    { key: 'nexttwoweeks', label: 'Next 15 Days', count: counts.next15days, dot: 'bg-indigo-600' },
  ];

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#1B365D] tracking-tight">
                Operations Workstation — {staffName}
              </h1>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-[#1E3A8A] border border-sky-200">
                Operations Executive
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Track assigned client deliverables, deadlines, work logs, and completion milestones in
              real time.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                fetchTasks(filterType, taskStatus, categoryId, search);
                fetchStats();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <Link
              to="/crm/internal-tasks"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <ListChecks className="w-3.5 h-3.5 text-amber-600" />
              Internal Tasks
            </Link>
            <Link
              to="/crm/operation-manage-tasks"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#1E3A8A] text-white text-xs font-semibold hover:bg-[#1B365D] transition-colors shadow-2xs"
            >
              Manage All Tasks
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        <EmployeeWorkspaceBar />
      </div>

      {/* Workload & Schedule Priority Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-xs p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Delivery Completion
            </span>
            <span className="text-sm font-extrabold text-[#1E3A8A]">{completionPct}%</span>
          </div>
          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#1E3A8A] via-sky-500 to-emerald-500 rounded-full transition-all"
              style={{ width: `${completionPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>
              <strong className="text-slate-800">{counts.completed}</strong> completed of{' '}
              <strong className="text-slate-800">{counts.total}</strong>
            </span>
            {counts.overdues > 0 ? (
              <span className="inline-flex items-center gap-1 text-rose-600 font-semibold">
                <AlertTriangle className="w-3 h-3" /> {counts.overdues} overdue
              </span>
            ) : (
              <span className="text-emerald-600 font-semibold">All caught up</span>
            )}
          </div>
        </div>

        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-xs p-4 flex flex-col justify-center gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Due Window Quick Filters
            </span>
            {(filterType || taskStatus !== 0) && (
              <button
                type="button"
                onClick={() => {
                  setFilterType('');
                  setTaskStatus(0);
                  fetchTasks('', 0, categoryId, search);
                }}
                className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
              >
                Clear Filter
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {schedulePills.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => applyFilter(p.key)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                  filterType === p.key
                    ? 'bg-[#1E3A8A] text-white border-[#1E3A8A] shadow-2xs'
                    : 'bg-[#FAF9F5] text-slate-700 border-[#EAE6DD] hover:border-slate-300'
                }`}
              >
                <span>{p.label}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold text-white ${p.dot}`}
                >
                  {p.count}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 7 Status KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
        {statusCards.map((card) => {
          const Icon = card.icon;
          const active = taskStatus === card.statusCode && card.statusCode !== 0;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => applyStatus(card.statusCode)}
              className={`text-left bg-white rounded-2xl p-4 border border-l-4 shadow-2xs hover:shadow-sm transition-all cursor-pointer ${card.tone} ${
                active ? 'ring-2 ring-[#1E3A8A] border-slate-300' : 'border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-500 leading-tight">
                  {card.label}
                </span>
                <span className={`p-1.5 rounded-lg shrink-0 ${card.iconBg}`}>
                  <Icon className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="text-2xl font-extrabold mt-2.5 tabular-nums">{card.count}</p>
            </button>
          );
        })}
      </div>

      {/* Live Assigned Tasks Queue */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50/70">
          <div>
            <h2 className="text-sm font-extrabold text-[#1B365D]">
              My Assigned Tasks Queue ({displayed.length})
            </h2>
            <p className="text-[11px] text-slate-500">
              Click Log Effort to update status/timer or Timeline to inspect client audit history
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={categoryId}
              onChange={(e) => applyCat(Number(e.target.value))}
              className="text-xs bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-slate-700 font-medium"
            >
              <option value={0}>All Categories</option>
              {categories.map((c) => (
                <option key={c.category_id} value={c.category_id}>
                  {c.category_name}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search client, company, task..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="text-xs bg-white border border-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-slate-800 w-56 focus:outline-none focus:ring-1 focus:ring-[#1E3A8A]"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[460px]">
          <table className="table-crm w-full text-left text-xs">
            <thead>
              <tr>
                <th>Client & Company</th>
                <th>Task & Service</th>
                <th>Assign By</th>
                <th>Due Date</th>
                <th>Status</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1 text-[#1E3A8A]" />
                    Loading your live tasks...
                  </td>
                </tr>
              ) : displayed.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-slate-400">
                    No assigned tasks match the active filter.
                  </td>
                </tr>
              ) : (
                displayed.slice(0, 25).map((t) => {
                  const overdue = isOverdue(t.due_date, t.actual_task_status);
                  return (
                    <tr key={t.ta_id || t.task_id}>
                      <td>
                        <p className="font-bold text-slate-900">{t.customer_name || 'Client'}</p>
                        <p className="text-[11px] text-slate-500">
                          {t.company_name || '—'}
                          {t.contact ? ` · ${t.contact}` : ''}
                        </p>
                      </td>
                      <td>
                        <p className="font-semibold text-slate-800">{t.task_name}</p>
                        <p className="text-[11px] text-slate-500">{t.service_name || '—'}</p>
                      </td>
                      <td className="text-slate-600">{t.assign_by || t.added_by_name || '—'}</td>
                      <td className="whitespace-nowrap">
                        <span
                          className={`font-semibold ${overdue ? 'text-rose-600' : 'text-slate-700'}`}
                        >
                          {fmtDate(t.due_date)}
                        </span>
                        {overdue && (
                          <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold bg-rose-100 text-rose-700">
                            Overdue
                          </span>
                        )}
                      </td>
                      <td>
                        <StatusBadge status={t.actual_task_status} />
                      </td>
                      <td className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openClientInfo(t)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1E3A8A] text-white text-[11px] font-semibold hover:bg-[#1B365D] cursor-pointer"
                          >
                            <Play className="w-3 h-3" /> Effort
                          </button>
                          <button
                            type="button"
                            onClick={() => openTimeline(t)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold hover:bg-slate-200 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" /> Timeline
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

        {displayed.length > 25 && (
          <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Showing top 25 of {displayed.length} matching tasks</span>
            <Link
              to="/crm/operation-manage-tasks"
              className="font-bold text-[#1E3A8A] hover:underline"
            >
              Open Full Task Board →
            </Link>
          </div>
        )}
      </div>

      {/* Effort + Docs Modal */}
      {modalOpen && curTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-3xl w-full max-w-2xl shadow-2xl border border-[#EAE6DD] overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-[#FAF9F5]">
              <div>
                <h3 className="font-extrabold text-base text-[#1B365D]">{curTask.task_name}</h3>
                <p className="text-xs text-slate-500">
                  {curTask.customer_name} · {curTask.company_name || '—'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200/60"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 pt-3 flex gap-2 border-b border-slate-100">
              {(['details', 'timeline'] as const).map((tabKey) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setModalTab(tabKey)}
                  className={`px-3 py-2 text-xs font-bold border-b-2 transition-colors ${
                    modalTab === tabKey
                      ? 'border-[#1E3A8A] text-[#1E3A8A]'
                      : 'border-transparent text-slate-500'
                  }`}
                >
                  {tabKey === 'details' ? 'Work Effort & Status' : 'Client Docs & Info'}
                </button>
              ))}
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-xs">
              {modalTab === 'details' ? (
                <form onSubmit={submitEffort} className="space-y-4">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 font-mono text-xs">
                      <span>
                        <Clock className="w-3.5 h-3.5 inline mr-1 text-[#1E3A8A]" />
                        <strong>{timerDisp}</strong>
                      </span>
                      <span className="text-slate-400">Start: {startDisp}</span>
                      <span className="text-slate-400">End: {endDisp}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {!timerRunning ? (
                        <button
                          type="button"
                          onClick={startTimer}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold"
                        >
                          <Play className="w-3 h-3" /> Start
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={stopTimer}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold"
                        >
                          <Square className="w-3 h-3" /> Stop
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Task Status</label>
                    <select
                      value={workStatus}
                      onChange={(e) => setWorkStatus(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                    >
                      {Object.entries(STATUS_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Work Remarks</label>
                    <textarea
                      rows={3}
                      required
                      value={workText}
                      onChange={(e) => setWorkText(e.target.value)}
                      placeholder="Enter progress notes, ARN, or filing update..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-200"
                    />
                  </div>

                  {submitMsg && (
                    <p
                      className={`font-semibold ${
                        submitMsg.startsWith('Error') ? 'text-rose-600' : 'text-emerald-600'
                      }`}
                    >
                      {submitMsg}
                    </p>
                  )}

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      className="px-4 py-2 rounded-xl border border-slate-200 font-semibold text-slate-600"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-4 py-2 rounded-xl bg-[#1E3A8A] text-white font-semibold disabled:opacity-60"
                    >
                      {submitting ? 'Saving...' : 'Save Work Update'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-4">
                  {clientLoading ? (
                    <p className="text-slate-400">Loading client info...</p>
                  ) : (
                    <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div>
                        <span className="text-slate-400">Client:</span>{' '}
                        <strong>{clientInfo?.customer_name || curTask.customer_name}</strong>
                      </div>
                      <div>
                        <span className="text-slate-400">Phone:</span>{' '}
                        <strong>{clientInfo?.contact || curTask.contact || '—'}</strong>
                      </div>
                      <div>
                        <span className="text-slate-400">Company:</span>{' '}
                        <strong>{clientInfo?.company_name || curTask.company_name || '—'}</strong>
                      </div>
                      <div>
                        <span className="text-slate-400">Service:</span>{' '}
                        <strong>{curTask.service_name || '—'}</strong>
                      </div>
                    </div>
                  )}

                  <form onSubmit={uploadDoc} className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      placeholder="Document title"
                      value={docsName}
                      onChange={(e) => setDocsName(e.target.value)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 flex-1"
                    />
                    <input
                      type="file"
                      onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                      className="text-xs"
                    />
                    <button
                      type="submit"
                      disabled={uploading || !docFile}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#1E3A8A] text-white font-semibold disabled:opacity-50"
                    >
                      <Upload className="w-3.5 h-3.5" /> {uploading ? 'Uploading...' : 'Upload'}
                    </button>
                  </form>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3 rounded-xl border border-slate-200">
                      <p className="font-bold text-slate-700 mb-1.5">
                        Sent to Client ({sentDocs.length})
                      </p>
                      {sentDocs.length === 0 ? (
                        <p className="text-slate-400">None yet</p>
                      ) : (
                        sentDocs.map((d) => (
                          <p key={d.cd_id} className="truncate text-slate-600">
                            • {d.cd_name}
                          </p>
                        ))
                      )}
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200">
                      <p className="font-bold text-slate-700 mb-1.5">
                        From Client ({rcvDocs.length})
                      </p>
                      {rcvDocs.length === 0 ? (
                        <p className="text-slate-400">None yet</p>
                      ) : (
                        rcvDocs.map((d) => (
                          <p key={d.cd_id} className="truncate text-slate-600">
                            • {d.cd_name}
                          </p>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Timeline Modal */}
      {tlOpen && curTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-3xl w-full max-w-xl shadow-2xl border border-[#EAE6DD] overflow-hidden max-h-[85vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-[#FAF9F5]">
              <div>
                <h3 className="font-extrabold text-base text-[#1B365D]">
                  Work Timeline — {curTask.task_name}
                </h3>
                <p className="text-xs text-slate-500">{curTask.customer_name}</p>
              </div>
              <button
                type="button"
                onClick={() => setTlOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200/60"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-2.5 text-xs">
              {tlLoading ? (
                <p className="text-slate-400 py-4 text-center">Loading timeline...</p>
              ) : timeline.length === 0 ? (
                <p className="text-slate-400 py-4 text-center">No timeline logs recorded yet.</p>
              ) : (
                timeline.map((tl, idx) => {
                  const isEditing = Number(editingTlId) === Number(tl.id);
                  return (
                    <div
                      key={tl.id || idx}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-800">{tl.username || 'Staff'}</span>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={tl.status} />
                          {!isEditing && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTlId(tl.id);
                                setEditingTlWork(tl.work || '');
                                setEditingTlError('');
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-200 bg-white text-[10px] font-semibold text-slate-600 hover:text-[#1B365D] cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" /> Edit
                            </button>
                          )}
                        </div>
                      </div>
                      {isEditing ? (
                        <div className="space-y-2 pt-1">
                          <textarea
                            rows={3}
                            maxLength={500}
                            value={editingTlWork}
                            onChange={(e) => setEditingTlWork(e.target.value)}
                            className="w-full text-xs bg-white border border-slate-300 rounded-xl p-2 text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#1E3A8A]"
                          />
                          {editingTlError && (
                            <p className="text-[11px] font-semibold text-rose-600">
                              {editingTlError}
                            </p>
                          )}
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] text-slate-400 font-mono">
                              {editingTlWork.length}/500
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingTlId(null)}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-600 cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={editingTlSaving}
                                onClick={() => saveTimelineEdit(tl.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1E3A8A] text-white text-[11px] font-semibold disabled:opacity-60 cursor-pointer"
                              >
                                <Save className="w-3 h-3" />
                                {editingTlSaving ? 'Saving...' : 'Save'}
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <p className="text-slate-700 whitespace-pre-wrap break-words">
                          {tl.work || 'Status updated'}
                        </p>
                      )}
                      <p className="text-[10px] text-slate-400 font-mono">
                        {tl.date} {tl.time}
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
