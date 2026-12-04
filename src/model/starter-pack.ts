import type { AppBskyFeedDefs } from '@atproto/api';

import type { Author } from './post';

// A named set of accounts to follow: a Bluesky starter pack or a Mastodon collection.
export type StarterPackSummary = { id: string; name: string };

// Mastodon lists an account its owner added before the account's server agreed as pending.
export type StarterPackMember = { item: string; account: Author; pending: boolean };

export type StarterPack = StarterPackSummary & {
  description?: string;
  creator: Pick<Author, 'id' | 'handle'>;
  // Bluesky keeps the people in a list of their own, edited on the list screens.
  list?: string;
  // Mastodon sends the people with the collection.
  members?: StarterPackMember[];
  feeds?: AppBskyFeedDefs.GeneratorView[];
  tag?: string;
  language?: string;
};
