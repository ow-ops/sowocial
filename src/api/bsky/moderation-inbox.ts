import { AtUri, type Agent, type ToolsOzoneInboxDefs, type ToolsOzoneInboxGetActionedSubject, type ToolsOzoneInboxListReports } from '@atproto/api';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { resolveServices, splitService } from '@/auth/bsky-services';
import { useAccountScope } from '@/auth/session';
import { accountPath } from '@/hooks/use-open-account';
import { t } from '@/i18n';
import { contentToText } from '@/model/content';
import type { Post } from '@/model/post';

import { getAgent, getBskySession } from '../clients';
import { keys } from '../keys';
import { handlesError, toastFailure } from '../mutation-meta';
import { hydratePosts } from './notification-page';

const PAGE = 50;
const GET_PROFILES_LIMIT = 25;

export type InboxReport = ToolsOzoneInboxListReports.ReportView;
export type ActionedSubject = ToolsOzoneInboxDefs.SubjectView;
export type SubjectDetail = ToolsOzoneInboxGetActionedSubject.OutputSchema;
type SubjectRef = ActionedSubject['subject'];

// Lists and account status come from the account's moderation service; a subject is asked of the service that acted on it.
const moderationAgent = (account: string, src?: string) => {
  const { did, type } = splitService(resolveServices(getBskySession(account)).moderation);
  return getAgent(account).withProxy(type, src ?? did);
};

export const subjectId = (subject: SubjectRef) =>
  'did' in subject && typeof subject.did === 'string' ? subject.did : 'uri' in subject && typeof subject.uri === 'string' ? subject.uri : undefined;

export type SubjectKind = 'account' | 'post' | 'message' | 'content';

export function subjectKind(subject: InboxReport['subject']): SubjectKind {
  if (subject.$type.startsWith('chat.bsky.')) return 'message';
  if ('did' in subject) return 'account';
  if ('uri' in subject && typeof subject.uri === 'string' && subject.uri.includes('/app.bsky.feed.post/')) return 'post';
  return 'content';
}

const ACTIONS = [
  'contentRemoved',
  'contentRestored',
  'accountSuspended',
  'accountTakedown',
  'accountRestored',
  'labelApplied',
  'labelRemoved',
  'communicationSent',
  'reportingRestricted',
  'credentialsRevoked',
] as const;

// Public action types this app names; anything else is shown as an action taken.
export const actionName = (type: string) => ((ACTIONS as readonly string[]).includes(type) ? type : 'other') as (typeof ACTIONS)[number] | 'other';

const APPEALABLE = ['contentRemoved', 'accountSuspended', 'accountTakedown', 'labelApplied'];

const suspended = (detail: SubjectDetail) =>
  'did' in detail.subject && (detail.enforcement.state === 'takendown' || detail.enforcement.state === 'suspended');

// What an appeal points at, as Bluesky's app chooses it: the suspension of a suspended account, otherwise the latest
// decision still in force. A suspension missing from the history is appealed as a takedown.
export function appealTarget(detail: SubjectDetail) {
  const { actions } = detail;
  const action = suspended(detail)
    ? actions.find((a) => !a.reversedAt && a.type === (detail.enforcement.state === 'takendown' ? 'accountTakedown' : 'accountSuspended'))
    : actions.find((a) => !a.reversedAt && APPEALABLE.includes(a.type));
  if (action) return { $type: 'tools.ozone.inbox.appealActionedSubject#actionRef' as const, id: action.id };
  if (suspended(detail)) return { $type: 'tools.ozone.inbox.appealActionedSubject#takedownRef' as const };
  return undefined;
}

const APPEAL_ERRORS = {
  AlreadyAppealed: 'moderation.inbox.alreadyAppealed',
  NotAppealable: 'moderation.inbox.notAppealable',
  AppealWindowExpired: 'moderation.inbox.appealClosed',
} as const;

// The server's reason when it refuses an appeal, in words.
export function appealError(error: Error) {
  const name = (error as { error?: string }).error;
  return name && name in APPEAL_ERRORS ? new Error(t(APPEAL_ERRORS[name as keyof typeof APPEAL_ERRORS])) : error;
}

export function useAccountStanding() {
  const account = useAccountScope();
  return useQuery({
    queryKey: [...keys.bskyModerationInbox(account), 'status'],
    queryFn: async () => (await moderationAgent(account).tools.ozone.inbox.getAccountStatus()).data,
  });
}

// What a report row names: the account's handle, or a post's text and author. A removed post keeps only its author.
export type ReportedSubject = { handle?: string; text?: string; href?: ReturnType<typeof accountPath> | `/post/${string}` };

const authorDid = (subject: InboxReport['subject']) => {
  const kind = subjectKind(subject);
  const id = subjectId(subject);
  return kind === 'account' ? id : kind === 'post' && id ? new AtUri(id).hostname : undefined;
};

export type YourReport = InboxReport & { about: ReportedSubject };

export function reportedSubject(subject: InboxReport['subject'], posts: Map<string, Post>, handles: Map<string, string>): ReportedSubject {
  const did = authorDid(subject);
  const handle = did ? handles.get(did) : undefined;
  if (subjectKind(subject) === 'account') return { handle, href: did ? accountPath(did) : undefined };
  const post = posts.get(subjectId(subject) ?? '');
  if (!post) return { handle };
  return { handle: post.author.handle, text: contentToText(post.content) || undefined, href: `/post/${post.id}` as const };
}

async function handlesOf(agent: Agent, dids: (string | undefined)[]) {
  const unique = [...new Set(dids.filter((did): did is string => !!did))];
  const batches: string[][] = [];
  for (let i = 0; i < unique.length; i += GET_PROFILES_LIMIT) batches.push(unique.slice(i, i + GET_PROFILES_LIMIT));
  const results = await Promise.all(batches.map((actors) => agent.getProfiles({ actors })));
  return new Map(results.flatMap(({ data }) => data.profiles.map((p) => [p.did, p.handle] as const)));
}

export function useYourReports() {
  const account = useAccountScope();
  return useInfiniteQuery({
    queryKey: [...keys.bskyModerationInbox(account), 'reports'],
    queryFn: async ({ pageParam }) => {
      const { data } = await moderationAgent(account).tools.ozone.inbox.listReports({ limit: PAGE, cursor: pageParam });
      const agent = getAgent(account);
      const subjects = data.reports.map((r) => r.subject);
      const [posts, handles] = await Promise.all([
        hydratePosts(agent, subjects.map((s) => (subjectKind(s) === 'post' ? subjectId(s) : undefined))),
        handlesOf(agent, subjects.map(authorDid)),
      ]);
      return { ...data, reports: data.reports.map((report): YourReport => ({ ...report, about: reportedSubject(report.subject, posts, handles) })) };
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.reports.length ? last.cursor : undefined),
    select: (data) => ({ ...data, pages: data.pages.map((page) => page.reports) }),
  });
}

export function useActionedSubjects() {
  const account = useAccountScope();
  return useInfiniteQuery({
    queryKey: [...keys.bskyModerationInbox(account), 'subjects'],
    queryFn: async ({ pageParam }) => (await moderationAgent(account).tools.ozone.inbox.listActionedSubjects({ limit: PAGE, cursor: pageParam })).data,
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.subjects.length ? last.cursor : undefined),
    select: (data) => ({ ...data, pages: data.pages.map((page) => page.subjects) }),
  });
}

export function useActionedSubject(src: string, subject: string) {
  const account = useAccountScope();
  return useQuery({
    queryKey: [...keys.bskyModerationInbox(account), 'subject', src, subject],
    queryFn: async () => (await moderationAgent(account, src).tools.ozone.inbox.getActionedSubject({ subject })).data,
  });
}

export function useAppeal(detail: SubjectDetail) {
  const account = useAccountScope();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (reason: string) => {
      try {
        await moderationAgent(account, detail.src).tools.ozone.inbox.appealActionedSubject({ subject: detail.subject, reason, action: appealTarget(detail) });
      } catch (error) {
        throw appealError(error as Error);
      }
    },
    meta: handlesError,
    onError: (error) => toastFailure('moderation.inbox.appealFailed', error),
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.bskyModerationInbox(account) }),
  });
}
