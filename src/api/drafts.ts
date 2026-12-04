import { useQuery, type QueryClient } from '@tanstack/react-query';

import { useAccountScope } from '@/auth/session';
import type { Post } from '@/model/post';
import type { SavedDraft } from '@/utils/drafts';

import { getBackend, useBackend, useCapabilities } from './backend';
import type { PostInteractions } from './backend/draft';
import type { ServerDraft } from './backend/types';
import { keys } from './keys';

export function useServerDrafts() {
  const { serverDrafts } = useCapabilities();
  const backend = useBackend();
  const account = useAccountScope();
  return useQuery({ queryKey: keys.serverDrafts(account), queryFn: () => backend.serverDrafts(), enabled: serverDrafts });
}

// The server's list can lag behind a write, so the cached list is changed in place rather than fetched again.
export async function saveServerDraft(
  queryClient: QueryClient,
  account: string,
  draft: SavedDraft,
  quoted: Post | undefined,
  interactions: PostInteractions,
  id: string | undefined,
) {
  const saved = await getBackend(account).saveServerDraft(draft, quoted, interactions, id);
  if (saved) {
    queryClient.setQueryData<ServerDraft[]>(
      keys.serverDrafts(account),
      (drafts) => drafts && [saved, ...drafts.filter((d) => d.draft.id !== saved.draft.id && d.draft.id !== id)],
    );
  }
  return saved;
}

export async function deleteServerDraft(queryClient: QueryClient, account: string, id: string) {
  await getBackend(account).deleteServerDraft(id);
  queryClient.setQueryData<ServerDraft[]>(keys.serverDrafts(account), (drafts) => drafts?.filter((d) => d.draft.id !== id));
}
