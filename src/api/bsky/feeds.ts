import type { Agent } from '@atproto/api';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAccountScope } from '@/auth/session';
import { t } from '@/i18n';
import type { Post } from '@/model/post';
import { showToast } from '@/utils/toast';
import { bskySavedFeeds, bskySendFeedFeedback, bskyUpdateSavedFeed, type FeedFeedback, type FeedFeedbackInput, type SavedFeedAction } from './feed-data';
import { bskyPreferencesQuery } from './moderation';
import { getAgent } from '../clients';
import { keys } from '../keys';
import { byPage, selectItems } from '../pagination';
import { handlesError } from '../mutation-meta';

const FEED_DISCOVERY_COUNT = 25;

export function useSavedFeeds() {
  const queryClient = useQueryClient();
  const account = useAccountScope();
  return useQuery({
    queryKey: keys.bskyFeeds(account),
    queryFn: async () => {
      const preferences = await queryClient.fetchQuery(bskyPreferencesQuery(account));
      return bskySavedFeeds(getAgent(account), preferences.savedFeeds);
    },
  });
}

export function useFeedTimeline(uri: string) {
  const account = useAccountScope();
  return useInfiniteQuery({
    queryKey: keys.feedTimeline(account, uri),
    queryFn: async ({ pageParam }) => (await import('./feed-page')).bskyFeedPage(getAgent(account), uri, pageParam),
    ...byPage,
    select: selectItems,
  });
}

export function useFeedGenerator(uri: string, enabled = true) {
  const account = useAccountScope();
  return useQuery({
    queryKey: keys.bskyFeed(account, uri),
    queryFn: async () => (await getAgent(account).app.bsky.feed.getFeedGenerator({ feed: uri })).data,
    enabled,
  });
}

// "More like this" and "less like this", for a post from a custom feed that asks for them.
export function useFeedFeedback(post: Post) {
  const item = post.protocol === 'bsky' ? post.feedItem : undefined;
  const account = useAccountScope();
  const generator = useFeedGenerator(item?.feed ?? '', !!item).data?.view;
  const send = useMutation({
    meta: handlesError,
    mutationFn: (input: FeedFeedbackInput) => bskySendFeedFeedback(getAgent(account), input),
    onSuccess: () => showToast(t('status.menu.feedbackSent')),
  });
  if (post.protocol !== 'bsky' || !item || !generator?.acceptsInteractions) return null;
  return (event: FeedFeedback, options?: Parameters<typeof send.mutate>[1]) =>
    send.mutate({ generator: generator.did, uri: post.uri, item, event }, options);
}

export function useSuggestedFeeds() {
  const account = useAccountScope();
  return useQuery({
    queryKey: keys.bskySuggestedFeeds(account),
    queryFn: async () => (await getAgent(account).app.bsky.feed.getSuggestedFeeds({ limit: FEED_DISCOVERY_COUNT })).data.feeds,
  });
}

export function useFeedSearch(query: string) {
  const account = useAccountScope();
  return useQuery({
    queryKey: keys.bskyFeedSearch(account, query),
    queryFn: async () =>
      (await getAgent(account).app.bsky.unspecced.getPopularFeedGenerators({ query, limit: FEED_DISCOVERY_COUNT })).data.feeds,
    enabled: query.length > 0,
  });
}

export function useIsSavedFeed(uri: string) {
  const { data } = useSavedFeeds();
  return data?.find((e) => e.saved.value === uri)?.saved;
}

export function useUpdateSavedFeed(uri: string) {
  const queryClient = useQueryClient();
  const account = useAccountScope();
  return useMutation({
    meta: handlesError,
    mutationFn: (action: SavedFeedAction) => bskyUpdateSavedFeed(getAgent(account), uri, action),
    onSuccess: (savedFeeds) => {
      queryClient.setQueryData(keys.bskyPreferences(account), (old: Awaited<ReturnType<Agent['getPreferences']>> | undefined) =>
        old && { ...old, savedFeeds },
      );
      return queryClient.invalidateQueries({ queryKey: keys.bskyFeeds(account) });
    },
  });
}
