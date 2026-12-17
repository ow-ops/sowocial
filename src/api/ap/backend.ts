import type { mastodon } from 'masto';

import type { ApSession } from '@/auth/types';
import { t } from '@/i18n';
import { RENDERED_NOTIFICATION_TYPES, toAuthor, toNotification, toPost } from '@/model/adapters/ap';
import { pageOf } from '@/model/page';
import type { Post } from '@/model/post';
import { prefsStore } from '@/prefs/store';
import { fullHandle } from '@/utils/acct';
import { looksLikeFediverseUrl, sameUrl } from '@/utils/links';

import { actionFields } from '../cache';
import { AP_CAPABILITIES } from '../backend/capabilities';
import type { Backend, UserList } from '../backend/types';
import type { Masto } from '../clients';
import type { NotificationFilter, Timeline } from '../keys';
import { PAGE_SIZE } from '../pagination';
import {
  apActorStarterPacks,
  apCreateStarterPack,
  apFeaturingStarterPacks,
  apFollowStarterPack,
  apRevokeStarterPack,
  apSetStarterPackMember,
  apStarterPack,
  apUpdateStarterPack,
} from './collections';
import { toPollParams } from './poll';
import { toEditableProfile, toProfileSettings, updateApProfile } from './profile';
import { isScheduled } from './scheduled';
import { handleStartsWith, partialHandle, uniqueAccounts } from './account-search';
import { fediverseSearchQuery, hasPostFilters } from './search-query';
import { gts } from './gts';
import { homeParams } from './home-filters';
import { featuresOf, loadServer, serverFeatures } from './server-detect';
import { uploadMedia } from './upload';

const FOLLOW_PAGE_SIZE = 40;
// Mastodon's limit, for servers that do not report theirs.
const DEFAULT_MAX_FIELDS = 4;

const NOTIFICATION_TYPES: Record<NotificationFilter, mastodon.v1.NotificationType[] | undefined> = {
  all: undefined,
  mentions: ['mention'],
  follows: ['follow', 'follow_request'],
};

const PROFILE_PARAMS = {
  posts: { excludeReplies: true },
  replies: {},
  media: { onlyMedia: true },
  pinned: { pinned: true },
} as const;

const toList = ({ id, title, repliesPolicy, exclusive }: mastodon.v1.List): UserList => ({ id, title, repliesPolicy, exclusive });

const unavailable = () => new Error(t('status.actions.unavailable'));

async function* mapPages<T, R>(pages: AsyncIterable<T[]>, convert: (item: T) => R): AsyncGenerator<R[]> {
  for await (const page of pages) yield page.map(convert);
}

export async function fetchTimelinePage(masto: Masto, timeline: Timeline, params: { maxId?: string; minId?: string }) {
  const { timelines } = masto.v1;
  const page = { limit: PAGE_SIZE, ...params };
  const filters = timeline === 'home' && (await serverFeatures(masto))?.homeFilters ? homeParams(prefsStore.getState()) : undefined;
  const statuses = await (timeline === 'home'
    ? timelines.home.list({ ...page, ...filters })
    : timeline === 'local'
      ? timelines.public.list({ ...page, local: true })
      : timeline === 'public'
        ? timelines.public.list({ ...page, local: false })
        : timelines.tag.$select(timeline.tag).list(page));
  return statuses.map(toPost);
}

// Without the theme list, the profile keeps its theme and the rest stays editable.
async function webThemes(masto: Masto) {
  try {
    return await gts(masto).accounts.themes.list();
  } catch {
    return [];
  }
}

const postPage = (posts: Post[]) => pageOf(posts, posts.at(-1)?.cursor);

export function createApBackend(session: ApSession, masto: Masto): Backend {
  return {
    protocol: 'ap',
    capabilities: AP_CAPABILITIES,
    timelinePage: async (timeline, cursor) => postPage(await fetchTimelinePage(masto, timeline, { maxId: cursor })),
    getPost: async (id) => toPost(await masto.v1.statuses.$select(id).fetch()),
    getThread: async (id) => {
      const { ancestors, descendants } = await masto.v1.statuses.$select(id).context.fetch();
      return { ancestors: ancestors.map(toPost), descendants: descendants.map(toPost) };
    },
    reserveAction: (post, action) => !post.viewer[actionFields[action].flag],
    postAction: async (post, action, on) => {
      if (post.protocol !== 'ap') throw unavailable();
      const s = masto.v1.statuses.$select(post.id);
      const result = await (() => {
        switch (action) {
          case 'favourite':
            return on ? s.favourite() : s.unfavourite();
          case 'reblog':
            return on ? s.reblog() : s.unreblog();
          case 'bookmark':
            return on ? s.bookmark() : s.unbookmark();
        }
      })();
      // Reblogging returns the new wrapper status; the original is inside it.
      const updated = toPost(result.reblog?.id === post.id ? result.reblog : result);
      return () => updated;
    },
    deletePost: async (post) => {
      await masto.v1.statuses.$select(post.id).remove();
    },
    profile: async (id) => toAuthor(await masto.v1.accounts.$select(id).fetch()),
    profilePosts: async (id, filter, cursor) => {
      // Mastodon 4.6 can leave private mentions out of profiles.
      const excludeDirect = (await serverFeatures(masto))?.excludeDirect || undefined;
      const statuses = await masto.v1.accounts.$select(id).statuses.list({ limit: PAGE_SIZE, maxId: cursor, excludeDirect, ...PROFILE_PARAMS[filter] });
      return postPage(statuses.map(toPost));
    },
    follows: (id, kind) => mapPages(masto.v1.accounts.$select(id)[kind].list({ limit: FOLLOW_PAGE_SIZE }), toAuthor),
    interactions: (id, kind) => {
      const status = masto.v1.statuses.$select(id);
      return mapPages(kind === 'likes' ? status.favouritedBy.list() : status.rebloggedBy.list(), toAuthor);
    },
    relationship: async (id) => (await masto.v1.accounts.relationships.fetch({ id: [id] }))[0] ?? null,
    setNotify: async (id, { posts }) => {
      await masto.v1.accounts.$select(id).follow({ notify: posts });
    },
    setRelationship: (id, change, options) => {
      const account = masto.v1.accounts.$select(id);
      return change === 'mute' && options ? account.mute(options) : account[change]();
    },
    search: async (q, filters) => {
      const server = await serverFeatures(masto);
      const partial = partialHandle(q);
      const [people, posts, byUsername] = await Promise.all([
        masto.v2.search.list({ q, resolve: true, limit: 20 }),
        hasPostFilters(filters)
          ? masto.v2.search.list({ q: fediverseSearchQuery(q, filters, server), type: 'statuses', resolve: true, limit: 20 })
          : undefined,
        partial ? masto.v2.search.list({ q: partial.username, type: 'accounts', limit: 40 }) : undefined,
      ]);
      const host = new URL(session.instance).host;
      const typed = partial && byUsername ? byUsername.accounts.filter((a) => handleStartsWith(a, partial.prefix, host)) : [];
      return {
        accounts: uniqueAccounts([...people.accounts, ...typed]).map(toAuthor),
        hashtags: people.hashtags,
        statuses: (posts ?? people).statuses.map(toPost),
      };
    },
    findByHandle: async (handle) => {
      const { accounts } = await masto.v2.search.list({ q: handle, resolve: true, limit: 20 });
      const host = new URL(session.instance).host;
      return accounts.map(toAuthor).find((a) => fullHandle(a.handle, host).toLowerCase() === handle.toLowerCase()) ?? null;
    },
    resolvesUrl: looksLikeFediverseUrl,
    resolveUrl: async (url, signal) => {
      const result = await masto.v2.search.list({ q: url, resolve: true, limit: 1 }, { requestInit: { signal } });
      // Full-text search can answer with a post that merely contains the URL.
      const status = result.statuses.find((s) => sameUrl(s.url, url) || sameUrl(s.uri, url));
      if (status) return { type: 'status', id: status.id };
      const account = result.accounts.find((a) => sameUrl(a.url, url));
      if (account) return { type: 'account', id: account.id };
      return null;
    },
    notificationsPage: async (filter, cursor) => {
      const supportedTypes = (await serverFeatures(masto))?.notificationFallback ? RENDERED_NOTIFICATION_TYPES : undefined;
      const notifications = await masto.v1.notifications.list({ limit: PAGE_SIZE, maxId: cursor, types: NOTIFICATION_TYPES[filter], supportedTypes });
      return pageOf(notifications.map(toNotification), notifications.at(-1)?.id);
    },
    unreadNotifications: async () => 0,
    post: async (draft, signal) => {
      const { media, editId, quote, poll, idempotencyKey, status, spoilerText, visibility, inReplyToId, language, sensitive } = draft;
      const { gts, keepMediaIds = [], mediaAttributes } = draft.ap ?? {};
      const params = { status, spoilerText, visibility, inReplyToId, language, sensitive };
      const uploaded = await Promise.all(media.map((m) => uploadMedia(masto, session, m, signal)));
      const mediaIds = [...keepMediaIds, ...uploaded];
      if (editId) {
        // Servers delete the poll when an edit omits it.
        const edited = await masto.v1.statuses
          .$select(editId)
          .update(poll ? { status, spoilerText, poll: toPollParams(poll) } : { status, spoilerText, mediaIds, mediaAttributes }, { requestInit: { signal } });
        return { kind: 'edited', post: toPost(edited) };
      }
      // A new post takes no media attributes, so a re-drafted attachment's description is updated on its own.
      await Promise.all((mediaAttributes ?? []).map(({ id, description }) => masto.v1.media.$select(id).update({ description }, { requestInit: { signal } })));
      // masto sends unknown keys through, so GoToSocial's extra fields need no wrapper.
      const created = await masto.v1.statuses.create(
        poll
          ? { ...params, quotedStatusId: quote?.id, poll: toPollParams(poll), ...gts }
          : { ...params, quotedStatusId: quote?.id, mediaIds, ...gts },
        { requestInit: { signal, ...(idempotencyKey && { headers: { 'Idempotency-Key': idempotencyKey } }) } },
      );
      if (isScheduled(created)) return { kind: 'scheduled' };
      return { kind: 'created', reply: !!created.inReplyToId, id: created.id };
    },
    checkVideo: async () => {
      throw unavailable();
    },
    report: async ({ accountId, statusIds, comment, forward, category }) => {
      await masto.v1.reports.create({ accountId, statusIds, comment, forward, category });
    },
    editableProfile: async () => {
      const server = await loadServer(masto).catch(() => undefined);
      const features = server && featuresOf(server);
      const accounts = server?.instance?.configuration.accounts as { maxProfileFields?: number } | undefined;
      const maxFields = accounts?.maxProfileFields ?? DEFAULT_MAX_FIELDS;
      if (features?.profileApi) {
        return { ...toEditableProfile(await masto.v1.profile.fetch(), features.profileTabs), maxFields, imagesRemovable: true };
      }
      const credentials = await masto.v1.accounts.verifyCredentials();
      const { displayName, source, avatar, header, locked, bot } = credentials;
      // GoToSocial omits empty descriptions.
      const { avatarDescription = '', headerDescription = '' } = credentials as { avatarDescription?: string; headerDescription?: string };
      const settings = toProfileSettings(credentials);
      return {
        ...(features?.imageDescriptions && { avatarAlt: avatarDescription, headerAlt: headerDescription }),
        displayName,
        note: source.note,
        avatar,
        header,
        locked: !!locked,
        bot: !!bot,
        fields: source.fields.map(({ name, value }) => ({ name, value })),
        maxFields,
        ...settings,
        ...(settings.web && { webThemes: await webThemes(masto) }),
        discoverableOnWeb: features?.software === 'gotosocial',
        imagesRemovable: !!features?.removableImages,
      };
    },
    updateProfile: async (edit) => updateApProfile(masto, session, edit, !!(await serverFeatures(masto))?.profileApi),
    bookmarksPage: async () => {
      throw unavailable();
    },
    suggestedFollows: async () => [],
    setPinned: async ({ id }, pinned) => {
      const s = masto.v1.statuses.$select(id);
      await (pinned ? s.pin() : s.unpin());
    },
    lists: async () => (await masto.v1.lists.list()).map(toList),
    list: async (id) => toList(await masto.v1.lists.$select(id).fetch()),
    listTimelinePage: async (id, cursor) =>
      postPage((await masto.v1.timelines.list.$select(id).list({ limit: PAGE_SIZE, maxId: cursor })).map(toPost)),
    // Limit 0 asks GoToSocial for every member in one response.
    listMembers: async (id) => (await masto.v1.lists.$select(id).accounts.list({ limit: 0 })).map(toAuthor),
    // masto's typings predate GoToSocial's replies policy, which it still serializes.
    createList: async (settings) => toList(await masto.v1.lists.create(settings)),
    updateList: async (id, settings) => toList(await masto.v1.lists.$select(id).update(settings)),
    deleteList: async (id) => {
      await masto.v1.lists.$select(id).remove();
    },
    setListMember: async (id, accountId, member) => {
      const accounts = masto.v1.lists.$select(id).accounts;
      await (member ? accounts.create({ accountIds: [accountId] }) : accounts.remove({ accountIds: [accountId] }));
    },
    listCandidates: async (q) => (await masto.v1.accounts.search.list({ q, following: true, limit: 10 })).map(toAuthor),
    starterPack: (id) => apStarterPack(masto, id),
    actorStarterPacks: (actor) => apActorStarterPacks(masto, actor),
    createStarterPack: (input) => apCreateStarterPack(masto, input),
    deleteStarterPack: async ({ id }) => {
      await masto.v1.collections.$select(id).remove();
    },
    followStarterPack: (pack, onProgress) => apFollowStarterPack(masto, session.accountId, pack, onProgress),
    updateStarterPack: (id, input) => apUpdateStarterPack(masto, id, input),
    setStarterPackMember: (pack, accountId, member) => apSetStarterPackMember(masto, pack, accountId, member),
    revokeStarterPack: (pack) => apRevokeStarterPack(masto, session.accountId, pack),
    featuringStarterPacks: (actor) => apFeaturingStarterPacks(masto, actor),
    serverDrafts: async () => {
      throw unavailable();
    },
    saveServerDraft: async () => {
      throw unavailable();
    },
    deleteServerDraft: async () => {
      throw unavailable();
    },
  };
}
