import { describe, expect, it } from 'vitest';
import { DEFAULT_OFFICE_BRANCHES, OFFICE_RADIUS_M, readCoords } from './attendance-core';
import {
  DEFAULT_OFFICE_NETWORKS,
  clientIpFromRequest,
  decidePunchLocation,
  matchOfficeNetwork,
  mergeOfficeNetworks,
  normalizeIp,
} from './office-network';
import { TASK_ASSIGNEE_NAME_SQL, TASK_ASSIGNEE_SEARCH_SQL } from '../utils/task-assignee-name';

const offices = DEFAULT_OFFICE_BRANCHES.map((b) => ({ ...b }));
const networks = mergeOfficeNetworks(DEFAULT_OFFICE_NETWORKS);

function coarsePune() {
  const parsed = readCoords(18.5514, 73.8219, 200000);
  if (!parsed.ok) throw new Error(parsed.message);
  return parsed;
}

function usableCsn() {
  const parsed = readCoords(19.849027, 75.3490374, 136);
  if (!parsed.ok) throw new Error(parsed.message);
  return parsed;
}

describe('client IP from the reverse proxy', () => {
  it('prefers X-Real-IP set by Hostinger CDN', () => {
    expect(
      clientIpFromRequest({
        headers: {
          'x-real-ip': '223.233.87.39',
          'x-forwarded-for': '1.2.3.4, 223.233.87.39',
        },
        ip: '127.0.0.1',
      })
    ).toBe('223.233.87.39');
  });

  it('uses the last X-Forwarded-For hop and ignores a spoofed first hop', () => {
    expect(
      clientIpFromRequest({
        headers: { 'x-forwarded-for': '223.233.87.39, 198.51.100.20' },
      })
    ).toBe('198.51.100.20');
  });

  it('does not treat a client-supplied first hop as the office IP', () => {
    const ip = clientIpFromRequest({
      headers: { 'x-forwarded-for': '223.233.87.39, 203.0.113.9' },
    });
    expect(matchOfficeNetwork(ip, networks)).toBeNull();
  });

  it('normalizes IPv4-mapped IPv6 addresses', () => {
    expect(normalizeIp('::ffff:223.233.87.39')).toBe('223.233.87.39');
  });
});

describe('anywhere attendance punches', () => {
  it('keeps the Deolai office pin on record', () => {
    expect(OFFICE_RADIUS_M).toBe(50);
    expect(DEFAULT_OFFICE_BRANCHES[0]).toMatchObject({
      lat: 19.84935972528055,
      lng: 75.3484129076178,
    });
  });

  it('accepts a coarse punch from any IP without saving the Pune guess', () => {
    const parsed = coarsePune();
    expect(parsed.coords).toBeNull();
    const decision = decidePunchLocation({
      parsed,
      clientIp: '203.0.113.9',
      networks,
      branches: offices,
      requireLocation: true,
      enforceGeofence: true,
    });
    expect(decision.ok).toBe(true);
    if (decision.ok) {
      expect(decision.coords).toBeNull();
      expect(decision.viaOfficeNetwork).toBe(false);
      expect(decision.address).toBe('Exact location was not available');
      expect(decision.address).not.toMatch(/18\.5514/);
    }
  });

  it('does not treat Jalna as an attendance restriction', () => {
    expect(DEFAULT_OFFICE_NETWORKS.some((row) => row.ip.includes('2401:4900'))).toBe(false);
    const decision = decidePunchLocation({
      parsed: coarsePune(),
      clientIp: '2401:4900:881f:9fd0:61f4:d471:20dd:cffd',
      networks,
      branches: offices,
      requireLocation: true,
      enforceGeofence: true,
    });
    expect(decision.ok).toBe(true);
  });

  it('lets a real CSN GPS punch through and keeps the saved coordinates', () => {
    const decision = decidePunchLocation({
      parsed: usableCsn(),
      clientIp: '203.0.113.9',
      networks,
      branches: offices,
      requireLocation: true,
      enforceGeofence: true,
    });
    expect(decision.ok).toBe(true);
    if (decision.ok) {
      expect(decision.coords).toMatchObject({ lat: 19.849027, lng: 75.3490374 });
    }
  });

  it('saves a punch when the browser sent no location', () => {
    const parsed = readCoords(null, null, null);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const decision = decidePunchLocation({
      parsed,
      clientIp: '203.0.113.9',
      networks,
      branches: offices,
      requireLocation: true,
      enforceGeofence: true,
    });
    expect(decision.ok).toBe(true);
    if (decision.ok) {
      expect(decision.coords).toBeNull();
      expect(decision.address).toBe('Exact location was not available');
    }
  });

  it('lets a usable GPS punch from outside Deolai through', () => {
    const parsed = readCoords(18.5514, 73.8219, 40);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const decision = decidePunchLocation({
      parsed,
      clientIp: '203.0.113.9',
      networks,
      branches: offices,
      requireLocation: true,
      enforceGeofence: true,
    });
    expect(decision.ok).toBe(true);
    if (decision.ok) {
      expect(decision.coords).toMatchObject({ lat: 18.5514, lng: 73.8219, accuracy: 40 });
      expect(decision.fence.inside).toBe(false);
    }
  });
});

describe('assignee-name SQL stays unchanged', () => {
  it('keeps COALESCE(u.username, su.name) on the task list', () => {
    expect(TASK_ASSIGNEE_NAME_SQL).toBe(
      `COALESCE(u.username, su.name, CONCAT('User #', ta.assign_to))`
    );
    expect(TASK_ASSIGNEE_SEARCH_SQL).toBe(`COALESCE(u.username, su.name)`);
  });
});
