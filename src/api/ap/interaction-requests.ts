import { useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query';

import { useAccountScope } from '@/auth/session';
import { toInteractionRequest } from '@/model/adapters/ap';
import type { InteractionRequest, Notification, Interaction } from '@/model/post';
import { runChunked } from '@/utils/chunked';

import { getMasto } from '../clients';
import { keys } from '../keys';
import { handlesError, toastFailure } from '../mutation-meta';
import { editPages, usePagedList } from '../paged-list';
import { PAGE_SIZE } from '../pagination';
import { gts } from './gts';
import { useServerFeature } from './server';

// The most GoToSocial returns in one page.
const LOOKUP_LIMIT = 80;

const requestsOf = (account: string) => gts(getMasto(account)).interactionRequests;

const listKey = (account: string) => keys.accountList(account, 'interaction-requests');
const lookupsKey = (account: string) => keys.accountList(account, 'interaction-request');

// An answered request stays cached until the list loads again, so each page keeps the length the server gave it.
function useRequestList<S>(select: (data: InfiniteData<InteractionRequest[]>) => S) {
  const account = useAccountScope();
  return usePagedList(
    listKey(account),
    () => requestsOf(account).list({ limit: PAGE_SIZE }),
    toInteractionRequest,
    !!useServerFeature('interactionPolicies'),
    select,
  );
}

const unanswered = (data: InfiniteData<InteractionRequest[]>) => ({ ...data, pages: data.pages.map((page) => page.filter((r) => !r.outcome)) });

export const useInteractionRequests = () => useRequestList(unanswered);

// GoToSocial gives no count: until a page shorter than a full one ends the list, there may be more than those loaded.
export const pendingCount = (pages: InteractionRequest[][]) => ({
  count: pages.flat().filter((r) => !r.outcome).length,
  more: pages.at(-1)!.length >= PAGE_SIZE,
});

export const useInteractionRequestCount = () => useRequestList((data) => pendingCount(data.pages)).data;

// A pending reply notification carries the reply; the others carry the post they target.
export const requestTarget = (n: Notification, interaction: Interaction) =>
  interaction === 'reply' ? n.post?.replyTo?.id : n.post?.id;

export const isRequestOf = (n: Notification, interaction: Interaction) => (r: InteractionRequest) =>
  r.interaction === interaction && r.author.id === n.author.id && (interaction !== 'reply' || r.reply?.id === n.post?.id);

// A notification does not carry its request's id, so the request is looked up among those on the post. Null once answered.
export function useNotificationRequest(n: Notification, interaction: Interaction) {
  const account = useAccountScope();
  // The notification id stands for the notification and its interaction.
  // eslint-disable-next-line @tanstack/query/exhaustive-deps
  return useQuery({
    queryKey: [...lookupsKey(account), n.id],
    queryFn: async () => {
      const requests = await requestsOf(account).list({
        statusId: requestTarget(n, interaction),
        favourites: interaction === 'favourite',
        replies: interaction === 'reply',
        reblogs: interaction === 'reblog',
        limit: LOOKUP_LIMIT,
      });
      return requests.map(toInteractionRequest).find(isRequestOf(n, interaction)) ?? null;
    },
    enabled: !!useServerFeature('interactionPolicies'),
  });
}

export const markAnswered =
  (id: string, accept: boolean) =>
  (page: InteractionRequest[]): InteractionRequest[] =>
    page.map((r) => (r.id === id ? { ...r, outcome: accept ? 'accepted' : 'rejected' } : r));

const answer = (account: string, id: string, accept: boolean) => {
  const selected = requestsOf(account).$select(id);
  return accept ? selected.authorize() : selected.reject();
};

// The notification row's lookup and the post's reply/boost state follow an answer.
function afterAnswer(queryClient: QueryClient, account: string, request: InteractionRequest, answered: Awaited<ReturnType<typeof answer>>) {
  const updated = toInteractionRequest(answered);
  queryClient.setQueriesData<InteractionRequest | null>({ queryKey: lookupsKey(account) }, (old) => (old?.id === updated.id ? updated : old));
  queryClient.invalidateQueries({ queryKey: keys.status(account, request.post.id) });
  queryClient.invalidateQueries({ queryKey: keys.thread(account, request.post.id) });
}

export function useAnswerRequest(request: InteractionRequest) {
  const account = useAccountScope();
  const queryClient = useQueryClient();
  const list = listKey(account);
  return useMutation({
    meta: handlesError,
    mutationFn: (accept: boolean) => answer(account, request.id, accept),
    onMutate: (accept) => editPages(queryClient, list, markAnswered(request.id, accept)),
    onError: (error, accept, context) => {
      if (context?.previous) queryClient.setQueryData(list, context.previous);
      toastFailure(accept ? 'common.request.acceptFailed' : 'common.request.rejectFailed', error);
    },
    onSuccess: (answered) => afterAnswer(queryClient, account, request, answered),
  });
}

type AnswerAll = { requests: InteractionRequest[]; accept: boolean; onProgress: (done: number, total: number) => void };

// GoToSocial answers one request at a time. Each is marked as it is answered, so a run that stops halfway keeps those.
export function useAnswerAll() {
  const account = useAccountScope();
  const queryClient = useQueryClient();
  const list = listKey(account);
  return useMutation({
    meta: handlesError,
    mutationFn: ({ requests, accept, onProgress }: AnswerAll) =>
      runChunked(
        requests,
        async (request) => {
          afterAnswer(queryClient, account, request, await answer(account, request.id, accept));
          // A next page fetched meanwhile would bring the request back unanswered, so it is cancelled first.
          await editPages(queryClient, list, markAnswered(request.id, accept));
        },
        onProgress,
      ),
    onError: (error, { accept }) => toastFailure(accept ? 'notifications.pending.acceptAllFailed' : 'notifications.pending.rejectAllFailed', error),
    onSettled: () => queryClient.invalidateQueries({ queryKey: list }),
  });
}
