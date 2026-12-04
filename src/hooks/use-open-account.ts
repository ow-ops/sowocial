import { useRouter } from 'expo-router';

import { accountKey, useActingKey, useSession } from '@/auth/session';

export const accountPath = (id: string) => `/account/${encodeURIComponent(id)}` as const;

// A link that opens as the acting account, or as `owner`, when that is not the active one.
export function useActingHref<P extends string>(pathOf: (key: string) => P) {
  const acting = useActingKey();
  const { session } = useSession();
  const active = session ? accountKey(session) : null;
  return (key: string, owner?: string) => {
    const account = owner ?? acting;
    const path = pathOf(key);
    return account && account !== active ? (`${path}?account=${encodeURIComponent(account)}` as const) : path;
  };
}

export const useAccountHref = () => useActingHref(accountPath);

export function useOpenAccount() {
  const router = useRouter();
  const acting = useActingKey();
  const { session } = useSession();
  const active = session ? accountKey(session) : null;
  return (id: string, owner?: string) => {
    const account = owner ?? acting;
    if (account && account !== active) router.push({ pathname: '/account/[id]', params: { id, account } });
    else router.push({ pathname: '/account/[id]', params: { id } });
  };
}
