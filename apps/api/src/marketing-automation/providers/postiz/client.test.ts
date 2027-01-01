import { describe, expect, it, vi } from 'vitest';
import {
  accountStatus,
  buildPostizPayload,
  createPostizClient,
  postizApiRoot,
  type FetchLike,
} from './client';

function jsonFetch(body: unknown, status = 200): FetchLike {
  return vi.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  }));
}

describe('Postiz adapter', () => {
  it('points a site origin at the public API', () => {
    expect(postizApiRoot('https://postiz.example.com/')).toBe(
      'https://postiz.example.com/api/public/v1'
    );
    expect(postizApiRoot('https://postiz.example.com/api/public/v1')).toBe(
      'https://postiz.example.com/api/public/v1'
    );
  });

  it('sends the API key as Authorization and never puts it in the error', async () => {
    const secret = 'postiz-test-key';
    const fetchImpl = jsonFetch({ error: 'nope' }, 401);
    const client = createPostizClient({
      baseUrl: 'https://postiz.example.com',
      apiKey: secret,
      fetchImpl,
    });
    await expect(client.listIntegrations()).rejects.toThrow(/401/);
    try {
      await client.listIntegrations();
    } catch (err) {
      expect(String(err)).not.toContain(secret);
    }
    const init = (fetchImpl as ReturnType<typeof vi.fn>).mock.calls[0][1] as RequestInit;
    const headers = init.headers as Headers;
    expect(headers.get('Authorization')).toBe(secret);
    expect(String((fetchImpl as ReturnType<typeof vi.fn>).mock.calls[0][0])).toBe(
      'https://postiz.example.com/api/public/v1/integrations'
    );
  });

  it('maps connected, expired, and missing accounts', () => {
    expect(accountStatus(null)).toBe('not_connected');
    expect(accountStatus({ disabled: false })).toBe('connected');
    expect(accountStatus({ disabled: true })).toBe('expired');
  });

  it('asks Postiz for the OAuth URL and builds a schedule payload', async () => {
    const fetchImpl = jsonFetch({ url: 'https://facebook.com/oauth?client_id=app' });
    const client = createPostizClient({
      baseUrl: 'https://postiz.example.com',
      apiKey: 'key',
      fetchImpl,
    });
    await expect(client.connectUrl('facebook')).resolves.toContain('facebook.com');
    const payload = buildPostizPayload({
      integrationId: 'int-1',
      provider: 'youtube',
      content: 'How GST registration works',
      title: 'GST registration',
      type: 'schedule',
      dateIso: '2026-12-01T16:45:00.000Z',
    });
    expect(payload.type).toBe('schedule');
    expect(payload.posts[0].settings).toMatchObject({
      __type: 'youtube',
      title: 'GST registration',
      type: 'public',
    });
    expect(JSON.stringify(payload)).not.toContain('key');
  });
});
