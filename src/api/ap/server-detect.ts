import type { mastodon } from 'masto';

export type ReactionApi = 'pleroma' | 'fedibird';

export type ServerFeatures = {
  software: 'gotosocial' | 'other';
  quotes: boolean;
  interactionPolicies: boolean;
  outgoingFollowRequests: boolean;
  directory: boolean;
  migration: boolean;
  reactions?: ReactionApi;
};

type LooseInstance = mastodon.v1.Instance & {
  pleroma?: { metadata?: { features?: string[] } };
  fedibirdCapabilities?: string[];
};

// Mastodon 4.5 added quote posts. Forks report their own version, so a plain 4.5 or later is what counts.
const atLeast = (version: string, major: number, minor: number) => {
  const [a, b] = version.split('.').map((part) => parseInt(part, 10));
  return a > major || (a === major && b >= minor);
};

// GoToSocial versions start with 0.; Mastodon and its forks start at 1 or higher.
export const isGoToSocial = (version: string) => /^0\./.test(version);

export function detectServer(instance: LooseInstance): ServerFeatures {
  const software = isGoToSocial(instance.version) ? 'gotosocial' : 'other';
  const quotes = software === 'other' && atLeast(instance.version, 4, 5);
  // GoToSocial 0.20 named the policy rules automatic_approval and manual_approval.
  const interactionPolicies = software === 'gotosocial' && atLeast(instance.version, 0, 20);
  // GoToSocial 0.20 lists follow requests you sent; Mastodon has no such list.
  const outgoingFollowRequests = software === 'gotosocial' && atLeast(instance.version, 0, 20);
  // GoToSocial 0.22 added the account directory, which lists only its own accounts. Mastodon has had it since 3.0.
  const directory = software === 'other' || atLeast(instance.version, 0, 22);
  // GoToSocial 0.14 sets aliases and moves the account through its API; Mastodon does both only in its web settings.
  const migration = software === 'gotosocial' && atLeast(instance.version, 0, 14);
  const features = { software, quotes, interactionPolicies, outgoingFollowRequests, directory, migration } as const;
  if (instance.pleroma?.metadata?.features?.includes('pleroma_emoji_reactions')) return { ...features, reactions: 'pleroma' };
  if (instance.fedibirdCapabilities?.includes('emoji_reaction')) return { ...features, reactions: 'fedibird' };
  return features;
}

// GoToSocial 0.20 added avatar and header descriptions to update_credentials.
export const describesProfileImages = (version: string) => isGoToSocial(version) && atLeast(version, 0, 20);

// GoToSocial 0.16 and Mastodon 4.2 can delete the avatar and header. Forks report Mastodon-like versions,
// so Mastodon counts once it reports an API version (4.3), which leaves out 4.2.
export const removesProfileImages = ({ version, apiVersions }: { version: string; apiVersions?: { mastodon?: string } }) =>
  isGoToSocial(version) ? atLeast(version, 0, 16) : !!apiVersions?.mastodon;

const ADMINISTRATOR = 0x1;
const MANAGE_REPORTS = 0x10;

// GoToSocial names its staff roles; Mastodon grants moderation through permission bits.
export function canModerate(role: mastodon.v1.Role, software: ServerFeatures['software']) {
  if (software === 'gotosocial') return role.name === 'admin' || role.name === 'moderator';
  return (Number(role.permissions) & (ADMINISTRATOR | MANAGE_REPORTS)) !== 0;
}

export type AdminTarget = { kind: 'account' | 'report'; id: string };

// GoToSocial moderates under /settings/moderation, Mastodon and its forks under /admin.
export function adminUrl(instance: string, software: ServerFeatures['software'], { kind, id }: AdminTarget) {
  const base = software === 'gotosocial' ? `${instance}/settings/moderation` : `${instance}/admin`;
  return `${base}/${kind === 'account' ? 'accounts' : 'reports'}/${id}`;
}
