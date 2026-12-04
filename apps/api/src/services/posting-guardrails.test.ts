import { describe, expect, it } from 'vitest';
import {
  DEFAULT_OFF_CHANNELS,
  evaluatePost,
  isCoachMinute,
  isQuietHours,
  type PostDecisionInput,
} from './posting-guardrails.js';

const base = (overrides: Partial<PostDecisionInput> = {}): PostDecisionInput => ({
  postingEnabled: true,
  channelEnabled: true,
  mode: 'needs_approval',
  approved: true,
  now: new Date('2026-11-28T06:30:00.000Z'), // 12:00 IST
  quietStart: '21:00',
  quietEnd: '09:00',
  postsInWindow: 0,
  maxPostsInWindow: 1,
  proposedSpend: 0,
  spendCap: 2000,
  ...overrides,
});

describe('posting guardrails', () => {
  it('keeps the master switch closed', () => {
    expect(evaluatePost(base({ postingEnabled: false })).allow).toBe(false);
  });

  it('blocks default-off channels until someone turns them on', () => {
    for (const channel of DEFAULT_OFF_CHANNELS) {
      expect(channel).toMatch(/whatsapp|sms|email|paid/);
    }
    expect(evaluatePost(base({ channelEnabled: false })).reason).toMatch(/off/);
  });

  it('holds a needs-approval channel until a person approves it', () => {
    const decision = evaluatePost(base({ mode: 'needs_approval', approved: false }));
    expect(decision.allow).toBe(false);
    expect(evaluatePost(base({ mode: 'auto', approved: false })).allow).toBe(true);
  });

  it('refuses posts during IST quiet hours that cross midnight', () => {
    const night = new Date('2026-11-28T16:30:00.000Z'); // 22:00 IST
    const morning = new Date('2026-11-28T03:00:00.000Z'); // 08:30 IST
    const noon = new Date('2026-11-28T06:30:00.000Z'); // 12:00 IST
    expect(isQuietHours(night, '21:00', '09:00')).toBe(true);
    expect(isQuietHours(morning, '21:00', '09:00')).toBe(true);
    expect(isQuietHours(noon, '21:00', '09:00')).toBe(false);
    expect(evaluatePost(base({ now: night })).reason).toMatch(/quiet hours/);
  });

  it('enforces the frequency cap and the spend cap', () => {
    expect(evaluatePost(base({ postsInWindow: 1, maxPostsInWindow: 1 })).reason).toMatch(
      /Frequency cap/
    );
    expect(evaluatePost(base({ proposedSpend: 2500, spendCap: 2000 })).reason).toMatch(/cap/);
    expect(evaluatePost(base()).allow).toBe(true);
  });

  it('marks 8:00 IST as the coach minute', () => {
    expect(isCoachMinute(new Date('2026-11-28T02:30:00.000Z'))).toBe(true);
    expect(isCoachMinute(new Date('2026-11-28T02:31:00.000Z'))).toBe(false);
  });
});
