import { describe, expect, it } from 'vitest';
import { coachFallback, parseCoachJson, type CoachPacket } from './fallback';

const packet: CoachPacket = {
  inbox_pending: 4,
  leads_total: 12,
  top_source: { source: 'Website', count: 7 },
  customers: 2,
  connected_accounts: 0,
  published_posts: null,
  postiz_configured: false,
  memory: { offers: '', audience: '', tone: '', goals: '' },
};

describe('coach fallback', () => {
  it('uses real counts and does not invent a rate', () => {
    const plan = coachFallback(packet);
    expect(plan.configured).toBe(false);
    expect(plan.focus.length).toBeLessThanOrEqual(3);
    expect(plan.drafts).toEqual([]);
    const text = JSON.stringify(plan);
    expect(text).toContain('4');
    expect(text).toContain('Website');
    expect(text).toContain('7');
    expect(text).not.toMatch(/\d+%/);
    expect(plan.note).toMatch(/Ollama is not configured/);
  });

  it('parses a model JSON reply and drops extra drafts', () => {
    const plan = parseCoachJson(
      '```json\n{"focus":[{"title":"Call website leads","reason":"7 leads"}],"drafts":[{"channel":"social","platform":"facebook","title":"A","body":"B"},{"channel":"social","title":"C","body":"D"},{"channel":"social","title":"E","body":"F"},{"channel":"social","title":"G","body":"H"}],"learning":null}\n```'
    );
    expect(plan?.configured).toBe(true);
    expect(plan?.focus[0].title).toBe('Call website leads');
    expect(plan?.drafts).toHaveLength(3);
  });

  it('returns null when the model reply is not JSON', () => {
    expect(parseCoachJson('I think you should post more.')).toBeNull();
  });
});
