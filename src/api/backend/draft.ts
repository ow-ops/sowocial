import { INTERACTIONS, POLICY_KEYS, type Interaction, type InteractionPolicy, type PolicyRules, type Post, type StrongRef, type Visibility } from '@/model/post';

export type MediaFocus = { x: number; y: number };

export type MediaDraft = { uri: string; description: string; focus?: MediaFocus };

export type PollDraft = { options: string[]; multiple: boolean; hideTotals: boolean; expiresIn: number };

export type ReplyRef = { root: StrongRef; parent: StrongRef };

export type VideoDraft = {
  uri: string;
  description: string;
  width: number;
  height: number;
  size: number;
  durationMs: number;
  mimeType: string;
};

export type VideoProgress = { stage: 'checking' | 'uploading' | 'processing'; progress: number };

export const SELF_LABELS = ['sexual', 'nudity', 'porn', 'graphic-media'] as const;

export type SelfLabel = (typeof SELF_LABELS)[number];

export const AUDIENCES = ['everyone', 'followers', 'following', 'mentioned', 'nobody'] as const;

export type Audience = (typeof AUDIENCES)[number];

// Who can reply, boost or favourite without asking. Anyone else who can see the post may ask the author for the
// interactions in `approval`.
export type PostInteractions = {
  replies: Audience;
  quotes: boolean;
  reblogs?: Audience;
  favourites?: Audience;
  approval?: Interaction[];
};

export const OPEN_INTERACTIONS: PostInteractions = { replies: 'everyone', quotes: true };

export const AUDIENCE_FIELDS = { reply: 'replies', reblog: 'reblogs', favourite: 'favourites' } as const satisfies Record<Interaction, keyof PostInteractions>;

// What the author of a new post can limit, and for whom.
export type InteractionControls = {
  audiences: Partial<Record<Interaction, readonly Audience[]>>;
  quotes: boolean;
  approval: boolean;
  // Only the first post of a thread can limit its replies.
  rootOnly: boolean;
};

// GoToSocial refuses a policy wider than the post's visibility, and only the author can boost a followers-only post.
export function audiencesFor({ audiences }: InteractionControls, interaction: Interaction, visibility: Visibility) {
  const offered = audiences[interaction] ?? [];
  if (visibility === 'direct' || (visibility === 'private' && interaction === 'reblog')) return [];
  return visibility === 'private' ? offered.filter((a) => a !== 'everyone') : offered;
}

// Everyone who can see a followers-only post is a follower.
export const shownAudience = (audience: Audience, visibility: Visibility): Audience =>
  visibility === 'private' && audience === 'everyone' ? 'followers' : audience;

// What a post shows for one interaction: approval only applies below the widest audience.
export function interactionSetting(interactions: PostInteractions, interaction: Interaction, visibility: Visibility) {
  const audience = shownAudience(interactions[AUDIENCE_FIELDS[interaction]] ?? 'everyone', visibility);
  const open = audience === shownAudience('everyone', visibility);
  return { audience, open, asking: !open && !!interactions.approval?.includes(interaction) };
}

export function interactionChanged(interactions: PostInteractions, defaults: PostInteractions, interaction: Interaction, visibility: Visibility) {
  const chosen = interactionSetting(interactions, interaction, visibility);
  const fallback = interactionSetting(defaults, interaction, visibility);
  return chosen.audience !== fallback.audience || chosen.asking !== fallback.asking;
}

const widest = (visibility: Visibility) => (visibility === 'private' ? 'followers' : 'public');

// Every rule is sent: GoToSocial reads a missing one as "only the author".
export function toInteractionPolicy(interactions: PostInteractions, visibility: Visibility): InteractionPolicy | undefined {
  if (visibility === 'direct') return undefined;
  const everyone = widest(visibility);
  const rules = (interaction: Interaction): PolicyRules => {
    if (interaction === 'reblog' && visibility === 'private') return { automaticApproval: ['author'], manualApproval: [] };
    const audience = shownAudience(interactions[AUDIENCE_FIELDS[interaction]] ?? 'everyone', visibility);
    if (audience === shownAudience('everyone', visibility)) return { automaticApproval: [everyone], manualApproval: [] };
    return {
      automaticApproval: audience === 'nobody' ? ['author'] : ['author', audience],
      manualApproval: interactions.approval?.includes(interaction) ? [everyone] : [],
    };
  };
  return { canReply: rules('reply'), canReblog: rules('reblog'), canFavourite: rules('favourite') };
}

export function fromInteractionPolicy(policy: InteractionPolicy, visibility: Visibility): PostInteractions {
  const everyone = widest(visibility);
  const audience = (interaction: Interaction): Audience => {
    const { automaticApproval } = policy[POLICY_KEYS[interaction]];
    if (automaticApproval.includes(everyone)) return 'everyone';
    return (['followers', 'following', 'mentioned'] as const).find((a) => automaticApproval.includes(a)) ?? 'nobody';
  };
  return {
    replies: audience('reply'),
    reblogs: audience('reblog'),
    favourites: audience('favourite'),
    quotes: true,
    approval: INTERACTIONS.filter((i) => audience(i) !== 'everyone' && policy[POLICY_KEYS[i]].manualApproval.includes(everyone)),
  };
}

export type GtsPostParams = {
  localOnly?: boolean;
  contentType?: 'text/plain' | 'text/markdown';
  interactionPolicy?: InteractionPolicy;
  scheduledAt?: string;
};

type ApDraftExtras = {
  gts?: GtsPostParams;
  keepMediaIds?: string[];
  mediaAttributes?: { id: string; description: string }[];
};

type BskyDraftExtras = {
  parent?: Post;
  replyRef?: ReplyRef;
  label?: SelfLabel;
  interactions?: PostInteractions;
  video?: VideoDraft;
};

type DraftBase = {
  status: string;
  spoilerText?: string;
  visibility: Visibility;
  inReplyToId?: string;
  media: MediaDraft[];
  editId?: string;
  language?: string;
  sensitive?: boolean;
  quote?: Post;
  poll?: PollDraft;
  // Makes a retry safe: the Idempotency-Key header on the fediverse, the record key (a TID) on Bluesky.
  idempotencyKey?: string;
  onVideoProgress?: (progress: VideoProgress) => void;
};

// What only one network understands lives in its own part, and a draft carries at most one.
export type PostDraft = DraftBase & ({ ap?: ApDraftExtras; bsky?: never } | { bsky?: BskyDraftExtras; ap?: never });
