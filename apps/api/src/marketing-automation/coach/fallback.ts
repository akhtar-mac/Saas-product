/**
 * Used when Ollama is not configured, or when the model reply is not JSON.
 * Priorities come only from the packet. No made-up rates.
 */
export interface CoachFocus {
  title: string;
  reason: string;
}

export interface CoachDraft {
  channel: string;
  platform: string | null;
  title: string;
  body: string;
}

export interface CoachLearning {
  summary: string;
  worked: string;
  failed: string;
}

export interface CoachPacket {
  inbox_pending: number | null;
  leads_total: number | null;
  top_source: { source: string; count: number } | null;
  customers: number | null;
  connected_accounts: number | null;
  published_posts: number | null;
  postiz_configured: boolean;
  memory: { offers: string; audience: string; tone: string; goals: string };
}

export interface CoachPlan {
  configured: boolean;
  focus: CoachFocus[];
  drafts: CoachDraft[];
  learning: CoachLearning | null;
  note: string;
}

export function coachFallback(packet: CoachPacket): CoachPlan {
  const focus: CoachFocus[] = [];
  if (packet.inbox_pending && packet.inbox_pending > 0) {
    focus.push({
      title: 'Clear the approval inbox',
      reason: `${packet.inbox_pending} draft${packet.inbox_pending === 1 ? '' : 's'} still need a decision.`,
    });
  }
  if (packet.top_source && packet.top_source.count > 0) {
    focus.push({
      title: `Work the ${packet.top_source.source} leads`,
      reason: `${packet.top_source.count} lead${packet.top_source.count === 1 ? '' : 's'} are recorded from this source.`,
    });
  }
  if (!packet.postiz_configured || packet.connected_accounts === 0) {
    focus.push({
      title: 'Connect a social account',
      reason: packet.postiz_configured
        ? 'Postiz is configured and no account is connected yet.'
        : 'Postiz is not configured, so social posts stay in dry-run.',
    });
  }
  if (focus.length < 3 && packet.leads_total === 0) {
    focus.push({
      title: 'No leads recorded yet',
      reason: 'The leads table has no rows for this count. There is no source to favour.',
    });
  }
  if (focus.length < 3) {
    focus.push({
      title: 'No further signal yet',
      reason: 'Analytics and lead outcomes do not show another priority.',
    });
  }
  return {
    configured: false,
    focus: focus.slice(0, 3),
    drafts: [],
    learning: null,
    note: 'Ollama is not configured. These priorities use the numbers already in the CRM.',
  };
}

export function parseCoachJson(raw: string): CoachPlan | null {
  const trimmed = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/, '');
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const value = JSON.parse(trimmed.slice(start, end + 1));
    const focus = Array.isArray(value.focus)
      ? value.focus
          .filter((item: any) => item && typeof item.title === 'string')
          .slice(0, 3)
          .map((item: any) => ({
            title: String(item.title).slice(0, 180),
            reason: String(item.reason || '').slice(0, 500),
          }))
      : [];
    const drafts = Array.isArray(value.drafts)
      ? value.drafts
          .filter(
            (item: any) => item && typeof item.title === 'string' && typeof item.body === 'string'
          )
          .slice(0, 3)
          .map((item: any) => ({
            channel: String(item.channel || 'social'),
            platform: item.platform ? String(item.platform) : null,
            title: String(item.title).slice(0, 250),
            body: String(item.body).slice(0, 4000),
          }))
      : [];
    const learning =
      value.learning && typeof value.learning.summary === 'string'
        ? {
            summary: String(value.learning.summary).slice(0, 2000),
            worked: String(value.learning.worked || '').slice(0, 2000),
            failed: String(value.learning.failed || '').slice(0, 2000),
          }
        : null;
    if (!focus.length) return null;
    return {
      configured: true,
      focus,
      drafts,
      learning,
      note: 'From Ollama, using the metrics in the prompt.',
    };
  } catch {
    return null;
  }
}
