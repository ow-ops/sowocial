import { AtUri, type Agent, type AppBskyDraftDefs } from '@atproto/api';
import { countGraphemes } from 'unicode-segmenter/grapheme';

import { postId } from '@/model/adapters/bsky';
import type { Post } from '@/model/post';
import type { SavedDraft } from '@/utils/drafts';

import type { Audience, PostInteractions } from '../backend/draft';
import type { ServerDraft } from '../backend/types';
import { postgateRules, strongRef, threadgateAllow } from './compose';

const MAX_GRAPHEMES = 1000;
const MAX_BYTES = 10000;

// The lexicon has no reply, and keeps images and videos as paths on the device that saved them, so drafts with
// either stay on this device. Others keep their posts, quote, language and who can reply or quote.
export function toBskyDraft(draft: SavedDraft, quoted: Post | undefined, interactions: PostInteractions): AppBskyDraftDefs.Draft | null {
  if (draft.replyTo || draft.chain || (draft.quote && quoted?.protocol !== 'bsky')) return null;
  const fits = (text: string) => countGraphemes(text) <= MAX_GRAPHEMES && new TextEncoder().encode(text).length <= MAX_BYTES;
  if (draft.segments.some((s) => s.media.length || s.video || s.poll || !fits(s.text))) return null;
  return {
    posts: draft.segments.map(({ text }, i) => ({
      text,
      embedRecords: i === 0 && quoted?.protocol === 'bsky' ? [{ record: strongRef(quoted) }] : undefined,
    })),
    langs: draft.language ? [draft.language] : undefined,
    threadgateAllow: threadgateAllow(interactions.replies),
    postgateEmbeddingRules: postgateRules(interactions.quotes),
  };
}

const RULE_AUDIENCES: Record<string, Audience> = {
  'app.bsky.feed.threadgate#followerRule': 'followers',
  'app.bsky.feed.threadgate#followingRule': 'following',
  'app.bsky.feed.threadgate#mentionRule': 'mentioned',
};

function replyAudience(allow: AppBskyDraftDefs.Draft['threadgateAllow']): Audience | undefined {
  if (!allow) return 'everyone';
  if (!allow.length) return 'nobody';
  return allow.length === 1 ? RULE_AUDIENCES[allow[0].$type] : undefined;
}

const isPost = (uri: string) => new AtUri(uri).collection === 'app.bsky.feed.post';

// A draft from another app opens here only when saving it back loses nothing that matters: no images, videos,
// self-labels, list or combined reply rules. A link card is let go only when its link is in the text.
export function fromBskyDraft({ id, draft, updatedAt }: AppBskyDraftDefs.DraftView): ServerDraft {
  const replies = replyAudience(draft.threadgateAllow);
  const rules = draft.postgateEmbeddingRules ?? [];
  const quotes = rules.every((r) => r.$type === 'app.bsky.feed.postgate#disableRule') ? !rules.length : undefined;
  const quote = draft.posts[0].embedRecords?.[0]?.record.uri;
  const loadable =
    replies !== undefined &&
    quotes !== undefined &&
    draft.posts.every(
      (p, i) =>
        !p.labels &&
        !p.embedImages &&
        !p.embedGallery &&
        !p.embedVideos &&
        (p.embedExternals ?? []).every((e) => p.text.includes(e.uri)) &&
        (!p.embedRecords || (i === 0 && p.embedRecords.length === 1 && isPost(p.embedRecords[0].record.uri))),
    );
  return {
    loadable,
    draft: {
      id,
      serverId: id,
      updatedAt: Date.parse(updatedAt),
      segments: draft.posts.map((p) => ({ text: p.text, media: [] })),
      warning: '',
      showWarning: false,
      language: draft.langs?.[0],
      quote: quote && isPost(quote) ? postId(quote) : undefined,
      interactions: replies && quotes !== undefined ? { replies, quotes } : undefined,
    },
  };
}

async function draftViews(agent: Agent) {
  const drafts: AppBskyDraftDefs.DraftView[] = [];
  let cursor: string | undefined;
  do {
    const { data } = await agent.app.bsky.draft.getDrafts({ limit: 100, cursor });
    drafts.push(...data.drafts);
    cursor = data.cursor;
  } while (cursor);
  return drafts;
}

export async function bskyDrafts(agent: Agent) {
  return (await draftViews(agent)).map(fromBskyDraft);
}

export async function bskySaveDraft(
  agent: Agent,
  saved: SavedDraft,
  quoted: Post | undefined,
  interactions: PostInteractions,
  id: string | undefined,
): Promise<ServerDraft | null> {
  const draft = toBskyDraft(saved, quoted, interactions);
  if (!draft) return null;
  // updateDraft ignores an id the server no longer holds, such as one deleted in another app, so a draft that is
  // gone is written anew. The lexicon has no single-draft lookup, hence the list.
  const held = id !== undefined && (await draftViews(agent)).some((view) => view.id === id);
  if (held) await agent.app.bsky.draft.updateDraft({ draft: { id, draft } });
  const serverId = held ? id : (await agent.app.bsky.draft.createDraft({ draft })).data.id;
  const now = new Date().toISOString();
  return fromBskyDraft({ id: serverId, draft, createdAt: now, updatedAt: now });
}

export async function bskyDeleteDraft(agent: Agent, id: string) {
  await agent.app.bsky.draft.deleteDraft({ id });
}
