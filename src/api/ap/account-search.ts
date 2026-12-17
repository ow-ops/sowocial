import type { mastodon } from 'masto';

import { fullHandle } from '@/utils/acct';

// GoToSocial looks "user@domain" up as an exact address, so a half-typed domain finds no one.
// Such a query is searched by its username, keeping the handles that start with what was typed.
export function partialHandle(q: string) {
  const match = /^@?([\w.-]+)@([\w.-]*)$/.exec(q.trim());
  return match ? { username: match[1], prefix: `${match[1]}@${match[2]}`.toLowerCase() } : null;
}

export const handleStartsWith = (account: mastodon.v1.Account, prefix: string, localDomain: string) =>
  fullHandle(account.acct, localDomain).toLowerCase().startsWith(prefix);

export const uniqueAccounts = (accounts: mastodon.v1.Account[]) => [...new Map(accounts.map((a) => [a.id, a])).values()];

// Accounts the user follows or is followed by come first; the server's order holds within each part.
export function knownFirst(accounts: mastodon.v1.Account[], relationships: mastodon.v1.Relationship[]) {
  const known = new Set(relationships.filter((r) => r.following || r.followedBy).map((r) => r.id));
  return [...accounts.filter((a) => known.has(a.id)), ...accounts.filter((a) => !known.has(a.id))];
}
