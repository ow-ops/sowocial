import type { mastodon } from 'masto';

import { apFollowStarterPack, apRevokeStarterPack, apSetStarterPackMember, apUpdateStarterPack, toStarterPack } from '@/api/ap/collections';
import type { Masto } from '@/api/clients';

const account = (id: string) => ({ id, acct: `user${id}`, username: `user${id}`, displayName: '', emojis: [], fields: [] }) as unknown as mastodon.v1.Account;

const collection = (extra: Partial<mastodon.v1.Collection> = {}) =>
  ({
    id: 'c1',
    accountId: '1',
    name: 'Rust folks',
    description: 'People who write Rust',
    language: 'en',
    local: true,
    tag: { name: 'rust' },
    items: [
      { id: 'i2', accountId: '2', state: 'accepted' },
      { id: 'i3', accountId: '3', state: 'pending' },
      { id: 'i4', state: 'revoked' },
    ],
    ...extra,
  }) as unknown as mastodon.v1.Collection;

describe('toStarterPack', () => {
  it('reads the owner from the accounts and the members from the items', () => {
    const pack = toStarterPack({ collection: collection(), accounts: ['1', '2', '3'].map(account) });
    expect(pack).toMatchObject({ id: 'c1', name: 'Rust folks', description: 'People who write Rust', creator: { id: '1' }, tag: 'rust', language: 'en' });
    expect(pack.members?.map(({ item, account, pending }) => [item, account.id, pending])).toEqual([
      ['i2', '2', false],
      ['i3', '3', true],
    ]);
  });

  it('reads a remote description as HTML', () => {
    const pack = toStarterPack({ collection: collection({ local: false, description: '<p>Rust &amp; friends</p>' }), accounts: [account('1')] });
    expect(pack.description).toBe('Rust & friends');
  });
});

describe('following a collection', () => {
  it('follows members not yet followed or requested, skipping yourself', async () => {
    const follow = jest.fn(async () => ({}));
    const fetchRelationships = jest.fn(async () => [
      { id: '2', following: true, requested: false },
      { id: '3', following: false, requested: true },
      { id: '4', following: false, requested: false },
    ]);
    const select = jest.fn(() => ({ follow }));
    const masto = {
      v1: { accounts: { relationships: { fetch: fetchRelationships }, $select: select } },
    } as unknown as Masto;
    const pack = toStarterPack({
      collection: collection({
        items: ['1', '2', '3', '4'].map((id) => ({ id: `i${id}`, accountId: id, state: 'accepted' })) as mastodon.v1.CollectionItem[],
      }),
      accounts: ['1', '2', '3', '4'].map(account),
    });
    const progress: [number, number][] = [];

    expect(await apFollowStarterPack(masto, '1', pack, (done, total) => progress.push([done, total]))).toBe(1);
    expect(fetchRelationships).toHaveBeenCalledWith({ id: ['2', '3', '4'] });
    expect(select).toHaveBeenCalledWith('4');
    expect(follow).toHaveBeenCalledTimes(1);
    expect(progress).toEqual([[1, 1]]);
  });
});

describe('changing a collection', () => {
  const pack = toStarterPack({ collection: collection(), accounts: ['1', '2', '3'].map(account) });
  const client = () => {
    const item = { remove: jest.fn(async () => undefined), revoke: jest.fn(async () => undefined) };
    const items = { create: jest.fn(async () => ({})), $select: jest.fn(() => item) };
    const update = jest.fn(async () => ({}));
    const masto = { v1: { collections: { $select: () => ({ items, update }) } } } as unknown as Masto;
    return { masto, items, item, update };
  };

  it('adds by account and removes by item', async () => {
    const { masto, items, item } = client();
    await apSetStarterPackMember(masto, pack, '9', true);
    expect(items.create).toHaveBeenCalledWith({ accountId: '9' });
    await apSetStarterPackMember(masto, pack, '3', false);
    expect(items.$select).toHaveBeenCalledWith('i3');
    expect(item.remove).toHaveBeenCalled();
  });

  it('revokes your own item', async () => {
    const { masto, items, item } = client();
    await apRevokeStarterPack(masto, '2', pack);
    expect(items.$select).toHaveBeenCalledWith('i2');
    expect(item.revoke).toHaveBeenCalled();
  });

  it('clears the description, tag and language left empty', async () => {
    const { masto, update } = client();
    await apUpdateStarterPack(masto, 'c1', { name: 'Rust', language: 'en' });
    expect(update).toHaveBeenCalledWith({ name: 'Rust', description: '', tagName: null, language: 'en' });
    await apUpdateStarterPack(masto, 'c1', { name: 'Rust' });
    expect(update).toHaveBeenLastCalledWith({ name: 'Rust', description: '', tagName: null, language: null });
  });
});
