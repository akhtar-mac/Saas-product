export type ChannelId =
  'social' | 'whatsapp' | 'email' | 'sms' | 'blog' | 'webinar' | 'course' | 'website' | 'paid';

export type StageId = 'lead_generation' | 'lead_nurturing' | 'client_retention';

export const CHANNELS: {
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

export const SOCIAL_PLATFORMS = [
  { id: 'facebook', label: 'Facebook' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'gmb', label: 'Google Business' },
  { id: 'youtube', label: 'YouTube' },
] as const;

export const PAID_PLATFORMS = [
  { id: 'meta', label: 'Meta Ads' },
  { id: 'google', label: 'Google Ads' },
] as const;

export const STAGE_KINDS: Record<StageId, { id: string; label: string }[]> = {
  lead_generation: [
    { id: 'capture', label: 'Lead capture' },
    { id: 'content', label: 'Content' },
    { id: 'webinar_promo', label: 'Webinar promo' },
  ],
  lead_nurturing: [
    { id: 'drip', label: 'Drip' },
    { id: 'webinar', label: 'Webinar' },
    { id: 'course', label: 'Course' },
  ],
  client_retention: [
    { id: 'onboarding', label: 'Onboarding' },
    { id: 'renewal', label: 'Renewal reminder' },
    { id: 'compliance', label: 'Compliance reminder' },
    { id: 'review', label: 'Review request' },
    { id: 'referral', label: 'Referral request' },
  ],
};

export interface ExternalSending {
  mode: 'dry_run';
  locked: boolean;
  label: string;
  sms: 'off';
  whatsapp: 'off';
  email: 'off';
  paid_spend: 'off';
}

export interface Guardrails {
  ready: boolean;
  saved: boolean;
  quiet_start: string;
  quiet_end: string;
  timezone: string;
  max_sms_per_day: number;
  max_whatsapp_per_day: number;
  max_email_per_week: number;
  external_sending: ExternalSending;
  quiet_hours_now: boolean;
  updated_at?: string | null;
}

export interface Summary {
  tables_ready: boolean;
  missing_tables: string[];
  external_sending: ExternalSending;
  inbox_pending: number | null;
  campaigns: number | null;
  nurturing_active: number | null;
  retention_active: number | null;
  leads: { ready: boolean; total: number | null; customers: number | null };
  guardrails: Guardrails;
  channels: {
    id: ChannelId;
    label: string;
    group: 'organic' | 'paid';
    detail: string;
    legacy_label: string | null;
    inbox_pending: number | null;
    campaigns: number | null;
    legacy_count: number | null;
  }[];
}

export interface InboxItem {
  id: number;
  channel: string;
  platform: string | null;
  title: string;
  body: string;
  status: string;
  scheduled_at: string | null;
  decision_note: string | null;
  decided_by_name: string | null;
  created_by_name: string | null;
  created_at: string | null;
}

export interface Campaign {
  id: number;
  name: string;
  channel: string;
  platform: string | null;
  summary: string | null;
  daily_spend_cap: number | null;
  monthly_spend_cap: number | null;
  landing_url: string | null;
  audience: string | null;
  status: string;
  launch_approved: boolean;
  launch_approved_at: string | null;
  created_by_name: string | null;
  created_at: string | null;
}

export interface Workflow {
  id: number;
  name: string;
  stage: string;
  kind: string;
  channel: string;
  description: string | null;
  is_active: boolean;
  created_by_name: string | null;
}

export interface Template {
  id: number;
  channel: string;
  name: string;
  dlt_template_id: string | null;
  dlt_entity_id: string | null;
  sender_id: string | null;
  language: string | null;
  subject: string | null;
  body: string;
  status: string;
}

export interface Course {
  id: number;
  title: string;
  summary: string | null;
  status: string;
  starts_on: string | null;
}

export interface Webinar {
  id: number;
  title: string;
  host_name: string | null;
  scheduled_at: string | null;
  status: string;
  notes: string | null;
}

export interface BlogRow {
  id: number;
  title: string;
  slug: string | null;
  category: string | null;
  is_active: boolean;
  published_on: string | null;
}

export interface AdRow {
  id: number;
  name: string;
  platform: string | null;
  status: string | null;
  source_table: string;
  budget: number | null;
  recorded_spend: number | null;
}

export interface PostRow {
  id: number;
  title: string;
  platform: string | null;
  status: string | null;
}

export interface LegacyWebinar {
  id: number | null;
  title: string | null;
  host: string | null;
  scheduled_at: string | null;
  is_active: boolean | null;
}

export interface BrandBrain {
  ready: boolean;
  saved: boolean;
  offers: string;
  tone: string;
  faqs: { q: string; a: string }[];
  updated_at?: string | null;
}

export interface Funnel {
  generation: {
    ready: boolean;
    total: number | null;
    by_source: { source: string; count: number }[];
    workflows_ready: boolean;
    workflows: Workflow[];
  };
  nurturing: {
    leads_ready: boolean;
    customers: number | null;
    workflows_ready: boolean;
    workflows: Workflow[];
  };
  retention: {
    workflows_ready: boolean;
    workflows: Workflow[];
  };
}

export interface ReadyList<T> {
  ready: boolean;
  rows: T[];
  total?: number | null;
}

export interface DryRunRow {
  id: number;
  action: string;
  channel: string | null;
  detail: string | null;
  actor_name: string | null;
  created_at: string | null;
  external_dispatched: false;
}
