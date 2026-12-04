import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetch } from 'expo/fetch';

import { accountKey, useAccountScope, useAuthedSession } from '@/auth/session';
import type { ApSession } from '@/auth/types';
import { t } from '@/i18n';
import { VISIBILITIES, type Visibility } from '@/model/post';

import { fromInteractionPolicy, type InteractionPolicy, type PostInteractions } from '../backend/draft';
import { getMasto } from '../clients';
import { keys } from '../keys';
import { useServerFeatures } from './server';

export type DefaultPolicies = Record<Visibility, InteractionPolicy>;

// masto does not type this GoToSocial endpoint; its client turns the property chain into the path.
type PoliciesClient = { interactionPolicies: { defaults: { fetch(): Promise<DefaultPolicies> } } };

export const useInteractionPolicies = () => !!useServerFeatures((features) => features.interactionPolicies).data;

export function useDefaultPolicies<T = DefaultPolicies>(select?: (policies: DefaultPolicies) => T) {
  const account = useAccountScope();
  return useQuery({
    queryKey: keys.interactionPolicies(account),
    queryFn: () => (getMasto(account).v1 as unknown as PoliciesClient).interactionPolicies.defaults.fetch(),
    enabled: useInteractionPolicies(),
    select,
  });
}

const toInteractions = (policies: DefaultPolicies) =>
  Object.fromEntries(VISIBILITIES.map((v) => [v, fromInteractionPolicy(policies[v], v)])) as Record<Visibility, PostInteractions>;

export const useDefaultInteractions = () => useDefaultPolicies(toInteractions).data;

const apiRules = ({ automaticApproval, manualApproval }: InteractionPolicy['canReply']) => ({
  automatic_approval: automaticApproval,
  manual_approval: manualApproval,
});

const apiPolicy = (policy: InteractionPolicy) => ({
  can_reply: apiRules(policy.canReply),
  can_reblog: apiRules(policy.canReblog),
  can_favourite: apiRules(policy.canFavourite),
});

// masto has no PATCH for this endpoint. Every visibility is sent, since the server resets the ones left out.
export async function updateDefaultPolicies({ instance, token }: ApSession, policies: DefaultPolicies) {
  const res = await fetch(`${instance}/api/v1/interaction_policies/defaults`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(Object.fromEntries(VISIBILITIES.map((v) => [v, apiPolicy(policies[v])]))),
  });
  if (!res.ok) throw new Error(t('settings.interactions.saveFailed', { status: res.status }));
}

export function useUpdateDefaultPolicies() {
  const session = useAuthedSession();
  const account = accountKey(session);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (policies: DefaultPolicies) => {
      if (session.protocol !== 'ap') throw new Error(t('status.actions.unavailable'));
      await updateDefaultPolicies(session, policies);
    },
    // A refetch still running from an earlier save would bring back what this one replaces.
    onMutate: async (policies) => {
      await queryClient.cancelQueries({ queryKey: keys.interactionPolicies(account) });
      queryClient.setQueryData(keys.interactionPolicies(account), policies);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.interactionPolicies(account) }),
  });
}
