import { useQuery } from '@tanstack/react-query';
import type { mastodon } from 'masto';
import { useMemo } from 'react';

import { accountKey } from '@/auth/account-key';
import { useSession } from '@/auth/session';
import type { Post } from '@/model/post';

import { getMasto } from '../clients';
import { keys } from '../keys';
import { usePagedList } from '../paged-list';

// The followed tag that brought each post in, keyed by post key.
export function followedTagOf(posts: Post[], followedTags: string[], following: Set<string>, ownId: string | undefined) {
  const followed = new Map(followedTags.map((name) => [name.toLowerCase(), name]));
  const out = new Map<string, string>();
  for (const p of posts) {
    if (p.protocol !== 'ap' || p.repostedBy || p.author.id === ownId || following.has(p.author.id)) continue;
    const tag = p.tags?.map((t) => followed.get(t.name.toLowerCase())).find(Boolean);
    if (tag) out.set(p.key, tag);
  }
  return out;
}

// Home does not say why a post is there, so like Phanpy: a post with a followed tag, by someone the account
// does not follow, came in through the tag.
export function useFollowedTagPosts(posts: Post[]) {
  const account = posts.find((p) => p.protocol === 'ap')?.accountKey;
  const { sessions } = useSession();
  const ownId = sessions.find((s) => accountKey(s) === account)?.accountId;
  const enabled = !!account;
  const tagsQuery = usePagedList<mastodon.v1.Tag>(
    keys.followedTags(account ?? ''),
    () => getMasto(account!).v1.followedTags.list({ limit: 100 }),
    undefined,
    enabled,
  );
  const followedTags = useMemo(() => tagsQuery.data?.pages.flat().map((t) => t.name) ?? [], [tagsQuery.data]);

  const authors = useMemo(() => {
    const candidates = followedTagOf(posts, followedTags, new Set(), ownId);
    return [...new Set(posts.filter((p) => candidates.has(p.key)).map((p) => p.author.id))].sort();
  }, [posts, followedTags, ownId]);

  const following = useQuery({
    queryKey: keys.followingAmong(account ?? '', authors),
    queryFn: async () => {
      const relationships = await getMasto(account!).v1.accounts.relationships.fetch({ id: authors });
      return new Set(relationships.filter((r) => r.following).map((r) => r.id));
    },
    enabled: enabled && authors.length > 0,
  });

  return useMemo(
    () => (following.data ? followedTagOf(posts, followedTags, following.data, ownId) : new Map<string, string>()),
    [posts, followedTags, following.data, ownId],
  );
}
