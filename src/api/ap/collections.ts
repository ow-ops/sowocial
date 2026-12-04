import type { mastodon } from 'masto';

import { toAuthor } from '@/model/adapters/ap';
import { contentToText, htmlContent } from '@/model/content';
import type { StarterPack, StarterPackSummary } from '@/model/starter-pack';
import { runChunked } from '@/utils/chunked';

import type { StarterPackInput } from '../backend/types';
import type { Masto } from '../clients';

const toSummary = ({ id, name }: mastodon.v1.Collection): StarterPackSummary => ({ id, name });

// Mastodon sends a local collection's description as typed and a remote one as HTML.
const descriptionOf = ({ description, local }: mastodon.v1.Collection) =>
  (local ? description : description && contentToText(htmlContent(description))) || undefined;

// The accounts hold the owner as well; the items say who is in the collection.
export function toStarterPack({ collection, accounts }: mastodon.v1.CollectionWithAccounts): StarterPack {
  const byId = new Map(accounts.map((account) => [account.id, toAuthor(account)]));
  const { id, handle } = byId.get(collection.accountId) ?? { id: collection.accountId, handle: '' };
  return {
    ...toSummary(collection),
    description: descriptionOf(collection),
    creator: { id, handle },
    members: collection.items.flatMap(({ id: item, accountId, state }) => {
      const account = accountId ? byId.get(accountId) : undefined;
      return account ? [{ item, account, pending: state === 'pending' }] : [];
    }),
    tag: collection.tag?.name,
    language: collection.language ?? undefined,
  };
}

export const apStarterPack = async (masto: Masto, id: string) => toStarterPack(await masto.v1.collections.$select(id).fetch());

export const apActorStarterPacks = async (masto: Masto, actor: string) =>
  (await masto.v1.accounts.$select(actor).collections.list()).collections.map(toSummary);

export const apFeaturingStarterPacks = async (masto: Masto, actor: string) =>
  (await masto.v1.accounts.$select(actor).inCollections.list()).collections.map(toSummary);

// Mastodon requires both flags. Discoverable puts the collection on its owner's profile.
export const apCreateStarterPack = async (masto: Masto, { name, description, tag, language }: StarterPackInput) =>
  (await masto.v1.collections.create({ name, description, tagName: tag, language, discoverable: true, sensitive: false })).collection.id;

// An empty description clears it; an empty tag name would be refused as a new tag, where null clears it, as it
// does the language.
export async function apUpdateStarterPack(masto: Masto, id: string, { name, description, tag, language }: StarterPackInput) {
  await masto.v1.collections.$select(id).update({ name, description: description ?? '', tagName: tag ?? null, language: language ?? null });
}

const itemOf = (pack: StarterPack, accountId: string) => pack.members?.find((m) => m.account.id === accountId)?.item;

export async function apSetStarterPackMember(masto: Masto, pack: StarterPack, accountId: string, member: boolean) {
  const items = masto.v1.collections.$select(pack.id).items;
  const item = itemOf(pack, accountId);
  if (member) await items.create({ accountId });
  else if (item) await items.$select(item).remove();
}

export async function apRevokeStarterPack(masto: Masto, me: string, pack: StarterPack) {
  const item = itemOf(pack, me);
  if (item) await masto.v1.collections.$select(pack.id).items.$select(item).revoke();
}

export async function apFollowStarterPack(masto: Masto, me: string, pack: StarterPack, onProgress: (done: number, total: number) => void) {
  const ids = (pack.members ?? []).map(({ account }) => account.id).filter((id) => id !== me);
  const relationships = ids.length ? await masto.v1.accounts.relationships.fetch({ id: ids }) : [];
  const todo = relationships.filter((r) => !r.following && !r.requested);
  return runChunked(todo, (r) => masto.v1.accounts.$select(r.id).follow(), onProgress);
}
