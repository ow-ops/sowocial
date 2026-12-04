import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAccountScope } from '@/auth/session';
import { t } from '@/i18n';
import { showToast } from '@/utils/toast';

import { credentialsQuery } from '../accounts';
import { getMasto, type Masto } from '../clients';
import { keys } from '../keys';
import { handlesError, toastFailure } from '../mutation-meta';
import { gts, type AliasedAccount } from './gts';
import { requestJson } from './request';

// The server replaces the whole list; an empty one clears it. It returns the list it kept, without this account.
export const setAliases = async (masto: Masto, uris: string[]) =>
  (await gts(masto).accounts.alias({ alsoKnownAsUris: uris })).source.alsoKnownAsUris ?? [];

export const moveAccount = async (masto: Masto, target: string, password: string) => {
  await gts(masto).accounts.move({ password, movedToUri: target });
};

type WebFinger = { links?: { rel: string; type?: string; href?: string }[] };

export const actorUri = (jrd: WebFinger) =>
  jrd.links?.find((link) => link.rel === 'self' && link.type === 'application/activity+json')?.href;

// GoToSocial's account entity has no ActivityPub URI, so it comes from WebFinger.
export function useActorUri() {
  const account = useAccountScope();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: keys.actorUri(account),
    queryFn: async () => {
      const { username, url } = await queryClient.ensureQueryData(credentialsQuery(account));
      const { origin, host } = new URL(url);
      const jrd = await requestJson<WebFinger>(`${origin}/.well-known/webfinger?resource=${encodeURIComponent(`acct:${username}@${host}`)}`);
      return actorUri(jrd) ?? null;
    },
    staleTime: Infinity,
  });
}

export const useAliases = () =>
  useQuery({ ...credentialsQuery(useAccountScope()), select: (credentials) => (credentials as AliasedAccount).source.alsoKnownAsUris ?? [] });

export function useSetAliases() {
  const account = useAccountScope();
  const queryClient = useQueryClient();
  return useMutation({
    meta: handlesError,
    mutationFn: (uris: string[]) => setAliases(getMasto(account), uris),
    onSuccess: (uris) =>
      queryClient.setQueryData<AliasedAccount>(keys.credentials(account), (old) => old && { ...old, source: { ...old.source, alsoKnownAsUris: uris } }),
    onError: (error) => toastFailure('settings.migration.aliasFailed', error),
  });
}

export function useMoveAccount() {
  const account = useAccountScope();
  return useMutation({
    meta: handlesError,
    // A paused mutation is persisted with its variables, which here hold the password, so this one fails offline instead.
    networkMode: 'always',
    mutationFn: ({ target, password }: { target: string; password: string }) => moveAccount(getMasto(account), target, password),
    onSuccess: () => showToast(t('settings.migration.moveStarted')),
    onError: (error) => toastFailure('settings.migration.moveFailed', error),
  });
}
