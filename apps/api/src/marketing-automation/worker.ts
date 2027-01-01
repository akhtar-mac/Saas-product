/**
 * Cron worker. Disabled unless MARKETING_AUTOMATION_WORKER=on.
 * Jobs are idempotent: a publish claim is unique per inbox item, the coach
 * run is unique per IST date, and analytics rows upsert.
 */
import cron from 'node-cron';
import { logger } from '../utils/logger.js';
import { automationEnv } from './automation-env.js';
import { runCoach, runDuePublishes, syncAnalytics } from './service.js';

const TZ = 'Asia/Kolkata';

async function safe(name: string, fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (err) {
    logger.warn(`Marketing worker ${name} failed`, {
      message: err instanceof Error ? err.message : 'error',
    });
  }
}

export function startMarketingWorker() {
  const env = automationEnv();
  if (!env.workerOn) {
    logger.info('Marketing automation worker is off.');
    return;
  }
  logger.info('Marketing automation worker is on.', {
    postiz_configured: Boolean(env.postizBaseUrl && env.postizApiKey),
    ollama_configured: Boolean(env.ollamaBaseUrl && env.ollamaModel),
  });
  cron.schedule('*/5 * * * *', () => void safe('publish', runDuePublishes), { timezone: TZ });
  cron.schedule('15 * * * *', () => void safe('analytics', syncAnalytics), { timezone: TZ });
  cron.schedule(
    '0 8 * * *',
    () => void safe('coach', () => runCoach({ id: null, name: 'Daily coach' }, false)),
    { timezone: TZ }
  );
}
