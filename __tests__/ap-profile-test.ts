jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('@/api/local-file', () => ({ formFile: jest.fn() }));

import { fetch } from 'expo/fetch';
import type { mastodon } from 'masto';

import { toEditableProfile, updateApProfile } from '@/api/ap/profile';
import { describesProfileImages } from '@/api/ap/server-detect';
import type { ApSession } from '@/auth/types';

const session: ApSession = { protocol: 'ap', instance: 'https://m.test', token: 't', accountId: '1' };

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
    await updateApProfile(session, { ...toEditableProfile(profile, true), fields: [] }, true);
    const { url, form } = sent();
    expect(url).toBe('https://m.test/api/v1/profile');
    expect(form.get('header_description')).toBe('Hills');
    expect(form.get('show_media_replies')).toBe('false');
  });

  it('keeps update_credentials for older servers', async () => {
    await updateApProfile(session, { displayName: 'Me', note: '', locked: false, bot: false, fields: [] }, false);
    const { url, form } = sent();
    expect(url).toBe('https://m.test/api/v1/accounts/update_credentials');
    expect(form.get('show_media')).toBeNull();
    expect(form.get('avatar_description')).toBeNull();
  });

  it('sends image descriptions to update_credentials on GoToSocial', async () => {
    await updateApProfile(session, { displayName: 'Me', note: '', locked: false, bot: false, fields: [], avatarAlt: 'A sloth', headerAlt: '' }, false);
    const { url, form } = sent();
    expect(url).toBe('https://m.test/api/v1/accounts/update_credentials');
    expect(form.get('avatar_description')).toBe('A sloth');
    expect(form.get('header_description')).toBe('');
  });
});

describe('describesProfileImages', () => {
  it('needs GoToSocial 0.20 or later', () => {
    expect(describesProfileImages('0.20.0+git-abc')).toBe(true);
    expect(describesProfileImages('0.19.2')).toBe(false);
    expect(describesProfileImages('4.5.0')).toBe(false);
  });
});
