import { ComAtprotoLabelDefs, type Agent, type AppBskyActorProfile } from '@atproto/api';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAccountScope } from '@/auth/session';
import { subscriptionAudience } from '@/model/adapters/bsky';
import type { SubscriptionAudience } from '@/model/post';

import { getAgent } from '../clients';
import { keys } from '../keys';
import { orMissing } from './profile-edit';

export type BskyPrivacy = { allowSubscriptions: SubscriptionAudience; hideFromRecommendations: boolean; hideFromLoggedOut: boolean };

const NO_UNAUTHENTICATED = '!no-unauthenticated';

const selfLabels = (profile?: AppBskyActorProfile.Record) =>
  ComAtprotoLabelDefs.isSelfLabels(profile?.labels) ? profile.labels.values : [];

// Other self-labels, such as bot, are kept.
export function withLoggedOutLabel(profile: AppBskyActorProfile.Record | undefined, hide: boolean) {
  const values = selfLabels(profile).filter((label) => label.val !== NO_UNAUTHENTICATED);
  if (hide) values.push({ val: NO_UNAUTHENTICATED });
  const next = { ...profile };
  if (values.length) next.labels = { $type: 'com.atproto.label.defs#selfLabels', values };
  else delete next.labels;
  return next;
}

// Read from the repo, where a missing record means the default.
export async function bskyPrivacy(agent: Agent): Promise<BskyPrivacy> {
  const repo = agent.assertDid;
  const [declaration, visibility, profile] = await Promise.all([
    orMissing(agent.app.bsky.notification.declaration.get({ repo, rkey: 'self' })),
    orMissing(agent.app.bsky.actor.contentVisibilityDeclaration.get({ repo, rkey: 'self' })),
    orMissing(agent.app.bsky.actor.profile.get({ repo, rkey: 'self' })),
  ]);
  return {
    allowSubscriptions: subscriptionAudience(declaration?.value.allowSubscriptions),
    hideFromRecommendations: visibility?.value.hideFromAlgorithmicRecommendations ?? false,
    hideFromLoggedOut: selfLabels(profile?.value).some((label) => label.val === NO_UNAUTHENTICATED),
  };
}

export async function bskySetPrivacy(agent: Agent, { allowSubscriptions, hideFromRecommendations, hideFromLoggedOut }: Partial<BskyPrivacy>) {
  const repo = agent.assertDid;
  if (allowSubscriptions) await agent.app.bsky.notification.declaration.put({ repo, rkey: 'self' }, { allowSubscriptions });
  if (hideFromRecommendations !== undefined) {
    await agent.app.bsky.actor.contentVisibilityDeclaration.put(
      { repo, rkey: 'self' },
      { hideFromAlgorithmicRecommendations: hideFromRecommendations },
    );
  }
  if (hideFromLoggedOut !== undefined) await agent.upsertProfile((existing) => withLoggedOutLabel(existing, hideFromLoggedOut));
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
