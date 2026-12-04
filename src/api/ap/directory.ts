import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';

import { useAccountScope } from '@/auth/session';
import { toAuthor } from '@/model/adapters/ap';

import { getMasto, type Masto } from '../clients';
import { keys } from '../keys';
import { PAGE_SIZE } from '../pagination';

export type DirectoryOrder = 'active' | 'new';

// Mastodon pages the directory by offset only. GoToSocial drops accounts that block you from a page,
// so the offset steps by the page size rather than by what came back, and only an empty page ends the list.
// GoToSocial lists only its own accounts; `local` asks Mastodon for the same.
export async function directoryPage(masto: Masto, order: DirectoryOrder, index: number) {
  const accounts = await masto.v1.directory.list({ order, offset: index * PAGE_SIZE, limit: PAGE_SIZE, local: true });
  const relationships = accounts.length ? await masto.v1.accounts.relationships.fetch({ id: accounts.map((a) => a.id) }) : [];
  return { accounts: accounts.map(toAuthor), relationships };
}

export function useDirectory(order: DirectoryOrder) {
  const account = useAccountScope();
  const queryClient = useQueryClient();
  return useInfiniteQuery({
    queryKey: keys.accountList(account, 'directory', order),
    queryFn: async ({ pageParam }) => {
      const { accounts, relationships } = await directoryPage(getMasto(account), order, pageParam);
      // One request feeds every follow button on the page.
      for (const relationship of relationships) queryClient.setQueryData(keys.relationship(account, relationship.id), relationship);
      return accounts;
    },
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length > 0 ? pages.length : undefined),
  });
}
