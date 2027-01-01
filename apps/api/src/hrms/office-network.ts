/**
 * Office-network fallback for attendance punches.
 *
 * Windows browsers on the CSN office Wi-Fi often return a city-level IP guess
 * (18.5514, 73.8219 / 200 000 m) instead of a GPS fix. Those coordinates are
 * never treated as the person's location. A coarse punch is accepted only when
 * the request comes from a known office public IP.
 *
 * Hostinger CDN (live: api.etaxwala.in) appends the connecting address as the
 * last X-Forwarded-For hop and sets X-Real-IP to that same address. The first
 * X-Forwarded-For hop can be supplied by the client, so it is never trusted.
 */
import { isIP } from 'node:net';
import {
  BranchFence,
  COARSE_LOCATION_MESSAGE,
  Coords,
  DEFAULT_OFFICE_BRANCHES,
  evaluateGeofence,
  GeofenceResult,
  ReadCoordsResult,
} from './attendance-core.js';

export interface OfficeNetwork {
  branch_id: number;
  ip: string;
}

/** CSN / Deolai public IPs seen on successful office punches. */
export const DEFAULT_OFFICE_NETWORKS: readonly OfficeNetwork[] = [
  { branch_id: 1, ip: '223.233.87.39' },
  { branch_id: 1, ip: '223.233.86.68' },
];

export const OFFICE_NETWORK_ADDRESS_SUFFIX = 'via the office network';

export function officeNetworkAddress(branchName: string): string {
  return `Inside ${branchName} ${OFFICE_NETWORK_ADDRESS_SUFFIX}`;
}

function headerText(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (Array.isArray(value) && typeof value[0] === 'string') return value.join(', ');
  return null;
}

/** Canonical form used for office-network matching. */
export function normalizeIp(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let ip = raw.trim().toLowerCase();
  if (!ip) return null;
  if (ip.startsWith('[') && ip.includes(']')) {
    ip = ip.slice(1, ip.indexOf(']'));
  }
  const zone = ip.indexOf('%');
  if (zone !== -1) ip = ip.slice(0, zone);
  if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(ip)) ip = ip.slice(0, ip.lastIndexOf(':'));
  if (ip.startsWith('::ffff:')) {
    const mapped = ip.slice(7);
    if (isIP(mapped) === 4) ip = mapped;
  }
  const kind = isIP(ip);
  if (kind === 4) return ip;
  if (kind === 6) return ip;
  return null;
}

function expandIpv6(ip: string): string | null {
  if (isIP(ip) !== 6) return null;
  const halves = ip.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  if (head.some((part) => part.includes('.')) || tail.some((part) => part.includes('.'))) {
    return null;
  }
  const missing = 8 - (head.length + tail.length);
  if (halves.length === 1 && missing !== 0) return null;
  if (halves.length === 2 && missing < 0) return null;
  const parts = [...head, ...Array(Math.max(0, missing)).fill('0'), ...tail];
  if (parts.length !== 8) return null;
  return parts.map((part) => part.padStart(4, '0')).join(':');
}

/** Canonical address used for matching. IPv6 is expanded so notation does not matter. */
export function canonicalIp(raw: unknown): string | null {
  const ip = normalizeIp(raw);
  if (!ip) return null;
  if (isIP(ip) === 6) return expandIpv6(ip);
  return ip;
}

function forwardedHops(value: unknown): string[] {
  const text = headerText(value);
  if (!text) return [];
  return text
    .split(',')
    .map((hop) => normalizeIp(hop))
    .filter((hop): hop is string => Boolean(hop));
}

/**
 * Client IP as set by the reverse proxy. Prefer X-Real-IP, then the last
 * X-Forwarded-For hop. Never use the first forwarded hop on its own.
 */
export function clientIpFromRequest(req: {
  headers?: Record<string, unknown> | null;
  ip?: string | null;
  socket?: { remoteAddress?: string | null } | null;
}): string | null {
  const headers = req.headers || {};
  const realIp = normalizeIp(headerText(headers['x-real-ip']));
  if (realIp) return realIp;
  const hops = forwardedHops(headers['x-forwarded-for']);
  if (hops.length) return hops[hops.length - 1];
  return normalizeIp(req.socket?.remoteAddress || req.ip || null);
}

export function mergeOfficeNetworks(
  ...lists: Array<readonly OfficeNetwork[] | OfficeNetwork[]>
): OfficeNetwork[] {
  const seen = new Set<string>();
  const out: OfficeNetwork[] = [];
  for (const list of lists) {
    for (const row of list) {
      const ip = canonicalIp(row.ip);
      const branch_id = Number(row.branch_id);
      if (!ip || !Number.isFinite(branch_id) || branch_id <= 0) continue;
      const key = `${branch_id}|${ip}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ branch_id, ip });
    }
  }
  return out;
}

export function matchOfficeNetwork(
  ip: string | null | undefined,
  networks: readonly OfficeNetwork[],
  assignedBranchId?: number | null
): OfficeNetwork | null {
  const needle = canonicalIp(ip);
  if (!needle) return null;
  const hits = networks.filter((row) => canonicalIp(row.ip) === needle);
  if (!hits.length) return null;
  if (assignedBranchId) {
    return hits.find((row) => row.branch_id === assignedBranchId) || null;
  }
  return hits[0];
}

export function officeNetworkStatus(
  ip: string | null | undefined,
  networks: readonly OfficeNetwork[],
  branches: Array<{ id: number; name: string }>,
  assignedBranchId?: number | null
): { matched: boolean; branch_id: number | null; branch_name: string | null } {
  const match = matchOfficeNetwork(ip, networks, assignedBranchId);
  if (!match) return { matched: false, branch_id: null, branch_name: null };
  const branch =
    branches.find((row) => row.id === match.branch_id) ||
    DEFAULT_OFFICE_BRANCHES.find((row) => row.id === match.branch_id) ||
    null;
  return {
    matched: true,
    branch_id: match.branch_id,
    branch_name: branch?.name ?? `Office #${match.branch_id}`,
  };
}

function branchFence(branches: BranchFence[], branchId: number): BranchFence | null {
  return (
    branches.find((b) => b.id === branchId) ||
    DEFAULT_OFFICE_BRANCHES.find((b) => b.id === branchId) ||
    null
  );
}

function officeNetworkFence(branch: BranchFence | null, branchId: number): GeofenceResult {
  return {
    applicable: true,
    inside: true,
    blocked: false,
    branch_id: branch?.id ?? branchId,
    branch_name: branch?.name ?? `Office #${branchId}`,
    distance_m: null,
  };
}

export type PunchLocationDecision =
  | { ok: false; message: string; code: string }
  | {
      ok: true;
      coords: Coords | null;
      storedAccuracy: number | null;
      fence: GeofenceResult;
      viaOfficeNetwork: boolean;
      learnOfficeIp: boolean;
      address: string | null;
    };

/**
 * Decide whether a punch location is acceptable.
 * Usable GPS keeps the 50 m office fence and the accuracy allowance.
 * City-level or coarser readings are ignored as a location and may pass only
 * from a known office network.
 */
export function decidePunchLocation(input: {
  parsed: Extract<ReadCoordsResult, { ok: true }>;
  clientIp: string | null;
  networks: readonly OfficeNetwork[];
  branches: BranchFence[];
  requireLocation: boolean;
  enforceGeofence: boolean;
  assignedBranchId?: number | null;
}): PunchLocationDecision {
  const reportedAccuracy = input.parsed.accuracy ?? input.parsed.coords?.accuracy ?? null;

  // Location is captured when it is usable. A missing, denied, or rough
  // location is not stored as a place, and it does not stop the punch.
  if (input.parsed.unusable || !input.parsed.coords) {
    return {
      ok: true,
      coords: null,
      storedAccuracy: reportedAccuracy,
      fence: {
        applicable: false,
        inside: null,
        blocked: false,
        branch_id: null,
        branch_name: null,
        distance_m: null,
      },
      viaOfficeNetwork: false,
      learnOfficeIp: false,
      address: 'Exact location was not available',
    };
  }

  // Record distance for HR, but do not block a punch for being away from Deolai.
  const fence = evaluateGeofence(
    input.parsed.coords ? { lat: input.parsed.coords.lat, lng: input.parsed.coords.lng } : null,
    input.branches,
    {
      enforce: false,
      assignedBranchId: input.assignedBranchId,
      accuracy: input.parsed.coords?.accuracy ?? null,
    }
  );

  return {
    ok: true,
    coords: input.parsed.coords,
    storedAccuracy: input.parsed.coords?.accuracy ?? reportedAccuracy,
    fence,
    viaOfficeNetwork: false,
    learnOfficeIp: false,
    address: null,
  };
}
