/**
 * /v1/crm/marketing-automation and /v1/staff/marketing-automation
 *
 * Reads real lead counts and the new marketing tables. Writes never send SMS,
 * WhatsApp, email, or spend ad money. Missing tables return empty data.
 */
import { Router, Request, Response } from 'express';
import { ZodError } from 'zod';
import { verifyJWT, requireRole, requirePermission } from '../middleware/auth.middleware.js';
import { asyncHandler } from '../middleware/error.middleware.js';
import { listHas } from '../rbac/rbac.service.js';
import {
  MarketingRuleError,
  assertInboxAction,
  assertSendStaysOff,
  brandBodySchema,
  campaignBodySchema,
  campaignPatchSchema,
  courseBodySchema,
  coursePatchSchema,
  guardrailBodySchema,
  inboxActionSchema,
  inboxBodySchema,
  inboxDraftSchema,
  templateBodySchema,
  templatePatchSchema,
  webinarBodySchema,
  webinarPatchSchema,
  workflowBodySchema,
  workflowPatchSchema,
} from './policy.js';
import * as data from './data.js';
import * as p2 from './phase2-data.js';
import {
  getAdminAiConfig,
  saveAdminAiConfig,
  testAiConnection,
  generateMarketingPost,
} from './ai-service.js';
import {
  connectAccount,
  coachView,
  publicIntegrationStatus,
  runCoach,
  runDuePublishes,
  syncAccounts,
  syncAnalytics,
} from './service.js';

const router = Router();

const READ = ['marketing:view', 'blogs:manage', 'ads:manage', 'webinars:manage'];
const ROLES = [1, 2, 5, 9, 11, 15];

router.use(verifyJWT, requireRole(ROLES), requirePermission(READ));

function actor(req: Request): data.Actor {
  return { id: req.user?.user_id ?? null, name: req.user?.username ?? null };
}

function can(req: Request, perm: string): boolean {
  if (req.rbac) return req.rbac.has(perm);
  const ids = req.user?.role_ids?.length ? req.user.role_ids : [req.user?.role_id ?? 0];
  if (ids.includes(1) || ids.includes(2)) return true;
  return listHas(req.user?.permissions, perm);
}

function assertAds(req: Request) {
  if (!can(req, 'ads:manage')) {
    throw new MarketingRuleError(403, 'Paid campaign setup needs the Ads permission.');
  }
}

function assertWebinars(req: Request) {
  if (!can(req, 'webinars:manage') && !can(req, 'ads:manage')) {
    throw new MarketingRuleError(403, 'Webinars and courses need the Webinars permission.');
  }
}

export function isMarketingManager(req: Request): boolean {
  const ids = req.user?.role_ids?.length ? req.user.role_ids : [req.user?.role_id ?? 0];
  // 1 = super_admin, 2 = admin, 5 = marketing_manager
  return ids.includes(1) || ids.includes(2) || ids.includes(5);
}

export function assertMarketingManager(req: Request, actionName = 'perform this action') {
  if (!isMarketingManager(req)) {
    throw new MarketingRuleError(
      403,
      `Access denied. Only a Marketing Manager or Administrator can ${actionName}. Marketing employees must submit drafts to the Manager for final approval.`
    );
  }
}

function idOf(req: Request): number {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw new MarketingRuleError(400, 'Invalid id.');
  return id;
}

function sendError(res: Response, err: unknown): boolean {
  if (err instanceof MarketingRuleError) {
    res.status(err.status).json({ success: false, error: err.message, code: err.code });
    return true;
  }
  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: err.errors[0]?.message || 'Check the form and try again.',
      issues: err.errors.map((issue) => ({ field: issue.path.join('.'), message: issue.message })),
    });
    return true;
  }
  return false;
}

function handle(fn: (req: Request, res: Response) => Promise<void>) {
  return asyncHandler(async (req, res) => {
    try {
      await fn(req, res);
    } catch (err) {
      if (!sendError(res, err)) throw err;
    }
  });
}

function queryString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

router.get(
  '/summary',
  handle(async (_req, res) => {
    res.json({ success: true, data: await data.summary() });
  })
);

router.get(
  '/funnel',
  handle(async (_req, res) => {
    res.json({ success: true, data: await data.funnel() });
  })
);

router.get(
  '/inbox',
  handle(async (req, res) => {
    const rows = await data.listInbox({
      status: queryString(req.query.status),
      channel: queryString(req.query.channel),
    });
    res.json({ success: true, data: rows });
  })
);

router.post(
  '/inbox',
  handle(async (req, res) => {
    const body = inboxBodySchema.parse(req.body);
    res.status(201).json({ success: true, data: await data.createInbox(body, actor(req)) });
  })
);

router.post(
  '/inbox/draft-from-brand',
  handle(async (req, res) => {
    const body = inboxDraftSchema.parse(req.body);
    res.status(201).json({ success: true, data: await data.draftFromBrand(body, actor(req)) });
  })
);

router.patch(
  '/inbox/:id',
  handle(async (req, res) => {
    const body = inboxActionSchema.parse(req.body);
    assertInboxAction(body);
    if (body.action === 'approve' || body.action === 'reject' || body.action === 'schedule') {
      assertMarketingManager(req, 'grant final approval or schedule publications');
    }
    const saved = await data.decideInbox(idOf(req), body, actor(req));
    let message = saved.warning || 'Saved in the queue. Nothing was sent.';
    if (body.action === 'approve' || body.action === 'schedule') {
      const job = await runDuePublishes().catch(() => null);
      const published = job && 'published' in job ? Number(job.published || 0) : 0;
      if (published > 0) {
        message = 'Saved and handed to Postiz. Check Connected accounts if it does not appear.';
      }
    } else if (body.action === 'submit_for_approval') {
      message = 'Draft submitted to Marketing Manager for final approval.';
    }
    res.json({ success: true, data: { ...saved, message } });
  })
);

router.delete(
  '/inbox/:id',
  handle(async (req, res) => {
    assertMarketingManager(req, 'delete inbox items');
    res.json({ success: true, data: await data.deleteInbox(idOf(req)) });
  })
);

router.get(
  '/campaigns',
  handle(async (req, res) => {
    res.json({ success: true, data: await data.listCampaigns(queryString(req.query.channel)) });
  })
);

router.post(
  '/campaigns',
  handle(async (req, res) => {
    const body = campaignBodySchema.parse(req.body);
    if (body.channel === 'paid') assertAds(req);
    res.status(201).json({ success: true, data: await data.createCampaign(body, actor(req)) });
  })
);

router.get(
  '/campaigns/:id',
  handle(async (req, res) => {
    const item = await data.getCampaign(idOf(req));
    if (!item) throw new MarketingRuleError(404, 'Campaign not found.');
    res.json({ success: true, data: item });
  })
);

router.patch(
  '/campaigns/:id',
  handle(async (req, res) => {
    const id = idOf(req);
    const body = campaignPatchSchema.parse(req.body);
    const current = await data.getCampaign(id);
    if (!current) throw new MarketingRuleError(404, 'Campaign not found.');
    if (current.channel === 'paid') assertAds(req);
    res.json({ success: true, data: await data.updateCampaign(id, body) });
  })
);

router.delete(
  '/campaigns/:id',
  handle(async (req, res) => {
    const id = idOf(req);
    const current = await data.getCampaign(id);
    if (!current) throw new MarketingRuleError(404, 'Campaign not found.');
    if (current.channel === 'paid') assertAds(req);
    res.json({ success: true, data: await data.deleteCampaign(id) });
  })
);

router.post(
  '/campaigns/:id/approve-launch',
  handle(async (req, res) => {
    assertAds(req);
    res.json({ success: true, data: await data.approveLaunch(idOf(req), actor(req)) });
  })
);

router.post(
  '/campaigns/:id/launch',
  handle(async (req, res) => {
    assertAds(req);
    res.json({ success: true, data: await data.requestLaunch(idOf(req), actor(req)) });
  })
);

router.get(
  '/workflows',
  handle(async (req, res) => {
    res.json({ success: true, data: await data.listWorkflows(queryString(req.query.stage)) });
  })
);

router.post(
  '/workflows',
  handle(async (req, res) => {
    const body = workflowBodySchema.parse(req.body);
    res.status(201).json({ success: true, data: await data.createWorkflow(body, actor(req)) });
  })
);

router.patch(
  '/workflows/:id',
  handle(async (req, res) => {
    const body = workflowPatchSchema.parse(req.body);
    res.json({ success: true, data: await data.updateWorkflow(idOf(req), body) });
  })
);

router.delete(
  '/workflows/:id',
  handle(async (req, res) => {
    res.json({ success: true, data: await data.deleteWorkflow(idOf(req)) });
  })
);

router.get(
  '/templates',
  handle(async (req, res) => {
    res.json({ success: true, data: await data.listTemplates(queryString(req.query.channel)) });
  })
);

router.post(
  '/templates',
  handle(async (req, res) => {
    const body = templateBodySchema.parse(req.body);
    res.status(201).json({ success: true, data: await data.createTemplate(body, actor(req)) });
  })
);

router.patch(
  '/templates/:id',
  handle(async (req, res) => {
    const body = templatePatchSchema.parse(req.body);
    res.json({ success: true, data: await data.updateTemplate(idOf(req), body) });
  })
);

router.delete(
  '/templates/:id',
  handle(async (req, res) => {
    res.json({ success: true, data: await data.deleteTemplate(idOf(req)) });
  })
);

router.get(
  '/courses',
  handle(async (_req, res) => {
    res.json({ success: true, data: await data.listCourses() });
  })
);

router.post(
  '/courses',
  handle(async (req, res) => {
    assertWebinars(req);
    const body = courseBodySchema.parse(req.body);
    res.status(201).json({ success: true, data: await data.createCourse(body, actor(req)) });
  })
);

router.patch(
  '/courses/:id',
  handle(async (req, res) => {
    assertWebinars(req);
    const body = coursePatchSchema.parse(req.body);
    res.json({ success: true, data: await data.updateCourse(idOf(req), body) });
  })
);

router.delete(
  '/courses/:id',
  handle(async (req, res) => {
    assertWebinars(req);
    res.json({ success: true, data: await data.deleteCourse(idOf(req)) });
  })
);

router.get(
  '/webinars',
  handle(async (_req, res) => {
    res.json({ success: true, data: await data.listWebinars() });
  })
);

router.post(
  '/webinars',
  handle(async (req, res) => {
    assertWebinars(req);
    const body = webinarBodySchema.parse(req.body);
    res.status(201).json({ success: true, data: await data.createWebinar(body, actor(req)) });
  })
);

router.patch(
  '/webinars/:id',
  handle(async (req, res) => {
    assertWebinars(req);
    const body = webinarPatchSchema.parse(req.body);
    res.json({ success: true, data: await data.updateWebinar(idOf(req), body) });
  })
);

router.delete(
  '/webinars/:id',
  handle(async (req, res) => {
    assertWebinars(req);
    res.json({ success: true, data: await data.deleteWebinar(idOf(req)) });
  })
);

router.get(
  '/blogs',
  handle(async (_req, res) => {
    res.json({ success: true, data: await data.listBlogs() });
  })
);

router.get(
  '/ads',
  handle(async (_req, res) => {
    res.json({ success: true, data: await data.listAds() });
  })
);

router.get(
  '/posts',
  handle(async (_req, res) => {
    res.json({ success: true, data: await data.listPosts() });
  })
);

router.get(
  '/legacy-webinars',
  handle(async (_req, res) => {
    res.json({ success: true, data: await data.listLegacyWebinars() });
  })
);

router.get(
  '/brand-brain',
  handle(async (_req, res) => {
    res.json({ success: true, data: await data.getBrand() });
  })
);

router.put(
  '/brand-brain',
  handle(async (req, res) => {
    const body = brandBodySchema.parse(req.body);
    res.json({ success: true, data: await data.saveBrand(body, actor(req)) });
  })
);

router.get(
  '/guardrails',
  handle(async (_req, res) => {
    res.json({ success: true, data: await data.getGuardrails() });
  })
);

router.put(
  '/guardrails',
  handle(async (req, res) => {
    const body = guardrailBodySchema.parse(req.body);
    assertSendStaysOff(body);
    res.json({ success: true, data: await data.saveGuardrails(body, actor(req)) });
  })
);

router.get(
  '/dry-run-log',
  handle(async (_req, res) => {
    res.json({ success: true, data: await data.listDryRun() });
  })
);

router.get(
  '/kill-switch',
  handle(async (_req, res) => {
    res.json({
      success: true,
      data: { ...(await p2.getKillSwitch()), ...(await publicIntegrationStatus()) },
    });
  })
);

router.put(
  '/kill-switch',
  handle(async (req, res) => {
    assertMarketingManager(req, 'modify the master safety lock');
    assertAds(req);
    const locked = req.body?.locked;
    if (typeof locked !== 'boolean') {
      throw new MarketingRuleError(400, 'Say whether the master lock is on.');
    }
    res.json({ success: true, data: await p2.setKillSwitch(locked, actor(req)) });
  })
);

router.get(
  '/channel-settings',
  handle(async (_req, res) => {
    res.json({ success: true, data: await p2.listChannelSettings() });
  })
);

router.put(
  '/channel-settings',
  handle(async (req, res) => {
    const channel = String(req.body?.channel || '');
    const mode = req.body?.mode === 'auto' ? 'auto' : 'needs_approval';
    const external = Boolean(req.body?.external_enabled);
    if (['whatsapp', 'email', 'sms', 'paid'].includes(channel) && external) assertAds(req);
    const saved = await p2.saveChannelSetting(
      {
        channel,
        mode,
        external_enabled: external,
        daily_cap: req.body?.daily_cap == null ? null : Number(req.body.daily_cap),
      },
      actor(req)
    );
    res.json({ success: true, data: saved });
  })
);

router.get(
  '/accounts',
  handle(async (_req, res) => {
    res.json({ success: true, data: await syncAccounts() });
  })
);

router.post(
  '/accounts/connect',
  handle(async (req, res) => {
    assertMarketingManager(req, 'connect or link new social accounts');
    const provider = String(req.body?.provider || '');
    res.json({ success: true, data: await connectAccount(provider) });
  })
);

router.post(
  '/accounts/direct',
  handle(async (req, res) => {
    assertMarketingManager(req, 'link social accounts directly');
    const provider = String(req.body?.provider || '').trim();
    const name = String(req.body?.name || '').trim();
    const profile = req.body?.profile ? String(req.body.profile).trim() : null;
    if (!provider || !name) {
      throw new MarketingRuleError(400, 'Provider and Account Name are required.');
    }
    const created = await p2.saveDirectAccount({ provider, name, profile });
    res.json({ success: true, data: created });
  })
);

router.delete(
  '/accounts/:id',
  handle(async (req, res) => {
    assertMarketingManager(req, 'disconnect or remove social accounts');
    const id = String(req.params.id);
    const result = await p2.removeAccount(id);
    res.json({ success: true, data: result });
  })
);

router.get(
  '/analytics',
  handle(async (_req, res) => {
    res.json({ success: true, data: await p2.listPostAnalytics() });
  })
);

router.post(
  '/analytics/sync',
  handle(async (_req, res) => {
    res.json({ success: true, data: await syncAnalytics() });
  })
);

router.get(
  '/coach',
  handle(async (_req, res) => {
    res.json({ success: true, data: await coachView() });
  })
);

router.post(
  '/coach/run',
  handle(async (req, res) => {
    res.json({ success: true, data: await runCoach(actor(req), true) });
  })
);

router.get(
  '/memory',
  handle(async (_req, res) => {
    res.json({ success: true, data: await p2.getMemory() });
  })
);

router.put(
  '/memory',
  handle(async (req, res) => {
    res.json({
      success: true,
      data: await p2.saveMemory(
        {
          offers: String(req.body?.offers || ''),
          audience: String(req.body?.audience || ''),
          tone: String(req.body?.tone || ''),
          goals: String(req.body?.goals || ''),
        },
        actor(req)
      ),
    });
  })
);

router.get(
  '/learnings',
  handle(async (_req, res) => {
    res.json({ success: true, data: await p2.listLearnings() });
  })
);

// ─── Marketing Manager / Admin AI API Configuration ───────────────────────────
router.get(
  '/ai-config',
  handle(async (req, res) => {
    assertMarketingManager(req, 'view AI API configuration');
    res.json({ success: true, data: await getAdminAiConfig() });
  })
);

router.put(
  '/ai-config',
  handle(async (req, res) => {
    assertMarketingManager(req, 'manage AI API configuration');
    res.json({ success: true, data: await saveAdminAiConfig(req.body, actor(req)) });
  })
);

router.post(
  '/ai-test',
  handle(async (req, res) => {
    assertMarketingManager(req, 'test AI API connectivity');
    res.json({ success: true, data: await testAiConnection(req.body) });
  })
);

// ─── AI Post Generation (Draft to Morning Inbox) ──────────────────────────────
router.post(
  '/generate-post',
  handle(async (req, res) => {
    res.json({ success: true, data: await generateMarketingPost(req.body, actor(req)) });
  })
);

export default router;
