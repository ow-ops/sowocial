jest.mock('masto', () => ({ MastoHttpError: class extends Error {} }));
jest.mock('@/api/cache', () => ({ actionFields: {} }));

import { createApBackend } from '@/api/ap/backend';
import type { Masto } from '@/api/clients';
import type { ApSession } from '@/auth/types';

const session: ApSession = { protocol: 'ap', instance: 'https://g.test', token: 't', accountId: '1' };

const credentials = {
  displayName: 'Me',
  avatar: '',
  header: '',
  locked: false,
  bot: false,
  discoverable: true,
  source: { note: '', fields: [], webVisibility: 'public' },
};

const gts = (themes: () => Promise<unknown>) =>
  ({
    v2: { instance: { fetch: async () => ({ version: '0.20.1', configuration: { accounts: { maxProfileFields: 6 } } }) } },
    v1: { accounts: { verifyCredentials: async () => credentials, themes: { list: themes } } },
  }) as unknown as Masto;

describe('the fediverse editable profile', () => {
  it('carries the server’s field limit, its web themes and the GoToSocial discoverable wording', async () => {
    const profile = await createApBackend(session, gts(async () => [{ title: 'Blue', fileName: 'blue.css' }])).editableProfile();
    expect(profile).toMatchObject({ maxFields: 6, webThemes: [{ title: 'Blue', fileName: 'blue.css' }], discoverableOnWeb: true });
  });

  it('stays editable without the theme list', async () => {
    const profile = await createApBackend(session, gts(() => Promise.reject(new Error('offline')))).editableProfile();
    expect(profile.webThemes).toEqual([]);
  });
});
