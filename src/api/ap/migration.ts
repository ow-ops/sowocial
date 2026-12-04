import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { mastodon } from 'masto';

import { useAccountScope } from '@/auth/session';
import { t } from '@/i18n';
import { showToast } from '@/utils/toast';

import { getMasto, type Masto } from '../clients';
import { keys } from '../keys';
import { handlesError, toastFailure } from '../mutation-meta';

// GoToSocial reports aliases in `source`, and leaves them out when there are none.
type AliasedAccount = mastodon.v1.CredentialAccount & { source: { alsoKnownAsUris?: string[] } };

// masto does not type these GoToSocial endpoints; its client turns the call into POST /api/v1/accounts/<name>
// and sends the params as JSON with snake_case keys.
type MigrationClient = {
  accounts: {
    alias(params: { alsoKnownAsUris: string[] }): Promise<AliasedAccount>;
    move(params: { password: string; movedToUri: string }): Promise<unknown>;
  };
};

const client = (masto: Masto) => masto.v1 as unknown as MigrationClient;

// The server replaces the whole list; an empty one clears it. It returns the list it kept, without this account.
export const setAliases = async (masto: Masto, uris: string[]) =>
  (await client(masto).accounts.alias({ alsoKnownAsUris: uris })).source.alsoKnownAsUris ?? [];

export const moveAccount = async (masto: Masto, target: string, password: string) => {
  await client(masto).accounts.move({ password, movedToUri: target });
};

type WebFinger = { links?: { rel: string; type?: string; href?: string }[] };

export const actorUri = (jrd: WebFinger) =>
  jrd.links?.find((link) => link.rel === 'self' && link.type === 'application/activity+json')?.href;

// GoToSocial's account entity has no ActivityPub URI, so it comes from WebFinger.
export function useActorUri() {
  const account = useAccountScope();
  return useQuery({
    queryKey: keys.actorUri(account),
    queryFn: async () => {
      const { username, url } = await getMasto(account).v1.accounts.verifyCredentials();
      const { origin, host } = new URL(url);
      const res = await fetch(`${origin}/.well-known/webfinger?resource=${encodeURIComponent(`acct:${username}@${host}`)}`);
      if (!res.ok) throw new Error(`WebFinger ${res.status}`);
      return actorUri(await res.json()) ?? null;
    },
    staleTime: Infinity,
  });
}

export function useAliases() {
  const account = useAccountScope();
  return useQuery({
    queryKey: keys.accountAliases(account),
    queryFn: async () => ((await getMasto(account).v1.accounts.verifyCredentials()) as AliasedAccount).source.alsoKnownAsUris ?? [],
  });
}

export function useSetAliases() {
  const account = useAccountScope();
  const queryClient = useQueryClient();
  return useMutation({
    meta: handlesError,
    mutationFn: (uris: string[]) => setAliases(getMasto(account), uris),
    onSuccess: (uris) => queryClient.setQueryData(keys.accountAliases(account), uris),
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
