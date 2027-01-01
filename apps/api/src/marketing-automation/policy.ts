/**
 * Pure rules for the marketing automation desk.
 * External sending is not a setting that can be turned on here.
 */
import { z } from 'zod';

export class MarketingRuleError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = 'MarketingRuleError';
    this.status = status;
    this.code = code;
  }
}

export const CHANNEL_IDS = [
  'social',
  'whatsapp',
  'email',
  'sms',
  'blog',
  'webinar',
  'course',
  'website',
  'paid',
] as const;

export type ChannelId = (typeof CHANNEL_IDS)[number];

export const SOCIAL_PLATFORMS = [
  'facebook',
  'instagram',
  'gmb',
  'youtube',
  'linkedin',
  'x',
] as const;
export const PAID_PLATFORMS = ['meta', 'google'] as const;

export const CHANNEL_META: {
  id: ChannelId;
  label: string;
  group: 'organic' | 'paid';
  detail: string;
  legacyLabel: string | null;
}[] = [
  {
    id: 'social',
    label: 'Social media posts',
    group: 'organic',
    detail: 'Facebook, Instagram, Google Business, YouTube',
    legacyLabel: 'Existing social posts',
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp marketing',
    group: 'organic',
    detail: 'Templates and drafts only. Nothing is sent.',
    legacyLabel: null,
  },
  {
    id: 'email',
    label: 'Email marketing',
    group: 'organic',
    detail: 'Subject and body drafts only. Nothing is sent.',
    legacyLabel: null,
  },
  {
    id: 'sms',
    label: 'SMS marketing',
    group: 'organic',
    detail: 'India DLT template ID is required. Nothing is sent.',
    legacyLabel: null,
  },
  {
    id: 'blog',
    label: 'Blogging & SEO',
    group: 'organic',
    detail: 'Reads the existing blogs table when it is present.',
    legacyLabel: 'Blog posts',
  },
  {
    id: 'webinar',
    label: 'Webinar management',
    group: 'organic',
    detail: 'Plans only. Saving a webinar does not invite anyone.',
    legacyLabel: 'Existing webinars',
  },
  {
    id: 'course',
    label: 'Training & courses',
    group: 'organic',
    detail: 'Course plans only. No checkout.',
    legacyLabel: null,
  },
  {
    id: 'website',
    label: 'Website management',
    group: 'organic',
    detail: 'Page and SEO tasks for the one operator.',
    legacyLabel: null,
  },
  {
    id: 'paid',
    label: 'Paid campaign setup',
    group: 'paid',
    detail: 'Meta and Google Ads. Daily and monthly caps are mandatory. Launch stays dry-run.',
    legacyLabel: 'Existing ad campaigns',
  },
];

export const STAGES = ['lead_generation', 'lead_nurturing', 'client_retention'] as const;
export type StageId = (typeof STAGES)[number];

export const WORKFLOW_KINDS: Record<StageId, readonly string[]> = {
  lead_generation: ['capture', 'content', 'webinar_promo'],
  lead_nurturing: ['drip', 'webinar', 'course'],
  client_retention: ['onboarding', 'renewal', 'compliance', 'review', 'referral'],
};

export const DRY_RUN_DELIVERY = {
  mode: 'dry_run' as const,
  dispatched: false,
  spent: 0,
  locked: true,
};

export const DEFAULT_QUIET = { start: '21:00', end: '09:00' };
export const DEFAULT_CAPS = { smsPerDay: 1, whatsappPerDay: 1, emailPerWeek: 3 };

const trimToNull = (value: unknown) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};

export function clockInQuietHours(clock: string, start: string, end: string): boolean {
  const toMin = (t: string) => {
    const [h, m] = t.split(':').map(Number);
    if (!Number.isInteger(h) || !Number.isInteger(m)) return Number.NaN;
    return h * 60 + m;
  };
  const c = toMin(clock.slice(0, 5));
  const s = toMin(start.slice(0, 5));
  const e = toMin(end.slice(0, 5));
  if (Number.isNaN(c) || Number.isNaN(s) || Number.isNaN(e)) return false;
  if (s === e) return false;
  if (s < e) return c >= s && c < e;
  return c >= s || c < e;
}

export function isQuietHoursIST(now: Date, start: string, end: string): boolean {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = fmt.formatToParts(now);
  const hh = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const mm = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return clockInQuietHours(`${hh}:${mm}`, start, end);
}

/** Store datetime-local values as IST wall time, without a UTC shift. */
export function parseIstDateTime(input: string): string | null {
  const match = input.trim().match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return null;
  const hh = Number(match[2]);
  const mm = Number(match[3]);
  const ss = match[4] ? Number(match[4]) : 0;
  if (hh > 23 || mm > 59 || ss > 59) return null;
  const day = Number(match[1].slice(8, 10));
  const month = Number(match[1].slice(5, 7));
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${match[1]} ${match[2]}:${match[3]}:${String(ss).padStart(2, '0')}`;
}

export function quietHoursWarning(
  channel: string,
  scheduledSql: string,
  start: string,
  end: string
): string | null {
  if (!['sms', 'whatsapp', 'email'].includes(channel)) return null;
  const clock = scheduledSql.slice(11, 16);
  if (!clockInQuietHours(clock, start, end)) return null;
  return `This time is inside IST quiet hours (${start.slice(0, 5)}–${end.slice(0, 5)}). The item stays queued and is not sent.`;
}

export function assertPlatform(channel: string, platform?: string | null) {
  const value = platform?.trim() || null;
  if (channel === 'social') {
    if (!value || !(SOCIAL_PLATFORMS as readonly string[]).includes(value)) {
      throw new MarketingRuleError(
        400,
        'Choose Facebook, Instagram, Google Business, YouTube, LinkedIn, or X.'
      );
    }
    return;
  }
  if (channel === 'paid') {
    if (!value || !(PAID_PLATFORMS as readonly string[]).includes(value)) {
      throw new MarketingRuleError(400, 'Choose Meta Ads or Google Ads.');
    }
    return;
  }
  if (value) {
    throw new MarketingRuleError(400, 'This channel does not use a platform.');
  }
}

export function assertCampaign(input: {
  channel: string;
  platform?: string | null;
  daily_spend_cap?: number | null;
  monthly_spend_cap?: number | null;
  landing_url?: string | null;
}) {
  if (!(CHANNEL_IDS as readonly string[]).includes(input.channel)) {
    throw new MarketingRuleError(400, 'Unknown channel.');
  }
  assertPlatform(input.channel, input.platform);
  const daily = input.daily_spend_cap == null ? null : Number(input.daily_spend_cap);
  const monthly = input.monthly_spend_cap == null ? null : Number(input.monthly_spend_cap);
  if (input.channel === 'paid') {
    if (!(daily && daily > 0) || !(monthly && monthly > 0)) {
      throw new MarketingRuleError(
        400,
        'Paid campaigns need a daily spend cap and a monthly spend cap, both greater than 0.'
      );
    }
    if (monthly < daily) {
      throw new MarketingRuleError(400, 'Monthly spend cap must be at least the daily cap.');
    }
  } else if (daily || monthly) {
    throw new MarketingRuleError(400, 'Spend caps are only for paid campaigns.');
  }
  if (input.landing_url && /^\s*javascript:/i.test(input.landing_url)) {
    throw new MarketingRuleError(400, 'Landing URL is not allowed.');
  }
}

export function paidLaunchDecision(input: {
  channel: string;
  platform?: string | null;
  daily_spend_cap: number | null;
  monthly_spend_cap: number | null;
  launch_approved: boolean;
}): { ok: true } | { ok: false; reason: string } {
  if (input.channel !== 'paid') {
    return { ok: false, reason: 'Only paid campaigns can be launched.' };
  }
  try {
    assertCampaign(input);
  } catch (err) {
    if (err instanceof MarketingRuleError) return { ok: false, reason: err.message };
    throw err;
  }
  if (!input.launch_approved) {
    return { ok: false, reason: 'Manual launch approval is still locked.' };
  }
  return { ok: true };
}

export function assertSendStaysOff(input: {
  sms_enabled?: boolean;
  whatsapp_enabled?: boolean;
  email_enabled?: boolean;
  paid_spend_enabled?: boolean;
  sending_mode?: string | null;
}) {
  const live =
    input.sms_enabled === true ||
    input.whatsapp_enabled === true ||
    input.email_enabled === true ||
    input.paid_spend_enabled === true ||
    input.sending_mode === 'live';
  if (live) {
    throw new MarketingRuleError(
      409,
      'External sending stays Dry-Run / OFF. SMS, WhatsApp, Email, and Paid Spend cannot be turned on.',
      'DRY_RUN_LOCKED'
    );
  }
}

export function assertTemplate(input: {
  channel: string;
  dlt_template_id?: string | null;
  subject?: string | null;
}) {
  if (!['sms', 'whatsapp', 'email'].includes(input.channel)) {
    throw new MarketingRuleError(400, 'Templates are for SMS, WhatsApp, or Email.');
  }
  if (input.channel === 'sms' && !input.dlt_template_id?.trim()) {
    throw new MarketingRuleError(400, 'SMS templates need an India DLT template ID.');
  }
  if (input.channel === 'email' && !input.subject?.trim()) {
    throw new MarketingRuleError(400, 'Email templates need a subject.');
  }
}

export function assertWorkflow(input: { stage: string; kind: string; channel: string }) {
  const kinds = WORKFLOW_KINDS[input.stage as StageId];
  if (!kinds) throw new MarketingRuleError(400, 'Unknown funnel stage.');
  if (!kinds.includes(input.kind)) {
    throw new MarketingRuleError(400, 'That rule type does not belong to this funnel stage.');
  }
  if (!(CHANNEL_IDS as readonly string[]).includes(input.channel)) {
    throw new MarketingRuleError(400, 'Unknown channel.');
  }
}

export function assertInboxAction(input: {
  action: string;
  title?: string | null;
  body?: string | null;
  scheduled_at?: string | null;
}) {
  if (!['approve', 'edit', 'reject', 'schedule', 'submit_for_approval'].includes(input.action)) {
    throw new MarketingRuleError(
      400,
      'Action must be approve, edit, reject, schedule, or submit_for_approval.'
    );
  }
  if (input.action === 'edit' && !input.title?.trim() && !input.body?.trim()) {
    throw new MarketingRuleError(400, 'Edit the title or the draft before saving.');
  }
  if (
    input.action === 'schedule' &&
    (!input.scheduled_at || !parseIstDateTime(input.scheduled_at))
  ) {
    throw new MarketingRuleError(400, 'Choose a schedule date and time.');
  }
}

export function composeDraft(
  channel: string,
  brand: { offers: string; tone: string; faqs: { q: string; a: string }[] }
) {
  const meta = CHANNEL_META.find((c) => c.id === channel);
  const offer = brand.offers
    .split('\n')
    .map((line) => line.trim())
    .find(Boolean);
  const lines = [
    offer ? `Offer: ${offer}` : 'Offer: No offer saved in Brand Brain yet.',
    brand.tone.trim() ? `Tone: ${brand.tone.trim()}` : 'Tone: No tone saved in Brand Brain yet.',
    `FAQs on file: ${brand.faqs.length}.`,
    'Operator review required. This draft is not sent.',
  ];
  return {
    title: `${meta?.label ?? channel} draft`,
    body: lines.join('\n'),
  };
}

const optionalText = (max: number) =>
  z.preprocess(trimToNull, z.string().max(max).nullable().optional());

export const campaignBodySchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(200),
  channel: z.enum(CHANNEL_IDS),
  platform: optionalText(30),
  summary: optionalText(2000),
  daily_spend_cap: z.number().nonnegative().max(1_000_000_000).nullable().optional(),
  monthly_spend_cap: z.number().nonnegative().max(1_000_000_000).nullable().optional(),
  landing_url: optionalText(500),
  audience: optionalText(500),
});

export const campaignPatchSchema = campaignBodySchema.partial().extend({
  status: z.enum(['draft', 'paused', 'archived']).optional(),
});

export const inboxBodySchema = z.object({
  channel: z.enum(CHANNEL_IDS),
  platform: optionalText(30),
  title: z.string().trim().min(1, 'Title is required').max(250),
  body: z.string().trim().min(1, 'Draft text is required').max(8000),
  campaign_id: z.number().int().positive().nullable().optional(),
});

export const inboxDraftSchema = z.object({
  channel: z.enum(CHANNEL_IDS),
  platform: optionalText(30),
});

export const inboxActionSchema = z.object({
  action: z.enum(['approve', 'edit', 'reject', 'schedule', 'submit_for_approval']),
  title: optionalText(250),
  body: z.preprocess(trimToNull, z.string().max(8000).nullable().optional()),
  scheduled_at: optionalText(40),
  note: optionalText(500),
});

export const workflowBodySchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(200),
  stage: z.enum(STAGES),
  kind: z.string().trim().min(1).max(40),
  channel: z.enum(CHANNEL_IDS),
  description: optionalText(2000),
  is_active: z.boolean().optional(),
});

export const workflowPatchSchema = workflowBodySchema.partial();

export const templateBodySchema = z.object({
  channel: z.enum(['sms', 'whatsapp', 'email']),
  name: z.string().trim().min(1, 'Name is required').max(150),
  dlt_template_id: optionalText(64),
  dlt_entity_id: optionalText(64),
  sender_id: optionalText(20),
  language: optionalText(10),
  subject: optionalText(200),
  body: z.string().trim().min(1, 'Template body is required').max(8000),
  status: z.enum(['draft', 'retired']).optional(),
});

export const templatePatchSchema = templateBodySchema.partial();

export const courseBodySchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  summary: optionalText(2000),
  status: z.enum(['draft', 'ready']).optional(),
  starts_on: z.preprocess(
    trimToNull,
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable()
      .optional()
  ),
});

export const coursePatchSchema = courseBodySchema.partial();

export const webinarBodySchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  host_name: optionalText(150),
  scheduled_at: optionalText(40),
  status: z.enum(['draft', 'scheduled', 'completed']).optional(),
  notes: optionalText(2000),
});

export const webinarPatchSchema = webinarBodySchema.partial();

export const brandBodySchema = z.object({
  offers: z.string().max(8000).optional().default(''),
  tone: z.string().max(2000).optional().default(''),
  faqs: z
    .array(
      z.object({
        q: z.string().trim().min(1).max(300),
        a: z.string().trim().max(2000).optional().default(''),
      })
    )
    .max(50)
    .optional()
    .default([]),
});

const hhmm = z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM');

export const guardrailBodySchema = z
  .object({
    quiet_start: hhmm,
    quiet_end: hhmm,
    max_sms_per_day: z.number().int().min(0).max(20),
    max_whatsapp_per_day: z.number().int().min(0).max(20),
    max_email_per_week: z.number().int().min(0).max(50),
    sms_enabled: z.boolean().optional(),
    whatsapp_enabled: z.boolean().optional(),
    email_enabled: z.boolean().optional(),
    paid_spend_enabled: z.boolean().optional(),
    sending_mode: z.string().optional().nullable(),
  })
  .superRefine((value, ctx) => {
    const ok = (t: string) => {
      const [h, m] = t.split(':').map(Number);
      return h <= 23 && m <= 59;
    };
    if (!ok(value.quiet_start)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Quiet hours start is not a valid time.',
        path: ['quiet_start'],
      });
    }
    if (!ok(value.quiet_end)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Quiet hours end is not a valid time.',
        path: ['quiet_end'],
      });
    }
  });

/** Channels that stay off until an operator explicitly enables them. */
export const DEFAULT_OFF_CHANNELS = ['whatsapp', 'email', 'sms', 'paid'] as const;

export type PostingMode = 'needs_approval' | 'auto';

export function defaultExternalEnabled(channel: string): boolean {
  return !(DEFAULT_OFF_CHANNELS as readonly string[]).includes(channel);
}

export function defaultDailyCap(channel: string): number {
  if (channel === 'sms' || channel === 'whatsapp') return 1;
  if (channel === 'email') return 3;
  if (channel === 'paid') return 0;
  return 8;
}

export function paidSpendAllowed(input: {
  channel: string;
  dailyCap: number | null;
  monthlyCap: number | null;
  launchApproved: boolean;
}): boolean {
  if (input.channel !== 'paid') return true;
  const daily = Number(input.dailyCap);
  const monthly = Number(input.monthlyCap);
  return daily > 0 && monthly >= daily && input.launchApproved;
}

export type DispatchAction = 'publish' | 'schedule' | 'dry_run';

export function decideDispatch(input: {
  channel: string;
  status: string;
  coachDraft: boolean;
  mode: PostingMode;
  externalEnabled: boolean;
  globalLocked: boolean;
  quietNow: boolean;
  frequencyOk: boolean;
  spendOk: boolean;
  hasLiveProvider: boolean;
  scheduledInFuture: boolean;
  scheduledInQuiet: boolean;
}): { action: DispatchAction; reason: string } {
  const dry = (reason: string) => ({ action: 'dry_run' as const, reason });
  if (input.globalLocked) return dry('Global external-sending lock is on.');
  if (!input.externalEnabled) return dry('This channel is off.');
  if (!input.spendOk) return dry('Spend cap or launch lock blocks this.');
  if (!input.hasLiveProvider) return dry('No live sender for this channel.');
  if (input.status === 'rejected') return dry('Rejected.');
  if (input.coachDraft && !['approved', 'scheduled'].includes(input.status)) {
    return dry('Coach drafts stay in the inbox until approved.');
  }
  if (input.mode === 'needs_approval' && !['approved', 'scheduled'].includes(input.status)) {
    return dry('This channel needs approval.');
  }
  if (
    input.mode === 'auto' &&
    !['pending', 'edited', 'approved', 'scheduled'].includes(input.status)
  ) {
    return dry('Nothing to send.');
  }
  if (!input.frequencyOk) return dry('Frequency cap reached.');
  if (input.scheduledInFuture) {
    if (input.scheduledInQuiet) return dry('Scheduled time is inside IST quiet hours.');
    return { action: 'schedule', reason: 'Scheduled through the connected account.' };
  }
  if (input.quietNow) return dry('Inside IST quiet hours.');
  return { action: 'publish', reason: 'Publishing through the connected account.' };
}

/** IST wall time `YYYY-MM-DD HH:MM[:SS]` to UTC ISO. */
export function istWallToIso(sql: string): string | null {
  const match = sql.trim().match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::(\d{2}))?$/);
  if (!match) return null;
  const stamp = `${match[1]}T${match[2]}:${match[3] || '00'}+05:30`;
  const date = new Date(stamp);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export function istStamp(now: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}`;
}

export function istDate(now: Date): string {
  return istStamp(now).slice(0, 10);
}
