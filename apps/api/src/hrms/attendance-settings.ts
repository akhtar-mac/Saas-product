import { prisma } from '../config/db.js';
import { hasColumn, hasTable } from '../rbac/schema-features.js';
import { canonicalIp, clientIpFromRequest } from './office-network.js';

export interface AttendancePolicy {
  require_location: boolean;
  allow_office_network: boolean;
}

const DEFAULT_POLICY: AttendancePolicy = {
  require_location: false,
  allow_office_network: true,
};

export async function readAttendancePolicy(): Promise<AttendancePolicy> {
  if (!(await hasTable('hr_attendance_settings'))) return DEFAULT_POLICY;
  const rows: any[] = await prisma.$queryRawUnsafe(
    `SELECT require_location, allow_office_network FROM hr_attendance_settings WHERE id = 1 LIMIT 1`
  );
  if (!rows[0]) return DEFAULT_POLICY;
  return {
    require_location: Number(rows[0].require_location) === 1,
    allow_office_network: Number(rows[0].allow_office_network) !== 0,
  };
}

export async function saveAttendancePolicy(
  patch: Partial<AttendancePolicy>
): Promise<AttendancePolicy> {
  const current = await readAttendancePolicy();
  const next = {
    require_location: patch.require_location ?? current.require_location,
    allow_office_network: patch.allow_office_network ?? current.allow_office_network,
  };
  if (!(await hasTable('hr_attendance_settings'))) return next;
  await prisma.$executeRawUnsafe(
    `INSERT INTO hr_attendance_settings (id, require_location, allow_office_network)
     VALUES (1, ?, ?)
     ON DUPLICATE KEY UPDATE require_location = VALUES(require_location),
       allow_office_network = VALUES(allow_office_network)`,
    next.require_location ? 1 : 0,
    next.allow_office_network ? 1 : 0
  );
  return next;
}

export function parseOfficeNetworks(raw: unknown): string[] {
  return String(raw || '')
    .split(/[,\s]+/)
    .map((ip) => canonicalIp(ip))
    .filter((ip): ip is string => Boolean(ip));
}

export async function branchOfficeNetworks(branchId: number | null | undefined): Promise<string[]> {
  if (!branchId || !(await hasColumn('hr_branches', 'office_networks'))) return [];
  const rows: any[] = await prisma.$queryRawUnsafe(
    `SELECT office_networks FROM hr_branches WHERE id = ? LIMIT 1`,
    branchId
  );
  return parseOfficeNetworks(rows[0]?.office_networks);
}

export function requestMatchesOfficeNetwork(
  req: {
    headers?: Record<string, unknown> | null;
    ip?: string | null;
    socket?: { remoteAddress?: string | null } | null;
  },
  networks: string[]
): boolean {
  const ip = canonicalIp(clientIpFromRequest(req));
  if (!ip) return false;
  return networks.includes(ip);
}
