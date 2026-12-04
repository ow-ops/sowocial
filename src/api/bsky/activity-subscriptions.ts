import type { Agent } from '@atproto/api';

import { useAccountScope } from '@/auth/session';
import { toAuthor } from '@/model/adapters/bsky';

import { useCapabilities } from '../backend';
import { getAgent } from '../clients';
import { keys } from '../keys';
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
