import { prisma } from '../config/db.js';
import { runCoachModel, type CoachPlan } from './ollama.adapter.js';
import { createPostizClient } from './postiz.adapter.js';
import { evaluatePost, isCoachMinute, istMinutes } from './posting-guardrails.js';
import {
  countRecentPosts,
  ensureMarketingStore,
  readMemory,
  readPolicies,
  readPostingEnabled,
  recordAttempt,
} from './marketing-store.js';
import { getServerIntegrations } from './tenant-settings.service.js';

let timer: NodeJS.Timeout | null = null;
let running = false;

export function workerEnabled(): boolean {
  return process.env.MARKETING_AUTOMATION_WORKER === 'on';
}

async function guardrailRow() {
  const rows = await prisma.$queryRawUnsafe<any[]>(`SELECT * FROM ma_guardrails WHERE id = 1`);
  return (
    rows[0] || {
      quiet_hours_start: '21:00',
      quiet_hours_end: '09:00',
      promo_cooldown_hours: 72,
      daily_spend_cap: 2000,
      posting_enabled: 0,
    }
  );
}

export async function runCoach(now = new Date()): Promise<CoachPlan & { skipped?: string }> {
  await ensureMarketingStore();
  const day = istMinutes(now).date;
  const existing = await prisma.$queryRawUnsafe<any[]>(
    `SELECT run_date FROM ma_coach_runs WHERE run_date = ?`,
    day
  );
  if (existing.length) return { ...(await skippedPlan()), skipped: 'already-ran' };
  const memory = await readMemory();
  const config = await getServerIntegrations();
  const plan = await runCoachModel(
    { baseUrl: config.ollamaBaseUrl, model: config.ollamaModel, apiKey: config.ollamaApiKey },
    memory
  );
  for (const item of plan.focus) {
    await prisma.$executeRawUnsafe(
      `INSERT INTO ma_focus_items (run_date, title, reason, source) VALUES (?, ?, ?, ?)`,
      day,
      item.title,
      item.reason,
      plan.source
    );
  }
  for (const draft of plan.drafts) {
    await prisma.$executeRawUnsafe(
      `INSERT INTO ma_approvals (channel, kind, title, body, status, confidence, stage, posted)
       VALUES (?, 'post', ?, ?, 'pending', 0.7, 'nurturing', 0)`,
      draft.channel,
      draft.title,
      draft.body
    );
  }
  await prisma.$executeRawUnsafe(
    `INSERT INTO ma_coach_runs (run_date, source) VALUES (?, ?)`,
    day,
    plan.source
  );
  return plan;
}

async function skippedPlan(): Promise<CoachPlan> {
  return { source: 'rules', focus: [], drafts: [], note: 'Coach already ran today.' };
}

export async function publishApproved(now = new Date()) {
  await ensureMarketingStore();
  const guard = await guardrailRow();
  const policies = await readPolicies();
  const postingEnabled = Boolean(guard.posting_enabled) && (await readPostingEnabled());
  const config = await getServerIntegrations();
  const postiz = createPostizClient(config.postizBaseUrl, config.postizApiKey);
  const listed = postiz.configured
    ? await postiz.listIntegrations()
    : { ok: false as const, error: '' };
  const rows = await prisma.$queryRawUnsafe<any[]>(
    `SELECT * FROM ma_approvals WHERE posted = 0 AND status IN ('pending', 'approved', 'edited')`
  );
  for (const row of rows) {
    const policy = policies.find((item) => item.channel === row.channel);
    const mode = policy?.mode || 'needs_approval';
    const approved = row.status === 'approved' || row.status === 'edited';
    const since = new Date(now.getTime() - Number(guard.promo_cooldown_hours || 72) * 3600_000);
    const decision = evaluatePost({
      postingEnabled,
      channelEnabled: Boolean(policy?.enabled),
      mode,
      approved,
      now,
      quietStart: guard.quiet_hours_start || '21:00',
      quietEnd: guard.quiet_hours_end || '09:00',
      postsInWindow: await countRecentPosts(String(row.channel), since),
      maxPostsInWindow: 1,
      proposedSpend: 0,
      spendCap: Number(guard.daily_spend_cap || 0),
    });
    if (!decision.allow) continue;
    if (!postiz.configured || !listed.ok) continue;
    const integration = listed.rows.find(
      (item) => item.identifier === row.channel && !item.disabled
    );
    if (!integration) continue;
    const sent = await postiz.createPost({
      integrationId: integration.id,
      identifier: integration.identifier,
      content: String(row.body || ''),
      title: String(row.title || 'Update'),
      when: now.toISOString(),
    });
    await recordAttempt(String(row.channel), sent.ok ? 'sent' : 'failed');
    if (sent.ok) {
      await prisma.$executeRawUnsafe(
        `UPDATE ma_approvals SET posted = 1, status = 'approved' WHERE id = ?`,
        row.id
      );
    }
  }
}

export async function tickMarketing(now = new Date()) {
  if (isCoachMinute(now)) await runCoach(now);
  await publishApproved(now);
}

export function startMarketingWorker() {
  if (!workerEnabled() || timer) return;
  timer = setInterval(() => {
    if (running) return;
    running = true;
    tickMarketing()
      .catch((err) => console.warn('marketing worker:', (err as Error).message))
      .finally(() => {
        running = false;
      });
  }, 60_000);
  timer.unref?.();
}
