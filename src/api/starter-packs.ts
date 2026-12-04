import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAccountScope } from '@/auth/session';
import type { StarterPack } from '@/model/starter-pack';

import { useServerFeature } from './ap/server';
import { useBackend, useCapabilities } from './backend';
import type { StarterPackInput } from './backend/types';
import { keys } from './keys';
import { handlesError } from './mutation-meta';

export function useHasStarterPacks() {
  const { protocol } = useCapabilities();
  const collections = useServerFeature('collections');
  return protocol === 'bsky' || !!collections;
}

export function useStarterPack(id: string) {
  const backend = useBackend();
  const account = useAccountScope();
  return useQuery({ queryKey: keys.starterPack(account, id), queryFn: () => backend.starterPack(id) });
}

export function useActorStarterPacks(actor: string) {
  const backend = useBackend();
  const account = useAccountScope();
  return useQuery({
    queryKey: keys.actorStarterPacks(account, actor),
    queryFn: () => backend.actorStarterPacks(actor),
    enabled: useHasStarterPacks(),
  });
}

export function useCreateStarterPack() {
  const backend = useBackend();
  const account = useAccountScope();
  const queryClient = useQueryClient();
  return useMutation({
    meta: handlesError,
    mutationFn: (input: StarterPackInput) => backend.createStarterPack(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.starterPacks(account) }),
  });
}

export function useDeleteStarterPack() {
  const backend = useBackend();
  const account = useAccountScope();
  const queryClient = useQueryClient();
  return useMutation({
    meta: handlesError,
    mutationFn: (pack: StarterPack) => backend.deleteStarterPack(pack),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.starterPacks(account) }),
  });
}

export function useFollowStarterPack(pack: StarterPack) {
  const backend = useBackend();
  const account = useAccountScope();
  const queryClient = useQueryClient();
  return useMutation({
    meta: handlesError,
    mutationFn: (onProgress: (done: number, total: number) => void) => backend.followStarterPack(pack, onProgress),
    // Bluesky members carry whether you follow them; elsewhere that is each account's relationship.
    onSettled: () =>
      pack.list
        ? queryClient.invalidateQueries({ queryKey: keys.listMembers(account, pack.list) })
        : Promise.all((pack.members ?? []).map((m) => queryClient.invalidateQueries({ queryKey: keys.relationship(account, m.account.id) }))),
  });
}

export function useFeaturingStarterPacks(actor: string) {
  const backend = useBackend();
  const account = useAccountScope();
  const { revocable } = useCapabilities().starterPacks;
  const available = useHasStarterPacks();
  return useQuery({
    queryKey: keys.featuringStarterPacks(account, actor),
    queryFn: () => backend.featuringStarterPacks(actor),
    enabled: revocable && available,
  });
}

export function useUpdateStarterPack(id: string) {
  const backend = useBackend();
  const account = useAccountScope();
  const queryClient = useQueryClient();
  return useMutation({
    meta: handlesError,
    mutationFn: (input: StarterPackInput) => backend.updateStarterPack(id, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.starterPacks(account) }),
  });
}

export function useStarterPackMembership(pack: StarterPack) {
  const backend = useBackend();
  const account = useAccountScope();
  const queryClient = useQueryClient();
  return useMutation({
    meta: handlesError,
    mutationFn: ({ accountId, member }: { accountId: string; member: boolean }) => backend.setStarterPackMember(pack, accountId, member),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.starterPack(account, pack.id) }),
  });
}

export function useRevokeStarterPack() {
  const backend = useBackend();
  const account = useAccountScope();
  const queryClient = useQueryClient();
  return useMutation({
    meta: handlesError,
    mutationFn: (pack: StarterPack) => backend.revokeStarterPack(pack),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.starterPacks(account) }),
  });
}
