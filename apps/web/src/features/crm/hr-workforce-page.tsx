import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Users,
  Search,
  UserCheck,
  PhoneCall,
  Shield,
  Building,
  CheckCircle2,
  Briefcase,
  UserPlus,
  X,
  Eye,
  EyeOff,
  RotateCcw,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  MoreVertical,
} from 'lucide-react';
import { useAuthStore } from '@/store/auth-store';
import { RoleType } from '@etaxwala/types';
import {
  PERMISSIONS_CATALOG,
  ROLE_DEFAULT_PERMISSIONS,
  ROLE_NAME_DEFAULT_PERMISSIONS,
  ALL_PERMISSIONS,
} from './permissions';
import { API_BASE_URL } from '@/lib/api-base';
import { canSeeLastLoginColumn, fmtIST } from './access/access-api';
import { ListExportToolbar } from './export/list-export-toolbar';
import type { ExportColumn } from './export/list-export';

const API_BASE = API_BASE_URL;

const ROLES = [
  { id: 1, name: 'Super Admin', color: '#003A66', group: 'Executive', deptKey: 'hr' },
  { id: 2, name: 'Admin', color: '#004d87', group: 'Executive', deptKey: 'hr' },
  {
    id: 3,
    name: 'Operations Manager',
    color: '#7C3AED',
    group: 'Operations',
    deptKey: 'operations',
  },
  { id: 4, name: 'Sales Manager', color: '#059669', group: 'Sales', deptKey: 'sales' },
  { id: 5, name: 'Marketing Manager', color: '#DB2777', group: 'Marketing', deptKey: 'hr' },
  { id: 6, name: 'Franchise Manager', color: '#0891B2', group: 'Partners', deptKey: 'franchise' },
  { id: 7, name: 'Sales Employee', color: '#10B981', group: 'Sales', deptKey: 'sales' },
  {
    id: 8,
    name: 'Operations Employee',
    color: '#8B5CF6',
    group: 'Operations',
    deptKey: 'operations',
  },
  { id: 9, name: 'Marketing Employee', color: '#E11D48', group: 'Marketing', deptKey: 'hr' },
  { id: 10, name: 'Franchise Partner', color: '#0E7490', group: 'Partners', deptKey: 'franchise' },
  { id: 11, name: 'Consultation', color: '#D97706', group: 'Experts', deptKey: 'ca' },
  {
    id: 12,
    name: 'Operations Asst.',
    color: '#DC2626',
    group: 'Operations',
    deptKey: 'operations',
  },
  { id: 13, name: 'Sales Assistant', color: '#047857', group: 'Sales', deptKey: 'sales' },
  { id: 14, name: 'HR', color: '#4F46E5', group: 'Administration', deptKey: 'hr' },
  { id: 15, name: 'Website Manager', color: '#16A34A', group: 'Administration', deptKey: 'hr' },
];

// Which role IDs a given activeRole can CREATE (assign) in Add Employee modal
const ALLOWED_CREATE_ROLES: Partial<Record<RoleType, number[]>> = {
  [RoleType.SUPER_ADMIN]: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], // all
  [RoleType.ADMIN]: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], // all
  [RoleType.SALES_MANAGER]: [7, 13], // Sales EmployeSales Assistant
  [RoleType.OPERATIONS_MANAGER]: [8, 12], // Operations EmployeOperations Asst.
  [RoleType.FRANCHISE_MANAGER]: [10], // Franchise Partner
  [RoleType.MARKETING_MANAGER]: [9], // Marketing Employee
};

// Which departments a given role can see in Manage Employees
// Super Admin / Admin see everything (handled by isSuperAdmin check)
const ROLE_VISIBILITY: Partial<Record<RoleType, string[]>> = {
  [RoleType.SUPER_ADMIN]: null as any,
  [RoleType.ADMIN]: null as any,
  [RoleType.SALES_MANAGER]: ['sales'],
  [RoleType.SALES_EMPLOYEE]: ['sales'],
  [RoleType.SALES_ASSISTANT]: ['sales'],
  [RoleType.OPERATIONS_MANAGER]: ['operations'],
  [RoleType.OPERATIONS_EMPLOYEE]: ['operations'],
  [RoleType.OPERATIONS_ASSISTANT]: ['operations'],
  [RoleType.FRANCHISE_MANAGER]: ['franchise'],
  [RoleType.FRANCHISE_EMPLOYEE]: ['franchise'],
  [RoleType.MARKETING_MANAGER]: ['hr'],
  [RoleType.MARKETING_EMPLOYEE]: ['hr'],
  [RoleType.CONSULTATION]: ['ca'],
  [RoleType.HR]: null as any,
  [RoleType.WEBSITE_MANAGER]: ['hr'],
  [RoleType.STAFF]: ['support', 'sales', 'operations'],
};

// Map role_id directly to dept key (most reliable approach)
const ROLE_ID_TO_DEPT: Record<number, string> = {
  1: 'hr', // Super Admin
  2: 'hr', // Admin
  3: 'operations', // Operations Manager
  4: 'sales', // Sales Manager
  5: 'hr', // Marketing Manager
  6: 'franchise', // Franchise Manager
  7: 'sales', // Sales Employee
  8: 'operations', // Operations Employee
  9: 'hr', // Marketing Employee
  10: 'franchise', // Franchise Partner
  11: 'ca', // Consultation
  12: 'operations', // Operations Assistant
  13: 'sales', // Sales Assistant
  14: 'hr', // HR
  15: 'hr', // Website Manager
  16: 'support', // Staff
};

const getDeptKey = (u: any, roleObj: any): string => {
  const rId = Number(u.role_id || u.roleId || roleObj?.id || 0);
  if (rId && ROLE_ID_TO_DEPT[rId]) {
    return ROLE_ID_TO_DEPT[rId];
  }
  const deptStr =
    `${u.department || ''} ${u.position || ''} ${u.role_name || ''} ${roleObj?.group || ''} ${roleObj?.name || ''}`.toLowerCase();
  if (deptStr.includes('sales') || deptStr.includes('telecall')) return 'sales';
  if (deptStr.includes('operation')) return 'operations';
  if (deptStr.includes('franchise')) return 'franchise';
  if (deptStr.includes('finance') || deptStr.includes('account')) return 'finance';
  if (
    deptStr.includes('ca') ||
    deptStr.includes('legal') ||
    deptStr.includes('tax') ||
    deptStr.includes('consult')
  )
    return 'ca';
  if (
    deptStr.includes('hr') ||
    deptStr.includes('admin') ||
    deptStr.includes('people') ||
    deptStr.includes('human')
  )
    return 'hr';
  if (deptStr.includes('support') || deptStr.includes('help')) return 'support';
  return roleObj?.deptKey || 'sales';
};


// Workforce role ids follow the RBAC catalogue (14 = HR, 15 = Website Manager).
// The shared numeric permission map stores Website Manager defaults under 16.
// Saved custom permissions are still kept when the edit form opens.
const workforceRoleDefaults = (roleId: number): string[] => {
  if (roleId === 15) return ROLE_NAME_DEFAULT_PERMISSIONS.WEBSITE_MANAGER || [];
  return ROLE_DEFAULT_PERMISSIONS[roleId] || [];
};

type StaffStatus = 'Online' | 'On Call' | 'In Review' | 'Offline' | 'Inactive';

interface StaffMember {
  id: number;
  name: string;
  role: string;
  roleId: number;
  dept: string;
  deptKey: string;
  contact: string;
  email: string;
  password?: string;
  status: StaffStatus;
  joiningDate: string;
  lastLoginAt?: string | null;
  permissions?: string[];
  isPartner?: boolean;
  partnerId?: number;
  userType?: number | null;
  source?: 'users' | 'staff_users';
  staffUserId?: number | null;
}

const baseEmployeeExportColumns: ExportColumn<StaffMember>[] = [
  { header: 'Name', value: (row) => row.name },
  { header: 'Role', value: (row) => row.role },
  { header: 'Email', value: (row) => row.email },
  { header: 'Mobile', value: (row) => row.contact, text: true },
  { header: 'Department', value: (row) => row.dept },
  { header: 'Status', value: (row) => row.status },
  { header: 'Joined', value: (row) => row.joiningDate },
];

// users.user_type -> rbac role id (for edit form role select)
const USER_TYPE_TO_RBAC: Record<number, number> = {
  1: 1,
  2: 2,
  3: 4,
  4: 3,
  5: 6,
  6: 7,
  7: 8,
  8: 10,
  9: 12,
  10: 11,
  11: 5,
  12: 14,
};

// users.user_type -> department bucket (matches ROLE_VISIBILITY dept keys)
const USER_TYPE_TO_DEPT: Record<number, string> = {
  1: 'hr',
  2: 'hr',
  3: 'sales',
  4: 'operations',
  5: 'franchise',
  6: 'sales',
  7: 'operations',
  8: 'franchise',
  9: 'operations',
  10: 'ca',
  11: 'hr',
  12: 'hr',
};

const DEPT_LABELS: Record<string, string> = {
  sales: 'Sales',
  operations: 'Operations',
  franchise: 'Partners',
  ca: 'CA / Legal',
  hr: 'HR & Admin',
  support: 'Support',
  finance: 'Finance',
};

// Role filters — keyed by users.user_type (sa/a/sm/om/fm/se/oe/fe/oa/consultation/mm)
const USER_TYPE_FILTERS = [
  { key: 'all', label: 'All Roles', icon: Users, color: '#003A66', bg: 'bg-blue-50' },
  {
    key: '1',
    label: 'Super Admin',
    short: 'SA',
    icon: UserCheck,
    color: '#003A66',
    bg: 'bg-blue-50',
  },
  { key: '2', label: 'Admin', short: 'A', icon: Users, color: '#004d87', bg: 'bg-sky-50' },
  {
    key: '3',
    label: 'Sales Manager',
    short: 'SM',
    icon: PhoneCall,
    color: '#059669',
    bg: 'bg-emerald-50',
  },
  {
    key: '4',
    label: 'Ops Manager',
    short: 'OM',
    icon: CheckCircle2,
    color: '#7C3AED',
    bg: 'bg-purple-50',
  },
  {
    key: '5',
    label: 'Franchise Mgr',
    short: 'FM',
    icon: Briefcase,
    color: '#0891B2',
    bg: 'bg-cyan-50',
  },
  {
    key: '6',
    label: 'Sales Employee',
    short: 'SE',
    icon: PhoneCall,
    color: '#10B981',
    bg: 'bg-emerald-50',
  },
  {
    key: '7',
    label: 'Ops Employee',
    short: 'OE',
    icon: CheckCircle2,
    color: '#8B5CF6',
    bg: 'bg-purple-50',
  },
  {
    key: '8',
    label: 'Franchise Partner',
    short: 'FE',
    icon: Briefcase,
    color: '#0E7490',
    bg: 'bg-cyan-50',
  },
  {
    key: '9',
    label: 'Ops Assistant',
    short: 'OA',
    icon: CheckCircle2,
    color: '#DC2626',
    bg: 'bg-red-50',
  },
  {
    key: '10',
    label: 'Consultation',
    short: 'CA',
    icon: Shield,
    color: '#D97706',
    bg: 'bg-amber-50',
  },
  {
    key: '11',
    label: 'Marketing Mgr',
    short: 'MM',
    icon: Building,
    color: '#DB2777',
    bg: 'bg-pink-50',
  },
  {
    key: '12',
    label: 'HR Manager',
    short: 'HR',
    icon: UserCheck,
    color: '#4F46E5',
    bg: 'bg-indigo-50',
  },
];

const STATUS_CONFIG: Record<StaffStatus, { cls: string; dot: string }> = {
  Online: {
    cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    dot: 'bg-emerald-500',
  },
  'On Call': { cls: 'bg-amber-50 text-amber-700 border border-amber-200', dot: 'bg-amber-500' },
  'In Review': { cls: 'bg-blue-50 text-blue-700 border border-blue-200', dot: 'bg-blue-500' },
  Offline: { cls: 'bg-red-50 text-red-700 border border-red-200', dot: 'bg-red-500' },
  Inactive: { cls: 'bg-slate-100 text-slate-500 border border-slate-300', dot: 'bg-slate-400' },
};

const PAGE_SIZE = 10;

export default function HrWorkforcePage() {
  const { staffToken, activeRole } = useAuthStore();
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  const [menuStaff, setMenuStaff] = useState<{
    staff: StaffMember;
    top: number;
    left: number;
    up: boolean;
  } | null>(null);

  const MENU_W = 176;
  const MENU_H = 130;
  const openRowMenu = (staff: StaffMember, e: React.MouseEvent) => {
    if (menuStaff?.staff.id === staff.id) {
      setMenuStaff(null);
      return;
    }
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const up = rect.bottom + MENU_H + 8 > window.innerHeight;
    setMenuStaff({
      staff,
      top: up ? rect.top - MENU_H - 4 : rect.bottom + 4,
      left: Math.max(8, Math.min(rect.right - MENU_W, window.innerWidth - MENU_W - 8)),
      up,
    });
  };

  // Close the row action menu on outside click / scroll / resize
  useEffect(() => {
    if (!menuStaff) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('[data-row-menu]') || t.closest('[data-row-menu-btn]')) return;
      setMenuStaff(null);
    };
    const onScroll = () => setMenuStaff(null);
    document.addEventListener('mousedown', onDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [menuStaff]);

  // Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [editingStaffId, setEditingStaffId] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: '',
    email: '',
    contact: '',
    password: '',
    role_id: 7,
    permissions: ROLE_DEFAULT_PERMISSIONS[7] || [],
  });

  // Role-based access — check all variants of Super Admin / Admin
  const activeRoleStr = String(activeRole || '').toLowerCase();
  const isSuperAdmin =
    activeRole === RoleType.SUPER_ADMIN ||
    activeRole === RoleType.ADMIN ||
    activeRoleStr.includes('admin') ||
    activeRoleStr.includes('super');
  const showLastLogin = canSeeLastLoginColumn(activeRole);
  const employeeExportColumns: ExportColumn<StaffMember>[] = showLastLogin
    ? [
        ...baseEmployeeExportColumns,
        { header: 'Last Login', value: (row) => fmtIST(row.lastLoginAt) },
        { header: 'Action', value: () => '' },
      ]
    : [...baseEmployeeExportColumns, { header: 'Action', value: () => '' }];
  // Get allowed departments from visibility map; null = no restriction
  const allowedDepts = isSuperAdmin ? null : (ROLE_VISIBILITY[activeRole] ?? null);

  // Which roles this user can assign in Add Employee modal
  const creatableRoleIds = ALLOWED_CREATE_ROLES[activeRole] ?? ROLES.map((r) => r.id);
  const creatableRoles = ROLES.filter((r) => creatableRoleIds.includes(r.id));
  // Default role_id for Add Employee form based on who's adding
  const defaultCreateRoleId = creatableRoleIds[0] ?? 7;

  const authHeaders = {
    'Content-Type': 'application/json',
    ...(staffToken && staffToken !== 'null' && staffToken !== 'undefined'
      ? { Authorization: `Bearer ${staffToken}` }
      : {}),
  };

  const openAddModal = () => {
    setEditingStaffId(null);
    setForm({
      name: '',
      email: '',
      contact: '',
      password: '',
      role_id: defaultCreateRoleId,
      permissions: workforceRoleDefaults(defaultCreateRoleId) || [],
    });
    setActionError(null);
    setShowAddModal(true);
  };

  const openEditModal = (staff: StaffMember) => {
    setEditingStaffId(staff.id);
    setForm({
      name: staff.name || '',
      email: staff.email || '',
      contact: staff.contact || '',
      // Never prefill a password — users-table rows have no password and
      // a fake default would overwrite the real password_hash on save
      password: staff.password || '',
      role_id: staff.roleId || defaultCreateRoleId,
      permissions:
        Array.isArray(staff.permissions) && staff.permissions.length > 0
          ? staff.permissions
          : workforceRoleDefaults(staff.roleId) || [],
    });
    setActionError(null);
    setShowAddModal(true);
  };

  const handleRoleChange = (roleId: number) =>
    setForm((p) => ({
      ...p,
      role_id: roleId,
      permissions: workforceRoleDefaults(roleId) || [],
    }));

  const togglePermission = (key: string) =>
    setForm((p) => {
      const updated = p.permissions.includes('*')
        ? ALL_PERMISSIONS.filter((x) => x !== key)
        : p.permissions.includes(key)
          ? p.permissions.filter((x) => x !== key)
          : [...p.permissions, key];
      return { ...p, permissions: updated };
    });

  const resetToRoleDefaults = () =>
    setForm((p) => ({ ...p, permissions: workforceRoleDefaults(p.role_id) || [] }));
  const selectAllPermissions = () => setForm((p) => ({ ...p, permissions: ['*'] }));

  // Auto-reset department filter whenever active role changes
  useEffect(() => {
    setDeptFilter('all');
    setPage(1);
  }, [activeRole]);

  // Fetch staff — users table is the source of truth (user_type = role code)
  useEffect(() => {
    setLoading(true);
    const loadStaff = async () => {
      const endpoints = [
        '/v1/crm/users-directory',
        `${API_BASE}/v1/crm/users-directory`,
        `${API_BASE_URL}/v1/crm/users-directory`,
      ];

      for (const url of endpoints) {
        try {
          const res = await fetch(url, { headers: authHeaders }).catch(() => null);
          if (res && res.ok) {
            const data = await res.json();
            const list = data?.data || data?.users;
            if (data?.success && Array.isArray(list) && list.length > 0) {
              const mapped: StaffMember[] = list.map((u: any) => {
                const ut =
                  u.user_type === null || u.user_type === undefined ? null : Number(u.user_type);
                const isPartner = ut === 8 && u.source === 'users';
                const staffRid =
                  u.staff_role_id === null || u.staff_role_id === undefined
                    ? null
                    : Number(u.staff_role_id);
                const assignedRid =
                  u.assigned_role_id === null || u.assigned_role_id === undefined
                    ? null
                    : Number(u.assigned_role_id);
                const rId = assignedRid ?? staffRid ?? USER_TYPE_TO_RBAC[ut ?? -1] ?? 7;
                const roleObj = ROLES.find((r) => r.id === rId);
                const deptKey =
                  assignedRid && ROLE_ID_TO_DEPT[assignedRid]
                    ? ROLE_ID_TO_DEPT[assignedRid]
                    : ut !== null
                      ? (USER_TYPE_TO_DEPT[ut] ?? 'support')
                      : ((staffRid ? ROLE_ID_TO_DEPT[staffRid] : undefined) ??
                        getDeptKey({ role_id: rId }, roleObj));
                const dateStr = String(u.created_at || '');

                let perms: string[] = [];
                if (typeof u.permissions === 'string') {
                  try {
                    perms = JSON.parse(u.permissions);
                  } catch {
                    perms = [];
                  }
                } else if (Array.isArray(u.permissions)) {
                  perms = u.permissions;
                }

                const active = u.is_active !== false;
                const online = u.is_online === true || Number(u.is_online) === 1;

                return {
                  // staff_users ids are offset so they never collide with users ids
                  id: u.source === 'staff_users' ? 2000000 + Number(u.id) : Number(u.id),
                  staffUserId: u.staff_user_id ? Number(u.staff_user_id) : null,
                  source: u.source === 'staff_users' ? 'staff_users' : 'users',
                  userType: ut,
                  isPartner,
                  partnerId: isPartner ? Number(u.id) : undefined,
                  name: u.name || u.email?.split('@')[0] || 'Staff User',
                  role: assignedRid
                    ? roleObj?.name || u.role_name || 'Staff Employee'
                    : u.role_name || roleObj?.name || 'Staff Employee',
                  roleId: rId,
                  dept: DEPT_LABELS[deptKey] || roleObj?.group || 'Sales',
                  deptKey,
                  contact: u.phone || '',
                  email: u.email || '',
                  password: u.password || undefined,
                  status: !active ? 'Inactive' : online ? 'Online' : 'On Call',
                  joiningDate: dateStr.includes('T') ? dateStr.split('T')[0] : dateStr || '—',
                  lastLoginAt: u.last_login_at ?? null,
                  permissions: perms,
                };
              });

              console.log(`[Workforce] Loaded ${mapped.length} employees from users-directory`);
              setStaffList(mapped);
              return; // Success!
            }
          }
        } catch (err) {
          console.warn(`[Workforce] Fetch failed for ${url}:`, err);
        }
      }

      console.warn('[Workforce] All API endpoints failed');
      setStaffList([]);
    };

    loadStaff().finally(() => setLoading(false));
  }, [reloadTick]);

  // Save employee (Handles both Add & Edit)
  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setActionError(null);
    const selectedRole = ROLES.find((r) => r.id === form.role_id);
    const roleName = selectedRole?.name || 'Staff Employee';

    try {
      const editingMember = editingStaffId ? staffList.find((s) => s.id === editingStaffId) : null;

      // Franchise partner edit → users table via franchise endpoint
      if (editingStaffId && editingMember?.isPartner) {
        const partnerDbId = editingMember.partnerId;
        if (!partnerDbId) {
          setActionError('Partner id missing — please refresh and try again');
          return;
        }
        const payload: any = {
          username: form.name,
          email: form.email,
          contact: form.contact,
        };
        if (form.password) payload.password = form.password;
        const res = await fetch(`${API_BASE}/v1/crm/franchise-manage-employee/${partnerDbId}`, {
          method: 'PUT',
          headers: authHeaders,
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success) {
          setActionError(data?.error || 'Failed to update franchise partner');
          return;
        }
        setStaffList((prev) =>
          prev.map((s) =>
            s.id === editingStaffId
              ? { ...s, name: form.name, email: form.email, contact: form.contact }
              : s
          )
        );
        setActionSuccess(`Franchise partner "${form.name}" updated successfully.`);
        setShowAddModal(false);
        return;
      }

      if (editingStaffId) {
        // UPDATE existing employee — directory endpoint handles both
        // users-table and staff_users rows and syncs the email-matched twin
        const targetSource = editingMember?.source === 'staff_users' ? 'staff_users' : 'users';
        const targetId =
          targetSource === 'staff_users' ? editingMember?.staffUserId : editingMember?.id;
        if (!targetId) {
          setActionError('Cannot edit this record.');
          return;
        }
        const payload = {
          name: form.name,
          email: form.email,
          phone: form.contact,
          password: form.password,
          role_id: form.role_id,
          position: roleName,
          permissions: form.permissions,
        };
        const res = await fetch(`${API_BASE}/v1/crm/directory/${targetSource}/${targetId}`, {
          method: 'PUT',
          headers: authHeaders,
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success) {
          setActionError(data?.error || 'Failed to update employee');
          return;
        }

        const computedDeptKey = getDeptKey({ role_id: form.role_id }, selectedRole);

        setStaffList((prev) =>
          prev.map((s) =>
            s.id === editingStaffId
              ? {
                  ...s,
                  name: form.name,
                  email: form.email,
                  contact: form.contact,
                  password: form.password,
                  roleId: form.role_id,
                  role: roleName,
                  dept: selectedRole?.group || 'Sales',
                  deptKey: computedDeptKey,
                  permissions: form.permissions,
                }
              : s
          )
        );
        setActionSuccess(`Employee "${form.name}" updated successfully.`);
        setShowAddModal(false);
      } else {
        // CREATE — Franchise Partner (role_id 10) lives in `users` table, not staff_users
        if (form.role_id === 10) {
          const res = await fetch(`${API_BASE}/v1/crm/franchise-manage-employee`, {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify({
              username: form.name,
              email: form.email,
              contact: form.contact,
              password: form.password || 'Password@123',
            }),
          });
          const data = await res.json().catch(() => null);
          if (!res.ok || !data?.success) {
            setActionError(data?.error || 'Failed to add franchise partner');
            return;
          }
          setActionSuccess(`Franchise partner "${form.name}" added successfully.`);
          setShowAddModal(false);
          setReloadTick((t) => t + 1); // refetch so real partner id/inquiry link load
          return;
        }

        // CREATE new employee
        let res = await fetch(`/v1/crm/users`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            name: form.name,
            email: form.email,
            phone: form.contact,
            password: form.password || 'Password@123',
            role_id: form.role_id,
            position: roleName,
            permissions: form.permissions,
          }),
        }).catch(() => null);

        if (!res || !res.ok) {
          res = await fetch(`${API_BASE}/v1/crm/users`, {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify({
              name: form.name,
              email: form.email,
              phone: form.contact,
              password: form.password || 'Password@123',
              role_id: form.role_id,
              position: roleName,
              permissions: form.permissions,
            }),
          });
        }

        const data = res ? await res.json() : null;
        const createdUser = data?.data;
        const createdStaffId = createdUser?.id ? Number(createdUser.id) : null;
        const computedDeptKey = getDeptKey({ role_id: form.role_id }, selectedRole);
        // RBAC role -> legacy users.user_type (reverse of USER_TYPE_TO_RBAC)
        const rbacToUserType: Record<number, number> = {
          1: 1,
          2: 2,
          4: 3,
          3: 4,
          6: 5,
          7: 6,
          8: 7,
          10: 8,
          12: 9,
          11: 10,
          5: 11,
          14: 12,
        };

        const newStaff: StaffMember = {
          // offset staff_users ids so they never collide with users ids
          id: createdStaffId ? 2000000 + createdStaffId : Date.now(),
          staffUserId: createdStaffId,
          source: 'staff_users',
          userType: rbacToUserType[form.role_id] ?? null,
          name: form.name,
          role: roleName,
          roleId: form.role_id,
          dept: selectedRole?.group || 'Sales',
          deptKey: computedDeptKey,
          contact: form.contact,
          email: form.email,
          password: form.password || 'Password@123',
          status: 'Online',
          joiningDate: new Date().toISOString().split('T')[0],
          permissions: form.permissions,
        };

        setStaffList((prev) => [newStaff, ...prev]);
        setActionSuccess(`Employee "${form.name}" added as ${roleName}.`);
        setShowAddModal(false);
      }
    } catch {
      setActionError('Network error. Failed to save employee.');
    } finally {
      setSubmitting(false);
    }
  };

  // Remove employee
  const handleRemoveEmployee = async (id: number) => {
    const member = staffList.find((s) => s.id === id);
    if (!member) return;
    setStaffList((prev) => prev.filter((s) => s.id !== id));
    if (member.isPartner) {
      const partnerDbId = member.partnerId ?? id;
      fetch(`${API_BASE}/v1/crm/franchise-manage-employee/${partnerDbId}`, {
        method: 'DELETE',
        headers: authHeaders,
      }).catch(() => null);
    } else {
      const source = member.source === 'staff_users' ? 'staff_users' : 'users';
      const targetId = source === 'staff_users' ? member.staffUserId : member.id;
      if (targetId) {
        fetch(`${API_BASE}/v1/crm/directory/${source}/${targetId}`, {
          method: 'DELETE',
          headers: authHeaders,
        }).catch(() => null);
      }
    }
  };

  // Activate / deactivate — record stays, pickers hide them
  const handleToggleStatus = async (member: StaffMember) => {
    const source = member.source === 'staff_users' ? 'staff_users' : 'users';
    const targetId = source === 'staff_users' ? member.staffUserId : member.id;
    if (!targetId) {
      setActionError('Cannot update status for this record.');
      return;
    }
    const activating = member.status === 'Inactive';
    try {
      const res = await fetch(`${API_BASE}/v1/crm/directory-status`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ source, id: targetId, active: activating }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setActionError(data?.error || 'Failed to update employee status');
        return;
      }
      setStaffList((prev) =>
        prev.map((s) =>
          s.id === member.id ? { ...s, status: activating ? 'On Call' : 'Inactive' } : s
        )
      );
      setActionSuccess(`${member.name} ${activating ? 'activated' : 'deactivated'}.`);
    } catch {
      setActionError('Network error. Failed to update status.');
    }
  };

  // Filtering — Super Admin / Admin see all; others see only their dept
  const visibleStaff = staffList.filter((s) =>
    allowedDepts === null ? true : allowedDepts.includes(s.deptKey)
  );

  const filtered = visibleStaff.filter((s) => {
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      (s.name || '').toLowerCase().includes(q) ||
      (s.role || '').toLowerCase().includes(q) ||
      (s.email || '').toLowerCase().includes(q) ||
      (s.contact || '').toLowerCase().includes(q) ||
      (s.dept || '').toLowerCase().includes(q) ||
      String(s.id || '').includes(q);
    const matchType = deptFilter === 'all' || String(s.userType ?? '') === deptFilter;
    return matchSearch && matchType;
  });

  const showingAllStaff = pageSize < 0;
  const effectivePageSize = showingAllStaff ? Math.max(filtered.length, 1) : pageSize;
  const totalPages = showingAllStaff
    ? 1
    : Math.max(1, Math.ceil(filtered.length / effectivePageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = showingAllStaff
    ? filtered
    : filtered.slice((safePage - 1) * effectivePageSize, safePage * effectivePageSize);

  const getDeptCount = (key: string) =>
    key === 'all'
      ? visibleStaff.length
      : visibleStaff.filter((s) => String(s.userType ?? '') === key).length;

  const visibleDepts = isSuperAdmin
    ? USER_TYPE_FILTERS
    : USER_TYPE_FILTERS.filter(
        (d) =>
          d.key === 'all' || allowedDepts?.some((dep) => USER_TYPE_TO_DEPT[Number(d.key)] === dep)
      );

  const onlineCount = visibleStaff.filter((s) => s.status === 'Online').length;

  const categories = Array.from(new Set(PERMISSIONS_CATALOG.map((p) => p.category)));

  const ROLE_COLORS: Record<number, string> = {
    1: '#003A66',
    2: '#004d87',
    3: '#7C3AED',
    4: '#059669',
    5: '#DB2777',
    6: '#0891B2',
    7: '#10B981',
    8: '#8B5CF6',
    9: '#E11D48',
    10: '#0E7490',
    11: '#D97706',
    12: '#DC2626',
    13: '#047857',
    14: '#4F46E5',
    15: '#16A34A',
  };

  return (
    <div className="space-y-4 max-w-7xl mx-auto font-sans pb-8">
      {/* ── Header Banner ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-xl font-extrabold text-[#1B365D] tracking-wide">
              MANAGE EMPLOYEES
            </h1>
            <span className="badge badge-navy font-mono">{visibleStaff.length} Staff</span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-50 border border-emerald-100 text-xs font-bold text-emerald-700">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              {onlineCount} Online
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Real-time staff management, role-based access &amp; permissions.
          </p>
        </div>
        <button
          onClick={openAddModal}
          className="btn-multicolor py-2 px-4 shadow-2xs flex items-center gap-2 whitespace-nowrap"
        >
          <UserPlus className="w-4 h-4" />
          <span className="text-xs font-bold">Add Employee</span>
        </button>
      </div>

      {/* ── Success Toast ── */}
      {actionSuccess && (
        <div className="flex items-center gap-3 bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-sm text-emerald-700 font-semibold">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          {actionSuccess}
          <button onClick={() => setActionSuccess(null)} className="ml-auto">
            <X className="w-4 h-4 text-emerald-600" />
          </button>
        </div>
      )}

      {/* ── Department Filter Tiles (old card-style) ── */}
      {visibleDepts.length > 1 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {visibleDepts.map((dept) => {
            const Icon = dept.icon;
            const isActive = deptFilter === dept.key;
            const count = getDeptCount(dept.key);
            return (
              <button
                key={dept.key}
                onClick={() => {
                  setDeptFilter(dept.key);
                  setPage(1);
                }}
                className={`flex flex-col items-center gap-1.5 p-3 rounded-2xl border transition-all text-center ${
                  isActive
                    ? 'bg-[#1B365D] text-white border-[#1B365D] shadow-md'
                    : 'bg-white border-slate-200 hover:border-[#1B365D] hover:shadow-xs'
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center ${isActive ? 'bg-white/20' : dept.bg}`}
                >
                  <Icon className="w-4 h-4" style={{ color: isActive ? 'white' : dept.color }} />
                </div>
                <p
                  className={`text-[10px] font-bold leading-tight ${isActive ? 'text-white' : 'text-slate-700'}`}
                >
                  {dept.label}
                </p>
                <p className={`text-xs font-bold ${isActive ? 'text-white/80' : 'text-[#1B365D]'}`}>
                  {count}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {/* ── Main Table Card ── */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Card Header */}
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#003A66]">
            Employee List
          </h2>
          <button
            onClick={openAddModal}
            className="btn-multicolor w-8 h-8 shadow-2xs flex items-center justify-center rounded-full"
            style={
              {
                '--c-base': '#64748B',
                '--c-light': '#94A3B8',
                '--c-dark': '#334155',
              } as React.CSSProperties
            }
            title="Add New Employee"
          >
            <UserPlus className="w-4 h-4" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="p-3 bg-slate-50/70 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <ListExportToolbar
              dashboard="employees"
              title="Manage Employees"
              columns={employeeExportColumns}
              pageSize={pageSize}
              entriesLabel
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
              buttonClassName="px-2.5 py-1 text-[11px] font-semibold btn-multicolor rounded shadow-2xs transition-colors"
              loadRows={async () => filtered}
            />
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search Data..."
                className="text-xs bg-white border border-slate-300 rounded pl-8 pr-3 py-1 text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-[#003A66] w-48"
              />
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-320px)] border border-slate-200 rounded-xl shadow-2xs">
          <table className="w-full text-left text-xs border-separate border-spacing-0">
            <thead className="sticky top-0 z-10">
              <tr className="bg-[#1E3A8A] text-white uppercase text-[11px] tracking-wider">
                <th className="py-2.5 px-3 font-bold">#</th>
                <th className="py-2.5 px-3 font-bold">Name</th>
                <th className="py-2.5 px-3 font-bold">Role</th>
                <th className="py-2.5 px-3 font-bold">Email</th>
                <th className="py-2.5 px-3 font-bold">Mobile</th>
                <th className="py-2.5 px-3 font-bold">Password</th>
                <th className="py-2.5 px-3 font-bold">Department</th>
                <th className="py-2.5 px-3 font-bold">Status</th>
                <th className="py-2.5 px-3 font-bold">Joined</th>
                {showLastLogin && <th className="py-2.5 px-3 font-bold">Last Login</th>}
                <th className="py-2.5 px-3 font-bold text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={showLastLogin ? 11 : 10}
                    className="py-12 text-center text-xs text-slate-500"
                  >
                    <div className="flex items-center justify-center gap-2">
                      <div className="w-4 h-4 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
                      Loading staff records from database...
                    </div>
                  </td>
                </tr>
              ) : paginated.length === 0 ? (
                <tr>
                  <td
                    colSpan={showLastLogin ? 11 : 10}
                    className="py-10 text-center text-xs text-slate-400"
                  >
                    No employees found matching your filter.
                  </td>
                </tr>
              ) : (
                paginated.map((staff, idx) => {
                  const statusCfg = STATUS_CONFIG[staff.status] || STATUS_CONFIG.Offline;
                  const roleColor = ROLE_COLORS[staff.roleId] || '#64748B';
                  const initials = staff.name
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .toUpperCase()
                    .slice(0, 2);
                  const isEven = idx % 2 === 0;
                  return (
                    <tr
                      key={staff.id}
                      className={
                        isEven ? 'bg-white hover:bg-sky-50/40' : 'bg-[#F9FAFB] hover:bg-sky-50/40'
                      }
                    >
                      <td className="py-2.5 px-3 text-slate-400 font-mono">
                        {showingAllStaff ? idx + 1 : (safePage - 1) * effectivePageSize + idx + 1}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <div
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-[11px] font-extrabold shrink-0"
                            style={{
                              background: `${roleColor}18`,
                              color: roleColor,
                              border: `1.5px solid ${roleColor}30`,
                            }}
                          >
                            {initials}
                          </div>
                          <span className="font-bold text-slate-900">{staff.name}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold"
                          style={{
                            background: `${roleColor}15`,
                            color: roleColor,
                            border: `1px solid ${roleColor}25`,
                          }}
                        >
                          {staff.role}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{staff.email || '—'}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-700">
                        {staff.contact || '—'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700 font-semibold">
                        {staff.password || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 font-medium">{staff.dept}</td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-flex items-center whitespace-nowrap gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${statusCfg.cls}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${statusCfg.dot} `} />
                          {staff.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                        {staff.joiningDate}
                      </td>
                      {showLastLogin && (
                        <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap text-[11px]">
                          {fmtIST(staff.lastLoginAt)}
                        </td>
                      )}
                      <td className="py-2.5 px-3 text-center relative">
                        <button
                          data-row-menu-btn
                          onClick={(e) => openRowMenu(staff, e)}
                          className="p-1 hover:bg-slate-200 rounded text-slate-600"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="p-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>
            Showing{' '}
            {filtered.length === 0
              ? 0
              : showingAllStaff
                ? 1
                : (safePage - 1) * effectivePageSize + 1}{' '}
            to{' '}
            {showingAllStaff
              ? filtered.length
              : Math.min(safePage * effectivePageSize, filtered.length)}{' '}
            of {filtered.length} entries
          </span>
          <div className="flex items-center gap-1">
            <button
              disabled={page === 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter((p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1)
              .map((p, i, arr) => (
                <React.Fragment key={p}>
                  {i > 0 && arr[i - 1] !== p - 1 && (
                    <span className="px-1 text-slate-400">...</span>
                  )}
                  <button
                    onClick={() => setPage(p)}
                    className={`px-2.5 py-1 rounded font-bold transition-all ${
                      p === page
                        ? 'btn-multicolor text-slate-800 font-extrabold shadow-xs'
                        : 'border border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    {p}
                  </button>
                </React.Fragment>
              ))}
            <button
              disabled={page === totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* ── Add / Edit Employee Modal ── */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="rounded-3xl border border-[#EAE6DD] bg-white shadow-2xl overflow-hidden max-w-2xl w-full animate-scale-in">
            {/* Signature multicolor strip */}
            <div className="h-1 bg-multicolor" />

            {/* Modal Header */}
            <div className="p-4 px-6 border-b border-[#EAE6DD] flex items-center justify-between bg-white">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-[#1B365D] text-white flex items-center justify-center shadow-xs">
                  <UserPlus className="w-4 h-4 text-white" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-[#1B365D]">
                    {editingStaffId ? 'Edit Employee Details' : 'Add New Employee'}
                  </h3>
                  <p className="text-[10px] text-slate-500 font-medium">
                    {editingStaffId
                      ? 'Update employee information, role & permissions'
                      : 'Fill details and assign role & permissions'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-700 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <form
              onSubmit={handleSaveEmployee}
              className="p-6 space-y-4 text-xs max-h-[80vh] overflow-y-auto"
            >
              {/* Row 1: NamEmail, Phone */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Full name"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl px-3 py-2 text-slate-800 font-semibold focus:bg-white focus:ring-2 focus:ring-[#7C3AED]/20 focus:border-[#7C3AED] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Email <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="email@example.com"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl px-3 py-2 text-slate-800 focus:bg-white focus:ring-2 focus:ring-[#7C3AED]/20 focus:border-[#7C3AED] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Mobile No
                  </label>
                  <input
                    type="tel"
                    placeholder="10-digit number"
                    value={form.contact}
                    onChange={(e) => setForm({ ...form, contact: e.target.value })}
                    className="w-full bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl px-3 py-2 text-slate-800 font-mono focus:bg-white focus:ring-2 focus:ring-[#7C3AED]/20 focus:border-[#7C3AED] focus:outline-none"
                  />
                </div>
              </div>

              {/* Row 2: Password, Role */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Password <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      placeholder="Password"
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      className="w-full bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl px-3 py-2 pr-9 text-slate-800 focus:bg-white focus:ring-2 focus:ring-[#7C3AED]/20 focus:border-[#7C3AED] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Assigned Role <span className="text-red-500">*</span>
                  </label>
                  <select
                    required
                    value={form.role_id}
                    onChange={(e) => handleRoleChange(Number(e.target.value))}
                    className="w-full bg-[#FAF9F5] border border-[#EAE6DD] rounded-xl px-3 py-2 text-[#1B365D] font-bold focus:bg-white focus:ring-2 focus:ring-[#7C3AED]/20 focus:border-[#7C3AED] focus:outline-none"
                  >
                    {creatableRoles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} — {r.group}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Permissions Panel */}
              <div className="bg-[#FAF9F5] border border-[#EAE6DD] rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-[#EAE6DD] pb-2">
                  <span className="text-[11px] font-bold text-[#A80038] flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5" /> Customize Permissions
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={resetToRoleDefaults}
                      className="btn-multicolor py-1 px-2 text-[10px] shadow-2xs"
                    >
                      <span className="flex items-center gap-1 font-bold text-slate-700">
                        <RotateCcw className="w-3 h-3 text-blue-600" /> Reset Defaults
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={selectAllPermissions}
                      className="btn-multicolor py-1 px-2 text-[10px] shadow-2xs"
                    >
                      <span className="flex items-center gap-1 font-bold text-slate-700">
                        <CheckSquare className="w-3 h-3 text-purple-600" /> Grant All
                      </span>
                    </button>
                  </div>
                </div>
                <div className="max-h-44 overflow-y-auto space-y-3 pr-1">
                  {categories.map((cat) => {
                    const catItems = PERMISSIONS_CATALOG.filter((p) => p.category === cat);
                    return (
                      <div key={cat} className="space-y-1.5">
                        <span className="text-[11px] font-bold text-slate-600 block border-b border-[#EAE6DD] pb-0.5">
                          {cat}
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {catItems.map((item) => {
                            const isChecked =
                              form.permissions.includes('*') || form.permissions.includes(item.key);
                            return (
                              <label
                                key={item.key}
                                className={`flex items-center gap-2 p-1.5 rounded-xl border text-[11px] cursor-pointer transition-all ${
                                  isChecked
                                    ? 'bg-red-50/70 border-red-200 text-slate-900 font-bold'
                                    : 'bg-white border-[#EAE6DD] text-slate-600 hover:bg-slate-50'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => togglePermission(item.key)}
                                  className="rounded text-[#A80038] focus:ring-[#A80038]"
                                />
                                <span className="truncate">{item.label}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {actionError && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-700">
                  {actionError}
                </div>
              )}

              {/* Action Buttons — matching Manage Leads modal buttons */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#EAE6DD]">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-multicolor py-2 px-5 shadow-xs cursor-pointer disabled:opacity-60"
                >
                  <span className="text-xs font-bold">
                    {submitting ? 'Saving...' : editingStaffId ? 'Update Employee' : 'Add Employee'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Row action menu — portaled to body so the table's overflow container
          can never clip it; positioned fixed near the clicked button. */}
      {menuStaff &&
        createPortal(
          <div
            data-row-menu
            style={{ top: menuStaff.top, left: menuStaff.left, width: MENU_W }}
            className="fixed z-[100] bg-white rounded-lg shadow-xl border border-slate-200 py-1 text-left text-xs"
          >
            <button
              onClick={() => {
                openEditModal(menuStaff.staff);
                setMenuStaff(null);
              }}
              className="w-full px-3 py-1.5 hover:bg-slate-50 text-slate-700 font-medium block"
            >
              Edit Employee
            </button>
            <button
              onClick={() => {
                handleToggleStatus(menuStaff.staff);
                setMenuStaff(null);
              }}
              className="w-full px-3 py-1.5 hover:bg-slate-50 text-slate-700 font-medium block"
            >
              {menuStaff.staff.status === 'Inactive' ? 'Activate' : 'Deactivate'}
            </button>
            <button
              onClick={() => {
                handleRemoveEmployee(menuStaff.staff.id);
                setMenuStaff(null);
              }}
              className="w-full px-3 py-1.5 hover:bg-red-50 text-red-600 font-medium block"
            >
              Remove Employee
            </button>
          </div>,
          document.body
        )}
    </div>
  );
}
