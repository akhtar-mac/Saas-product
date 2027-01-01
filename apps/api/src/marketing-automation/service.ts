/**
 * Publish, analytics sync, and the daily coach.
 * Postiz is called only when decideDispatch says publish or schedule.
 */
import { logger } from '../utils/logger.js';
import {
  automationEnv,
  ensureEnvFromDb,
  integrationStatus,
  postizConfigured,
} from './automation-env.js';
import { ollamaCoach } from './coach/ollama.js';
import { coachFallback, type CoachPacket, type CoachPlan } from './coach/fallback.js';
import * as data from './data.js';
import {
  CHANNEL_IDS,
  MarketingRuleError,
  clockInQuietHours,
  decideDispatch,
  istDate,
  istStamp,
  istWallToIso,
  paidSpendAllowed,
} from './policy.js';
import * as p2 from './phase2-data.js';
import {
  POSTIZ_PROVIDERS,
  accountStatus,
  buildPostizPayload,
  createPostizClient,
  postIdFromCreate,
  type PostizIntegration,
} from './providers/postiz/client.js';

let publishLock = false;
let syncLock = false;
let coachLock = false;

function providerFor(platform: string | null, accounts: PostizIntegration[]) {
  const connected = accounts.filter((row) => !row.disabled && row.id);
  if (platform) {
    return (
      connected.find((row) => row.identifier === platform) ||
      connected.find((row) => row.identifier.startsWith(platform)) ||
      null
    );
  }
  return connected[0] || null;
}

export async function syncAccounts() {
  await ensureEnvFromDb();
  const env = automationEnv();
  const cached = await p2.listCachedAccounts();
  if (!postizConfigured(env)) {
    return {
      configured: false,
      reachable: false,
      accounts: mergeAccounts(cached.rows),
      message: 'Postiz is not configured.',
    };
  }
  try {
    const client = createPostizClient({ baseUrl: env.postizBaseUrl, apiKey: env.postizApiKey });
    const live = await client.listIntegrations();
    await p2.replacePostizAccounts(live);
    const again = await p2.listCachedAccounts();
    return {
      configured: true,
      reachable: true,
      accounts: mergeAccounts(again.ready ? again.rows : liveAsRows(live)),
      message: null,
    };
  } catch (err) {
    logger.warn('Postiz account sync failed', {
      status: (err as { status?: number }).status || 'network',
    });
    return {
      configured: true,
      reachable: false,
      accounts: mergeAccounts(cached.rows),
      message: 'Postiz did not respond. Showing the last saved accounts.',
    };
  }
}

function liveAsRows(rows: PostizIntegration[]) {
  return rows.map((row) => ({
    id: row.id,
    provider: row.identifier,
    name: row.name,
    profile: row.profile,
    picture_url: row.picture,
    disabled: row.disabled,
    status: accountStatus(row),
    last_synced_at: null,
  }));
}

function mergeAccounts(rows: any[]) {
  const byProvider = new Map<string, any[]>();
  for (const row of rows) {
    const key = String(row.provider || '');
    if (!byProvider.has(key)) byProvider.set(key, []);
    byProvider.get(key)!.push(row);
  }
  const listed = POSTIZ_PROVIDERS.map((provider) => {
    const found = byProvider.get(provider.id) || [];
    if (!found.length) {
      return {
        provider: provider.id,
        label: provider.label,
        status: 'not_connected' as const,
        accounts: [],
      };
    }
    return {
      provider: provider.id,
      label: provider.label,
      status: found.some((row) => row.status === 'connected' && !row.disabled)
        ? 'connected'
        : 'expired',
      accounts: found,
    };
  });
  const known = new Set(POSTIZ_PROVIDERS.map((provider) => provider.id));
  const extra = [...byProvider.entries()]
    .filter(([provider]) => !known.has(provider as (typeof POSTIZ_PROVIDERS)[number]['id']))
    .map(([provider, accounts]) => ({
      provider,
      label: provider,
      status: accounts.some((row) => !row.disabled) ? ('connected' as const) : ('expired' as const),
      accounts,
    }));
  return [...listed, ...extra];
}

export async function connectAccount(provider: string) {
  await ensureEnvFromDb();
  const known =
    POSTIZ_PROVIDERS.some((row) => row.id === provider) || provider === 'instagram-standalone';
  if (!known) throw new MarketingRuleError(400, 'Choose a supported social account.');
  const env = automationEnv();
  if (!postizConfigured(env)) {
    return { configured: false, url: null as string | null, message: 'Postiz is not configured.' };
  }
  const client = createPostizClient({ baseUrl: env.postizBaseUrl, apiKey: env.postizApiKey });
  try {
    const url = await client.connectUrl(provider);
    if (
      url.includes('client_id=&') ||
      url.includes('client_id=""') ||
      url.includes('client_id=%22%22') ||
      url.includes('app_id=&')
    ) {
      return {
        configured: false,
        url: null,
        message: `${provider.toUpperCase()} Developer App ID is missing. Please set ${provider.toUpperCase()}_APP_ID (or Client ID) in Social Keys or deploy/postiz/.env, or use 'Link Account Directly' below.`,
      };
    }
    return { configured: true, url, message: null };
  } catch {
    throw new MarketingRuleError(502, 'Postiz did not return a connect link.');
  }
}

export async function runDuePublishes() {
  if (publishLock) return { skipped: true };
  publishLock = true;
  try {
    const env = automationEnv();
    const [kill, settings, guard, inbox, counts, cached] = await Promise.all([
      p2.getKillSwitch(),
      p2.listChannelSettings(),
      data.getGuardrails(),
      p2.listDispatchInbox(),
      p2.publishesLastDay(),
      p2.listCachedAccounts(),
    ]);
    const accounts: PostizIntegration[] = (cached.rows || []).map((row) => ({
      id: String(row.id || ''),
      name: String(row.name || ''),
      identifier: String(row.provider || ''),
      picture: row.picture_url,
      disabled: Boolean(row.disabled) || row.status === 'expired',
      profile: row.profile,
    }));
    const client = postizConfigured(env)
      ? createPostizClient({ baseUrl: env.postizBaseUrl, apiKey: env.postizApiKey })
      : null;
    const now = new Date();
    const nowStamp = istStamp(now);
    let published = 0;
    let dry = 0;
    for (const item of inbox) {
      const setting = settings.rows.find((row) => row.channel === item.channel);
      const mode = setting?.mode || 'needs_approval';
      const externalEnabled = setting ? setting.external_enabled : false;
      const cap = setting?.daily_cap ?? 0;
      const used = counts.get(item.channel) || 0;
      const scheduled = item.scheduled_at;
      const scheduledInFuture = Boolean(scheduled && scheduled > nowStamp);
      const scheduledClock = scheduled ? scheduled.slice(11, 16) : '';
      const integration = item.channel === 'social' ? providerFor(item.platform, accounts) : null;
      const decision = decideDispatch({
        channel: item.channel,
        status: item.status,
        coachDraft: item.decision_note === 'coach',
        mode,
        externalEnabled,
        globalLocked: kill.locked,
        quietNow: clockInQuietHours(nowStamp.slice(11, 16), guard.quiet_start, guard.quiet_end),
        frequencyOk: used < cap,
        spendOk: paidSpendAllowed({
          channel: item.channel,
          dailyCap: null,
          monthlyCap: null,
          launchApproved: false,
        }),
        hasLiveProvider: Boolean(client && integration),
        scheduledInFuture,
        scheduledInQuiet: scheduledClock
          ? clockInQuietHours(scheduledClock, guard.quiet_start, guard.quiet_end)
          : false,
      });
      if (decision.action === 'dry_run') {
        await p2.logWorkerDryRun(item.id, item.channel, decision.reason);
        dry += 1;
        continue;
      }
      if (!client || !integration) continue;
      const claim = await p2.claimPublish(item.id).catch((err: { code?: string }) => {
        if (err?.code === 'TABLES_NOT_READY')
          return { claimed: false as const, reason: 'no-table' as const };
        throw err;
      });
      if (!claim.claimed) {
        if (claim.reason === 'no-table') {
          await p2.logWorkerDryRun(
            item.id,
            item.channel,
            'Publish log table is not on this database yet.'
          );
        }
        continue;
      }
      const whenIso = scheduled ? istWallToIso(scheduled) : now.toISOString();
      try {
        const payload = buildPostizPayload({
          integrationId: integration.id,
          provider: integration.identifier,
          content: item.body || item.title,
          title: item.title,
          type: decision.action === 'schedule' ? 'schedule' : 'now',
          dateIso: whenIso || now.toISOString(),
        });
        const created = await client.createPost(payload);
        const postId = postIdFromCreate(created);
        await p2.finishPublish(
          item.id,
          decision.action === 'schedule' ? 'scheduled' : 'published',
          postId,
          decision.reason
        );
        counts.set(item.channel, used + 1);
        published += 1;
      } catch (err) {
        await p2.finishPublish(item.id, 'error', null, 'Postiz rejected the post.');
        logger.warn('Postiz publish failed', {
          inboxId: item.id,
          status: (err as { status?: number }).status || 'network',
        });
      }
    }
    return { published, dry };
  } finally {
    publishLock = false;
  }
}

export async function syncAnalytics() {
  if (syncLock) return { skipped: true };
  syncLock = true;
  try {
    const env = automationEnv();
    if (!postizConfigured(env)) return { configured: false, posts: 0 };
    const client = createPostizClient({ baseUrl: env.postizBaseUrl, apiKey: env.postizApiKey });
    const accounts = await client.listIntegrations();
    await p2.replacePostizAccounts(accounts);
    const end = new Date();
    const start = new Date(end.getTime() - 14 * 24 * 60 * 60 * 1000);
    let posts = 0;
    try {
      const listed = await client.listPosts(start.toISOString(), end.toISOString());
      const rows = Array.isArray(listed?.posts)
        ? listed.posts
        : Array.isArray(listed)
          ? listed
          : [];
      for (const post of rows) {
        const id = String(post?.id || '');
        if (!id) continue;
        await p2.upsertPostAnalytics({
          postiz_post_id: id,
          integration_id: post?.integration?.id ? String(post.integration.id) : null,
          platform: post?.integration?.providerIdentifier
            ? String(post.integration.providerIdentifier)
            : null,
          state: post?.state ? String(post.state) : null,
          publish_at: post?.publishDate
            ? String(post.publishDate).slice(0, 19).replace('T', ' ')
            : null,
          release_url: post?.releaseURL ? String(post.releaseURL) : null,
          impressions: p2.metricNumber(post, ['impressions', 'views']),
          likes: p2.metricNumber(post, ['likes', 'like']),
          comments: p2.metricNumber(post, ['comments', 'comment']),
          shares: p2.metricNumber(post, ['shares', 'share']),
          metrics_json: JSON.stringify(post).slice(0, 20000),
        });
        posts += 1;
      }
    } catch (err) {
      logger.warn('Postiz post list failed', {
        status: (err as { status?: number }).status || 'network',
      });
    }
    const day = istDate(new Date());
    for (const account of accounts) {
      if (!account.id || account.disabled) continue;
      try {
        const stats = await client.analytics(account.id, 7);
        await p2.upsertAccountAnalytics({
          integration_id: account.id,
          platform: account.identifier,
          snapshot_date: day,
          impressions: p2.metricNumber(stats, ['impressions', 'views']),
          followers: p2.metricNumber(stats, ['followers', 'follower_count']),
          engagement: p2.metricNumber(stats, ['engagement', 'engagements']),
          metrics_json: JSON.stringify(stats ?? {}).slice(0, 20000),
        });
      } catch (err) {
        logger.warn('Postiz analytics failed', {
          status: (err as { status?: number }).status || 'network',
        });
      }
    }
    return { configured: true, posts };
  } finally {
    syncLock = false;
  }
}

export async function coachSnapshot(): Promise<CoachPacket> {
  const [summary, memory, accounts, analytics] = await Promise.all([
    data.summary(),
    p2.getMemory(),
    p2.listCachedAccounts(),
    p2.listPostAnalytics(),
  ]);
  const brand = await data.getBrand();
  const top = summary.leads.ready ? summary.leads : null;
  const funnel = await data.funnel();
  const topSource = funnel.generation.by_source[0] || null;
  const connected = (accounts.rows || []).filter(
    (row) => row.status === 'connected' && !row.disabled
  ).length;
  const published = (analytics.rows || []).filter((row) => row.state === 'PUBLISHED').length;
  return {
    inbox_pending: summary.inbox_pending,
    leads_total: top?.total ?? null,
    top_source: topSource,
    customers: summary.leads.customers,
    connected_accounts: accounts.ready ? connected : null,
    published_posts: analytics.ready ? published : null,
    postiz_configured: postizConfigured(),
    memory: {
      offers: memory.offers || brand.offers,
      audience: memory.audience,
      tone: memory.tone || brand.tone,
      goals: memory.goals,
    },
  };
}

export async function runCoach(actor: data.Actor, force = false) {
  if (coachLock) return { skipped: true as const };
  coachLock = true;
  try {
    const today = istDate(new Date());
    const existing = await p2.getCoachRun(today);
    if (existing.run && !force)
      return { skipped: false as const, run: existing.run, created_drafts: 0 };
    const packet = await coachSnapshot();
    const env = automationEnv();
    const fromModel = await ollamaCoach(env, packet);
    const plan: CoachPlan = fromModel || coachFallback(packet);
    await p2.saveCoachRun({
      runDate: today,
      configured: plan.configured,
      focus: plan.focus,
      note: plan.note,
    });
    let created = 0;
    if (force || !existing.run) {
      for (const draft of plan.drafts) {
        if (!(CHANNEL_IDS as readonly string[]).includes(draft.channel)) continue;
        try {
          await p2.insertCoachDraft(draft, actor);
          created += 1;
        } catch (err) {
          if ((err as { code?: string }).code !== 'TABLES_NOT_READY') throw err;
        }
      }
    }
    if (plan.learning && plan.learning.summary && !(await p2.learningThisWeek())) {
      await p2.addLearning({
        summary: plan.learning.summary,
        worked: plan.learning.worked,
        failed: plan.learning.failed,
        start: today,
        end: today,
      });
    }
    const saved = await p2.getCoachRun(today);
    return { skipped: false as const, run: saved.run, created_drafts: created, plan };
  } finally {
    coachLock = false;
  }
}

export async function coachView() {
  await ensureEnvFromDb();
  const [latest, memory, learnings, kill] = await Promise.all([
    p2.latestCoachRun(),
    p2.getMemory(),
    p2.listLearnings(),
    p2.getKillSwitch(),
  ]);
  return {
    ...integrationStatus(),
    kill_switch: kill,
    latest: latest.run,
    tables_ready: latest.ready && memory.ready,
    memory,
    learnings,
  };
}

export async function publicIntegrationStatus() {
  await ensureEnvFromDb();
  return integrationStatus();
}
