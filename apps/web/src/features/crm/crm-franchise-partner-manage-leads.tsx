import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { API_BASE_URL } from '@/lib/api-base';
import { Search, RefreshCw, X, UserPlus, PhoneCall, PlusCircle } from 'lucide-react';

// Status KPI pills — same order/labels as old FED manage_clients page
const STATUS_KPIS = [
  { id: 'all', label: 'Total', statKey: 'totalLeads', cBase: '#1B365D' },
  { id: 0, label: 'New', statKey: 'newLeads', cBase: '#10B981' },
  { id: 1, label: 'Not Intrested', statKey: 'notintrestedLeads', cBase: '#EF4444' },
  { id: 2, label: 'Intrested', statKey: 'intrestedLeads', cBase: '#06B6D4' },
  { id: 3, label: 'Quotation', statKey: 'quotationLeads', cBase: '#7C3AED' },
  { id: 4, label: 'Hot', statKey: 'hotLeads', cBase: '#EA580C' },
  { id: 8, label: 'Prospected', statKey: 'prospectedLeads', cBase: '#059669' },
  { id: 5, label: 'Customer', statKey: 'customerLeads', cBase: '#8B5CF6' },
  { id: 6, label: 'Not Connected', statKey: 'notconnectedLeads', cBase: '#6366F1' },
  { id: 7, label: 'Negotiation', statKey: 'negotiationLeads', cBase: '#A855F7' },
];

const LEAD_STATUS_OPTIONS = [
  { value: 6, label: 'NOT CONNECTED' },
  { value: 1, label: 'NOT INTRESTED' },
  { value: 8, label: 'PROSPECTED' },
  { value: 2, label: 'INTRESTED' },
  { value: 7, label: 'NEGOTIATION' },
  { value: 3, label: 'QUOTATION' },
  { value: 4, label: 'HOT' },
  { value: 5, label: 'CUSTOMER' },
];

const LEAD_STATUS_LABELS: Record<number, { label: string; color: string }> = {
  0: { label: 'New', color: 'bg-emerald-100 text-emerald-700' },
  1: { label: 'Not-Intrested', color: 'bg-sky-100 text-sky-700' },
  2: { label: 'Intrested', color: 'bg-amber-100 text-amber-700' },
  3: { label: 'Quotation', color: 'bg-slate-200 text-slate-700' },
  4: { label: 'Hot', color: 'bg-red-100 text-red-700' },
  5: { label: 'Customer', color: 'bg-green-100 text-green-700' },
  6: { label: 'Not Connected', color: 'bg-slate-200 text-slate-600' },
  7: { label: 'Negotiation', color: 'bg-amber-100 text-amber-700' },
  8: { label: 'Prospected', color: 'bg-blue-100 text-blue-700' },
};

function fmtDate(d: any) {
  if (!d) return 'N/A';
  const dt = new Date(String(d).replace(' ', 'T'));
  if (isNaN(dt.getTime())) return 'N/A';
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  return `${dd}-${mm}-${dt.getFullYear()}`;
}

const inr = (n: any) => `Rs. ${Number(n || 0).toLocaleString('en-IN')}/-`;

const EMPTY_FORM = { name: '', email: '', contact: '', service: '', state: '', city: '' };

export default function CrmFranchisePartnerManageLeads() {
  const { staffToken } = useAuthStore();
  const [leads, setLeads] = useState<any[]>([]);
  const [stats, setStats] = useState<Record<string, number>>({});
  const [services, setServices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [activeStatus, setActiveStatus] = useState<string | number>('all');
  const limit = 20;

  // Add lead modal
  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState<any>(EMPTY_FORM);
  const [addSaving, setAddSaving] = useState(false);
  const [addMsg, setAddMsg] = useState('');

  // Lead details modal (edit / status / followup / remarks tabs)
  const [detailLead, setDetailLead] = useState<any | null>(null);
  const [detailTab, setDetailTab] = useState<'edit' | 'status' | 'followup' | 'other'>('edit');
  const [otherServiceId, setOtherServiceId] = useState('');
  const [otherServices, setOtherServices] = useState<any[]>([]);
  const [otherSaving, setOtherSaving] = useState(false);
  const [editForm, setEditForm] = useState<any>(EMPTY_FORM);
  const [statusForm, setStatusForm] = useState({ lead_status: '', lead_remark: '' });
  const [followupForm, setFollowupForm] = useState({ followup_date: '', followup_remark: '' });
  const [details, setDetails] = useState<{ remarks: any[]; followups: any[] } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailSaving, setDetailSaving] = useState(false);
  const [detailMsg, setDetailMsg] = useState('');

  // Today's followup calls modal
  const [followups, setFollowups] = useState<any[] | null>(null);
  const [followupsLoading, setFollowupsLoading] = useState(false);

  // Remarks modal (+ icon in table — old GetRemarks)
  const [remarksModal, setRemarksModal] = useState<{
    lead: any;
    remarks: any[];
    followupsList: any[];
    loading: boolean;
  } | null>(null);

  // Customer creation modal (old #addCustomer — opens when status = CUSTOMER)
  const [custModal, setCustModal] = useState<{
    open: boolean;
    lead: any;
    saving: boolean;
    msg: string;
    packages: any[];
    allServices: any[];
    categoryId: string;
    isCustom: boolean;
    price: number;
    discounted: number;
    couponMsg: string;
    form: any;
    screenshot: File | null;
  } | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setCurrentPage(1);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    fetchLeads();
  }, [debouncedSearch, currentPage, activeStatus]);

  useEffect(() => {
    fetchStats();
    fetchServices();
    fetchCategories();
  }, []);

  const [categories, setCategories] = useState<any[]>([]);

  const fetchCategories = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/v1/crm/categories`, {
        headers: { Authorization: `Bearer ${staffToken}` },
      });
      const data = await res.json();
      if (data.success) setCategories(data.data || []);
    } catch (error) {
      console.error('Error fetching categories:', error);
    }
  };

  const headers = () => ({
    Authorization: `Bearer ${staffToken}`,
    'Content-Type': 'application/json',
  });

  const fetchLeads = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(currentPage), limit: String(limit) });
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (activeStatus !== 'all') params.set('lead_status', String(activeStatus));
      const response = await fetch(`${API_BASE_URL}/v1/crm/franchise-employee-leads?${params}`, {
        headers: headers(),
      });
      const data = await response.json();
      if (data.success) {
        setLeads(data.data);
        setTotal(data.pagination.total);
        setTotalPages(data.pagination.totalPages);
      }
    } catch (error) {
      console.error('Error fetching leads:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/v1/crm/franchise-employee-leads-stats`, {
        headers: headers(),
      });
      const data = await response.json();
      if (data.success) setStats(data.data || {});
    } catch (error) {
      console.error('Error fetching stats:', error);
    }
  };

  const fetchServices = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/v1/crm/services`, {
        headers: { Authorization: `Bearer ${staffToken}` },
      });
      const data = await response.json();
      if (data.success) setServices(data.data || []);
    } catch (error) {
      console.error('Error fetching services:', error);
    }
  };

  const refreshAll = () => {
    fetchLeads();
    fetchStats();
  };

  // ── Add lead ──
  const submitAdd = async () => {
    setAddSaving(true);
    setAddMsg('');
    try {
      const res = await fetch(`${API_BASE_URL}/v1/crm/franchise-employee-leads`, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify(addForm),
      });
      const data = await res.json();
      if (data.success) {
        setAddOpen(false);
        setAddForm(EMPTY_FORM);
        refreshAll();
      } else {
        setAddMsg(data.error || 'Failed to add lead');
      }
    } catch {
      setAddMsg('Network error');
    } finally {
      setAddSaving(false);
    }
  };

  // ── Lead details modal ──
  const openDetails = async (lead: any) => {
    setDetailLead(lead);
    setDetailTab('edit');
    setDetailMsg('');
    setEditForm({
      name: lead.name || '',
      email: lead.email || '',
      contact: lead.contact || '',
      // leads.service stores cp_id; dropdown expects service_id → resolve via cp_title later is complex,
      // so we keep raw value and let user re-pick if needed
      service: lead.service_id || '',
      state: lead.state || '',
      city: lead.city || '',
    });
    setStatusForm({ lead_status: '', lead_remark: '' });
    setFollowupForm({ followup_date: '', followup_remark: '' });
    setOtherServiceId('');
    setOtherServices([]);
    setDetails(null);
    setDetailLoading(true);
    try {
      const res = await fetch(
        `${API_BASE_URL}/v1/crm/franchise-employee-leads/${lead.id}/details`,
        {
          headers: headers(),
        }
      );
      const data = await res.json();
      if (data.success) setDetails(data.data);
      fetchOtherServices(lead.id);
    } catch (error) {
      console.error('Error fetching lead details:', error);
    } finally {
      setDetailLoading(false);
    }
  };

  const fetchOtherServices = async (leadId: number) => {
    try {
      const res = await fetch(
        `${API_BASE_URL}/v1/crm/franchise-employee-leads/${leadId}/other-services`,
        {
          headers: headers(),
        }
      );
      const data = await res.json();
      if (data.success) setOtherServices(data.data || []);
    } catch (error) {
      console.error('Error fetching other services:', error);
    }
  };

  const addOtherService = async () => {
    if (!detailLead || !otherServiceId) return;
    setOtherSaving(true);
    try {
      const res = await fetch(
        `${API_BASE_URL}/v1/crm/franchise-employee-leads/${detailLead.id}/other-services`,
        {
          method: 'POST',
          headers: headers(),
          body: JSON.stringify({ service_id: Number(otherServiceId) }),
        }
      );
      const data = await res.json();
      if (data.success) {
        setOtherServiceId('');
        fetchOtherServices(detailLead.id);
      } else {
        setDetailMsg(data.error || data.message || 'Failed to add service');
      }
    } catch {
      setDetailMsg('Network error');
    } finally {
      setOtherSaving(false);
    }
  };

  const submitEdit = async () => {
    if (!detailLead) return;
    setDetailSaving(true);
    setDetailMsg('');
    try {
      const res = await fetch(`${API_BASE_URL}/v1/crm/franchise-employee-leads/${detailLead.id}`, {
        method: 'PUT',
        headers: headers(),
        body: JSON.stringify(editForm),
      });
      const data = await res.json();
      if (data.success) {
        setDetailMsg('Lead updated successfully');
        refreshAll();
      } else {
        setDetailMsg(data.error || 'Failed to update');
      }
    } catch {
      setDetailMsg('Network error');
    } finally {
      setDetailSaving(false);
    }
  };

  const submitStatus = async () => {
    if (!detailLead || !statusForm.lead_status) return;
    setDetailSaving(true);
    setDetailMsg('');
    try {
      const res = await fetch(
        `${API_BASE_URL}/v1/crm/franchise-employee-leads/${detailLead.id}/status`,
        {
          method: 'POST',
          headers: headers(),
          body: JSON.stringify({
            lead_status: Number(statusForm.lead_status),
            lead_remark: statusForm.lead_remark,
          }),
        }
      );
      const data = await res.json();
      if (data.success) {
        setDetailMsg(data.message || 'Status updated');
        setStatusForm({ lead_status: '', lead_remark: '' });
        refreshAll();
        // refresh remarks list
        const dres = await fetch(
          `${API_BASE_URL}/v1/crm/franchise-employee-leads/${detailLead.id}/details`,
          { headers: headers() }
        );
        const ddata = await dres.json();
        if (ddata.success) setDetails(ddata.data);
      } else {
        setDetailMsg(data.message || data.error || 'Failed to update status');
      }
    } catch {
      setDetailMsg('Network error');
    } finally {
      setDetailSaving(false);
    }
  };

  const submitFollowup = async () => {
    if (!detailLead || !followupForm.followup_date) return;
    setDetailSaving(true);
    setDetailMsg('');
    try {
      const res = await fetch(
        `${API_BASE_URL}/v1/crm/franchise-employee-leads/${detailLead.id}/followup`,
        {
          method: 'POST',
          headers: headers(),
          body: JSON.stringify(followupForm),
        }
      );
      const data = await res.json();
      if (data.success) {
        setDetailMsg('Followup added');
        setFollowupForm({ followup_date: '', followup_remark: '' });
        refreshAll();
        const dres = await fetch(
          `${API_BASE_URL}/v1/crm/franchise-employee-leads/${detailLead.id}/details`,
          { headers: headers() }
        );
        const ddata = await dres.json();
        if (ddata.success) setDetails(ddata.data);
      } else {
        setDetailMsg(data.error || 'Failed to add followup');
      }
    } catch {
      setDetailMsg('Network error');
    } finally {
      setDetailSaving(false);
    }
  };

  const openFollowups = async () => {
    setFollowupsLoading(true);
    setFollowups([]);
    try {
      const res = await fetch(`${API_BASE_URL}/v1/crm/franchise-employee-followups-today`, {
        headers: headers(),
      });
      const data = await res.json();
      if (data.success) setFollowups(data.data || []);
    } catch {
      setFollowups([]);
    } finally {
      setFollowupsLoading(false);
    }
  };

  // ── Remarks modal (+ icon) — old GetRemarks ──
  const openRemarks = async (lead: any) => {
    setRemarksModal({ lead, remarks: [], followupsList: [], loading: true });
    try {
      const res = await fetch(
        `${API_BASE_URL}/v1/crm/franchise-employee-leads/${lead.id}/details`,
        {
          headers: headers(),
        }
      );
      const data = await res.json();
      if (data.success) {
        setRemarksModal({
          lead,
          remarks: data.data.remarks || [],
          followupsList: data.data.followups || [],
          loading: false,
        });
      } else {
        setRemarksModal({ lead, remarks: [], followupsList: [], loading: false });
      }
    } catch {
      setRemarksModal({ lead, remarks: [], followupsList: [], loading: false });
    }
  };

  // ── Customer creation modal — old #addCustomer (opens when status = CUSTOMER) ──
  const openCustomerModal = async (lead: any) => {
    // Old flow fetched lead info via Get-Lead-Information; we already have the row
    setCustModal({
      open: true,
      lead,
      saving: false,
      msg: '',
      packages: [],
      allServices: services,
      categoryId: '0',
      isCustom: false,
      price: 0,
      discounted: 0,
      couponMsg: '',
      screenshot: null,
      form: {
        customer_name: lead.name || '',
        customer_businessName: '',
        customer_email: lead.email || '',
        customer_mobile: lead.contact || '',
        customer_state: lead.state || '',
        customer_city: lead.city || '',
        customer_service: '',
        is_custom: '0',
        custom_package_name: '',
        custom_package_services: [],
        customer_payment_mode: '',
        customer_paid_amount: '',
        customer_unpaid_amount: '',
        customer_due_date: '',
        customer_comment: '',
        apply_coupon: '',
      },
    });
  };

  const custFetchPackages = async (catId: string) => {
    if (!custModal || catId === '0') return;
    try {
      const res = await fetch(`${API_BASE_URL}/v1/crm/services-by-category/${catId}`, {
        headers: { Authorization: `Bearer ${staffToken}` },
      });
      const data = await res.json();
      if (data.success) {
        const list = (data.data || []).filter((p: any) => [1, 2, 3, 4].includes(Number(p.cp_type)));
        setCustModal((m) => (m ? { ...m, packages: list } : m));
        const first = list[0]?.cp_id;
        if (first) {
          setCustModal((m) =>
            m ? { ...m, form: { ...m.form, customer_service: String(first) } } : m
          );
          custRefreshPrice(String(first), '');
        }
      }
    } catch (error) {
      console.error('Error fetching packages:', error);
    }
  };

  const custRefreshPrice = async (cpId: string, coupon: string) => {
    try {
      const res = await fetch(`${API_BASE_URL}/v1/crm/franchise-service-price?cp_id=${cpId}`, {
        headers: { Authorization: `Bearer ${staffToken}` },
      });
      const data = await res.json();
      const price = data.success ? Number(data.data || 0) : 0;
      setCustModal((m) => (m ? { ...m, price, discounted: price } : m));
      if (coupon) {
        const cres = await fetch(
          `${API_BASE_URL}/v1/crm/franchise-apply-coupon?total_price=${price}&coupon_code=${encodeURIComponent(coupon)}`,
          { headers: { Authorization: `Bearer ${staffToken}` } }
        );
        const cdata = await cres.json();
        if (cdata.success) {
          setCustModal((m) =>
            m ? { ...m, discounted: Number(cdata.data), couponMsg: 'Coupon Apply Successfully' } : m
          );
        } else {
          setCustModal((m) =>
            m ? { ...m, discounted: price, couponMsg: cdata.error || 'Invalid coupon' } : m
          );
        }
      }
    } catch {
      setCustModal((m) => (m ? { ...m, price: 0, discounted: 0 } : m));
    }
  };

  const custApplyCoupon = (code: string) => {
    setCustModal((m) => (m ? { ...m, form: { ...m.form, apply_coupon: code } } : m));
    if (!custModal) return;
    const price = custModal.price;
    if (!price) {
      setCustModal((m) => (m ? { ...m, couponMsg: 'select category and service' } : m));
      return;
    }
    custRefreshPrice(custModal.form.customer_service, code);
  };

  const custOnEmiChange = (v: string) => {
    setCustModal((m) => {
      if (!m) return m;
      const total = m.discounted;
      if (v === '1') {
        return {
          ...m,
          form: {
            ...m.form,
            customer_payment_mode: v,
            customer_paid_amount: String(total),
            customer_unpaid_amount: '0',
            customer_due_date: '',
          },
        };
      }
      const paid = Number(m.form.customer_paid_amount) || 0;
      const unpaid = Math.max(0, total - paid);
      const d = new Date();
      d.setDate(d.getDate() + 15);
      return {
        ...m,
        form: {
          ...m.form,
          customer_payment_mode: v,
          customer_unpaid_amount: String(unpaid),
          customer_due_date: d.toISOString().slice(0, 10),
        },
      };
    });
  };

  const custOnPaidChange = (val: string) => {
    setCustModal((m) => {
      if (!m) return m;
      const total = m.discounted;
      const paid = Number(val) || 0;
      const unpaid = Math.max(0, total - paid);
      let due = m.form.customer_due_date;
      if (m.form.customer_payment_mode && m.form.customer_payment_mode !== '1') {
        const d = new Date();
        d.setDate(d.getDate() + 15);
        due = d.toISOString().slice(0, 10);
      } else {
        due = '';
      }
      return {
        ...m,
        form: {
          ...m.form,
          customer_paid_amount: val,
          customer_unpaid_amount: String(unpaid),
          customer_due_date: due,
        },
      };
    });
  };

  const submitCustomer = async () => {
    if (!custModal) return;
    const { lead, form } = custModal;
    setCustModal({ ...custModal, saving: true, msg: '' });
    try {
      const fd = new FormData();
      fd.append('customer_name', form.customer_name);
      fd.append('customer_businessName', form.customer_businessName);
      fd.append('customer_email', form.customer_email);
      fd.append('customer_mobile', form.customer_mobile);
      fd.append('customer_state', form.customer_state);
      fd.append('customer_city', form.customer_city);
      fd.append('customer_service', form.customer_service || '');
      fd.append('is_custom', form.is_custom || '0');
      fd.append('custom_package_name', form.custom_package_name || '');
      (form.custom_package_services || []).forEach((s: any) =>
        fd.append('custom_package_services[]', String(s))
      );
      fd.append('customer_total_service_price', String(custModal.discounted || 0));
      fd.append('apply_coupon', form.apply_coupon || '');
      fd.append('customer_payment_mode', form.customer_payment_mode || '1');
      fd.append('customer_paid_amount', form.customer_paid_amount || '0');
      fd.append('customer_unpaid_amount', form.customer_unpaid_amount || '0');
      fd.append('customer_due_date', form.customer_due_date || '');
      fd.append('customer_comment', form.customer_comment || '');
      if (custModal.screenshot) fd.append('payment_screenshot', custModal.screenshot);

      const res = await fetch(
        `${API_BASE_URL}/v1/crm/franchise-employee-leads/${lead.id}/convert-customer`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${staffToken}` },
          body: fd,
        }
      );
      const data = await res.json();
      if (data.success) {
        setCustModal({ ...custModal, saving: false, msg: 'Customer created successfully!' });
        setTimeout(() => {
          setCustModal(null);
          setDetailLead(null);
          refreshAll();
        }, 1200);
      } else {
        setCustModal({
          ...custModal,
          saving: false,
          msg: data.message || data.error || 'Failed to create customer',
        });
      }
    } catch {
      setCustModal({ ...custModal, saving: false, msg: 'Network error' });
    }
  };

  const getStatusBadge = (status: any) => {
    const code = Number(status ?? 0);
    const info = LEAD_STATUS_LABELS[code] || {
      label: 'New',
      color: 'bg-emerald-100 text-emerald-700',
    };
    return (
      <span className={`px-2 py-1 rounded text-xs font-medium whitespace-nowrap ${info.color}`}>
        {info.label}
      </span>
    );
  };

  const lastRemark = details?.remarks?.[0]?.lead_remark || '';
  const lastFollowup = details?.followups?.[0]?.followup_remark || '';

  return (
    <div className="space-y-4">
      {/* Status KPI Pills — same as old FED manage_clients */}
      <div className="flex flex-wrap items-center gap-2">
        {STATUS_KPIS.map((kpi) => (
          <button
            key={String(kpi.id)}
            type="button"
            onClick={() => {
              setActiveStatus(kpi.id);
              setCurrentPage(1);
            }}
            className={`etx-filter-pill py-1 px-3 ${activeStatus === kpi.id ? 'is-selected' : ''}`}
            aria-pressed={activeStatus === kpi.id}
          >
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-extrabold uppercase tracking-tight">
                {kpi.label}
              </span>
              <span
                className="etx-pill-count text-[11px] font-mono font-bold px-1.5 rounded-full"
                style={{ '--tone': kpi.cBase } as React.CSSProperties}
              >
                {stats[kpi.statKey] != null ? Number(stats[kpi.statKey]).toLocaleString() : '--'}
              </span>
            </div>
          </button>
        ))}
        <button
          type="button"
          onClick={openFollowups}
          className="etx-filter-pill py-1 px-3"
          title="Show Today's Followup Calls"
        >
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-extrabold uppercase tracking-tight">
              Today's Followup
            </span>
            <span
              className="etx-pill-count text-[11px] font-mono font-bold px-1.5 rounded-full"
              style={{ '--tone': '#0EA5E9' } as React.CSSProperties}
            >
              {stats.followupToday != null ? Number(stats.followupToday).toLocaleString() : '--'}
            </span>
          </div>
        </button>
        {activeStatus !== 'all' && (
          <button
            onClick={() => {
              setActiveStatus('all');
              setCurrentPage(1);
            }}
            className="text-[10px] font-bold text-red-500 hover:text-red-700 underline px-1"
          >
            × Clear Filter
          </button>
        )}
      </div>

      {/* Main Table Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-[#FCFCFD]">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h6 className="text-sm font-bold text-slate-800">Manage Leads</h6>
            <span className="text-[11px] text-slate-400">{total.toLocaleString()} leads</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => {
                setAddOpen(true);
                setAddMsg('');
                setAddForm(EMPTY_FORM);
              }}
              className="h-9 px-3 text-xs font-bold text-white bg-[#1B365D] rounded-lg hover:bg-[#14304f] flex items-center gap-1.5"
            >
              <UserPlus className="w-4 h-4" /> Add New Lead
            </button>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search name, email, contact..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-9 w-64 pl-9 pr-3 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20 bg-white"
              />
            </div>
            <button
              onClick={refreshAll}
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
                <th className="px-2 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider w-10"></th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider w-10">
                  #
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Name
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  FDate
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
                  Added By
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Assign Date
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={12} className="px-4 py-10 text-center text-sm text-slate-500">
                    Loading leads...
                  </td>
                </tr>
              ) : leads.length === 0 ? (
                <tr>
                  <td colSpan={12} className="px-4 py-10 text-center text-sm text-slate-500">
                    No leads found
                  </td>
                </tr>
              ) : (
                leads.map((lead, idx) => (
                  <tr key={lead.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-2 py-2.5">
                      <button
                        onClick={() => openRemarks(lead)}
                        className="text-emerald-600 hover:text-emerald-700"
                        title="View Remarks"
                      >
                        <PlusCircle className="w-4 h-4" />
                      </button>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-400">
                      {(currentPage - 1) * limit + idx + 1}
                    </td>
                    <td className="px-3 py-2.5">
                      <button
                        onClick={() => openDetails(lead)}
                        className="text-sm font-semibold text-[#1B365D] hover:underline text-left"
                      >
                        {lead.name || 'N/A'}
                      </button>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">{fmtDate(lead.date)}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">{lead.email || 'N/A'}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">{lead.contact || 'N/A'}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">{lead.state || 'N/A'}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">{lead.city || 'N/A'}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">
                      {lead.service_name || lead.service || 'N/A'}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">You</td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">
                      {fmtDate(lead.assign_date)}
                    </td>
                    <td className="px-3 py-2.5">{getStatusBadge(lead.lead_status)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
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

      {/* Add New Lead Modal */}
      {addOpen && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => !addSaving && setAddOpen(false)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-lg shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Add New Lead</h3>
              <button
                onClick={() => setAddOpen(false)}
                className="p-1 hover:bg-slate-100 rounded-lg"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <div className="p-6 space-y-3">
              {addMsg && (
                <div className="text-xs rounded-lg px-3 py-2 bg-red-50 text-red-700 border border-red-200">
                  {addMsg}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <input
                  value={addForm.name}
                  onChange={(e) => setAddForm({ ...addForm, name: e.target.value })}
                  placeholder="Name"
                  className="h-10 px-3 text-sm border border-slate-200 rounded-lg"
                />
                <input
                  value={addForm.email}
                  onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
                  placeholder="Email"
                  className="h-10 px-3 text-sm border border-slate-200 rounded-lg"
                />
                <input
                  value={addForm.contact}
                  onChange={(e) => setAddForm({ ...addForm, contact: e.target.value })}
                  placeholder="Contact"
                  className="h-10 px-3 text-sm border border-slate-200 rounded-lg"
                />
                <select
                  value={addForm.service}
                  onChange={(e) => setAddForm({ ...addForm, service: e.target.value })}
                  className="h-10 px-3 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">Select Service</option>
                  {services.map((s) => (
                    <option key={s.service_id} value={s.service_id}>
                      {s.service_name}
                    </option>
                  ))}
                </select>
                <input
                  value={addForm.state}
                  onChange={(e) => setAddForm({ ...addForm, state: e.target.value })}
                  placeholder="State"
                  className="h-10 px-3 text-sm border border-slate-200 rounded-lg"
                />
                <input
                  value={addForm.city}
                  onChange={(e) => setAddForm({ ...addForm, city: e.target.value })}
                  placeholder="City"
                  className="h-10 px-3 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  onClick={submitAdd}
                  disabled={addSaving || !addForm.name || !addForm.contact}
                  className="px-5 py-2 text-sm font-bold text-white bg-[#1B365D] rounded-lg hover:bg-[#14304f] disabled:opacity-50"
                >
                  {addSaving ? 'Adding...' : 'Add Lead'}
                </button>
                <button
                  onClick={() => setAddOpen(false)}
                  disabled={addSaving}
                  className="px-5 py-2 text-sm font-bold text-slate-600 bg-slate-200 rounded-lg hover:bg-slate-300"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Lead Details Modal — Edit / Status / Followup / Remarks (old 4-tab modal) */}
      {detailLead && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => setDetailLead(null)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white z-10">
              <div>
                <h3 className="font-bold text-slate-900">Lead Details</h3>
                <p className="text-xs text-slate-500">
                  {detailLead.name} — {detailLead.contact}
                </p>
              </div>
              <button
                onClick={() => setDetailLead(null)}
                className="p-1 hover:bg-slate-100 rounded-lg"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            {/* Tabs */}
            <div className="px-6 pt-3 flex gap-1 border-b border-slate-100">
              {(
                [
                  ['edit', 'Edit Lead'],
                  ['status', 'Update Status'],
                  ['followup', 'Add Followup'],
                  ['other', 'Other Services'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setDetailTab(key)}
                  className={`px-3 py-2 text-xs font-bold rounded-t-lg ${detailTab === key ? 'bg-[#1B365D] text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="p-6">
              {detailMsg && (
                <div className="mb-3 text-xs rounded-lg px-3 py-2 bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {detailMsg}
                </div>
              )}

              {detailTab === 'edit' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      value={editForm.name}
                      onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                      placeholder="Name"
                      className="h-10 px-3 text-sm border border-slate-200 rounded-lg"
                    />
                    <input
                      value={editForm.email}
                      onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                      placeholder="Email"
                      className="h-10 px-3 text-sm border border-slate-200 rounded-lg"
                    />
                    <input
                      value={editForm.contact}
                      onChange={(e) => setEditForm({ ...editForm, contact: e.target.value })}
                      placeholder="Contact"
                      className="h-10 px-3 text-sm border border-slate-200 rounded-lg"
                    />
                    <select
                      value={editForm.service}
                      onChange={(e) => setEditForm({ ...editForm, service: e.target.value })}
                      className="h-10 px-3 text-sm border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="">Select Service</option>
                      {services.map((s) => (
                        <option key={s.service_id} value={s.service_id}>
                          {s.service_name}
                        </option>
                      ))}
                    </select>
                    <input
                      value={editForm.state}
                      onChange={(e) => setEditForm({ ...editForm, state: e.target.value })}
                      placeholder="State"
                      className="h-10 px-3 text-sm border border-slate-200 rounded-lg"
                    />
                    <input
                      value={editForm.city}
                      onChange={(e) => setEditForm({ ...editForm, city: e.target.value })}
                      placeholder="City"
                      className="h-10 px-3 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                  <button
                    onClick={submitEdit}
                    disabled={detailSaving}
                    className="px-5 py-2 text-sm font-bold text-white bg-[#1B365D] rounded-lg hover:bg-[#14304f] disabled:opacity-50"
                  >
                    {detailSaving ? 'Updating...' : 'Update Lead'}
                  </button>
                </div>
              )}

              {detailTab === 'status' && (
                <div className="space-y-3">
                  <select
                    value={statusForm.lead_status}
                    onChange={(e) => {
                      const v = e.target.value;
                      // Old flow: selecting CUSTOMER opens the Add Customer modal instead of status submit
                      if (v === '5') {
                        setStatusForm({ lead_status: '', lead_remark: '' });
                        openCustomerModal(detailLead);
                      } else {
                        setStatusForm({ ...statusForm, lead_status: v });
                      }
                    }}
                    className="w-full h-10 px-3 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">Select Status</option>
                    {LEAD_STATUS_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <textarea
                    value={statusForm.lead_remark}
                    onChange={(e) => setStatusForm({ ...statusForm, lead_remark: e.target.value })}
                    rows={3}
                    placeholder="Lead Remark"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                  {lastRemark && (
                    <textarea
                      readOnly
                      value={lastRemark}
                      rows={2}
                      placeholder="Last Lead Remark"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50"
                    />
                  )}
                  <button
                    onClick={submitStatus}
                    disabled={detailSaving || !statusForm.lead_status}
                    className="px-5 py-2 text-sm font-bold text-white bg-[#1B365D] rounded-lg hover:bg-[#14304f] disabled:opacity-50"
                  >
                    {detailSaving ? 'Adding...' : 'Add'}
                  </button>
                </div>
              )}

              {detailTab === 'followup' && (
                <div className="space-y-3">
                  <input
                    type="date"
                    value={followupForm.followup_date}
                    onChange={(e) =>
                      setFollowupForm({ ...followupForm, followup_date: e.target.value })
                    }
                    className="w-full h-10 px-3 text-sm border border-slate-200 rounded-lg"
                  />
                  <textarea
                    value={followupForm.followup_remark}
                    onChange={(e) =>
                      setFollowupForm({ ...followupForm, followup_remark: e.target.value })
                    }
                    rows={3}
                    placeholder="Followup Remark"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                  {lastFollowup && (
                    <textarea
                      readOnly
                      value={lastFollowup}
                      rows={2}
                      placeholder="Last Followup Remark"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50"
                    />
                  )}
                  <button
                    onClick={submitFollowup}
                    disabled={detailSaving || !followupForm.followup_date}
                    className="px-5 py-2 text-sm font-bold text-white bg-[#1B365D] rounded-lg hover:bg-[#14304f] disabled:opacity-50"
                  >
                    {detailSaving ? 'Adding...' : 'Add'}
                  </button>
                </div>
              )}

              {detailTab === 'other' && (
                <div className="space-y-4">
                  {/* Add Other Services — old tab4 */}
                  <div className="flex gap-2">
                    <select
                      value={otherServiceId}
                      onChange={(e) => setOtherServiceId(e.target.value)}
                      className="flex-1 h-10 px-3 text-sm border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="">Select Service</option>
                      {services.map((s) => (
                        <option key={s.service_id} value={s.service_id}>
                          {s.service_name}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={addOtherService}
                      disabled={otherSaving || !otherServiceId}
                      className="px-5 py-2 text-sm font-bold text-white bg-red-500 rounded-lg hover:bg-red-600 disabled:opacity-50"
                    >
                      {otherSaving ? 'Adding...' : 'Add'}
                    </button>
                  </div>

                  {/* Other Services list — old #leadsOtherService */}
                  <div>
                    <h4 className="text-xs font-bold text-slate-500 uppercase mb-2">
                      Other Services
                    </h4>
                    {otherServices.length === 0 ? (
                      <p className="text-xs text-slate-400">No other services added</p>
                    ) : (
                      <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                        {otherServices.map((s: any) => (
                          <div key={s.id} className="px-3 py-2 text-xs text-slate-700">
                            {s.service_name || `Service #${s.service_id}`}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Remarks Modal — old GetRemarks (+ icon) */}
      {remarksModal && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => setRemarksModal(null)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-lg max-h-[80vh] overflow-y-auto shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white z-10">
              <h3 className="font-bold text-slate-900">Lead Remarks — {remarksModal.lead.name}</h3>
              <button
                onClick={() => setRemarksModal(null)}
                className="p-1 hover:bg-slate-100 rounded-lg"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <div className="p-4 space-y-4">
              {remarksModal.loading ? (
                <p className="text-sm text-slate-500 text-center py-6">Loading...</p>
              ) : (
                <>
                  <div>
                    <h4 className="text-xs font-bold text-slate-500 uppercase mb-2">Remarks</h4>
                    {remarksModal.remarks.length === 0 ? (
                      <p className="text-xs text-slate-400">No remarks yet</p>
                    ) : (
                      <div className="space-y-2">
                        {remarksModal.remarks.map((r: any) => (
                          <div key={r.id} className="text-xs bg-slate-50 rounded-lg px-3 py-2">
                            <div className="flex items-center justify-between">
                              {getStatusBadge(r.lead_status)}
                              <span className="text-slate-400">{fmtDate(r.date)}</span>
                            </div>
                            <p className="text-slate-600 mt-1">{r.lead_remark || '—'}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-500 uppercase mb-2">Followups</h4>
                    {remarksModal.followupsList.length === 0 ? (
                      <p className="text-xs text-slate-400">No followups yet</p>
                    ) : (
                      <div className="space-y-2">
                        {remarksModal.followupsList.map((f: any) => (
                          <div key={f.id} className="text-xs bg-slate-50 rounded-lg px-3 py-2">
                            <p className="font-semibold text-slate-700">
                              {fmtDate(f.followup_date)}
                            </p>
                            <p className="text-slate-600 mt-1">{f.followup_remark || '—'}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Customer Modal — old #addCustomer (opens on CUSTOMER status) */}
      {custModal && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => !custModal.saving && setCustModal(null)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-4xl max-h-[92vh] overflow-y-auto shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 sticky top-0 bg-white z-10">
              <h3 className="font-bold text-slate-900">Add New Customer</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                <strong>Note:</strong> If you don't have any details please mention NA —{' '}
                {custModal.lead?.name}
              </p>
            </div>
            <div className="p-6 space-y-4">
              {custModal.msg && (
                <div
                  className={`text-xs rounded-lg px-3 py-2 ${custModal.msg.includes('success') ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}
                >
                  {custModal.msg}
                </div>
              )}

              {/* Name / Business / Email */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-500 uppercase">Name</label>
                  <input
                    value={custModal.form.customer_name}
                    onChange={(e) =>
                      setCustModal({
                        ...custModal,
                        form: { ...custModal.form, customer_name: e.target.value },
                      })
                    }
                    className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg"
                    placeholder="Customer Name"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500 uppercase">
                    Company/Shop Name
                  </label>
                  <input
                    value={custModal.form.customer_businessName}
                    onChange={(e) =>
                      setCustModal({
                        ...custModal,
                        form: { ...custModal.form, customer_businessName: e.target.value },
                      })
                    }
                    className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg"
                    placeholder="Business Name"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500 uppercase">Email</label>
                  <input
                    value={custModal.form.customer_email}
                    onChange={(e) =>
                      setCustModal({
                        ...custModal,
                        form: { ...custModal.form, customer_email: e.target.value },
                      })
                    }
                    className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg"
                    placeholder="Email"
                  />
                </div>
              </div>

              {/* Mobile / State / City */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-500 uppercase">
                    Mobile No
                  </label>
                  <input
                    value={custModal.form.customer_mobile}
                    onChange={(e) =>
                      setCustModal({
                        ...custModal,
                        form: { ...custModal.form, customer_mobile: e.target.value },
                      })
                    }
                    className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg"
                    placeholder="Mobile No"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500 uppercase">State</label>
                  <input
                    value={custModal.form.customer_state}
                    onChange={(e) =>
                      setCustModal({
                        ...custModal,
                        form: { ...custModal.form, customer_state: e.target.value },
                      })
                    }
                    className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg"
                    placeholder="State"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500 uppercase">City</label>
                  <input
                    value={custModal.form.customer_city}
                    onChange={(e) =>
                      setCustModal({
                        ...custModal,
                        form: { ...custModal.form, customer_city: e.target.value },
                      })
                    }
                    className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg"
                    placeholder="City"
                  />
                </div>
              </div>

              {/* Custom Package / Category / Service / Total */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-500 uppercase">
                    Custom Package
                  </label>
                  <select
                    value={custModal.form.is_custom}
                    onChange={(e) =>
                      setCustModal({
                        ...custModal,
                        isCustom: e.target.value === '1',
                        form: { ...custModal.form, is_custom: e.target.value },
                      })
                    }
                    className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="0">No</option>
                    <option value="1">Yes</option>
                  </select>
                </div>
                {!custModal.isCustom ? (
                  <>
                    <div>
                      <label className="text-[11px] font-bold text-slate-500 uppercase">
                        Category
                      </label>
                      <select
                        value={custModal.categoryId}
                        onChange={(e) => {
                          const v = e.target.value;
                          setCustModal({
                            ...custModal,
                            categoryId: v,
                            packages: [],
                            form: { ...custModal.form, customer_service: '' },
                          });
                          custFetchPackages(v);
                        }}
                        className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg bg-white"
                      >
                        <option value="0">Select Category</option>
                        {categories.map((c) => (
                          <option key={c.category_id} value={c.category_id}>
                            {c.category_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-500 uppercase">
                        Service
                      </label>
                      <select
                        value={custModal.form.customer_service}
                        onChange={(e) => {
                          const v = e.target.value;
                          setCustModal({
                            ...custModal,
                            form: { ...custModal.form, customer_service: v },
                          });
                          custRefreshPrice(v, custModal.form.apply_coupon || '');
                        }}
                        className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg bg-white"
                      >
                        <option value="">Select Services</option>
                        {custModal.packages.map((cp: any) => {
                          const t = Number(cp.cp_type);
                          const label =
                            t === 1
                              ? 'Basic'
                              : t === 2
                                ? 'Standard'
                                : t === 3
                                  ? 'Premium'
                                  : t === 4
                                    ? 'Diamond'
                                    : `Type ${t}`;
                          return (
                            <option
                              key={cp.cp_id}
                              value={cp.cp_id}
                            >{`${cp.service_name || ''} = ${label}`}</option>
                          );
                        })}
                      </select>
                    </div>
                  </>
                ) : (
                  <div className="col-span-2">
                    <label className="text-[11px] font-bold text-slate-500 uppercase">
                      Package Name
                    </label>
                    <input
                      value={custModal.form.custom_package_name}
                      onChange={(e) =>
                        setCustModal({
                          ...custModal,
                          form: { ...custModal.form, custom_package_name: e.target.value },
                        })
                      }
                      className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg"
                      placeholder="Package Name"
                    />
                  </div>
                )}
                <div>
                  <label className="text-[11px] font-bold text-slate-500 uppercase">
                    Total Amount
                  </label>
                  <input
                    readOnly
                    value={inr(custModal.price)}
                    className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg bg-slate-50"
                  />
                </div>
              </div>

              {custModal.isCustom && (
                <div>
                  <label className="text-[11px] font-bold text-slate-500 uppercase">
                    Select Custom Services
                  </label>
                  <select
                    multiple
                    size={4}
                    value={custModal.form.custom_package_services}
                    onChange={(e) => {
                      const vals = Array.from(e.target.selectedOptions).map((o) => o.value);
                      setCustModal({
                        ...custModal,
                        form: { ...custModal.form, custom_package_services: vals },
                      });
                    }}
                    className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {custModal.allServices.map((s) => (
                      <option key={s.service_id} value={s.service_id}>
                        {s.service_name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Coupon / Discount / Payment Mode */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-500 uppercase">
                    Apply Coupon
                  </label>
                  <input
                    value={custModal.form.apply_coupon}
                    onChange={(e) => custApplyCoupon(e.target.value)}
                    className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg"
                    placeholder="enter coupon code if any"
                  />
                  {custModal.couponMsg && (
                    <p
                      className={`text-[11px] mt-1 ${custModal.couponMsg.includes('Successfully') || custModal.couponMsg.includes('success') ? 'text-emerald-600' : 'text-red-500'}`}
                    >
                      {custModal.couponMsg}
                    </p>
                  )}
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500 uppercase">
                    Discount Amount
                  </label>
                  <input
                    readOnly
                    value={inr(custModal.discounted)}
                    className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg bg-slate-50"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500 uppercase">
                    Payment Mode
                  </label>
                  <select
                    value={custModal.form.customer_payment_mode}
                    onChange={(e) => custOnEmiChange(e.target.value)}
                    className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">Select EMI</option>
                    <option value="1">No EMI</option>
                    <option value="2">2 EMI</option>
                    <option value="3">3 EMI</option>
                  </select>
                </div>
              </div>

              {/* Paid / Unpaid / Due */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-500 uppercase">
                    Paid Amount
                  </label>
                  <input
                    value={custModal.form.customer_paid_amount}
                    onChange={(e) => custOnPaidChange(e.target.value)}
                    readOnly={custModal.form.customer_payment_mode === '1'}
                    className={`mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg ${custModal.form.customer_payment_mode === '1' ? 'bg-slate-50' : ''}`}
                    placeholder="Paid Amount"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500 uppercase">
                    Unpaid Amount
                  </label>
                  <input
                    readOnly
                    value={custModal.form.customer_unpaid_amount}
                    className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg bg-slate-50"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500 uppercase">
                    Next Due Date
                  </label>
                  <input
                    type="date"
                    readOnly
                    value={custModal.form.customer_due_date}
                    className="mt-1 w-full h-10 px-3 text-sm border border-slate-200 rounded-lg bg-slate-50"
                  />
                </div>
              </div>

              {/* Comment + Screenshot */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-500 uppercase">
                    Comment Box
                  </label>
                  <textarea
                    value={custModal.form.customer_comment}
                    onChange={(e) =>
                      setCustModal({
                        ...custModal,
                        form: { ...custModal.form, customer_comment: e.target.value },
                      })
                    }
                    rows={3}
                    className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    placeholder="Comment ..."
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500 uppercase">
                    Upload Payment Screenshot
                  </label>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.pdf"
                    onChange={(e) =>
                      setCustModal({ ...custModal, screenshot: e.target.files?.[0] || null })
                    }
                    className="mt-1 w-full text-xs border border-slate-200 rounded-lg px-3 py-2"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">JPG, PNG, PDF — max 2MB</p>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={submitCustomer}
                  disabled={
                    custModal.saving ||
                    !custModal.form.customer_name ||
                    !custModal.form.customer_mobile ||
                    !custModal.form.customer_payment_mode
                  }
                  className="px-6 py-2.5 text-sm font-bold text-white bg-[#1B365D] rounded-lg hover:bg-[#14304f] disabled:opacity-50"
                >
                  {custModal.saving ? 'Adding...' : 'Add'}
                </button>
                <button
                  onClick={() => setCustModal(null)}
                  disabled={custModal.saving}
                  className="px-6 py-2.5 text-sm font-bold text-white bg-slate-600 rounded-lg hover:bg-slate-700 disabled:opacity-50"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Today's Followup Calls Modal */}
      {followups !== null && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => setFollowups(null)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-lg max-h-[80vh] overflow-y-auto shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white z-10">
              <h3 className="font-bold text-slate-900 flex items-center gap-2">
                <PhoneCall className="w-4 h-4 text-[#1B365D]" /> Today's Followup Calls
              </h3>
              <button
                onClick={() => setFollowups(null)}
                className="p-1 hover:bg-slate-100 rounded-lg"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <div className="p-4">
              {followupsLoading ? (
                <p className="text-sm text-slate-500 text-center py-6">Loading...</p>
              ) : followups.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-6">
                  No followup calls scheduled for today
                </p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-[11px] font-bold text-slate-500 uppercase border-b border-slate-100">
                      <th className="py-2 pr-3">Client Name</th>
                      <th className="py-2 pr-3">Contact</th>
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2">Remark</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {followups.map((f: any) => (
                      <tr key={f.id}>
                        <td className="py-2 pr-3 text-xs font-semibold text-slate-700">
                          {f.client_name || 'N/A'}
                        </td>
                        <td className="py-2 pr-3 text-xs text-slate-600">{f.contact || 'N/A'}</td>
                        <td className="py-2 pr-3 text-xs text-slate-600">
                          {fmtDate(f.followup_date)}
                        </td>
                        <td className="py-2 text-xs text-slate-600">{f.followup_remark || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
