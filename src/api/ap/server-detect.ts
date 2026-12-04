import type { mastodon } from 'masto';

import type { Masto } from '../clients';
import { isUnsupported } from './unsupported';

export type ReactionApi = 'pleroma' | 'fedibird';

export type ServerFeatures = {
  software: 'gotosocial' | 'other';
  quotes: boolean;
  interactionPolicies: boolean;
  sentFollowRequests: boolean;
  directory: boolean;
  migration: boolean;
  profileApi: boolean;
  profileTabs: boolean;
  collections: boolean;
  excludeDirect: boolean;
  homeFilters: boolean;
  oauthSignUp: boolean;
  searchDates: boolean;
  searchLanguage: boolean;
  notificationFallback: boolean;
  imageDescriptions: boolean;
  removableImages: boolean;
  annualReports: boolean;
  reactions?: ReactionApi;
};

// What the server says about itself: its v2 instance, or the v1 one where there is no v2 (Akkoma).
export type ServerInfo = { instance: mastodon.v2.Instance } | { instance?: undefined; legacy: mastodon.v1.Instance };

type LooseInstance = {
  version: string;
  apiVersions?: { mastodon?: string };
  pleroma?: { metadata?: { features?: string[] } };
  fedibirdCapabilities?: string[];
  wrapstodon?: string | number | null;
};

const atLeast = (version: string, major: number, minor: number) => {
  const [a, b] = version.split('.').map((part) => parseInt(part, 10));
  return a > major || (a === major && b >= minor);
};

// GoToSocial and Mastodon before 4.3 report no API version.
const apiVersion = (instance: LooseInstance) => Number(instance.apiVersions?.mastodon ?? 0);

// Mastodon 4.6 is API version 10, 5.0 is 12.
const MASTODON_4_6 = 10;
const MASTODON_5_0 = 12;
// API version 9 added the Profile API, with image descriptions.
const PROFILE_API = 9;

export function detectServer(instance: LooseInstance): ServerFeatures {
  // GoToSocial versions start with 0.; Mastodon and its forks start at 1 or higher.
  const gotosocial = /^0\./.test(instance.version);
  const gts = (minor: number) => gotosocial && atLeast(instance.version, 0, minor);
  const profileApi = apiVersion(instance) >= PROFILE_API;
  const mastodon46 = apiVersion(instance) >= MASTODON_4_6;
  const mastodon50 = apiVersion(instance) >= MASTODON_5_0;
  const features: ServerFeatures = {
    software: gotosocial ? 'gotosocial' : 'other',
    // Mastodon 4.5 added quote posts. Forks report their own version, so a plain 4.5 or later is what counts.
    quotes: !gotosocial && atLeast(instance.version, 4, 5),
    // GoToSocial 0.20 named the policy rules automatic_approval and manual_approval.
    interactionPolicies: gts(20),
    // GoToSocial 0.20 lists follow requests you sent; Mastodon has no such list.
    sentFollowRequests: gts(20),
    // GoToSocial 0.22 added the account directory, which lists only its own accounts. Mastodon has had it since 3.0.
    directory: !gotosocial || gts(22),
    // GoToSocial 0.14 sets aliases and moves the account through its API; Mastodon does both only in its web settings.
    migration: gts(14),
    profileApi,
    profileTabs: mastodon46,
    collections: mastodon46,
    excludeDirect: mastodon46,
    homeFilters: mastodon50,
    // Mastodon 5.0 signs up through OAuth with prompt=create and deprecates POST /api/v1/accounts.
    oauthSignUp: mastodon50,
    // Mastodon 4.6 sends a fallback text for notification types the app does not list as supported.
    notificationFallback: mastodon46,
    // GoToSocial reads only from: in a search query until 0.23, which adds before: and after:. It has no language:.
    searchDates: !gotosocial || gts(23),
    searchLanguage: !gotosocial,
    // GoToSocial 0.20 added avatar and header descriptions to update_credentials.
    imageDescriptions: profileApi || gts(20),
    // GoToSocial 0.16 and Mastodon 4.2 can delete the avatar and header. Forks report Mastodon-like versions,
    // so Mastodon counts once it reports an API version (4.3), which leaves out 4.2.
    removableImages: gotosocial ? gts(16) : apiVersion(instance) > 0,
    // Mastodon 4.6 generates annual reports (Wrapstodon) on request.
    annualReports: mastodon46,
  };
  if (instance.pleroma?.metadata?.features?.includes('pleroma_emoji_reactions')) return { ...features, reactions: 'pleroma' };
  if (instance.fedibirdCapabilities?.includes('emoji_reaction')) return { ...features, reactions: 'fedibird' };
  return features;
}

// The year of the annual report the server offers, while that year is this one. Mastodon sends the year as a number
// though its API documents a string.
export function wrapstodonYear(instance: Pick<LooseInstance, 'wrapstodon'>, now = new Date()) {
  return Number(instance.wrapstodon) === now.getFullYear() ? now.getFullYear() : undefined;
}

export const featuresOf = (server: ServerInfo) => detectServer(server.instance ?? server.legacy);

// What an image upload may be. Servers that predate the instance configuration say nothing.
export function imageUploads(server: ServerInfo) {
  const media = (server.instance ?? server.legacy).configuration?.mediaAttachments;
  return {
    webp: !!media?.supportedMimeTypes?.includes('image/webp'),
    maxPixels: media?.imageMatrixLimit ?? Infinity,
    maxBytes: media?.imageSizeLimit ?? Infinity,
  };
}

const fetchServer = (masto: Masto) =>
  masto.v2.instance.fetch().then(
    (instance): ServerInfo => ({ instance }),
    async (error: unknown): Promise<ServerInfo> => {
      if (!isUnsupported(error)) throw error;
      return { legacy: await masto.v1.instance.fetch() };
    },
  );

const servers = new WeakMap<Masto, Promise<ServerInfo>>();

// One lookup per client for calls made outside React; refreshServer replaces it when the hooks look again. A failed
// lookup is tried again next time.
export function loadServer(masto: Masto) {
  let server = servers.get(masto);
  if (!server) {
    server = fetchServer(masto);
    server.catch(() => servers.delete(masto));
    servers.set(masto, server);
  }
  return server;
}

// Looks the server up again, for when it may have upgraded. A failed lookup keeps what was known.
export async function refreshServer(masto: Masto) {
  const server = await fetchServer(masto);
  servers.set(masto, Promise.resolve(server));
  return server;
}

// For calls that work without the server's features: a failed lookup counts as none.
export const serverFeatures = (masto: Masto) => loadServer(masto).then(featuresOf, () => undefined);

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
