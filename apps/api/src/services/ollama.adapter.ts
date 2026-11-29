/** Ollama / Ollama Cloud chat. No call is made when the base URL or model is missing. */

export interface CoachFocus {
  title: string;
  reason: string;
}

export interface CoachDraft {
  channel: string;
  title: string;
  body: string;
}

export interface CoachPlan {
  source: 'ollama' | 'rules';
  focus: CoachFocus[];
  drafts: CoachDraft[];
  note: string;
}

export interface OllamaConfig {
  baseUrl: string;
  model: string;
  apiKey: string;
}

export function ollamaConfigured(config: OllamaConfig): boolean {
  return Boolean(config.baseUrl.trim() && config.model.trim());
}

export function fallbackCoach(memory: {
  brand: string;
  offers: string;
  audience: string;
}): CoachPlan {
  const name = memory.brand || 'This workspace';
  return {
    source: 'rules',
    note: 'Rule-based suggestions. Ollama is not configured or could not be reached.',
    focus: [
      {
        title: 'Approve the oldest draft',
        reason: `${name} still has items waiting in the inbox. Clearing one keeps the week moving.`,
      },
      {
        title: 'Check which social accounts are connected',
        reason: 'A draft cannot be scheduled until Postiz has that channel.',
      },
      {
        title: 'Write one offer in plain language',
        reason: memory.offers
          ? 'The saved offer can be turned into one short post.'
          : 'The coach memory has no offer yet, so drafts stay generic.',
      },
    ],
    drafts: [
      {
        channel: 'facebook',
        title: 'One useful post',
        body: memory.offers
          ? `${name}: ${memory.offers} Reply if you want the checklist.`
          : `${name} can help with the next filing. Reply if you want the checklist.`,
      },
    ],
  };
}

export function parseCoachPlan(
  text: string,
  memory: { brand: string; offers: string; audience: string }
): CoachPlan {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return fallbackCoach(memory);
  try {
    const parsed = JSON.parse(text.slice(start, end + 1));
    const focus = Array.isArray(parsed.focus)
      ? parsed.focus.slice(0, 3).map((row: any) => ({
          title: String(row.title || '').slice(0, 200),
          reason: String(row.reason || '').slice(0, 500),
        }))
      : [];
    const drafts = Array.isArray(parsed.drafts)
      ? parsed.drafts.slice(0, 3).map((row: any) => ({
          channel: String(row.channel || 'facebook'),
          title: String(row.title || 'Draft').slice(0, 200),
          body: String(row.body || '').slice(0, 2000),
        }))
      : [];
    if (focus.length < 1) return fallbackCoach(memory);
    return {
      source: 'ollama',
      note: 'Drafted by the local coach model.',
      focus,
      drafts: drafts.filter((row: CoachDraft) => row.body),
    };
  } catch {
    return fallbackCoach(memory);
  }
}

export async function runCoachModel(
  config: OllamaConfig,
  memory: { brand: string; offers: string; audience: string; learnings: string },
  fetchImpl = fetch
): Promise<CoachPlan> {
  if (!ollamaConfigured(config)) return fallbackCoach(memory);
  const root = config.baseUrl.replace(/\/$/, '');
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;
  try {
    const res = await fetchImpl(`${root}/api/chat`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: config.model,
        stream: false,
        messages: [
          {
            role: 'system',
            content:
              'You are a calm marketing coach. Reply with JSON only: {"focus":[{"title","reason"}],"drafts":[{"channel","title","body"}]}. Three focus items. One short social draft. No hype.',
          },
          {
            role: 'user',
            content: JSON.stringify({
              brand: memory.brand,
              offers: memory.offers,
              audience: memory.audience,
              learnings: memory.learnings,
            }),
          },
        ],
      }),
    });
    if (!res.ok) return fallbackCoach(memory);
    const body = (await res.json()) as { message?: { content?: string } };
    return parseCoachPlan(body.message?.content || '', memory);
  } catch {
    return fallbackCoach(memory);
  }
}
