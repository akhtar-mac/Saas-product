import { describe, expect, it } from 'vitest';
import {
  canSendPunch,
  classifySample,
  coarseLocationNotice,
  isUsableAccuracy,
  pickBestSample,
} from './ess-location';

describe('attendance location quality', () => {
  it('accepts the live phone-quality office accuracy', () => {
    expect(isUsableAccuracy(140)).toBe(true);
    expect(classifySample({ lat: 19.849, lng: 75.349, accuracy: 140 }).ok).toBe(true);
  });

  it('rejects the repeated Pune IP point', () => {
    const fix = classifySample({ lat: 18.5514, lng: 73.8219, accuracy: 200000 });
    expect(fix.ok).toBe(false);
    if (!fix.ok) {
      expect(fix.unusable).toBe(true);
      expect(fix.denied).toBe(false);
      expect(fix.message).toMatch(/exact location/i);
    }
  });

  it('rejects a 50 km city-level guess', () => {
    expect(isUsableAccuracy(50000)).toBe(false);
    expect(classifySample({ lat: 21.2296, lng: 78.9153, accuracy: 50000 }).ok).toBe(false);
  });

  it('keeps the most accurate sample from a watch', () => {
    const best = pickBestSample([
      { lat: 18.5514, lng: 73.8219, accuracy: 200000 },
      { lat: 19.849, lng: 75.349, accuracy: 140 },
      { lat: 21.2296, lng: 78.9153, accuracy: 50000 },
    ]);
    expect(best).toMatchObject({ lat: 19.849, lng: 75.349, accuracy: 140 });
  });

  it('tells staff a rough location will not be saved, and still lets them punch', () => {
    const notice = coarseLocationNotice({
      exactLocationAsked: false,
      officeNetwork: { matched: true, branch_id: 1, branch_name: 'CSN Head Office' },
      accuracy: 200000,
    });
    expect(notice.detail).toMatch(/will not be saved/);
    expect(notice.detail).toMatch(/anywhere/);
    const coarse = classifySample({ lat: 18.5514, lng: 73.8219, accuracy: 200000 });
    expect(canSendPunch(coarse)).toBe(true);
  });

  it('does not block a denied or missing location', () => {
    expect(
      canSendPunch({
        ok: false,
        denied: true,
        unusable: false,
        message: 'Location was not shared.',
      })
    ).toBe(true);
    expect(canSendPunch(null)).toBe(true);
    expect(
      canSendPunch({
        ok: false,
        denied: false,
        unusable: false,
        message: 'Location was not available.',
      })
    ).toBe(true);
  });
});
