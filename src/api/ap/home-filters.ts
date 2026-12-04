import type { mastodon } from 'masto';

import type { Prefs } from '@/prefs/store';

const HOME_FILTERS = ['homeBoosts', 'homeReplies', 'homeQuotes', 'homeDirect'] as const;

export type HomeFilterPref = (typeof HOME_FILTERS)[number];

type HomeFilterPrefs = Pick<Prefs, HomeFilterPref>;

export const homeFiltersDiffer = (a: HomeFilterPrefs, b: HomeFilterPrefs) => HOME_FILTERS.some((pref) => a[pref] !== b[pref]);

// Mastodon reads any value it is sent as true, so a filter that is off is left out.
export const homeParams = (prefs: HomeFilterPrefs) => ({
  excludeReblogs: !prefs.homeBoosts || undefined,
  excludeReplies: !prefs.homeReplies || undefined,
  excludeQuotes: !prefs.homeQuotes || undefined,
  excludeDirect: !prefs.homeDirect || undefined,
});

// The stream does not apply the filters, so its posts are checked the way the server checks a page.
export const hiddenFromHome = (status: mastodon.v1.Status, prefs: HomeFilterPrefs) =>
  (!prefs.homeBoosts && !!status.reblog) ||
  (!prefs.homeReplies && !!status.inReplyToId) ||
  (!prefs.homeQuotes && !!status.quote) ||
  (!prefs.homeDirect && status.visibility === 'direct');
