import type { Agent, AppBskyNotificationDefs } from '@atproto/api';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAccountScope } from '@/auth/session';
import { toAuthor } from '@/model/adapters/bsky';
import type { Relationship } from '@/model/post';

import { useCapabilities } from '../backend';
import { getAgent } from '../clients';
import { keys } from '../keys';
import { handlesError } from '../mutation-meta';
import { usePagedList } from '../paged-list';
import { PAGE_SIZE } from '../pagination';

async function* subscriptionPages(agent: Agent) {
  let cursor: string | undefined;
  do {
    const { data } = await agent.app.bsky.notification.listActivitySubscriptions({ limit: PAGE_SIZE, cursor });
    cursor = data.cursor;
    yield data.subscriptions.map(toAuthor);
  } while (cursor);
}

export function useActivitySubscriptions() {
  const { activitySubscriptions } = useCapabilities();
  const account = useAccountScope();
  return usePagedList(
    keys.accountList(account, 'activity-subscriptions'),
    () => subscriptionPages(getAgent(account)),
    undefined,
    activitySubscriptions,
  );
}

export function useActivitySubscription(did: string) {
  const scope = useAccountScope();
  const queryClient = useQueryClient();
  const key = keys.relationship(scope, did);
  return useMutation({
    meta: handlesError,
    mutationFn: ({ post, reply }: AppBskyNotificationDefs.ActivitySubscription) =>
      getAgent(scope).app.bsky.notification.putActivitySubscription({ subject: did, activitySubscription: { post, reply } }),
    onMutate: async ({ post, reply }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<Relationship>(key);
      if (previous) queryClient.setQueryData<Relationship>(key, { ...previous, notifying: post, notifyingReplies: reply });
      return { previous };
    },
    onError: (_error, _subscription, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.accountList(scope, 'activity-subscriptions') }),
  });
}
