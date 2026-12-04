import { AppBskyGraphStarterpack, type Agent, type AppBskyGraphDefs } from '@atproto/api';

import type { StarterPack, StarterPackSummary } from '@/model/starter-pack';
import { runChunked } from '@/utils/chunked';

import { listId, listItems, recordUri, rkeyOf } from './lists';

const STARTER_PACK_COLLECTION = 'app.bsky.graph.starterpack';
const REFERENCE_LIST = 'app.bsky.graph.defs#referencelist';

const starterPackUri = (id: string) => recordUri(id, STARTER_PACK_COLLECTION);

function starterPackRecord(pack: { record: unknown }) {
  const result = AppBskyGraphStarterpack.validateRecord(pack.record);
  return result.success ? result.value : undefined;
}

const toSummary = (pack: { uri: string; record: unknown }): StarterPackSummary => ({
  id: listId(pack.uri),
  name: starterPackRecord(pack)?.name ?? '',
});

export const toStarterPack = (pack: AppBskyGraphDefs.StarterPackView): StarterPack => ({
  ...toSummary(pack),
  description: starterPackRecord(pack)?.description,
  creator: { id: pack.creator.did, handle: pack.creator.handle },
  list: pack.list && listId(pack.list.uri),
  feeds: pack.feeds,
});

export async function bskyStarterPack(agent: Agent, id: string) {
  const { data } = await agent.app.bsky.graph.getStarterPack({ starterPack: starterPackUri(id) });
  return toStarterPack(data.starterPack);
}

export const bskyActorStarterPacks = async (agent: Agent, actor: string) =>
  (await agent.app.bsky.graph.getActorStarterPacks({ actor })).data.starterPacks.map(toSummary);

export async function bskyCreateStarterPack(agent: Agent, { name, description }: { name: string; description?: string }) {
  const repo = agent.assertDid;
  const createdAt = new Date().toISOString();
  const { uri: list } = await agent.app.bsky.graph.list.create({ repo }, { name, purpose: REFERENCE_LIST, createdAt });
  const { uri } = await agent.app.bsky.graph.starterpack.create({ repo }, { name, description, list, createdAt });
  return listId(uri);
}

export async function bskyDeleteStarterPack(agent: Agent, pack: StarterPack) {
  const repo = agent.assertDid;
  await agent.app.bsky.graph.starterpack.delete({ repo, rkey: rkeyOf(pack.id) });
  if (pack.list) await agent.app.bsky.graph.list.delete({ repo, rkey: rkeyOf(pack.list) });
}

export async function bskyFollowMembers(agent: Agent, list: string, onProgress: (done: number, total: number) => void) {
  const me = agent.assertDid;
  const todo = (await listItems(agent, list)).filter(({ subject }) => subject.did !== me && !subject.viewer?.following);
  return runChunked(todo, ({ subject }) => agent.follow(subject.did), onProgress);
}
