jest.mock('@/auth/session', () => ({}));
jest.mock('@/api/backend', () => ({}));
jest.mock('@/api/clients', () => ({}));
jest.mock('masto', () => ({
  MastoHttpError: class extends Error {
    statusCode: number;
    constructor({ statusCode, message }: { statusCode: number; message: string }) {
      super(message);
      this.statusCode = statusCode;
    }
  },
}));

import { MastoHttpError } from 'masto';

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
    const fetch = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ apiVersions: { mastodon: 10 } });
    const masto = client(fetch);
    expect(await serverHasApiVersion(masto, MASTODON_4_6)).toBe(false);
    expect(await serverHasApiVersion(masto, MASTODON_4_6)).toBe(true);
  });

  it('does not ask again when the server has no v2 instance endpoint', async () => {
    const fetch = jest.fn().mockRejectedValue(new MastoHttpError({ statusCode: 404, message: 'Not found' } as never));
    const masto = client(fetch);
    expect(await serverHasApiVersion(masto, MASTODON_4_6)).toBe(false);
    expect(await serverHasApiVersion(masto, MASTODON_4_6)).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
