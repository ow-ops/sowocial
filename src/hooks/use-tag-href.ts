import { accountKey, useActingKey, useSession } from '@/auth/session';

export function useTagHref() {
  const acting = useActingKey();
  const { session } = useSession();
  const active = session ? accountKey(session) : null;
  return (name: string, owner?: string) => {
    const account = owner ?? acting;
    const path = `/tag/${encodeURIComponent(name)}` as const;
    return account && account !== active ? (`${path}?account=${encodeURIComponent(account)}` as const) : path;
  };
}
