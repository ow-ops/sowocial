import type { AppBskyActorDefs, AppBskyFeedDefs, AppBskyNotificationListNotifications } from '@atproto/api';
import type { mastodon } from 'masto';

import type { RichContent } from './content';
import type { Reaction } from './reaction';

export type Protocol = 'ap' | 'bsky';

export type HomeSource = Protocol | 'mixed';

export const isHomeSource = (value: unknown): value is HomeSource => value === 'ap' || value === 'bsky' || value === 'mixed';

export type Visibility = 'public' | 'unlisted' | 'private' | 'direct';

export const VISIBILITIES: Visibility[] = ['public', 'unlisted', 'private', 'direct'];

export type PostingDefaults = { visibility?: Visibility; language?: string; sensitive: boolean };

export type Emoji = { shortcode: string; url: string };

export type Mention = { id: string; handle: string; url: string };

export type Hashtag = { name: string; url: string };

export type Media = {
  id: string;
  kind: 'image' | 'video' | 'gifv' | 'audio' | 'unknown';
  url: string | null;
  previewUrl: string | null;
  alt?: string;
  aspect?: number;
  blurhash?: string;
  focus?: { x: number; y: number };
};

export type Card = {
  url: string;
  title: string;
  description: string;
  image?: string;
  provider?: string;
};

export type PollOption = { title: string; votesCount?: number; emojis: Emoji[] };

export type Poll = {
  id: string;
  expiresAt?: string;
  expired: boolean;
  multiple: boolean;
  votesCount: number;
  votersCount?: number;
  voted: boolean;
  ownVotes: number[];
  options: PollOption[];
};

export type ProfileField = { name: string; value: RichContent; verifiedAt?: string };

type AuthorRole = { name: string; color?: string };

type AuthorFields = {
  uid: string;
  id: string;
  handle: string;
  username: string;
  displayName: string;
  avatar: string;
  header?: string;
  avatarAlt?: string;
  headerAlt?: string;
  emojis?: Emoji[];
  bot?: boolean;
  locked?: boolean;
  fields?: ProfileField[];
  pronouns?: string;
  roles?: AuthorRole[];
  createdAt?: string;
  note?: RichContent;
  counts?: { posts: number; following: number; followers: number };
  moved?: Author;
  url: string;
  // A Bluesky live status; `url` is the stream.
  live?: { url?: string; expiresAt?: string };
  // Messages on Germ, offered to everyone or only to accounts this one follows.
  germ?: { url: string; followedOnly: boolean };
  // Profile tab choices; only Mastodon 4.6 and later report them.
  showMedia?: boolean;
  showFeatured?: boolean;
};

export const isLive = ({ live }: Pick<Author, 'live'>, now = Date.now()) =>
  !!live && (!live.expiresAt || Date.parse(live.expiresAt) > now);

export type Author = AuthorFields &
  (
    | { protocol: 'ap'; raw?: { ap: mastodon.v1.Account } }
    | {
        protocol: 'bsky';
        raw?: {
          bsky:
            | AppBskyActorDefs.ProfileViewBasic
            | AppBskyActorDefs.ProfileView
            | AppBskyActorDefs.ProfileViewDetailed;
        };
      }
  );

type Capabilities = {
  bookmark: boolean;
  edit: boolean;
  poll: boolean;
  visibility: boolean;
  pin: boolean;
  muteThread: boolean;
  reblog: boolean;
  redraft: boolean;
  // Content warnings and sensitive media may be opened automatically; Bluesky labels would be revealed too.
  autoReveal: boolean;
  // The post's own link card is shown; fediverse link previews are fetched from the link instead.
  embeddedCard: boolean;
};

type Viewer = {
  liked: boolean;
  reposted: boolean;
  bookmarked?: boolean;
  pinned?: boolean;
  muted?: boolean;
  likeUri?: string;
  repostUri?: string;
  replyDisabled?: boolean;
  reblogDisabled?: boolean;
  likeDisabled?: boolean;
  // Held until the author approves them.
  approval?: Interaction[];
  quotable?: boolean;
};

export type SubscriptionAudience = 'followers' | 'mutuals' | 'none';

export type Relationship = Pick<
  mastodon.v1.Relationship,
  'following' | 'followedBy' | 'requested' | 'blocking' | 'muting'
> &
  Partial<Pick<mastodon.v1.Relationship, 'showingReblogs' | 'notifying' | 'endorsed'>> & {
    requestedBy?: boolean;
    note?: string | null;
    followUri?: string;
    blockUri?: string;
    notifyingReplies?: boolean;
    // Who the account lets subscribe to its posts, on Bluesky.
    allowSubscriptions?: SubscriptionAudience;
  };

export function maySubscribe({ following, followedBy, allowSubscriptions = 'followers' }: Relationship) {
  if (allowSubscriptions === 'followers') return following;
  if (allowSubscriptions === 'mutuals') return following && followedBy;
  return false;
}

export type PostFilter = { title: string; action: 'warn' | 'hide' };

type PostFields = {
  uid: string;
  key: string;
  accountKey?: string;
  // The post's own position in a feed: its status id on the fediverse, its uid on Bluesky.
  cursor: string;
  id: string;
  author: Author;
  createdAt: string;
  sortAt: string;
  content: RichContent;
  contentWarning?: string;
  sensitive: boolean;
  media: Media[];
  card?: Card;
  quote?: Post;
  // Servers without quote posts quote by linking the post.
  quoteLink?: string;
  repostedBy?: Author;
  wrapperId?: string;
  replyTo?: { id: string; authorId?: string; handle?: string; post?: Post };
  counts: { replies: number; reposts: number; likes: number };
  reactions?: Reaction[];
  viewer: Viewer;
  visibility?: Visibility;
  poll?: Poll;
  editedAt?: string;
  emojis?: Emoji[];
  tags?: Hashtag[];
  mentions?: Mention[];
  language?: string;
  gap?: { sinceId: string };
  url: string;
  bridgyOriginalUrl?: string;
  filters?: PostFilter[];
  labels?: string[];
  capabilities: Capabilities;
};

export type Post = PostFields &
  (
    | { protocol: 'ap'; raw?: { ap: mastodon.v1.Status } }
    | {
        protocol: 'bsky';
        uri: string;
        cid: string;
        rootRef?: StrongRef;
        // The custom feed that served the post, with what its generator asked to get back with feedback.
        feedItem?: FeedItem;
        raw?: { bsky: AppBskyFeedDefs.PostView };
      }
  );

export type FeedItem = { feed: string; context?: string; reqId?: string };

// What the viewer may do with a post. An earlier boost or favourite can still be undone.
export const canInteract = ({ viewer, capabilities }: Post): Record<Interaction, boolean> => ({
  reply: !viewer.replyDisabled,
  reblog: capabilities.reblog && (!viewer.reblogDisabled || viewer.reposted),
  favourite: !viewer.likeDisabled || viewer.liked,
});

// Tags a post, and the post it quotes, with the account that loaded them, which is the one that acts on them.
export const withAccount = (post: Post, account: string): Post => ({
  ...post,
  accountKey: account,
  ...(post.quote && { quote: { ...post.quote, accountKey: account } }),
});

export type StrongRef = { uri: string; cid: string };

export type BskyPost = Extract<Post, { protocol: 'bsky' }>;

export type NotificationType =
  | 'mention'
  | 'post'
  | 'repost'
  | 'like'
  | 'follow'
  | 'follow_request'
  | 'poll'
  | 'update'
  | 'quote'
  | 'quoted_update'
  | 'reaction'
  | 'moderation_warning'
  | 'severed'
  | 'sign_up'
  | 'report'
  | 'pending'
  | 'added_to_starter_pack'
  | 'starter_pack_update'
  | 'other';

export const INTERACTIONS = ['reply', 'reblog', 'favourite'] as const;

export type Interaction = (typeof INTERACTIONS)[number];

// GoToSocial's rules for one interaction: who may act at once, and who may ask the author first.
export type PolicyRules = { automaticApproval: string[]; manualApproval: string[] };

export type InteractionPolicy = Record<'canReply' | 'canReblog' | 'canFavourite', PolicyRules>;

export const POLICY_KEYS = { reply: 'canReply', reblog: 'canReblog', favourite: 'canFavourite' } as const satisfies Record<Interaction, keyof InteractionPolicy>;

// An interaction on one of your posts that waits for your approval. `post` is the post it targets.
export type InteractionRequest = {
  id: string;
  interaction: Interaction;
  author: Author;
  post: Post;
  reply?: Post;
  outcome?: 'accepted' | 'rejected';
  createdAt: string;
};

export type NotificationDetail =
  | { kind: 'reaction'; emoji: string; url?: string }
  | { kind: 'warning'; id: string; action: string; text: string; appealed: boolean }
  | { kind: 'severed'; event: string; target: string; followers: number; following: number; purged: boolean }
  | { kind: 'report'; id: string; target: Author; comment: string }
  | { kind: 'pending'; interaction: Interaction }
  | { kind: 'starterPack'; id: string; name: string }
  | { kind: 'fallback'; title: string; summary?: string };

type NotificationFields = {
  id: string;
  type: NotificationType;
  nativeType: string;
  author: Author;
  post?: Post;
  detail?: NotificationDetail;
  createdAt: string;
};

export type Notification = NotificationFields &
  (
    | { protocol: 'ap'; raw?: { ap: mastodon.v1.Notification } }
    | { protocol: 'bsky'; raw?: { bsky: AppBskyNotificationListNotifications.Notification } }
  );
