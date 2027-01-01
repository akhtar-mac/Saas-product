/**
 * Phase 2 tables (MIGRATION-MARKETING-AUTOMATION-2.sql).
 * Missing tables return empty results. Writes throw TABLES_NOT_READY.
 */
import { prisma } from '../config/db.js';
import { hasTable } from '../rbac/schema-features.js';
import {
  CHANNEL_IDS,
  MarketingRuleError,
  defaultDailyCap,
  defaultExternalEnabled,
  type PostingMode,
} from './policy.js';
import type { Actor } from './data.js';

export const P2 = {
  kill: 'mkt_auto_kill_switch',
  channels: 'mkt_auto_channel_settings',
  accounts: 'mkt_auto_postiz_accounts',
  attempts: 'mkt_auto_publish_attempts',
  posts: 'mkt_auto_post_analytics',
  accountStats: 'mkt_auto_account_analytics',
  memory: 'mkt_auto_brand_memory',
  learnings: 'mkt_auto_learnings',
  coach: 'mkt_auto_coach_runs',
  dry: 'mkt_auto_dry_run_log',
  inbox: 'mkt_auto_inbox',
} as const;

const NOT_READY = 'Marketing phase 2 tables are not on this database yet.';

function num(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'bigint') return Number(value);
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
function text(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}
function isMissing(err: unknown): boolean {
  const anyErr = err as { message?: string; code?: string; meta?: { code?: string } };
  const code = String(anyErr?.meta?.code || anyErr?.code || '');
  const msg = String(anyErr?.message || '');
  return (
    code === '1146' || code === '1054' || /doesn't exist|Unknown column|ER_NO_SUCH_TABLE/i.test(msg)
  );
}
async function ready(table: string): Promise<boolean> {
  try {
    return await hasTable(table);
  } catch {
    return false;
  }
}
async function requireTable(table: string) {
  if (!(await ready(table))) throw new MarketingRuleError(409, NOT_READY, 'TABLES_NOT_READY');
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

export async function getKillSwitch() {
  if (!(await ready(P2.kill))) return { ready: false, locked: true, saved: false };
  const rows = await readRows(
    `SELECT locked, DATE_FORMAT(updated_at, '%Y-%m-%d %H:%i') AS updated_at FROM ${P2.kill} WHERE id = 1`
  );
  if (!rows) return { ready: false, locked: true, saved: false };
  if (!rows[0]) return { ready: true, locked: true, saved: false, updated_at: null };
  return {
    ready: true,
    locked: Number(rows[0].locked) !== 0,
    saved: true,
    updated_at: text(rows[0].updated_at),
  };
}

export async function setKillSwitch(locked: boolean, actor: Actor) {
  await requireTable(P2.kill);
  await exec(
    `INSERT INTO ${P2.kill} (id, locked, updated_by, updated_at) VALUES (1, ?, ?, NOW(3))
     ON DUPLICATE KEY UPDATE locked = VALUES(locked), updated_by = VALUES(updated_by), updated_at = NOW(3)`,
    [locked ? 1 : 0, actor.id]
  );
  return getKillSwitch();
}

export interface ChannelSetting {
  channel: string;
  mode: PostingMode;
  external_enabled: boolean;
  daily_cap: number;
  saved: boolean;
}

export async function listChannelSettings(): Promise<{ ready: boolean; rows: ChannelSetting[] }> {
  const tableReady = await ready(P2.channels);
  const stored = new Map<string, any>();
  if (tableReady) {
    const rows = await readRows(
      `SELECT channel, mode, external_enabled, daily_cap FROM ${P2.channels}`
    );
    for (const row of rows || []) stored.set(String(row.channel), row);
  }
  return {
    ready: tableReady,
    rows: CHANNEL_IDS.map((channel) => {
      const row = stored.get(channel);
      return {
        channel,
        mode: row?.mode === 'auto' ? 'auto' : 'needs_approval',
        external_enabled: row
          ? Number(row.external_enabled) === 1
          : defaultExternalEnabled(channel),
        daily_cap: num(row?.daily_cap) ?? defaultDailyCap(channel),
        saved: Boolean(row),
      };
    }),
  };
}

export async function saveChannelSetting(
  input: {
    channel: string;
    mode: PostingMode;
    external_enabled: boolean;
    daily_cap?: number | null;
  },
  actor: Actor
) {
  await requireTable(P2.channels);
  if (!(CHANNEL_IDS as readonly string[]).includes(input.channel)) {
    throw new MarketingRuleError(400, 'Unknown channel.');
  }
  if (input.mode !== 'needs_approval' && input.mode !== 'auto') {
    throw new MarketingRuleError(400, 'Mode must be needs approval or auto.');
  }
  await exec(
    `INSERT INTO ${P2.channels} (channel, mode, external_enabled, daily_cap, updated_by)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE mode = VALUES(mode), external_enabled = VALUES(external_enabled),
       daily_cap = VALUES(daily_cap), updated_by = VALUES(updated_by)`,
    [input.channel, input.mode, input.external_enabled ? 1 : 0, input.daily_cap ?? null, actor.id]
  );
  const all = await listChannelSettings();
  return all.rows.find((row) => row.channel === input.channel) || null;
}

export async function replacePostizAccounts(
  rows: {
    id: string;
    name: string;
    identifier: string;
    picture: string | null;
    disabled: boolean;
    profile: string | null;
  }[]
) {
  if (!(await ready(P2.accounts))) return { ready: false };
  for (const row of rows) {
    if (!row.id) continue;
    await exec(
      `INSERT INTO ${P2.accounts}
        (postiz_integration_id, provider, name, profile, picture_url, disabled, status, last_synced_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NOW(3))
       ON DUPLICATE KEY UPDATE provider = VALUES(provider), name = VALUES(name), profile = VALUES(profile),
         picture_url = VALUES(picture_url), disabled = VALUES(disabled), status = VALUES(status), last_synced_at = NOW(3)`,
      [
        row.id,
        row.identifier,
        row.name,
        row.profile,
        row.picture,
        row.disabled ? 1 : 0,
        row.disabled ? 'expired' : 'connected',
      ]
    );
  }
  return { ready: true };
}

export async function listCachedAccounts() {
  if (!(await ready(P2.accounts))) return { ready: false, rows: [] as any[] };
  const rows = await readRows(
    `SELECT postiz_integration_id, provider, name, profile, picture_url, disabled, status,
            DATE_FORMAT(last_synced_at, '%Y-%m-%d %H:%i') AS last_synced_at
     FROM ${P2.accounts} ORDER BY provider, id`
  );
  if (!rows) return { ready: false, rows: [] };
  return {
    ready: true,
    rows: rows.map((row) => ({
      id: text(row.postiz_integration_id),
      provider: text(row.provider),
      name: text(row.name),
      profile: text(row.profile),
      picture_url: text(row.picture_url),
      disabled: Number(row.disabled) === 1,
      status: text(row.status) || 'connected',
      last_synced_at: text(row.last_synced_at),
    })),
  };
}

export async function saveDirectAccount(input: {
  provider: string;
  name: string;
  profile?: string | null;
}) {
  const id = `direct_${input.provider}_${Date.now()}`;
  await exec(
    `INSERT INTO ${P2.accounts}
      (postiz_integration_id, provider, name, profile, disabled, status, last_synced_at)
     VALUES (?, ?, ?, ?, 0, 'connected', NOW(3))
     ON DUPLICATE KEY UPDATE
       name = VALUES(name), profile = VALUES(profile), disabled = 0, status = 'connected', last_synced_at = NOW(3)`,
    [id, input.provider, input.name, input.profile ?? null]
  );

  try {
    const { exec: cpExec } = await import('node:child_process');
    const safeName = input.name.replace(/'/g, "''");
    const safeProfile = (input.profile || '').replace(/'/g, "''");
    const psqlCmd = `docker exec -i postiz-postgres psql -U postiz-user -d postiz-db-local -c "INSERT INTO \\\"Integration\\\" (id, \\\"internalId\\\", \\\"organizationId\\\", name, \\\"providerIdentifier\\\", type, token, disabled, profile) VALUES ('${id}', '${id}', '4369222a-11ea-48bd-8714-1e93b85b07ba', '${safeName}', '${input.provider}', 'social', 'manual-linked', false, '${safeProfile}') ON CONFLICT (\\\"organizationId\\\", \\\"internalId\\\") DO UPDATE SET name = EXCLUDED.name, profile = EXCLUDED.profile, disabled = false;"`;
    cpExec(psqlCmd);
  } catch {}

  return { id, provider: input.provider, name: input.name, profile: input.profile };
}

export async function removeAccount(id: string) {
  await exec(`DELETE FROM ${P2.accounts} WHERE postiz_integration_id = ?`, [id]);
  try {
    const { exec: cpExec } = await import('node:child_process');
    const psqlCmd = `docker exec -i postiz-postgres psql -U postiz-user -d postiz-db-local -c "DELETE FROM \\\"Integration\\\" WHERE id = '${id}' OR \\\"internalId\\\" = '${id}';"`;
    cpExec(psqlCmd);
  } catch {}
  return { success: true };
}

export async function listDispatchInbox() {
  if (!(await ready(P2.inbox))) return [];
  const rows = await readRows(
    `SELECT id, channel, platform, title, body, status, decision_note,
            DATE_FORMAT(scheduled_at, '%Y-%m-%d %H:%i') AS scheduled_at
     FROM ${P2.inbox}
     WHERE status IN ('pending','edited','approved','scheduled')
     ORDER BY id ASC LIMIT 100`
  );
  return (rows || []).map((row) => ({
    id: num(row.id) || 0,
    channel: text(row.channel) || '',
    platform: text(row.platform),
    title: text(row.title) || '',
    body: text(row.body) || '',
    status: text(row.status) || '',
    decision_note: text(row.decision_note),
    scheduled_at: text(row.scheduled_at),
  }));
}

export async function getPublishAttempt(inboxId: number) {
  if (!(await ready(P2.attempts))) return null;
  const rows = await readRows(
    `SELECT outcome, postiz_post_id, TIMESTAMPDIFF(MINUTE, updated_at, NOW(3)) AS age_min
     FROM ${P2.attempts} WHERE inbox_id = ?`,
    [inboxId]
  );
  if (!rows?.[0]) return null;
  return {
    outcome: String(rows[0].outcome),
    postiz_post_id: text(rows[0].postiz_post_id),
    age_min: num(rows[0].age_min) ?? 0,
  };
}

export async function claimPublish(inboxId: number) {
  await requireTable(P2.attempts);
  const existing = await getPublishAttempt(inboxId);
  if (existing?.postiz_post_id) return { claimed: false, reason: 'already-sent' as const };
  if (existing && ['published', 'scheduled'].includes(existing.outcome)) {
    return { claimed: false, reason: 'already-sent' as const };
  }
  if (existing && existing.outcome === 'started' && existing.age_min < 15) {
    return { claimed: false, reason: 'in-progress' as const };
  }
  if (!existing) {
    await exec(`INSERT INTO ${P2.attempts} (inbox_id, outcome) VALUES (?, 'started')`, [inboxId]);
  } else {
    await exec(`UPDATE ${P2.attempts} SET outcome = 'started', detail = NULL WHERE inbox_id = ?`, [
      inboxId,
    ]);
  }
  return { claimed: true as const };
}

export async function finishPublish(
  inboxId: number,
  outcome: 'published' | 'scheduled' | 'error',
  postizPostId: string | null,
  detail: string
) {
  await exec(
    `UPDATE ${P2.attempts} SET outcome = ?, postiz_post_id = ?, detail = ? WHERE inbox_id = ?`,
    [outcome, postizPostId, detail.slice(0, 500), inboxId]
  );
}

export async function publishesLastDay(): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (!(await ready(P2.attempts)) || !(await ready(P2.inbox))) return map;
  const rows = await readRows(
    `SELECT i.channel, COUNT(*) AS c
     FROM ${P2.attempts} a JOIN ${P2.inbox} i ON i.id = a.inbox_id
     WHERE a.outcome IN ('published','scheduled') AND a.updated_at >= NOW(3) - INTERVAL 1 DAY
     GROUP BY i.channel`
  );
  for (const row of rows || []) map.set(String(row.channel), num(row.c) ?? 0);
  return map;
}

export async function logWorkerDryRun(inboxId: number, channel: string | null, detail: string) {
  if (!(await ready(P2.dry))) return;
  const recent = await readRows(
    `SELECT id FROM ${P2.dry}
     WHERE entity_type = 'inbox' AND entity_id = ? AND action = 'worker'
       AND created_at >= NOW(3) - INTERVAL 12 HOUR LIMIT 1`,
    [inboxId]
  );
  if (recent && recent.length) return;
  await exec(
    `INSERT INTO ${P2.dry} (action, channel, entity_type, entity_id, detail, external_dispatched)
     VALUES ('worker', ?, 'inbox', ?, ?, 0)`,
    [channel, inboxId, detail.slice(0, 500)]
  );
}

export async function insertCoachDraft(
  input: { channel: string; platform: string | null; title: string; body: string },
  actor: Actor
) {
  await requireTable(P2.inbox);
  await exec(
    `INSERT INTO ${P2.inbox} (channel, platform, title, body, status, decision_note, created_by, created_by_name)
     VALUES (?, ?, ?, ?, 'pending', 'coach', ?, ?)`,
    [input.channel, input.platform, input.title, input.body, actor.id, actor.name || 'AI Coach']
  );
}

export async function getMemory() {
  const empty = { ready: false, saved: false, offers: '', audience: '', tone: '', goals: '' };
  if (!(await ready(P2.memory))) return empty;
  const rows = await readRows(
    `SELECT offers, audience, tone, goals FROM ${P2.memory} WHERE id = 1`
  );
  if (!rows) return empty;
  if (!rows[0]) return { ...empty, ready: true };
  return {
    ready: true,
    saved: true,
    offers: text(rows[0].offers) ?? '',
    audience: text(rows[0].audience) ?? '',
    tone: text(rows[0].tone) ?? '',
    goals: text(rows[0].goals) ?? '',
  };
}

export async function saveMemory(
  input: { offers: string; audience: string; tone: string; goals: string },
  actor: Actor
) {
  await requireTable(P2.memory);
  await exec(
    `INSERT INTO ${P2.memory} (id, offers, audience, tone, goals, updated_by) VALUES (1, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE offers = VALUES(offers), audience = VALUES(audience), tone = VALUES(tone),
       goals = VALUES(goals), updated_by = VALUES(updated_by)`,
    [input.offers, input.audience, input.tone, input.goals, actor.id]
  );
  return getMemory();
}

export async function listLearnings() {
  if (!(await ready(P2.learnings))) return { ready: false, rows: [] };
  const rows = await readRows(
    `SELECT id, summary, worked, failed, DATE_FORMAT(period_start, '%Y-%m-%d') AS period_start,
            DATE_FORMAT(period_end, '%Y-%m-%d') AS period_end,
            DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') AS created_at
     FROM ${P2.learnings} ORDER BY id DESC LIMIT 12`
  );
  if (!rows) return { ready: false, rows: [] };
  return { ready: true, rows };
}

export async function learningThisWeek(): Promise<boolean> {
  if (!(await ready(P2.learnings))) return true;
  const rows = await readRows(
    `SELECT id FROM ${P2.learnings} WHERE created_at >= NOW(3) - INTERVAL 7 DAY LIMIT 1`
  );
  return Boolean(rows && rows.length);
}

export async function addLearning(input: {
  summary: string;
  worked: string;
  failed: string;
  start: string;
  end: string;
}) {
  if (!(await ready(P2.learnings))) return;
  await exec(
    `INSERT INTO ${P2.learnings} (period_start, period_end, summary, worked, failed, source) VALUES (?, ?, ?, ?, ?, 'coach')`,
    [input.start, input.end, input.summary, input.worked, input.failed]
  );
}

export async function getCoachRun(runDate: string) {
  if (!(await ready(P2.coach))) return { ready: false, run: null };
  const rows = await readRows(
    `SELECT run_date, configured, focus_json, note, DATE_FORMAT(updated_at, '%Y-%m-%d %H:%i') AS updated_at
     FROM ${P2.coach} WHERE run_date = ?`,
    [runDate]
  );
  if (!rows) return { ready: false, run: null };
  if (!rows[0]) return { ready: true, run: null };
  return { ready: true, run: mapCoach(rows[0]) };
}

export async function latestCoachRun() {
  if (!(await ready(P2.coach))) return { ready: false, run: null };
  const rows = await readRows(
    `SELECT run_date, configured, focus_json, note, DATE_FORMAT(updated_at, '%Y-%m-%d %H:%i') AS updated_at
     FROM ${P2.coach} ORDER BY run_date DESC LIMIT 1`
  );
  if (!rows) return { ready: false, run: null };
  return { ready: true, run: rows[0] ? mapCoach(rows[0]) : null };
}

function mapCoach(row: any) {
  let focus: any[] = [];
  try {
    const parsed = JSON.parse(String(row.focus_json || '[]'));
    if (Array.isArray(parsed)) focus = parsed;
  } catch {
    focus = [];
  }
  return {
    run_date: text(row.run_date),
    configured: Number(row.configured) === 1,
    focus,
    note: text(row.note),
    updated_at: text(row.updated_at),
  };
}

export async function saveCoachRun(input: {
  runDate: string;
  configured: boolean;
  focus: unknown;
  note: string;
}) {
  await requireTable(P2.coach);
  await exec(
    `INSERT INTO ${P2.coach} (run_date, configured, focus_json, note) VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE configured = VALUES(configured), focus_json = VALUES(focus_json), note = VALUES(note)`,
    [input.runDate, input.configured ? 1 : 0, JSON.stringify(input.focus), input.note.slice(0, 500)]
  );
  return getCoachRun(input.runDate);
}

export async function upsertPostAnalytics(row: {
  postiz_post_id: string;
  integration_id: string | null;
  platform: string | null;
  state: string | null;
  publish_at: string | null;
  release_url: string | null;
  impressions: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  metrics_json: string | null;
}) {
  if (!(await ready(P2.posts)) || !row.postiz_post_id) return;
  await exec(
    `INSERT INTO ${P2.posts}
      (postiz_post_id, integration_id, platform, state, publish_at, release_url, impressions, likes, comments, shares, metrics_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE state = VALUES(state), release_url = VALUES(release_url), impressions = VALUES(impressions),
       likes = VALUES(likes), comments = VALUES(comments), shares = VALUES(shares), metrics_json = VALUES(metrics_json),
       synced_at = NOW(3)`,
    [
      row.postiz_post_id,
      row.integration_id,
      row.platform,
      row.state,
      row.publish_at,
      row.release_url,
      row.impressions,
      row.likes,
      row.comments,
      row.shares,
      row.metrics_json,
    ]
  );
}

export async function upsertAccountAnalytics(row: {
  integration_id: string;
  platform: string | null;
  snapshot_date: string;
  impressions: number | null;
  followers: number | null;
  engagement: number | null;
  metrics_json: string | null;
}) {
  if (!(await ready(P2.accountStats))) return;
  await exec(
    `INSERT INTO ${P2.accountStats}
      (integration_id, platform, snapshot_date, impressions, followers, engagement, metrics_json)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE impressions = VALUES(impressions), followers = VALUES(followers),
       engagement = VALUES(engagement), metrics_json = VALUES(metrics_json), synced_at = NOW(3)`,
    [
      row.integration_id,
      row.platform,
      row.snapshot_date,
      row.impressions,
      row.followers,
      row.engagement,
      row.metrics_json,
    ]
  );
}

export async function listPostAnalytics() {
  if (!(await ready(P2.posts))) return { ready: false, rows: [] };
  const rows = await readRows(
    `SELECT postiz_post_id, platform, state, release_url, impressions, likes, comments, shares,
            DATE_FORMAT(publish_at, '%Y-%m-%d %H:%i') AS publish_at
     FROM ${P2.posts} ORDER BY synced_at DESC LIMIT 30`
  );
  if (!rows) return { ready: false, rows: [] };
  return {
    ready: true,
    rows: rows.map((row) => ({
      postiz_post_id: text(row.postiz_post_id),
      platform: text(row.platform),
      state: text(row.state),
      release_url: text(row.release_url),
      impressions: num(row.impressions),
      likes: num(row.likes),
      comments: num(row.comments),
      shares: num(row.shares),
      publish_at: text(row.publish_at),
    })),
  };
}

export function metricNumber(source: any, keys: string[]): number | null {
  if (!source || typeof source !== 'object') return null;
  for (const key of keys) {
    if (source[key] !== undefined && source[key] !== null && source[key] !== '') {
      const n = Number(source[key]);
      if (Number.isFinite(n)) return n;
    }
  }
  return null;
}
