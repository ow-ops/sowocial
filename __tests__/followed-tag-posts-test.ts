import { followedTagOf } from '@/api/ap/followed-tag-posts';
import type { Post } from '@/model/post';

jest.mock('@/auth/session', () => ({}));
jest.mock('@/api/clients', () => ({}));

type Spec = { key: string; author: string; tags: string[]; boost?: boolean; protocol?: 'ap' | 'bsky' };

const post = ({ key, author, tags, boost, protocol = 'ap' }: Spec) =>
  ({
    key,
    protocol,
    author: { id: author },
    tags: tags.map((name) => ({ name, url: '' })),
    repostedBy: boost ? { id: 'x' } : undefined,
  }) as unknown as Post;

const tagged = (posts: Spec[], following: string[] = [], ownId = 'me') =>
  Object.fromEntries(followedTagOf(posts.map(post), ['Rust', 'cats'], new Set(following), ownId));

it('marks a post with a followed tag by someone not followed', () => {
  expect(tagged([{ key: 'a', author: 'stranger', tags: ['rust'] }])).toEqual({ a: 'Rust' });
});

it('leaves posts by followed accounts alone', () => {
  expect(tagged([{ key: 'a', author: 'friend', tags: ['cats'] }], ['friend'])).toEqual({});
});

it('leaves boosts, own posts, Bluesky posts and untagged posts alone', () => {
  expect(
    tagged([
      { key: 'a', author: 'stranger', tags: ['cats'], boost: true },
      { key: 'b', author: 'me', tags: ['cats'] },
      { key: 'c', author: 'stranger', tags: ['cats'], protocol: 'bsky' },
      { key: 'd', author: 'stranger', tags: ['dogs'] },
    ]),
  ).toEqual({});
});
