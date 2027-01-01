/**
 * Self-hosted Postiz public API (gitroomhq/postiz-app).
 * Auth header is the raw API key. Callers must not log the key or the header.
 */
export interface PostizIntegration {
  id: string;
  name: string;
  identifier: string;
  picture: string | null;
  disabled: boolean;
  profile: string | null;
}

export type AccountStatus = 'connected' | 'expired' | 'not_connected';

export const POSTIZ_PROVIDERS = [
  { id: 'facebook', label: 'Facebook' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'gmb', label: 'Google Business' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'linkedin', label: 'LinkedIn' },
  { id: 'x', label: 'X' },
] as const;

export function postizApiRoot(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/$/, '');
  if (!trimmed) throw new Error('Postiz base URL is missing.');
  if (trimmed.endsWith('/api/public/v1')) return trimmed;
  return `${trimmed}/api/public/v1`;
}

export function accountStatus(row: { disabled?: boolean } | null | undefined): AccountStatus {
  if (!row) return 'not_connected';
  if (row.disabled) return 'expired';
  return 'connected';
}

export function buildPostizPayload(input: {
  integrationId: string;
  provider: string;
  content: string;
  title?: string | null;
  type: 'now' | 'schedule';
  dateIso: string;
}) {
  const provider =
    input.provider === 'instagram-standalone' ? 'instagram-standalone' : input.provider;
  const settings: Record<string, unknown> = { __type: provider };
  if (provider === 'youtube') {
    settings.title = (input.title || input.content).slice(0, 100);
    settings.type = 'public';
    settings.selfDeclaredMadeForKids = 'no';
  } else if (provider === 'instagram' || provider === 'instagram-standalone') {
    settings.post_type = 'post';
  } else if (provider === 'x') {
    settings.who_can_reply_post = 'everyone';
  }
  return {
    type: input.type,
    date: input.dateIso,
    shortLink: false,
    tags: [] as string[],
    posts: [
      {
        integration: { id: input.integrationId },
        value: [{ content: input.content }],
        settings,
      },
    ],
  };
}

export interface FetchResponse {
  ok: boolean;
  status: number;
  text(): Promise<string>;
}

export type FetchLike = (url: string, init?: RequestInit) => Promise<FetchResponse>;

export class PostizError extends Error {
  status: number;
  constructor(status: number) {
    super(`Postiz request failed (${status}).`);
    this.name = 'PostizError';
    this.status = status;
  }
}

export function createPostizClient(opts: {
  baseUrl: string;
  apiKey: string;
  fetchImpl?: FetchLike;
}) {
  const root = postizApiRoot(opts.baseUrl);
  const fetchImpl = opts.fetchImpl || (fetch as unknown as FetchLike);

  async function call(path: string, init?: RequestInit) {
    const headers = new Headers(init?.headers);
    headers.set('Accept', 'application/json');
    headers.set('Authorization', opts.apiKey);
    if (init?.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
    let res: FetchResponse;
    try {
      res = await fetchImpl(`${root}${path}`, { ...init, headers });
    } catch {
      throw new PostizError(0);
    }
    const raw = await res.text();
    if (!res.ok) throw new PostizError(res.status);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      throw new PostizError(res.status || 502);
    }
  }

  return {
    listIntegrations(): Promise<PostizIntegration[]> {
      return call('/integrations').then((body) =>
        Array.isArray(body) ? body.map(mapIntegration) : []
      );
    },
    connectUrl(provider: string): Promise<string> {
      return call(`/social/${encodeURIComponent(provider)}`).then((body) => {
        const url = body && typeof body.url === 'string' ? body.url : '';
        if (!url) throw new PostizError(502);
        return url;
      });
    },
    createPost(payload: ReturnType<typeof buildPostizPayload>) {
      return call('/posts', { method: 'POST', body: JSON.stringify(payload) });
    },
    listPosts(startDate: string, endDate: string) {
      const query = `startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`;
      return call(`/posts?${query}`);
    },
    analytics(integrationId: string, days = 7) {
      return call(`/analytics/${encodeURIComponent(integrationId)}?date=${days}`);
    },
  };
}

function mapIntegration(row: any): PostizIntegration {
  return {
    id: String(row?.id || ''),
    name: String(row?.name || ''),
    identifier: String(row?.identifier || ''),
    picture: row?.picture ? String(row.picture) : null,
    disabled: Boolean(row?.disabled),
    profile: row?.profile ? String(row.profile) : null,
  };
}

export function postIdFromCreate(body: any): string | null {
  if (!body) return null;
  if (typeof body.id === 'string') return body.id;
  if (Array.isArray(body) && typeof body[0]?.id === 'string') return body[0].id;
  if (typeof body.postId === 'string') return body.postId;
  if (Array.isArray(body.posts) && typeof body.posts[0]?.id === 'string') return body.posts[0].id;
  return null;
}
