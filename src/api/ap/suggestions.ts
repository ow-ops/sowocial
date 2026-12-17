import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { mastodon } from 'masto';

import { useAccountScope } from '@/auth/session';
import { toAuthor } from '@/model/adapters/ap';
import type { Author } from '@/model/post';

import { handleStartsWith, knownFirst, partialHandle, uniqueAccounts } from './account-search';
import { useCapabilities } from '../backend';
import { getApSession, mastoFor } from '../clients';
import { keys } from '../keys';

const SHOWN = 5;
// GoToSocial answers a text search newest account first, so the one meant can sit past the first few.
const CANDIDATES = 20;

export type Suggestion = { kind: 'account'; account: Author } | { kind: 'tag'; name: string };

export function useSuggestions(kind: Suggestion['kind'], q: string) {
  const { suggestions } = useCapabilities();
  const scope = useAccountScope();
  return useQuery({
    queryKey: keys.suggestions(scope, kind, q),
    queryFn: async ({ signal }): Promise<Suggestion[]> => {
      const session = getApSession(scope);
      const masto = mastoFor(session);
      const options = { requestInit: { signal } };
      if (kind === 'tag') {
        const { hashtags } = await masto.v2.search.list({ q, type: 'hashtags', limit: SHOWN }, options);
        return hashtags.map((t) => ({ kind: 'tag', name: t.name }));
      }
      const partial = partialHandle(q);
      const text = partial?.username ?? q;
      const host = new URL(session.instance).host;
      const typed = (accounts: mastodon.v1.Account[]) =>
        partial ? accounts.filter((a) => handleStartsWith(a, partial.prefix, host)) : accounts;
      const [found, byUsername, followed] = await Promise.all([
        masto.v2.search.list({ q, type: 'accounts', resolve: true, limit: CANDIDATES }, options),
        partial ? masto.v2.search.list({ q: text, type: 'accounts', limit: CANDIDATES }, options) : undefined,
        masto.v2.search.list({ q: text, type: 'accounts', following: true, limit: SHOWN }, options),
      ]);
      const accounts = uniqueAccounts([...typed(followed.accounts), ...found.accounts, ...typed(byUsername?.accounts ?? [])]);
      const relationships = accounts.length
        ? await masto.v1.accounts.relationships.fetch({ id: accounts.map((a) => a.id) }, options)
        : [];
      return knownFirst(accounts, relationships)
        .slice(0, SHOWN)
        .map((account) => ({ kind: 'account', account: toAuthor(account) }));
    },
    enabled: suggestions && q.length > 0,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
}
