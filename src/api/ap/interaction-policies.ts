import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAccountScope } from '@/auth/session';
import type { ApSession } from '@/auth/types';
import { VISIBILITIES, type InteractionPolicy, type Visibility } from '@/model/post';

import { fromInteractionPolicy, type PostInteractions } from '../backend/draft';
import { getApSession, getMasto } from '../clients';
import { keys } from '../keys';
import { handlesError, toastFailure } from '../mutation-meta';
import { gts, type DefaultPolicies } from './gts';
import { requestJson } from './request';
import { useServerFeature } from './server';

export function useDefaultPolicies<T = DefaultPolicies>(select?: (policies: DefaultPolicies) => T) {
  const account = useAccountScope();
  return useQuery({
    queryKey: keys.interactionPolicies(account),
    queryFn: () => gts(getMasto(account)).interactionPolicies.defaults.fetch(),
    enabled: !!useServerFeature('interactionPolicies'),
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
export const updateDefaultPolicies = ({ instance, token }: ApSession, policies: DefaultPolicies) =>
  requestJson<DefaultPolicies>(`${instance}/api/v1/interaction_policies/defaults`, {
    method: 'PATCH',
    token,
    body: Object.fromEntries(VISIBILITIES.map((v) => [v, apiPolicy(policies[v])])),
  });

export function useUpdateDefaultPolicies() {
  const account = useAccountScope();
  const queryClient = useQueryClient();
  return useMutation({
    meta: handlesError,
    mutationFn: (policies: DefaultPolicies) => updateDefaultPolicies(getApSession(account), policies),
    // A refetch still running from an earlier save would bring back what this one replaces.
    onMutate: async (policies) => {
      await queryClient.cancelQueries({ queryKey: keys.interactionPolicies(account) });
      const previous = queryClient.getQueryData<DefaultPolicies>(keys.interactionPolicies(account));
      queryClient.setQueryData(keys.interactionPolicies(account), policies);
      return { previous };
    },
    onError: (error, _policies, context) => {
      if (context?.previous) queryClient.setQueryData(keys.interactionPolicies(account), context.previous);
      toastFailure('settings.interactions.saveFailed', error);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.interactionPolicies(account) }),
  });
}
