import { prisma } from '../config/db.js';

/**
 * Marketing automation environment.
 * Secrets are read here and must not be logged or returned to the browser.
 */
export interface AutomationEnv {
  workerOn: boolean;
  postizBaseUrl: string;
  postizApiKey: string;
  ollamaBaseUrl: string;
  ollamaApiKey: string;
  ollamaModel: string;
}

export async function ensureEnvFromDb() {
  if (process.env.POSTIZ_API_KEY && process.env.POSTIZ_BASE_URL) return;
  try {
    const rows: any[] = await prisma.$queryRawUnsafe(
      `SELECT postiz_base_url, postiz_api_key, ollama_base_url, ollama_model, ollama_api_key FROM mkt_auto_ai_config WHERE id = 1 LIMIT 1`
    );
    if (rows && rows[0]) {
      if (rows[0].postiz_base_url && !process.env.POSTIZ_BASE_URL) {
        process.env.POSTIZ_BASE_URL = rows[0].postiz_base_url;
      }
      if (rows[0].postiz_api_key && !process.env.POSTIZ_API_KEY) {
        process.env.POSTIZ_API_KEY = rows[0].postiz_api_key;
      }
      if (rows[0].ollama_base_url && !process.env.OLLAMA_BASE_URL) {
        process.env.OLLAMA_BASE_URL = rows[0].ollama_base_url;
      }
      if (rows[0].ollama_model && !process.env.OLLAMA_MODEL) {
        process.env.OLLAMA_MODEL = rows[0].ollama_model;
      }
      if (rows[0].ollama_api_key && !process.env.OLLAMA_API_KEY) {
        process.env.OLLAMA_API_KEY = rows[0].ollama_api_key;
      }
    }
  } catch {}
}

export function automationEnv(source: NodeJS.ProcessEnv = process.env): AutomationEnv {
  return {
    workerOn: source.MARKETING_AUTOMATION_WORKER === 'on',
    postizBaseUrl: (source.POSTIZ_BASE_URL || '').trim(),
    postizApiKey: (source.POSTIZ_API_KEY || '').trim(),
    ollamaBaseUrl: (source.OLLAMA_BASE_URL || '').trim(),
    ollamaApiKey: (source.OLLAMA_API_KEY || '').trim(),
    ollamaModel: (source.OLLAMA_MODEL || '').trim(),
  };
}

export function postizConfigured(env: AutomationEnv = automationEnv()): boolean {
  return Boolean(env.postizBaseUrl && env.postizApiKey);
}

export function ollamaConfigured(env: AutomationEnv = automationEnv()): boolean {
  return Boolean(env.ollamaBaseUrl && env.ollamaModel);
}

/** Public status only. Never includes keys or URLs that embed credentials. */
export function integrationStatus(env: AutomationEnv = automationEnv()) {
  return {
    postiz_configured: postizConfigured(env),
    ollama_configured: ollamaConfigured(env),
    ollama_model: ollamaConfigured(env) ? env.ollamaModel : null,
    worker_on: env.workerOn,
  };
}
