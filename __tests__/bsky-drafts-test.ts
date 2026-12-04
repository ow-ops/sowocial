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
  const createDraft = jest.fn(async () => ({ data: { id: 'new' } }));
  const updateDraft = jest.fn(async () => ({}));
  const agent = { app: { bsky: { draft: { createDraft, updateDraft } } } } as unknown as Agent;
  beforeEach(() => jest.clearAllMocks());

  it('writes nothing for a draft the server cannot hold', async () => {
    expect(await bskySaveDraft(agent, saved({ replyTo: 'x' }), undefined, OPEN_INTERACTIONS, 'old')).toBeNull();
    expect(createDraft).not.toHaveBeenCalled();
    expect(updateDraft).not.toHaveBeenCalled();
  });

  it('creates a draft without an id and updates one with an id', async () => {
    expect((await bskySaveDraft(agent, saved(), undefined, OPEN_INTERACTIONS, undefined))?.draft.serverId).toBe('new');
    expect(updateDraft).not.toHaveBeenCalled();
    expect((await bskySaveDraft(agent, saved(), undefined, OPEN_INTERACTIONS, 'old'))?.draft.serverId).toBe('old');
    expect(createDraft).toHaveBeenCalledTimes(1);
    expect(updateDraft).toHaveBeenCalledWith({ draft: { id: 'old', draft: expect.objectContaining({ posts: [{ text: 'first' }, { text: 'second' }] }) } });
  });
});
