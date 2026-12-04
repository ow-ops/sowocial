import { AtUri, RichText, XRPCError, type Agent, type AppBskyActorLink } from '@atproto/api';

import { describeBskyError } from '@/auth/bsky-errors';
import { t } from '@/i18n';

import type { EditableProfile, ProfileEdit } from '../backend/types';
import { fileBytes } from '../local-file';
import { compress } from './post';

const NAME_LIMIT = 64;
const BIO_LIMIT = 256;
const LINK_TITLE_LIMIT = 40;
const MAX_LINKS = 10;

type LinkRecord = { uri: string; cid: string; value: AppBskyActorLink.Record };
type LinkInput = { title: string; url: string };

export async function orMissing<T>(request: Promise<T>) {
  try {
    return await request;
  } catch (error) {
    if (error instanceof XRPCError && error.error === 'RecordNotFound') return undefined;
    throw error;
  }
}

// Read from the repo rather than the profile view, which leaves out links that were taken down.
async function linkRecords(agent: Agent): Promise<LinkRecord[]> {
  const repo = agent.assertDid;
  const profile = await orMissing(agent.app.bsky.actor.profile.get({ repo, rkey: 'self' }));
  const records = await Promise.all(
    (profile?.value.links ?? []).map((ref) => orMissing(agent.app.bsky.actor.link.get({ repo, rkey: new AtUri(ref.uri).rkey }))),
  );
  return records.filter((record) => record !== undefined);
}

// Each wanted link reuses a record with the same URL, so its icon is kept; records left over are deleted.
export function planLinks(existing: LinkRecord[], wanted: LinkInput[]) {
  const unused = [...existing];
  const links = wanted.map((link) => {
    const index = unused.findIndex((record) => record.value.url === link.url);
    return { ...link, record: index < 0 ? undefined : unused.splice(index, 1)[0] };
  });
  return { links, removed: unused };
}

function linkInput({ name, value }: { name: string; value: string }): LinkInput {
  const title = name.trim();
  if (!value.trim()) throw new Error(t('profile.editProfile.linkMissing', { title }));
  const url = /^[a-z][a-z\d+.-]*:/i.test(value.trim()) ? value.trim() : `https://${value.trim()}`;
  if (!/^https:\/\/[^/\s]+\.\S+$/i.test(url)) throw new Error(t('profile.editProfile.linkInvalid', { url: value.trim() }));
  if (new RichText({ text: title }).graphemeLength > LINK_TITLE_LIMIT) throw new Error(t('profile.editProfile.linkTitleTooLong', { max: LINK_TITLE_LIMIT }));
  return { title, url };
}

async function saveLink(agent: Agent, { title, url, record }: ReturnType<typeof planLinks>['links'][number]) {
  const repo = agent.assertDid;
  if (record && (record.value.title ?? '') === title) return { uri: record.uri, cid: record.cid };
  if (!record) return agent.app.bsky.actor.link.create({ repo }, { url, ...(title && { title }), createdAt: new Date().toISOString() });
  const { title: _old, ...value } = record.value;
  return agent.app.bsky.actor.link.put({ repo, rkey: new AtUri(record.uri).rkey }, { ...value, ...(title && { title }) });
}

export async function bskyEditableProfile(agent: Agent): Promise<EditableProfile> {
  const [{ data }, links] = await Promise.all([agent.getProfile({ actor: agent.assertDid }), linkRecords(agent)]);
  return {
    displayName: data.displayName ?? '',
    note: data.description ?? '',
    avatar: data.avatar ?? '',
    header: data.banner,
    locked: false,
    bot: false,
    fields: [],
    links: links.map(({ value }) => ({ name: value.title ?? '', value: value.url })),
    maxFields: MAX_LINKS,
  };
}

async function uploadBlob(agent: Agent, uri: string) {
  const { uri: file } = await compress(uri);
  const { data } = await agent.com.atproto.repo.uploadBlob(await fileBytes(file), { encoding: 'image/jpeg' });
  return data.blob;
}

export async function bskyUpdateProfile(agent: Agent, { displayName, note, avatarUri, headerUri, links }: ProfileEdit) {
  if (new RichText({ text: displayName }).graphemeLength > NAME_LIMIT) throw new Error(t('profile.editProfile.nameTooLong', { max: NAME_LIMIT }));
  if (new RichText({ text: note }).graphemeLength > BIO_LIMIT) throw new Error(t('profile.editProfile.bioTooLong', { max: BIO_LIMIT }));
  const wanted = links?.map(linkInput);
  try {
    const avatar = avatarUri ? await uploadBlob(agent, avatarUri) : undefined;
    const banner = headerUri ? await uploadBlob(agent, headerUri) : undefined;
    const plan = wanted && planLinks(await linkRecords(agent), wanted);
    // Written before the profile, whose update is retried on a conflict.
    const refs = plan && (await Promise.all(plan.links.map((link) => saveLink(agent, link)))).map(({ uri, cid }) => ({ uri, cid }));
    await agent.upsertProfile((existing) => {
      const next = { ...existing, displayName, description: note, ...(avatar && { avatar }), ...(banner && { banner }) };
      if (refs?.length) next.links = refs;
      else if (refs) delete next.links;
      return next;
    });
    if (plan) await Promise.all(plan.removed.map((record) => agent.app.bsky.actor.link.delete({ repo: agent.assertDid, rkey: new AtUri(record.uri).rkey })));
  } catch (error) {
    throw describeBskyError(error, { server: '' });
  }
}

export async function bskySetPinned(agent: Agent, post: { uri: string; cid: string }, pinned: boolean) {
  await agent.upsertProfile((existing) => {
    const next = { ...existing };
    if (pinned) next.pinnedPost = { uri: post.uri, cid: post.cid };
    else delete next.pinnedPost;
    return next;
  });
}
