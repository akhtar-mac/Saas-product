import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/store/auth-store';
import { RoleType } from '@etaxwala/types';
import { Plus, Phone, ChevronDown, X, User, Trash2 } from 'lucide-react';
import { CrmModal } from '@/components/ui/crm-modal';
import { API_BASE_URL } from '@/lib/api-base';
import { hasUserPermission } from './permissions';
import { ListExportToolbar } from './export/list-export-toolbar';
import { fetchAllPages, standardCrmColumns } from './export/list-export';
import * as XLSX from 'xlsx';

interface Lead {
  id: number;
  date: string;
  name: string;
  contact: string;
  email?: string;
  state: string;
  city: string;
  service: string;
  addedBy: string;
  isAssign: boolean;
  leadScore?: string;
  leadSource?: string;
  fDate?: string;
  assignTo?: string;
  assignDate?: string;
  status: string;
  remarks?: { staff: string; note: string; date: string; source: string }[];
  followupRemarks?: { date: string; remark: string; staff: string }[];
  note?: string;
  quotedPrice?: string;
}

const INITIAL_LEADS: Lead[] = [
  {
    id: 1,
    date: '2026-09-04',
    name: 'Suresh Nimbalkar',
    contact: '9822440789',
    email: 'suresh.n@gmail.com',
    state: 'Maharashtra',
    city: 'Daund',
    service: 'Multistate Registration',
    addedBy: 'Facebook',
    isAssign: false,
    leadScore: '85%',
    leadSource: 'Main',
    fDate: '2026-07-01',
    assignTo: 'Demo Agent',
    assignDate: '2026-09-04 10:02:17',
    status: 'New',
    note: 'Interested in Multistate Cooperative Society setup for sugar factory area.',
    remarks: [
      { staff: 'Demo Agent', note: 'DONE', date: '20/7/2026, 6:52:13 pm', source: 'etaxwala' },
      {
        staff: 'Demo Agent',
        note: 'CALL NOT REC...',
        date: '11/7/2026, 5:31:32 pm',
        source: 'etaxwala',
      },
    ],
  },
  {
    id: 2,
    date: '2026-09-04',
    name: 'Ramesh pandurang Nakhate',
    contact: '7588090566',
    email: 'nakhate.ramesh@gmail.com',
    state: 'Maharashtra',
    city: 'Karanja',
    service: 'Multistate Registration',
    addedBy: 'Facebook',
    isAssign: false,
    leadScore: '70%',
    leadSource: 'Main',
    fDate: '2026-07-04',
    assignTo: 'Demo Agent',
    assignDate: '2026-09-04 10:02:17',
    status: 'New',
    remarks: [
      {
        staff: 'Demo Agent',
        note: 'CALL NOT REC...',
        date: '9/7/2026, 4:11:34 pm',
        source: 'etaxwala',
      },
    ],
  },
  {
    id: 3,
    date: '2026-09-04',
    name: 'Adv Kailas Khandbahale',
    contact: '9922624141',
    email: 'adv.kailas@yahoo.com',
    state: 'Maharashtra',
    city: 'Nashik',
    service: 'Multistate Registration',
    addedBy: 'Facebook',
    isAssign: false,
    leadScore: '92%',
    leadSource: 'Main',
    fDate: '2026-07-20',
    assignTo: 'Demo Agent',
    assignDate: '2026-09-04 10:02:17',
    status: 'New',
    remarks: [
      {
        staff: 'Demo Agent',
        note: 'HE SAID COME TO OFFICE',
        date: '7/7/2026, 2:43:01 pm',
        source: 'etaxwala',
      },
    ],
  },
  {
    id: 4,
    date: '2026-09-04',
    name: 'Mahesh Solanke',
    contact: '9767942942',
    email: 'solankem@gmail.com',
    state: 'Maharashtra',
    city: 'Beed',
    service: 'Multistate Registration',
    addedBy: 'Facebook',
    isAssign: false,
    leadScore: '60%',
    leadSource: 'Main',
    fDate: '2026-08-01',
    assignTo: 'Demo Agent',
    assignDate: '2026-09-04 10:02:17',
    status: 'New',
    remarks: [
      {
        staff: 'Demo Agent',
        note: 'ASK FOR STATEMENTS...',
        date: '17/6/2026, 7:20:02 pm',
        source: 'etaxwala',
      },
    ],
  },
  {
    id: 5,
    date: '2026-09-04',
    name: 'Akash Sonar',
    contact: '8378889970',
    email: 'akashsonar@gmail.com',
    state: 'NA',
    city: 'Malegaon',
    service: 'Multistate Registration',
    addedBy: 'Facebook',
    isAssign: false,
    leadScore: '50%',
    leadSource: 'Main',
    fDate: 'No Date',
    assignTo: 'Not Assigned',
    assignDate: '2026-09-04 00:00:00',
    status: 'New',
  },
  {
    id: 6,
    date: '2026-09-04',
    name: 'Babu rane',
    contact: '8425900269',
    email: 'baburane@gmail.com',
    state: 'Maharashtra',
    city: 'Mumbai',
    service: 'Multistate Registration',
    addedBy: 'Facebook',
    isAssign: false,
    leadScore: '75%',
    leadSource: 'Main',
    fDate: '2026-07-20',
    assignTo: 'Demo Agent',
    assignDate: '2026-09-04 10:02:17',
    status: 'New',
  },
  {
    id: 7,
    date: '2026-09-04',
    name: 'फुलारी',
    contact: '7218881000',
    email: 'fulari@gmail.com',
    state: 'Maharashtra',
    city: 'Solapur',
    service: 'Multistate Registration',
    addedBy: 'Facebook',
    isAssign: false,
    leadScore: '80%',
    leadSource: 'Main',
    fDate: 'No Date',
    assignTo: 'Not Assigned',
    assignDate: '2026-09-04 00:00:00',
    status: 'New',
  },
  {
    id: 8,
    date: '2026-09-04',
    name: 'gurudatt traders',
    contact: '8884390121',
    email: 'gurudatt@gmail.com',
    state: 'Karnataka',
    city: 'Kagwad',
    service: 'Multistate Registration',
    addedBy: 'Facebook',
    isAssign: false,
    leadScore: '65%',
    leadSource: 'Main',
    fDate: 'No Date',
    assignTo: 'Not Assigned',
    assignDate: '2026-09-04 00:00:00',
    status: 'New',
  },
  {
    id: 9,
    date: '2026-09-04',
    name: 'Tushar Tapele 2891',
    contact: '9764361576',
    email: 'tushar2891@gmail.com',
    state: 'Maharashtra',
    city: 'Magalvedha',
    service: 'Multistate Registration',
    addedBy: 'Facebook',
    isAssign: false,
    leadScore: '55%',
    leadSource: 'Main',
    fDate: 'No Date',
    assignTo: 'Not Assigned',
    assignDate: '2026-09-04 00:00:00',
    status: 'New',
  },
  {
    id: 10,
    date: '2026-09-04',
    name: 'ANTKALA BHAURAV JADHAV',
    contact: '8080085328',
    email: 'antkala@gmail.com',
    state: 'Maharashtra',
    city: 'NA',
    service: 'Producer Company Audit and Compliances',
    addedBy: 'Demo Agent',
    isAssign: true,
    leadScore: '88%',
    leadSource: 'Main',
    fDate: '2026-07-20',
    assignTo: 'Demo Agent',
    assignDate: '2026-09-04 10:02:17',
    status: 'New',
    note: 'Required FPC annual compliances and auditor appointment documentation.',
    remarks: [
      { staff: 'Demo Agent', note: 'DONE', date: '20/7/2026, 6:52:13 pm', source: 'etaxwala' },
      {
        staff: 'Demo Agent',
        note: 'CALL NOT REC...',
        date: '11/7/2026, 5:31:32 pm',
        source: 'etaxwala',
      },
      {
        staff: 'Demo Agent',
        note: 'CALL NOT REC...',
        date: '9/7/2026, 4:11:34 pm',
        source: 'etaxwala',
      },
      {
        staff: 'Demo Agent',
        note: 'HE SAID COME TO OFFICE',
        date: '7/7/2026, 2:43:01 pm',
        source: 'etaxwala',
      },
      {
        staff: 'Demo Agent',
        note: 'ASK FOR STATEMENTS...',
        date: '17/6/2026, 7:20:02 pm',
        source: 'etaxwala',
      },
      {
        staff: 'Demo Agent',
        note: 'Follow-up: CALL BACK',
        date: '18/7/2026, 6:28:22 pm',
        source: 'etaxwala',
      },
      {
        staff: 'Demo Agent',
        note: 'Follow-up: CALL BACK',
        date: '14/7/2026, 5:23:01 pm',
        source: 'etaxwala',
      },
      {
        staff: 'Demo Agent',
        note: 'Follow-up: CALL BACK',
        date: '13/7/2026, 6:20:13 pm',
        source: 'etaxwala',
      },
      {
        staff: 'Demo Agent',
        note: 'Follow-up: CALL BACK',
        date: '11/7/2026, 5:31:41 pm',
        source: 'etaxwala',
      },
    ],
  },
];

// Status KPIs — numeric IDs 0-10 match backend STATUS_KEY_MAP
const STATUS_KPIS = [
  { id: 'all', label: 'Total', cBase: '#1B365D' },
  { id: 0, label: 'New', cBase: '#10B981' },
  { id: 1, label: 'Not Intrested', cBase: '#EF4444' },
  { id: 2, label: 'Intrested', cBase: '#06B6D4' },
  { id: 3, label: 'Quotation', cBase: '#7C3AED' },
  { id: 4, label: 'Hot', cBase: '#EA580C' },
  { id: 5, label: 'Customer', cBase: '#8B5CF6' },
  { id: 6, label: 'Not Connected', cBase: '#6366F1' },
  { id: 7, label: 'Negotiation', cBase: '#A855F7' },
  { id: 8, label: 'Prospected', cBase: '#059669' },
  { id: 10, label: 'Meetings', cBase: '#4F46E5' },
];

const LEAD_STATUS_CODE_MAP: Record<string, number> = {
  new: 0,
  'not interested': 1,
  'not intrested': 1,
  notintrested: 1,
  interested: 2,
  intrested: 2,
  quotation: 3,
  hot: 4,
  customer: 5,
  won: 5,
  'not connected': 6,
  notconnected: 6,
  negotiation: 7,
  prospect: 8,
  prospected: 8,
  meetings: 10,
};

function resolveLeadStatusCode(status: string | number | null | undefined): number | null {
  if (status === null || status === undefined || status === '') return null;
  const raw = String(status).trim();
  const key = raw.toLowerCase();
  if (key in LEAD_STATUS_CODE_MAP) return LEAD_STATUS_CODE_MAP[key];
  const n = Number(raw);
  return !isNaN(n) && n >= 0 && n <= 10 ? n : null;
}

const FOLLOWUP_FILTERS = [
  { id: 'today', label: "Today's Followup", cBase: '#0EA5E9' },
  { id: 'tomorrow', label: "Tomorrow's Followup", cBase: '#3730A3' },
  { id: 'dayafter', label: 'Day After Tomorrow', cBase: '#312E81' },
];

function mapApiLead(l: any, i: number): Lead {
  return {
    id: Number(l.id) || i + 1,
    date: l.date?.split('T')[0] || '2026-09-04',
    name: l.name || 'Client Lead',
    contact: l.contact || '9876543210',
    email: l.email || '',
    state: l.state || 'Maharashtra',
    city: l.city || 'Pune',
    service: l.service || 'Business Registration',
    addedBy: l.addedBy || l.source || 'Main',
    isAssign: Boolean(l.isAssign),
    leadScore:
      l.leadScore ||
      (l.lead_score != null && Number(l.lead_score) > 0 ? `${l.lead_score}%` : 'N/A'),
    quotedPrice: l.quotedPrice
      ? String(l.quotedPrice)
      : l.quoted_price
        ? `₹${Number(l.quoted_price).toLocaleString()}`
        : 'N/A',
    leadSource: l.source || 'Main',
    fDate: l.followupDate || 'No Date',
    assignTo: l.assignTo || 'Not Assigned',
    assignDate: l.assignDate || l.date?.split('T')[0] || '',
    status: l.status || l.lead_status_name || 'New',
    note: l.note || '',
    remarks: [],
  };
}

function leadMatchesClientFilters(
  lead: Lead,
  detailsView: boolean,
  statusDropdown: string
): boolean {
  if (detailsView && !lead.isAssign) return false;
  if (statusDropdown && statusDropdown !== 'Status' && statusDropdown !== 'ALL') {
    const targetCode = resolveLeadStatusCode(statusDropdown);
    const leadCode = resolveLeadStatusCode(lead.status);
    if (targetCode !== null && leadCode !== null) {
      if (targetCode !== leadCode) return false;
    } else {
      const matchKpi = STATUS_KPIS.find((k) => String(k.id) === statusDropdown);
      const targetLabel = matchKpi ? matchKpi.label.toLowerCase() : statusDropdown.toLowerCase();
      const leadStat = (lead.status || '').toLowerCase();
      if (!leadStat.includes(targetLabel) && String(lead.status) !== statusDropdown) {
        return false;
      }
    }
  }
  return true;
}

const leadExportColumns = standardCrmColumns<Lead>({
  customerName: (lead) => lead.name,
  phone: (lead) => lead.contact,
  taskOrService: (lead) => lead.service,
  assignedTo: (lead) => lead.assignTo || '',
  assignedBy: (lead) => lead.addedBy || '',
  status: (lead) => lead.status || '',
});

export default function CrmLeadsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { staffUser, staffToken, activeRole } = useAuthStore();

  // Mode: 'list' (Lead List) vs 'details' (Leads Details) vs 'inquiry' (Customer Inquiries)
  const isDetailsView =
    location.pathname.includes('details') || location.search.includes('view=details');
  const isInquiryView =
    location.pathname.includes('inquiry') || location.search.includes('view=inquiry');

  // Role-based visibility — Sales Employees have restricted view (no bulk assign, no selection)
  const isSalesEmployee = activeRole === RoleType.SALES_EMPLOYEE;
  const isManager = !isSalesEmployee; // Manager / Admin can assign leads to other staff
  const canAccess = (key: string) =>
    hasUserPermission(staffUser?.permissions, activeRole, key, [
      ...((staffUser?.roles as (string | number)[]) || []),
      ...(staffUser?.roleIds || []),
    ]);
  // An admin can give a sales employee "See all leads"; then they are not pinned to their own.
  const canSeeAllLeads = canAccess('leads:view_all');
  const pinToOwnLeads = isSalesEmployee && !canSeeAllLeads;
  const canDeleteLeads = canAccess('leads:delete');
  const [deleteLead, setDeleteLead] = useState<{ id: number; name: string } | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const activeStaffName =
    staffUser?.username ||
    (staffUser as any)?.name ||
    (isSalesEmployee ? 'Sales Employee' : 'Sales Manager');
  const activeUserId = staffUser?.id || 1;

  const [leads, setLeads] = useState<Lead[]>([]);
  const [activeStatusKpi, setActiveStatusKpi] = useState<number | 'all' | null>(null);
  const [activeFollowup, setActiveFollowup] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState(''); // debounced version for API
  const [pageSize, setPageSize] = useState<number | 'all'>(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalLeads, setTotalLeads] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingLeads, setLoadingLeads] = useState(false);
  const [kpiCounts, setKpiCounts] = useState<Record<string | number, number>>({});
  const [assignStaffId, setAssignStaffId] = useState('');
  const [statusDropdown, setStatusDropdown] = useState('Status');
  const [selectedSource, setSelectedSource] = useState(() => {
    const s = new URLSearchParams(location.search).get('source');
    return s || 'ALL';
  });

  // Sync selectedSource with location.search whenever URL changes (e.g., via sidebar navigation)
  useEffect(() => {
    const urlSource = new URLSearchParams(location.search).get('source') || 'ALL';
    setSelectedSource(urlSource);
    setCurrentPage(1);
  }, [location.search]);

  // Modals
  const [detailsModalLead, setDetailsModalLead] = useState<Lead | null>(
    new URLSearchParams(location.search).get('modal') === '1' ? INITIAL_LEADS[0] : null
  );
  const [detailsActiveTab, setDetailsActiveTab] = useState<
    'client' | 'status' | 'followup' | 'services'
  >('client');
  const [remarksModalLead, setRemarksModalLead] = useState<Lead | null>(
    new URLSearchParams(location.search).get('remarks') === '1' ? INITIAL_LEADS[0] : null
  );
  const [addLeadModalOpen, setAddLeadModalOpen] = useState(
    new URLSearchParams(location.search).get('add') === '1'
  );

  // Form states inside Details Modal
  const [editStatus, setEditStatus] = useState('Interested');
  const [editRemark, setEditRemark] = useState('');
  const [editLeadScore, setEditLeadScore] = useState('50');
  const [editQuotedPrice, setEditQuotedPrice] = useState('');
  const [followupDate, setFollowupDate] = useState('2026-09-05');
  const [followupTime, setFollowupTime] = useState('11:00');
  const [followupRemark, setFollowupRemark] = useState('');
  const [selectedAdditionalService, setSelectedAdditionalService] = useState(
    'Section 8 Company NGO Registration'
  );
  const [additionalServices, setAdditionalServices] = useState<string[]>([]);

  // Remarks Modal In-place states & Service QA
  const [inModalRemark, setInModalRemark] = useState('');
  const [serviceQAModalOpen, setServiceQAModalOpen] = useState(false);
  const [qaFormAnswers, setQaFormAnswers] = useState<{ [key: string]: string }>({});
  const [hasServiceQuestions, setHasServiceQuestions] = useState(false);

  // Custom Wizard Modals
  const [leadScoreModalOpen, setLeadScoreModalOpen] = useState(false);
  const [scoreInputValue, setScoreInputValue] = useState('80');
  const [quotedPriceModalOpen, setQuotedPriceModalOpen] = useState(false);
  const [priceInputValue, setPriceInputValue] = useState('15000');

  // Lead → Customer modal (Add New Customer with lead pre-fill)
  const [convertModalOpen, setConvertModalOpen] = useState(false);
  const [convName, setConvName] = useState('');
  const [convBusiness, setConvBusiness] = useState('');
  const [convEmail, setConvEmail] = useState('');
  const [convMobile, setConvMobile] = useState('');
  const [convState, setConvState] = useState('');
  const [convCity, setConvCity] = useState('');
  const [isCustomPkg, setIsCustomPkg] = useState('0');
  const [customPkgName, setCustomPkgName] = useState('');
  const [selectedCustomServiceIds, setSelectedCustomServiceIds] = useState<number[]>([]);
  const [isCustomDropdownOpen, setIsCustomDropdownOpen] = useState(false);
  const [customServiceSearchTerm, setCustomServiceSearchTerm] = useState('');
  const customDropdownRef = useRef<HTMLDivElement | null>(null);
  // Category/Service selection for Custom Package = No
  const [dbCategories, setDbCategories] = useState<any[]>([]);
  const [dbServicesByCategory, setDbServicesByCategory] = useState<any[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [selectedCpId, setSelectedCpId] = useState(0);
  const [selectedServiceName, setSelectedServiceName] = useState('');
  const [isServiceDropdownOpen, setIsServiceDropdownOpen] = useState(false);
  const [serviceSearchTerm, setServiceSearchTerm] = useState('');
  const serviceDropdownRef = useRef<HTMLDivElement | null>(null);
  const [couponCode, setCouponCode] = useState('');
  const cpTypeBadge = (cpType?: number) => {
    if (cpType === 1)
      return (
        <span className="ml-1.5 inline-block text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500 text-white">
          Basic
        </span>
      );
    if (cpType === 2)
      return (
        <span className="ml-1.5 inline-block text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-slate-500 text-white">
          Standard
        </span>
      );
    if (cpType === 3)
      return (
        <span className="ml-1.5 inline-block text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-amber-500 text-white">
          Premium
        </span>
      );
    if (cpType === 4)
      return (
        <span className="ml-1.5 inline-block text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-rose-600 text-white">
          Diamond
        </span>
      );
    return null;
  };

  const [couponMessage, setCouponMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isValidatingCoupon, setIsValidatingCoupon] = useState(false);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [finalTotalAmount, setFinalTotalAmount] = useState(0);
  const [basePriceTotal, setBasePriceTotal] = useState(0);
  const [paymentMode, setPaymentMode] = useState('1');
  const [paidAmount, setPaidAmount] = useState(0);
  // EMI amounts are computed below, not state
  const [dueDate1, setDueDate1] = useState(
    new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [dueDate2, setDueDate2] = useState(
    new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [comment, setComment] = useState('');
  const [allDbServices, setAllDbServices] = useState<any[]>([]);
  const [convSubmitting, setConvSubmitting] = useState(false);

  // New lead form state
  const [newLeadName, setNewLeadName] = useState('');
  const [newLeadContact, setNewLeadContact] = useState('');
  const [newLeadEmail, setNewLeadEmail] = useState('');
  const [newLeadService, setNewLeadService] = useState('');
  const [newLeadState, setNewLeadState] = useState('Maharashtra');
  const [newLeadCity, setNewLeadCity] = useState('');
  const [newLeadTargetBrand, setNewLeadTargetBrand] = useState('etaxwala');
  const [newLeadAssignTo, setNewLeadAssignTo] = useState('');
  const [availableServices, setAvailableServices] = useState<
    { id: string | number; name: string }[]
  >([]);
  const [refetchTrigger, setRefetchTrigger] = useState(0);
  const [fbImporting, setFbImporting] = useState(false);
  const [fbQuestionsOpen, setFbQuestionsOpen] = useState(false);
  const [fbQuestionsLoading, setFbQuestionsLoading] = useState(false);
  const [fbQuestions, setFbQuestions] = useState<
    { id: number; question: string; answer: string; field_name: string }[]
  >([]);
  // Client tab editable form + service options
  const [clientForm, setClientForm] = useState({
    name: '',
    contact: '',
    email: '',
    service: '',
    state: '',
    city: '',
  });
  const [clientServiceOptions, setClientServiceOptions] = useState<{ id: string; name: string }[]>(
    []
  );
  const [clientSaving, setClientSaving] = useState(false);
  // Manager-only: filter leads by a specific sales employee
  const [selectedEmployee, setSelectedEmployee] = useState<number | null>(null);
  const [salesEmployees, setSalesEmployees] = useState<{ id: number; name: string }[]>([]);

  const API_BASE = API_BASE_URL;

  // Fetch sales employees list for the manager filter dropdown
  useEffect(() => {
    if (!isManager) return;
    fetch(`${API_BASE}/v1/crm/users`)
      .then((res) => res.json())
      .then((data) => {
        if (data?.success && Array.isArray(data?.data)) {
          const emps = data.data
            .filter((u: any) => Number(u.role_id) === 7 || u.role_name === 'Sales Employee')
            .map((u: any) => ({ id: Number(u.id), name: u.name || u.email || `Staff #${u.id}` }));
          setSalesEmployees(emps);
        }
      })
      .catch(() => {});
  }, [isManager]);

  // Sync target brand when selectedSource changes
  useEffect(() => {
    setNewLeadTargetBrand(selectedSource === 'ALL' ? 'etaxwala' : selectedSource);
  }, [selectedSource]);

  // Fetch dynamic services when target brand changes or modal opens
  useEffect(() => {
    const brandToFetch =
      newLeadTargetBrand || (selectedSource === 'ALL' ? 'etaxwala' : selectedSource);
    fetch(`${API_BASE}/v1/crm/services?source=${brandToFetch}`)
      .then((res) => res.json())
      .then((data) => {
        if (data?.success && Array.isArray(data?.data)) {
          const mapped = data.data.map((s: any) => ({
            id: s.service_id || s.id,
            name: s.service_name || s.name || `Service #${s.service_id}`,
          }));
          setAvailableServices(mapped);
          if (mapped.length > 0 && !newLeadService) {
            setNewLeadService(mapped[0].name);
          }
        }
      })
      .catch(() => {});
  }, [newLeadTargetBrand, selectedSource, addLeadModalOpen]);

  // Service questions availability for selected remarks lead
  useEffect(() => {
    if (remarksModalLead) {
      setHasServiceQuestions(true);
    } else {
      setHasServiceQuestions(false);
    }
  }, [remarksModalLead]);

  // Debounce search: wait 300ms after user stops typing before firing API call
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 300);
    return () => clearTimeout(t);
  }, [searchTerm]);

  // Fetch leads — uses AbortController to cancel stale requests
  useEffect(() => {
    const controller = new AbortController();
    setLoadingLeads(true);

    const params = new URLSearchParams();
    params.set('limit', pageSize === 'all' ? 'all' : String(pageSize));
    params.set('page', String(currentPage));
    if (selectedSource && selectedSource !== 'ALL') {
      params.set('source', selectedSource);
    }
    if (activeFollowup) {
      params.set('followup', activeFollowup);
    } else if (activeStatusKpi !== null && activeStatusKpi !== 'all') {
      params.set('status', String(activeStatusKpi));
    }
    if (debouncedSearch) params.set('search', debouncedSearch);
    // Sales employees only see their own assigned leads; managers can filter by any employee
    const effectiveAssignee =
      pinToOwnLeads && activeUserId && activeUserId > 1 ? activeUserId : selectedEmployee;
    if (effectiveAssignee) {
      params.set('assigned_to', String(effectiveAssignee));
    }

    fetch(`${API_BASE}/v1/crm/leads?${params.toString()}`, { signal: controller.signal })
      .then((res) => res.json())
      .then((data) => {
        if (data?.success && Array.isArray(data?.data)) {
          const mapped: Lead[] = data.data.map(mapApiLead);
          setLeads(mapped);
          const pg = data.pagination;
          if (pg?.total != null) setTotalLeads(Number(pg.total));
          if (pg?.totalPages != null) setTotalPages(Number(pg.totalPages));
          else if (pg?.total != null) {
            const sz = pageSize === 'all' ? Number(pg.total) || 1 : Number(pageSize);
            setTotalPages(Math.max(1, Math.ceil(Number(pg.total) / sz)));
          }
        }
      })
      .catch((err) => {
        if (err.name !== 'AbortError') console.error(err);
      })
      .finally(() => setLoadingLeads(false));

    // Cancel previous request when dependencies change
    return () => controller.abort();
  }, [
    activeStatusKpi,
    activeFollowup,
    currentPage,
    pageSize,
    debouncedSearch,
    selectedSource,
    refetchTrigger,
    pinToOwnLeads,
    activeUserId,
    selectedEmployee,
  ]);

  // Fetch all KPI counts via single fast endpoint
  useEffect(() => {
    const countParams = new URLSearchParams();
    // Counts scoped to the selected employee (sales employee's own leads, or manager's filter)
    const effectiveAssignee =
      pinToOwnLeads && activeUserId && activeUserId > 1 ? activeUserId : selectedEmployee;
    if (effectiveAssignee) {
      countParams.set('assigned_to', String(effectiveAssignee));
    }
    const countUrl = `${API_BASE}/v1/crm/leads/counts${countParams.toString() ? '?' + countParams.toString() : ''}`;
    fetch(countUrl)
      .then((r) => r.json())
      .then((data) => {
        if (data?.success && data.counts) setKpiCounts(data.counts);
      })
      .catch(() => {});
  }, [pinToOwnLeads, activeUserId, selectedEmployee, refetchTrigger]);

  // Helper to parse staff names from remarks
  const parseRemarkItem = (r: any) => {
    const text = r.lead_remark || r.remark || r.followup_remark || '';
    const parts = text.split(' : ');
    let staffName = r.staff_name;
    let noteText = text;
    if (parts.length > 1 && parts[0].trim().length > 0 && parts[0].trim().length < 35) {
      if (!staffName || staffName.startsWith('Staff #') || staffName === 'Staff') {
        staffName = parts[0].trim();
      }
      noteText = parts.slice(1).join(' : ').trim();
    }
    if (!staffName || staffName.startsWith('Staff #')) staffName = 'Sales Staff';

    return {
      staff: staffName,
      note: noteText,
      date: r.date ? new Date(r.date).toLocaleString() : 'N/A',
      source: r.lead_source || r.source || 'etaxwala',
    };
  };

  // Reset status-tab fields whenever a different lead is opened
  useEffect(() => {
    if (detailsModalLead) {
      const sc = detailsModalLead.leadScore
        ? String(detailsModalLead.leadScore).replace('%', '')
        : '50';
      setEditLeadScore(sc);
      setEditQuotedPrice(
        detailsModalLead.quotedPrice != null ? String(detailsModalLead.quotedPrice) : ''
      );
      setEditStatus(detailsModalLead.status || 'Interested');
      setEditRemark('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailsModalLead?.id]);

  // Init client-tab form + load that brand's services when a lead is opened
  useEffect(() => {
    if (!detailsModalLead) return;
    setClientForm({
      name: detailsModalLead.name || '',
      contact: detailsModalLead.contact || '',
      email: detailsModalLead.email || '',
      service: detailsModalLead.service || '',
      state: detailsModalLead.state || '',
      city: detailsModalLead.city || '',
    });
    const src = String(detailsModalLead.leadSource || '').toLowerCase();
    const brand = src.includes('sahakar')
      ? 'sahakar'
      : src.includes('udyami') || src.includes('uddyomi')
        ? 'udyamikisan'
        : 'etaxwala';
    fetch(`${API_BASE}/v1/crm/services?source=${brand}`)
      .then((r) => r.json())
      .then((d) => {
        if (d?.success && Array.isArray(d.data)) {
          const opts = d.data
            .map((s: any) => ({
              id: String(s.service_id ?? s.id ?? ''),
              name: String(s.service_name || s.name || ''),
            }))
            .filter((o: any) => o.id && o.name);
          setClientServiceOptions(opts);
          // If current service is a DB service name, select its id; else keep raw value
          const cur = detailsModalLead.service || '';
          const match = opts.find((o: any) => o.name === cur);
          setClientForm((prev) => ({ ...prev, service: match ? match.id : cur }));
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailsModalLead?.id]);

  const handleUpdateLeadDetails = async () => {
    if (!detailsModalLead || clientSaving) return;
    if (!clientForm.name.trim() || !clientForm.contact.trim()) {
      alert('Name and Contact are required.');
      return;
    }
    setClientSaving(true);
    try {
      const res = await fetch(`${API_BASE}/v1/crm/leads/${detailsModalLead.id}/details`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(staffToken ? { Authorization: `Bearer ${staffToken}` } : {}),
        },
        body: JSON.stringify({
          name: clientForm.name.trim(),
          contact: clientForm.contact.trim(),
          email: clientForm.email.trim(),
          service: clientForm.service,
          state: clientForm.state.trim(),
          city: clientForm.city.trim(),
          lead_source: detailsModalLead.leadSource || 'etaxwala',
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        alert(data?.error || 'Failed to update lead details.');
        return;
      }
      const serviceName =
        clientServiceOptions.find((o) => o.id === clientForm.service)?.name || clientForm.service;
      const updatedLead = {
        ...detailsModalLead,
        name: clientForm.name.trim(),
        contact: clientForm.contact.trim(),
        email: clientForm.email.trim(),
        service: serviceName,
        state: clientForm.state.trim(),
        city: clientForm.city.trim(),
      };
      setDetailsModalLead(updatedLead);
      setLeads((prev) => prev.map((l) => (l.id === updatedLead.id ? updatedLead : l)));
      setRefetchTrigger((t) => t + 1);
      alert('Lead details updated successfully!');
    } catch {
      alert('Failed to update lead details.');
    } finally {
      setClientSaving(false);
    }
  };

  // Load categories when convert modal opens
  useEffect(() => {
    if (convertModalOpen) {
      fetch(`${API_BASE}/v1/crm/categories`)
        .then((r) => r.json())
        .then((d) => {
          if (d?.success) setDbCategories(d.data || []);
        });
    }
  }, [convertModalOpen]);

  // Load services when category changes
  useEffect(() => {
    if (selectedCategoryId && convertModalOpen) {
      fetch(`${API_BASE}/v1/crm/services-by-category/${selectedCategoryId}`)
        .then((r) => r.json())
        .then((d) => {
          if (d?.success) setDbServicesByCategory(d.data || []);
        });
    }
  }, [selectedCategoryId, convertModalOpen]);

  // Load services when convert modal opens
  useEffect(() => {
    if (convertModalOpen) {
      fetch(`${API_BASE}/v1/crm/services`)
        .then((r) => r.json())
        .then((d) => {
          if (d?.success) setAllDbServices(d.data || []);
        });
      // Reset due dates to defaults when modal opens
      setDueDate1(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]);
      setDueDate2(new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]);
    }
  }, [convertModalOpen]);

  // Calculate total for both custom and non-custom package
  useEffect(() => {
    if (isCustomPkg === '1') {
      const total = selectedCustomServiceIds.reduce((sum, id) => {
        const s = allDbServices.find((x) => x.service_id === id);
        return sum + (s?.service_price || 0);
      }, 0);
      setBasePriceTotal(total);
      setFinalTotalAmount(total - discountAmount);
    } else if (isCustomPkg === '0' && selectedCpId) {
      const service = dbServicesByCategory.find((s) => (s.cp_id || s.service_id) === selectedCpId);
      const price = service?.service_price || 0;
      setBasePriceTotal(price);
      setFinalTotalAmount(price - discountAmount);
    }
  }, [
    selectedCustomServiceIds,
    allDbServices,
    isCustomPkg,
    discountAmount,
    selectedCpId,
    dbServicesByCategory,
  ]);
  // Recalculate final total when discount changes
  useEffect(() => {
    setFinalTotalAmount(basePriceTotal - discountAmount);
  }, [discountAmount, basePriceTotal]);

  // Auto-set paidAmount to finalTotalAmount when No EMI
  useEffect(() => {
    if (paymentMode === '1') {
      setPaidAmount(finalTotalAmount);
    }
  }, [paymentMode, finalTotalAmount]);

  // Calculate EMI amounts based on payment mode (matching accounts page)
  const remainingUnpaid = Math.max(finalTotalAmount - paidAmount, 0);
  const emi1Amount =
    paymentMode === '1'
      ? 0
      : paymentMode === '3'
        ? Math.round(remainingUnpaid / 2)
        : remainingUnpaid;
  const emi2Amount = paymentMode === '3' ? remainingUnpaid - emi1Amount : 0;

  // Close service dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (serviceDropdownRef.current && !serviceDropdownRef.current.contains(e.target as Node)) {
        setIsServiceDropdownOpen(false);
      }
    };
    if (isServiceDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isServiceDropdownOpen]);

  // Close custom dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (customDropdownRef.current && !customDropdownRef.current.contains(e.target as Node)) {
        setIsCustomDropdownOpen(false);
      }
    };
    if (isCustomDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isCustomDropdownOpen]);

  // Fetch live remarks from DB when detailsModalLead is opened
  useEffect(() => {
    if (!detailsModalLead?.id) return;
    fetch(`${API_BASE}/v1/crm/leads/${detailsModalLead.id}/remarks`)
      .then((res) => res.json())
      .then((resData) => {
        if (resData?.success) {
          const loadedRemarks = Array.isArray(resData?.data)
            ? resData.data.map(parseRemarkItem)
            : [];
          const loadedFollowups = Array.isArray(resData?.followups)
            ? resData.followups.map((f: any) => {
                const parsed = parseRemarkItem(f);
                return {
                  date: f.followup_date ? new Date(f.followup_date).toLocaleDateString() : 'N/A',
                  remark: parsed.note,
                  staff: parsed.staff,
                };
              })
            : [];

          setDetailsModalLead((prev) =>
            prev && prev.id === detailsModalLead.id
              ? {
                  ...prev,
                  remarks: loadedRemarks,
                  followupRemarks: loadedFollowups,
                  leadScore: resData.lead_score != null ? `${resData.lead_score}%` : prev.leadScore,
                  quotedPrice: resData.quoted_price ?? prev.quotedPrice,
                }
              : prev
          );
        }
      })
      .catch(() => {});
  }, [detailsModalLead?.id]);

  // Fetch live remarks from DB when remarksModalLead is opened
  useEffect(() => {
    if (!remarksModalLead?.id) return;
    fetch(`${API_BASE}/v1/crm/leads/${remarksModalLead.id}/remarks`)
      .then((res) => res.json())
      .then((resData) => {
        if (resData?.success && Array.isArray(resData?.data)) {
          const loadedRemarks = resData.data.map(parseRemarkItem);
          const loadedFollowups = Array.isArray(resData?.followups)
            ? resData.followups.map((f: any) => {
                const parsed = parseRemarkItem(f);
                return {
                  date: f.followup_date ? new Date(f.followup_date).toLocaleDateString() : 'N/A',
                  remark: parsed.note,
                  staff: parsed.staff,
                };
              })
            : [];

          setRemarksModalLead((prev) =>
            prev && prev.id === remarksModalLead.id
              ? { ...prev, remarks: loadedRemarks, followupRemarks: loadedFollowups }
              : prev
          );
        }
      })
      .catch(() => {});
  }, [remarksModalLead?.id]);

  const toggleSelectAll = () => {
    if (selectedIds.size === leads.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(leads.map((l) => l.id)));
    }
  };

  const toggleSelect = (id: number) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  // Facebook Leads Import (old importFacebookLeads)
  const handleImportFb = async () => {
    setFbImporting(true);
    try {
      const res = await fetch(`${API_BASE}/v1/crm/facebook-import-leads`, {
        headers: staffToken ? { Authorization: `Bearer ${staffToken}` } : {},
      });
      const data = await res.json();
      if (data?.success) {
        alert(data.message || `Inserted: ${data.inserted ?? 0}`);
        setRefetchTrigger((t) => t + 1);
      } else {
        alert(data?.error || 'Facebook import failed.');
      }
    } catch {
      alert('Failed to import Facebook leads.');
    } finally {
      setFbImporting(false);
    }
  };

  // Facebook custom questions for the open lead (old get-lead-facebook-questions)
  const openFacebookQuestions = async () => {
    if (!detailsModalLead?.id) return;
    setFbQuestionsOpen(true);
    setFbQuestionsLoading(true);
    setFbQuestions([]);
    try {
      const res = await fetch(
        `${API_BASE}/v1/crm/facebook-lead-questions?lead_id=${detailsModalLead.id}`,
        { headers: staffToken ? { Authorization: `Bearer ${staffToken}` } : {} }
      );
      const data = await res.json();
      if (data?.success) setFbQuestions(Array.isArray(data.data) ? data.data : []);
    } catch {
      setFbQuestions([]);
    } finally {
      setFbQuestionsLoading(false);
    }
  };

  const assignLeadsTo = async (empId: number) => {
    const emp = salesEmployees.find((e) => e.id === empId);
    if (!empId || selectedIds.size === 0) return;
    const idsArray = Array.from(selectedIds);
    try {
      const res = await fetch(`${API_BASE}/v1/crm/leads/assign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lead_ids: idsArray, assign_to_user_id: empId }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.success === false) {
        alert(data?.error || 'Failed to save assignment in database.');
        return;
      }
      setLeads((prev) =>
        prev.map((l) =>
          selectedIds.has(l.id)
            ? {
                ...l,
                assignTo: emp?.name || `Staff #${empId}`,
                isAssign: true,
                assignDate: new Date().toLocaleString(),
              }
            : l
        )
      );
      alert(`Assigned ${selectedIds.size} leads to ${emp?.name || 'staff'} and saved in database.`);
      setSelectedIds(new Set());
      setAssignStaffId('');
    } catch {
      alert('Failed to save assignment in database.');
    }
  };

  const handleBulkAssign = async () => {
    const empId = Number(assignStaffId);
    if (!empId || selectedIds.size === 0) {
      alert('Please select leads and choose a staff member to assign.');
      return;
    }
    await assignLeadsTo(empId);
  };

  // Bulk Add — Excel/CSV lead import (old CRM LeadsImport: name, contact, service, state, city)
  const bulkFileRef = useRef<HTMLInputElement | null>(null);
  const [bulkImporting, setBulkImporting] = useState(false);

  const handleBulkFile = async (file: File) => {
    setBulkImporting(true);
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows: any[] = XLSX.utils.sheet_to_json(ws, { defval: '' });
      const norm = (r: any) => {
        const get = (...keys: string[]) => {
          for (const k of keys) {
            const hit = Object.keys(r).find((rk) => rk.trim().toLowerCase() === k);
            if (hit) return r[hit];
          }
          return '';
        };
        return {
          name: String(get('name', 'lead name', 'customer name') || '').trim(),
          contact: String(
            get('contact', 'contacttt', 'phone', 'mobile', 'contact number') || ''
          ).trim(),
          service: String(get('service', 'services') || '').trim(),
          state: String(get('state') || '').trim(),
          city: String(get('city') || '').trim(),
          email: String(get('email', 'e-mail') || '').trim(),
          note: String(get('note', 'notes', 'source') || '').trim(),
        };
      };
      const leads = rows.map(norm).filter((l) => l.name && l.contact);
      if (!leads.length) {
        alert(
          'No valid rows found. Excel must have columns: name, contact (phone), service, state, city.'
        );
        return;
      }
      const brand = selectedSource && selectedSource !== 'ALL' ? selectedSource : 'etaxwala';
      const res = await fetch(`${API_BASE}/v1/crm/leads/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brand, leads }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.success === false) {
        alert(data?.error || 'Import failed.');
        return;
      }
      alert(
        `Import done: ${data?.data?.inserted ?? 0} lead(s) added, ${data?.data?.skipped ?? 0} skipped (duplicate/invalid).`
      );
      setRefetchTrigger((t) => t + 1);
    } catch (e: any) {
      alert('Import failed: ' + (e?.message || 'could not read file'));
    } finally {
      setBulkImporting(false);
      if (bulkFileRef.current) bulkFileRef.current.value = '';
    }
  };

  const handleAddRemark = async () => {
    if (!detailsModalLead) return;

    if (editStatus === 'Customer' || editStatus === 'Won') {
      openConvertCustomer(detailsModalLead);
      return;
    }

    const statusCode = resolveLeadStatusCode(editStatus);
    if (statusCode === null) {
      alert('Invalid status selected.');
      return;
    }

    const trimmedRemark = editRemark.trim();
    const statusChanged = resolveLeadStatusCode(detailsModalLead.status) !== statusCode;

    if (!trimmedRemark && !statusChanged && !editQuotedPrice.trim()) {
      alert('Please enter a remark note or change the lead status.');
      return;
    }

    try {
      const statusRes = await fetch(`${API_BASE}/v1/crm/leads/${detailsModalLead.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: statusCode,
          note: trimmedRemark || undefined,
          source: detailsModalLead.leadSource || 'etaxwala',
        }),
      });
      const statusData = await statusRes.json().catch(() => null);
      if (!statusRes.ok || !statusData?.success) {
        alert(statusData?.error || 'Failed to update lead status in database.');
        return;
      }

      if (trimmedRemark) {
        await fetch(`${API_BASE}/v1/crm/leads/${detailsModalLead.id}/remarks`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            remark: trimmedRemark,
            user_id: activeUserId,
            user_name: activeStaffName,
            lead_source: detailsModalLead.leadSource || 'etaxwala',
            lead_status: statusCode,
          }),
        }).catch(() => {});

        await fetch(`${API_BASE}/v1/crm/calls/log`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lead_id: detailsModalLead.id,
            caller_id: activeUserId,
            status: statusCode,
            remarks: trimmedRemark,
          }),
        }).catch(() => {});
      }

      // Lead Score slider — same rule as old CRM
      const SCORE_STATUSES = [
        'Interested',
        'Negotiation',
        'Quotation',
        'Meetings',
        'Hot',
        'Not Connected',
        'Prospected',
      ];
      let savedScore: string | null = null;
      let savedPrice: string | null = null;
      if (SCORE_STATUSES.includes(editStatus)) {
        const sc = parseInt(editLeadScore, 10);
        if (!isNaN(sc) && sc >= 10 && sc <= 100) {
          await fetch(`${API_BASE}/v1/crm/leads/${detailsModalLead.id}/score`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ lead_score: sc }),
          }).catch(() => {});
          savedScore = `${sc}%`;
        }
      }
      // Quoted price
      if (editQuotedPrice.trim() !== '') {
        const pr = parseFloat(editQuotedPrice);
        if (!isNaN(pr) && pr > 0) {
          await fetch(`${API_BASE}/v1/crm/leads/${detailsModalLead.id}/quoted-price`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ quoted_price: pr }),
          }).catch(() => {});
          savedPrice = String(pr);
        }
      }

      const resolvedStatusName = statusData?.status_name || editStatus;
      const newEntry = trimmedRemark
        ? {
            staff: activeStaffName,
            note: trimmedRemark,
            date: new Date().toLocaleString(),
            source: detailsModalLead.leadSource || 'etaxwala',
          }
        : null;

      setLeads((prev) =>
        prev.map((l) =>
          l.id === detailsModalLead.id
            ? {
                ...l,
                status: resolvedStatusName,
                remarks: newEntry ? [newEntry, ...(l.remarks || [])] : l.remarks,
                leadScore: savedScore || l.leadScore,
                quotedPrice: savedPrice || l.quotedPrice,
              }
            : l
        )
      );
      setDetailsModalLead({
        ...detailsModalLead,
        status: resolvedStatusName,
        remarks: newEntry
          ? [newEntry, ...(detailsModalLead.remarks || [])]
          : detailsModalLead.remarks,
        leadScore: savedScore || detailsModalLead.leadScore,
        quotedPrice: savedPrice || detailsModalLead.quotedPrice,
      });
      setEditRemark('');
      setRefetchTrigger((t) => t + 1);
      alert(
        trimmedRemark
          ? 'Lead status & remark saved to database successfully!'
          : 'Lead status updated in database successfully!'
      );
    } catch {
      alert('Failed to update lead status in database.');
    }
  };

  const handleAddFollowup = async () => {
    if (!followupRemark.trim() || !detailsModalLead) return;
    try {
      await fetch(`${API_BASE}/v1/crm/leads/followup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lead_id: detailsModalLead.id,
          followup_date: followupDate,
          followup_time: followupTime,
          followup_remark: followupRemark,
          user_id: activeUserId,
        }),
      });

      const newFollowupEntry = {
        date: followupDate,
        remark: followupRemark,
        staff: activeStaffName,
      };
      setLeads((prev) =>
        prev.map((l) => (l.id === detailsModalLead.id ? { ...l, fDate: followupDate } : l))
      );
      setDetailsModalLead({
        ...detailsModalLead,
        fDate: followupDate,
        followupRemarks: [newFollowupEntry, ...(detailsModalLead.followupRemarks || [])],
      });
      setFollowupRemark('');
      setRefetchTrigger((t) => t + 1);
      alert('Followup saved to database successfully!');
    } catch {
      alert('Failed to save followup in database.');
    }
  };

  const handleAddService = () => {
    if (selectedAdditionalService && !additionalServices.includes(selectedAdditionalService)) {
      setAdditionalServices([...additionalServices, selectedAdditionalService]);
    }
  };

  // ─── Lead Remarks Modal Handlers (Save Remark, Update Score, Update Price) ───
  const handleSaveInModalRemark = async () => {
    if (!inModalRemark.trim() || !remarksModalLead) return;
    try {
      await fetch(`${API_BASE}/v1/crm/leads/${remarksModalLead.id}/remarks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          remark: inModalRemark,
          user_id: activeUserId,
          user_name: activeStaffName,
          lead_source: remarksModalLead.leadSource || 'etaxwala',
        }),
      });
      const newRem = {
        staff: activeStaffName,
        note: inModalRemark,
        date: new Date().toLocaleString(),
        source: remarksModalLead.leadSource || 'etaxwala',
      };
      const updatedRemarks = [newRem, ...(remarksModalLead.remarks || [])];
      setRemarksModalLead({
        ...remarksModalLead,
        remarks: updatedRemarks,
      });
      setLeads((prev) =>
        prev.map((l) => (l.id === remarksModalLead.id ? { ...l, remarks: updatedRemarks } : l))
      );
      setInModalRemark('');
    } catch (err) {
      console.error(err);
      alert('Failed to save remark');
    }
  };

  const handleOpenLeadScoreModal = () => {
    if (!remarksModalLead) return;
    const current = remarksModalLead.leadScore ? remarksModalLead.leadScore.replace('%', '') : '80';
    setScoreInputValue(current);
    setLeadScoreModalOpen(true);
  };

  const handleSaveLeadScoreModal = async () => {
    const scoreLead = remarksModalLead || detailsModalLead;
    if (!scoreLead) return;
    const scoreNum = parseInt(scoreInputValue, 10);
    if (isNaN(scoreNum) || scoreNum < 0 || scoreNum > 100) {
      alert('Please enter a valid percentage between 0 and 100');
      return;
    }
    try {
      await fetch(`${API_BASE}/v1/crm/leads/${scoreLead.id}/score`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lead_score: scoreNum }),
      });
      const newScore = `${scoreNum}%`;
      setRemarksModalLead((prev) =>
        prev && prev.id === scoreLead.id ? { ...prev, leadScore: newScore } : prev
      );
      setDetailsModalLead((prev) =>
        prev && prev.id === scoreLead.id ? { ...prev, leadScore: newScore } : prev
      );
      setLeads((prev) =>
        prev.map((l) => (l.id === scoreLead.id ? { ...l, leadScore: newScore } : l))
      );
      setLeadScoreModalOpen(false);
    } catch (err) {
      console.error(err);
      alert('Failed to update lead score');
    }
  };

  const handleOpenQuotedPriceModal = () => {
    if (!remarksModalLead) return;
    const current = remarksModalLead.quotedPrice || '15000';
    setPriceInputValue(current);
    setQuotedPriceModalOpen(true);
  };

  const handleSaveQuotedPriceModal = async () => {
    const priceLead = remarksModalLead || detailsModalLead;
    if (!priceLead) return;
    const priceNum = parseFloat(priceInputValue);
    if (isNaN(priceNum) || priceNum < 0) {
      alert('Please enter a valid price');
      return;
    }
    try {
      await fetch(`${API_BASE}/v1/crm/leads/${priceLead.id}/quoted-price`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quoted_price: priceNum }),
      });
      const newPrice = String(priceNum);
      setRemarksModalLead((prev) =>
        prev && prev.id === priceLead.id ? { ...prev, quotedPrice: newPrice } : prev
      );
      setDetailsModalLead((prev) =>
        prev && prev.id === priceLead.id ? { ...prev, quotedPrice: newPrice } : prev
      );
      setLeads((prev) =>
        prev.map((l) => (l.id === priceLead.id ? { ...l, quotedPrice: newPrice } : l))
      );
      setQuotedPriceModalOpen(false);
    } catch (err) {
      console.error(err);
      alert('Failed to update quoted price');
    }
  };

  const openConvertCustomer = (lead: Lead) => {
    if (!lead) return;
    const name = String(lead.name || '').trim();
    const mobile = String(lead.contact || (lead as any).mobile || '').trim();
    setConvName(name);
    setConvBusiness(String((lead as any).company_name || (lead as any).business || '').trim());
    setConvEmail(String(lead.email || '').trim());
    setConvMobile(mobile);
    setConvState(String(lead.state || '').trim());
    setConvCity(String(lead.city || '').trim());
    setConvertModalOpen(true);
  };

  const toggleCustomService = (id: number) => {
    setSelectedCustomServiceIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleApplyCoupon = async (codeToUse?: string) => {
    const code = (codeToUse !== undefined ? codeToUse : couponCode).trim();
    if (!code) {
      setDiscountAmount(0);
      setCouponMessage(null);
      return;
    }
    if (basePriceTotal <= 0) {
      setCouponMessage({ type: 'error', text: 'Please select service first' });
      return;
    }
    setIsValidatingCoupon(true);
    setCouponMessage(null);
    try {
      const res = await fetch(`${API_BASE}/v1/crm/coupons/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, total_amount: basePriceTotal }),
      });
      const data = await res.json();
      if (data.success && data.data?.discount_amount !== undefined) {
        setDiscountAmount(data.data.discount_amount);
        setCouponMessage({
          type: 'success',
          text: String(data.data.message || `Coupon Applied! Saved ₹${data.data.discount_amount}`),
        });
      } else {
        setDiscountAmount(0);
        setCouponMessage({
          type: 'error',
          text: String(data.error || 'Invalid or expired coupon code'),
        });
      }
    } catch {
      setDiscountAmount(0);
      setCouponMessage({ type: 'error', text: 'Failed to validate coupon code' });
    } finally {
      setIsValidatingCoupon(false);
    }
  };

  const handleConvertSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nameVal = convName?.trim() || '';
    const mobileVal = convMobile?.trim() || '';
    if (!nameVal) {
      alert('Customer Name is required');
      return;
    }
    if (!mobileVal) {
      alert('Mobile Number is required');
      return;
    }
    setConvSubmitting(true);
    try {
      const payload: any = {
        customer_name: nameVal,
        customer_businessName: convBusiness.trim() || nameVal,
        customer_email: convEmail.trim() || undefined,
        customer_mobile: mobileVal,
        customer_state: convState.trim() || undefined,
        customer_city: convCity.trim() || undefined,
        is_custom: isCustomPkg,
        customer_total_service_price: basePriceTotal,
        coupon_code: couponCode.trim() || undefined,
        discount_amount: discountAmount,
        customer_payment_mode: paymentMode,
        customer_paid_amount: paidAmount,
        customer_unpaid_amount: remainingUnpaid,
        customer_unpaid_amount2: emi2Amount,
        customer_due_date: dueDate1,
        customer_due_date2: dueDate2,
        customer_comment: comment.trim() || undefined,
      };

      if (isCustomPkg === '1') {
        payload.custom_package_name = customPkgName.trim() || 'Custom Package';
        payload.custom_package_services = selectedCustomServiceIds;
      } else {
        payload.customer_category_id = selectedCategoryId;
        payload.customer_cp_id = selectedCpId;
        payload.customer_service = selectedServiceName;
      }

      const res = await fetch(`${API_BASE}/v1/crm/customers/add-offline`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(staffToken ? { Authorization: `Bearer ${staffToken}` } : {}),
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data?.success) {
        // Update lead status to Customer (5)
        if (detailsModalLead?.id) {
          await fetch(`${API_BASE}/v1/crm/leads/${detailsModalLead.id}/status`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              ...(staffToken ? { Authorization: `Bearer ${staffToken}` } : {}),
            },
            body: JSON.stringify({ status: 5 }),
          }).catch(() => {});
        }
        setConvertModalOpen(false);
        setDetailsModalLead(null);
        alert('Customer created successfully!');
      } else {
        alert(data?.error || 'Failed to create customer');
      }
    } catch {
      alert('Failed to create customer');
    } finally {
      setConvSubmitting(false);
    }
  };

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLeadName || !newLeadContact) {
      alert('Name and Contact are required.');
      return;
    }
    const targetBrand =
      newLeadTargetBrand || (selectedSource === 'ALL' ? 'etaxwala' : selectedSource);
    try {
      const res = await fetch(`${API_BASE}/v1/crm/leads`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newLeadName,
          contact: newLeadContact,
          email: newLeadEmail || undefined,
          service: newLeadService,
          state: newLeadState,
          city: newLeadCity || 'Pune',
          source: targetBrand,
          subbrand: targetBrand,
        }),
      });
      const data = await res.json();
      if (data.success && data.data) {
        // Manager can assign the new lead to an employee right away
        if (newLeadAssignTo && data.data.id) {
          await fetch(`${API_BASE}/v1/crm/leads/assign`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              lead_ids: [Number(data.data.id)],
              assign_to_user_id: Number(newLeadAssignTo),
            }),
          }).catch(() => {});
        }
        setAddLeadModalOpen(false);
        setNewLeadName('');
        setNewLeadContact('');
        setNewLeadEmail('');
        setNewLeadCity('');
        setNewLeadAssignTo('');
        setRefetchTrigger((prev) => prev + 1);

        // Refresh counts
        fetch(`${API_BASE}/v1/crm/leads/counts`)
          .then((r) => r.json())
          .then((cData) => {
            if (cData?.success && cData.counts) setKpiCounts(cData.counts);
          })
          .catch(() => {});

        const brandName =
          targetBrand === 'udyamikisan'
            ? 'Udyami Kisan'
            : targetBrand === 'sahakar'
              ? 'Sahakar Samriddhi'
              : 'Main leads';
        alert(`New lead saved to ${brandName} database successfully!`);
      } else {
        alert(data.error || 'Failed to create lead');
      }
    } catch {
      alert('Network error: Failed to save lead to database.');
    }
  };

  const filteredLeads = leads.filter((l) =>
    leadMatchesClientFilters(l, isDetailsView, statusDropdown)
  );

  return (
    <div className="space-y-4">
      {/* View Switcher for Lead List vs Leads Details */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate('/crm/sales-manage-leads')}
            className="px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors btn-multicolor"
          >
            Lead List View
          </button>
          <button
            onClick={() => navigate('/crm/sales-manage-leads-details')}
            className="px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors btn-multicolor"
          >
            Leads Details View
          </button>
          <button
            onClick={() => navigate('/crm/appointments')}
            className="px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors btn-multicolor"
          >
            Customer Inquiries
          </button>
        </div>
      </div>

      {/* Top Status KPI Badges (Single-Color Moving Outline Pills matching Explore button style) */}
      {(isDetailsView || true) && (
        <div className="space-y-2">
          {/* Row 1: Status KPI Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {STATUS_KPIS.map((kpi) => (
              <button
                key={String(kpi.id)}
                type="button"
                onClick={() => {
                  const next = activeStatusKpi === kpi.id ? null : kpi.id;
                  setActiveStatusKpi(next as any);
                  setActiveFollowup(null);
                  setCurrentPage(1);
                }}
                className={`etx-filter-pill py-1 px-3 ${activeStatusKpi === kpi.id ? 'is-selected' : ''}`}
                aria-pressed={activeStatusKpi === kpi.id}
                title={`Filter leads by ${kpi.label}`}
              >
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-extrabold uppercase tracking-tight">
                    {kpi.label}
                  </span>
                  <span
                    className="etx-pill-count text-[11px] font-mono font-bold px-1.5 rounded-full"
                    style={{ '--tone': kpi.cBase } as React.CSSProperties}
                  >
                    {kpiCounts[kpi.id] != null ? Number(kpiCounts[kpi.id]).toLocaleString() : '--'}
                  </span>
                </div>
              </button>
            ))}
          </div>

          {/* Row 2: Followup Date Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Followup:
            </span>
            {FOLLOWUP_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  const next = activeFollowup === f.id ? null : f.id;
                  setActiveFollowup(next);
                  setActiveStatusKpi(null);
                  setCurrentPage(1);
                }}
                className={`etx-filter-pill py-1 px-3 ${activeFollowup === f.id ? 'is-selected' : ''}`}
                aria-pressed={activeFollowup === f.id}
                title={`Show ${f.label}`}
              >
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-extrabold uppercase tracking-tight">
                    {f.label}
                  </span>
                  <span
                    className="etx-pill-count text-[11px] font-mono font-bold px-1.5 rounded-full"
                    style={{ '--tone': f.cBase } as React.CSSProperties}
                  >
                    {f.id === 'today' && kpiCounts['followup_today'] != null
                      ? Number(kpiCounts['followup_today']).toLocaleString()
                      : f.id === 'tomorrow' && kpiCounts['followup_tomorrow'] != null
                        ? Number(kpiCounts['followup_tomorrow']).toLocaleString()
                        : f.id === 'dayafter' && kpiCounts['followup_dayafter'] != null
                          ? Number(kpiCounts['followup_dayafter']).toLocaleString()
                          : '--'}
                  </span>
                </div>
              </button>
            ))}
            {(activeStatusKpi !== null || activeFollowup !== null) && (
              <button
                onClick={() => {
                  setActiveStatusKpi(null);
                  setActiveFollowup(null);
                  setCurrentPage(1);
                }}
                className="text-[10px] font-bold text-red-500 hover:text-red-700 underline px-1"
              >
                × Clear Filter
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Table Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Card Header & Exact Action Bar with Single-Color Moving Outlines */}
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-[#FCFCFD]">
          <div className="flex items-center gap-2.5 flex-wrap">
            {/* (+) Button */}
            <button
              onClick={() => setAddLeadModalOpen(true)}
              className="btn-multicolor w-9 h-9 shadow-2xs"
              style={
                {
                  '--c-base': '#64748B',
                  '--c-light': '#94A3B8',
                  '--c-dark': '#334155',
                } as React.CSSProperties
              }
              title="Add Lead"
            >
              <Plus className="w-4 h-4" />
            </button>

            {/* Status Dropdown */}
            <div className="btn-multicolor relative shadow-2xs rounded-xl">
              <select
                value={statusDropdown}
                onChange={(e) => {
                  const val = e.target.value;
                  setStatusDropdown(val);
                  if (val === 'Status' || val === 'ALL') {
                    setActiveStatusKpi(null);
                  } else {
                    const foundKpi = STATUS_KPIS.find(
                      (k) => String(k.id) === val || k.label.toLowerCase() === val.toLowerCase()
                    );
                    if (foundKpi) {
                      setActiveStatusKpi(foundKpi.id as any);
                    } else {
                      setActiveStatusKpi(val as any);
                    }
                  }
                  setCurrentPage(1);
                }}
                className="bg-transparent text-slate-700 font-semibold text-xs py-2 px-3 pr-7 focus:outline-none cursor-pointer appearance-none relative z-2"
              >
                <option value="Status">All Statuses</option>
                {STATUS_KPIS.filter((k) => k.id !== 'all').map((k) => (
                  <option key={String(k.id)} value={String(k.id)}>
                    {k.label}
                  </option>
                ))}
                <option value="New">New</option>
                <option value="Prospect">Prospect</option>
                <option value="Hot">Hot</option>
                <option value="Interested">Interested</option>
                <option value="Not Interested">Not Interested</option>
                <option value="Won">Won</option>
                <option value="Lost">Lost</option>
                <option value="Not Connected">Not Connected</option>
                <option value="Negotiation">Negotiation</option>
                <option value="Prospected">Prospected</option>
                <option value="Meetings">Meetings</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-2.5 pointer-events-none z-2" />
            </div>

            {/* Source / Sub-brand Filter Dropdown */}
            <div className="btn-multicolor relative shadow-2xs rounded-xl">
              <select
                value={selectedSource}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedSource(val);
                  setCurrentPage(1);
                  if (val === 'ALL') {
                    navigate('/crm/leads', { replace: true });
                  } else {
                    navigate(`/crm/leads?source=${val}`, { replace: true });
                  }
                }}
                className="bg-transparent text-slate-700 font-semibold text-xs py-2 px-3 pr-7 focus:outline-none cursor-pointer appearance-none relative z-2"
              >
                <option value="ALL">All Sources / Sub-brands</option>
                <option value="etaxwala">Main leads</option>
                <option value="udyamikisan">Udyami Kisan Leads</option>
                <option value="sahakar">Sahakar Samriddhi Leads</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-2.5 pointer-events-none z-2" />
            </div>

            {/* Manager-only: filter leads by a specific sales employee */}
            {isManager && (
              <div className="btn-multicolor relative shadow-2xs rounded-xl">
                <select
                  value={selectedEmployee ?? ''}
                  onChange={(e) => {
                    setSelectedEmployee(e.target.value ? Number(e.target.value) : null);
                    setCurrentPage(1);
                  }}
                  className="bg-transparent text-slate-700 font-semibold text-xs py-2 px-3 pr-7 focus:outline-none cursor-pointer appearance-none relative z-2"
                >
                  <option value="">All Employees</option>
                  {salesEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-2.5 pointer-events-none z-2" />
              </div>
            )}

            {/* Manager-only: Assign Leads To + Bulk Add + Sample Excel + Import FB */}
            {isManager && (
              <>
                <div className="btn-multicolor relative shadow-2xs rounded-xl">
                  <select
                    value={assignStaffId}
                    onChange={(e) => {
                      const v = e.target.value;
                      setAssignStaffId(v);
                      // Auto-assign as soon as an employee is picked (old CRM behaviour)
                      if (v && selectedIds.size > 0) assignLeadsTo(Number(v));
                    }}
                    className="bg-transparent text-slate-800 font-bold text-xs py-2 px-3 pr-7 focus:outline-none cursor-pointer appearance-none relative z-2"
                  >
                    <option value="">Assign Leads To</option>
                    {salesEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-600 absolute right-2 top-2.5 pointer-events-none z-2" />
                </div>

                <button
                  onClick={handleBulkAssign}
                  disabled={selectedIds.size === 0 || !assignStaffId}
                  title={
                    selectedIds.size === 0
                      ? 'Select leads using checkboxes first'
                      : !assignStaffId
                        ? 'Choose an employee from "Assign Leads To" first'
                        : `Assign ${selectedIds.size} lead(s)`
                  }
                  className="btn-multicolor py-2 px-4 shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span className="text-xs font-bold">
                    Assign{selectedIds.size > 0 ? ` (${selectedIds.size})` : ''}
                  </span>
                </button>

                {/* Bulk Add — Excel/CSV leads import (old CRM behaviour) */}
                <input
                  ref={bulkFileRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleBulkFile(f);
                  }}
                />
                <button
                  onClick={() => bulkFileRef.current?.click()}
                  disabled={bulkImporting}
                  title="Import leads from Excel/CSV (columns: name, contact, service, state, city)"
                  className="btn-multicolor py-2 px-4 shadow-2xs disabled:opacity-60"
                >
                  <span className="text-xs font-bold text-slate-800">
                    {bulkImporting ? 'Importing...' : 'Bulk Add'}
                  </span>
                </button>

                <button
                  onClick={() => {
                    const csv =
                      'name,contact,service,state,city,email\nRamesh Kumar,9876543210,GST Registration,Maharashtra,Pune,\nSunita Sharma,9812345678,ITR Filing,Maharashtra,Mumbai,';
                    const blob = new Blob([csv], { type: 'text/csv' });
                    const a = document.createElement('a');
                    a.href = URL.createObjectURL(blob);
                    a.download = 'leads-import-template.csv';
                    a.click();
                    URL.revokeObjectURL(a.href);
                  }}
                  title="Download Excel/CSV template for Bulk Add"
                  className="btn-multicolor py-2 px-4 shadow-2xs"
                  style={
                    {
                      '--c-base': '#2563EB',
                      '--c-light': '#93C5FD',
                      '--c-dark': '#1D4ED8',
                    } as React.CSSProperties
                  }
                >
                  <span className="text-xs font-bold text-slate-800">Sample Excel</span>
                </button>

                <button
                  onClick={handleImportFb}
                  disabled={fbImporting}
                  className="btn-multicolor py-2 px-4 shadow-2xs disabled:opacity-60"
                  style={
                    {
                      '--c-base': '#1E3A8A',
                      '--c-light': '#60A5FA',
                      '--c-dark': '#0F172A',
                    } as React.CSSProperties
                  }
                >
                  <span className="text-xs font-bold text-slate-800">
                    {fbImporting ? 'Importing...' : 'Import FB'}
                  </span>
                </button>
              </>
            )}
          </div>

          {isDetailsView && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#003A66] uppercase">MANAGE LEAD'S</span>
              <button
                onClick={() => setAddLeadModalOpen(true)}
                className="w-6 h-6 rounded-full btn-multicolor inline-flex items-center justify-center"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Standard Export Toolbar (Show entries, Copy, Excel, CSV, PDF, Print, Search) */}
        <div className="p-3 bg-slate-50/70 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <ListExportToolbar
              dashboard="leads"
              title="Leads"
              columns={leadExportColumns}
              pageSize={pageSize === 'all' ? -1 : Number(pageSize)}
              onPageSizeChange={(size) => {
                setPageSize(size < 0 ? 'all' : size);
                setCurrentPage(1);
              }}
              buttonClassName="px-2.5 py-1 text-[11px] font-semibold btn-multicolor rounded shadow-2xs transition-colors"
              loadRows={async () => {
                const all = await fetchAllPages<Lead>({
                  urlForPage: (page, limit) => {
                    const params = new URLSearchParams();
                    params.set('limit', String(limit));
                    params.set('page', String(page));
                    if (selectedSource && selectedSource !== 'ALL') {
                      params.set('source', selectedSource);
                    }
                    if (activeFollowup) {
                      params.set('followup', activeFollowup);
                    } else if (activeStatusKpi !== null && activeStatusKpi !== 'all') {
                      params.set('status', String(activeStatusKpi));
                    }
                    if (debouncedSearch) params.set('search', debouncedSearch);
                    const effectiveAssignee =
                      pinToOwnLeads && activeUserId && activeUserId > 1
                        ? activeUserId
                        : selectedEmployee;
                    if (effectiveAssignee) {
                      params.set('assigned_to', String(effectiveAssignee));
                    }
                    return `${API_BASE}/v1/crm/leads?${params.toString()}`;
                  },
                  readPage: (payload) => {
                    const body = payload as {
                      success?: boolean;
                      data?: any[];
                      pagination?: { total?: number };
                      error?: string;
                    };
                    if (!body?.success || !Array.isArray(body.data)) {
                      throw new Error(body?.error || 'Failed to load leads for export');
                    }
                    return {
                      rows: body.data.map(mapApiLead),
                      total:
                        body.pagination?.total != null ? Number(body.pagination.total) : undefined,
                    };
                  },
                });
                return all.filter((lead) =>
                  leadMatchesClientFilters(lead, isDetailsView, statusDropdown)
                );
              }}
            />
          </div>

          <div className="flex items-center gap-2">
            {loadingLeads && (
              <span className="text-xs text-slate-400 animate-pulse">Loading...</span>
            )}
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

        {/* Table View */}
        <div className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-120px)] border border-slate-200 rounded-xl shadow-2xs">
          <table className="table-crm w-full text-left text-xs border-separate border-spacing-0">
            <thead className="sticky top-0 z-10">
              <tr className="bg-[#1E3A8A] text-white uppercase text-[11px] tracking-wider sticky top-0 z-10">
                {/* Checkbox column only visible for managers (for bulk assign) */}
                {isManager && (
                  <th className="py-1.5 px-2.5 w-8 text-center">
                    <input
                      type="checkbox"
                      checked={selectedIds.size === leads.length && leads.length > 0}
                      onChange={toggleSelectAll}
                      className="rounded text-[#003A66] focus:ring-0 cursor-pointer"
                    />
                  </th>
                )}
                <th className="py-2.5 px-2 w-8 text-center">#</th>
                <th className="py-1.5 px-2.5 font-bold">Name</th>
                <th className="py-1.5 px-2.5 font-bold">Lead Score</th>
                <th className="py-1.5 px-2.5 font-bold">Lead Source</th>
                <th className="py-1.5 px-2.5 font-bold">F Date</th>
                <th className="py-1.5 px-2.5 font-bold">Contact</th>
                <th className="py-1.5 px-2.5 font-bold">State</th>
                <th className="py-1.5 px-2.5 font-bold">City</th>
                <th className="py-1.5 px-2.5 font-bold">Service</th>
                <th className="py-1.5 px-2.5 font-bold">Added By</th>
                {isManager && <th className="py-1.5 px-2.5 font-bold">Assign To</th>}
                <th className="py-1.5 px-2.5 font-bold">Assign Date</th>
                <th className="py-1.5 px-2.5 font-bold">Status</th>
                {canDeleteLeads && <th className="py-1.5 px-2.5 font-bold text-center">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLeads.map((item, idx) => (
                <tr
                  key={item.id}
                  className={
                    idx % 2 === 0
                      ? 'bg-white hover:bg-sky-50/40'
                      : 'bg-[#F9FAFB] hover:bg-sky-50/40'
                  }
                >
                  {isManager && (
                    <td className="py-1.5 px-2.5 text-center">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(item.id)}
                        onChange={() => toggleSelect(item.id)}
                        className="rounded text-[#003A66] focus:ring-0 cursor-pointer"
                      />
                    </td>
                  )}

                  {/* Column 1: # (+) Call Remarks Button */}
                  <td className="py-2.5 px-2 text-center">
                    <button
                      onClick={() => setRemarksModalLead(item)}
                      className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 hover:bg-emerald-200 flex items-center justify-center font-bold text-xs shadow-2xs transition-all cursor-pointer"
                      title="Open Call Remarks"
                    >
                      +
                    </button>
                  </td>

                  {/* Column 2: Name */}
                  <td className="py-1.5 px-2.5 font-medium text-slate-900">
                    <button
                      onClick={() => {
                        setDetailsModalLead(item);
                        setDetailsActiveTab('client');
                      }}
                      className="hover:text-[#0284c7] hover:underline text-left font-bold"
                    >
                      {item.name}
                    </button>
                  </td>

                  {/* Column 3: Lead Score */}
                  <td className="py-1.5 px-2.5 text-slate-600 font-semibold">
                    {item.leadScore || 'N/A'}
                  </td>

                  {/* Column 4: Lead Source */}
                  <td className="py-1.5 px-2.5">
                    <span
                      className={`inline-flex items-center whitespace-nowrap border text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        item.leadSource?.toLowerCase().includes('udyami')
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : item.leadSource?.toLowerCase().includes('sahakar')
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-sky-50 text-sky-700 border-sky-200'
                      }`}
                    >
                      {item.leadSource?.toLowerCase().includes('udyami')
                        ? 'Udyami Kisan'
                        : item.leadSource?.toLowerCase().includes('sahakar')
                          ? 'Sahakar'
                          : item.leadSource &&
                              !['etaxwala', 'synthetic', 'main'].includes(
                                item.leadSource.toLowerCase()
                              )
                            ? item.leadSource
                            : 'Main'}
                    </span>
                  </td>

                  {/* Column 5: F Date */}
                  <td className="py-1.5 px-2.5 text-slate-600 whitespace-nowrap">
                    {item.fDate || 'No Date'}
                  </td>

                  {/* Column 6: Contact */}
                  <td className="py-1.5 px-2.5 font-mono text-slate-700">{item.contact}</td>

                  {/* Column 7: State */}
                  <td className="py-1.5 px-2.5 text-slate-600">{item.state}</td>

                  {/* Column 8: City */}
                  <td className="py-1.5 px-2.5 text-slate-600">{item.city}</td>

                  {/* Column 9: Service */}
                  <td className="py-1.5 px-2.5 text-slate-700 font-medium">{item.service}</td>

                  {/* Column 10: Added By */}
                  <td className="py-1.5 px-2.5 text-slate-600">{item.addedBy || 'N/A'}</td>

                  {/* Column 11: Assign To (Manager view) */}
                  {isManager && (
                    <td className="py-1.5 px-2.5">
                      {item.assignTo === 'Not Assigned' ? (
                        <span className="text-red-600 font-bold">{item.assignTo}</span>
                      ) : (
                        <span className="text-slate-800 font-medium">{item.assignTo}</span>
                      )}
                    </td>
                  )}

                  {/* Column 12: Assign Date */}
                  <td className="py-1.5 px-2.5 text-slate-600 whitespace-nowrap">
                    {item.assignDate || 'N/A'}
                  </td>

                  {/* Column 13: Status */}
                  <td className="py-1.5 px-2.5">
                    {(() => {
                      const st = (item.status || '').toLowerCase();
                      const cls =
                        st.includes('won') || st.includes('convert') || st.includes('approv')
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : st.includes('lost') ||
                              st.includes('not interest') ||
                              st.includes('invalid') ||
                              st.includes('reject')
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : st.includes('hot')
                              ? 'bg-orange-50 text-orange-700 border-orange-200'
                              : st.includes('follow') || st.includes('pend') || st.includes('hold')
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : st.includes('quot') || st.includes('invoic')
                                  ? 'bg-violet-50 text-violet-700 border-violet-200'
                                  : 'bg-sky-50 text-sky-700 border-sky-200';
                      return (
                        <span
                          className={`inline-flex items-center whitespace-nowrap border text-[10px] font-semibold px-2.5 py-0.5 rounded-full ${cls}`}
                        >
                          {item.status}
                        </span>
                      );
                    })()}
                  </td>
                  {canDeleteLeads && (
                    <td className="py-1.5 px-2.5 text-center">
                      <button
                        onClick={() => {
                          setDeleteError('');
                          setDeleteReason('');
                          setDeleteLead({ id: item.id, name: item.name });
                        }}
                        className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                        title="Move to Recycle Bin"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar — wired to API totalLeads / totalPages */}
        <div className="p-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            {pageSize === 'all'
              ? `Showing all ${totalLeads.toLocaleString()} entries`
              : `Showing ${filteredLeads.length === 0 ? 0 : (currentPage - 1) * Number(pageSize) + 1}–${Math.min(currentPage * Number(pageSize), totalLeads)} of ${totalLeads.toLocaleString()} entries`}
          </span>
          {pageSize !== 'all' && (
            <div className="flex items-center gap-1 flex-wrap">
              <button
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage(1)}
                className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed font-mono"
                title="First Page"
              >
                «
              </button>
              <button
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Prev
              </button>

              {/* Page number buttons — show 5 around current */}
              {(() => {
                const pages: number[] = [];
                let start = Math.max(1, currentPage - 2);
                let end = Math.min(totalPages, start + 4);
                if (end - start < 4) start = Math.max(1, end - 4);
                for (let p = start; p <= end; p++) pages.push(p);
                return (
                  <>
                    {start > 1 && <span className="px-1 text-slate-400">…</span>}
                    {pages.map((pg) => (
                      <button
                        key={pg}
                        onClick={() => setCurrentPage(pg)}
                        className={`px-2.5 py-1 rounded ${
                          pg === currentPage
                            ? 'bg-[#1E3A8A] text-white font-bold'
                            : 'border border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        {pg}
                      </button>
                    ))}
                    {end < totalPages && <span className="px-1 text-slate-400">…</span>}
                  </>
                );
              })()}

              <button
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Next
              </button>
              <button
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage(totalPages)}
                className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed font-mono"
                title="Last Page"
              >
                »
              </button>

              {/* Go to page */}
              <span className="ml-2 text-slate-400">Go to:</span>
              <input
                type="number"
                min={1}
                max={totalPages}
                defaultValue={currentPage}
                key={currentPage}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const v = Number((e.target as HTMLInputElement).value);
                    if (v >= 1 && v <= totalPages) setCurrentPage(v);
                  }
                }}
                className="w-14 px-2 py-1 text-xs border border-slate-300 rounded text-center focus:outline-none focus:ring-1 focus:ring-[#003A66]"
              />
              <span className="text-slate-400">/ {totalPages.toLocaleString()}</span>
            </div>
          )}
        </div>
      </div>

      {/* ─── LEAD DETAILS MODAL (Exact match with Screenshots 111120, 111130, 111137, 111149) ─── */}
      {detailsModalLead && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setDetailsModalLead(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-xl w-full overflow-hidden shadow-2xl border border-[#EAE6DD] animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Signature Top Multicolor Strip */}
            <div className="h-1 bg-multicolor" />

            {/* Modal Header */}
            <div className="p-4 sm:p-5 bg-white border-b border-[#EAE6DD] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#1B365D] flex items-center justify-center font-bold text-sm">
                  {detailsModalLead.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-[#1B365D] tracking-tight">
                    Lead Details & Activity
                  </h3>
                  <p className="text-[11px] text-slate-500">{detailsModalLead.service}</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {/* Lead Score badge — click to update */}
                <button
                  type="button"
                  onClick={() => {
                    const cur = detailsModalLead.leadScore
                      ? String(detailsModalLead.leadScore).replace('%', '')
                      : '50';
                    setScoreInputValue(cur);
                    setLeadScoreModalOpen(true);
                  }}
                  className="badge badge-navy text-[11px] font-bold px-2 py-0.5 hover:opacity-80 cursor-pointer"
                  title="Click to update lead score"
                >
                  Score: {detailsModalLead.leadScore || 'N/A'}
                </button>
                {/* Quoted Price badge — always visible, click to update (leads.quoted_price) */}
                <button
                  type="button"
                  onClick={() => {
                    setPriceInputValue(
                      detailsModalLead.quotedPrice != null &&
                        !isNaN(Number(detailsModalLead.quotedPrice))
                        ? String(detailsModalLead.quotedPrice)
                        : ''
                    );
                    setQuotedPriceModalOpen(true);
                  }}
                  className="badge badge-gold text-[11px] font-bold px-2 py-0.5 hover:opacity-80 cursor-pointer"
                  title="Click to update quoted price"
                >
                  {detailsModalLead.quotedPrice != null &&
                  detailsModalLead.quotedPrice !== '' &&
                  !isNaN(Number(detailsModalLead.quotedPrice))
                    ? `₹ ${Number(detailsModalLead.quotedPrice).toLocaleString('en-IN')}`
                    : '₹ Add Price'}
                </button>
                {/* Facebook Questions & Answers (old "?" button) */}
                <button
                  type="button"
                  onClick={openFacebookQuestions}
                  className="w-7 h-7 rounded-full bg-[#A40032] hover:bg-[#8a0028] text-white text-xs font-bold flex items-center justify-center"
                  title="Facebook Questions & Answers"
                >
                  ?
                </button>
                <button
                  onClick={() => setDetailsModalLead(null)}
                  className="w-7 h-7 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-700 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-5 sm:p-6 space-y-4">
              {/* Modern Segmented Pill Tabs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-[#FAF9F5] border border-[#EAE6DD] rounded-2xl">
                <button
                  onClick={() => setDetailsActiveTab('client')}
                  className="py-1.5 px-2.5 text-xs font-bold rounded-xl transition-all btn-multicolor"
                >
                  Client Info
                </button>
                <button
                  onClick={() => setDetailsActiveTab('status')}
                  className="py-1.5 px-2.5 text-xs font-bold rounded-xl transition-all btn-multicolor"
                >
                  Update Status
                </button>
                <button
                  onClick={() => setDetailsActiveTab('followup')}
                  className="py-1.5 px-2.5 text-xs font-bold rounded-xl transition-all btn-multicolor"
                >
                  Followup
                </button>
                <button
                  onClick={() => setDetailsActiveTab('services')}
                  className="py-1.5 px-2.5 text-xs font-bold rounded-xl transition-all btn-multicolor"
                >
                  Other Services
                </button>
              </div>

              {/* Tab 1: Client Info */}
              {detailsActiveTab === 'client' && (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Customer Name
                      </label>
                      <input
                        type="text"
                        value={clientForm.name}
                        onChange={(e) => setClientForm((p) => ({ ...p, name: e.target.value }))}
                        className="w-full text-xs bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl px-3 py-2 text-slate-800 focus:bg-white focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20 transition-all"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Contact Phone
                      </label>
                      <input
                        type="text"
                        value={clientForm.contact}
                        onChange={(e) => setClientForm((p) => ({ ...p, contact: e.target.value }))}
                        className="w-full text-xs bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl px-3 py-2 text-slate-800 font-mono focus:bg-white focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20 transition-all"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Email Address
                      </label>
                      <input
                        type="email"
                        value={clientForm.email}
                        onChange={(e) => setClientForm((p) => ({ ...p, email: e.target.value }))}
                        className="w-full text-xs bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl px-3 py-2 text-slate-800 focus:bg-white focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20 transition-all"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Selected Service
                      </label>
                      <select
                        value={clientForm.service}
                        onChange={(e) => setClientForm((p) => ({ ...p, service: e.target.value }))}
                        className="w-full text-xs bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl px-3 py-2 text-slate-800 focus:bg-white focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20 transition-all font-semibold"
                      >
                        {/* Current service if it's custom text not in the services table */}
                        {clientForm.service &&
                          !clientServiceOptions.some((o) => o.id === clientForm.service) && (
                            <option value={clientForm.service}>{clientForm.service}</option>
                          )}
                        {clientServiceOptions.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        State
                      </label>
                      <input
                        type="text"
                        value={clientForm.state}
                        onChange={(e) => setClientForm((p) => ({ ...p, state: e.target.value }))}
                        className="w-full text-xs bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl px-3 py-2 text-slate-800 focus:bg-white focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20 transition-all"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        City
                      </label>
                      <input
                        type="text"
                        value={clientForm.city}
                        onChange={(e) => setClientForm((p) => ({ ...p, city: e.target.value }))}
                        className="w-full text-xs bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl px-3 py-2 text-slate-800 focus:bg-white focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20 transition-all"
                      />
                    </div>
                  </div>

                  {/* Exact Action Buttons: Cancel, Update Lead, Create Quotation, View */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      onClick={() => setDetailsModalLead(null)}
                      className="btn-multicolor py-1.5 px-4 rounded-full text-xs font-bold shadow-xs cursor-pointer"
                      style={
                        {
                          '--c-base': '#1E293B',
                          '--c-light': '#475569',
                          '--c-dark': '#0F172A',
                        } as React.CSSProperties
                      }
                    >
                      <span>Cancel</span>
                    </button>
                    <button
                      onClick={handleUpdateLeadDetails}
                      disabled={clientSaving}
                      className="btn-multicolor py-1.5 px-4 rounded-full text-xs font-bold shadow-xs cursor-pointer disabled:opacity-60"
                      style={
                        {
                          '--c-base': '#1B365D',
                          '--c-light': '#3B82F6',
                          '--c-dark': '#0F172A',
                        } as React.CSSProperties
                      }
                    >
                      <span>{clientSaving ? 'Updating...' : 'Update Lead'}</span>
                    </button>

                    <button
                      onClick={() => {
                        const targetLead = detailsModalLead;
                        setDetailsModalLead(null);
                        navigate('/crm/quotations', { state: { lead: targetLead } });
                      }}
                      className="btn-multicolor py-1.5 px-4 rounded-full text-xs font-bold shadow-xs cursor-pointer"
                      style={
                        {
                          '--c-base': '#10B981',
                          '--c-light': '#6EE7B7',
                          '--c-dark': '#047857',
                        } as React.CSSProperties
                      }
                    >
                      <span>Create Quotation</span>
                    </button>
                    <button
                      onClick={() => setRemarksModalLead(detailsModalLead)}
                      className="btn-multicolor py-1.5 px-4 rounded-full text-xs font-bold shadow-xs cursor-pointer"
                      style={
                        {
                          '--c-base': '#06B6D4',
                          '--c-light': '#67E8F9',
                          '--c-dark': '#0891B2',
                        } as React.CSSProperties
                      }
                    >
                      <span>View</span>
                    </button>
                  </div>

                  {/* Lead Note Box underneath button bar */}
                  <div className="pt-2">
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Lead Note
                    </label>
                    <div className="bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl p-3 text-xs text-slate-600 min-h-[50px] leading-relaxed">
                      {detailsModalLead.note || 'No Note Found'}
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 2: Update Status (with Lead Remarks History) */}
              {detailsActiveTab === 'status' && (
                <div className="space-y-3.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Select Lead Status
                    </label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value)}
                      className="w-full text-xs bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl px-3 py-2 text-slate-800 font-semibold focus:bg-white focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20 transition-all"
                    >
                      {![
                        'New',
                        'Interested',
                        'Not Interested',
                        'Prospect',
                        'Prospected',
                        'Hot',
                        'Quotation',
                        'Meetings',
                        'Customer',
                        'Not Connected',
                        'Negotiation',
                      ].includes(editStatus) && <option value={editStatus}>{editStatus}</option>}
                      <option value="New">New</option>
                      <option value="Interested">Interested</option>
                      <option value="Not Interested">Not Interested</option>
                      <option value="Prospected">Prospected</option>
                      <option value="Hot">Hot</option>
                      <option value="Quotation">Quotation</option>
                      <option value="Meetings">Meetings</option>
                      <option value="Customer">Customer</option>
                      <option value="Not Connected">Not Connected</option>
                      <option value="Negotiation">Negotiation</option>
                    </select>
                  </div>

                  {/* Lead Score slider — shown for engaged + early statuses */}
                  {[
                    'Interested',
                    'Negotiation',
                    'Quotation',
                    'Meetings',
                    'Hot',
                    'Not Connected',
                    'Prospected',
                  ].includes(editStatus) && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Lead Score:{' '}
                        <span className="text-[#7C3AED] font-bold">{editLeadScore}%</span>
                      </label>
                      <input
                        type="range"
                        min="10"
                        max="100"
                        step="10"
                        value={editLeadScore}
                        onChange={(e) => setEditLeadScore(e.target.value)}
                        className="w-full accent-[#7C3AED] cursor-pointer"
                      />
                    </div>
                  )}

                  {/* Quoted Price — available for every status (leads.quoted_price) */}
                  {
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Quoted Price (₹)
                      </label>
                      <input
                        type="text"
                        placeholder="Enter quoted price"
                        value={editQuotedPrice}
                        onChange={(e) => setEditQuotedPrice(e.target.value)}
                        className="w-full text-xs bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl px-3 py-2 text-slate-800 focus:bg-white focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20 transition-all"
                      />
                    </div>
                  }

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Lead Remark Note
                    </label>
                    <textarea
                      rows={2}
                      value={editRemark}
                      onChange={(e) => setEditRemark(e.target.value)}
                      placeholder="Enter update note, customer objections or next step..."
                      className="w-full text-xs bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl p-3 text-slate-800 focus:bg-white focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20 transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Last Lead Remark
                    </label>
                    <div className="bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl p-3 text-xs text-slate-700 font-semibold">
                      {detailsModalLead.remarks?.[0]?.note || 'No remark yet'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-[#EAE6DD]">
                    <button
                      onClick={() => setDetailsModalLead(null)}
                      className="btn-multicolor py-1.5 px-4 rounded-full text-xs font-bold shadow-xs cursor-pointer"
                      style={
                        {
                          '--c-base': '#1E293B',
                          '--c-light': '#475569',
                          '--c-dark': '#0F172A',
                        } as React.CSSProperties
                      }
                    >
                      <span>Cancel</span>
                    </button>
                    <button
                      onClick={handleAddRemark}
                      className="btn-multicolor py-1.5 px-4 rounded-full text-xs font-bold shadow-xs cursor-pointer"
                      style={
                        editStatus === 'Customer'
                          ? ({
                              '--c-base': '#7C3AED',
                              '--c-light': '#A78BFA',
                              '--c-dark': '#5B21B6',
                            } as React.CSSProperties)
                          : ({
                              '--c-base': '#1B365D',
                              '--c-light': '#3B82F6',
                              '--c-dark': '#0F172A',
                            } as React.CSSProperties)
                      }
                    >
                      <span>
                        {editStatus === 'Customer'
                          ? '🎉 Convert to Customer'
                          : 'Save Status & Remark'}
                      </span>
                    </button>
                  </div>

                  {/* Customer conversion hint */}
                  {editStatus === 'Customer' && (
                    <div className="bg-purple-50 border border-purple-200 rounded-xl px-3 py-2.5 text-xs text-purple-700 flex items-start gap-2">
                      <span className="text-base leading-none mt-0.5">💡</span>
                      <span>
                        Selecting <strong>Customer</strong> status will open the{' '}
                        <strong>Won Conversion Form</strong> where you can record the service,
                        payment, and advance amount — and automatically create the customer +
                        operations task.
                      </span>
                    </div>
                  )}

                  <div className="border-t border-[#EAE6DD] pt-3">
                    <p className="text-[11px] font-bold text-slate-700 mb-2 uppercase tracking-wider">
                      📋 Lead Remarks History
                    </p>
                    <div className="max-h-48 overflow-y-auto space-y-1.5">
                      {detailsModalLead.remarks && detailsModalLead.remarks.length > 0 ? (
                        detailsModalLead.remarks.map((r, i) => (
                          <div
                            key={i}
                            className="bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl px-3 py-2"
                          >
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-[10px] font-bold text-[#1B365D]">
                                {r.staff}
                              </span>
                              <span className="text-[10px] text-slate-400 font-mono">{r.date}</span>
                            </div>
                            <p className="text-xs text-slate-700 leading-relaxed">{r.note}</p>
                            <span className="text-[9px] badge badge-navy mt-0.5 inline-block uppercase">
                              {r.source}
                            </span>
                          </div>
                        ))
                      ) : (
                        <p className="text-xs text-slate-400 text-center py-3">
                          No lead remarks yet.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 3: Followup (with Followup Remarks History) */}
              {detailsActiveTab === 'followup' && (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Followup Date
                      </label>
                      <input
                        type="date"
                        value={followupDate}
                        onChange={(e) => setFollowupDate(e.target.value)}
                        className="w-full text-xs bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl px-3 py-2 text-slate-800 focus:bg-white focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20 transition-all"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Followup Time
                      </label>
                      <input
                        type="time"
                        value={followupTime}
                        onChange={(e) => setFollowupTime(e.target.value)}
                        className="w-full text-xs bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl px-3 py-2 text-slate-800 focus:bg-white focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20 transition-all"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Followup Discussion Remark
                    </label>
                    <textarea
                      rows={2}
                      value={followupRemark}
                      onChange={(e) => setFollowupRemark(e.target.value)}
                      placeholder="Enter scheduled topic / customer request..."
                      className="w-full text-xs bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl p-3 text-slate-800 focus:bg-white focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20 transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Last Followup Remark
                    </label>
                    <div className="bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl p-3 text-xs text-slate-700 font-semibold">
                      {detailsModalLead.followupRemarks?.[0]?.remark || 'No followup yet'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-[#EAE6DD]">
                    <button
                      onClick={() => setDetailsModalLead(null)}
                      className="btn-multicolor py-1.5 px-4 rounded-full text-xs font-bold shadow-xs cursor-pointer"
                      style={
                        {
                          '--c-base': '#1E293B',
                          '--c-light': '#475569',
                          '--c-dark': '#0F172A',
                        } as React.CSSProperties
                      }
                    >
                      <span>Cancel</span>
                    </button>
                    <button
                      onClick={handleAddFollowup}
                      className="btn-multicolor py-1.5 px-4 rounded-full text-xs font-bold shadow-xs cursor-pointer"
                      style={
                        {
                          '--c-base': '#1B365D',
                          '--c-light': '#3B82F6',
                          '--c-dark': '#0F172A',
                        } as React.CSSProperties
                      }
                    >
                      <span>Add Followup</span>
                    </button>
                  </div>

                  {/* Followup Remarks History — alag section */}
                  <div className="border-t border-[#EAE6DD] pt-3">
                    <p className="text-[11px] font-bold text-slate-700 mb-2 uppercase tracking-wider">
                      📅 Followup History
                    </p>
                    <div className="max-h-48 overflow-y-auto space-y-1.5">
                      {detailsModalLead.followupRemarks &&
                      detailsModalLead.followupRemarks.length > 0 ? (
                        detailsModalLead.followupRemarks.map((f, i) => (
                          <div
                            key={i}
                            className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2"
                          >
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-[10px] font-bold text-amber-700">
                                {f.staff}
                              </span>
                              <span className="text-[10px] text-slate-400 font-mono">{f.date}</span>
                            </div>
                            <p className="text-xs text-slate-700 leading-relaxed">{f.remark}</p>
                          </div>
                        ))
                      ) : (
                        <p className="text-xs text-slate-400 text-center py-3">
                          No followup remarks yet.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 4: Other Services */}
              {detailsActiveTab === 'services' && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Add Other / Complementary Service to Lead
                    </label>
                    <div className="flex items-center gap-2">
                      <select
                        value={selectedAdditionalService}
                        onChange={(e) => setSelectedAdditionalService(e.target.value)}
                        className="flex-1 text-xs bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl px-3 py-2 text-slate-800 focus:bg-white focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20 transition-all font-semibold"
                      >
                        {availableServices && availableServices.length > 0 ? (
                          availableServices.map((svc, i) => (
                            <option key={i} value={svc.name}>
                              {svc.name}
                            </option>
                          ))
                        ) : (
                          <>
                            <option value="Private LTD Company Registration">
                              Private LTD Company Registration
                            </option>
                            <option value="Limited Liability Partnership (LLP)">
                              Limited Liability Partnership (LLP)
                            </option>
                            <option value="Credit Co-Operative Society (Taluka Level) Registration">
                              Credit Co-Operative Society (Taluka Level) Registration
                            </option>
                            <option value="80G & 12A Income Tax Exemption">
                              80G & 12A Income Tax Exemption
                            </option>
                            <option value="ISO Certification">ISO Certification</option>
                            <option value="NITI Aayog DARPAN Certificate">
                              NITI Aayog DARPAN Certificate
                            </option>
                            <option value="Digital Signature (Signing Only)">
                              Digital Signature (Signing Only)
                            </option>
                            <option value="GST Return Filing (Quarterly)">
                              GST Return Filing (Quarterly)
                            </option>
                          </>
                        )}
                      </select>
                      <button
                        onClick={handleAddService}
                        className="btn-multicolor py-2 px-4 rounded-full text-xs font-bold shadow-xs cursor-pointer"
                        style={
                          {
                            '--c-base': '#10B981',
                            '--c-light': '#6EE7B7',
                            '--c-dark': '#047857',
                          } as React.CSSProperties
                        }
                      >
                        <span>+ Add</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Attached Services for {detailsModalLead.name}
                    </label>
                    <div className="space-y-1.5">
                      {/* Main Service */}
                      <div className="p-3 text-xs text-slate-800 flex items-center justify-between bg-blue-50/70 border border-blue-200 rounded-xl font-bold">
                        <span className="flex items-center gap-1.5 text-[#1B365D]">
                          ⭐ {detailsModalLead.service}{' '}
                          <span className="text-[10px] text-blue-600 font-mono">
                            (Primary Service)
                          </span>
                        </span>
                      </div>

                      {/* Additional Services List */}
                      {additionalServices.length === 0 ? (
                        <p className="text-xs text-slate-400 py-3 text-center bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl">
                          No additional services attached to this lead proposal yet. Select a
                          service above and click + Add.
                        </p>
                      ) : (
                        <ul className="divide-y divide-[#EAE6DD] border border-[#EAE6DD] rounded-xl overflow-hidden">
                          {additionalServices.map((srv, idx) => (
                            <li
                              key={idx}
                              className="p-3 text-xs text-slate-800 flex items-center justify-between bg-white hover:bg-[#FAF9F5] transition-colors"
                            >
                              <span className="font-semibold text-slate-700">🔹 {srv}</span>
                              <button
                                onClick={() =>
                                  setAdditionalServices(
                                    additionalServices.filter((_, i) => i !== idx)
                                  )
                                }
                                className="text-rose-600 hover:text-rose-700 text-xs font-bold cursor-pointer"
                              >
                                Remove
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  {/* Create Quotation Button with all attached services */}
                  <div className="pt-2 border-t border-[#EAE6DD] flex items-center justify-between">
                    <span className="text-xs text-slate-500 font-medium">
                      {1 + additionalServices.length} Total Service(s) attached
                    </span>
                    <button
                      onClick={() => {
                        const targetLead = {
                          ...detailsModalLead,
                          additionalServices: additionalServices,
                        };
                        setDetailsModalLead(null);
                        navigate('/crm/quotations', { state: { lead: targetLead } });
                      }}
                      className="btn-multicolor py-2 px-5 rounded-full text-xs font-bold shadow-xs cursor-pointer"
                      style={
                        {
                          '--c-base': '#10B981',
                          '--c-light': '#6EE7B7',
                          '--c-dark': '#047857',
                        } as React.CSSProperties
                      }
                    >
                      <span>Create Quotation with Attached Services</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─── LEAD REMARKS MODAL (Exact match with Old CRM Screenshot) ─── */}
      {remarksModalLead && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setRemarksModalLead(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-xl w-full overflow-hidden shadow-2xl border border-slate-200 animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header: Deep Red matching screenshot */}
            <div className="bg-[#B91C1C] text-white p-3.5 sm:p-4 flex items-center justify-between">
              <h3 className="font-extrabold text-base tracking-wide text-white flex items-center gap-2">
                <span>Lead Remarks</span>
              </h3>
              <div className="flex items-center gap-1.5">
                {/* (i) Service Questions Button — only visible if service has questions */}
                {hasServiceQuestions && (
                  <button
                    onClick={() => setServiceQAModalOpen(!serviceQAModalOpen)}
                    className="bg-white/20 hover:bg-white/30 text-white font-bold text-xs px-2.5 py-1 rounded transition-colors shadow-2xs cursor-pointer flex items-center gap-1"
                    title="Service Question & Answers"
                  >
                    <span className="font-mono text-xs">(i)</span>
                  </button>
                )}

                {/* Lead Score Button */}
                <button
                  onClick={handleOpenLeadScoreModal}
                  className="btn-multicolor font-bold text-xs px-2.5 py-1 cursor-pointer flex items-center gap-1"
                  title="Click to calculate/update Lead Score %"
                >
                  <span>{remarksModalLead.leadScore || '--%'}</span>
                </button>

                {/* Quoted Price Button */}
                <button
                  onClick={handleOpenQuotedPriceModal}
                  className="bg-slate-700 hover:bg-slate-800 text-white font-bold text-xs px-2.5 py-1 rounded transition-colors shadow-2xs cursor-pointer flex items-center gap-1"
                  title="Click to enter/update Quoted Price"
                >
                  <span>
                    ₹{' '}
                    {remarksModalLead.quotedPrice &&
                    !Number.isNaN(Number(remarksModalLead.quotedPrice))
                      ? Number(remarksModalLead.quotedPrice).toLocaleString('en-IN')
                      : '--'}
                  </span>
                </button>

                {/* + Remark Button */}
                <button
                  onClick={() => {
                    const inputEl = document.getElementById('modalRemarkInput');
                    if (inputEl) inputEl.focus();
                  }}
                  className="bg-[#1D4ED8] hover:bg-blue-700 text-white font-bold text-xs px-3 py-1 rounded transition-colors shadow-2xs cursor-pointer flex items-center gap-1"
                >
                  <span>+ Remark</span>
                </button>

                <button
                  onClick={() => {
                    setRemarksModalLead(null);
                    setServiceQAModalOpen(false);
                  }}
                  className="w-7 h-7 rounded-full hover:bg-white/20 flex items-center justify-center text-white/80 hover:text-white transition-colors ml-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="bg-[#FAF9F6] p-4 sm:p-5 border-b border-[#EAE6DD] text-xs space-y-3">
              {/* Summary Row */}
              <div className="bg-white p-3 rounded-xl border border-[#EAE6DD] shadow-2xs space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    <span className="font-bold text-slate-900">Name: {remarksModalLead.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500 font-semibold">Location:</span>
                    <span className="font-bold text-slate-800">
                      {remarksModalLead.city || 'NA'}, {remarksModalLead.state || 'NA'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 font-mono text-slate-700 pt-0.5">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  <span>Contact: {remarksModalLead.contact}</span>
                </div>
              </div>

              {/* Service Questionnaire Section (Toggled by (i) button) */}
              {serviceQAModalOpen && (
                <div className="bg-amber-50/90 border border-amber-300 p-3.5 rounded-xl animate-fade-in space-y-2.5">
                  <div className="flex items-center justify-between border-b border-amber-200 pb-1.5">
                    <h4 className="font-bold text-amber-900 text-xs flex items-center gap-1.5">
                      <span>📋 Service Questionnaire ({remarksModalLead.service})</span>
                    </h4>
                    <button
                      onClick={() => setServiceQAModalOpen(false)}
                      className="text-amber-700 hover:text-amber-900 text-[11px] font-bold"
                    >
                      Close [X]
                    </button>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                        1. Proposed Entity / Company Name
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Acme Farmers Producer Co Ltd"
                        value={qaFormAnswers['proposed_name'] || ''}
                        onChange={(e) =>
                          setQaFormAnswers({ ...qaFormAnswers, proposed_name: e.target.value })
                        }
                        className="w-full text-xs bg-white border border-amber-300 rounded-lg px-2.5 py-1.5 text-slate-800"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                          2. No. of Directors / Members
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. 5 Directors"
                          value={qaFormAnswers['directors'] || ''}
                          onChange={(e) =>
                            setQaFormAnswers({ ...qaFormAnswers, directors: e.target.value })
                          }
                          className="w-full text-xs bg-white border border-amber-300 rounded-lg px-2.5 py-1.5 text-slate-800"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                          3. Approx Annual Turnover
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. ₹ 25 Lakhs"
                          value={qaFormAnswers['turnover'] || ''}
                          onChange={(e) =>
                            setQaFormAnswers({ ...qaFormAnswers, turnover: e.target.value })
                          }
                          className="w-full text-xs bg-white border border-amber-300 rounded-lg px-2.5 py-1.5 text-slate-800"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                        4. Special Client Requirements
                      </label>
                      <input
                        type="text"
                        placeholder="Enter specific requirement or notes"
                        value={qaFormAnswers['special_req'] || ''}
                        onChange={(e) =>
                          setQaFormAnswers({ ...qaFormAnswers, special_req: e.target.value })
                        }
                        className="w-full text-xs bg-white border border-amber-300 rounded-lg px-2.5 py-1.5 text-slate-800"
                      />
                    </div>
                    <button
                      onClick={() => {
                        alert('Service Question Answers saved successfully!');
                        setServiceQAModalOpen(false);
                      }}
                      className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs px-3 py-1.5 rounded-lg shadow-2xs"
                    >
                      Save Questionnaire
                    </button>
                  </div>
                </div>
              )}

              {/* In-Modal Remark Entry */}
              <div className="space-y-2">
                <textarea
                  id="modalRemarkInput"
                  rows={2}
                  value={inModalRemark}
                  onChange={(e) => setInModalRemark(e.target.value)}
                  placeholder="Enter remark..."
                  className="w-full text-xs bg-white border border-[#EAE6DD] rounded-xl p-3 text-slate-800 focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20 shadow-2xs"
                />
                <div className="flex justify-start">
                  <button
                    onClick={handleSaveInModalRemark}
                    className="btn-multicolor font-bold text-xs px-5 py-2 cursor-pointer"
                  >
                    Save Remark
                  </button>
                </div>
              </div>

              {/* Combined History: Call Notes & Followup Remarks */}
              <div className="space-y-3">
                {/* Call Notes History List */}
                <div className="bg-white border border-[#EAE6DD] rounded-xl overflow-hidden shadow-2xs">
                  <div className="bg-[#FAF9F5] p-2.5 grid grid-cols-12 text-[11px] font-bold text-slate-700 uppercase tracking-wider border-b border-[#EAE6DD]">
                    <div className="col-span-6 flex items-center gap-1.5">
                      <span>📞 Call Notes History</span>
                      <span className="text-[10px] bg-blue-100 text-[#0284c7] font-bold px-1.5 py-0.2 rounded-full">
                        {remarksModalLead.remarks?.length || 0}
                      </span>
                    </div>
                    <div className="col-span-4">Call Date</div>
                    <div className="col-span-2 text-right">Source</div>
                  </div>
                  <div className="max-h-44 overflow-y-auto divide-y divide-slate-100">
                    {remarksModalLead.remarks && remarksModalLead.remarks.length > 0 ? (
                      remarksModalLead.remarks.map((r, i) => (
                        <div
                          key={i}
                          className="p-2.5 grid grid-cols-12 items-start hover:bg-slate-50/70 transition-colors"
                        >
                          <div className="col-span-6 pr-2">
                            <p className="font-bold text-[#0284c7]">{r.staff}</p>
                            <p className="text-slate-700 mt-0.5 leading-relaxed text-xs">
                              {r.note}
                            </p>
                          </div>
                          <div className="col-span-4 text-slate-500 font-mono text-[11px] pt-0.5">
                            {r.date}
                          </div>
                          <div className="col-span-2 text-right pt-0.5">
                            <span className="text-[10px] font-bold text-slate-400 lowercase">
                              {r.source}
                            </span>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="p-4 text-center text-slate-400 text-xs">
                        No call remarks recorded yet for this lead.
                      </div>
                    )}
                  </div>
                </div>

                {/* Followup Remarks History List */}
                <div className="bg-white border border-amber-200 rounded-xl overflow-hidden shadow-2xs">
                  <div className="bg-amber-50/80 p-2.5 flex items-center justify-between text-[11px] font-bold text-amber-900 uppercase tracking-wider border-b border-amber-200">
                    <div className="flex items-center gap-1.5">
                      <span>📅 Followup Remarks History</span>
                      <span className="text-[10px] bg-amber-200 text-amber-900 font-bold px-1.5 py-0.2 rounded-full">
                        {remarksModalLead.followupRemarks?.length || 0}
                      </span>
                    </div>
                    <span className="text-[10px] text-amber-700 font-normal lowercase">
                      scheduled followups
                    </span>
                  </div>
                  <div className="max-h-40 overflow-y-auto divide-y divide-amber-100/60">
                    {remarksModalLead.followupRemarks &&
                    remarksModalLead.followupRemarks.length > 0 ? (
                      remarksModalLead.followupRemarks.map((f, i) => (
                        <div
                          key={i}
                          className="p-2.5 grid grid-cols-12 items-start hover:bg-amber-50/40 transition-colors"
                        >
                          <div className="col-span-8 pr-2">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-amber-900 text-xs">{f.staff}</span>
                              <span className="text-[9px] bg-amber-100 text-amber-800 font-bold px-1.5 py-0.2 rounded">
                                Followup
                              </span>
                            </div>
                            <p className="text-slate-700 mt-0.5 text-xs leading-relaxed">
                              {f.remark}
                            </p>
                          </div>
                          <div className="col-span-4 text-right text-slate-500 font-mono text-[11px] pt-0.5">
                            {f.date}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="p-4 text-center text-slate-400 text-xs">
                        No followup remarks recorded yet for this lead.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── ADD LEAD MODAL ─── */}
      {addLeadModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setServiceQAModalOpen(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-[#EAE6DD] animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Signature Top Multicolor Strip */}
            <div className="h-1 bg-multicolor" />

            <div className="p-4 sm:p-5 bg-white border-b border-[#EAE6DD] flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-sm text-[#1B365D]">Add New Lead</h3>
                <p className="text-[11px] text-slate-500">Create new customer prospect entry</p>
              </div>
              <button
                onClick={() => setAddLeadModalOpen(false)}
                className="w-7 h-7 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-700 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateLead} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Customer Name *
                </label>
                <input
                  type="text"
                  required
                  value={newLeadName}
                  onChange={(e) => setNewLeadName(e.target.value)}
                  placeholder="Enter customer or entity name"
                  className="w-full text-xs bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl px-3 py-2 text-slate-800 focus:bg-white focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20 transition-all"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Mobile Contact *
                </label>
                <input
                  type="tel"
                  required
                  value={newLeadContact}
                  onChange={(e) => setNewLeadContact(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="w-full text-xs bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl px-3 py-2 text-slate-800 font-mono focus:bg-white focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20 transition-all"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  value={newLeadEmail}
                  onChange={(e) => setNewLeadEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full text-xs bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl px-3 py-2 text-slate-800 focus:bg-white focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20 transition-all"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Target Lead List / Sub-brand *
                </label>
                <select
                  value={newLeadTargetBrand}
                  onChange={(e) => {
                    setNewLeadTargetBrand(e.target.value);
                    setNewLeadService('');
                  }}
                  className="w-full text-xs bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl px-3 py-2 text-slate-800 font-semibold focus:bg-white focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20 transition-all"
                >
                  <option value="etaxwala">Main leads</option>
                  <option value="udyamikisan">Udyami Kisan Leads</option>
                  <option value="sahakar">Sahakar Samriddhi Leads</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Required Service *
                </label>
                <select
                  value={newLeadService}
                  onChange={(e) => setNewLeadService(e.target.value)}
                  className="w-full text-xs bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl px-3 py-2 text-slate-800 font-semibold focus:bg-white focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20 transition-all"
                >
                  {availableServices.length > 0 ? (
                    availableServices.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name}
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="Business Registration Advisory">
                        Business Registration Advisory
                      </option>
                      <option value="Farmer Producer Company Registration">
                        Farmer Producer Company Registration
                      </option>
                      <option value="Credit Cooperative Society (State Level)">
                        Credit Cooperative Society (State Level)
                      </option>
                    </>
                  )}
                </select>
              </div>
              {isManager && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Assign To (Employee)
                  </label>
                  <select
                    value={newLeadAssignTo}
                    onChange={(e) => setNewLeadAssignTo(e.target.value)}
                    className="w-full text-xs bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl px-3 py-2 text-slate-800 font-semibold focus:bg-white focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20 transition-all"
                  >
                    <option value="">Not Assigned</option>
                    {salesEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    State
                  </label>
                  <input
                    type="text"
                    value={newLeadState}
                    onChange={(e) => setNewLeadState(e.target.value)}
                    className="w-full text-xs bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl px-3 py-2 text-slate-800 focus:bg-white focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20 transition-all"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    City
                  </label>
                  <input
                    type="text"
                    value={newLeadCity}
                    onChange={(e) => setNewLeadCity(e.target.value)}
                    placeholder="City name"
                    className="w-full text-xs bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl px-3 py-2 text-slate-800 focus:bg-white focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20 transition-all"
                  />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#EAE6DD]">
                <button
                  type="button"
                  onClick={() => setAddLeadModalOpen(false)}
                  className="btn btn-outline btn-sm rounded-xl text-xs font-bold btn-multicolor"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-multicolor py-2 px-5 shadow-xs">
                  <span className="text-xs font-bold">Save Lead</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── CUSTOM WIZARD MODAL 1: LEAD SCORE ─── */}
      {leadScoreModalOpen && (remarksModalLead || detailsModalLead) && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLeadScoreModalOpen(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-sm w-full overflow-hidden shadow-2xl border border-[#EAE6DD] animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-1 bg-multicolor" />
            <div className="p-4 bg-white border-b border-[#EAE6DD] flex items-center justify-between">
              <h3 className="font-extrabold text-sm text-[#1B365D]">
                Calculate & Update Lead Score
              </h3>
              <button
                onClick={() => setLeadScoreModalOpen(false)}
                className="w-6 h-6 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Lead Probability Score (%)
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={scoreInputValue}
                    onChange={(e) => setScoreInputValue(e.target.value)}
                    className="flex-1 accent-[#7C3AED] cursor-pointer"
                  />
                  <div className="w-14 text-center font-bold text-sm bg-purple-50 text-[#7C3AED] border border-purple-200 py-1 rounded-xl font-mono">
                    {scoreInputValue}%
                  </div>
                </div>
              </div>

              {/* Presets */}
              <div className="flex gap-1.5 justify-between">
                {['25', '50', '75', '90', '100'].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setScoreInputValue(p)}
                    className={`px-2 py-1 text-[11px] rounded-lg font-bold transition-all ${
                      scoreInputValue === p
                        ? 'bg-[#7C3AED] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {p}%
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EAE6DD]">
                <button
                  type="button"
                  onClick={() => setLeadScoreModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveLeadScoreModal}
                  className="btn-multicolor px-4 py-1.5 rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                >
                  <span>Update Score</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── CUSTOM WIZARD MODAL 2: QUOTED PRICE ─── */}
      {quotedPriceModalOpen && (remarksModalLead || detailsModalLead) && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setQuotedPriceModalOpen(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-sm w-full overflow-hidden shadow-2xl border border-[#EAE6DD] animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-1 bg-multicolor" />
            <div className="p-4 bg-white border-b border-[#EAE6DD] flex items-center justify-between">
              <h3 className="font-extrabold text-sm text-[#1B365D]">Enter Quoted Price</h3>
              <button
                onClick={() => setQuotedPriceModalOpen(false)}
                className="w-6 h-6 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Service Proposal Amount (₹)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 font-bold text-slate-400 text-xs">
                    ₹
                  </span>
                  <input
                    type="number"
                    placeholder="e.g. 15000"
                    value={priceInputValue}
                    onChange={(e) => setPriceInputValue(e.target.value)}
                    className="w-full text-xs font-bold bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl pl-7 pr-3 py-2 text-slate-900 focus:bg-white focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20 transition-all font-mono"
                  />
                </div>
              </div>

              {/* Price Presets */}
              <div className="grid grid-cols-4 gap-1.5">
                {['4999', '14999', '24999', '49999'].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setPriceInputValue(val)}
                    className={`px-1.5 py-1 text-[10px] rounded-lg font-bold transition-all text-center ${
                      priceInputValue === val
                        ? 'bg-[#10B981] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    ₹{Number(val).toLocaleString('en-IN')}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EAE6DD]">
                <button
                  type="button"
                  onClick={() => setQuotedPriceModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveQuotedPriceModal}
                  className="btn-multicolor px-4 py-1.5 rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                  style={
                    {
                      '--c-base': '#10B981',
                      '--c-light': '#6EE7B7',
                      '--c-dark': '#047857',
                    } as React.CSSProperties
                  }
                >
                  <span>Save Quoted Price</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Lead → Customer Modal (Add New Customer with lead pre-fill) */}
      {convertModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setConvertModalOpen(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-4xl w-full shadow-2xl border border-[#EAE6DD] animate-scale-in max-h-[95vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-1 bg-multicolor" />
            <div className="p-4 bg-white border-b border-[#EAE6DD] flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-sm text-[#1B365D]">Add New Customer</h3>
                <p className="text-[10px] text-slate-400">
                  <strong>Note:</strong> If you don't have any details please mention NA
                </p>
              </div>
              <button
                onClick={() => setConvertModalOpen(false)}
                className="w-6 h-6 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <form
              onSubmit={handleConvertSubmit}
              className="p-6 space-y-4 text-xs overflow-y-auto flex-1 min-h-0"
            >
              {/* Row 1: Name, Company/Shop Name, Email */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Name
                  </label>
                  <input
                    type="text"
                    required
                    value={convName}
                    onChange={(e) => setConvName(e.target.value)}
                    className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3 py-2 text-slate-800 font-semibold focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Company/Shop Name
                  </label>
                  <input
                    type="text"
                    value={convBusiness}
                    onChange={(e) => setConvBusiness(e.target.value)}
                    className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3 py-2 text-slate-800 font-semibold focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={convEmail}
                    onChange={(e) => setConvEmail(e.target.value)}
                    className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3 py-2 text-slate-800 font-semibold focus:outline-none"
                  />
                </div>
              </div>

              {/* Row 2: Mobile No, State, City */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Mobile No
                  </label>
                  <input
                    type="text"
                    required
                    value={convMobile}
                    onChange={(e) => setConvMobile(e.target.value)}
                    className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3 py-2 text-slate-800 font-semibold focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    State
                  </label>
                  <input
                    type="text"
                    value={convState}
                    onChange={(e) => setConvState(e.target.value)}
                    className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3 py-2 text-slate-800 font-semibold focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    City
                  </label>
                  <input
                    type="text"
                    value={convCity}
                    onChange={(e) => setConvCity(e.target.value)}
                    className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3 py-2 text-slate-800 font-semibold focus:outline-none"
                  />
                </div>
              </div>

              {/* Row 3: Custom Package toggle */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Custom Package
                  </label>
                  <select
                    value={isCustomPkg}
                    onChange={(e) => setIsCustomPkg(e.target.value)}
                    className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3 py-2 text-slate-800 font-semibold focus:outline-none"
                  >
                    <option value="0">No</option>
                    <option value="1">Yes</option>
                  </select>
                </div>
              </div>

              {/* Category/Service for Custom Package = No */}
              {isCustomPkg === '0' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Category
                    </label>
                    <select
                      value={selectedCategoryId}
                      onChange={(e) => {
                        setSelectedCategoryId(e.target.value);
                        setSelectedCpId(0);
                        setSelectedServiceName('');
                      }}
                      className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3 py-2 text-slate-800 font-semibold focus:outline-none"
                    >
                      <option value="">Select Category</option>
                      {dbCategories.map((cat) => (
                        <option key={cat.category_id} value={cat.category_id}>
                          {cat.category_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="relative" ref={serviceDropdownRef}>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Service
                    </label>
                    <div
                      onClick={() => setIsServiceDropdownOpen(!isServiceDropdownOpen)}
                      className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3 py-2 text-slate-800 font-semibold cursor-pointer flex items-center justify-between min-h-[38px]"
                    >
                      {selectedServiceName ? (
                        <span className="text-xs">{String(selectedServiceName || '')}</span>
                      ) : (
                        <span className="text-slate-400 text-xs">
                          {selectedCategoryId ? 'Select Service' : 'Select category first...'}
                        </span>
                      )}
                      <svg
                        className="w-4 h-4 text-slate-400 ml-1 flex-shrink-0"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M19 9l-7 7-7-7"
                        />
                      </svg>
                    </div>
                    {isServiceDropdownOpen && dbServicesByCategory.length > 0 && (
                      <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-300 rounded-xl shadow-xl z-[200] max-h-56 overflow-y-auto p-1">
                        <div className="p-2 border-b border-slate-200">
                          <input
                            type="text"
                            placeholder="Search services..."
                            value={serviceSearchTerm}
                            onChange={(e) => setServiceSearchTerm(e.target.value)}
                            className="w-full px-2 py-1 text-xs border border-slate-300 rounded-lg focus:outline-none"
                            onClick={(e) => e.stopPropagation()}
                          />
                        </div>
                        {dbServicesByCategory
                          .filter((s) =>
                            String(s.service_name || '')
                              .toLowerCase()
                              .includes(serviceSearchTerm.toLowerCase())
                          )
                          .map((s) => (
                            <div
                              key={s.cp_id || s.service_id}
                              onClick={() => {
                                setSelectedCpId(s.cp_id || s.service_id);
                                setSelectedServiceName(String(s.service_name || ''));
                                setIsServiceDropdownOpen(false);
                                setServiceSearchTerm('');
                              }}
                              className={`p-2 rounded-lg text-xs cursor-pointer font-medium ${
                                selectedCpId === (s.cp_id || s.service_id)
                                  ? 'bg-sky-100 text-sky-900 font-bold'
                                  : 'hover:bg-slate-50 text-slate-700'
                              }`}
                            >
                              <span className="flex items-center">
                                {String(s.service_name || '')}
                                {cpTypeBadge(s.cp_type)}
                              </span>
                              {s.service_price && (
                                <span className="text-[10px] text-slate-500 ml-2">
                                  ₹{Number(s.service_price || 0)}
                                </span>
                              )}
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Total Amount
                    </label>
                    <input
                      type="number"
                      readOnly
                      value={basePriceTotal}
                      className="w-full bg-[#E2E8F0] border border-[#CBD5E1] rounded-xl px-3 py-2 text-slate-900 font-bold"
                    />
                  </div>
                </div>
              )}

              {/* Custom Package fields */}
              {isCustomPkg === '1' ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Package Name
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. pvt ltd"
                      value={customPkgName}
                      onChange={(e) => setCustomPkgName(e.target.value)}
                      className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3 py-2 text-slate-900 font-medium focus:outline-none"
                    />
                  </div>
                  <div className="relative" ref={customDropdownRef}>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Select Custom Services
                    </label>
                    <div
                      onClick={() => setIsCustomDropdownOpen(!isCustomDropdownOpen)}
                      className="w-full min-h-[38px] bg-white border border-[#CBD5E1] rounded-xl px-2 py-1.5 flex flex-wrap gap-1 items-center cursor-pointer"
                    >
                      {selectedCustomServiceIds.length === 0 && (
                        <span className="text-[10px] text-slate-400">
                          Click to select services...
                        </span>
                      )}
                      {selectedCustomServiceIds.map((id) => {
                        const serv = allDbServices.find((s) => s.service_id === id);
                        return serv ? (
                          <span
                            key={id}
                            className="bg-slate-100 hover:bg-slate-200 text-slate-800 text-[10px] font-semibold px-2 py-0.5 rounded border border-slate-300 flex items-center gap-1"
                          >
                            <span
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleCustomService(id);
                              }}
                            >
                              ×
                            </span>
                            {String(serv.service_name || '')}
                          </span>
                        ) : null;
                      })}
                    </div>
                    {isCustomDropdownOpen && (
                      <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-300 rounded-xl shadow-xl z-50 max-h-48 overflow-y-auto p-1">
                        <div className="p-2 border-b border-slate-200">
                          <input
                            type="text"
                            placeholder="Search services..."
                            value={customServiceSearchTerm}
                            onChange={(e) => setCustomServiceSearchTerm(e.target.value)}
                            className="w-full px-2 py-1 text-xs border border-slate-300 rounded-lg focus:outline-none"
                            onClick={(e) => e.stopPropagation()}
                          />
                        </div>
                        {allDbServices
                          .filter((s) =>
                            String(s.service_name || '')
                              .toLowerCase()
                              .includes(customServiceSearchTerm.toLowerCase())
                          )
                          .map((s) => (
                            <div
                              key={s.service_id}
                              onClick={() => toggleCustomService(s.service_id)}
                              className={`p-2 rounded-lg text-xs cursor-pointer font-medium flex items-center justify-between ${
                                selectedCustomServiceIds.includes(s.service_id)
                                  ? 'bg-sky-100 text-sky-900 font-bold'
                                  : 'hover:bg-slate-50 text-slate-700'
                              }`}
                            >
                              <span>{String(s.service_name || '')}</span>
                              <span className="text-[10px] text-slate-500">
                                ₹{Number(s.service_price || 0)}
                              </span>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Total Amount
                    </label>
                    <input
                      type="number"
                      readOnly
                      value={basePriceTotal}
                      className="w-full bg-[#E2E8F0] border border-[#CBD5E1] rounded-xl px-3 py-2 text-slate-900 font-bold"
                    />
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-[11px] text-slate-600">
                  Select <strong>Custom Package = Yes</strong> to choose services manually
                </div>
              )}

              {/* Row 4: Apply Coupon, Discount, Payment Mode */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Apply Coupon
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="enter coupon code if any"
                      value={couponCode}
                      onChange={(e) => {
                        const val = e.target.value.toUpperCase();
                        setCouponCode(val);
                        if (!val.trim()) {
                          setDiscountAmount(0);
                          setCouponMessage(null);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleApplyCoupon();
                        }
                      }}
                      className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3 py-2 text-slate-800 uppercase focus:outline-none text-xs font-semibold"
                    />
                    <button
                      type="button"
                      onClick={() => handleApplyCoupon()}
                      disabled={isValidatingCoupon}
                      className="bg-[#003A66] hover:bg-[#002B4D] text-white text-xs font-bold px-3 py-2 rounded-xl transition-colors shrink-0 disabled:opacity-50 cursor-pointer"
                    >
                      {isValidatingCoupon ? 'Checking...' : 'Apply'}
                    </button>
                  </div>
                  {couponMessage && (
                    <div
                      className={`text-[11px] font-semibold mt-1.5 ${
                        couponMessage.type === 'success' ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {couponMessage.text}
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Discount Amount
                  </label>
                  <input
                    type="number"
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(Number(e.target.value) || 0)}
                    className="w-full bg-[#E2E8F0] border border-[#CBD5E1] rounded-xl px-3 py-2 text-slate-900 font-bold"
                  />
                  {discountAmount > 0 && (
                    <span className="text-[10px] text-emerald-600 font-semibold mt-1 block">
                      Final Payable: ₹{finalTotalAmount.toLocaleString('en-IN')}
                    </span>
                  )}
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Payment Mode
                  </label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value)}
                    className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3 py-2 text-slate-800 font-semibold focus:outline-none"
                  >
                    <option value="1">No EMI</option>
                    <option value="2">2 EMI</option>
                    <option value="3">3 EMI</option>
                  </select>
                </div>
              </div>

              {/* Row 5: Paid Amount, 1st EMI, 1st Due Date */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Paid Amount
                  </label>
                  <input
                    type="number"
                    required
                    value={paidAmount}
                    onChange={(e) => setPaidAmount(Number(e.target.value) || 0)}
                    className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3 py-2 text-slate-900 font-bold focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    1st EMI
                  </label>
                  <input
                    type="number"
                    readOnly
                    value={emi1Amount}
                    className="w-full bg-[#E2E8F0] border border-[#CBD5E1] rounded-xl px-3 py-2 text-slate-900 font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    1st Due Date
                  </label>
                  <input
                    type="date"
                    value={dueDate1}
                    onChange={(e) => setDueDate1(e.target.value)}
                    className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3 py-2 text-slate-900 font-medium focus:outline-none"
                  />
                </div>
              </div>

              {/* 2nd EMI row if 3 EMI */}
              {paymentMode === '3' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-sky-50/50 p-3 rounded-xl border border-sky-100">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      2nd EMI
                    </label>
                    <input
                      type="number"
                      readOnly
                      value={emi2Amount}
                      className="w-full bg-[#E2E8F0] border border-[#CBD5E1] rounded-xl px-3 py-2 text-slate-900 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      2nd Due Date
                    </label>
                    <input
                      type="date"
                      value={dueDate2}
                      onChange={(e) => setDueDate2(e.target.value)}
                      className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3 py-2 text-slate-900 font-medium focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* Row 6: Comment & Screenshot */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Comment Box
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Comment..."
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    className="w-full bg-white border border-[#CBD5E1] rounded-xl p-3 text-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Payment Screenshot
                  </label>
                  <div className="bg-white border border-[#CBD5E1] rounded-xl p-2">
                    <input type="file" className="text-xs text-slate-600 w-full" />
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={convSubmitting}
                  className="btn-multicolor font-bold py-2.5 px-8 text-xs cursor-pointer disabled:opacity-50"
                >
                  {convSubmitting ? 'Adding...' : 'Add'}
                </button>
                <button
                  type="button"
                  onClick={() => setConvertModalOpen(false)}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2.5 px-6 rounded-xl transition-colors text-xs cursor-pointer border border-slate-200"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Move a lead to the Recycle Bin (Super Admin / Admin can restore it) */}
      <CrmModal
        isOpen={!!deleteLead}
        onClose={() => !deleteBusy && setDeleteLead(null)}
        title="Move lead to Recycle Bin?"
        description={deleteLead ? `${deleteLead.name} (#${deleteLead.id})` : undefined}
        size="sm"
        icon={<Trash2 className="w-4 h-4" />}
      >
        <div className="space-y-3 text-xs">
          <p className="text-slate-600">
            The lead is hidden from all lists. Its call history stays. A Super Admin or Admin can
            restore it from the Recycle Bin.
          </p>
          <label className="block">
            <span className="block text-[11px] font-bold text-slate-600 mb-1">
              Reason (optional)
            </span>
            <input
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              maxLength={255}
              placeholder="e.g. duplicate enquiry"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </label>
          {deleteError && <p className="text-rose-600 font-semibold">{deleteError}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <button
              className="btn-outline btn-sm"
              disabled={deleteBusy}
              onClick={() => setDeleteLead(null)}
            >
              Cancel
            </button>
            <button
              className="btn-danger btn-sm inline-flex items-center gap-1.5"
              disabled={deleteBusy}
              onClick={async () => {
                if (!deleteLead) return;
                setDeleteBusy(true);
                setDeleteError('');
                try {
                  const qs = new URLSearchParams({ book: selectedSource || 'etax' });
                  if (deleteReason.trim()) qs.set('reason', deleteReason.trim());
                  const res = await fetch(`${API_BASE}/v1/crm/leads/${deleteLead.id}?${qs}`, {
                    method: 'DELETE',
                  });
                  const d = await res.json().catch(() => ({}));
                  if (!res.ok || d.success === false) {
                    setDeleteError(d.error || d.message || 'Could not move the lead.');
                    return;
                  }
                  setDeleteLead(null);
                  setRefetchTrigger((prev) => prev + 1);
                } catch {
                  setDeleteError('Cannot reach the server. Please try again.');
                } finally {
                  setDeleteBusy(false);
                }
              }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              {deleteBusy ? 'Moving…' : 'Move to Recycle Bin'}
            </button>
          </div>
        </div>
      </CrmModal>

      {/* Facebook Questions & Answers Modal (old facebookQuestionsModal) */}
      {fbQuestionsOpen && (
        <div
          className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setFbQuestionsOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-5 py-3.5 flex items-center justify-between"
              style={{ backgroundColor: 'rgb(164, 0, 50)' }}
            >
              <h3 className="text-sm font-bold text-white">Facebook Questions &amp; Answers</h3>
              <button
                onClick={() => setFbQuestionsOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-white/20 flex items-center justify-center text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 max-h-[60vh] overflow-y-auto">
              {fbQuestionsLoading ? (
                <p className="text-xs text-slate-400 text-center py-6">Loading Questions...</p>
              ) : fbQuestions.length === 0 ? (
                <div className="text-xs text-slate-500 bg-sky-50 border border-sky-200 rounded-xl px-4 py-3">
                  No Facebook questions found for this lead.
                </div>
              ) : (
                fbQuestions.map((q, i) => (
                  <div
                    key={q.id || i}
                    className="mb-3 bg-white border border-slate-200 rounded-xl shadow-sm p-4"
                  >
                    <div className="text-sm text-slate-800 leading-relaxed mb-2">
                      <strong>Q{i + 1}.</strong> {q.question}
                    </div>
                    <div className="bg-slate-50 border-l-4 border-[#A40032] rounded-r-lg px-3 py-2 text-xs text-slate-700">
                      <strong>Answer:</strong> {q.answer || 'NA'}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
