import { useQuery } from '@tanstack/react-query';

import { useAccountScope } from '@/auth/session';

import { useCapabilities } from '../backend';
import { getMasto } from '../clients';
import { keys } from '../keys';

import { featuresOf, loadServer, type ServerFeatures, type ServerInfo } from './server-detect';

export const serverQuery = (account: string) => ({
  queryKey: keys.server(account),
  queryFn: () => loadServer(getMasto(account)),
  staleTime: Infinity,
});

function useServer<T>(select: (server: ServerInfo) => T) {
  const { serverInfo } = useCapabilities();
  return useQuery({ ...serverQuery(useAccountScope()), enabled: serverInfo, select });
}

// Undefined on servers without a v2 instance.
export const useInstance = () => useServer((server) => server.instance);

export const useServerFeatures = () => useServer(featuresOf);

export const useServerFeature = <K extends keyof ServerFeatures>(feature: K): ServerFeatures[K] | undefined =>
  useServerFeatures().data?.[feature];
