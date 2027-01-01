/**
 * Single adapter for a self-hosted Postiz public API.
 * Docs: https://docs.postiz.com/public-api/introduction
 * Auth header is the raw API key. Base for a self-hosted box is {origin}/api/public/v1.
 */

export const SOCIAL_CHANNELS = [
  { id: 'facebook', label: 'Facebook', identifier: 'facebook' },
  { id: 'instagram', label: 'Instagram', identifier: 'instagram' },
  { id: 'gmb', label: 'Google Business Profile', identifier: 'gmb' },
  { id: 'youtube', label: 'YouTube', identifier: 'youtube' },
  { id: 'linkedin', label: 'LinkedIn', identifier: 'linkedin' },
  { id: 'x', label: 'X', identifier: 'x' },
] as const;

export type SocialChannelId = (typeof SOCIAL_CHANNELS)[number]['id'];

export interface PostizIntegration {
  id: string;
  name: string;
  identifier: string;
  disabled: boolean;
  profile: string;
}

export interface AccountCard {
  id: SocialChannelId;
  label: string;
  identifier: string;
  status: 'not_configured' | 'not_connected' | 'connected' | 'error';
  accountName: string;
  detail: string;
  integrationId: string | null;
}

export function postizPublicBase(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/$/, '');
  if (!trimmed) return '';
  if (trimmed.endsWith('/api/public/v1')) return trimmed;
  return `${trimmed}/api/public/v1`;
}

export function accountCards(
  configured: boolean,
  integrations: PostizIntegration[],
  error: string | null
): AccountCard[] {
  return SOCIAL_CHANNELS.map((channel) => {
    if (!configured) {
      return {
        id: channel.id,
        label: channel.label,
        identifier: channel.identifier,
        status: 'not_configured' as const,
        accountName: '',
        detail: 'Postiz is not configured on this workspace.',
        integrationId: null,
      };
    }
    if (error) {
      return {
        id: channel.id,
        label: channel.label,
        identifier: channel.identifier,
        status: 'error' as const,
        accountName: '',
        detail: error,
        integrationId: null,
      };
    }
    const match = integrations.find(
      (row) => row.identifier === channel.identifier && !row.disabled
    );
    if (!match) {
      return {
        id: channel.id,
        label: channel.label,
        identifier: channel.identifier,
        status: 'not_connected' as const,
        accountName: '',
        detail: 'Not connected.',
        integrationId: null,
      };
    }
    return {
      id: channel.id,
      label: channel.label,
      identifier: channel.identifier,
      status: 'connected' as const,
      accountName: match.name || match.profile,
      detail: match.profile ? `@${match.profile}` : 'Connected',
      integrationId: match.id,
    };
  });
}

export function postSettings(identifier: string, title: string): Record<string, unknown> {
  if (identifier === 'youtube') {
    return {
      __type: 'youtube',
      title: title.slice(0, 100) || 'Update',
      type: 'public',
      selfDeclaredMadeForKids: 'no',
    };
  }
  if (identifier === 'instagram' || identifier === 'instagram-standalone') {
    return { __type: identifier, post_type: 'post' };
  }
  if (identifier === 'x') return { __type: 'x', who_can_reply_post: 'everyone' };
  return { __type: identifier };
}

export interface PostizClient {
  configured: boolean;
  listIntegrations(): Promise<
    { ok: true; rows: PostizIntegration[] } | { ok: false; error: string }
  >;
  connectUrl(identifier: string): Promise<{ ok: true; url: string } | { ok: false; error: string }>;
  createPost(input: {
    integrationId: string;
    identifier: string;
    content: string;
    title: string;
    when: string;
  }): Promise<{ ok: true; id: string } | { ok: false; error: string }>;
}

async function readJson(res: Response): Promise<any> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { message: text.slice(0, 300) };
  }
}

export function createPostizClient(
  baseUrl: string,
  apiKey: string,
  fetchImpl = fetch
): PostizClient {
  const root = postizPublicBase(baseUrl);
  const configured = Boolean(root && apiKey);
  const headers = { Authorization: apiKey, 'Content-Type': 'application/json' };

  return {
    configured,
    async listIntegrations() {
      if (!configured) return { ok: false, error: 'Postiz is not configured.' };
      try {
        const res = await fetchImpl(`${root}/integrations`, { headers });
        const body = await readJson(res);
        if (!res.ok) return { ok: false, error: body?.message || `Postiz returned ${res.status}.` };
        const rows = (Array.isArray(body) ? body : []).map((row) => ({
          id: String(row.id || ''),
          name: String(row.name || ''),
          identifier: String(row.identifier || ''),
          disabled: Boolean(row.disabled),
          profile: String(row.profile || ''),
        }));
        return { ok: true, rows };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Postiz could not be reached.',
        };
      }
    },
    async connectUrl(identifier: string) {
      if (!configured) return { ok: false, error: 'Postiz is not configured.' };
      try {
        const res = await fetchImpl(`${root}/social/${encodeURIComponent(identifier)}`, {
          headers,
        });
        const body = await readJson(res);
        if (!res.ok || !body?.url) {
          return {
            ok: false,
            error: body?.message || `Could not start the ${identifier} connect flow.`,
          };
        }
        return { ok: true, url: String(body.url) };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Postiz could not be reached.',
        };
      }
    },
    async createPost(input) {
      if (!configured) return { ok: false, error: 'Postiz is not configured.' };
      if (input.identifier === 'youtube') {
        return {
          ok: false,
          error: 'YouTube needs a video file in Postiz. This draft stays in the inbox.',
        };
      }
      try {
        const res = await fetchImpl(`${root}/posts`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            type: 'schedule',
            date: input.when,
            shortLink: false,
            tags: [],
            posts: [
              {
                integration: { id: input.integrationId },
                value: [{ content: input.content, image: [] }],
                settings: postSettings(input.identifier, input.title),
              },
            ],
          }),
        });
        const body = await readJson(res);
        if (!res.ok) return { ok: false, error: body?.message || `Postiz returned ${res.status}.` };
        const id = Array.isArray(body) ? body[0]?.postId : body?.postId;
        return { ok: true, id: String(id || 'scheduled') };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Postiz could not be reached.',
        };
      }
    },
  };
}
