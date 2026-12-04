import { fetch } from 'expo/fetch';
import { MastoHttpError } from 'masto';

import { t } from '@/i18n';

type Options = { method?: 'GET' | 'POST' | 'PATCH'; token?: string; body?: object };

// For the calls masto cannot make: a PATCH, a body whose dotted keys it would rename, or another host.
// Fails like masto does, with the server's own message when it gives one.
export async function requestJson<T>(url: string, { method = 'GET', token, body }: Options = {}): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) {
    throw new MastoHttpError({ statusCode: res.status, message: (await errorReason(res)) || t('common.requestFailed', { status: res.status }) });
  }
  // A reply that only accepts the request has no body.
  if (res.status === 202 || res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

// The `error` a failed reply gives, or an empty string.
export async function errorReason(res: { json(): Promise<unknown> }) {
  const reply = await res.json().catch(() => null);
  return reply && typeof reply === 'object' && 'error' in reply && typeof reply.error === 'string' ? reply.error : '';
}
