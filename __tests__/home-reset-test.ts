jest.mock('expo-router', () => ({ useIsFocused: jest.fn() }));
jest.mock('@/utils/kv', () => ({ readItem: () => null, writeItem: () => {} }));
jest.mock('@/auth/session', () => ({ ...jest.requireActual('@/auth/account-key'), onActiveAccount: () => {} }));
jest.mock('@/api/persist', () => ({ deleteFromOtherCaches: jest.fn() }));
jest.mock('@/api/backend', () => ({}));
jest.mock('@/api/ap/backend', () => ({}));
jest.mock('@/api/clients', () => ({}));
jest.mock('@/utils/toast', () => ({}));

import { QueryClient, type QueryKey } from '@tanstack/react-query';

import { resetHome } from '@/api/home-sources';
import { keys } from '@/api/keys';
import { deleteFromOtherCaches } from '@/api/persist';
import { accountKey } from '@/auth/account-key';
import type { Session } from '@/auth/types';

const ap = { protocol: 'ap', instance: 'https://gts.example', token: 't', accountId: '1' } as Session;
const bsky = { protocol: 'bsky', did: 'did:plc:me', handle: 'me.test', pds: 'https://pds.test', auth: 'oauth', accountId: 'did:plc:me' } as Session;

describe('resetHome', () => {
  it('starts over only the lists that hold fediverse home posts', () => {
    const client = new QueryClient();
    const [apKey, bskyKey] = [accountKey(ap), accountKey(bsky)];
    const lists: QueryKey[] = [keys.timeline(apKey, 'home'), keys.accountHome(apKey), keys.mixedTimeline(apKey, bskyKey), keys.timeline(bskyKey, 'home'), keys.timeline(apKey, 'local')];
    lists.forEach((key) => client.setQueryData(key, { pages: [], pageParams: [] }));
    resetHome(client, [ap, bsky]);
    expect(lists.map((key) => client.getQueryData(key) !== undefined)).toEqual([false, false, false, true, true]);

    const [accounts, drop] = jest.mocked(deleteFromOtherCaches).mock.calls[0];
    expect(accounts).toEqual([apKey, bskyKey]);
    expect(lists.map(drop)).toEqual([true, true, true, false, false]);
    client.clear();
  });
});
