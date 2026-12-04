import type { SearchFilters } from '../backend/types';
import type { ServerFeatures } from './server-detect';

export const hasPostFilters = (filters?: SearchFilters) => Boolean(filters?.from || filters?.since || filters?.until || filters?.lang);

type SearchOperators = Pick<ServerFeatures, 'searchDates' | 'searchLanguage'>;

// Mastodon has no filter parameters for search, so the filters become operators in the query.
// GoToSocial uses the same ones, minus those it does not read.
export function fediverseSearchQuery(
  q: string,
  filters: SearchFilters = {},
  { searchDates, searchLanguage }: SearchOperators = { searchDates: true, searchLanguage: true },
) {
  const operators = [
    filters.from && `from:${filters.from.replace(/^@/, '')}`,
    searchDates && filters.since && `after:${filters.since}`,
    searchDates && filters.until && `before:${filters.until}`,
    searchLanguage && filters.lang && `language:${filters.lang}`,
  ];
  return [q, ...operators.filter(Boolean)].join(' ');
}
