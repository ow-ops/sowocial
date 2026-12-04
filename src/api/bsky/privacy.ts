import type { Agent } from '@atproto/api';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAccountScope } from '@/auth/session';

import { getAgent } from '../clients';
import { keys } from '../keys';
import { orMissing } from './profile-edit';

export type BskyPrivacy = { allowSubscriptions: string };

// Read from the repo, where a missing record means the default.
export async function bskyPrivacy(agent: Agent): Promise<BskyPrivacy> {
  const repo = agent.assertDid;
  const declaration = await orMissing(agent.app.bsky.notification.declaration.get({ repo, rkey: 'self' }));
  return { allowSubscriptions: declaration?.value.allowSubscriptions ?? 'followers' };
}

export async function bskySetPrivacy(agent: Agent, { allowSubscriptions }: Partial<BskyPrivacy>) {
  const repo = agent.assertDid;
  if (allowSubscriptions) await agent.app.bsky.notification.declaration.put({ repo, rkey: 'self' }, { allowSubscriptions });
}

export function useBskyPrivacy() {
  const account = useAccountScope();
  return useQuery({ queryKey: keys.bskyPrivacy(account), queryFn: () => bskyPrivacy(getAgent(account)) });
}

export function useSetBskyPrivacy() {
  const account = useAccountScope();
  const queryClient = useQueryClient();
  const key = keys.bskyPrivacy(account);
  return useMutation({
    mutationFn: (change: Partial<BskyPrivacy>) => bskySetPrivacy(getAgent(account), change),
    onMutate: async (change) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<BskyPrivacy>(key);
      if (previous) queryClient.setQueryData<BskyPrivacy>(key, { ...previous, ...change });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}
