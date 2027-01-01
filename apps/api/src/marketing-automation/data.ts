/**
 * Marketing automation data access (raw SQL on the shared MariaDB).
 *
 * Every new table comes from MIGRATION-MARKETING-AUTOMATION.sql. If a table
 * is missing, reads return an empty ready:false payload and writes return
 * TABLES_NOT_READY. External delivery is never performed.
 */
import { prisma } from '../config/db.js';
import { hasTable, schemaColumns } from '../rbac/schema-features.js';
import {
  CHANNEL_IDS,
  CHANNEL_META,
  DRY_RUN_DELIVERY,
  DEFAULT_CAPS,
  DEFAULT_QUIET,
  MarketingRuleError,
  assertCampaign,
  assertPlatform,
  assertTemplate,
  assertWorkflow,
  composeDraft,
  isQuietHoursIST,
  paidLaunchDecision,
  parseIstDateTime,
  quietHoursWarning,
  type ChannelId,
} from './policy.js';

export const MKT_TABLES = {
  campaigns: 'mkt_auto_campaigns',
  inbox: 'mkt_auto_inbox',
  workflows: 'mkt_auto_workflows',
  templates: 'mkt_auto_templates',
  courses: 'mkt_auto_courses',
  webinars: 'mkt_auto_webinars',
  brand: 'mkt_auto_brand_brain',
  guardrails: 'mkt_auto_guardrails',
  dryRun: 'mkt_auto_dry_run_log',
} as const;

const NOT_READY = 'Marketing tables are not on this database yet.';

export interface Actor {
  id: number | null;
  name: string | null;
}

function num(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'bigint') return Number(value);
  if (
    typeof value === 'object' &&
    value &&
    typeof (value as { toNumber?: () => number }).toNumber === 'function'
  ) {
    return (value as { toNumber: () => number }).toNumber();
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function text(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return String(value);
}

function isMissing(err: unknown): boolean {
  const anyErr = err as { message?: string; code?: string; meta?: { code?: string } };
  const code = String(anyErr?.meta?.code || anyErr?.code || '');
  const msg = String(anyErr?.message || '');
  return (
    code === '1146' ||
    code === '1054' ||
    /doesn't exist|does not exist|ER_NO_SUCH_TABLE|Unknown column|ER_BAD_FIELD_ERROR/i.test(msg)
  );
}

async function tableReady(table: string): Promise<boolean> {
  try {
    return await hasTable(table);
  } catch {
    return false;
  }
}

async function requireTable(table: string) {
  if (!(await tableReady(table))) {
    throw new MarketingRuleError(409, NOT_READY, 'TABLES_NOT_READY');
  }
}

async function readRows(sql: string, params: unknown[] = []): Promise<any[] | null> {
  try {
    return await prisma.$queryRawUnsafe<any[]>(sql, ...params);
  } catch (err) {
    if (isMissing(err)) return null;
    throw err;
  }
}

async function exec(sql: string, params: unknown[]): Promise<number> {
  try {
    return await prisma.$executeRawUnsafe(sql, ...params);
  } catch (err) {
    if (isMissing(err)) throw new MarketingRuleError(409, NOT_READY, 'TABLES_NOT_READY');
    throw err;
  }
}

async function insertId(sql: string, params: unknown[]): Promise<number> {
  await exec(sql, params);
  const rows = await readRows('SELECT LAST_INSERT_ID() AS id');
  const id = num(rows?.[0]?.id);
  if (!id) throw new MarketingRuleError(500, 'The row was not saved.');
  return id;
}

function notFound(label: string) {
  return new MarketingRuleError(404, `${label} not found.`);
}

const externalSending = {
  mode: 'dry_run' as const,
  locked: true,
  label: 'Dry-Run / OFF',
  sms: 'off' as const,
  whatsapp: 'off' as const,
  email: 'off' as const,
  paid_spend: 'off' as const,
};

async function scalarCount(table: string, whereSql = ''): Promise<number | null> {
  if (!(await tableReady(table))) return null;
  const rows = await readRows(`SELECT COUNT(*) AS c FROM \`${table}\` ${whereSql}`);
  if (!rows) return null;
  return num(rows[0]?.c) ?? 0;
}

async function countByChannel(table: string, whereSql = ''): Promise<Map<string, number> | null> {
  if (!(await tableReady(table))) return null;
  const rows = await readRows(
    `SELECT channel, COUNT(*) AS c FROM \`${table}\` ${whereSql} GROUP BY channel`
  );
  if (!rows) return null;
  const map = new Map<string, number>();
  for (const row of rows) map.set(String(row.channel), num(row.c) ?? 0);
  return map;
}

async function leadStats() {
  const empty = {
    ready: false,
    total: null as number | null,
    customers: null as number | null,
    bySource: [] as { source: string; count: number }[],
  };
  const cols = await schemaColumns().catch(() => new Map<string, Set<string>>());
  if (!cols.has('leads')) return empty;
  const where = cols.get('leads')?.has('deleted_at') ? 'WHERE deleted_at IS NULL' : '';
  try {
    const totals = await prisma.$queryRawUnsafe<any[]>(
      `SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN is_customer = 1 THEN 1 ELSE 0 END), 0) AS customers FROM leads ${where}`
    );
    const bySource = await prisma.$queryRawUnsafe<any[]>(
      `SELECT COALESCE(NULLIF(TRIM(source), ''), 'Unknown') AS source, COUNT(*) AS count
       FROM leads ${where}
       GROUP BY COALESCE(NULLIF(TRIM(source), ''), 'Unknown')
       ORDER BY COUNT(*) DESC
       LIMIT 30`
    );
    return {
      ready: true,
      total: num(totals[0]?.total) ?? 0,
      customers: num(totals[0]?.customers) ?? 0,
      bySource: bySource.map((row) => ({ source: String(row.source), count: num(row.count) ?? 0 })),
    };
  } catch (err) {
    if (isMissing(err)) return empty;
    throw err;
  }
}

export async function summary() {
  const missingTables: string[] = [];
  for (const name of Object.values(MKT_TABLES)) {
    if (!(await tableReady(name))) missingTables.push(name);
  }
  const [inboxMap, campaignMap, leads, nurturing, retention, guardrails] = await Promise.all([
    countByChannel(MKT_TABLES.inbox, `WHERE status IN ('pending','edited')`),
    countByChannel(MKT_TABLES.campaigns, `WHERE status <> 'archived'`),
    leadStats(),
    scalarCount(MKT_TABLES.workflows, `WHERE stage = 'lead_nurturing' AND is_active = 1`),
    scalarCount(MKT_TABLES.workflows, `WHERE stage = 'client_retention' AND is_active = 1`),
    getGuardrails(),
  ]);
  const [blogs, posts, legacyCampaigns, legacyAds, legacyWebinars] = await Promise.all([
    scalarCount('blogs'),
    scalarCount('marketing_posts'),
    scalarCount('campaigns'),
    scalarCount('ad_campaigns'),
    scalarCount('webinars'),
  ]);
  const legacyPaid =
    legacyCampaigns === null && legacyAds === null
      ? null
      : (legacyCampaigns ?? 0) + (legacyAds ?? 0);
  const legacyFor = (id: ChannelId): number | null => {
    if (id === 'blog') return blogs;
    if (id === 'social') return posts;
    if (id === 'webinar') return legacyWebinars;
    if (id === 'paid') return legacyPaid;
    return null;
  };
  const sum = (map: Map<string, number> | null) =>
    map ? [...map.values()].reduce((total, value) => total + value, 0) : null;

  return {
    tables_ready: missingTables.length === 0,
    missing_tables: missingTables,
    external_sending: externalSending,
    inbox_pending: sum(inboxMap),
    campaigns: sum(campaignMap),
    nurturing_active: nurturing,
    retention_active: retention,
    leads: { ready: leads.ready, total: leads.total, customers: leads.customers },
    guardrails,
    channels: CHANNEL_META.map((meta) => ({
      id: meta.id,
      label: meta.label,
      group: meta.group,
      detail: meta.detail,
      legacy_label: meta.legacyLabel,
      inbox_pending: inboxMap ? (inboxMap.get(meta.id) ?? 0) : null,
      campaigns: campaignMap ? (campaignMap.get(meta.id) ?? 0) : null,
      legacy_count: legacyFor(meta.id),
    })),
  };
}

const INBOX_COLS = `id, channel, platform, title, body, status,
  DATE_FORMAT(scheduled_at, '%Y-%m-%d %H:%i') AS scheduled_at,
  campaign_id, decision_note, decided_by, decided_by_name,
  DATE_FORMAT(decided_at, '%Y-%m-%d %H:%i') AS decided_at,
  created_by, created_by_name, DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') AS created_at`;

function mapInbox(row: any) {
  return {
    id: num(row.id),
    channel: text(row.channel),
    platform: text(row.platform),
    title: text(row.title) ?? '',
    body: text(row.body) ?? '',
    status: text(row.status) ?? 'pending',
    scheduled_at: text(row.scheduled_at),
    campaign_id: num(row.campaign_id),
    decision_note: text(row.decision_note),
    decided_by_name: text(row.decided_by_name),
    decided_at: text(row.decided_at),
    created_by_name: text(row.created_by_name),
    created_at: text(row.created_at),
  };
}

const INBOX_FILTERS: Record<string, string> = {
  queue: `status IN ('pending','edited')`,
  pending: `status = 'pending'`,
  edited: `status = 'edited'`,
  approved: `status = 'approved'`,
  rejected: `status = 'rejected'`,
  scheduled: `status = 'scheduled'`,
  all: '1=1',
};

export async function listInbox(query: { status?: string; channel?: string }) {
  if (!(await tableReady(MKT_TABLES.inbox))) return { ready: false, rows: [] };
  const clause = INBOX_FILTERS[query.status || 'queue'];
  if (!clause) throw new MarketingRuleError(400, 'Unknown inbox filter.');
  const params: unknown[] = [];
  let channelSql = '';
  if (query.channel) {
    if (!(CHANNEL_IDS as readonly string[]).includes(query.channel)) {
      throw new MarketingRuleError(400, 'Unknown channel.');
    }
    channelSql = ' AND channel = ?';
    params.push(query.channel);
  }
  const rows = await readRows(
    `SELECT ${INBOX_COLS} FROM ${MKT_TABLES.inbox} WHERE ${clause}${channelSql} ORDER BY id DESC LIMIT 200`,
    params
  );
  if (!rows) return { ready: false, rows: [] };
  return { ready: true, rows: rows.map(mapInbox) };
}

async function inboxById(id: number) {
  const rows = await readRows(`SELECT ${INBOX_COLS} FROM ${MKT_TABLES.inbox} WHERE id = ?`, [id]);
  return rows?.[0] ? mapInbox(rows[0]) : null;
}

export async function createInbox(
  input: {
    channel: string;
    platform?: string | null;
    title: string;
    body: string;
    campaign_id?: number | null;
  },
  actor: Actor
) {
  await requireTable(MKT_TABLES.inbox);
  assertPlatform(input.channel, input.platform);
  const id = await insertId(
    `INSERT INTO ${MKT_TABLES.inbox}
      (channel, platform, title, body, status, campaign_id, created_by, created_by_name)
     VALUES (?, ?, ?, ?, 'pending', ?, ?, ?)`,
    [
      input.channel,
      input.platform ?? null,
      input.title,
      input.body,
      input.campaign_id ?? null,
      actor.id,
      actor.name,
    ]
  );
  const item = await inboxById(id);
  return { item, delivery: DRY_RUN_DELIVERY };
}

export async function draftFromBrand(
  input: { channel: string; platform?: string | null },
  actor: Actor
) {
  const brand = await getBrand();
  const draft = composeDraft(input.channel, brand);
  return createInbox({ ...input, title: draft.title, body: draft.body }, actor);
}

export async function decideInbox(
  id: number,
  input: {
    action: 'approve' | 'edit' | 'reject' | 'schedule' | 'submit_for_approval';
    title?: string | null;
    body?: string | null;
    scheduled_at?: string | null;
    note?: string | null;
  },
  actor: Actor
) {
  await requireTable(MKT_TABLES.inbox);
  const current = await inboxById(id);
  if (!current) throw notFound('Inbox item');
  let warning: string | null = null;
  if (input.action === 'edit') {
    await exec(
      `UPDATE ${MKT_TABLES.inbox}
       SET status = 'edited', title = ?, body = ?, decision_note = ?
       WHERE id = ?`,
      [
        input.title?.trim() || current.title,
        input.body?.trim() || current.body,
        input.note ?? null,
        id,
      ]
    );
  } else if (input.action === 'submit_for_approval') {
    await exec(
      `UPDATE ${MKT_TABLES.inbox}
       SET status = 'pending', title = ?, body = ?, decision_note = ?, updated_at = NOW(3)
       WHERE id = ?`,
      [
        input.title?.trim() || current.title,
        input.body?.trim() || current.body,
        input.note ??
          `Submitted by ${actor.name || 'Marketing Employee'} for Manager Final Approval`,
        id,
      ]
    );
  } else if (input.action === 'reject') {
    await exec(
      `UPDATE ${MKT_TABLES.inbox}
       SET status = 'rejected', decision_note = ?, decided_by = ?, decided_by_name = ?, decided_at = NOW(3)
       WHERE id = ?`,
      [input.note ?? null, actor.id, actor.name, id]
    );
  } else if (input.action === 'approve') {
    await exec(
      `UPDATE ${MKT_TABLES.inbox}
       SET status = 'approved', decision_note = ?, decided_by = ?, decided_by_name = ?, decided_at = NOW(3)
       WHERE id = ?`,
      [input.note ?? null, actor.id, actor.name, id]
    );
    await logDryRun({
      action: 'approve',
      channel: current.channel,
      entityType: 'inbox',
      entityId: id,
      actor,
      detail: 'Approved in the queue. External dispatch skipped (dry-run).',
    });
  } else {
    const scheduled = parseIstDateTime(input.scheduled_at || '');
    if (!scheduled) throw new MarketingRuleError(400, 'Choose a schedule date and time.');
    const guard = await getGuardrails();
    warning = quietHoursWarning(
      current.channel || '',
      scheduled,
      guard.quiet_start,
      guard.quiet_end
    );
    await exec(
      `UPDATE ${MKT_TABLES.inbox}
       SET status = 'scheduled', scheduled_at = ?, decision_note = ?,
           decided_by = ?, decided_by_name = ?, decided_at = NOW(3)
       WHERE id = ?`,
      [scheduled, input.note ?? null, actor.id, actor.name, id]
    );
    await logDryRun({
      action: 'schedule',
      channel: current.channel,
      entityType: 'inbox',
      entityId: id,
      actor,
      detail: 'Scheduled in the queue. External dispatch skipped (dry-run).',
    });
  }
  return { item: await inboxById(id), delivery: DRY_RUN_DELIVERY, warning };
}

export async function deleteInbox(id: number) {
  await requireTable(MKT_TABLES.inbox);
  const changed = await exec(`DELETE FROM ${MKT_TABLES.inbox} WHERE id = ?`, [id]);
  if (!changed) throw notFound('Inbox item');
  return { deleted: true, delivery: DRY_RUN_DELIVERY };
}

const CAMPAIGN_COLS = `id, name, channel, platform, summary, daily_spend_cap, monthly_spend_cap,
  landing_url, audience, status, launch_approved, launch_approved_by,
  DATE_FORMAT(launch_approved_at, '%Y-%m-%d %H:%i') AS launch_approved_at,
  created_by_name, DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') AS created_at`;

function mapCampaign(row: any) {
  return {
    id: num(row.id),
    name: text(row.name) ?? '',
    channel: text(row.channel) ?? '',
    platform: text(row.platform),
    summary: text(row.summary),
    daily_spend_cap: num(row.daily_spend_cap),
    monthly_spend_cap: num(row.monthly_spend_cap),
    landing_url: text(row.landing_url),
    audience: text(row.audience),
    status: text(row.status) ?? 'draft',
    launch_approved: Number(row.launch_approved) === 1,
    launch_approved_at: text(row.launch_approved_at),
    created_by_name: text(row.created_by_name),
    created_at: text(row.created_at),
  };
}

export async function listCampaigns(channel?: string) {
  if (!(await tableReady(MKT_TABLES.campaigns))) return { ready: false, rows: [] };
  const params: unknown[] = [];
  let where = '';
  if (channel) {
    if (!(CHANNEL_IDS as readonly string[]).includes(channel)) {
      throw new MarketingRuleError(400, 'Unknown channel.');
    }
    where = 'WHERE channel = ?';
    params.push(channel);
  }
  const rows = await readRows(
    `SELECT ${CAMPAIGN_COLS} FROM ${MKT_TABLES.campaigns} ${where} ORDER BY id DESC LIMIT 200`,
    params
  );
  if (!rows) return { ready: false, rows: [] };
  return { ready: true, rows: rows.map(mapCampaign) };
}

export async function getCampaign(id: number) {
  await requireTable(MKT_TABLES.campaigns);
  const rows = await readRows(`SELECT ${CAMPAIGN_COLS} FROM ${MKT_TABLES.campaigns} WHERE id = ?`, [
    id,
  ]);
  return rows?.[0] ? mapCampaign(rows[0]) : null;
}

export async function createCampaign(
  input: {
    name: string;
    channel: string;
    platform?: string | null;
    summary?: string | null;
    daily_spend_cap?: number | null;
    monthly_spend_cap?: number | null;
    landing_url?: string | null;
    audience?: string | null;
  },
  actor: Actor
) {
  await requireTable(MKT_TABLES.campaigns);
  assertCampaign({
    channel: input.channel,
    platform: input.platform,
    daily_spend_cap: input.daily_spend_cap ?? null,
    monthly_spend_cap: input.monthly_spend_cap ?? null,
    landing_url: input.landing_url,
  });
  const id = await insertId(
    `INSERT INTO ${MKT_TABLES.campaigns}
      (name, channel, platform, summary, daily_spend_cap, monthly_spend_cap, landing_url, audience,
       status, launch_approved, created_by, created_by_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft', 0, ?, ?)`,
    [
      input.name,
      input.channel,
      input.platform ?? null,
      input.summary ?? null,
      input.channel === 'paid' ? (input.daily_spend_cap ?? null) : null,
      input.channel === 'paid' ? (input.monthly_spend_cap ?? null) : null,
      input.landing_url ?? null,
      input.audience ?? null,
      actor.id,
      actor.name,
    ]
  );
  return { item: await getCampaign(id), delivery: DRY_RUN_DELIVERY };
}

export async function updateCampaign(
  id: number,
  patch: {
    name?: string;
    platform?: string | null;
    summary?: string | null;
    daily_spend_cap?: number | null;
    monthly_spend_cap?: number | null;
    landing_url?: string | null;
    audience?: string | null;
    status?: 'draft' | 'paused' | 'archived';
  }
) {
  const current = await getCampaign(id);
  if (!current) throw notFound('Campaign');
  const next = {
    channel: current.channel,
    platform: patch.platform !== undefined ? patch.platform : current.platform,
    daily_spend_cap:
      patch.daily_spend_cap !== undefined ? patch.daily_spend_cap : current.daily_spend_cap,
    monthly_spend_cap:
      patch.monthly_spend_cap !== undefined ? patch.monthly_spend_cap : current.monthly_spend_cap,
    landing_url: patch.landing_url !== undefined ? patch.landing_url : current.landing_url,
  };
  assertCampaign(next);
  const fields: string[] = [];
  const params: unknown[] = [];
  const set = (column: string, value: unknown) => {
    fields.push(`${column} = ?`);
    params.push(value);
  };
  if (patch.name !== undefined) set('name', patch.name);
  if (patch.platform !== undefined) set('platform', patch.platform);
  if (patch.summary !== undefined) set('summary', patch.summary);
  if (patch.daily_spend_cap !== undefined) set('daily_spend_cap', next.daily_spend_cap);
  if (patch.monthly_spend_cap !== undefined) set('monthly_spend_cap', next.monthly_spend_cap);
  if (patch.landing_url !== undefined) set('landing_url', patch.landing_url);
  if (patch.audience !== undefined) set('audience', patch.audience);
  if (patch.status !== undefined) set('status', patch.status);
  if (!fields.length) return { item: current, delivery: DRY_RUN_DELIVERY };
  params.push(id);
  await exec(`UPDATE ${MKT_TABLES.campaigns} SET ${fields.join(', ')} WHERE id = ?`, params);
  return { item: await getCampaign(id), delivery: DRY_RUN_DELIVERY };
}

export async function deleteCampaign(id: number) {
  await requireTable(MKT_TABLES.campaigns);
  const changed = await exec(`DELETE FROM ${MKT_TABLES.campaigns} WHERE id = ?`, [id]);
  if (!changed) throw notFound('Campaign');
  return { deleted: true, delivery: DRY_RUN_DELIVERY };
}

export async function approveLaunch(id: number, actor: Actor) {
  const current = await getCampaign(id);
  if (!current) throw notFound('Campaign');
  const decision = paidLaunchDecision({ ...current, launch_approved: true });
  if (!decision.ok && !decision.reason.includes('approval')) {
    throw new MarketingRuleError(400, decision.reason);
  }
  await exec(
    `UPDATE ${MKT_TABLES.campaigns}
     SET launch_approved = 1, launch_approved_by = ?, launch_approved_at = NOW(3)
     WHERE id = ?`,
    [actor.id, id]
  );
  return {
    item: await getCampaign(id),
    delivery: DRY_RUN_DELIVERY,
    message:
      'Launch approved. Nothing was spent. A separate dry-run launch request is still required.',
  };
}

export async function requestLaunch(id: number, actor: Actor) {
  const current = await getCampaign(id);
  if (!current) throw notFound('Campaign');
  const decision = paidLaunchDecision(current);
  if (!decision.ok) throw new MarketingRuleError(400, decision.reason);
  await exec(
    `UPDATE ${MKT_TABLES.campaigns} SET status = 'launch_requested_dry_run' WHERE id = ?`,
    [id]
  );
  await logDryRun({
    action: 'launch',
    channel: 'paid',
    entityType: 'campaign',
    entityId: id,
    actor,
    detail: 'Dry-run launch recorded. No ad platform was called and no money was spent.',
  });
  return {
    item: await getCampaign(id),
    delivery: DRY_RUN_DELIVERY,
    message: 'Dry-run only. No campaign was launched and no money was spent.',
  };
}

const WORKFLOW_COLS = `id, name, stage, kind, channel, description, is_active, created_by_name,
  DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') AS created_at`;

function mapWorkflow(row: any) {
  return {
    id: num(row.id),
    name: text(row.name) ?? '',
    stage: text(row.stage) ?? '',
    kind: text(row.kind) ?? '',
    channel: text(row.channel) ?? '',
    description: text(row.description),
    is_active: Number(row.is_active) === 1,
    created_by_name: text(row.created_by_name),
    created_at: text(row.created_at),
  };
}

export async function listWorkflows(stage?: string) {
  if (!(await tableReady(MKT_TABLES.workflows))) return { ready: false, rows: [] };
  const params: unknown[] = [];
  let where = '';
  if (stage) {
    where = 'WHERE stage = ?';
    params.push(stage);
  }
  const rows = await readRows(
    `SELECT ${WORKFLOW_COLS} FROM ${MKT_TABLES.workflows} ${where} ORDER BY id DESC LIMIT 200`,
    params
  );
  if (!rows) return { ready: false, rows: [] };
  return { ready: true, rows: rows.map(mapWorkflow) };
}

async function workflowById(id: number) {
  const rows = await readRows(`SELECT ${WORKFLOW_COLS} FROM ${MKT_TABLES.workflows} WHERE id = ?`, [
    id,
  ]);
  return rows?.[0] ? mapWorkflow(rows[0]) : null;
}

export async function createWorkflow(
  input: {
    name: string;
    stage: string;
    kind: string;
    channel: string;
    description?: string | null;
    is_active?: boolean;
  },
  actor: Actor
) {
  await requireTable(MKT_TABLES.workflows);
  assertWorkflow(input);
  const id = await insertId(
    `INSERT INTO ${MKT_TABLES.workflows}
      (name, stage, kind, channel, description, is_active, created_by, created_by_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.name,
      input.stage,
      input.kind,
      input.channel,
      input.description ?? null,
      input.is_active === false ? 0 : 1,
      actor.id,
      actor.name,
    ]
  );
  return { item: await workflowById(id), delivery: DRY_RUN_DELIVERY };
}

export async function updateWorkflow(
  id: number,
  patch: Partial<{
    name: string;
    stage: string;
    kind: string;
    channel: string;
    description: string | null;
    is_active: boolean;
  }>
) {
  await requireTable(MKT_TABLES.workflows);
  const current = await workflowById(id);
  if (!current) throw notFound('Workflow');
  const next = {
    name: patch.name ?? current.name,
    stage: patch.stage ?? current.stage,
    kind: patch.kind ?? current.kind,
    channel: patch.channel ?? current.channel,
    description: patch.description !== undefined ? patch.description : current.description,
    is_active: patch.is_active !== undefined ? patch.is_active : current.is_active,
  };
  assertWorkflow(next);
  await exec(
    `UPDATE ${MKT_TABLES.workflows}
     SET name = ?, stage = ?, kind = ?, channel = ?, description = ?, is_active = ?
     WHERE id = ?`,
    [next.name, next.stage, next.kind, next.channel, next.description, next.is_active ? 1 : 0, id]
  );
  return { item: await workflowById(id), delivery: DRY_RUN_DELIVERY };
}

export async function deleteWorkflow(id: number) {
  await requireTable(MKT_TABLES.workflows);
  const changed = await exec(`DELETE FROM ${MKT_TABLES.workflows} WHERE id = ?`, [id]);
  if (!changed) throw notFound('Workflow');
  return { deleted: true };
}

const TEMPLATE_COLS = `id, channel, name, dlt_template_id, dlt_entity_id, sender_id, language, subject,
  body, status, created_by_name, DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') AS created_at`;

function mapTemplate(row: any) {
  return {
    id: num(row.id),
    channel: text(row.channel),
    name: text(row.name) ?? '',
    dlt_template_id: text(row.dlt_template_id),
    dlt_entity_id: text(row.dlt_entity_id),
    sender_id: text(row.sender_id),
    language: text(row.language),
    subject: text(row.subject),
    body: text(row.body) ?? '',
    status: text(row.status) ?? 'draft',
    created_by_name: text(row.created_by_name),
    created_at: text(row.created_at),
  };
}

export async function listTemplates(channel?: string) {
  if (!(await tableReady(MKT_TABLES.templates))) return { ready: false, rows: [] };
  const params: unknown[] = [];
  let where = '';
  if (channel) {
    where = 'WHERE channel = ?';
    params.push(channel);
  }
  const rows = await readRows(
    `SELECT ${TEMPLATE_COLS} FROM ${MKT_TABLES.templates} ${where} ORDER BY id DESC LIMIT 200`,
    params
  );
  if (!rows) return { ready: false, rows: [] };
  return { ready: true, rows: rows.map(mapTemplate) };
}

async function templateById(id: number) {
  const rows = await readRows(`SELECT ${TEMPLATE_COLS} FROM ${MKT_TABLES.templates} WHERE id = ?`, [
    id,
  ]);
  return rows?.[0] ? mapTemplate(rows[0]) : null;
}

export async function createTemplate(
  input: {
    channel: string;
    name: string;
    dlt_template_id?: string | null;
    dlt_entity_id?: string | null;
    sender_id?: string | null;
    language?: string | null;
    subject?: string | null;
    body: string;
    status?: string;
  },
  actor: Actor
) {
  await requireTable(MKT_TABLES.templates);
  assertTemplate(input);
  const id = await insertId(
    `INSERT INTO ${MKT_TABLES.templates}
      (channel, name, dlt_template_id, dlt_entity_id, sender_id, language, subject, body, status, created_by, created_by_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.channel,
      input.name,
      input.dlt_template_id ?? null,
      input.dlt_entity_id ?? null,
      input.sender_id ?? null,
      input.language ?? null,
      input.subject ?? null,
      input.body,
      input.status || 'draft',
      actor.id,
      actor.name,
    ]
  );
  return { item: await templateById(id), delivery: DRY_RUN_DELIVERY };
}

export async function updateTemplate(id: number, patch: Record<string, unknown>) {
  await requireTable(MKT_TABLES.templates);
  const current = await templateById(id);
  if (!current) throw notFound('Template');
  const next = {
    channel: (patch.channel as string) ?? current.channel ?? '',
    name: (patch.name as string) ?? current.name,
    dlt_template_id:
      patch.dlt_template_id !== undefined
        ? (patch.dlt_template_id as string | null)
        : current.dlt_template_id,
    dlt_entity_id:
      patch.dlt_entity_id !== undefined
        ? (patch.dlt_entity_id as string | null)
        : current.dlt_entity_id,
    sender_id:
      patch.sender_id !== undefined ? (patch.sender_id as string | null) : current.sender_id,
    language: patch.language !== undefined ? (patch.language as string | null) : current.language,
    subject: patch.subject !== undefined ? (patch.subject as string | null) : current.subject,
    body: (patch.body as string) ?? current.body,
    status: (patch.status as string) ?? current.status,
  };
  assertTemplate(next);
  await exec(
    `UPDATE ${MKT_TABLES.templates}
     SET channel = ?, name = ?, dlt_template_id = ?, dlt_entity_id = ?, sender_id = ?, language = ?,
         subject = ?, body = ?, status = ?
     WHERE id = ?`,
    [
      next.channel,
      next.name,
      next.dlt_template_id,
      next.dlt_entity_id,
      next.sender_id,
      next.language,
      next.subject,
      next.body,
      next.status,
      id,
    ]
  );
  return { item: await templateById(id), delivery: DRY_RUN_DELIVERY };
}

export async function deleteTemplate(id: number) {
  await requireTable(MKT_TABLES.templates);
  const changed = await exec(`DELETE FROM ${MKT_TABLES.templates} WHERE id = ?`, [id]);
  if (!changed) throw notFound('Template');
  return { deleted: true, delivery: DRY_RUN_DELIVERY };
}

function mapCourse(row: any) {
  return {
    id: num(row.id),
    title: text(row.title) ?? '',
    summary: text(row.summary),
    status: text(row.status) ?? 'draft',
    starts_on: text(row.starts_on),
    created_by_name: text(row.created_by_name),
    created_at: text(row.created_at),
  };
}

const COURSE_COLS = `id, title, summary, status, DATE_FORMAT(starts_on, '%Y-%m-%d') AS starts_on,
  created_by_name, DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') AS created_at`;

export async function listCourses() {
  if (!(await tableReady(MKT_TABLES.courses))) return { ready: false, rows: [] };
  const rows = await readRows(
    `SELECT ${COURSE_COLS} FROM ${MKT_TABLES.courses} ORDER BY id DESC LIMIT 200`
  );
  if (!rows) return { ready: false, rows: [] };
  return { ready: true, rows: rows.map(mapCourse) };
}

async function courseById(id: number) {
  const rows = await readRows(`SELECT ${COURSE_COLS} FROM ${MKT_TABLES.courses} WHERE id = ?`, [
    id,
  ]);
  return rows?.[0] ? mapCourse(rows[0]) : null;
}

export async function createCourse(
  input: { title: string; summary?: string | null; status?: string; starts_on?: string | null },
  actor: Actor
) {
  await requireTable(MKT_TABLES.courses);
  const id = await insertId(
    `INSERT INTO ${MKT_TABLES.courses} (title, summary, status, starts_on, created_by, created_by_name)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      input.title,
      input.summary ?? null,
      input.status || 'draft',
      input.starts_on ?? null,
      actor.id,
      actor.name,
    ]
  );
  return { item: await courseById(id), delivery: DRY_RUN_DELIVERY };
}

export async function updateCourse(
  id: number,
  patch: Partial<{
    title: string;
    summary: string | null;
    status: string;
    starts_on: string | null;
  }>
) {
  await requireTable(MKT_TABLES.courses);
  const current = await courseById(id);
  if (!current) throw notFound('Course');
  const next = {
    title: patch.title ?? current.title,
    summary: patch.summary !== undefined ? patch.summary : current.summary,
    status: patch.status ?? current.status,
    starts_on: patch.starts_on !== undefined ? patch.starts_on : current.starts_on,
  };
  await exec(
    `UPDATE ${MKT_TABLES.courses} SET title = ?, summary = ?, status = ?, starts_on = ? WHERE id = ?`,
    [next.title, next.summary, next.status, next.starts_on, id]
  );
  return { item: await courseById(id), delivery: DRY_RUN_DELIVERY };
}

export async function deleteCourse(id: number) {
  await requireTable(MKT_TABLES.courses);
  const changed = await exec(`DELETE FROM ${MKT_TABLES.courses} WHERE id = ?`, [id]);
  if (!changed) throw notFound('Course');
  return { deleted: true };
}

const WEBINAR_COLS = `id, title, host_name, DATE_FORMAT(scheduled_at, '%Y-%m-%d %H:%i') AS scheduled_at,
  status, notes, created_by_name, DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') AS created_at`;

function mapWebinar(row: any) {
  return {
    id: num(row.id),
    title: text(row.title) ?? '',
    host_name: text(row.host_name),
    scheduled_at: text(row.scheduled_at),
    status: text(row.status) ?? 'draft',
    notes: text(row.notes),
    created_by_name: text(row.created_by_name),
    created_at: text(row.created_at),
  };
}

export async function listWebinars() {
  if (!(await tableReady(MKT_TABLES.webinars))) return { ready: false, rows: [] };
  const rows = await readRows(
    `SELECT ${WEBINAR_COLS} FROM ${MKT_TABLES.webinars} ORDER BY id DESC LIMIT 200`
  );
  if (!rows) return { ready: false, rows: [] };
  return { ready: true, rows: rows.map(mapWebinar) };
}

async function webinarById(id: number) {
  const rows = await readRows(`SELECT ${WEBINAR_COLS} FROM ${MKT_TABLES.webinars} WHERE id = ?`, [
    id,
  ]);
  return rows?.[0] ? mapWebinar(rows[0]) : null;
}

function webinarWhen(value?: string | null) {
  if (!value) return null;
  const parsed = parseIstDateTime(value);
  if (!parsed) throw new MarketingRuleError(400, 'Webinar time must be a date and time.');
  return parsed;
}

export async function createWebinar(
  input: {
    title: string;
    host_name?: string | null;
    scheduled_at?: string | null;
    status?: string;
    notes?: string | null;
  },
  actor: Actor
) {
  await requireTable(MKT_TABLES.webinars);
  const id = await insertId(
    `INSERT INTO ${MKT_TABLES.webinars} (title, host_name, scheduled_at, status, notes, created_by, created_by_name)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      input.title,
      input.host_name ?? null,
      webinarWhen(input.scheduled_at),
      input.status || 'draft',
      input.notes ?? null,
      actor.id,
      actor.name,
    ]
  );
  return { item: await webinarById(id), delivery: DRY_RUN_DELIVERY };
}

export async function updateWebinar(
  id: number,
  patch: Partial<{
    title: string;
    host_name: string | null;
    scheduled_at: string | null;
    status: string;
    notes: string | null;
  }>
) {
  await requireTable(MKT_TABLES.webinars);
  const current = await webinarById(id);
  if (!current) throw notFound('Webinar');
  const scheduled =
    patch.scheduled_at !== undefined ? webinarWhen(patch.scheduled_at) : current.scheduled_at;
  await exec(
    `UPDATE ${MKT_TABLES.webinars}
     SET title = ?, host_name = ?, scheduled_at = ?, status = ?, notes = ?
     WHERE id = ?`,
    [
      patch.title ?? current.title,
      patch.host_name !== undefined ? patch.host_name : current.host_name,
      scheduled,
      patch.status ?? current.status,
      patch.notes !== undefined ? patch.notes : current.notes,
      id,
    ]
  );
  return { item: await webinarById(id), delivery: DRY_RUN_DELIVERY };
}

export async function deleteWebinar(id: number) {
  await requireTable(MKT_TABLES.webinars);
  const changed = await exec(`DELETE FROM ${MKT_TABLES.webinars} WHERE id = ?`, [id]);
  if (!changed) throw notFound('Webinar');
  return { deleted: true };
}

export async function listBlogs() {
  if (!(await tableReady('blogs'))) return { ready: false, rows: [], total: null };
  const total = await scalarCount('blogs');
  const rows = await readRows(
    `SELECT id, title, slug, category, is_active, DATE_FORMAT(\`date\`, '%Y-%m-%d') AS published_on
     FROM blogs ORDER BY id DESC LIMIT 50`
  );
  if (!rows) return { ready: false, rows: [], total: null };
  return {
    ready: true,
    total,
    rows: rows.map((row) => ({
      id: num(row.id),
      title: text(row.title) ?? '',
      slug: text(row.slug),
      category: text(row.category),
      is_active: Number(row.is_active) === 1,
      published_on: text(row.published_on),
    })),
  };
}

export async function listAds() {
  const rows: any[] = [];
  let ready = false;
  const legacyCampaigns = await scalarCount('campaigns');
  const legacyAds = await scalarCount('ad_campaigns');
  const total =
    legacyCampaigns === null && legacyAds === null
      ? null
      : (legacyCampaigns ?? 0) + (legacyAds ?? 0);
  if (await tableReady('campaigns')) {
    ready = true;
    const found = await readRows(
      `SELECT id, campaign_name AS name, platform, status, budget, spent_amount
       FROM campaigns ORDER BY id DESC LIMIT 50`
    );
    for (const row of found ?? []) {
      rows.push({
        id: num(row.id),
        name: text(row.name) ?? '',
        platform: text(row.platform),
        status: text(row.status),
        source_table: 'campaigns',
        budget: num(row.budget),
        recorded_spend: num(row.spent_amount),
      });
    }
  }
  if (await tableReady('ad_campaigns')) {
    ready = true;
    const found = await readRows(
      `SELECT id, name, platform, status, daily_budget, total_spent FROM ad_campaigns ORDER BY id DESC LIMIT 50`
    );
    for (const row of found ?? []) {
      rows.push({
        id: num(row.id),
        name: text(row.name) ?? '',
        platform: text(row.platform),
        status: text(row.status),
        source_table: 'ad_campaigns',
        budget: num(row.daily_budget),
        recorded_spend: num(row.total_spent),
      });
    }
  }
  return { ready, rows, total };
}

export async function listPosts() {
  if (!(await tableReady('marketing_posts'))) return { ready: false, rows: [], total: null };
  const total = await scalarCount('marketing_posts');
  const rows = await readRows(
    `SELECT id, title, platform, status FROM marketing_posts ORDER BY id DESC LIMIT 50`
  );
  if (!rows) return { ready: false, rows: [], total: null };
  return {
    ready: true,
    total,
    rows: rows.map((row) => ({
      id: num(row.id),
      title: text(row.title) ?? '',
      platform: text(row.platform),
      status: text(row.status),
    })),
  };
}

export async function listLegacyWebinars() {
  const cols = await schemaColumns().catch(() => new Map<string, Set<string>>());
  const set = cols.get('webinars');
  if (!set) return { ready: false, rows: [], total: null };
  const fields: string[] = [];
  if (set.has('id')) fields.push('id');
  if (set.has('title')) fields.push('title');
  if (set.has('host')) fields.push('host');
  if (set.has('description')) fields.push('description');
  if (set.has('scheduled_at')) {
    fields.push(`DATE_FORMAT(scheduled_at, '%Y-%m-%d %H:%i') AS scheduled_at`);
  }
  if (set.has('is_active')) fields.push('is_active');
  if (!fields.length) return { ready: true, rows: [], total: 0 };
  const order = set.has('id') ? 'ORDER BY id DESC' : '';
  const total = await scalarCount('webinars');
  const rows = await readRows(`SELECT ${fields.join(', ')} FROM webinars ${order} LIMIT 50`);
  if (!rows) return { ready: false, rows: [], total: null };
  return {
    ready: true,
    total,
    rows: rows.map((row) => ({
      id: num(row.id),
      title: text(row.title),
      host: text(row.host),
      description: text(row.description),
      scheduled_at: text(row.scheduled_at),
      is_active: row.is_active == null ? null : Number(row.is_active) === 1,
    })),
  };
}

function parseFaqs(raw: unknown): { q: string; a: string }[] {
  if (!raw) return [];
  try {
    const value = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(value)) return [];
    return value
      .filter((item) => item && typeof item.q === 'string')
      .map((item) => ({ q: String(item.q), a: String(item.a ?? '') }));
  } catch {
    return [];
  }
}

export async function getBrand() {
  if (!(await tableReady(MKT_TABLES.brand))) {
    return {
      ready: false,
      saved: false,
      offers: '',
      tone: '',
      faqs: [] as { q: string; a: string }[],
    };
  }
  const rows = await readRows(
    `SELECT offers, tone, faqs_json, DATE_FORMAT(updated_at, '%Y-%m-%d %H:%i') AS updated_at
     FROM ${MKT_TABLES.brand} WHERE id = 1`
  );
  const row = rows?.[0];
  if (!row)
    return {
      ready: true,
      saved: false,
      offers: '',
      tone: '',
      faqs: [] as { q: string; a: string }[],
    };
  return {
    ready: true,
    saved: true,
    offers: text(row.offers) ?? '',
    tone: text(row.tone) ?? '',
    faqs: parseFaqs(row.faqs_json),
    updated_at: text(row.updated_at),
  };
}

export async function saveBrand(
  input: { offers: string; tone: string; faqs: { q: string; a: string }[] },
  actor: Actor
) {
  await requireTable(MKT_TABLES.brand);
  await exec(
    `INSERT INTO ${MKT_TABLES.brand} (id, offers, tone, faqs_json, updated_by, updated_at)
     VALUES (1, ?, ?, ?, ?, NOW(3))
     ON DUPLICATE KEY UPDATE offers = VALUES(offers), tone = VALUES(tone), faqs_json = VALUES(faqs_json),
       updated_by = VALUES(updated_by), updated_at = NOW(3)`,
    [input.offers, input.tone, JSON.stringify(input.faqs), actor.id]
  );
  return getBrand();
}

export async function getGuardrails() {
  const base = {
    ready: false,
    saved: false,
    quiet_start: DEFAULT_QUIET.start,
    quiet_end: DEFAULT_QUIET.end,
    timezone: 'Asia/Kolkata',
    max_sms_per_day: DEFAULT_CAPS.smsPerDay,
    max_whatsapp_per_day: DEFAULT_CAPS.whatsappPerDay,
    max_email_per_week: DEFAULT_CAPS.emailPerWeek,
    external_sending: externalSending,
    quiet_hours_now: isQuietHoursIST(new Date(), DEFAULT_QUIET.start, DEFAULT_QUIET.end),
  };
  if (!(await tableReady(MKT_TABLES.guardrails))) return base;
  const rows = await readRows(
    `SELECT TIME_FORMAT(quiet_start, '%H:%i') AS quiet_start, TIME_FORMAT(quiet_end, '%H:%i') AS quiet_end,
            timezone, max_sms_per_day, max_whatsapp_per_day, max_email_per_week,
            DATE_FORMAT(updated_at, '%Y-%m-%d %H:%i') AS updated_at
     FROM ${MKT_TABLES.guardrails} WHERE id = 1`
  );
  const row = rows?.[0];
  if (!row) {
    return {
      ...base,
      ready: true,
      quiet_hours_now: isQuietHoursIST(new Date(), base.quiet_start, base.quiet_end),
    };
  }
  const quietStart = text(row.quiet_start) ?? DEFAULT_QUIET.start;
  const quietEnd = text(row.quiet_end) ?? DEFAULT_QUIET.end;
  return {
    ready: true,
    saved: true,
    quiet_start: quietStart,
    quiet_end: quietEnd,
    timezone: text(row.timezone) ?? 'Asia/Kolkata',
    max_sms_per_day: num(row.max_sms_per_day) ?? DEFAULT_CAPS.smsPerDay,
    max_whatsapp_per_day: num(row.max_whatsapp_per_day) ?? DEFAULT_CAPS.whatsappPerDay,
    max_email_per_week: num(row.max_email_per_week) ?? DEFAULT_CAPS.emailPerWeek,
    updated_at: text(row.updated_at),
    external_sending: externalSending,
    quiet_hours_now: isQuietHoursIST(new Date(), quietStart, quietEnd),
  };
}

export async function saveGuardrails(
  input: {
    quiet_start: string;
    quiet_end: string;
    max_sms_per_day: number;
    max_whatsapp_per_day: number;
    max_email_per_week: number;
  },
  actor: Actor
) {
  await requireTable(MKT_TABLES.guardrails);
  await exec(
    `INSERT INTO ${MKT_TABLES.guardrails}
      (id, quiet_start, quiet_end, timezone, max_sms_per_day, max_whatsapp_per_day, max_email_per_week,
       sms_enabled, whatsapp_enabled, email_enabled, paid_spend_enabled, sending_mode, updated_by, updated_at)
     VALUES (1, ?, ?, 'Asia/Kolkata', ?, ?, ?, 0, 0, 0, 0, 'dry_run', ?, NOW(3))
     ON DUPLICATE KEY UPDATE
       quiet_start = VALUES(quiet_start), quiet_end = VALUES(quiet_end), timezone = 'Asia/Kolkata',
       max_sms_per_day = VALUES(max_sms_per_day), max_whatsapp_per_day = VALUES(max_whatsapp_per_day),
       max_email_per_week = VALUES(max_email_per_week),
       sms_enabled = 0, whatsapp_enabled = 0, email_enabled = 0, paid_spend_enabled = 0,
       sending_mode = 'dry_run', updated_by = VALUES(updated_by), updated_at = NOW(3)`,
    [
      `${input.quiet_start}:00`,
      `${input.quiet_end}:00`,
      input.max_sms_per_day,
      input.max_whatsapp_per_day,
      input.max_email_per_week,
      actor.id,
    ]
  );
  return getGuardrails();
}

export async function listDryRun() {
  if (!(await tableReady(MKT_TABLES.dryRun))) return { ready: false, rows: [] };
  const rows = await readRows(
    `SELECT id, action, channel, entity_type, entity_id, actor_name, detail, external_dispatched,
            DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') AS created_at
     FROM ${MKT_TABLES.dryRun} ORDER BY id DESC LIMIT 40`
  );
  if (!rows) return { ready: false, rows: [] };
  return {
    ready: true,
    rows: rows.map((row) => ({
      id: num(row.id),
      action: text(row.action),
      channel: text(row.channel),
      entity_type: text(row.entity_type),
      entity_id: num(row.entity_id),
      actor_name: text(row.actor_name),
      detail: text(row.detail),
      external_dispatched: false,
      created_at: text(row.created_at),
    })),
  };
}

async function logDryRun(entry: {
  action: string;
  channel: string | null;
  entityType: string;
  entityId: number;
  actor: Actor;
  detail: string;
}) {
  if (!(await tableReady(MKT_TABLES.dryRun))) return;
  await exec(
    `INSERT INTO ${MKT_TABLES.dryRun}
      (action, channel, entity_type, entity_id, actor_id, actor_name, detail, external_dispatched)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0)`,
    [
      entry.action,
      entry.channel,
      entry.entityType,
      entry.entityId,
      entry.actor.id,
      entry.actor.name,
      entry.detail,
    ]
  );
}

export async function funnel() {
  const [leads, workflows] = await Promise.all([leadStats(), listWorkflows()]);
  const rows = workflows.rows;
  return {
    generation: {
      ready: leads.ready,
      total: leads.total,
      by_source: leads.bySource,
      workflows_ready: workflows.ready,
      workflows: rows.filter((row) => row.stage === 'lead_generation'),
    },
    nurturing: {
      leads_ready: leads.ready,
      customers: leads.customers,
      workflows_ready: workflows.ready,
      workflows: rows.filter((row) => row.stage === 'lead_nurturing' && row.is_active),
    },
    retention: {
      workflows_ready: workflows.ready,
      workflows: rows.filter((row) => row.stage === 'client_retention' && row.is_active),
    },
  };
}
