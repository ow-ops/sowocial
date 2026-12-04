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

import { detectServer, imageUploads, loadServer, refreshServer, serverFeatures, wrapstodonYear, type ServerInfo } from '@/api/ap/server-detect';
import type { Masto } from '@/api/clients';

const client = (v2: jest.Mock, v1 = jest.fn()) => ({ v2: { instance: { fetch: v2 } }, v1: { instance: { fetch: v1 } } }) as unknown as Masto;

describe('detectServer from the Mastodon API version', () => {
  it('uses the Profile API from version 9 and the 4.6 features from version 10', () => {
    expect(detectServer({ version: '4.5.0', apiVersions: { mastodon: '9' } })).toMatchObject({ profileApi: true, profileTabs: false, excludeDirect: false, collections: false });
    expect(detectServer({ version: '4.6.0', apiVersions: { mastodon: '10' } })).toMatchObject({
      profileApi: true,
      profileTabs: true,
      excludeDirect: true,
      notificationFallback: true,
      collections: true,
    });
  });

  it('filters the home timeline on the server from version 12', () => {
    expect(detectServer({ version: '4.6.0', apiVersions: { mastodon: '10' } }).homeFilters).toBe(false);
    expect(detectServer({ version: '5.0.0', apiVersions: { mastodon: '12' } }).homeFilters).toBe(true);
    expect(detectServer({ version: '0.23.0' }).homeFilters).toBe(false);
  });

  it('generates annual reports from version 10', () => {
    expect(detectServer({ version: '4.5.0', apiVersions: { mastodon: '9' } }).annualReports).toBe(false);
    expect(detectServer({ version: '4.6.0', apiVersions: { mastodon: '10' } }).annualReports).toBe(true);
    expect(detectServer({ version: '0.23.0' }).annualReports).toBe(false);
  });

  it('offers the annual report only while its year is this one', () => {
    const december = new Date('2026-12-12T12:00:00Z');
    expect(wrapstodonYear({ wrapstodon: 2026 }, december)).toBe(2026);
    expect(wrapstodonYear({ wrapstodon: '2026' }, december)).toBe(2026);
    expect(wrapstodonYear({ wrapstodon: 2025 }, december)).toBeUndefined();
    expect(wrapstodonYear({ wrapstodon: null }, december)).toBeUndefined();
    expect(wrapstodonYear({}, december)).toBeUndefined();
  });

  it('signs up through OAuth from version 12', () => {
    expect(detectServer({ version: '4.6.0', apiVersions: { mastodon: '10' } }).oauthSignUp).toBe(false);
    expect(detectServer({ version: '5.0.0', apiVersions: { mastodon: '12' } }).oauthSignUp).toBe(true);
    expect(detectServer({ version: '0.23.0' }).oauthSignUp).toBe(false);
  });

  it('treats a missing version as none', () => {
    expect(detectServer({ version: '4.2.0' })).toMatchObject({ profileApi: false, excludeDirect: false, notificationFallback: false });
  });

  it('searches by date on GoToSocial from 0.23, and by language only off GoToSocial', () => {
    expect(detectServer({ version: '0.22.3+git-abc' })).toMatchObject({ searchDates: false, searchLanguage: false });
    expect(detectServer({ version: '0.23.0' })).toMatchObject({ searchDates: true, searchLanguage: false });
    expect(detectServer({ version: '4.6.0', apiVersions: { mastodon: '10' } })).toMatchObject({ searchDates: true, searchLanguage: true });
  });

  it('leaves collections out on GoToSocial', () => {
    expect(detectServer({ version: '0.22.3+git' }).collections).toBe(false);
  });
});

describe('loadServer', () => {
  it('looks the server up once', async () => {
    const fetch = jest.fn().mockResolvedValue({ version: '4.6.0', apiVersions: { mastodon: '10' } });
    const masto = client(fetch);
    expect((await serverFeatures(masto))?.excludeDirect).toBe(true);
    expect((await serverFeatures(masto))?.excludeDirect).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('answers with no features when the lookup fails, and tries again later', async () => {
    const fetch = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ version: '4.6.0', apiVersions: { mastodon: '10' } });
    const masto = client(fetch);
    expect(await serverFeatures(masto)).toBeUndefined();
    expect((await serverFeatures(masto))?.excludeDirect).toBe(true);
  });

  it('reads the v1 instance once when the server has no v2 one', async () => {
    const v2 = jest.fn().mockRejectedValue(new MastoHttpError({ statusCode: 404, message: 'Not found' } as never));
    const v1 = jest.fn().mockResolvedValue({ version: '2.7.2 (compatible; Akkoma 3.13.0)', pleroma: { metadata: { features: ['pleroma_emoji_reactions'] } } });
    const masto = client(v2, v1);
    expect(await loadServer(masto)).toEqual({ legacy: expect.objectContaining({ version: expect.any(String) }) });
    expect((await serverFeatures(masto))?.reactions).toBe('pleroma');
    expect(v2).toHaveBeenCalledTimes(1);
    expect(v1).toHaveBeenCalledTimes(1);
  });

  it('answers with what a refresh found once the server upgrades', async () => {
    const fetch = jest.fn().mockResolvedValueOnce({ version: '4.5.0', apiVersions: { mastodon: '7' } }).mockResolvedValue({ version: '4.6.0', apiVersions: { mastodon: '10' } });
    const masto = client(fetch);
    expect((await serverFeatures(masto))?.annualReports).toBe(false);
    await refreshServer(masto);
    expect((await serverFeatures(masto))?.annualReports).toBe(true);
  });

  it('keeps what it knew when a refresh fails', async () => {
    const fetch = jest.fn().mockResolvedValueOnce({ version: '4.6.0', apiVersions: { mastodon: '10' } }).mockRejectedValue(new Error('offline'));
    const masto = client(fetch);
    await loadServer(masto);
    await expect(refreshServer(masto)).rejects.toThrow('offline');
    expect((await serverFeatures(masto))?.annualReports).toBe(true);
  });
});

describe('imageUploads', () => {
  it('reads the media limits of the instance', () => {
    const mediaAttachments = { supportedMimeTypes: ['image/jpeg', 'image/webp'], imageMatrixLimit: 16_777_216, imageSizeLimit: 41_943_040 };
    const server = { instance: { configuration: { mediaAttachments } } } as unknown as ServerInfo;
    expect(imageUploads(server)).toEqual({ webp: true, maxPixels: 16_777_216, maxBytes: 41_943_040 });
  });

  it('assumes no WebP and no limits from a server that predates the configuration', () => {
    const server = { legacy: { version: '3.3.0' } } as unknown as ServerInfo;
    expect(imageUploads(server)).toEqual({ webp: false, maxPixels: Infinity, maxBytes: Infinity });
  });
});
