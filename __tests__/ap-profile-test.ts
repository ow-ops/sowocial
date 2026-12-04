jest.mock('masto', () => ({ MastoHttpError: class extends Error {} }));
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('@/api/local-file', () => ({ formFile: jest.fn() }));

import { fetch } from 'expo/fetch';
import type { mastodon } from 'masto';

import { toEditableProfile, toProfileSettings, updateApProfile } from '@/api/ap/profile';
import { detectServer } from '@/api/ap/server-detect';
import type { Masto } from '@/api/clients';
import type { ApSession } from '@/auth/types';

const session: ApSession = { protocol: 'ap', instance: 'https://m.test', token: 't', accountId: '1' };
const removed: string[] = [];
const masto = {
  v1: { profile: { avatar: { remove: async () => void removed.push('avatar') }, header: { remove: async () => void removed.push('header') } } },
} as unknown as Masto;

const profile = {
  displayName: 'Me',
  note: 'Hi **there**',
  fields: [{ name: 'Site', value: 'https://a.example', verifiedAt: null }],
  avatar: null,
  header: 'https://m.test/header.png',
  avatarDescription: '',
  headerDescription: 'Hills',
  locked: false,
  bot: true,
  showMedia: true,
  showMediaReplies: false,
  showFeatured: true,
  discoverable: null,
  indexable: true,
  hideCollections: null,
} as unknown as mastodon.v1.Profile;

describe('toEditableProfile', () => {
  it('keeps raw text and reads descriptions and tab choices', () => {
    expect(toEditableProfile(profile, true)).toEqual({
      displayName: 'Me',
      note: 'Hi **there**',
      avatar: '',
      header: 'https://m.test/header.png',
      locked: false,
      bot: true,
      fields: [{ name: 'Site', value: 'https://a.example' }],
      avatarAlt: '',
      headerAlt: 'Hills',
      tabs: { media: true, mediaReplies: false, featured: true },
      discoverable: false,
      indexable: true,
      hideCollections: false,
    });
  });

  it('leaves tab choices out before API version 10', () => {
    const editable = toEditableProfile(profile, false);
    expect(editable.tabs).toBeUndefined();
    expect(editable.headerAlt).toBe('Hills');
  });
});

describe('updateApProfile', () => {
  const sent = () => {
    const [url, init] = (fetch as jest.Mock).mock.calls.at(-1);
    return { url, form: init.body as FormData };
  };

  beforeEach(() => (fetch as jest.Mock).mockResolvedValue({ ok: true }));

  it('saves through the Profile API with descriptions and tabs', async () => {
    await updateApProfile(masto, session, { ...toEditableProfile(profile, true), fields: [] }, true);
    const { url, form } = sent();
    expect(url).toBe('https://m.test/api/v1/profile');
    expect(form.get('header_description')).toBe('Hills');
    expect(form.get('show_media_replies')).toBe('false');
  });

  it('keeps update_credentials for older servers', async () => {
    await updateApProfile(masto, session, { displayName: 'Me', note: '', locked: false, bot: false, fields: [] }, false);
    const { url, form } = sent();
    expect(url).toBe('https://m.test/api/v1/accounts/update_credentials');
    expect(form.get('show_media')).toBeNull();
    expect(form.get('avatar_description')).toBeNull();
  });

  it('sends image descriptions to update_credentials on GoToSocial', async () => {
    await updateApProfile(masto, session, { displayName: 'Me', note: '', locked: false, bot: false, fields: [], avatarAlt: 'A sloth', headerAlt: '' }, false);
    const { url, form } = sent();
    expect(url).toBe('https://m.test/api/v1/accounts/update_credentials');
    expect(form.get('avatar_description')).toBe('A sloth');
    expect(form.get('header_description')).toBe('');
  });
});

describe('toProfileSettings', () => {
  const credentials = (extra: object) => ({ source: {}, ...extra }) as unknown as mastodon.v1.CredentialAccount;

  it('reads GoToSocial web settings, where false flags and an unset theme are left out', () => {
    expect(toProfileSettings(credentials({ discoverable: true, indexable: false, source: { webVisibility: 'unlisted', webLayout: 'gallery', webIncludeBoosts: true } }))).toEqual({
      discoverable: true,
      indexable: false,
      hideCollections: false,
      web: { visibility: 'unlisted', layout: 'gallery', boosts: true, theme: '', rss: false },
    });
  });

  it('leaves layout and boosts out on GoToSocial before 0.19 and 0.21', () => {
    const { web } = toProfileSettings(credentials({ discoverable: false, theme: 'dark.css', enableRss: true, source: { webVisibility: 'public' } }));
    expect(web).toEqual({ visibility: 'public', layout: undefined, boosts: undefined, theme: 'dark.css', rss: true });
  });

  it('offers discovery and hidden follows on Mastodon, and only what it reports', () => {
    expect(toProfileSettings(credentials({ discoverable: null, indexable: true, source: { hideCollections: null } }))).toEqual({
      discoverable: false,
      indexable: true,
      hideCollections: false,
    });
    expect(toProfileSettings(credentials({ source: { hideCollections: true } }))).toEqual({ hideCollections: true });
    expect(toProfileSettings(credentials({}))).toEqual({});
  });
});

describe('profile settings on save', () => {
  const base = { displayName: 'Me', note: '', locked: false, bot: false, fields: [] };
  const form = () => (fetch as jest.Mock).mock.calls.at(-1)[1].body as FormData;

  beforeEach(() => (fetch as jest.Mock).mockResolvedValue({ ok: true }));

  it('sends GoToSocial web settings', async () => {
    await updateApProfile(masto, session, { ...base, discoverable: true, hideCollections: true, web: { visibility: 'none', layout: 'microblog', theme: '', rss: true } }, false);
    expect(form().get('discoverable')).toBe('true');
    expect(form().get('hide_collections')).toBe('true');
    expect(form().get('web_visibility')).toBe('none');
    expect(form().get('web_layout')).toBe('microblog');
    expect(form().get('web_include_boosts')).toBeNull();
    expect(form().get('theme')).toBe('');
    expect(form().get('enable_rss')).toBe('true');
  });

  it('sends no GoToSocial keys to Mastodon', async () => {
    await updateApProfile(masto, session, { ...base, discoverable: false, indexable: true, hideCollections: false }, true);
    expect(form().get('indexable')).toBe('true');
    expect(form().get('hide_collections')).toBe('false');
    for (const key of ['web_visibility', 'web_layout', 'theme', 'enable_rss']) expect(form().get(key)).toBeNull();
  });
});

describe('image descriptions', () => {
  it('need GoToSocial 0.20 or the Profile API', () => {
    expect(detectServer({ version: '0.20.0+git-abc' }).imageDescriptions).toBe(true);
    expect(detectServer({ version: '0.19.2' }).imageDescriptions).toBe(false);
    expect(detectServer({ version: '4.5.0' }).imageDescriptions).toBe(false);
    expect(detectServer({ version: '4.5.0', apiVersions: { mastodon: '9' } }).imageDescriptions).toBe(true);
  });
});

describe('removing the avatar and header', () => {
  beforeEach(() => (fetch as jest.Mock).mockResolvedValue({ ok: true }));

  it('deletes the removed image once the rest is saved', async () => {
    (fetch as jest.Mock).mockClear();
    await updateApProfile(masto, session, { displayName: 'Me', note: '', locked: false, bot: false, fields: [], removeHeader: true }, false);
    expect((fetch as jest.Mock).mock.calls.map(([url, init]) => `${init.method} ${url}`)).toEqual(['PATCH https://m.test/api/v1/accounts/update_credentials']);
    expect(removed).toEqual(['header']);
  });

  it('is offered on GoToSocial 0.16 and on Mastodon once it reports an API version', () => {
    expect(detectServer({ version: '0.16.0' }).removableImages).toBe(true);
    expect(detectServer({ version: '0.15.2' }).removableImages).toBe(false);
    expect(detectServer({ version: '4.3.0', apiVersions: { mastodon: '2' } }).removableImages).toBe(true);
    expect(detectServer({ version: '4.2.10' }).removableImages).toBe(false);
  });
});
