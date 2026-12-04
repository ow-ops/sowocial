import type { Agent } from '@atproto/api';

import { resolveServices } from '@/auth/bsky-services';
import type { BskySession } from '@/auth/types';
import { t } from '@/i18n';
import { pageOf } from '@/model/page';
import { bskyRecordLink } from '@/utils/links';
import { actionFields } from '../cache';
import { BSKY_CAPABILITIES } from '../backend/capabilities';
import type { Backend } from '../backend/types';
import { bskyBookmarksPage, bskySetBookmark } from './bookmarks';
import { bskyDeleteDraft, bskyDrafts, bskySaveDraft } from './drafts';
import { runToggle, reserveToggle } from './interactions';
import {
  bskyCreateList,
  bskyDeleteList,
  bskyList,
  bskyListCandidates,
  bskyListMembers,
  bskyListTimelinePage,
  bskyLists,
  bskyRenameList,
  bskyResolveUrl,
  bskySetListMember,
} from './lists';
import { bskyNotificationPage } from './notification-page';
import { createBskyPost } from './post';
import { bskyEditableProfile, bskySetPinned, bskyUpdateProfile } from './profile-edit';
import {
  bskyAuthorFeedPage,
  bskyFollowPages, bskyInteractionPages,
  bskyPinnedPost,
  bskyPost,
  bskyProfile,
  bskyRelationship,
  bskySearch,
  bskyThread,
  bskyTimelinePage,
  bskyUpdateRelationship,
} from './read';
import { createBskyReport } from './report';
import { bskyActorStarterPacks, bskyCreateStarterPack, bskyDeleteStarterPack, bskyFollowMembers, bskyStarterPack } from './starter-packs';
import { bskySuggestedFollows } from './suggestions';
import { checkVideoLimits } from './video';

const FOLLOW_PAGE_SIZE = 40;

const unavailable = () => new Error(t('status.actions.unavailable'));

export function createBskyBackend(session: BskySession, agent: Agent): Backend {
  return {
    protocol: 'bsky',
    capabilities: BSKY_CAPABILITIES,
    timelinePage: (timeline, cursor) => bskyTimelinePage(agent, timeline, cursor),
    getPost: (id) => bskyPost(agent, id),
    getThread: (id) => bskyThread(agent, id),
    reserveAction: (post, action) =>
      post.protocol === 'bsky' && action !== 'bookmark' ? reserveToggle(post, action) : !post.viewer[actionFields[action].flag],
    postAction: async (post, action, on) => {
      if (post.protocol !== 'bsky') throw unavailable();
      if (action === 'bookmark') {
        await bskySetBookmark(agent, post, on);
        return (current) => current;
      }
      const uri = await runToggle(agent, post, action, on);
      const { flag, uri: field } = actionFields[action];
      return (current) => (current.viewer[flag] ? { ...current, viewer: { ...current.viewer, [field]: uri } } : current);
    },
    deletePost: async (post) => {
      if (post.protocol !== 'bsky') throw unavailable();
      await agent.deletePost(post.uri);
    },
    profile: (id) => bskyProfile(agent, id),
    findByHandle: (handle) => bskyProfile(agent, handle).catch(() => null),
    profilePosts: async (id, filter, cursor) => (filter === 'pinned' ? pageOf(await bskyPinnedPost(agent, id), undefined) : bskyAuthorFeedPage(agent, id, filter, cursor)),
    follows: (id, kind) => bskyFollowPages(agent, id, kind, FOLLOW_PAGE_SIZE),
    interactions: (id, kind) => bskyInteractionPages(agent, id, kind, FOLLOW_PAGE_SIZE),
    relationship: (id) => bskyRelationship(agent, id),
    setRelationship: (id, change) => bskyUpdateRelationship(agent, id, change),
    setNotify: async (id, { posts, replies }) => {
      await agent.app.bsky.notification.putActivitySubscription({ subject: id, activitySubscription: { post: posts, reply: replies } });
    },
    search: (q, filters) => bskySearch(agent, q, filters),
    resolvesUrl: (url) => bskyRecordLink(url) !== null,
    resolveUrl: (url) => bskyResolveUrl(agent, url),
    notificationsPage: (filter, cursor) => bskyNotificationPage(agent, filter, cursor),
    unreadNotifications: async () => (await agent.countUnreadNotifications({})).data.count,
    post: async ({ status, quote, media, onVideoProgress, language, idempotencyKey, bsky }, signal) => {
      const { parent, replyRef, video, label, interactions } = bsky ?? {};
      if (quote && quote.protocol !== 'bsky') throw unavailable();
      if (parent && parent.protocol !== 'bsky') throw unavailable();
      const created = await createBskyPost(
        agent,
        { text: status, parent, replyRef, quote, media, video, pds: session.pds, onVideoProgress, language, label, interactions, rkey: idempotencyKey },
        signal,
      );
      return { kind: 'indexing', ref: { uri: created.uri, cid: created.cid } };
    },
    checkVideo: (video) => checkVideoLimits(agent, video),
    setPinned: async (post, pinned) => {
      if (post.protocol !== 'bsky') throw unavailable();
      await bskySetPinned(agent, post, pinned);
    },
    editableProfile: () => bskyEditableProfile(agent),
    updateProfile: (edit) => bskyUpdateProfile(agent, edit),
    bookmarksPage: (cursor) => bskyBookmarksPage(agent, cursor),
    suggestedFollows: () => bskySuggestedFollows(agent),
    lists: () => bskyLists(agent),
    list: (id) => bskyList(agent, id),
    listTimelinePage: (id, cursor) => bskyListTimelinePage(agent, id, cursor),
    listMembers: (id) => bskyListMembers(agent, id),
    createList: (settings) => bskyCreateList(agent, settings),
    updateList: (id, settings) => bskyRenameList(agent, id, settings),
    deleteList: (id) => bskyDeleteList(agent, id),
    setListMember: (id, accountId, member) => bskySetListMember(agent, id, accountId, member),
    listCandidates: (q) => bskyListCandidates(agent, q),
    starterPack: (id) => bskyStarterPack(agent, id),
    actorStarterPacks: (actor) => bskyActorStarterPacks(agent, actor),
    createStarterPack: (input) => bskyCreateStarterPack(agent, input),
    deleteStarterPack: (pack) => bskyDeleteStarterPack(agent, pack),
    followStarterPack: async (pack, onProgress) => {
      if (!pack.list) throw unavailable();
      return bskyFollowMembers(agent, pack.list, onProgress);
    },
    // Bluesky packs keep their people in a list, edited on the list screens, and nobody can leave one.
    updateStarterPack: async () => {
      throw unavailable();
    },
    setStarterPackMember: async () => {
      throw unavailable();
    },
    revokeStarterPack: async () => {
      throw unavailable();
    },
    featuringStarterPacks: async () => {
      throw unavailable();
    },
    serverDrafts: () => bskyDrafts(agent),
    saveServerDraft: (draft, quoted, interactions, id) => bskySaveDraft(agent, draft, quoted, interactions, id),
    deleteServerDraft: (id) => bskyDeleteDraft(agent, id),
    report: async ({ accountId, statusIds, comment, category, post }) => {
      const { moderation } = resolveServices(session);
      const [statusId] = statusIds ?? [];
      if (!statusId) {
        await createBskyReport(agent, category, comment, { did: accountId }, moderation);
        return;
      }
      const target = post ?? (await bskyPost(agent, statusId));
      if (target.protocol !== 'bsky') throw unavailable();
      await createBskyReport(agent, category, comment, { uri: target.uri, cid: target.cid }, moderation);
    },
  };
}
