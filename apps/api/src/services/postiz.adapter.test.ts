import { describe, expect, it } from 'vitest';
import { accountCards, createPostizClient, postizPublicBase } from './postiz.adapter.js';

describe('Postiz adapter', () => {
  it('builds the self-hosted public API root once', () => {
    expect(postizPublicBase('http://localhost:4007')).toBe('http://localhost:4007/api/public/v1');
    expect(postizPublicBase('http://localhost:4007/api/public/v1/')).toBe(
      'http://localhost:4007/api/public/v1'
    );
  });

  it('shows a not-configured state and does not call the network', async () => {
    let called = false;
    const client = createPostizClient('', '', async () => {
      called = true;
      return new Response('{}');
    });
    expect(client.configured).toBe(false);
    expect((await client.listIntegrations()).ok).toBe(false);
    expect(called).toBe(false);
    expect(accountCards(false, [], null)[0].status).toBe('not_configured');
  });

  it('maps a connected Facebook row and an error for the rest', () => {
    const cards = accountCards(
      true,
      [
        {
          id: 'int-1',
          name: 'Northstar',
          identifier: 'facebook',
          disabled: false,
          profile: 'northstar',
        },
      ],
      null
    );
    expect(cards.find((card) => card.id === 'facebook')?.status).toBe('connected');
    expect(cards.find((card) => card.id === 'x')?.status).toBe('not_connected');
    expect(accountCards(true, [], 'Postiz returned 401.')[0].status).toBe('error');
  });
});
