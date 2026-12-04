jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('@/auth/session', () => ({}));
jest.mock('@/api/clients', () => ({}));
jest.mock('@/api/ap/server', () => ({}));
jest.mock('@/utils/toast', () => ({}));

import type { mastodon } from 'masto';

import { QueryClient, type InfiniteData } from '@tanstack/react-query';

import { isRequestOf, markAnswered, pendingCount, requestTarget } from '@/api/ap/interaction-requests';
import { editPages } from '@/api/paged-list';
import { PAGE_SIZE } from '@/api/pagination';
import { toInteractionRequest, toNotification, type ApInteractionRequest } from '@/model/adapters/ap';
import type { InteractionRequest } from '@/model/post';

import accountLocal from './fixtures/account-local.json';
import accountRemote from './fixtures/account-remote.json';
import statusFixture from './fixtures/status.json';

const local = accountLocal as unknown as mastodon.v1.Account;
const remote = accountRemote as unknown as mastodon.v1.Account;
const status = (extra: object) => ({ ...statusFixture, account: local, reblog: null, quote: null, ...extra }) as unknown as mastodon.v1.Status;
const notification = (type: string, s: mastodon.v1.Status) =>
  toNotification({ id: 'n1', type, createdAt: '2025-01-01T00:00:00.000Z', account: remote, status: s } as unknown as mastodon.v1.Notification);
const request = (extra: Partial<ApInteractionRequest>) =>
  toInteractionRequest({ id: 'r1', type: 'favourite', account: remote, status: status({ id: 'target' }), createdAt: '2025-01-01T00:00:00.000Z', ...extra });

describe('pending notifications', () => {
  it('maps each GoToSocial pending type to the interaction it asks for', () => {
    expect(notification('pending.favourite', status({ id: 'target' }))).toMatchObject({ type: 'pending', detail: { kind: 'pending', interaction: 'favourite' } });
    expect(notification('pending.reblog', status({ id: 'target' })).detail).toEqual({ kind: 'pending', interaction: 'reblog' });
    expect(notification('pending.reply', status({ id: 'reply' })).detail).toEqual({ kind: 'pending', interaction: 'reply' });
  });

  it('looks a reply up on the post it answers and the others on their own post', () => {
    expect(requestTarget(notification('pending.reply', status({ id: 'reply', inReplyToId: 'target' })), 'reply')).toBe('target');
    expect(requestTarget(notification('pending.reblog', status({ id: 'target' })), 'reblog')).toBe('target');
  });

  it('matches the request by who asked, what for and, for a reply, which reply', () => {
    const n = notification('pending.reply', status({ id: 'reply', inReplyToId: 'target' }));
    const reply = request({ type: 'reply', reply: status({ id: 'reply', account: remote }) });
    expect(isRequestOf(n, 'reply')(reply)).toBe(true);
    expect(isRequestOf(n, 'reply')(request({ type: 'reply', reply: status({ id: 'other', account: remote }) }))).toBe(false);
    expect(isRequestOf(n, 'reply')(request({ type: 'favourite' }))).toBe(false);
    expect(isRequestOf(n, 'reply')({ ...reply, author: { ...reply.author, id: 'someone-else' } })).toBe(false);
  });
});

describe('toInteractionRequest', () => {
  it('keeps the reply apart from the post it targets', () => {
    const r = request({ type: 'reply', reply: status({ id: 'reply', account: remote }) });
    expect(r).toMatchObject({ id: 'r1', interaction: 'reply', post: { id: 'target' }, reply: { id: 'reply' } });
    expect(r.outcome).toBeUndefined();
  });

  it('reads the answer from the timestamps', () => {
    expect(request({ acceptedAt: '2025-01-02T00:00:00.000Z' }).outcome).toBe('accepted');
    expect(request({ rejectedAt: '2025-01-02T00:00:00.000Z' }).outcome).toBe('rejected');
  });
});

describe('pendingCount', () => {
  const page = (length: number, answered = 0) =>
    Array.from({ length }, (_, i) => ({ outcome: i < answered ? 'accepted' : undefined }) as InteractionRequest);

  it('counts the pending requests and says when the end is loaded', () => {
    expect(pendingCount([page(3)])).toEqual({ count: 3, more: false });
    expect(pendingCount([page(3), page(0)])).toEqual({ count: 3, more: false });
    expect(pendingCount([page(PAGE_SIZE), page(2)])).toEqual({ count: PAGE_SIZE + 2, more: false });
  });

  it('says there may be more while the last loaded page is full', () => {
    expect(pendingCount([page(PAGE_SIZE)])).toEqual({ count: PAGE_SIZE, more: true });
  });

  it('still says there may be more after a request on a full page is answered', async () => {
    const client = new QueryClient();
    const full = Array.from({ length: PAGE_SIZE }, (_, i) => ({ id: String(i) }) as InteractionRequest);
    client.setQueryData<InfiniteData<InteractionRequest[]>>(['requests'], { pages: [full], pageParams: [0] });
    await editPages(client, ['requests'], markAnswered('3', true));
    const { pages } = client.getQueryData<InfiniteData<InteractionRequest[]>>(['requests'])!;
    expect(pages[0][3].outcome).toBe('accepted');
    expect(pendingCount(pages)).toEqual({ count: PAGE_SIZE - 1, more: true });
  });

  it('leaves answered requests out of the count', () => {
    expect(pendingCount([page(3, 1)])).toEqual({ count: 2, more: false });
    expect(pendingCount([page(PAGE_SIZE, PAGE_SIZE)])).toEqual({ count: 0, more: true });
  });
});
