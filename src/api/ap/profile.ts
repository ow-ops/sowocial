import { fetch } from 'expo/fetch';
import type { mastodon } from 'masto';

import type { ApSession } from '@/auth/types';
import { t } from '@/i18n';

import type { EditableProfile, ProfileEdit, WebProfile } from '../backend/types';
import { formFile } from '../local-file';

export const toEditableProfile = (profile: mastodon.v1.Profile, tabs: boolean): EditableProfile => ({
  displayName: profile.displayName,
  note: profile.note,
  avatar: profile.avatar ?? '',
  header: profile.header ?? undefined,
  locked: profile.locked,
  bot: profile.bot,
  fields: profile.fields.map(({ name, value }) => ({ name, value })),
  avatarAlt: profile.avatarDescription,
  headerAlt: profile.headerDescription,
  tabs: tabs ? { media: profile.showMedia, mediaReplies: profile.showMediaReplies, featured: profile.showFeatured } : undefined,
  discoverable: !!profile.discoverable,
  indexable: profile.indexable,
  hideCollections: !!profile.hideCollections,
});

// Mastodon 4.3 reports `indexable` on the account, where masto's types leave it out. GoToSocial reports its flags only there.
type LooseCredentials = mastodon.v1.CredentialAccount & {
  indexable?: boolean;
  hideCollections?: boolean;
  theme?: string;
  enableRss?: boolean;
  source: { webVisibility?: WebProfile['visibility']; webLayout?: WebProfile['layout']; webIncludeBoosts?: boolean };
};

// Each setting is offered only where the server reports it. Mastodon 4.1 reports `hide_collections` in `source`.
// GoToSocial leaves out false flags and an unset theme, so its web settings are recognised by `web_visibility`.
export function toProfileSettings(account: mastodon.v1.CredentialAccount): Pick<EditableProfile, 'discoverable' | 'indexable' | 'hideCollections' | 'web'> {
  const { discoverable, indexable, hideCollections, theme, enableRss, source } = account as LooseCredentials;
  return {
    ...(discoverable !== undefined && { discoverable: !!discoverable }),
    ...(indexable !== undefined && { indexable }),
    ...(source.hideCollections !== undefined && { hideCollections: !!source.hideCollections }),
    ...(source.webVisibility && {
      hideCollections: !!hideCollections,
      web: { visibility: source.webVisibility, layout: source.webLayout, boosts: source.webIncludeBoosts, theme: theme ?? '', rss: !!enableRss },
    }),
  };
}

async function removeImage({ instance, token }: ApSession, image: 'avatar' | 'header') {
  const res = await fetch(`${instance}/api/v1/profile/${image}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(await profileErrorMessage(res));
}

// masto's multipart serializer can't send React Native files; expo/fetch with a File can.
// Mastodon 4.6 edits through the Profile API, which also takes tab choices.
export async function updateApProfile(session: ApSession, edit: ProfileEdit, profileApi: boolean) {
  const { instance, token } = session;
  const form = new FormData();
  form.append('display_name', edit.displayName);
  form.append('note', edit.note);
  form.append('locked', String(edit.locked));
  form.append('bot', String(edit.bot));
  edit.fields.forEach((field, i) => {
    form.append(`fields_attributes[${i}][name]`, field.name);
    form.append(`fields_attributes[${i}][value]`, field.value);
  });
  if (edit.avatarUri) form.append('avatar', await formFile(edit.avatarUri));
  if (edit.headerUri) form.append('header', await formFile(edit.headerUri));
  if (edit.avatarAlt !== undefined) form.append('avatar_description', edit.avatarAlt);
  if (edit.headerAlt !== undefined) form.append('header_description', edit.headerAlt);
  if (edit.discoverable !== undefined) form.append('discoverable', String(edit.discoverable));
  if (edit.indexable !== undefined) form.append('indexable', String(edit.indexable));
  if (edit.hideCollections !== undefined) form.append('hide_collections', String(edit.hideCollections));
  if (edit.web) {
    form.append('web_visibility', edit.web.visibility);
    if (edit.web.layout) form.append('web_layout', edit.web.layout);
    if (edit.web.boosts !== undefined) form.append('web_include_boosts', String(edit.web.boosts));
    form.append('theme', edit.web.theme);
    form.append('enable_rss', String(edit.web.rss));
  }
  if (profileApi && edit.tabs) {
    form.append('show_media', String(edit.tabs.media));
    form.append('show_media_replies', String(edit.tabs.mediaReplies));
    form.append('show_featured', String(edit.tabs.featured));
  }

  const res = await fetch(`${instance}/api/v1/${profileApi ? 'profile' : 'accounts/update_credentials'}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  if (!res.ok) throw new Error(await profileErrorMessage(res));
  // After the rest is saved, so a failed save does not lose the image.
  if (edit.removeAvatar) await removeImage(session, 'avatar');
  if (edit.removeHeader) await removeImage(session, 'header');
}

async function profileErrorMessage(res: { status: number; json(): Promise<unknown> }) {
  const body = await res.json().catch(() => null);
  const reason = body && typeof body === 'object' && 'error' in body && typeof body.error === 'string' ? body.error : '';
  return reason || t('profile.errors.saveProfile', { status: res.status });
}
