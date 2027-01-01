/**
 * Ollama / Ollama Cloud chat. The API key is optional and is not logged.
 */
import { ollamaConfigured, type AutomationEnv } from '../automation-env.js';
import { coachSystemPrompt, coachUserPrompt } from './prompts.js';
import { parseCoachJson, type CoachPacket, type CoachPlan } from './fallback.js';
import type { FetchLike } from '../providers/postiz/client.js';

export async function ollamaCoach(
  env: AutomationEnv,
  packet: CoachPacket,
  fetchImpl?: FetchLike
): Promise<CoachPlan | null> {
  if (!ollamaConfigured(env)) return null;
  const headers = new Headers({ 'Content-Type': 'application/json', Accept: 'application/json' });
  if (env.ollamaApiKey) headers.set('Authorization', `Bearer ${env.ollamaApiKey}`);
  const doFetch = fetchImpl || (fetch as unknown as FetchLike);
  let res;
  try {
    res = await doFetch(`${env.ollamaBaseUrl.replace(/\/$/, '')}/api/chat`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: env.ollamaModel,
        stream: false,
        messages: [
          { role: 'system', content: coachSystemPrompt() },
          { role: 'user', content: coachUserPrompt(packet) },
        ],
      }),
    });
  } catch {
    return null;
  }
  const raw = await res.text();
  if (!res.ok) return null;
  try {
    const body = JSON.parse(raw);
    const content = body?.message?.content;
    if (typeof content !== 'string') return null;
    return parseCoachJson(content);
  } catch {
    return null;
  }
}
