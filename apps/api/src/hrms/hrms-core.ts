/**
 * Pure HRMS rules (no database): shifts, late and early minutes, geofence,
 * leave balances, document masking, monthly summary and input validation.
 * Kept separate so it is unit-tested.
 *
 * All dates are IST calendar dates as 'YYYY-MM-DD'; times are 'HH:MM' (IST).
 */
import { createHash } from 'crypto';
import { z } from 'zod';

// ─── Shifts ──────────────────────────────────────────────────────────────────
/** Office window 08:30–19:30 IST. A shift is 9 hours including lunch. */
export const OFFICE_OPEN = '08:30';
export const OFFICE_CLOSE = '19:30';
export const SHIFT_HOURS = 9;
export const SHIFT_STEP_MINUTES = 15;
export const DEFAULT_LATE_GRACE_MINUTES = (() => {
  const n = Number(process.env.HR_LATE_GRACE_MINUTES);
  return Number.isFinite(n) && n >= 0 && n <= 120 ? Math.round(n) : 30;
})();

export const toMinutes = (hhmm: string): number => {
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(String(hhmm || '').trim());
  if (!m) return NaN;
  const h = Number(m[1]);
  const mm = Number(m[2]);
  if (h > 23 || mm > 59) return NaN;
  return h * 60 + mm;
};
export const fromMinutes = (n: number): string =>
  `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;

/** Allowed start times: 08:30, 08:45 … 10:30 (end = start + 9h ≤ 19:30). */
export function shiftStartOptions(): string[] {
  const out: string[] = [];
  const last = toMinutes(OFFICE_CLOSE) - SHIFT_HOURS * 60;
  for (let t = toMinutes(OFFICE_OPEN); t <= last; t += SHIFT_STEP_MINUTES) out.push(fromMinutes(t));
  return out;
}

export function shiftEndFor(start: string): string {
  return fromMinutes(toMinutes(start) + SHIFT_HOURS * 60);
}

export function isValidShiftStart(start: string): boolean {
  return shiftStartOptions().includes(normTime(start) || '');
}

/** '9:30' / '09:30:00' -> '09:30'; invalid -> null */
export function normTime(v: unknown): string | null {
  if (v === null || v === undefined || v === '') return null;
  const n = toMinutes(String(v));
  return Number.isNaN(n) ? null : fromMinutes(n);
}

/** 12-hour label for a 'HH:MM' time: '09:30' -> '09:30 am' */
export function time12(hhmm: string | null | undefined): string {
  if (!hhmm) return '—';
  const n = toMinutes(hhmm);
  if (Number.isNaN(n)) return '—';
  const h = Math.floor(n / 60);
  const m = n % 60;
  const ap = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ap}`;
}

/**
 * Minutes late = check-in after (own shift start + grace). Grace is a cut-off,
 * not a deduction: 09:30 shift, 30 min grace, in at 10:05 -> 35 min late.
 * No shift chosen or no check-in -> null (cannot tell).
 */
export function lateMinutes(
  shiftStart: string | null | undefined,
  checkIn: string | null | undefined,
  graceMinutes: number = DEFAULT_LATE_GRACE_MINUTES
): number | null {
  if (!shiftStart || !checkIn) return null;
  const s = toMinutes(shiftStart);
  const c = toMinutes(checkIn);
  if (Number.isNaN(s) || Number.isNaN(c)) return null;
  if (c <= s + graceMinutes) return 0;
  return c - s;
}

/**
 * Minutes left before shift end, once the person has gone past the grace
 * window. Grace is a cut-off, not a deduction: end 18:30, 30 min grace,
 * out at 17:59 -> 31 min early. Overnight shifts (end <= start) treat the
 * end as the next day. No shift end or no check-out -> null.
 */
export function earlyLeaveMinutes(
  shiftEnd: string | null | undefined,
  checkOut: string | null | undefined,
  graceMinutes: number = 0,
  shiftStart?: string | null
): number | null {
  if (!shiftEnd || !checkOut) return null;
  let end = toMinutes(shiftEnd);
  let out = toMinutes(checkOut);
  if (Number.isNaN(end) || Number.isNaN(out)) return null;
  const start = shiftStart ? toMinutes(shiftStart) : NaN;
  if (!Number.isNaN(start) && end <= start) {
    end += 1440;
    if (out < start) out += 1440;
  }
  const grace = Number.isFinite(graceMinutes) ? Math.max(0, graceMinutes) : 0;
  if (out >= end - grace) return 0;
  return end - out;
}

/** Minutes between check-in and check-out. A check-out before check-in counts as overnight. */
export function workedMinutes(
  checkIn: string | null | undefined,
  checkOut: string | null | undefined
): number | null {
  if (!checkIn || !checkOut) return null;
  let a = toMinutes(checkIn);
  let b = toMinutes(checkOut);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  if (b < a) b += 1440;
  return b - a;
}

export function nowISTClock(now: Date = new Date()): string {
  return new Date(now.getTime() + 330 * 60000).toISOString().slice(11, 16);
}

/** Whole seconds since check-in, using the IST clock. Minute precision from HH:MM. */
export function openSessionSeconds(checkIn: string, now: Date = new Date()): number {
  const start = toMinutes(checkIn);
  const cur = toMinutes(nowISTClock(now));
  if (Number.isNaN(start) || Number.isNaN(cur)) return 0;
  let diff = cur - start;
  if (diff < 0) diff += 1440;
  return diff * 60;
}

export function formatCoordinates(lat: number, lng: number): string {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return '';
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(5)}° ${ns}, ${Math.abs(lng).toFixed(5)}° ${ew}`;
}

/** Great-circle distance in metres. */
export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

export type GeofenceMode = 'off' | 'flag' | 'block';

export function geofenceDecision(input: {
  lat: number;
  lng: number;
  branch: { lat: number; lng: number; radiusMeters: number } | null;
  mode: GeofenceMode;
}): { inside: boolean | null; distanceMeters: number | null; outcome: 'allow' | 'flag' | 'block' } {
  const branch = input.branch;
  if (
    input.mode === 'off' ||
    !branch ||
    !Number.isFinite(branch.lat) ||
    !Number.isFinite(branch.lng) ||
    !Number.isFinite(branch.radiusMeters)
  ) {
    return { inside: null, distanceMeters: null, outcome: 'allow' };
  }
  const distanceMeters = Math.round(haversineMeters(input.lat, input.lng, branch.lat, branch.lng));
  const inside = distanceMeters <= branch.radiusMeters;
  if (inside) return { inside: true, distanceMeters, outcome: 'allow' };
  if (input.mode === 'block') return { inside: false, distanceMeters, outcome: 'block' };
  return { inside: false, distanceMeters, outcome: 'flag' };
}

export const DOC_TYPES = [
  { key: 'aadhaar', label: 'Aadhaar' },
  { key: 'pan', label: 'PAN' },
  { key: 'offer_letter', label: 'Offer letter' },
  { key: 'passport', label: 'Passport' },
  { key: 'bank', label: 'Bank proof' },
  { key: 'other', label: 'Other' },
] as const;
export const DOC_TYPE_KEYS = DOC_TYPES.map((d) => d.key);

/** Letters and digits only, upper case. */
export function compactDocumentNumber(raw: string): string {
  return String(raw || '')
    .replace(/[^0-9A-Za-z]/g, '')
    .toUpperCase();
}

/**
 * Always mask a document number. Aadhaar-style 12 digits become
 * XXXX-XXXX-1234. Anything else keeps only the last 4 characters visible.
 */
export function maskDocumentNumber(raw: string): string {
  const compact = compactDocumentNumber(raw);
  if (!compact) return '';
  if (compact.length < 4) return 'XXXX';
  const last4 = compact.slice(-4);
  if (/^\d{12}$/.test(compact)) return `XXXX-XXXX-${last4}`;
  if (/^[A-Z]{5}\d{4}[A-Z]$/.test(compact)) return `XXXXXX${last4}`;
  return `XXXX-XXXX-${last4}`;
}

/**
 * What may be stored: a mask, the last 4 characters, and a hash.
 * The full number is not part of the result.
 */
export function documentRecord(
  raw: string,
  pepper: string
): {
  masked: string;
  last4: string;
  hash: string;
} {
  const compact = compactDocumentNumber(raw);
  const hash = createHash('sha256').update(`${pepper}\0${compact}`).digest('hex');
  return {
    masked: maskDocumentNumber(compact),
    last4: compact.slice(-4),
    hash,
  };
}

export function documentPepper(): string {
  return process.env.HRMS_DOCUMENT_PEPPER || 'hrms-document-v1';
}

/** null allocated = no quota (unlimited). Pending requests reserve days. */
export function leaveBalanceCheck(input: {
  allocated: number | null;
  used: number;
  pending: number;
  requested: number;
}): { ok: boolean; remaining: number | null; error?: string } {
  const requested = Math.round(input.requested * 10) / 10;
  if (!(requested > 0)) {
    return { ok: false, remaining: null, error: 'These dates do not use any leave days.' };
  }
  if (input.allocated === null || input.allocated === undefined) {
    return { ok: true, remaining: null };
  }
  const remaining =
    Math.round((Number(input.allocated) - Number(input.used) - Number(input.pending)) * 10) / 10;
  if (requested > remaining + 1e-9) {
    const left = Math.max(0, remaining);
    return {
      ok: false,
      remaining: left,
      error: `This request needs ${requested} day(s) but only ${left} day(s) remain.`,
    };
  }
  return { ok: true, remaining: Math.round((remaining - requested) * 10) / 10 };
}

export type TodayBucket =
  'in' | 'out' | 'late' | 'leave' | 'absent' | 'holiday' | 'off' | 'unmarked';

/** Who is in, out, late or on leave for the HR today board. */
export function todayBucket(input: {
  status: AttendanceStatus | null;
  checkIn: string | null;
  checkOut: string | null;
  lateMinutes: number | null;
  suggested?: 'holiday' | 'week_off' | 'leave' | null;
}): TodayBucket {
  if (input.status === 'leave' || (input.suggested === 'leave' && !input.checkIn)) return 'leave';
  if (input.status === 'holiday' || (input.suggested === 'holiday' && !input.checkIn))
    return 'holiday';
  if (input.status === 'week_off' || (input.suggested === 'week_off' && !input.checkIn))
    return 'off';
  if (input.status === 'absent') return 'absent';
  const late = (input.lateMinutes ?? 0) > 0 || input.status === 'late';
  if (input.checkIn && !input.checkOut) return late ? 'late' : 'in';
  if (input.checkIn && input.checkOut) return late ? 'late' : 'out';
  if (input.status === 'present' || input.status === 'wfh' || input.status === 'half_day') {
    return input.checkOut ? (late ? 'late' : 'out') : late ? 'late' : 'in';
  }
  return 'unmarked';
}

// ─── Statuses ────────────────────────────────────────────────────────────────
export const ATTENDANCE_STATUSES = [
  'present',
  'half_day',
  'absent',
  'leave',
  'holiday',
  'week_off',
  'wfh',
  'late',
] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const STATUS_LABEL: Record<AttendanceStatus, string> = {
  present: 'Present',
  half_day: 'Half Day',
  absent: 'Absent',
  leave: 'Leave',
  holiday: 'Holiday',
  week_off: 'Week Off',
  wfh: 'Work From Home',
  late: 'Late',
};
export const STATUS_CODE: Record<AttendanceStatus, string> = {
  present: 'P',
  half_day: 'HD',
  absent: 'A',
  leave: 'L',
  holiday: 'H',
  week_off: 'WO',
  wfh: 'WFH',
  late: 'LATE',
};

export const LEAVE_TYPES = [
  { key: 'CL', label: 'Casual Leave' },
  { key: 'SL', label: 'Sick Leave' },
  { key: 'EL', label: 'Earned / Privilege Leave' },
  { key: 'COMP_OFF', label: 'Compensatory Off' },
  { key: 'BL', label: 'Bereavement Leave' },
  { key: 'ML', label: 'Maternity Leave' },
  { key: 'PL', label: 'Paternity Leave' },
  { key: 'RH', label: 'Restricted Holiday' },
  { key: 'LWP', label: 'Leave Without Pay' },
  { key: 'OTHER', label: 'Other' },
] as const;
export const LEAVE_TYPE_KEYS = LEAVE_TYPES.map((l) => l.key) as string[];

/**
 * Default yearly quotas. null = unlimited (no block). HR can change these in
 * hr_leave_types, and can override one person in hr_leave_balances.
 * Pending requests reserve days so two applications cannot spend the same balance.
 */
export const DEFAULT_LEAVE_QUOTAS: Record<string, number | null> = {
  CL: 12,
  SL: 8,
  EL: 15,
  LWP: null,
  COMP_OFF: 4,
  OTHER: null,
};
export const UNLIMITED_LEAVE_TYPES = new Set(['LWP']);

/**
 * When HR saves a mark: a 'present' with a late check-in becomes 'late';
 * a 'late' that turns out on time becomes 'present'. Other statuses unchanged.
 */
export function resolveStatus(
  status: AttendanceStatus,
  late: number | null
): { status: AttendanceStatus; late_minutes: number | null } {
  if ((status === 'present' || status === 'late') && late !== null) {
    return { status: late > 0 ? 'late' : 'present', late_minutes: late };
  }
  if (status === 'wfh' && late !== null) return { status, late_minutes: late };
  return { status, late_minutes: status === 'late' ? late : null };
}

// ─── Dates ───────────────────────────────────────────────────────────────────
export const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export const isISODate = (s: unknown): s is string =>
  typeof s === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  !Number.isNaN(Date.parse(s + 'T00:00:00Z')) &&
  new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;

export function todayIST(now: Date = new Date()): string {
  return new Date(now.getTime() + 330 * 60000).toISOString().slice(0, 10);
}

export function addDays(iso: string, n: number): string {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function weekdayOf(iso: string): string {
  return WEEKDAYS[new Date(iso + 'T00:00:00Z').getUTCDay()];
}

export function eachDate(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < 400; d = addDays(d, 1)) out.push(d);
  return out;
}

/** 'YYYY-MM' -> first and last day */
export function monthRange(month: string): { from: string; to: string } | null {
  if (!/^\d{4}-\d{2}$/.test(month)) return null;
  const [y, m] = month.split('-').map(Number);
  if (m < 1 || m > 12 || y < 2000 || y > 2100) return null;
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` };
}

/** 'YYYY-MM-DD' -> 'DD-MM-YYYY' */
export function ddmmyyyy(iso: string | null | undefined): string {
  if (!iso) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : String(iso);
}

export function parseWeeklyOffs(v: string | null | undefined): string[] {
  if (!v) return ['Sunday'];
  const out = v
    .split(',')
    .map((s) => s.trim())
    .map((s) => WEEKDAYS.find((w) => w.toLowerCase() === s.toLowerCase()))
    .filter(Boolean) as string[];
  return out.length ? [...new Set(out)] : ['Sunday'];
}

/** Working days in a leave request (week offs and holidays do not count). */
export function countLeaveDays(
  from: string,
  to: string,
  opts: { halfDay?: boolean; weeklyOffs?: string[]; holidays?: Set<string> } = {}
): { days: number; dates: string[] } {
  const offs = opts.weeklyOffs ?? ['Sunday'];
  const hol = opts.holidays ?? new Set<string>();
  const dates = eachDate(from, to).filter((d) => !offs.includes(weekdayOf(d)) && !hol.has(d));
  if (opts.halfDay) return { days: dates.length ? 0.5 : 0, dates };
  return { days: dates.length, dates };
}

// ─── Monthly summary ─────────────────────────────────────────────────────────
export interface DayRecord {
  date: string;
  status: AttendanceStatus;
}

/**
 * Present-equivalent days = present + late + wfh + 0.5 × half day.
 * Rate = present-equivalent / working days marked (excludes holiday/week off).
 */
export function summarize(records: DayRecord[]) {
  const c: Record<AttendanceStatus, number> = {
    present: 0,
    half_day: 0,
    absent: 0,
    leave: 0,
    holiday: 0,
    week_off: 0,
    wfh: 0,
    late: 0,
  };
  for (const r of records) if (r.status in c) c[r.status] += 1;
  const presentEq = c.present + c.late + c.wfh + c.half_day * 0.5;
  const working = c.present + c.late + c.wfh + c.half_day + c.absent + c.leave;
  return {
    counts: c,
    present_days: presentEq,
    working_days_marked: working,
    attendance_rate: working ? Math.round((presentEq / working) * 1000) / 10 : null,
  };
}

// ─── Validation ──────────────────────────────────────────────────────────────
const timeStr = z
  .union([z.string(), z.null()])
  .optional()
  .refine((v) => v === undefined || v === null || v === '' || normTime(v) !== null, {
    message: 'Time must be HH:MM',
  });

export const markSchema = z.object({
  user_source: z.enum(['users', 'staff_users']),
  user_id: z.coerce.number().int().positive(),
  date: z.string().refine(isISODate, 'Date must be YYYY-MM-DD'),
  status: z.enum(ATTENDANCE_STATUSES),
  leave_type: z
    .union([z.string(), z.null()])
    .optional()
    .refine((v) => !v || LEAVE_TYPE_KEYS.includes(v), 'Unknown leave type'),
  half_day_slot: z.union([z.enum(['first_half', 'second_half']), z.null()]).optional(),
  check_in: timeStr,
  check_out: timeStr,
  remarks: z.union([z.string().max(500), z.null()]).optional(),
});
export type MarkInput = z.infer<typeof markSchema>;

export const bulkMarkSchema = z.object({
  entries: z.array(markSchema).min(1).max(300),
});

export const leaveApplySchema = z
  .object({
    leave_type: z.string().refine((v) => LEAVE_TYPE_KEYS.includes(v), 'Pick a leave type'),
    from_date: z.string().refine(isISODate, 'From date must be YYYY-MM-DD'),
    to_date: z.string().refine(isISODate, 'To date must be YYYY-MM-DD'),
    is_half_day: z.boolean().optional().default(false),
    half_day_slot: z.union([z.enum(['first_half', 'second_half']), z.null()]).optional(),
    reason: z.string().trim().min(3, 'Please write a short reason').max(1000),
  })
  .refine((v) => v.to_date >= v.from_date, {
    message: 'To date cannot be before from date',
    path: ['to_date'],
  })
  .refine((v) => !v.is_half_day || v.from_date === v.to_date, {
    message: 'A half day must be a single date',
    path: ['is_half_day'],
  })
  .refine((v) => !v.is_half_day || !!v.half_day_slot, {
    message: 'Pick first half or second half',
    path: ['half_day_slot'],
  })
  .refine((v) => eachDate(v.from_date, v.to_date).length <= 60, {
    message: 'One request can cover at most 60 days',
    path: ['to_date'],
  });

export const holidaySchema = z.object({
  holiday_date: z.string().refine(isISODate, 'Date must be YYYY-MM-DD'),
  title: z.string().trim().min(2).max(150),
  holiday_type: z.enum(['public', 'company', 'optional']).default('public'),
  description: z.union([z.string().max(500), z.null()]).optional(),
});

const optStr = (max: number) => z.union([z.string().trim().max(max), z.null()]).optional();
const optDate = z
  .union([z.string(), z.null()])
  .optional()
  .refine((v) => !v || isISODate(v), 'Date must be YYYY-MM-DD');

/** True when both dates are set and the exit date is before the joining date. */
export function exitDateBeforeJoining(
  joining: string | null | undefined,
  exit: string | null | undefined
): boolean {
  if (!joining || !exit) return false;
  return exit < joining;
}

/** Fields a staff member may change on their own profile. */
export const selfProfileSchema = z.object({
  dob: optDate,
  gender: optStr(20),
  blood_group: optStr(10),
  personal_email: z.union([z.string().trim().email().max(150), z.literal(''), z.null()]).optional(),
  alt_phone: z
    .union([
      z
        .string()
        .trim()
        .regex(/^[+\d][\d\s-]{6,18}$/, 'Phone looks wrong'),
      z.literal(''),
      z.null(),
    ])
    .optional(),
  current_address: optStr(500),
  permanent_address: optStr(500),
  emergency_contact_name: optStr(120),
  emergency_contact_relation: optStr(60),
  emergency_contact_phone: z
    .union([
      z
        .string()
        .trim()
        .regex(/^[+\d][\d\s-]{6,18}$/, 'Phone looks wrong'),
      z.literal(''),
      z.null(),
    ])
    .optional(),
  about: optStr(2000),
});
export const SELF_FIELDS = Object.keys(selfProfileSchema.shape);

/** Extra fields only HR / Admin may change. */
export const hrProfileSchema = selfProfileSchema.extend({
  employee_code: z
    .union([
      z
        .string()
        .trim()
        .regex(/^[A-Za-z0-9-]{2,30}$/, 'Letters, digits and - only'),
      z.literal(''),
      z.null(),
    ])
    .optional(),
  designation: optStr(120),
  department: optStr(100),
  work_location: optStr(120),
  employment_type: z
    .union([z.enum(['full_time', 'part_time', 'intern', 'contract', 'partner']), z.null()])
    .optional(),
  joining_date: optDate,
  exit_date: optDate,
  shift_start: z
    .union([z.string(), z.null()])
    .optional()
    .refine((v) => !v || isValidShiftStart(v), 'Shift must start between 08:30 and 10:30'),
  shift_locked: z.boolean().optional(),
  late_grace_minutes: z.union([z.coerce.number().int().min(0).max(120), z.null()]).optional(),
  weekly_off_days: z
    .union([z.array(z.enum(WEEKDAYS as [string, ...string[]])).max(3), z.null()])
    .optional(),
  id_card_status: z.enum(['active', 'suspended', 'exited']).optional(),
});

export const shiftSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    start_time: z.string(),
    end_time: z.string(),
    grace_minutes: z.coerce.number().int().min(0).max(120).default(30),
  })
  .refine(
    (v) => {
      const a = normTime(v.start_time);
      const b = normTime(v.end_time);
      return !!a && !!b && a !== b;
    },
    { message: 'Start and end must be different times (HH:MM).', path: ['end_time'] }
  );

export const branchSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    address: z.union([z.string().trim().max(300), z.null()]).optional(),
    latitude: z.union([z.coerce.number().min(-90).max(90), z.null()]).optional(),
    longitude: z.union([z.coerce.number().min(-180).max(180), z.null()]).optional(),
    radius_meters: z.coerce.number().int().min(20).max(10000).default(150),
    geofence_mode: z.enum(['off', 'flag', 'block']).default('flag'),
    office_networks: z.union([z.string().trim().max(500), z.null()]).optional(),
  })
  .refine((v) => (v.latitude == null) === (v.longitude == null), {
    message: 'Latitude and longitude must be set together.',
    path: ['longitude'],
  });

export const punchSchema = z
  .object({
    action: z.enum(['in', 'out']),
    latitude: z.coerce.number().min(-90).max(90).optional(),
    longitude: z.coerce.number().min(-180).max(180).optional(),
    accuracy: z.coerce.number().min(0).max(50000).optional(),
  })
  .refine((v) => (v.latitude == null) === (v.longitude == null), {
    message: 'Latitude and longitude must be set together.',
    path: ['longitude'],
  });

export const documentSchema = z
  .object({
    doc_type: z.enum(DOC_TYPE_KEYS as [string, ...string[]]),
    number: z.string().trim().max(40).optional().default(''),
    label: z.string().trim().max(80).optional(),
  })
  .superRefine((v, ctx) => {
    const compact = compactDocumentNumber(v.number || '');
    if (v.doc_type === 'aadhaar' && !/^\d{12}$/.test(compact)) {
      ctx.addIssue({ code: 'custom', message: 'Aadhaar must be 12 digits.', path: ['number'] });
    } else if (v.doc_type === 'pan' && !/^[A-Z]{5}\d{4}[A-Z]$/.test(compact)) {
      ctx.addIssue({
        code: 'custom',
        message: 'PAN must look like ABCDE1234F.',
        path: ['number'],
      });
    } else if (v.doc_type !== 'offer_letter' && v.doc_type !== 'other' && compact.length < 4) {
      ctx.addIssue({ code: 'custom', message: 'Enter the document number.', path: ['number'] });
    }
  });

/** Leave apply that also accepts a leave type HR added later (checked against the table). */
export const leaveRequestSchema = z
  .object({
    leave_type: z
      .string()
      .trim()
      .regex(/^[A-Z][A-Z0-9_]{1,19}$/, 'Pick a leave type'),
    from_date: z.string().refine(isISODate, 'From date must be YYYY-MM-DD'),
    to_date: z.string().refine(isISODate, 'To date must be YYYY-MM-DD'),
    is_half_day: z.boolean().optional().default(false),
    half_day_slot: z.union([z.enum(['first_half', 'second_half']), z.null()]).optional(),
    reason: z.string().trim().min(3, 'Please write a short reason').max(1000),
  })
  .refine((v) => v.to_date >= v.from_date, {
    message: 'To date cannot be before from date',
    path: ['to_date'],
  })
  .refine((v) => !v.is_half_day || v.from_date === v.to_date, {
    message: 'A half day must be a single date',
    path: ['is_half_day'],
  })
  .refine((v) => !v.is_half_day || !!v.half_day_slot, {
    message: 'Pick first half or second half',
    path: ['half_day_slot'],
  })
  .refine((v) => eachDate(v.from_date, v.to_date).length <= 60, {
    message: 'One request can cover at most 60 days',
    path: ['to_date'],
  });
