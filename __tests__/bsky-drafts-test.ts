import type { Agent, AppBskyDraftDefs } from '@atproto/api';

import { OPEN_INTERACTIONS } from '@/api/backend/draft';
import { bskySaveDraft, fromBskyDraft, toBskyDraft } from '@/api/bsky/drafts';
import type { Post } from '@/model/post';
import type { SavedDraft } from '@/utils/drafts';

const QUOTE = 'at://did:plc:bob/app.bsky.feed.post/3kq';
const quoted = { protocol: 'bsky', id: 'did:plc:bob@3kq', uri: QUOTE, cid: 'bafyq' } as Post;

const saved = (extra: Partial<SavedDraft> = {}): SavedDraft => ({
  id: 'auto',
  updatedAt: 0,
  segments: [{ text: 'first', media: [] }, { text: 'second', media: [] }],
  warning: '',
  showWarning: false,
  ...extra,
});

const view = (draft: AppBskyDraftDefs.Draft): AppBskyDraftDefs.DraftView => ({
  id: '3abc',
  draft,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-02T10:00:00.000Z',
});

describe('Bluesky server drafts', () => {
  it('stores a thread with its quote, language and reply and quote settings', () => {
    expect(toBskyDraft(saved({ quote: quoted.id, language: 'fr' }), quoted, { replies: 'followers', quotes: false })).toEqual({
      posts: [{ text: 'first', embedRecords: [{ record: { uri: QUOTE, cid: 'bafyq' } }] }, { text: 'second' }],
      langs: ['fr'],
      threadgateAllow: [{ $type: 'app.bsky.feed.threadgate#followerRule' }],
      postgateEmbeddingRules: [{ $type: 'app.bsky.feed.postgate#disableRule' }],
    });
  });

  it('keeps on this device what the lexicon cannot hold', () => {
    const image = { uri: 'file:///a.jpg', description: '' };
    expect(toBskyDraft(saved({ replyTo: 'x' }), undefined, OPEN_INTERACTIONS)).toBeNull();
    expect(toBskyDraft(saved({ segments: [{ text: 'pic', media: [image] }] }), undefined, OPEN_INTERACTIONS)).toBeNull();
    expect(toBskyDraft(saved({ chain: { inReplyToId: '1' } }), undefined, OPEN_INTERACTIONS)).toBeNull();
    expect(toBskyDraft(saved({ segments: [{ text: 'a'.repeat(1001), media: [] }] }), undefined, OPEN_INTERACTIONS)).toBeNull();
  });

  it('round-trips a draft it stored', () => {
    const body = toBskyDraft(saved({ quote: quoted.id, language: 'fr' }), quoted, { replies: 'nobody', quotes: true })!;
    expect(fromBskyDraft(view(body))).toEqual({
      loadable: true,
      draft: {
        id: '3abc',
        serverId: '3abc',
        updatedAt: Date.parse('2026-12-02T10:00:00.000Z'),
        segments: [{ text: 'first', media: [] }, { text: 'second', media: [] }],
        warning: '',
        showWarning: false,
        language: 'fr',
        quote: quoted.id,
        interactions: { replies: 'nobody', quotes: true },
      },
    });
  });

  it('opens a draft with a link card for a link in its text', () => {
    const text = 'see https://example.com';
    expect(fromBskyDraft(view({ posts: [{ text, embedExternals: [{ uri: 'https://example.com' }] }] })).loadable).toBe(true);
  });

  it('does not open a draft whose images, labels or reply rules would be lost', () => {
    const localRef = { path: 'drafts/a.jpg' };
    const drafts: AppBskyDraftDefs.Draft[] = [
      { posts: [{ text: 'a', embedImages: [{ localRef }] }] },
      { posts: [{ text: 'a', labels: { $type: 'com.atproto.label.defs#selfLabels', values: [{ val: 'porn' }] } }] },
      { posts: [{ text: 'a', embedExternals: [{ uri: 'https://media.tenor.com/x.gif' }] }] },
      { posts: [{ text: 'a' }], threadgateAllow: [{ $type: 'app.bsky.feed.threadgate#listRule', list: 'at://did:plc:me/app.bsky.graph.list/l' }] },
      {
        posts: [{ text: 'a' }],
        threadgateAllow: [{ $type: 'app.bsky.feed.threadgate#followerRule' }, { $type: 'app.bsky.feed.threadgate#mentionRule' }],
      },
    ];
    expect(drafts.map((d) => fromBskyDraft(view(d)).loadable)).toEqual([false, false, false, false, false]);
  });
});

describe('saving a Bluesky server draft', () => {
  // updateDraft succeeds on an id the server does not hold, and changes nothing.
  const fakeAgent = (ids: string[]) => {
    const stored = new Set(ids);
    let next = 0;
    const draft = {
      createDraft: jest.fn(async () => {
        const id = `tid${++next}`;
        stored.add(id);
        return { data: { id } };
      }),
      updateDraft: jest.fn(async () => ({})),
      deleteDraft: jest.fn(async ({ id }: { id: string }) => void stored.delete(id)),
      getDrafts: jest.fn(async () => ({ data: { drafts: [...stored].map((id) => ({ id })) } })),
    };
    return { stored, draft, agent: { app: { bsky: { draft } } } as unknown as Agent };
  };

  it('writes nothing for a draft the server cannot hold', async () => {
    const { draft, agent } = fakeAgent(['old']);
    expect(await bskySaveDraft(agent, saved({ replyTo: 'x' }), undefined, OPEN_INTERACTIONS, 'old')).toBeNull();
    expect(draft.createDraft).not.toHaveBeenCalled();
    expect(draft.updateDraft).not.toHaveBeenCalled();
  });

  it('creates a draft without an id', async () => {
    const { stored, agent } = fakeAgent([]);
    expect((await bskySaveDraft(agent, saved(), undefined, OPEN_INTERACTIONS, undefined))?.draft.serverId).toBe('tid1');
    expect([...stored]).toEqual(['tid1']);
  });

  it('updates a draft the server still holds, keeping its id', async () => {
    const { stored, draft, agent } = fakeAgent(['old']);
    expect((await bskySaveDraft(agent, saved(), undefined, OPEN_INTERACTIONS, 'old'))?.draft.serverId).toBe('old');
    expect([...stored]).toEqual(['old']);
    expect(draft.createDraft).not.toHaveBeenCalled();
    expect(draft.updateDraft).toHaveBeenCalledWith({
      draft: { id: 'old', draft: expect.objectContaining({ posts: [{ text: 'first' }, { text: 'second' }] }) },
    });
  });

  it('keeps a draft deleted in another app', async () => {
    const { stored, draft, agent } = fakeAgent([]);
    const result = await bskySaveDraft(agent, saved(), undefined, OPEN_INTERACTIONS, 'gone');
    expect(stored.has(result!.draft.serverId!)).toBe(true);
    expect(draft.updateDraft).not.toHaveBeenCalled();
  });
});
