import { useQuery } from '@tanstack/react-query';

import { useAccountScope } from '@/auth/session';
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
