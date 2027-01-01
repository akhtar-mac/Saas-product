import { API_BASE_URL } from '@/lib/api-base';

export class MktError extends Error {}

function messageOf(body: unknown, status: number) {
  if (body && typeof body === 'object') {
    const error = (body as { error?: unknown }).error;
    if (typeof error === 'string') return error;
    if (error && typeof error === 'object' && 'message' in error) {
      const message = (error as { message?: unknown }).message;
      if (typeof message === 'string') return message;
    }
  }
  return `Request failed (${status})`;
}

export async function mkt<T>(token: string | null, path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}/v1/crm/marketing-automation${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers || {}),
    },
  });
  const body = await res.json().catch(() => null);
  if (
    !res.ok ||
    (body && typeof body === 'object' && (body as { success?: boolean }).success === false)
  ) {
    throw new MktError(messageOf(body, res.status));
  }
  return (body as { data: T }).data;
}
