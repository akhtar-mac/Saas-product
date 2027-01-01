/**
 * Pure rules for employee self-service attendance.
 * No database and no network: punch gates, geofence, leave balance, late/early.
 * Dates are IST calendar dates; clock times are 'HH:MM' IST.
 */
import { UNLIMITED_LEAVE_TYPES, lateMinutes, toMinutes } from './hrms-core.js';

export const INSUFFICIENT_LEAVE_BALANCE = 'Insufficient leave balance for the selected leave type.';

export const DOC_TYPES = [
  { key: 'aadhaar', label: 'Aadhaar Card Record', sensitive: true },
  { key: 'pan', label: 'Permanent Account Number (PAN)', sensitive: true },
  { key: 'offer_letter', label: 'Employment Agreement & Offer', sensitive: false },
  { key: 'induction', label: 'Employee Induction Record', sensitive: false },
  { key: 'other', label: 'Other document', sensitive: false },
] as const;
export const DOC_TYPE_KEYS = DOC_TYPES.map((d) => d.key);

export function docTypeLabel(key: string): string {
  return DOC_TYPES.find((d) => d.key === key)?.label || key;
}

/** Aadhaar keeps the last 4 digits. PAN keeps the last 4 characters. */
export function maskIdentity(kind: string, raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const compact = String(raw).replace(/\s+/g, '').trim();
  if (!compact) return null;
  if (kind === 'aadhaar') {
    const digits = compact.replace(/\D/g, '');
    if (!digits) return null;
    if (digits.length <= 4) return 'X'.repeat(digits.length);
    return `XXXX XXXX ${digits.slice(-4)}`;
  }
  if (kind === 'pan') {
    const pan = compact.toUpperCase();
    if (pan.length <= 4) return 'X'.repeat(pan.length);
    return `${'X'.repeat(pan.length - 4)}${pan.slice(-4)}`;
  }
  if (compact.length <= 2) return 'X'.repeat(compact.length);
  return `${'X'.repeat(compact.length - 2)}${compact.slice(-2)}`;
}

export function cleanDeviceLabel(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const t = v
    .replace(/[\u0000-\u001F]/g, '')
    .trim()
    .slice(0, 120);
  return t || null;
}

export interface Coords {
  lat: number;
  lng: number;
  accuracy: number | null;
}

/**
 * Browser GPS / Wi-Fi fixes used for successful office punches are about
 * 120–140 m. City-level IP lookups report 50 000 m, and region-level IP
 * lookups report 200 000 m. Anything coarser than this is not a usable
 * attendance location.
 */
export const MAX_USABLE_ACCURACY_M = 10_000;

/** Values above this are treated as corrupt, not as a coarse IP guess. */
const MAX_REPORTED_ACCURACY_M = 1_000_000;

/** Office circle requested for attendance. GPS uncertainty is added on top. */
export const OFFICE_RADIUS_M = 50;

/**
 * Indoor office punches report about 90–140 m accuracy. Cap the allowance so a
 * 200 km IP guess cannot expand the office circle across Maharashtra.
 */
export const MAX_GEOFENCE_ACCURACY_ALLOWANCE_M = 500;

export const COARSE_LOCATION_MESSAGE =
  'This browser only got a city-level location, not a usable GPS fix. Allow exact location, turn on Windows Location and Wi-Fi, then try again.';

export const EXACT_LOCATION_UNAVAILABLE = 'Exact location was not available';

/**
 * Used when hr_office_branches is empty, which is the live state. The only
 * attendance office is the Deolai, Aurangabad pin captured on 26 Dec 2026.
 */
export const DEFAULT_OFFICE_BRANCHES = [
  {
    id: 1,
    name: 'CSN Head Office',
    address:
      "3rd Floor, Infront of Reliance Digital, Ashoka's Residency, Beed Bypass Rd, Deolai Parisar, CSN, Maharashtra 431001",
    lat: 19.84935972528055,
    lng: 75.3484129076178,
    radius_m: OFFICE_RADIUS_M,
    is_active: true,
  },
] as const;

export function isAttendanceOffice(branch: {
  name?: string | null;
  address?: string | null;
}): boolean {
  const text = `${branch.name || ''} ${branch.address || ''}`.toLowerCase();
  return !/\b(jalna|ambad)\b/.test(text);
}

export function geofenceAllowanceM(accuracy: number | null | undefined): number {
  if (accuracy == null || !Number.isFinite(accuracy) || accuracy <= 0) return 0;
  return Math.min(accuracy, MAX_GEOFENCE_ACCURACY_ALLOWANCE_M);
}

export function isUsableAccuracy(accuracy: number | null | undefined): boolean {
  if (accuracy == null) return true;
  return Number.isFinite(accuracy) && accuracy >= 0 && accuracy <= MAX_USABLE_ACCURACY_M;
}

export type ReadCoordsResult =
  | { ok: true; coords: Coords | null; unusable: boolean; accuracy: number | null }
  | { ok: false; message: string };

export function readCoords(lat: unknown, lng: unknown, accuracy: unknown): ReadCoordsResult {
  const empty = (v: unknown) => v === null || v === undefined || v === '';
  let acc: number | null = null;
  if (!empty(accuracy)) {
    acc = Number(accuracy);
    // A bad accuracy must not stop attendance. Drop the accuracy and keep going.
    if (!Number.isFinite(acc) || acc < 0) acc = null;
    else if (acc > MAX_REPORTED_ACCURACY_M) acc = MAX_REPORTED_ACCURACY_M;
  }
  const unusable = acc != null && !isUsableAccuracy(acc);
  if (empty(lat) && empty(lng)) return { ok: true, coords: null, unusable, accuracy: acc };
  // A half or invalid coordinate is treated as no location, not as a failed punch.
  if (empty(lat) || empty(lng)) return { ok: true, coords: null, unusable: true, accuracy: acc };
  const la = Number(lat);
  const ln = Number(lng);
  if (
    !Number.isFinite(la) ||
    !Number.isFinite(ln) ||
    la < -90 ||
    la > 90 ||
    ln < -180 ||
    ln > 180
  ) {
    return { ok: true, coords: null, unusable: true, accuracy: acc };
  }
  // Do not store a city- or region-level IP guess as if it were the office.
  // The live 18.5514, 73.8219 / 200000 m point is Aundh, Pune.
  if (unusable) return { ok: true, coords: null, unusable: true, accuracy: acc };
  return {
    ok: true,
    coords: { lat: la, lng: ln, accuracy: acc },
    unusable: false,
    accuracy: acc,
  };
}

export function locationGate(
  requireLocation: boolean,
  coords: Coords | null
): { ok: true } | { ok: false; code: 'LOCATION_REQUIRED'; message: string } {
  if (requireLocation && !coords) {
    return {
      ok: false,
      code: 'LOCATION_REQUIRED',
      message: 'Location is required to punch. Allow location access and try again.',
    };
  }
  return { ok: true };
}

export type PunchType = 'in' | 'out';

export function punchDecision(
  session: { checkIn: boolean; checkOut: boolean },
  type: PunchType
): { ok: true } | { ok: false; message: string } {
  if (type === 'in') {
    if (session.checkIn && !session.checkOut) {
      return { ok: false, message: 'You are already checked in.' };
    }
    if (session.checkIn && session.checkOut) {
      return { ok: false, message: "You have already completed today's attendance." };
    }
    return { ok: true };
  }
  if (!session.checkIn) return { ok: false, message: 'Check in before you check out.' };
  if (session.checkOut) return { ok: false, message: 'You have already checked out today.' };
  return { ok: true };
}

/** Great-circle distance in metres. */
export function distanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

export interface BranchFence {
  id: number;
  name: string;
  lat: number;
  lng: number;
  radius_m: number;
}

export interface GeofenceResult {
  applicable: boolean;
  inside: boolean | null;
  blocked: boolean;
  branch_id: number | null;
  branch_name: string | null;
  distance_m: number | null;
  message?: string;
}

const openFence = (): GeofenceResult => ({
  applicable: false,
  inside: null,
  blocked: false,
  branch_id: null,
  branch_name: null,
  distance_m: null,
});

/**
 * Optional office fence. No active branch (or the assigned branch has no
 * coordinates) → not applicable, punch is not blocked. When enforced, a point
 * outside the radius is blocked. When not enforced, the distance is recorded
 * and the punch still goes through.
 */
export function evaluateGeofence(
  point: { lat: number; lng: number } | null,
  branches: BranchFence[],
  opts: { enforce: boolean; assignedBranchId?: number | null; accuracy?: number | null } = {
    enforce: false,
  }
): GeofenceResult {
  let list = branches.filter(
    (b) => Number.isFinite(b.lat) && Number.isFinite(b.lng) && b.radius_m > 0
  );
  if (opts.assignedBranchId) {
    list = list.filter((b) => b.id === opts.assignedBranchId);
  }
  if (!list.length) return openFence();
  if (!point) {
    if (!opts.enforce) return { ...openFence(), applicable: true };
    return {
      applicable: true,
      inside: null,
      blocked: true,
      branch_id: list[0].id,
      branch_name: list[0].name,
      distance_m: null,
      message: 'This office uses a geofence. Allow location access to punch.',
    };
  }
  const allowance = geofenceAllowanceM(opts.accuracy);
  const ranked = list
    .map((b) => ({ b, distance: distanceMeters(point, b) }))
    .sort((x, y) => x.distance - y.distance);
  const inside = ranked.find((r) => r.distance <= r.b.radius_m + allowance);
  const closest = inside || ranked[0];
  const distance = Math.round(closest.distance);
  if (inside) {
    return {
      applicable: true,
      inside: true,
      blocked: false,
      branch_id: closest.b.id,
      branch_name: closest.b.name,
      distance_m: distance,
    };
  }
  const blocked = opts.enforce;
  return {
    applicable: true,
    inside: false,
    blocked,
    branch_id: closest.b.id,
    branch_name: closest.b.name,
    distance_m: distance,
    message: blocked
      ? `You are outside the office area (${distance} m from ${closest.b.name}, allowed ${closest.b.radius_m} m).`
      : undefined,
  };
}

/**
 * Minutes left before shift end. Grace is a cut-off: leaving inside the last
 * `grace` minutes is not early. No shift or no check-out → null.
 */
export function earlyMinutes(
  shiftEnd: string | null | undefined,
  checkOut: string | null | undefined,
  graceMinutes = 0
): number | null {
  if (!shiftEnd || !checkOut) return null;
  const end = toMinutes(shiftEnd);
  const out = toMinutes(checkOut);
  if (Number.isNaN(end) || Number.isNaN(out)) return null;
  const grace = Number.isFinite(graceMinutes) && graceMinutes > 0 ? graceMinutes : 0;
  if (out + grace >= end) return 0;
  return end - out;
}

export { lateMinutes };

export interface BalanceInput {
  leaveType: string;
  unlimited?: boolean;
  /** false when HR has not saved a quota (and the type is not unlimited) */
  configured: boolean;
  allocated: number | null;
  approvedDays: number;
  pendingDays: number;
  requestedDays: number;
}

export interface BalanceDecision {
  ok: boolean;
  unlimited: boolean;
  configured: boolean;
  allocated: number | null;
  approved: number;
  pending: number;
  available: number | null;
  message?: string;
}

export function leaveBalanceDecision(input: BalanceInput): BalanceDecision {
  const approved = round1(Math.max(0, input.approvedDays || 0));
  const pending = round1(Math.max(0, input.pendingDays || 0));
  const requested = round1(Math.max(0, input.requestedDays || 0));
  const unlimited = Boolean(input.unlimited) || UNLIMITED_LEAVE_TYPES.has(input.leaveType);
  if (unlimited) {
    return {
      ok: true,
      unlimited: true,
      configured: true,
      allocated: null,
      approved,
      pending,
      available: null,
    };
  }
  if (!input.configured || input.allocated == null || Number.isNaN(Number(input.allocated))) {
    return {
      ok: false,
      unlimited: false,
      configured: false,
      allocated: null,
      approved,
      pending,
      available: null,
      message: 'Leave quota is not set for this type. Ask HR to set it before applying.',
    };
  }
  const allocated = round1(Number(input.allocated));
  const available = round1(allocated - approved - pending);
  if (requested - available > 1e-9) {
    return {
      ok: false,
      unlimited: false,
      configured: true,
      allocated,
      approved,
      pending,
      available,
      message: INSUFFICIENT_LEAVE_BALANCE,
    };
  }
  return {
    ok: true,
    unlimited: false,
    configured: true,
    allocated,
    approved,
    pending,
    available,
  };
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export type SessionState = 'not_checked_in' | 'present';

export function sessionFromPunches(punches: { type: PunchType }[]): {
  state: SessionState;
  open: boolean;
  checked_in: boolean;
  checked_out: boolean;
  label: string;
} {
  const checked_in = punches.some((p) => p.type === 'in');
  const checked_out = punches.some((p) => p.type === 'out');
  if (!checked_in) {
    return {
      state: 'not_checked_in',
      open: false,
      checked_in: false,
      checked_out: false,
      label: 'Not checked in',
    };
  }
  if (!checked_out) {
    return {
      state: 'present',
      open: true,
      checked_in: true,
      checked_out: false,
      label: 'Present',
    };
  }
  return {
    state: 'present',
    open: false,
    checked_in: true,
    checked_out: true,
    label: 'Present',
  };
}

/** 'HH:MM' in Asia/Kolkata for a UTC instant. */
export function istHHmm(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const h = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const m = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${h.padStart(2, '0')}:${m.padStart(2, '0')}`;
}
