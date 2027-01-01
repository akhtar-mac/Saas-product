/**
 * GPS punch, branches, shift definitions, leave quotas, document wallet
 * and in-app notifications. Add-only tables from the HRMS mobile migration.
 * Every call checks the table exists and stays quiet when it does not.
 */
import { prisma } from '../config/db.js';
import { hasColumn, hasTable } from '../rbac/schema-features.js';
import type { UserSource } from '../rbac/rbac.service.js';
import {
  DEFAULT_LEAVE_QUOTAS,
  GeofenceMode,
  LEAVE_TYPES,
  documentPepper,
  documentRecord,
  earlyLeaveMinutes,
  geofenceDecision,
  lateMinutes,
  leaveBalanceCheck,
  normTime,
  nowISTClock,
  openSessionSeconds,
  resolveStatus,
  todayIST,
} from './hrms-core.js';
import {
  Principal,
  StaffRow,
  attendanceOne,
  leaveUsed,
  upsertProfile,
  writeAttendance,
} from './hrms-data.js';
import { HttpError } from './hrms-http.js';
import { reverseGeocode } from './hrms-geocode.js';
import {
  branchOfficeNetworks,
  readAttendancePolicy,
  requestMatchesOfficeNetwork,
} from './attendance-settings.js';

const n = (v: any) => (typeof v === 'bigint' ? Number(v) : v == null ? v : Number(v));
const s = (v: any) => (v == null ? null : String(v));
const numOrNull = (v: any) => (v == null || v === '' ? null : Number(v));

export interface BranchRow {
  id: number;
  name: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  radius_meters: number;
  geofence_mode: GeofenceMode;
  office_networks: string | null;
  is_active: boolean;
}

export interface ShiftRow {
  id: number;
  name: string;
  start_time: string;
  end_time: string;
  grace_minutes: number;
  is_active: boolean;
}

export interface LeaveTypeRow {
  key: string;
  label: string;
  annual_quota: number | null;
  enforced: boolean;
}

export interface LeaveAccount {
  key: string;
  label: string;
  used: number;
  pending: number;
  allocated: number | null;
  remaining: number | null;
  enforced: boolean;
}

const mapBranch = (r: any): BranchRow => ({
  id: n(r.id),
  name: String(r.name),
  address: s(r.address),
  latitude: numOrNull(r.latitude),
  longitude: numOrNull(r.longitude),
  radius_meters: n(r.radius_meters) || 150,
  geofence_mode: (r.geofence_mode || 'flag') as GeofenceMode,
  office_networks: s(r.office_networks),
  is_active: Boolean(n(r.is_active ?? 1)),
});

export async function listBranches(includeInactive = false): Promise<BranchRow[]> {
  if (!(await hasTable('hr_branches'))) return [];
  const extra = (await hasColumn('hr_branches', 'office_networks')) ? ', office_networks' : '';
  const rows: any[] = await prisma.$queryRawUnsafe(
    `SELECT id, name, address, latitude, longitude, radius_meters, geofence_mode, is_active${extra}
       FROM hr_branches ${includeInactive ? '' : 'WHERE is_active = 1'} ORDER BY name`
  );
  return rows.map(mapBranch);
}

export async function saveBranch(
  input: {
    name: string;
    address?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    radius_meters: number;
    geofence_mode: GeofenceMode;
    office_networks?: string | null;
  },
  id?: number
): Promise<BranchRow> {
  if (!(await hasTable('hr_branches'))) throw new HttpError(503, 'Branch table is not added yet.');
  const networksReady = await hasColumn('hr_branches', 'office_networks');
  if (id) {
    await prisma.$executeRawUnsafe(
      `UPDATE hr_branches SET name=?, address=?, latitude=?, longitude=?, radius_meters=?, geofence_mode=? WHERE id=?`,
      input.name,
      input.address || null,
      input.latitude ?? null,
      input.longitude ?? null,
      input.radius_meters,
      input.geofence_mode,
      id
    );
    if (networksReady) {
      await prisma.$executeRawUnsafe(
        `UPDATE hr_branches SET office_networks=? WHERE id=?`,
        input.office_networks || null,
        id
      );
    }
  } else {
    await prisma.$executeRawUnsafe(
      `INSERT INTO hr_branches (name, address, latitude, longitude, radius_meters, geofence_mode)
       VALUES (?,?,?,?,?,?)`,
      input.name,
      input.address || null,
      input.latitude ?? null,
      input.longitude ?? null,
      input.radius_meters,
      input.geofence_mode
    );
    if (networksReady && input.office_networks) {
      await prisma.$executeRawUnsafe(
        `UPDATE hr_branches SET office_networks=? WHERE name=?`,
        input.office_networks,
        input.name
      );
    }
  }
  const rows = await listBranches(true);
  const found = id ? rows.find((b) => b.id === id) : rows.find((b) => b.name === input.name);
  if (!found) throw new HttpError(500, 'Could not read the branch back.');
  return found;
}

export async function archiveBranch(id: number) {
  if (!(await hasTable('hr_branches'))) return;
  await prisma.$executeRawUnsafe(`UPDATE hr_branches SET is_active = 0 WHERE id = ?`, id);
}

export async function branchFor(who: Principal): Promise<BranchRow | null> {
  if (!(await hasTable('hr_branch_assignments')) || !(await hasTable('hr_branches'))) return null;
  const rows: any[] = await prisma.$queryRawUnsafe(
    `SELECT b.id, b.name, b.address, b.latitude, b.longitude, b.radius_meters, b.geofence_mode, b.is_active
       FROM hr_branch_assignments a
       JOIN hr_branches b ON b.id = a.branch_id
      WHERE a.user_source = ? AND a.user_id = ? AND b.is_active = 1
      LIMIT 1`,
    who.source,
    who.id
  );
  return rows[0] ? mapBranch(rows[0]) : null;
}

export async function assignBranch(who: Principal, branchId: number | null) {
  if (!(await hasTable('hr_branch_assignments')))
    throw new HttpError(503, 'Branch assignments are not switched on yet.');
  if (branchId == null) {
    await prisma.$executeRawUnsafe(
      `DELETE FROM hr_branch_assignments WHERE user_source = ? AND user_id = ?`,
      who.source,
      who.id
    );
    return;
  }
  const branches = await listBranches();
  if (!branches.some((b) => b.id === branchId)) throw new HttpError(404, 'Branch not found.');
  await prisma.$executeRawUnsafe(
    `INSERT INTO hr_branch_assignments (user_source, user_id, branch_id) VALUES (?,?,?)
     ON DUPLICATE KEY UPDATE branch_id = VALUES(branch_id)`,
    who.source,
    who.id,
    branchId
  );
}

export async function branchesForStaff(): Promise<Map<string, BranchRow>> {
  const out = new Map<string, BranchRow>();
  if (!(await hasTable('hr_branch_assignments'))) return out;
  const rows: any[] = await prisma.$queryRawUnsafe(
    `SELECT a.user_source, a.user_id, b.id, b.name, b.address, b.latitude, b.longitude,
            b.radius_meters, b.geofence_mode, b.is_active
       FROM hr_branch_assignments a
       JOIN hr_branches b ON b.id = a.branch_id
      WHERE b.is_active = 1`
  );
  for (const r of rows) out.set(`${r.user_source}:${n(r.user_id)}`, mapBranch(r));
  return out;
}

export async function listShifts(): Promise<ShiftRow[]> {
  if (!(await hasTable('hr_shifts'))) return [];
  const rows: any[] = await prisma.$queryRawUnsafe(
    `SELECT id, name, TIME_FORMAT(start_time,'%H:%i') start_time, TIME_FORMAT(end_time,'%H:%i') end_time,
            grace_minutes, is_active
       FROM hr_shifts WHERE is_active = 1 ORDER BY start_time, name`
  );
  return rows.map((r) => ({
    id: n(r.id),
    name: String(r.name),
    start_time: String(r.start_time),
    end_time: String(r.end_time),
    grace_minutes: n(r.grace_minutes) || 0,
    is_active: Boolean(n(r.is_active)),
  }));
}

export async function saveShift(
  input: { name: string; start_time: string; end_time: string; grace_minutes: number },
  id?: number
): Promise<ShiftRow> {
  if (!(await hasTable('hr_shifts'))) throw new HttpError(503, 'Shift table is not added yet.');
  const start = normTime(input.start_time);
  const end = normTime(input.end_time);
  if (!start || !end) throw new HttpError(400, 'Start and end must be HH:MM.');
  if (id) {
    await prisma.$executeRawUnsafe(
      `UPDATE hr_shifts SET name=?, start_time=?, end_time=?, grace_minutes=? WHERE id=?`,
      input.name,
      start,
      end,
      input.grace_minutes,
      id
    );
  } else {
    await prisma.$executeRawUnsafe(
      `INSERT INTO hr_shifts (name, start_time, end_time, grace_minutes) VALUES (?,?,?,?)`,
      input.name,
      start,
      end,
      input.grace_minutes
    );
  }
  const rows = await listShifts();
  const found = id ? rows.find((x) => x.id === id) : rows.find((x) => x.name === input.name);
  if (!found) throw new HttpError(500, 'Could not read the shift back.');
  return found;
}

export async function archiveShift(id: number) {
  if (!(await hasTable('hr_shifts'))) return;
  await prisma.$executeRawUnsafe(`UPDATE hr_shifts SET is_active = 0 WHERE id = ?`, id);
}

export async function assignShift(
  who: Principal,
  shiftId: number,
  actor: { source: UserSource; id: number }
) {
  if (!(await hasTable('hr_shifts'))) throw new HttpError(503, 'Shift table is not added yet.');
  const shift = (await listShifts()).find((x) => x.id === shiftId);
  if (!shift) throw new HttpError(404, 'Shift not found.');
  if (await hasTable('hr_shift_assignments')) {
    await prisma.$executeRawUnsafe(
      `INSERT INTO hr_shift_assignments (user_source, user_id, shift_id) VALUES (?,?,?)
       ON DUPLICATE KEY UPDATE shift_id = VALUES(shift_id)`,
      who.source,
      who.id,
      shiftId
    );
  }
  if (await hasTable('staff_profiles')) {
    await upsertProfile(who, {
      shift_start: shift.start_time,
      shift_end: shift.end_time,
      late_grace_minutes: shift.grace_minutes,
      shift_locked: 1,
      shift_updated_at: new Date(),
      shift_updated_by_source: actor.source,
      shift_updated_by_id: actor.id,
    });
  }
  return shift;
}

export async function listLeaveTypes(): Promise<LeaveTypeRow[]> {
  const fallback = () =>
    LEAVE_TYPES.map((t) => ({
      key: t.key,
      label: t.label,
      annual_quota: DEFAULT_LEAVE_QUOTAS[t.key] ?? null,
      enforced: false,
    }));
  if (!(await hasTable('hr_leave_types'))) return fallback();
  const rows: any[] = await prisma.$queryRawUnsafe(
    `SELECT type_key, label, annual_quota FROM hr_leave_types WHERE is_active = 1 ORDER BY id`
  );
  if (!rows.length)
    return LEAVE_TYPES.map((t) => ({
      key: t.key,
      label: t.label,
      annual_quota: DEFAULT_LEAVE_QUOTAS[t.key] ?? null,
      enforced: true,
    }));
  return rows.map((r) => ({
    key: String(r.type_key),
    label: String(r.label),
    annual_quota: r.annual_quota == null ? null : Number(r.annual_quota),
    enforced: true,
  }));
}

export async function saveLeaveType(
  key: string,
  patch: { label?: string; annual_quota?: number | null }
) {
  if (!(await hasTable('hr_leave_types')))
    throw new HttpError(503, 'Leave types are not switched on yet.');
  const types = await listLeaveTypes();
  const cur = types.find((t) => t.key === key);
  if (!cur) throw new HttpError(404, 'Unknown leave type.');
  await prisma.$executeRawUnsafe(
    `UPDATE hr_leave_types SET label = ?, annual_quota = ? WHERE type_key = ?`,
    patch.label?.trim() || cur.label,
    patch.annual_quota === undefined ? cur.annual_quota : patch.annual_quota,
    key
  );
  return (await listLeaveTypes()).find((t) => t.key === key);
}

async function pendingByType(who: Principal, year: number): Promise<Record<string, number>> {
  if (!(await hasTable('hr_leave_requests'))) return {};
  const rows: any[] = await prisma.$queryRawUnsafe(
    `SELECT leave_type, SUM(total_days) d FROM hr_leave_requests
      WHERE user_source = ? AND user_id = ? AND status = 'pending'
        AND from_date BETWEEN ? AND ? GROUP BY leave_type`,
    who.source,
    who.id,
    `${year}-01-01`,
    `${year}-12-31`
  );
  const out: Record<string, number> = {};
  for (const r of rows) out[String(r.leave_type)] = Number(r.d) || 0;
  return out;
}

async function allocationOverrides(
  who: Principal,
  year: number
): Promise<Record<string, number | null>> {
  if (!(await hasTable('hr_leave_balances'))) return {};
  const rows: any[] = await prisma.$queryRawUnsafe(
    `SELECT leave_type, allocated FROM hr_leave_balances
      WHERE user_source = ? AND user_id = ? AND year = ?`,
    who.source,
    who.id,
    year
  );
  const out: Record<string, number | null> = {};
  for (const r of rows) {
    if (r.allocated != null) out[String(r.leave_type)] = Number(r.allocated);
  }
  return out;
}

export async function leaveAccount(who: Principal, year: number): Promise<LeaveAccount[]> {
  const [types, used, pending, overrides] = await Promise.all([
    listLeaveTypes(),
    leaveUsed(who, year),
    pendingByType(who, year),
    allocationOverrides(who, year),
  ]);
  return types.map((t) => {
    const usedN = used[t.key] ?? 0;
    const pendingN = pending[t.key] ?? 0;
    const allocated = Object.prototype.hasOwnProperty.call(overrides, t.key)
      ? overrides[t.key]
      : t.annual_quota;
    const remaining =
      !t.enforced || allocated == null
        ? null
        : Math.max(0, Math.round((allocated - usedN - pendingN) * 10) / 10);
    return {
      key: t.key,
      label: t.label,
      used: usedN,
      pending: pendingN,
      allocated: t.enforced ? allocated : null,
      remaining,
      enforced: t.enforced,
    };
  });
}

export async function assessLeave(who: Principal, typeKey: string, days: number, year: number) {
  const rows = await leaveAccount(who, year);
  const row = rows.find((t) => t.key === typeKey);
  if (!row) return { ok: false as const, error: 'Unknown leave type.', remaining: null, row: null };
  if (!row.enforced) return { ok: true as const, error: undefined, remaining: null, row };
  const decision = leaveBalanceCheck({
    allocated: row.allocated,
    used: row.used,
    pending: row.pending,
    requested: days,
  });
  return { ...decision, row };
}

/** Writes used_days from approved requests so the balance row moves on approval. */
export async function refreshLeaveUsage(who: Principal, typeKey: string, year: number) {
  if (!(await hasTable('hr_leave_balances'))) return;
  const used = (await leaveUsed(who, year))[typeKey] ?? 0;
  await prisma.$executeRawUnsafe(
    `INSERT INTO hr_leave_balances (user_source, user_id, leave_type, year, used_days)
     VALUES (?,?,?,?,?)
     ON DUPLICATE KEY UPDATE used_days = VALUES(used_days)`,
    who.source,
    who.id,
    typeKey,
    year,
    used
  );
}

export async function setLeaveAllocation(
  who: Principal,
  typeKey: string,
  year: number,
  allocated: number | null
) {
  if (!(await hasTable('hr_leave_balances')))
    throw new HttpError(503, 'Leave balances are not switched on yet.');
  const types = await listLeaveTypes();
  if (!types.some((t) => t.key === typeKey)) throw new HttpError(404, 'Unknown leave type.');
  await prisma.$executeRawUnsafe(
    `INSERT INTO hr_leave_balances (user_source, user_id, leave_type, year, allocated, used_days)
     VALUES (?,?,?,?,?,0)
     ON DUPLICATE KEY UPDATE allocated = VALUES(allocated)`,
    who.source,
    who.id,
    typeKey,
    year,
    allocated
  );
}

export interface DocRow {
  id: number;
  user_source: UserSource;
  user_id: number;
  doc_type: string;
  label: string | null;
  masked_number: string;
  status: 'PENDING' | 'VERIFIED' | 'REJECTED';
  review_remark: string | null;
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  updated_at: string | null;
}

const mapDoc = (r: any): DocRow => ({
  id: n(r.id),
  user_source: r.user_source,
  user_id: n(r.user_id),
  doc_type: String(r.doc_type),
  label: s(r.label),
  masked_number: String(r.masked_number || ''),
  status: r.status,
  review_remark: s(r.review_remark),
  reviewed_by_name: s(r.reviewed_by_name),
  reviewed_at: s(r.reviewed_at),
  updated_at: s(r.updated_at),
});

const DOC_COLS = `id, user_source, user_id, doc_type, label, masked_number, status, review_remark,
  reviewed_by_name, DATE_FORMAT(reviewed_at,'%Y-%m-%dT%H:%i:%sZ') reviewed_at,
  DATE_FORMAT(updated_at,'%Y-%m-%dT%H:%i:%sZ') updated_at`;

export async function listDocuments(who?: Principal): Promise<DocRow[]> {
  if (!(await hasTable('hr_employee_documents'))) return [];
  const rows: any[] = who
    ? await prisma.$queryRawUnsafe(
        `SELECT ${DOC_COLS} FROM hr_employee_documents WHERE user_source = ? AND user_id = ? ORDER BY doc_type`,
        who.source,
        who.id
      )
    : await prisma.$queryRawUnsafe(
        `SELECT ${DOC_COLS} FROM hr_employee_documents ORDER BY (status = 'PENDING') DESC, updated_at DESC LIMIT 400`
      );
  return rows.map(mapDoc);
}

export async function saveDocument(
  who: Principal,
  input: { doc_type: string; number?: string; label?: string }
): Promise<DocRow> {
  if (!(await hasTable('hr_employee_documents')))
    throw new HttpError(503, 'The document wallet is not switched on yet.');
  const rec = documentRecord(input.number || '', documentPepper());
  await prisma.$executeRawUnsafe(
    `INSERT INTO hr_employee_documents
       (user_source, user_id, doc_type, label, masked_number, number_last4, number_hash, status, review_remark, reviewed_by_name, reviewed_at)
     VALUES (?,?,?,?,?,?,?,'PENDING',NULL,NULL,NULL)
     ON DUPLICATE KEY UPDATE label=VALUES(label), masked_number=VALUES(masked_number),
       number_last4=VALUES(number_last4), number_hash=VALUES(number_hash), status='PENDING',
       review_remark=NULL, reviewed_by_name=NULL, reviewed_at=NULL`,
    who.source,
    who.id,
    input.doc_type,
    input.label || null,
    rec.masked,
    rec.last4 || null,
    rec.hash
  );
  const row = (await listDocuments(who)).find((d) => d.doc_type === input.doc_type);
  if (!row) throw new HttpError(500, 'Could not read the document back.');
  return row;
}

export async function reviewDocument(
  id: number,
  status: 'VERIFIED' | 'REJECTED',
  remark: string | null,
  reviewer: string
): Promise<DocRow | null> {
  if (!(await hasTable('hr_employee_documents')))
    throw new HttpError(503, 'The document wallet is not switched on yet.');
  await prisma.$executeRawUnsafe(
    `UPDATE hr_employee_documents
        SET status=?, review_remark=?, reviewed_by_name=?, reviewed_at=UTC_TIMESTAMP(3)
      WHERE id=?`,
    status,
    remark,
    reviewer.slice(0, 150),
    id
  );
  const rows: any[] = await prisma.$queryRawUnsafe(
    `SELECT ${DOC_COLS} FROM hr_employee_documents WHERE id = ?`,
    id
  );
  return rows[0] ? mapDoc(rows[0]) : null;
}

export interface NoteRow {
  id: number;
  kind: string;
  title: string;
  body: string;
  ref_key: string;
  is_read: boolean;
  created_at: string;
}

export async function notify(
  who: Principal,
  note: { kind: string; title: string; body: string; ref: string }
) {
  if (!(await hasTable('hr_notifications'))) return;
  await prisma.$executeRawUnsafe(
    `INSERT IGNORE INTO hr_notifications (user_source, user_id, kind, title, body, ref_key)
     VALUES (?,?,?,?,?,?)`,
    who.source,
    who.id,
    note.kind,
    note.title.slice(0, 160),
    note.body.slice(0, 500),
    note.ref.slice(0, 80)
  );
}

export async function listNotifications(who: Principal): Promise<NoteRow[]> {
  if (!(await hasTable('hr_notifications'))) return [];
  const rows: any[] = await prisma.$queryRawUnsafe(
    `SELECT id, kind, title, body, ref_key, is_read, DATE_FORMAT(created_at,'%Y-%m-%dT%H:%i:%sZ') created_at
       FROM hr_notifications WHERE user_source = ? AND user_id = ?
      ORDER BY is_read ASC, id DESC LIMIT 40`,
    who.source,
    who.id
  );
  return rows.map((r) => ({
    id: n(r.id),
    kind: String(r.kind),
    title: String(r.title),
    body: String(r.body),
    ref_key: String(r.ref_key),
    is_read: Boolean(n(r.is_read)),
    created_at: String(r.created_at),
  }));
}

export async function markNotifications(who: Principal, id?: number) {
  if (!(await hasTable('hr_notifications'))) return;
  if (id) {
    await prisma.$executeRawUnsafe(
      `UPDATE hr_notifications SET is_read = 1 WHERE id = ? AND user_source = ? AND user_id = ?`,
      id,
      who.source,
      who.id
    );
  } else {
    await prisma.$executeRawUnsafe(
      `UPDATE hr_notifications SET is_read = 1 WHERE user_source = ? AND user_id = ? AND is_read = 0`,
      who.source,
      who.id
    );
  }
}

export interface PunchRow {
  id: number;
  action: 'in' | 'out';
  punch_date: string;
  latitude: number;
  longitude: number;
  address: string;
  address_source: string;
  geofence_status: string;
  distance_meters: number | null;
  late_minutes: number | null;
  early_leave_minutes: number | null;
  created_at: string;
}

export async function listPunches(who: Principal, from: string, to: string): Promise<PunchRow[]> {
  if (!(await hasTable('hr_punch_events'))) return [];
  const rows: any[] = await prisma.$queryRawUnsafe(
    `SELECT id, action, DATE_FORMAT(punch_date,'%Y-%m-%d') punch_date, latitude, longitude, address,
            address_source, geofence_status, distance_meters, late_minutes, early_leave_minutes,
            DATE_FORMAT(created_at,'%Y-%m-%dT%H:%i:%sZ') created_at
       FROM hr_punch_events
      WHERE user_source = ? AND user_id = ? AND punch_date BETWEEN ? AND ?
      ORDER BY id ASC`,
    who.source,
    who.id,
    from,
    to
  );
  return rows.map((r) => ({
    id: n(r.id),
    action: r.action,
    punch_date: String(r.punch_date),
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
    address: String(r.address),
    address_source: String(r.address_source),
    geofence_status: String(r.geofence_status),
    distance_meters: r.distance_meters == null ? null : n(r.distance_meters),
    late_minutes: r.late_minutes == null ? null : n(r.late_minutes),
    early_leave_minutes: r.early_leave_minutes == null ? null : n(r.early_leave_minutes),
    created_at: String(r.created_at),
  }));
}

/** Latest punch per person on one date, for the today board. */
export async function latestPunchesOn(date: string): Promise<Map<string, PunchRow>> {
  const out = new Map<string, PunchRow>();
  if (!(await hasTable('hr_punch_events'))) return out;
  const rows: any[] = await prisma.$queryRawUnsafe(
    `SELECT id, user_source, user_id, action, DATE_FORMAT(punch_date,'%Y-%m-%d') punch_date,
            latitude, longitude, address, address_source, geofence_status, distance_meters,
            late_minutes, early_leave_minutes, DATE_FORMAT(created_at,'%Y-%m-%dT%H:%i:%sZ') created_at
       FROM hr_punch_events WHERE punch_date = ? ORDER BY id ASC`,
    date
  );
  for (const r of rows) {
    out.set(`${r.user_source}:${n(r.user_id)}`, {
      id: n(r.id),
      action: r.action,
      punch_date: String(r.punch_date),
      latitude: Number(r.latitude),
      longitude: Number(r.longitude),
      address: String(r.address),
      address_source: String(r.address_source),
      geofence_status: String(r.geofence_status),
      distance_meters: r.distance_meters == null ? null : n(r.distance_meters),
      late_minutes: r.late_minutes == null ? null : n(r.late_minutes),
      early_leave_minutes: r.early_leave_minutes == null ? null : n(r.early_leave_minutes),
      created_at: String(r.created_at),
    });
  }
  return out;
}

export async function sessionView(staff: StaffRow) {
  const today = todayIST();
  const who: Principal = { source: staff.source, id: staff.id };
  const row = await attendanceOne(who, today);
  const punches = await listPunches(who, today, today);
  const open = Boolean(row?.check_in && !row.check_out);
  const last = punches[punches.length - 1] || null;
  const lastOut = [...punches].reverse().find((p) => p.action === 'out') || null;
  const lastIn = [...punches].reverse().find((p) => p.action === 'in') || null;
  return {
    open,
    status: row?.status ?? null,
    check_in: row?.check_in ?? null,
    check_out: row?.check_out ?? null,
    late_minutes: row?.late_minutes ?? null,
    early_leave_minutes: lastOut?.early_leave_minutes ?? null,
    address: last?.address ?? null,
    address_source: last?.address_source ?? null,
    geofence_status: last?.geofence_status ?? null,
    elapsed_seconds: open && row?.check_in ? openSessionSeconds(row.check_in) : 0,
    punched_in_at: lastIn?.created_at ?? null,
  };
}

export async function recordPunch(
  staff: StaffRow,
  input: { action: 'in' | 'out'; latitude?: number; longitude?: number; accuracy?: number },
  actor: { source: UserSource; id: number; name: string },
  req?: {
    headers?: Record<string, unknown> | null;
    ip?: string | null;
    socket?: { remoteAddress?: string | null } | null;
  }
) {
  if (!(await hasTable('hr_attendance_records')))
    throw new HttpError(503, 'Attendance is not switched on yet.', 'HR_TABLES_MISSING');
  const today = todayIST();
  const who: Principal = { source: staff.source, id: staff.id };
  const existing = await attendanceOne(who, today);
  if (input.action === 'in' && existing?.status === 'leave') {
    throw new HttpError(409, 'You are on approved leave today, so punch is closed.');
  }
  if (input.action === 'in') {
    if (existing?.check_in && !existing.check_out)
      throw new HttpError(409, 'You are already punched in.');
    if (existing?.check_in && existing.check_out)
      throw new HttpError(409, 'You have already completed today. Ask HR if this needs a change.');
  } else if (!existing?.check_in) {
    throw new HttpError(400, 'Punch in before you punch out.');
  } else if (existing.check_out) {
    throw new HttpError(409, 'You have already punched out today.');
  }

  const branch = await branchFor(who);
  const policy = await readAttendancePolicy();
  const hasFix = input.latitude != null && input.longitude != null;
  const networks = await branchOfficeNetworks(branch?.id);
  const onOfficeNetwork =
    policy.allow_office_network && req ? requestMatchesOfficeNetwork(req, networks) : false;
  if (!hasFix && policy.require_location && !onOfficeNetwork) {
    throw new HttpError(
      400,
      'Location is required for this punch. Allow location, or punch from a saved office network.',
      'LOCATION_REQUIRED'
    );
  }
  const fence = hasFix
    ? geofenceDecision({
        lat: input.latitude as number,
        lng: input.longitude as number,
        branch:
          branch && branch.latitude != null && branch.longitude != null
            ? { lat: branch.latitude, lng: branch.longitude, radiusMeters: branch.radius_meters }
            : null,
        mode: onOfficeNetwork ? 'off' : (branch?.geofence_mode ?? 'off'),
      })
    : { outcome: 'allow' as const, inside: onOfficeNetwork ? true : null, distanceMeters: null };
  if (fence.outcome === 'block') {
    throw new HttpError(
      403,
      `You are ${fence.distanceMeters} m outside ${branch?.name || 'your branch'} (allowed ${branch?.radius_meters ?? 0} m). Punch is blocked.`,
      'GEOFENCE_BLOCKED'
    );
  }
  const geo = hasFix
    ? await reverseGeocode(input.latitude as number, input.longitude as number)
    : {
        address: onOfficeNetwork
          ? `Inside ${branch?.name || 'the office'} via the office network`
          : 'Location was not available',
        source: 'coordinates' as const,
      };
  const clock = nowISTClock();
  const warning =
    fence.outcome === 'flag'
      ? `You are ${fence.distanceMeters} m outside ${branch?.name || 'your branch'}. This punch was saved and flagged.`
      : null;
  const geofenceStatus = fence.inside == null ? 'skipped' : fence.inside ? 'inside' : 'outside';

  let late: number | null = null;
  let early: number | null = null;
  if (input.action === 'in') {
    late = lateMinutes(staff.shift_start, clock, staff.late_grace_minutes);
    const resolved = resolveStatus('present', late);
    await writeAttendance(
      who,
      today,
      {
        status: resolved.status,
        check_in: clock,
        check_out: null,
        late_minutes: resolved.late_minutes,
        remarks: warning ? 'Flagged: outside geofence' : null,
        source: 'system',
      },
      actor
    );
  } else {
    early = earlyLeaveMinutes(staff.shift_end, clock, staff.late_grace_minutes, staff.shift_start);
    await writeAttendance(
      who,
      today,
      {
        status: existing!.status,
        leave_type: existing!.leave_type,
        half_day_slot: existing!.half_day_slot,
        check_in: existing!.check_in,
        check_out: clock,
        late_minutes: existing!.late_minutes,
        remarks: existing!.remarks,
        source:
          (existing!.source as 'hr_manual' | 'holiday' | 'leave_approved' | 'system') || 'system',
        leave_request_id: existing!.leave_request_id,
      },
      actor
    );
  }

  if (await hasTable('hr_punch_events')) {
    await prisma.$executeRawUnsafe(
      `INSERT INTO hr_punch_events
         (user_source, user_id, punch_date, action, latitude, longitude, accuracy_meters, address,
          address_source, geofence_status, distance_meters, branch_id, late_minutes, early_leave_minutes, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(3))`,
      who.source,
      who.id,
      today,
      input.action,
      hasFix ? input.latitude : null,
      hasFix ? input.longitude : null,
      input.accuracy == null ? null : Math.round(input.accuracy),
      geo.address.slice(0, 300),
      geo.source,
      geofenceStatus,
      fence.distanceMeters,
      branch?.id ?? null,
      input.action === 'in' ? late : null,
      input.action === 'out' ? early : null
    );
  }

  return {
    warning,
    geofence: geofenceStatus,
    address: geo.address,
    address_source: geo.source,
    session: await sessionView(staff),
  };
}
