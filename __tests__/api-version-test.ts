jest.mock('@/auth/session', () => ({}));
jest.mock('@/api/backend', () => ({}));
jest.mock('@/api/clients', () => ({}));

import { hasApiVersion, MASTODON_4_6, serverHasApiVersion } from '@/api/ap/instance';
import type { Masto } from '@/api/clients';

const client = (fetch: jest.Mock) => ({ v2: { instance: { fetch } } }) as unknown as Masto;

describe('hasApiVersion', () => {
  it('compares the reported Mastodon API version', () => {
    expect(hasApiVersion({ apiVersions: { mastodon: '10' } }, MASTODON_4_6)).toBe(true);
    expect(hasApiVersion({ apiVersions: { mastodon: 9 as unknown as string } }, MASTODON_4_6)).toBe(false);
  });

  it('treats a missing version as unsupported', () => {
    expect(hasApiVersion(undefined, MASTODON_4_6)).toBe(false);
    expect(hasApiVersion({} as never, MASTODON_4_6)).toBe(false);
  });
});

describe('serverHasApiVersion', () => {
  it('looks the server up once', async () => {
    const fetch = jest.fn().mockResolvedValue({ apiVersions: { mastodon: 10 } });
    const masto = client(fetch);
    expect(await serverHasApiVersion(masto, MASTODON_4_6)).toBe(true);
    expect(await serverHasApiVersion(masto, MASTODON_4_6)).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('answers unsupported when the lookup fails, and tries again later', async () => {
    const fetch = jest.fn().mockRejectedValueOnce(new Error('404')).mockResolvedValue({ apiVersions: { mastodon: 10 } });
    const masto = client(fetch);
    expect(await serverHasApiVersion(masto, MASTODON_4_6)).toBe(false);
    expect(await serverHasApiVersion(masto, MASTODON_4_6)).toBe(true);
  });
});
