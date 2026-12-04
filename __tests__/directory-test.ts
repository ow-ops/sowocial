jest.mock('@/auth/session', () => ({}));
jest.mock('@/api/clients', () => ({}));

import type { mastodon } from 'masto';

import { directoryPage } from '@/api/ap/directory';
import type { Masto } from '@/api/clients';
import { PAGE_SIZE } from '@/api/pagination';

import accountLocal from './fixtures/account-local.json';

const local = accountLocal as unknown as mastodon.v1.Account;

function fakeMasto(accounts: mastodon.v1.Account[]) {
  const list = jest.fn(async () => accounts);
  const relationships = jest.fn(async ({ id }: { id: string[] }) => id.map((i) => ({ id: i, following: false })));
  return { masto: { v1: { directory: { list }, accounts: { relationships: { fetch: relationships } } } } as unknown as Masto, list, relationships };
}

describe('directoryPage', () => {
  it('steps by whole pages, asks Mastodon for local accounts and fetches the page relationships at once', async () => {
    const { masto, list, relationships } = fakeMasto([local]);
    const page = await directoryPage(masto, 'new', 2);
    expect(list).toHaveBeenCalledWith({ order: 'new', offset: 2 * PAGE_SIZE, limit: PAGE_SIZE, local: true });
    expect(relationships).toHaveBeenCalledWith({ id: [local.id] });
    expect(page.accounts.map((a) => a.id)).toEqual([local.id]);
    expect(page.relationships).toEqual([{ id: local.id, following: false }]);
  });

  it('skips the relationships request for an empty page', async () => {
    const { masto, relationships } = fakeMasto([]);
    expect(await directoryPage(masto, 'active', 0)).toEqual({ accounts: [], relationships: [] });
    expect(relationships).not.toHaveBeenCalled();
  });
});
