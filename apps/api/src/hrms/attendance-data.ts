/**
 * Data access for GPS attendance, leave quotas, in-app notifications and the
 * document wallet. Every read checks that the add-only table exists
 * (MIGRATION-HRMS-ATTENDANCE.sql) and returns an empty result when it does not.
 */
import { prisma } from '../config/db.js';
import { hasColumn, hasTable } from '../rbac/schema-features.js';
import type { UserSource } from '../rbac/rbac.service.js';
import { LEAVE_TYPES, UNLIMITED_LEAVE_TYPES, todayIST } from './hrms-core.js';
import {
  BranchFence,
  DEFAULT_OFFICE_BRANCHES,
  isAttendanceOffice,
  DOC_TYPES,
  MAX_USABLE_ACCURACY_M,
  PunchType,
  docTypeLabel,
  leaveBalanceDecision,
  maskIdentity,
  round1,
} from './attendance-core.js';
import {
  DEFAULT_OFFICE_NETWORKS,
  mergeOfficeNetworks,
  normalizeIp,
  type OfficeNetwork,
} from './office-network.js';
import { HttpError } from './hrms-http.js';
import { Principal, leaveUsed, loadOne, pkey } from './hrms-data.js';

const n = (v: any) => (typeof v === 'bigint' ? Number(v) : v == null ? v : Number(v));
const s = (v: any) => (v == null ? null : String(v));

export async function attendanceExtras() {
  const [
    punches,
    branches,
    staffBranches,
    settings,
    quotas,
    allocations,
    notifications,
    documents,
  ] = await Promise.all(
    [
      'hr_attendance_punches',
      'hr_office_branches',
      'hr_staff_branches',
      'hr_attendance_settings',
      'hr_leave_quotas',
      'hr_leave_allocations',
      'hr_notifications',
      'hr_employee_documents',
    ].map((t) => hasTable(t))
  );
  return {
    punches,
    branches,
    staffBranches,
    settings,
    quotas,
    allocations,
    notifications,
    documents,
  };
}

export interface PunchPolicy {
  require_location: boolean;
  enforce_geofence: boolean;
  ready: boolean;
}

export async function readPunchPolicy(): Promise<PunchPolicy> {
  if (!(await hasTable('hr_attendance_settings'))) {
    return { require_location: true, enforce_geofence: true, ready: false };
  }
  const rows: any[] = await prisma.$queryRawUnsafe(
    `SELECT require_location, enforce_geofence FROM hr_attendance_settings WHERE id = 1`
  );
  if (!rows[0]) return { require_location: true, enforce_geofence: true, ready: true };
  return {
    require_location: Number(rows[0].require_location) !== 0,
    enforce_geofence: Number(rows[0].enforce_geofence) === 1,
    ready: true,
  };
}

export async function writePunchPolicy(
  p: { require_location: boolean; enforce_geofence: boolean },
  actor: Principal
) {
  if (!(await hasTable('hr_attendance_settings'))) return false;
  await prisma.$executeRawUnsafe(
    `INSERT INTO hr_attendance_settings (id, require_location, enforce_geofence, updated_by_source, updated_by_id)
     VALUES (1, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE require_location = VALUES(require_location),
       enforce_geofence = VALUES(enforce_geofence),
       updated_by_source = VALUES(updated_by_source), updated_by_id = VALUES(updated_by_id)`,
    p.require_location ? 1 : 0,
    p.enforce_geofence ? 1 : 0,
    actor.source,
    actor.id
  );
  return true;
}

export interface BranchRow extends BranchFence {
  address: string | null;
  is_active: boolean;
}

function defaultBranches(activeOnly: boolean): BranchRow[] {
  return DEFAULT_OFFICE_BRANCHES.filter(
    (b) => isAttendanceOffice(b) && (activeOnly ? b.is_active : true)
  ).map((b) => ({
    ...b,
  }));
}

export async function listBranches(activeOnly = false): Promise<BranchRow[]> {
  if (!(await hasTable('hr_office_branches'))) return defaultBranches(activeOnly);
  const rows: any[] = await prisma.$queryRawUnsafe(
    `SELECT id, name, address, lat, lng, radius_m, is_active FROM hr_office_branches
     ${activeOnly ? 'WHERE is_active = 1' : ''} ORDER BY name, id`
  );
  if (!rows.length) return defaultBranches(activeOnly);
  return rows
    .map((r) => ({
      id: n(r.id),
      name: String(r.name),
      address: s(r.address),
      lat: r.lat == null ? NaN : Number(r.lat),
      lng: r.lng == null ? NaN : Number(r.lng),
      radius_m: n(r.radius_m) || 0,
      is_active: Number(r.is_active) === 1,
    }))
    .filter((b) => isAttendanceOffice(b));
}

export async function saveBranch(
  input: {
    id?: number | null;
    name: string;
    address?: string | null;
    lat?: number | null;
    lng?: number | null;
    radius_m: number;
    is_active: boolean;
  },
  actor: Principal
): Promise<number> {
  if (input.id) {
    await prisma.$executeRawUnsafe(
      `UPDATE hr_office_branches SET name=?, address=?, lat=?, lng=?, radius_m=?, is_active=? WHERE id=?`,
      input.name,
      input.address ?? null,
      input.lat ?? null,
      input.lng ?? null,
      input.radius_m,
      input.is_active ? 1 : 0,
      input.id
    );
    return input.id;
  }
  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      `INSERT INTO hr_office_branches (name, address, lat, lng, radius_m, is_active, created_by_source, created_by_id)
       VALUES (?,?,?,?,?,?,?,?)`,
      input.name,
      input.address ?? null,
      input.lat ?? null,
      input.lng ?? null,
      input.radius_m,
      input.is_active ? 1 : 0,
      actor.source,
      actor.id
    );
    const rows: any[] = await tx.$queryRawUnsafe(`SELECT LAST_INSERT_ID() AS id`);
    return n(rows[0]?.id) as number;
  });
}

/**
 * Known office public IPs: seeded Deolai / CSN networks, plus IPs learned from
 * later precise GPS punches that landed inside that office. Coarse punches store
 * no coordinates, so they cannot teach a new office IP.
 */
export async function listOfficeNetworks(): Promise<OfficeNetwork[]> {
  const allowed = new Set((await listBranches(true)).map((b) => b.id));
  const learned: OfficeNetwork[] = [];
  if (await hasTable('hr_attendance_punches')) {
    const rows: any[] = await prisma.$queryRawUnsafe(
      `SELECT DISTINCT ip, branch_id FROM hr_attendance_punches
        WHERE inside_geofence = 1
          AND ip IS NOT NULL AND ip <> ''
          AND lat IS NOT NULL AND lng IS NOT NULL
          AND branch_id IS NOT NULL
          AND (accuracy_m IS NULL OR accuracy_m <= ?)`,
      MAX_USABLE_ACCURACY_M
    );
    for (const row of rows) {
      const ip = normalizeIp(row.ip);
      const branch_id = n(row.branch_id);
      if (ip && branch_id && allowed.has(branch_id)) learned.push({ branch_id, ip });
    }
  }
  return mergeOfficeNetworks(
    DEFAULT_OFFICE_NETWORKS.filter((row) => allowed.has(row.branch_id)),
    learned
  );
}

export async function staffBranchId(who: Principal): Promise<number | null> {
  if (!(await hasTable('hr_staff_branches'))) return null;
  const rows: any[] = await prisma.$queryRawUnsafe(
    `SELECT branch_id FROM hr_staff_branches WHERE user_source = ? AND user_id = ?`,
    who.source,
    who.id
  );
  return rows[0] ? n(rows[0].branch_id) : null;
}

export async function assignStaffBranch(who: Principal, branchId: number | null) {
  if (!(await hasTable('hr_staff_branches'))) return false;
  if (branchId == null) {
    await prisma.$executeRawUnsafe(
      `DELETE FROM hr_staff_branches WHERE user_source = ? AND user_id = ?`,
      who.source,
      who.id
    );
    return true;
  }
  await prisma.$executeRawUnsafe(
    `INSERT INTO hr_staff_branches (user_source, user_id, branch_id) VALUES (?,?,?)
     ON DUPLICATE KEY UPDATE branch_id = VALUES(branch_id)`,
    who.source,
    who.id,
    branchId
  );
  return true;
}

export interface PunchRow {
  id: number;
  user_source: UserSource;
  user_id: number;
  punch_date: string;
  punch_type: PunchType;
  punched_at: string;
  lat: number | null;
  lng: number | null;
  accuracy_m: number | null;
  address: string | null;
  address_fallback: boolean;
  ip: string | null;
  device_label: string | null;
  inside_geofence: boolean | null;
  branch_id: number | null;
  distance_m: number | null;
  late_minutes: number | null;
  early_minutes: number | null;
}

const PUNCH_COLS = `id, user_source, user_id, DATE_FORMAT(punch_date,'%Y-%m-%d') punch_date, punch_type,
  DATE_FORMAT(punched_at,'%Y-%m-%dT%H:%i:%s.000Z') punched_at, lat, lng, accuracy_m, address,
  address_fallback, ip, device_label, inside_geofence, branch_id, distance_m, late_minutes, early_minutes`;

function mapPunch(r: any): PunchRow {
  return {
    id: n(r.id),
    user_source: r.user_source,
    user_id: n(r.user_id),
    punch_date: String(r.punch_date),
    punch_type: r.punch_type,
    punched_at: String(r.punched_at),
    lat: r.lat == null ? null : Number(r.lat),
    lng: r.lng == null ? null : Number(r.lng),
    accuracy_m: r.accuracy_m == null ? null : Number(r.accuracy_m),
    address: s(r.address),
    address_fallback: Number(r.address_fallback) === 1,
    ip: s(r.ip),
    device_label: s(r.device_label),
    inside_geofence: r.inside_geofence == null ? null : Number(r.inside_geofence) === 1,
    branch_id: r.branch_id == null ? null : n(r.branch_id),
    distance_m: r.distance_m == null ? null : n(r.distance_m),
    late_minutes: r.late_minutes == null ? null : n(r.late_minutes),
    early_minutes: r.early_minutes == null ? null : n(r.early_minutes),
  };
}

export async function punchesFor(
  who: Principal | null,
  from: string,
  to: string
): Promise<PunchRow[]> {
  if (!(await hasTable('hr_attendance_punches'))) return [];
  const rows: any[] = who
    ? await prisma.$queryRawUnsafe(
        `SELECT ${PUNCH_COLS} FROM hr_attendance_punches
          WHERE user_source = ? AND user_id = ? AND punch_date BETWEEN ? AND ?
          ORDER BY punch_date, punched_at, id`,
        who.source,
        who.id,
        from,
        to
      )
    : await prisma.$queryRawUnsafe(
        `SELECT ${PUNCH_COLS} FROM hr_attendance_punches
          WHERE punch_date BETWEEN ? AND ? ORDER BY punched_at, id`,
        from,
        to
      );
  return rows.map(mapPunch);
}

export interface NewPunch {
  date: string;
  type: PunchType;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  address: string | null;
  address_fallback: boolean;
  ip: string | null;
  user_agent: string | null;
  device_label: string | null;
  inside_geofence: boolean | null;
  branch_id: number | null;
  distance_m: number | null;
  late_minutes: number | null;
  early_minutes: number | null;
}

export async function insertPunch(who: Principal, p: NewPunch) {
  await prisma.$executeRawUnsafe(
    `INSERT INTO hr_attendance_punches
       (user_source, user_id, punch_date, punch_type, punched_at, lat, lng, accuracy_m, address,
        address_fallback, ip, user_agent, device_label, inside_geofence, branch_id, distance_m,
        late_minutes, early_minutes)
     VALUES (?,?,?,?,UTC_TIMESTAMP(3),?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    who.source,
    who.id,
    p.date,
    p.type,
    p.lat,
    p.lng,
    p.accuracy,
    p.address,
    p.address_fallback ? 1 : 0,
    p.ip,
    p.user_agent,
    p.device_label,
    p.inside_geofence == null ? null : p.inside_geofence ? 1 : 0,
    p.branch_id,
    p.distance_m,
    p.late_minutes,
    p.early_minutes
  );
}

export async function markSelfPunch(who: Principal, date: string) {
  if (!(await hasColumn('hr_attendance_records', 'self_punch'))) return;
  await prisma.$executeRawUnsafe(
    `UPDATE hr_attendance_records SET self_punch = 1
      WHERE user_source = ? AND user_id = ? AND attendance_date = ?`,
    who.source,
    who.id,
    date
  );
}

export function isDuplicate(err: any): boolean {
  const msg = String(err?.message || '');
  return err?.code === 'ER_DUP_ENTRY' || err?.errno === 1062 || /Duplicate entry/i.test(msg);
}

async function pendingUsed(who: Principal, year: number): Promise<Record<string, number>> {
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

export interface LeaveBalanceRow {
  key: string;
  label: string;
  allocated: number | null;
  approved: number;
  pending: number;
  available: number | null;
  unlimited: boolean;
  configured: boolean;
}

export async function leaveBalances(
  who: Principal,
  year: number
): Promise<{
  year: number;
  quotas_ready: boolean;
  rows: LeaveBalanceRow[];
}> {
  const quotasReady = await hasTable('hr_leave_quotas');
  const [approved, pending, company, personal] = await Promise.all([
    leaveUsed(who, year),
    pendingUsed(who, year),
    (async () => {
      const map = new Map<string, { allocated: number; unlimited: boolean }>();
      if (!quotasReady) return map;
      const rows: any[] = await prisma.$queryRawUnsafe(
        `SELECT leave_type, allocated, unlimited FROM hr_leave_quotas WHERE year = ?`,
        year
      );
      for (const r of rows) {
        map.set(String(r.leave_type), {
          allocated: Number(r.allocated) || 0,
          unlimited: Number(r.unlimited) === 1,
        });
      }
      return map;
    })(),
    (async () => {
      const map = new Map<string, number>();
      if (!(await hasTable('hr_leave_allocations'))) return map;
      const rows: any[] = await prisma.$queryRawUnsafe(
        `SELECT leave_type, allocated FROM hr_leave_allocations
          WHERE user_source = ? AND user_id = ? AND year = ?`,
        who.source,
        who.id,
        year
      );
      for (const r of rows) map.set(String(r.leave_type), Number(r.allocated) || 0);
      return map;
    })(),
  ]);
  const rows = LEAVE_TYPES.map((t) => {
    const co = company.get(t.key);
    const unlimited = UNLIMITED_LEAVE_TYPES.has(t.key) || Boolean(co?.unlimited);
    const hasPersonal = personal.has(t.key);
    const configured = unlimited || hasPersonal || Boolean(co);
    const allocated = unlimited
      ? null
      : hasPersonal
        ? personal.get(t.key)!
        : co
          ? co.allocated
          : null;
    const d = leaveBalanceDecision({
      leaveType: t.key,
      unlimited,
      configured,
      allocated,
      approvedDays: approved[t.key] ?? 0,
      pendingDays: pending[t.key] ?? 0,
      requestedDays: 0,
    });
    return {
      key: t.key,
      label: t.label,
      allocated: d.allocated,
      approved: round1(approved[t.key] ?? 0),
      pending: round1(pending[t.key] ?? 0),
      available: d.available,
      unlimited,
      configured: d.configured,
    };
  });
  return { year, quotas_ready: quotasReady, rows };
}

export async function assertLeaveBalance(
  who: Principal,
  leaveType: string,
  year: number,
  requestedDays: number
) {
  if (!(await hasTable('hr_leave_quotas'))) return { enforced: false as const };
  const pack = await leaveBalances(who, year);
  const row = pack.rows.find((r) => r.key === leaveType);
  const d = leaveBalanceDecision({
    leaveType,
    unlimited: row?.unlimited,
    configured: Boolean(row?.configured),
    allocated: row?.allocated ?? null,
    approvedDays: row?.approved ?? 0,
    pendingDays: row?.pending ?? 0,
    requestedDays,
  });
  if (!d.ok) {
    const label = row?.label || leaveType;
    const message =
      d.message === 'Leave quota is not set for this type. Ask HR to set it before applying.'
        ? `Leave quota is not set for ${label}. Ask HR to set it before applying.`
        : d.message || 'This leave request cannot be saved.';
    throw new HttpError(400, message, d.configured ? 'INSUFFICIENT_LEAVE' : 'QUOTA_NOT_SET');
  }
  return { enforced: true as const, available: d.available };
}

export async function saveCompanyQuotas(
  year: number,
  items: { leave_type: string; allocated: number; unlimited: boolean }[],
  actor: Principal
) {
  for (const it of items) {
    await prisma.$executeRawUnsafe(
      `INSERT INTO hr_leave_quotas (leave_type, year, allocated, unlimited, updated_by_source, updated_by_id)
       VALUES (?,?,?,?,?,?)
       ON DUPLICATE KEY UPDATE allocated = VALUES(allocated), unlimited = VALUES(unlimited),
         updated_by_source = VALUES(updated_by_source), updated_by_id = VALUES(updated_by_id)`,
      it.leave_type,
      year,
      it.allocated,
      it.unlimited ? 1 : 0,
      actor.source,
      actor.id
    );
  }
}

export async function saveAllocation(
  who: Principal,
  leaveType: string,
  year: number,
  allocated: number | null,
  actor: Principal
) {
  if (!(await hasTable('hr_leave_allocations'))) return false;
  if (allocated == null) {
    await prisma.$executeRawUnsafe(
      `DELETE FROM hr_leave_allocations WHERE user_source=? AND user_id=? AND leave_type=? AND year=?`,
      who.source,
      who.id,
      leaveType,
      year
    );
    return true;
  }
  await prisma.$executeRawUnsafe(
    `INSERT INTO hr_leave_allocations
       (user_source, user_id, leave_type, year, allocated, updated_by_source, updated_by_id)
     VALUES (?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE allocated = VALUES(allocated),
       updated_by_source = VALUES(updated_by_source), updated_by_id = VALUES(updated_by_id)`,
    who.source,
    who.id,
    leaveType,
    year,
    allocated,
    actor.source,
    actor.id
  );
  return true;
}

export interface NoticeInput {
  kind: string;
  title: string;
  body?: string | null;
  href?: string | null;
  ref_type?: string | null;
  ref_id?: number | null;
}

export async function notifyUser(who: Principal, notice: NoticeInput) {
  if (!(await hasTable('hr_notifications'))) return;
  await prisma.$executeRawUnsafe(
    `INSERT INTO hr_notifications (user_source, user_id, kind, title, body, href, ref_type, ref_id)
     VALUES (?,?,?,?,?,?,?,?)`,
    who.source,
    who.id,
    notice.kind.slice(0, 40),
    notice.title.slice(0, 160),
    notice.body ? notice.body.slice(0, 500) : null,
    notice.href ? notice.href.slice(0, 200) : null,
    notice.ref_type ?? null,
    notice.ref_id ?? null
  );
}

/**
 * `note` is the message. It must not be named `n`: that name is the numeric
 * row helper above, and shadowing it made reviewer ids NaN.
 */
export async function notifyLeaveReviewers(applicant: Principal, note: NoticeInput) {
  if (!(await hasTable('hr_notifications'))) return;
  const targets = new Map<string, Principal>();
  try {
    const staff = await loadOne(applicant);
    const src = staff?.reporting_manager_source;
    const id = staff?.reporting_manager_id;
    if ((src === 'users' || src === 'staff_users') && id) {
      targets.set(`${src}:${id}`, { source: src, id });
    }
  } catch {
    /* manager lookup is optional */
  }
  if (await hasTable('rbac_user_access')) {
    try {
      const rows: any[] = await prisma.$queryRawUnsafe(
        `SELECT user_source, user_id FROM rbac_user_access WHERE role_id IN (1, 2, 14) LIMIT 40`
      );
      for (const r of rows) {
        if (r.user_source === 'users' || r.user_source === 'staff_users') {
          const person: Principal = { source: r.user_source, id: n(r.user_id) };
          targets.set(pkey(person), person);
        }
      }
    } catch {
      /* reviewers stay as the manager only */
    }
  }
  targets.delete(pkey(applicant));
  for (const person of targets.values()) {
    try {
      await notifyUser(person, note);
    } catch {
      /* one bad row must not stop the others */
    }
  }
}

export async function listNotifications(who: Principal, limit = 50) {
  if (!(await hasTable('hr_notifications'))) return [];
  const rows: any[] = await prisma.$queryRawUnsafe(
    `SELECT id, kind, title, body, href, ref_type, ref_id,
            DATE_FORMAT(read_at,'%Y-%m-%dT%H:%i:%s.000Z') read_at,
            DATE_FORMAT(created_at,'%Y-%m-%dT%H:%i:%s.000Z') created_at
       FROM hr_notifications
      WHERE user_source = ? AND user_id = ?
      ORDER BY id DESC LIMIT ?`,
    who.source,
    who.id,
    Math.min(100, Math.max(1, limit))
  );
  return rows.map((r) => ({
    id: n(r.id),
    kind: String(r.kind),
    title: String(r.title),
    body: s(r.body),
    href: s(r.href),
    ref_type: s(r.ref_type),
    ref_id: r.ref_id == null ? null : n(r.ref_id),
    read_at: s(r.read_at),
    created_at: String(r.created_at),
    unread: r.read_at == null,
  }));
}

export async function unreadCount(who: Principal): Promise<number> {
  if (!(await hasTable('hr_notifications'))) return 0;
  const rows: any[] = await prisma.$queryRawUnsafe(
    `SELECT COUNT(*) c FROM hr_notifications WHERE user_source = ? AND user_id = ? AND read_at IS NULL`,
    who.source,
    who.id
  );
  return n(rows[0]?.c) || 0;
}

export async function markNotificationRead(who: Principal, id: number | 'all') {
  if (!(await hasTable('hr_notifications'))) return;
  if (id === 'all') {
    await prisma.$executeRawUnsafe(
      `UPDATE hr_notifications SET read_at = UTC_TIMESTAMP(3)
        WHERE user_source = ? AND user_id = ? AND read_at IS NULL`,
      who.source,
      who.id
    );
    return;
  }
  await prisma.$executeRawUnsafe(
    `UPDATE hr_notifications SET read_at = UTC_TIMESTAMP(3)
      WHERE id = ? AND user_source = ? AND user_id = ? AND read_at IS NULL`,
    id,
    who.source,
    who.id
  );
}

export interface DocPublic {
  id: number;
  user_source: UserSource;
  user_id: number;
  doc_type: string;
  title: string;
  number_masked: string | null;
  has_file: boolean;
  mime: string | null;
  size_bytes: number | null;
  status: 'pending' | 'verified';
  verified_by_name: string | null;
  verified_at: string | null;
  created_at: string;
}

const DOC_COLS = `id, user_source, user_id, doc_type, title, doc_number, file_name, mime, size_bytes, status,
  verified_by_name, DATE_FORMAT(verified_at,'%Y-%m-%dT%H:%i:%s.000Z') verified_at,
  DATE_FORMAT(created_at,'%Y-%m-%dT%H:%i:%s.000Z') created_at`;

function mapDoc(r: any): DocPublic {
  return {
    id: n(r.id),
    user_source: r.user_source,
    user_id: n(r.user_id),
    doc_type: String(r.doc_type),
    title: String(r.title || docTypeLabel(String(r.doc_type))),
    number_masked: maskIdentity(String(r.doc_type), r.doc_number),
    has_file: Boolean(r.file_name),
    mime: s(r.mime),
    size_bytes: r.size_bytes == null ? null : n(r.size_bytes),
    status: r.status === 'verified' ? 'verified' : 'pending',
    verified_by_name: s(r.verified_by_name),
    verified_at: s(r.verified_at),
    created_at: String(r.created_at),
  };
}

export async function listDocuments(who?: Principal): Promise<DocPublic[]> {
  if (!(await hasTable('hr_employee_documents'))) return [];
  const rows: any[] = who
    ? await prisma.$queryRawUnsafe(
        `SELECT ${DOC_COLS} FROM hr_employee_documents
          WHERE user_source = ? AND user_id = ? ORDER BY id DESC LIMIT 100`,
        who.source,
        who.id
      )
    : await prisma.$queryRawUnsafe(
        `SELECT ${DOC_COLS} FROM hr_employee_documents
          ORDER BY (status = 'pending') DESC, id DESC LIMIT 300`
      );
  return rows.map(mapDoc);
}

export async function documentFile(id: number, who?: Principal) {
  if (!(await hasTable('hr_employee_documents'))) return null;
  const rows: any[] = who
    ? await prisma.$queryRawUnsafe(
        `SELECT id, file_name, mime FROM hr_employee_documents WHERE id = ? AND user_source = ? AND user_id = ?`,
        id,
        who.source,
        who.id
      )
    : await prisma.$queryRawUnsafe(
        `SELECT id, file_name, mime FROM hr_employee_documents WHERE id = ?`,
        id
      );
  if (!rows[0]) return null;
  return { id: n(rows[0].id), file_name: s(rows[0].file_name), mime: s(rows[0].mime) };
}

export async function insertDocument(
  who: Principal,
  input: {
    doc_type: string;
    title: string;
    doc_number: string | null;
    file_name: string;
    mime: string;
    size: number;
  },
  actor: Principal
) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      `INSERT INTO hr_employee_documents
         (user_source, user_id, doc_type, title, doc_number, file_name, mime, size_bytes, status,
          uploaded_by_source, uploaded_by_id)
       VALUES (?,?,?,?,?,?,?,?,'pending',?,?)`,
      who.source,
      who.id,
      input.doc_type,
      input.title.slice(0, 150),
      input.doc_number,
      input.file_name,
      input.mime,
      input.size,
      actor.source,
      actor.id
    );
    const rows: any[] = await tx.$queryRawUnsafe(`SELECT LAST_INSERT_ID() AS id`);
    return n(rows[0]?.id) as number;
  });
}

export async function verifyDocument(id: number, actor: Principal, name: string) {
  const changed: any = await prisma.$executeRawUnsafe(
    `UPDATE hr_employee_documents
        SET status = 'verified', verified_by_source = ?, verified_by_id = ?, verified_by_name = ?,
            verified_at = UTC_TIMESTAMP(3)
      WHERE id = ? AND status = 'pending'`,
    actor.source,
    actor.id,
    name.slice(0, 150),
    id
  );
  return Number(changed) > 0;
}

export function knownDocType(key: string): boolean {
  return DOC_TYPES.some((d) => d.key === key);
}

export async function companyQuotaYear(year: number) {
  if (!(await hasTable('hr_leave_quotas'))) return [];
  const rows: any[] = await prisma.$queryRawUnsafe(
    `SELECT leave_type, allocated, unlimited FROM hr_leave_quotas WHERE year = ?`,
    year
  );
  return rows.map((r) => ({
    leave_type: String(r.leave_type),
    allocated: Number(r.allocated) || 0,
    unlimited: Number(r.unlimited) === 1,
  }));
}

export function currentYear(): number {
  return Number(todayIST().slice(0, 4));
}
