/** Client helpers for the employee workspace. */
import { API_BASE_URL } from '@/lib/api-base';
import { api } from '../hrms-api';
import { readBrowserLocation, type BrowserFix } from './ess-location';

export { api, readBrowserLocation };
export type { BrowserFix };
export const INSUFFICIENT_LEAVE_BALANCE = 'Insufficient leave balance for the selected leave type.';

export interface EssProfile {
  name: string;
  employee_code: string | null;
  department: string | null;
  designation: string | null;
  work_location: string | null;
  photo: string | null;
}

export interface EssSession {
  state: 'not_checked_in' | 'present';
  open: boolean;
  checked_in: boolean;
  checked_out: boolean;
  label: string;
  check_in_at: string | null;
  check_out_at: string | null;
  check_in_time: string | null;
  check_out_time: string | null;
  late_minutes: number | null;
  early_minutes: number | null;
  address: string | null;
  address_fallback: boolean | null;
}

export interface LeaveBalance {
  key: string;
  label: string;
  allocated: number | null;
  approved: number;
  pending: number;
  available: number | null;
  unlimited: boolean;
  configured: boolean;
}

export interface DashboardData {
  today: string;
  profile: EssProfile;
  shift: {
    start: string | null;
    end: string | null;
    label: string | null;
    grace_minutes: number;
    branch_id: number | null;
  };
  session: EssSession;
  policy: { require_location: boolean; enforce_geofence: boolean; ready: boolean };
  office_network?: { matched: boolean; branch_id: number | null; branch_name: string | null };
  month: {
    month: string;
    present: number;
    absent: number;
    leave: number;
    holiday: number;
    half_day: number;
    late: number;
  } | null;
  leave_balances: LeaveBalance[];
  quotas_ready: boolean;
  unread_notifications: number;
  tables: Record<string, boolean>;
}

export interface PunchView {
  type: 'in' | 'out';
  at: string;
  time: string;
  lat: number | null;
  lng: number | null;
  accuracy_m: number | null;
  address: string | null;
  address_fallback: boolean;
  inside_geofence: boolean | null;
  distance_m: number | null;
  late_minutes: number | null;
  early_minutes: number | null;
  device_label: string | null;
}

export function deviceLabel(): string {
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad/.test(ua)) return 'iPhone';
  if (/Android/.test(ua)) return 'Android';
  if (/Mac OS/.test(ua)) return 'Mac';
  if (/Windows/.test(ua)) return 'Windows';
  return 'Web';
}

export function elapsedLabel(fromIso: string, now = Date.now()): string {
  const start = new Date(fromIso).getTime();
  if (Number.isNaN(start)) return '00:00:00';
  const sec = Math.max(0, Math.floor((now - start) / 1000));
  const hh = String(Math.floor(sec / 3600)).padStart(2, '0');
  const mm = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
  const ss = String(sec % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export async function openProtectedFile(path: string) {
  const res = await fetch(`${API_BASE_URL}${path}`);
  if (!res.ok) throw new Error('Could not open the file.');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener');
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function uploadDocument(file: File, docType: string, docNumber: string) {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('doc_type', docType);
  if (docNumber.trim()) fd.append('doc_number', docNumber.trim());
  const res = await fetch(`${API_BASE_URL}/v1/crm/profile/ess/documents`, {
    method: 'POST',
    body: fd,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.success) throw new Error(data?.error || `Upload failed (${res.status})`);
  return data.data;
}
