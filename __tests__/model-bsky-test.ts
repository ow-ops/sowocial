import type { AppBskyActorDefs, AppBskyFeedDefs } from '@atproto/api';

import { germLink, postId, postUri, toAuthor, toPage, toPost, toRelationship, toSegments, toThread } from '@/model/adapters/bsky';
import { contentToText } from '@/model/content';
import { isLive, maySubscribe } from '@/model/post';

import fixtures from './fixtures/bsky.json';

const view = (name: keyof typeof fixtures.posts) => fixtures.posts[name] as unknown as AppBskyFeedDefs.PostView;
const feed = fixtures.timeline.feed as unknown as AppBskyFeedDefs.FeedViewPost[];

describe('bsky ids', () => {
  it('turns an at:// URI into a route-safe id and back', () => {
    const uri = 'at://did:plc:alice111/app.bsky.feed.post/3krich';
    expect(postId(uri)).toBe('did:plc:alice111@3krich');
    expect(postUri('did:plc:alice111@3krich')).toBe(uri);
  });
});

describe('profile links', () => {
  const detailed = (extra: Partial<AppBskyActorDefs.ProfileViewDetailed>) => toAuthor({ did: 'did:plc:a', handle: 'a.test', ...extra });

  it('shows links as profile fields, named by title or domain', () => {
    const author = detailed({
      website: 'https://old.test',
      links: [
        { uri: 'at://did:plc:a/app.bsky.actor.link/1', cid: 'c1', url: 'https://example.com/me/', title: 'Blog' },
        { uri: 'at://did:plc:a/app.bsky.actor.link/2', cid: 'c2', url: 'https://shop.test/a' },
      ],
    });
    expect(author.fields).toEqual([
      { name: 'Blog', value: { kind: 'segments', segments: [{ type: 'link', text: 'example.com/me', url: 'https://example.com/me/' }] } },
      { name: 'shop.test', value: { kind: 'segments', segments: [{ type: 'link', text: 'shop.test/a', url: 'https://shop.test/a' }] } },
    ]);
  });

  it('falls back to the deprecated website only without links', () => {
    expect(detailed({ website: 'https://old.test' }).fields?.map((f) => f.name)).toEqual(['old.test']);
    expect(detailed({}).fields).toBeUndefined();
  });
});

describe('germ', () => {
  const withGerm = (showButtonTo: string, messageMeUrl = 'https://landing.ger.mx/') =>
    toAuthor({ did: 'did:plc:a', handle: 'a.test', associated: { germ: { showButtonTo, messageMeUrl } } }).germ;

  it('offers Germ to everyone or to followed accounts only', () => {
    expect(withGerm('everyone')).toEqual({ url: 'https://landing.ger.mx/', followedOnly: false });
    expect(withGerm('usersIFollow')).toEqual({ url: 'https://landing.ger.mx/', followedOnly: true });
  });

  it('offers nothing for no one, an unknown policy or a link that is not on the web', () => {
    expect(withGerm('none')).toBeUndefined();
    expect(withGerm('somebody')).toBeUndefined();
    expect(withGerm('everyone', 'javascript:alert(1)')).toBeUndefined();
    expect(toAuthor({ did: 'did:plc:a', handle: 'a.test' }).germ).toBeUndefined();
  });

  it('links the platform and both accounts', () => {
    expect(germLink('https://landing.ger.mx/', 'did:plc:a', 'did:plc:me', 'ios')).toBe('https://landing.ger.mx/iOS#did:plc:a+did:plc:me');
    expect(germLink('https://landing.ger.mx/chat', 'did:plc:a', 'did:plc:me', 'android')).toBe('https://landing.ger.mx/chat/android#did:plc:a+did:plc:me');
    expect(germLink('https://landing.ger.mx', 'did:plc:a', 'did:plc:me', 'web')).toBe('https://landing.ger.mx/web#did:plc:a+did:plc:me');
  });
});

describe('live status', () => {
  const status = (extra: Partial<AppBskyActorDefs.StatusView>): AppBskyActorDefs.StatusView => ({
    uri: 'at://did:plc:a/app.bsky.actor.status/self',
    cid: 'c',
    record: {},
    status: 'app.bsky.actor.status#live',
    embed: { $type: 'app.bsky.embed.external#view', external: { uri: 'https://stream.test/a', title: '', description: '' } },
    expiresAt: '2026-12-04T12:00:00Z',
    ...extra,
  });
  const author = (extra: Partial<AppBskyActorDefs.StatusView>) => toAuthor({ did: 'did:plc:a', handle: 'a.test', status: status(extra) });

  it('keeps the stream link until the status expires', () => {
    const live = author({});
    expect(live.live).toEqual({ url: 'https://stream.test/a', expiresAt: '2026-12-04T12:00:00Z' });
    expect(isLive(live, Date.parse('2026-12-04T11:59:00Z'))).toBe(true);
    expect(isLive(live, Date.parse('2026-12-04T12:01:00Z'))).toBe(false);
  });

  it('drops inactive, disabled and other statuses, and links that are not web pages', () => {
    expect(author({ isActive: false }).live).toBeUndefined();
    expect(author({ isDisabled: true }).live).toBeUndefined();
    expect(author({ status: 'app.example.status#away' }).live).toBeUndefined();
    expect(author({ embed: { $type: 'app.bsky.embed.external#view', external: { uri: 'javascript:alert(1)', title: '', description: '' } } }).live?.url).toBeUndefined();
    expect(isLive(toAuthor({ did: 'did:plc:a', handle: 'a.test' }))).toBe(false);
  });
});

describe('toSegments', () => {
  const post = toPost(view('rich'));
  const segments = post.content.kind === 'segments' ? post.content.segments : [];

  it('keeps facet offsets aligned after multi-byte text', () => {
    expect(segments).toEqual([
      { type: 'text', text: '👋 café 日本 ' },
      { type: 'link', text: 'https://example.com/a-very-long-path/that-gets-trimmed', url: 'https://example.com/a-very-long-path/that-gets-trimmed' },
      { type: 'text', text: ' ' },
      { type: 'tag', text: '#atproto', name: 'atproto' },
      { type: 'text', text: ' cc ' },
      { type: 'mention', text: '@bob.example.com', id: 'did:plc:bob22222' },
      { type: 'break' },
      { type: 'text', text: 'bye' },
    ]);
  });

  it('flattens to plain text', () => {
    expect(contentToText(post.content)).toBe(
      '👋 café 日本 https://example.com/a-very-long-path/that-gets-trimmed #atproto cc @bob.example.com bye',
    );
  });

  it('keeps the $ of a cashtag in the tag name', () => {
    const facets = [{ index: { byteStart: 4, byteEnd: 9 }, features: [{ $type: 'app.bsky.richtext.facet#tag', tag: '$TSLA' }] }];
    expect(toSegments('buy $TSLA', facets)).toEqual([
      { type: 'text', text: 'buy ' },
      { type: 'tag', text: '$TSLA', name: '$TSLA' },
    ]);
  });

  it('handles text without facets', () => {
    expect(toSegments('a\n\nb')).toEqual([
      { type: 'text', text: 'a' },
      { type: 'break' },
      { type: 'break' },
      { type: 'text', text: 'b' },
    ]);
  });
});

describe('toPost', () => {
  it('maps a plain post with viewer state, counts and cid', () => {
    const post = toPost(view('rich'));
    expect(post).toMatchObject({
      protocol: 'bsky',
      uid: 'bsky:at://did:plc:alice111/app.bsky.feed.post/3krich',
      id: 'did:plc:alice111@3krich',
      cid: 'bafyrich',
      uri: 'at://did:plc:alice111/app.bsky.feed.post/3krich',
      createdAt: '2024-06-01T12:00:00.000Z',
      counts: { replies: 2, reposts: 3, likes: 10 },
      viewer: { liked: true, reposted: false, likeUri: 'at://did:plc:me/app.bsky.feed.like/3klike' },
      language: 'en',
      url: 'https://bsky.app/profile/alice.bsky.social/post/3krich',
      author: { protocol: 'bsky', id: 'did:plc:alice111', handle: 'alice.bsky.social', displayName: 'Alice' },
      capabilities: { bookmark: true, edit: false, poll: false, visibility: false, pin: true, muteThread: false, reblog: true, redraft: false, autoReveal: false, embeddedCard: true },
    });
    expect(post.tags).toEqual([{ name: 'atproto', url: 'https://bsky.app/hashtag/atproto' }]);
    expect(post.mentions).toEqual([{ id: 'did:plc:bob22222', handle: 'did:plc:bob22222', url: 'https://bsky.app/profile/did:plc:bob22222' }]);
  });

  it('maps images with alt text and aspect, and flags sensitive labels', () => {
    const post = toPost(view('images'));
    expect(post.sensitive).toBe(true);
    expect(post.media).toEqual([
      expect.objectContaining({ kind: 'image', alt: 'A red bicycle', aspect: 4 / 3, previewUrl: expect.stringContaining('feed_thumbnail'), url: expect.stringContaining('feed_fullsize') }),
      expect.objectContaining({ kind: 'image', alt: undefined, aspect: undefined }),
    ]);
    expect(new Set(post.media.map((m) => m.id)).size).toBe(2);
  });

  it('maps an external embed to a card', () => {
    expect(toPost(view('external')).card).toEqual({
      url: 'https://news.example.org/story',
      title: 'A story',
      description: 'Something happened',
      image: 'https://cdn.bsky.app/img/feed_thumbnail/plain/did:plc:carol333/t@jpeg',
      provider: 'news.example.org',
    });
  });

  it('leaves the card provider out when the external link is not a valid URL', () => {
    const post = view('external');
    const embed = { ...post.embed, external: { ...(post.embed as { external: object }).external, uri: 'not a url' } };
    expect(toPost({ ...post, embed } as AppBskyFeedDefs.PostView).card).toMatchObject({ url: 'not a url', provider: undefined });
  });

  it('is quotable unless the author disabled embedding', () => {
    const post = view('quote');
    expect(toPost(post).viewer.quotable).toBe(true);
    expect(toPost({ ...post, viewer: { embeddingDisabled: true } }).viewer.quotable).toBe(false);
  });

  it('maps a quoted record, with its own media', () => {
    const post = toPost(view('quote'));
    expect(post.media).toEqual([]);
    expect(post.quote).toMatchObject({
      id: 'did:plc:alice111@3krich',
      author: { handle: 'alice.bsky.social' },
      counts: { reposts: 1, likes: 2 },
    });
    expect(contentToText(post.quote!.content)).toBe('original take');
    expect(post.quote!.media[0]).toMatchObject({ alt: 'quoted pic' });
  });

  it('maps record with media to a quote plus a video', () => {
    const post = toPost(view('recordWithMedia'));
    expect(post.quote?.id).toBe('did:plc:alice111@3krich');
    expect(post.media).toEqual([
      expect.objectContaining({ kind: 'video', url: expect.stringContaining('playlist.m3u8'), alt: 'A cat', aspect: 16 / 9 }),
    ]);
  });

  it('drops a quote the viewer cannot see', () => {
    expect(toPost(view('blockedQuote')).quote).toBeUndefined();
  });

  it('reads the reply parent from the record', () => {
    expect(toPost(view('reply')).replyTo).toEqual({
      id: 'did:plc:alice111@3krich',
      authorId: 'did:plc:alice111',
      handle: undefined,
    });
  });

  it('survives a record that is not a post', () => {
    const post = toPost({ ...view('rich'), record: { $type: 'app.bsky.feed.generator' } });
    expect(post.content).toEqual({ kind: 'segments', segments: [] });
  });
});

describe('toPage', () => {
  const page = toPage(feed, fixtures.timeline.cursor);

  it('turns a repost reason into repostedBy with its own key and sort time', () => {
    const reposted = page.items[1];
    expect(reposted.repostedBy).toMatchObject({ handle: 'carol.bsky.social', id: 'did:plc:carol333' });
    expect(reposted.key).toBe('bsky:at://did:plc:bob22222/app.bsky.feed.post/3kimg:did:plc:carol333');
    expect(reposted.uid).toBe('bsky:at://did:plc:bob22222/app.bsky.feed.post/3kimg');
    expect(reposted.sortAt).toBe('2024-06-01T18:00:00.000Z');
    expect(reposted.createdAt).toBe('2024-06-01T12:00:00.000Z');
  });

  it('adds the reply parent handle from the feed item', () => {
    expect(page.items[2].replyTo).toMatchObject({ id: 'did:plc:alice111@3krich', handle: 'alice.bsky.social' });
  });

  it('carries the response cursor on the page and leaves each post its own', () => {
    expect(page.next).toBe('1717250000000::bafynext');
    expect(page.items.every((p) => p.cursor === p.uid)).toBe(true);
  });

  it('ends pagination when the response has no cursor', () => {
    expect(toPage(feed).next).toBeUndefined();
  });

  it('ends pagination on an empty page', () => {
    expect(toPage([], 'next').next).toBeUndefined();
  });
});

describe('toAuthor', () => {
  const author = toAuthor(fixtures.profile as unknown as AppBskyActorDefs.ProfileViewDetailed);

  it('maps counts and images', () => {
    expect(author).toMatchObject({
      uid: 'bsky:did:plc:alice111',
      id: 'did:plc:alice111',
      handle: 'alice.bsky.social',
      header: expect.stringContaining('banner'),
      counts: { posts: 900, following: 80, followers: 120 },
      url: 'https://bsky.app/profile/alice.bsky.social',
    });
  });

  it('has no fields or roles and maps createdAt when present', () => {
    expect(author.fields).toBeUndefined();
    expect(author.roles).toBeUndefined();
    expect(author.createdAt).toBeUndefined();
    const dated = toAuthor({ ...fixtures.profile, createdAt: '2023-05-01T10:00:00.000Z' } as unknown as AppBskyActorDefs.ProfileViewDetailed);
    expect(dated.createdAt).toBe('2023-05-01T10:00:00.000Z');
  });

  it('detects links and tags in the bio, after an emoji', () => {
    const note = author.note?.kind === 'segments' ? author.note.segments : [];
    expect(note).toContainEqual({ type: 'link', text: 'https://example.com', url: 'https://example.com' });
    expect(note).toContainEqual({ type: 'tag', text: '#fun', name: 'fun' });
    expect(note).toContainEqual({ type: 'break' });
  });

  it('has no counts for a basic profile', () => {
    expect(toAuthor(fixtures.posts.rich.author as AppBskyActorDefs.ProfileViewBasic).counts).toBeUndefined();
  });
});

describe('toThread', () => {
  const { post, ancestors, descendants } = toThread(fixtures.thread.thread as unknown as AppBskyFeedDefs.ThreadViewPost);

  it('walks parents root first and stops at an unavailable post', () => {
    expect(post.id).toBe('did:plc:bob22222@3kmid');
    expect(ancestors.map((p) => p.id)).toEqual(['did:plc:alice111@3krich']);
  });

  it('flattens replies depth first and skips blocked posts', () => {
    expect(descendants.map((p) => p.id)).toEqual([
      'did:plc:carol333@3kext',
      'did:plc:bob22222@3knested',
      'did:plc:bob22222@3kquote',
    ]);
  });
});

describe('activity subscriptions', () => {
  const relationship = (viewer: AppBskyActorDefs.ViewerState, allowSubscriptions?: string) =>
    toRelationship(viewer, allowSubscriptions ? { activitySubscription: { allowSubscriptions } } : undefined);

  it('reads the subscription from the viewer state', () => {
    const r = relationship({ activitySubscription: { post: true, reply: false } }, 'mutuals');
    expect([r.notifying, r.notifyingReplies, r.allowSubscriptions]).toEqual([true, false, 'mutuals']);
  });

  it('lets followers subscribe when the account declares nothing', () => {
    expect(maySubscribe(relationship({ following: 'at://follow' }))).toBe(true);
    expect(maySubscribe(relationship({}))).toBe(false);
  });

  it('follows the declared policy', () => {
    expect(maySubscribe(relationship({ following: 'at://follow' }, 'mutuals'))).toBe(false);
    expect(maySubscribe(relationship({ following: 'at://follow', followedBy: 'at://back' }, 'mutuals'))).toBe(true);
    expect(maySubscribe(relationship({ following: 'at://follow', followedBy: 'at://back' }, 'none'))).toBe(false);
  });

  it('lets nobody subscribe under a policy it does not know', () => {
    expect(relationship({ following: 'at://follow' }, 'everyone').allowSubscriptions).toBe('none');
  });
});
