import { describe, expect, it } from 'vitest';
import {
  CHANNEL_META,
  DRY_RUN_DELIVERY,
  assertSendStaysOff,
  clockInQuietHours,
  composeDraft,
  decideDispatch,
  defaultExternalEnabled,
  istWallToIso,
  paidLaunchDecision,
  paidSpendAllowed,
  parseIstDateTime,
  quietHoursWarning,
} from './policy';

describe('marketing automation safety', () => {
  it('describes 8 organic channels and 1 paid channel', () => {
    expect(CHANNEL_META).toHaveLength(9);
    expect(CHANNEL_META.filter((c) => c.group === 'organic')).toHaveLength(8);
    expect(CHANNEL_META.filter((c) => c.group === 'paid').map((c) => c.id)).toEqual(['paid']);
  });

  it('keeps delivery in dry-run with zero spend', () => {
    expect(DRY_RUN_DELIVERY).toEqual({
      mode: 'dry_run',
      dispatched: false,
      spent: 0,
      locked: true,
    });
  });

  it('refuses to turn external sending on', () => {
    expect(() => assertSendStaysOff({ sms_enabled: true })).toThrow(/Dry-Run/);
    expect(() => assertSendStaysOff({ whatsapp_enabled: true })).toThrow(/Dry-Run/);
    expect(() => assertSendStaysOff({ email_enabled: true })).toThrow(/Dry-Run/);
    expect(() => assertSendStaysOff({ paid_spend_enabled: true })).toThrow(/Dry-Run/);
    expect(() => assertSendStaysOff({ sending_mode: 'live' })).toThrow(/Dry-Run/);
    expect(() => assertSendStaysOff({ sms_enabled: false, sending_mode: 'dry_run' })).not.toThrow();
  });

  it('blocks paid launch until caps exist and a person approves', () => {
    expect(
      paidLaunchDecision({
        channel: 'paid',
        platform: 'meta',
        daily_spend_cap: null,
        monthly_spend_cap: null,
        launch_approved: true,
      }).ok
    ).toBe(false);
    expect(
      paidLaunchDecision({
        channel: 'paid',
        platform: 'google',
        daily_spend_cap: 500,
        monthly_spend_cap: 100,
        launch_approved: true,
      }).ok
    ).toBe(false);
    const locked = paidLaunchDecision({
      channel: 'paid',
      platform: 'meta',
      daily_spend_cap: 500,
      monthly_spend_cap: 10000,
      launch_approved: false,
    });
    expect(locked.ok).toBe(false);
    if (!locked.ok) expect(locked.reason).toMatch(/approval is still locked/);
    const ready = paidLaunchDecision({
      channel: 'paid',
      platform: 'meta',
      daily_spend_cap: 500,
      monthly_spend_cap: 10000,
      launch_approved: true,
    });
    expect(ready.ok).toBe(true);
    expect(DRY_RUN_DELIVERY.spent).toBe(0);
  });

  it('treats 21:00–09:00 IST as overnight quiet hours', () => {
    expect(clockInQuietHours('22:15', '21:00', '09:00')).toBe(true);
    expect(clockInQuietHours('08:30', '21:00', '09:00')).toBe(true);
    expect(clockInQuietHours('21:00', '21:00', '09:00')).toBe(true);
    expect(clockInQuietHours('09:00', '21:00', '09:00')).toBe(false);
    expect(clockInQuietHours('10:00', '21:00', '09:00')).toBe(false);
  });

  it('parses schedule times as IST wall clock and warns quiet-hour messages', () => {
    expect(parseIstDateTime('2026-12-01T22:15')).toBe('2026-12-01 22:15:00');
    expect(parseIstDateTime('nope')).toBeNull();
    expect(quietHoursWarning('sms', '2026-12-01 22:15:00', '21:00', '09:00')).toMatch(
      /quiet hours/
    );
    expect(quietHoursWarning('social', '2026-12-01 22:15:00', '21:00', '09:00')).toBeNull();
    expect(quietHoursWarning('email', '2026-12-01 11:00:00', '21:00', '09:00')).toBeNull();
  });

  it('drafts from saved brand text and does not invent results', () => {
    const draft = composeDraft('sms', {
      offers: 'GST registration support',
      tone: 'Clear and calm',
      faqs: [{ q: 'How long?', a: 'We confirm after review.' }],
    });
    expect(draft.body).toContain('GST registration support');
    expect(draft.body).toContain('Clear and calm');
    expect(draft.body).toContain('FAQs on file: 1');
    expect(draft.body).toContain('not sent');
    expect(draft.body).not.toMatch(/\d+%/);
  });
});

const openSocial = {
  channel: 'social',
  status: 'approved',
  coachDraft: false,
  mode: 'needs_approval' as const,
  externalEnabled: true,
  globalLocked: false,
  quietNow: false,
  frequencyOk: true,
  spendOk: true,
  hasLiveProvider: true,
  scheduledInFuture: false,
  scheduledInQuiet: false,
};

describe('posting mode and lock', () => {
  it('keeps WhatsApp, SMS, email, and paid off unless enabled', () => {
    expect(defaultExternalEnabled('whatsapp')).toBe(false);
    expect(defaultExternalEnabled('sms')).toBe(false);
    expect(defaultExternalEnabled('email')).toBe(false);
    expect(defaultExternalEnabled('paid')).toBe(false);
    expect(defaultExternalEnabled('social')).toBe(true);
  });

  it('dry-runs while the global lock is on', () => {
    expect(decideDispatch({ ...openSocial, globalLocked: true }).action).toBe('dry_run');
  });

  it('holds needs-approval drafts until they are approved', () => {
    expect(decideDispatch({ ...openSocial, status: 'pending' }).reason).toMatch(/needs approval/);
    expect(decideDispatch(openSocial).action).toBe('publish');
  });

  it('lets auto post without approval, but not during quiet hours or over the cap', () => {
    expect(decideDispatch({ ...openSocial, mode: 'auto', status: 'pending' }).action).toBe(
      'publish'
    );
    expect(
      decideDispatch({ ...openSocial, mode: 'auto', status: 'pending', quietNow: true }).reason
    ).toMatch(/quiet hours/);
    expect(
      decideDispatch({ ...openSocial, mode: 'auto', status: 'pending', frequencyOk: false }).reason
    ).toMatch(/Frequency cap/);
  });

  it('keeps coach drafts in the inbox until a person approves them', () => {
    expect(
      decideDispatch({ ...openSocial, mode: 'auto', status: 'pending', coachDraft: true }).reason
    ).toMatch(/Coach drafts/);
    expect(decideDispatch({ ...openSocial, coachDraft: true, status: 'approved' }).action).toBe(
      'publish'
    );
  });

  it('does not send a channel that is off or has no live provider', () => {
    expect(
      decideDispatch({ ...openSocial, channel: 'sms', externalEnabled: false }).reason
    ).toMatch(/off/);
    expect(
      decideDispatch({
        ...openSocial,
        channel: 'whatsapp',
        externalEnabled: true,
        hasLiveProvider: false,
      }).reason
    ).toMatch(/No live sender/);
  });

  it('schedules a future post and blocks paid spend without caps and approval', () => {
    expect(decideDispatch({ ...openSocial, scheduledInFuture: true }).action).toBe('schedule');
    expect(
      decideDispatch({ ...openSocial, scheduledInFuture: true, scheduledInQuiet: true }).action
    ).toBe('dry_run');
    expect(
      paidSpendAllowed({ channel: 'paid', dailyCap: 100, monthlyCap: 50, launchApproved: true })
    ).toBe(false);
    expect(decideDispatch({ ...openSocial, channel: 'paid', spendOk: false }).reason).toMatch(
      /Spend cap/
    );
  });

  it('converts an IST wall time to UTC', () => {
    expect(istWallToIso('2026-12-01 22:15')).toBe('2026-12-01T16:45:00.000Z');
    expect(istWallToIso('nope')).toBeNull();
  });
});
