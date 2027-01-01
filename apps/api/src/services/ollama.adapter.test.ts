import { describe, expect, it } from 'vitest';
import {
  fallbackCoach,
  ollamaConfigured,
  parseCoachPlan,
  runCoachModel,
} from './ollama.adapter.js';

const memory = {
  brand: 'Northstar',
  offers: 'GST filing',
  audience: 'New founders',
  learnings: '',
};

describe('Ollama coach fallback', () => {
  it('is not configured without a base URL and model', () => {
    expect(ollamaConfigured({ baseUrl: '', model: '', apiKey: '' })).toBe(false);
    expect(
      ollamaConfigured({ baseUrl: 'http://127.0.0.1:11434', model: 'llama3.1', apiKey: '' })
    ).toBe(true);
  });

  it('labels rule-based suggestions and does not call the network', async () => {
    let called = false;
    const plan = await runCoachModel({ baseUrl: '', model: '', apiKey: '' }, memory, async () => {
      called = true;
      return new Response('{}');
    });
    expect(called).toBe(false);
    expect(plan.source).toBe('rules');
    expect(plan.focus).toHaveLength(3);
    expect(plan.note).toMatch(/Rule-based/);
  });

  it('uses a rule plan when the model reply is not JSON', () => {
    const plan = parseCoachPlan('sorry, no json', memory);
    expect(plan.source).toBe('rules');
    expect(fallbackCoach(memory).drafts[0].body).toMatch(/GST filing/);
  });

  it('falls back when the model cannot be reached', async () => {
    const plan = await runCoachModel(
      { baseUrl: 'http://127.0.0.1:9', model: 'llama3.1', apiKey: '' },
      memory,
      async () => {
        throw new Error('offline');
      }
    );
    expect(plan.source).toBe('rules');
  });
});
