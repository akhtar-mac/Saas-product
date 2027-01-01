import { describe, expect, it } from 'vitest';
import {
  INSUFFICIENT_LEAVE_BALANCE,
  DEFAULT_OFFICE_BRANCHES,
  isAttendanceOffice,
  distanceMeters,
  earlyMinutes,
  evaluateGeofence,
  lateMinutes,
  leaveBalanceDecision,
  locationGate,
  maskIdentity,
  punchDecision,
  readCoords,
  sessionFromPunches,
} from './attendance-core';
import { coordinateAddress, parseGoogleGeocode, parseNominatim, reverseGeocode } from './geocode';

describe('punch rules', () => {
  it('allows the first check-in and blocks a second one', () => {
    expect(punchDecision({ checkIn: false, checkOut: false }, 'in').ok).toBe(true);
    const again = punchDecision({ checkIn: true, checkOut: false }, 'in');
    expect(again.ok).toBe(false);
    if (!again.ok) expect(again.message).toMatch(/already checked in/i);
  });
  it('blocks check-out until check-in, then blocks a second check-out', () => {
    expect(punchDecision({ checkIn: false, checkOut: false }, 'out').ok).toBe(false);
    expect(punchDecision({ checkIn: true, checkOut: false }, 'out').ok).toBe(true);
    expect(punchDecision({ checkIn: true, checkOut: true }, 'out').ok).toBe(false);
    expect(punchDecision({ checkIn: true, checkOut: true }, 'in').ok).toBe(false);
  });
  it('describes the open session', () => {
    expect(sessionFromPunches([]).state).toBe('not_checked_in');
    expect(sessionFromPunches([{ type: 'in' }])).toMatchObject({ state: 'present', open: true });
    expect(sessionFromPunches([{ type: 'in' }, { type: 'out' }]).open).toBe(false);
  });
});

describe('location gate', () => {
  it('blocks a punch when location is required and missing', () => {
    const g = locationGate(true, null);
    expect(g.ok).toBe(false);
    if (!g.ok) expect(g.code).toBe('LOCATION_REQUIRED');
  });
  it('allows a punch without location when the office has switched the rule off', () => {
    expect(locationGate(false, null).ok).toBe(true);
  });
  it('treats a half-sent coordinate as no location', () => {
    const half = readCoords(18.5, null, null);
    expect(half.ok).toBe(true);
    if (half.ok) expect(half.coords).toBeNull();
    const ok = readCoords('18.544577', '75.742184', '12');
    expect(ok.ok).toBe(true);
    if (ok.ok && ok.coords) expect(ok.coords.accuracy).toBe(12);
  });
  it('keeps a phone-quality office fix', () => {
    const ok = readCoords(19.849, 75.349, 140);
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.unusable).toBe(false);
      expect(ok.coords).toMatchObject({ lat: 19.849, lng: 75.349, accuracy: 140 });
    }
  });
  it('does not store the repeated Pune IP point with 200 km accuracy', () => {
    const parsed = readCoords(18.5514, 73.8219, 200000);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.unusable).toBe(true);
      expect(parsed.coords).toBeNull();
    }
    expect(locationGate(true, null).ok).toBe(false);
  });
  it('does not call a 200 km IP accuracy corrupt', () => {
    const parsed = readCoords(18.5514, 73.8219, 200000);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) expect(parsed.message).not.toMatch(/accuracy looks wrong/i);
  });
  it('does not store a 50 km city-level guess', () => {
    const parsed = readCoords(21.2296, 78.9153, 50000);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.unusable).toBe(true);
      expect(parsed.coords).toBeNull();
    }
  });
  it('still blocks a punch when location is required and the browser sent nothing', () => {
    const parsed = readCoords(null, null, null);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.unusable).toBe(false);
    const g = locationGate(true, null);
    expect(g.ok).toBe(false);
  });
  it('treats a missing coordinate pair with coarse accuracy as unusable, not denied', () => {
    const parsed = readCoords(null, null, 200000);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.coords).toBeNull();
      expect(parsed.unusable).toBe(true);
    }
  });
  it('keeps a valid location when the accuracy value is corrupt', () => {
    const neg = readCoords(18.55, 73.82, -1);
    const bad = readCoords(18.55, 73.82, 'nope');
    expect(neg.ok).toBe(true);
    expect(bad.ok).toBe(true);
    if (neg.ok) expect(neg.coords).toMatchObject({ lat: 18.55, lng: 73.82, accuracy: null });
    if (bad.ok) expect(bad.coords).toMatchObject({ lat: 18.55, lng: 73.82, accuracy: null });
  });
});

describe('geofence', () => {
  const office = { id: 1, name: 'Main Branch', lat: 18.52, lng: 73.85, radius_m: 100 };
  it('is not applied when no office is configured', () => {
    const r = evaluateGeofence({ lat: 18.52, lng: 73.85 }, [], { enforce: true });
    expect(r.applicable).toBe(false);
    expect(r.blocked).toBe(false);
  });
  it('measures about 111 m per 0.001 degree of latitude', () => {
    const d = distanceMeters({ lat: 18.52, lng: 73.85 }, { lat: 18.521, lng: 73.85 });
    expect(d).toBeGreaterThan(100);
    expect(d).toBeLessThan(120);
  });
  it('lets a punch inside the radius through', () => {
    const r = evaluateGeofence({ lat: 18.5204, lng: 73.85 }, [office], { enforce: true });
    expect(r.inside).toBe(true);
    expect(r.blocked).toBe(false);
    expect(r.branch_name).toBe('Main Branch');
  });
  it('blocks a punch outside the radius only when HR enforces the fence', () => {
    const far = { lat: 18.53, lng: 73.85 };
    const blocked = evaluateGeofence(far, [office], { enforce: true });
    expect(blocked.inside).toBe(false);
    expect(blocked.blocked).toBe(true);
    expect(blocked.message).toMatch(/outside the office area/);
    const recorded = evaluateGeofence(far, [office], { enforce: false });
    expect(recorded.blocked).toBe(false);
    expect(recorded.inside).toBe(false);
    expect(recorded.distance_m).toBeGreaterThan(100);
  });
  it('uses only the branch assigned to the employee', () => {
    const other = { id: 2, name: 'Pune', lat: 18.53, lng: 73.85, radius_m: 500 };
    const r = evaluateGeofence({ lat: 18.53, lng: 73.85 }, [office, other], {
      enforce: true,
      assignedBranchId: 1,
    });
    expect(r.blocked).toBe(true);
    expect(r.branch_name).toBe('Main Branch');
  });
  it('blocks an unusable location when the office geofence is enforced', () => {
    const r = evaluateGeofence(null, [office], { enforce: true });
    expect(r.blocked).toBe(true);
  });
  it('keeps a real CSN office punch that is 74 m away when GPS accuracy is 136 m', () => {
    const offices = DEFAULT_OFFICE_BRANCHES.map((b) => ({ ...b }));
    const strict = evaluateGeofence({ lat: 19.849027, lng: 75.3490374 }, offices, {
      enforce: true,
    });
    expect(strict.inside).toBe(false);
    const allowed = evaluateGeofence({ lat: 19.849027, lng: 75.3490374 }, offices, {
      enforce: true,
      accuracy: 136,
    });
    expect(allowed.inside).toBe(true);
    expect(allowed.blocked).toBe(false);
    expect(allowed.branch_name).toBe('CSN Head Office');
  });
  it('filters Jalna and Ambad out of attendance offices', () => {
    expect(isAttendanceOffice({ name: 'CSN Head Office', address: 'Deolai Parisar, CSN' })).toBe(
      true
    );
    expect(isAttendanceOffice({ name: 'Ambad, Jalna', address: 'Jalna Road, Ambad' })).toBe(false);
  });
  it('does not treat Jalna or Ambad as an attendance office', () => {
    expect(DEFAULT_OFFICE_BRANCHES).toHaveLength(1);
    expect(DEFAULT_OFFICE_BRANCHES[0]).toMatchObject({
      name: 'CSN Head Office',
      lat: 19.84935972528055,
      lng: 75.3484129076178,
      radius_m: 50,
    });
    const offices = DEFAULT_OFFICE_BRANCHES.map((b) => ({ ...b }));
    const r = evaluateGeofence({ lat: 19.617943, lng: 75.797661 }, offices, {
      enforce: true,
      accuracy: 120,
    });
    expect(r.inside).toBe(false);
    expect(r.blocked).toBe(true);
  });
  it('does not treat the Pune IP point as the Deolai office', () => {
    const offices = DEFAULT_OFFICE_BRANCHES.map((b) => ({ ...b }));
    const r = evaluateGeofence({ lat: 18.5514, lng: 73.8219 }, offices, {
      enforce: true,
      accuracy: 200000,
    });
    expect(r.inside).toBe(false);
    expect(r.blocked).toBe(true);
  });
  it('does not trap someone whose assigned branch has no coordinates', () => {
    const r = evaluateGeofence({ lat: 18.52, lng: 73.85 }, [office], {
      enforce: true,
      assignedBranchId: 99,
    });
    expect(r.applicable).toBe(false);
    expect(r.blocked).toBe(false);
  });
});

describe('late and early against the shift', () => {
  it('counts late from the shift start once grace has passed', () => {
    expect(lateMinutes('09:30', '09:45', 15)).toBe(0);
    expect(lateMinutes('09:30', '09:46', 15)).toBe(16);
    expect(lateMinutes('09:30', '10:05', 15)).toBe(35);
  });
  it('counts early leave before shift end, inside the same grace', () => {
    expect(earlyMinutes('18:30', '18:20', 15)).toBe(0);
    expect(earlyMinutes('18:30', '18:14', 15)).toBe(16);
    expect(earlyMinutes('18:30', '18:30', 15)).toBe(0);
    expect(earlyMinutes('18:30', '19:00', 15)).toBe(0);
  });
  it('cannot tell early or late without a shift', () => {
    expect(lateMinutes(null, '10:00', 15)).toBeNull();
    expect(earlyMinutes(null, '17:00', 15)).toBeNull();
    expect(earlyMinutes('18:30', null, 15)).toBeNull();
  });
});

describe('leave balance', () => {
  it('blocks a request that would exceed the remaining balance', () => {
    const d = leaveBalanceDecision({
      leaveType: 'CL',
      configured: true,
      allocated: 12,
      approvedDays: 10,
      pendingDays: 1,
      requestedDays: 2,
    });
    expect(d.available).toBe(1);
    expect(d.ok).toBe(false);
    expect(d.message).toBe(INSUFFICIENT_LEAVE_BALANCE);
  });
  it('allows a request that fits, including a half day', () => {
    const d = leaveBalanceDecision({
      leaveType: 'SL',
      configured: true,
      allocated: 8,
      approvedDays: 7.5,
      pendingDays: 0,
      requestedDays: 0.5,
    });
    expect(d.ok).toBe(true);
    expect(d.available).toBe(0.5);
  });
  it('does not invent a balance when HR has not set a quota', () => {
    const d = leaveBalanceDecision({
      leaveType: 'BL',
      configured: false,
      allocated: null,
      approvedDays: 0,
      pendingDays: 0,
      requestedDays: 1,
    });
    expect(d.ok).toBe(false);
    expect(d.available).toBeNull();
    expect(d.message).toMatch(/not set/i);
  });
  it('does not limit leave without pay', () => {
    const d = leaveBalanceDecision({
      leaveType: 'LWP',
      configured: false,
      allocated: null,
      approvedDays: 40,
      pendingDays: 0,
      requestedDays: 5,
    });
    expect(d.ok).toBe(true);
    expect(d.unlimited).toBe(true);
  });
});

describe('identity masking and address fallback', () => {
  it('masks Aadhaar and PAN', () => {
    expect(maskIdentity('aadhaar', '1234 5678 9012')).toBe('XXXX XXXX 9012');
    expect(maskIdentity('pan', 'abcde1234f')).toBe('XXXXXX234F');
    expect(maskIdentity('aadhaar', '')).toBeNull();
  });
  it('reads a place name from provider payloads', () => {
    expect(parseNominatim({ display_name: 'Washi, Maharashtra, India' })).toMatch(/Washi/);
    expect(parseGoogleGeocode({ results: [{ formatted_address: 'Pune, India' }] })).toBe(
      'Pune, India'
    );
    expect(parseNominatim({})).toBeNull();
  });
  it('falls back to coordinates when lookup fails or is switched off', async () => {
    const off = await reverseGeocode(18.544577, 75.742184, { provider: 'none' });
    expect(off.fallback).toBe(true);
    expect(off.address).toBe(coordinateAddress(18.544577, 75.742184));
    const failed = await reverseGeocode(18.5, 73.8, {
      provider: 'nominatim',
      fetchImpl: (async () => {
        throw new Error('offline');
      }) as typeof fetch,
    });
    expect(failed.fallback).toBe(true);
    expect(failed.address).toBe(coordinateAddress(18.5, 73.8));
    const ok = await reverseGeocode(18.5, 73.8, {
      provider: 'nominatim',
      fetchImpl: (async () =>
        new Response(JSON.stringify({ display_name: 'Main Branch, Pune' }), {
          status: 200,
        })) as typeof fetch,
    });
    expect(ok.fallback).toBe(false);
    expect(ok.address).toBe('Main Branch, Pune');
  });
});
