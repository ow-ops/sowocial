import type { mastodon } from 'masto';

import { handleStartsWith, knownFirst, partialHandle, uniqueAccounts } from '@/api/ap/account-search';

const account = (id: string, acct: string) => ({ id, acct }) as mastodon.v1.Account;
const relationship = (id: string, following: boolean, followedBy: boolean) =>
  ({ id, following, followedBy }) as mastodon.v1.Relationship;

describe('partialHandle', () => {
  it('splits a handle with a domain, typed whole or not', () => {
    expect(partialHandle('@meow@meow')).toEqual({ username: 'meow', prefix: 'meow@meow' });
    expect(partialHandle('Meow@Meow.dev')).toEqual({ username: 'Meow', prefix: 'meow@meow.dev' });
    expect(partialHandle('meow@')).toEqual({ username: 'meow', prefix: 'meow@' });
  });

  it('leaves a bare username or a display name alone', () => {
    expect(partialHandle('meow')).toBeNull();
    expect(partialHandle('@meow')).toBeNull();
    expect(partialHandle('meow cat')).toBeNull();
  });
});

describe('handleStartsWith', () => {
  it('matches the start of a remote handle', () => {
    expect(handleStartsWith(account('1', 'meow@meow.dev'), 'meow@meow', 'social.example')).toBe(true);
    expect(handleStartsWith(account('2', 'meowth@meow.dev'), 'meow@meow', 'social.example')).toBe(false);
    expect(handleStartsWith(account('3', 'meow@purr.dev'), 'meow@meow', 'social.example')).toBe(false);
  });

  it('reads a local handle with the local domain', () => {
    expect(handleStartsWith(account('1', 'meow'), 'meow@soc', 'social.example')).toBe(true);
    expect(handleStartsWith(account('1', 'meow'), 'meow@meow', 'social.example')).toBe(false);
  });
});

describe('uniqueAccounts', () => {
  it('keeps the first of each account', () => {
    const a = account('1', 'a');
    expect(uniqueAccounts([a, account('2', 'b'), account('1', 'a')]).map((x) => x.id)).toEqual(['1', '2']);
  });
});

describe('knownFirst', () => {
  it('puts followed accounts and followers first, keeping the order otherwise', () => {
    const accounts = ['1', '2', '3', '4', '5'].map((id) => account(id, id));
    const relationships = [
      relationship('1', false, false),
      relationship('2', false, true),
      relationship('3', false, false),
      relationship('4', true, false),
    ];
    expect(knownFirst(accounts, relationships).map((a) => a.id)).toEqual(['2', '4', '1', '3', '5']);
  });
});
