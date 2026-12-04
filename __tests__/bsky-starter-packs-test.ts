import type { Agent, AppBskyGraphDefs } from '@atproto/api';

import { BSKY_CAPABILITIES } from '@/api/backend/capabilities';
import { bskyCreateStarterPack, bskyFollowMembers, toStarterPack } from '@/api/bsky/starter-packs';

const ME = 'did:plc:me';
const ALICE = 'did:plc:alice';
const BOB = 'did:plc:bob';

describe('creating a starter pack', () => {
  it('creates a reference list and a starter pack that points at it', async () => {
    const listCreate = jest.fn(async () => ({ uri: `at://${ME}/app.bsky.graph.list/3klist`, cid: 'c' }));
    const packCreate = jest.fn(async () => ({ uri: `at://${ME}/app.bsky.graph.starterpack/3kpack`, cid: 'c' }));
    const agent = {
      assertDid: ME,
      app: { bsky: { graph: { list: { create: listCreate }, starterpack: { create: packCreate } } } },
    } as unknown as Agent;

    const id = await bskyCreateStarterPack(agent, { name: 'Rust folks' });

    expect(id).toBe(`${ME}@3kpack`);
    expect(listCreate).toHaveBeenCalledWith(
      { repo: ME },
      expect.objectContaining({ name: 'Rust folks', purpose: 'app.bsky.graph.defs#referencelist' }),
    );
    expect(packCreate).toHaveBeenCalledWith(
      { repo: ME },
      expect.objectContaining({ name: 'Rust folks', list: `at://${ME}/app.bsky.graph.list/3klist` }),
    );
  });
});

describe('following every member of a starter pack', () => {
  it('follows members not yet followed, skipping self', async () => {
    const member = (did: string, following?: string) => ({ subject: { did, handle: `${did}.test`, viewer: { following } } });
    const getList = jest.fn(async () => ({
      data: { items: [member(ME), member(ALICE, 'at://follow'), member(BOB)] },
    }));
    const follow = jest.fn(async () => ({ uri: 'at://x', cid: 'c' }));
    const agent = { assertDid: ME, app: { bsky: { graph: { getList } } }, follow } as unknown as Agent;
    const progress: [number, number][] = [];

    const count = await bskyFollowMembers(agent, `${ME}@3klist`, (done, total) => progress.push([done, total]));

    expect(count).toBe(1);
    expect(follow).toHaveBeenCalledTimes(1);
    expect(follow).toHaveBeenCalledWith(BOB);
    expect(progress).toEqual([[1, 1]]);
  });
});

describe('starter pack length limits', () => {
  it('matches the lexicon limits', () => {
    expect(BSKY_CAPABILITIES.starterPacks.limits).toEqual({ name: 50, description: 300 });
  });
});

describe('toStarterPack', () => {
  it('reads the record, the creator and the list of people', () => {
    const feed = { uri: 'at://did:plc:feeds/app.bsky.feed.generator/rust' };
    const view = {
      uri: `at://${ME}/app.bsky.graph.starterpack/3kpack`,
      record: { $type: 'app.bsky.graph.starterpack', name: 'Rust folks', description: 'People who write Rust', list: `at://${ME}/app.bsky.graph.list/3klist`, createdAt: '2025-01-01T00:00:00.000Z' },
      creator: { did: ME, handle: 'me.test' },
      list: { uri: `at://${ME}/app.bsky.graph.list/3klist` },
      feeds: [feed],
    } as unknown as AppBskyGraphDefs.StarterPackView;

    expect(toStarterPack(view)).toEqual({
      id: `${ME}@3kpack`,
      name: 'Rust folks',
      description: 'People who write Rust',
      creator: { id: ME, handle: 'me.test' },
      list: `${ME}@3klist`,
      feeds: [feed],
    });
  });
});
