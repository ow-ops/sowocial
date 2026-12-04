import type { mastodon } from 'masto';

import { toAnnualReport } from '@/api/ap/annual-report';

import account from './fixtures/account-local.json';
import statusFixture from './fixtures/status.json';

jest.mock('masto', () => ({ MastoHttpError: class extends Error {} }));
jest.mock('@/auth/session', () => ({ useAccountScope: jest.fn() }));
jest.mock('@/api/clients', () => ({ getMasto: jest.fn() }));
jest.mock('@/api/ap/server', () => ({}));
jest.mock('@/api/ap/server-detect', () => ({}));

type Wrapped = Parameters<typeof toAnnualReport>[0];

const status = { ...statusFixture, account, reblog: null, quote: null } as unknown as mastodon.v1.Status;

const wrapped = (data: object, statuses: mastodon.v1.Status[] = []) =>
  ({
    annualReports: [{ year: 2026, schemaVersion: 2, accountId: '1', shareUrl: 'https://example.com/@me/wrapstodon/2026/abc', data }],
    accounts: [],
    statuses,
  }) as unknown as Wrapped;

describe('toAnnualReport', () => {
  it('reads a schema 2 report and finds its most boosted post', () => {
    const report = toAnnualReport(
      wrapped(
        {
          archetype: 'oracle',
          timeSeries: [{ month: 12, statuses: 7123, followers: 48 }],
          topHashtags: [{ name: 'Mastodon', count: 12 }],
          topStatuses: { byReblogs: status.id, byReplies: null, byFavourites: null },
        },
        [status],
      ),
    );
    expect(report).toMatchObject({
      archetype: 'oracle',
      posts: 7123,
      followers: 48,
      hashtag: { name: 'Mastodon', count: 12 },
      shareUrl: 'https://example.com/@me/wrapstodon/2026/abc',
    });
    expect(report?.post?.id).toBe(status.id);
  });

  it('leaves out an unknown archetype, a missing hashtag and a post it was not sent', () => {
    const report = toAnnualReport(wrapped({ archetype: 'wizard', timeSeries: [], topHashtags: [], topStatuses: { byReblogs: '99' } }));
    expect(report).toMatchObject({ archetype: undefined, posts: 0, followers: 0, hashtag: undefined, post: undefined });
  });

  it('has nothing when the server sends no report', () => {
    expect(toAnnualReport({ annualReports: [], accounts: [], statuses: [] } as unknown as Wrapped)).toBeNull();
  });
});
