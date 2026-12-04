import { useMutation, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';

import { useAccountScope } from '@/auth/session';
import { toInteractionRequest, type ApInteractionRequest } from '@/model/adapters/ap';
import type { InteractionRequest, Notification, RequestedInteraction } from '@/model/post';

import { getMasto } from '../clients';
import { keys } from '../keys';
import { handlesError, toastFailure } from '../mutation-meta';
import { usePagedList } from '../paged-list';
import { PAGE_SIZE } from '../pagination';
import { useServerFeature } from './server';

type ListParams = { statusId?: string; favourites?: boolean; replies?: boolean; reblogs?: boolean; limit: number };

// masto does not type these GoToSocial endpoints; its client turns the property chain into the path.
type RequestsClient = {
  interactionRequests: {
    list(params: ListParams): AsyncIterable<ApInteractionRequest[]> & PromiseLike<ApInteractionRequest[]>;
    $select(id: string): { authorize(): Promise<ApInteractionRequest>; reject(): Promise<ApInteractionRequest> };
  };
};

// The most GoToSocial returns in one page.
const LOOKUP_LIMIT = 80;

const requestsOf = (account: string) => (getMasto(account).v1 as unknown as RequestsClient).interactionRequests;

const listKey = (account: string) => keys.accountList(account, 'interaction-requests');
const lookupsKey = (account: string) => keys.accountList(account, 'interaction-request');

export function useInteractionRequests() {
  const account = useAccountScope();
  return usePagedList(listKey(account), () => requestsOf(account).list({ limit: PAGE_SIZE }), toInteractionRequest, !!useServerFeature('interactionPolicies'));
}

// GoToSocial gives no count, so there is one only once a page shorter than a full one has ended the list.
export const pendingCount = (pages: InteractionRequest[][] | undefined) =>
  pages && pages.at(-1)!.length < PAGE_SIZE ? pages.flat().length : undefined;

export const useInteractionRequestCount = () => pendingCount(useInteractionRequests().data?.pages);

// A pending reply notification carries the reply; the others carry the post they target.
export const requestTarget = (n: Notification, interaction: RequestedInteraction) =>
  interaction === 'reply' ? n.post?.replyTo?.id : n.post?.id;

export const isRequestOf = (n: Notification, interaction: RequestedInteraction) => (r: InteractionRequest) =>
  r.interaction === interaction && r.author.id === n.author.id && (interaction !== 'reply' || r.reply?.id === n.post?.id);

// A notification does not carry its request's id, so the request is looked up among those on the post. Null once answered.
export function useNotificationRequest(n: Notification, interaction: RequestedInteraction) {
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

export function useAnswerRequest(request: InteractionRequest) {
  const account = useAccountScope();
  const queryClient = useQueryClient();
  const list = listKey(account);
  return useMutation({
    meta: handlesError,
    mutationFn: (approve: boolean) => {
      const selected = requestsOf(account).$select(request.id);
      return approve ? selected.authorize() : selected.reject();
    },
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: list });
      const previous = queryClient.getQueryData<InfiniteData<InteractionRequest[]>>(list);
      queryClient.setQueryData<InfiniteData<InteractionRequest[]>>(
        list,
        (old) => old && { ...old, pages: old.pages.map((page) => page.filter((r) => r.id !== request.id)) },
      );
      return { previous };
    },
    onError: (error, approve, context) => {
      if (context?.previous) queryClient.setQueryData(list, context.previous);
      toastFailure(approve ? 'notifications.pending.acceptFailed' : 'notifications.pending.rejectFailed', error);
    },
    onSuccess: (answered) => {
      const updated = toInteractionRequest(answered);
      queryClient.setQueriesData<InteractionRequest | null>({ queryKey: lookupsKey(account) }, (old) => (old?.id === updated.id ? updated : old));
      queryClient.invalidateQueries({ queryKey: keys.status(account, request.post.id) });
      queryClient.invalidateQueries({ queryKey: keys.thread(account, request.post.id) });
    },
  });
}
