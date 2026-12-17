import type { Agent, ChatBskyConvoDefs } from '@atproto/api';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';

import { resolveServices, splitService } from '@/auth/bsky-services';
import { getBskyAgent } from '@/auth/bsky-loader';
import { useAccountScope } from '@/auth/session';
import { useAppActive } from '@/hooks/use-app-active';
import { isCurrentMember, toConvo, toMember, toMessage } from '@/model/adapters/bsky-chat';
import type { ChatConvo, ChatMessage } from '@/model/chat';
import { pageOf, type Page } from '@/model/page';

import { chatErrorMessage } from './chat-error';
import { useCapabilities } from '../backend';
import { getBskySession } from '../clients';
import { keys } from '../keys';
import { byPage, selectItems } from '../pagination';
import { handlesError, toastFailure } from '../mutation-meta';

const CONVO_PAGE = 30;
const MESSAGE_PAGE = 50;
const CONVO_POLL_MS = 20_000;
const MESSAGE_POLL_MS = 6_000;
const UNREAD_POLL_MS = 60_000;
// Bluesky caps a group at 100 members, so one page holds all of them.
const MEMBER_PAGE = 100;

const proxied = new WeakMap<Agent, { service: string; agent: Agent }>();

function chatAgent(agent: Agent, service: string) {
  const cached = proxied.get(agent);
  if (cached?.service === service) return cached.agent;
  const { did, type } = splitService(service);
  const chat = agent.withProxy(type, did);
  proxied.set(agent, { service, agent: chat });
  return chat;
}

async function call<T>(request: () => Promise<T>) {
  try {
    return await request();
  } catch (error) {
    throw new Error(chatErrorMessage(error), { cause: error });
  }
}

function useLive() {
  const focused = useIsFocused();
  const active = useAppActive();
  return focused && active;
}

function chatContext(account: string) {
  const session = getBskySession(account);
  return { agent: chatAgent(getBskyAgent(session), resolveServices(session).chat), did: session.accountId };
}

function useChatEnabled() {
  return useCapabilities().chat;
}

export function useBskyConvos() {
  const enabled = useChatEnabled();
  const live = useLive();
  const account = useAccountScope();
  return useInfiniteQuery({
    queryKey: keys.bskyConvos(account),
    queryFn: async ({ pageParam }) => {
      const { agent, did } = chatContext(account);
      const { data } = await call(() =>
        agent.chat.bsky.convo.listConvos({ limit: CONVO_PAGE, cursor: pageParam, status: 'accepted' }),
      );
      return pageOf(data.convos.map((c) => toConvo(c, did)), data.cursor);
    },
    enabled,
    refetchInterval: live ? CONVO_POLL_MS : false,
    ...byPage,
    select: selectItems,
  });
}

export function useBskyMessages(convoId: string) {
  const enabled = useChatEnabled();
  const live = useLive();
  const account = useAccountScope();
  return useInfiniteQuery({
    queryKey: keys.bskyMessages(account, convoId),
    queryFn: async ({ pageParam }) => {
      const { data } = await call(() =>
        chatContext(account).agent.chat.bsky.convo.getMessages({ convoId, limit: MESSAGE_PAGE, cursor: pageParam }),
      );
      return pageOf(data.messages.flatMap((view) => toMessage(view) ?? []), data.cursor);
    },
    enabled,
    refetchInterval: live ? MESSAGE_POLL_MS : false,
    ...byPage,
    select: selectItems,
  });
}

export function useBskyChatUnread() {
  const enabled = useChatEnabled();
  const appActive = useAppActive();
  const account = useAccountScope();
  return useQuery({
    queryKey: keys.bskyChatUnread(account),
    queryFn: async () => (await chatContext(account).agent.chat.bsky.convo.getUnreadCounts({})).data.unreadAcceptedConvos,
    enabled,
    retry: false,
    refetchInterval: appActive ? UNREAD_POLL_MS : false,
  });
}

function patchConvos(queryClient: QueryClient, account: string, update: (items: ChatConvo[]) => ChatConvo[]) {
  queryClient.setQueriesData<InfiniteData<Page<ChatConvo>>>({ queryKey: keys.bskyConvos(account) }, (data) => {
    if (!data) return data;
    return { ...data, pages: data.pages.map((page) => ({ ...page, items: update(page.items) })) };
  });
}

const replaceConvo = (convoId: string, update: (convo: ChatConvo) => ChatConvo) => (items: ChatConvo[]) =>
  items.map((c) => (c.id === convoId ? update(c) : c));

export function useSendBskyMessage(convoId: string) {
  const queryClient = useQueryClient();
  const account = useAccountScope();
  return useMutation({
    meta: handlesError,
    mutationFn: async ({ text, replyTo }: { text: string; replyTo?: string }) => {
      const message = { text, replyTo: replyTo ? { messageId: replyTo } : undefined };
      const { data } = await call(() => chatContext(account).agent.chat.bsky.convo.sendMessage({ convoId, message }));
      return toMessage(data) as ChatMessage;
    },
    onError: (error) => toastFailure('chat.sendFailed', error),
    onSuccess: (message) => {
      queryClient.setQueryData<InfiniteData<Page<ChatMessage>>>(keys.bskyMessages(account, convoId), (data) => {
        if (!data) return data;
        const [first = { items: [] }, ...rest] = data.pages;
        return { ...data, pages: [{ ...first, items: [message, ...first.items.filter((m) => m.id !== message.id)] }, ...rest] };
      });
      patchConvos(queryClient, account, replaceConvo(convoId, (c) => ({ ...c, lastMessage: message })));
    },
  });
}

export function useMarkBskyConvoRead(convoId: string) {
  const queryClient = useQueryClient();
  const account = useAccountScope();
  return useMutation({
    meta: handlesError,
    mutationFn: async (messageId: string) => {
      const { data } = await call(() => chatContext(account).agent.chat.bsky.convo.updateRead({ convoId, messageId }));
      return data.convo as ChatBskyConvoDefs.ConvoView;
    },
    onSuccess: () => {
      patchConvos(queryClient, account, replaceConvo(convoId, (c) => ({ ...c, unread: 0 })));
      queryClient.invalidateQueries({ queryKey: keys.bskyChatUnread(account) });
    },
    onError: (error) => console.warn('Marking the conversation read failed', error),
  });
}

export function useBskyConvo(convoId: string) {
  const enabled = useChatEnabled();
  const account = useAccountScope();
  return useQuery({
    queryKey: keys.bskyConvo(account, convoId),
    queryFn: async () => {
      const { agent, did } = chatContext(account);
      const { data } = await call(() => agent.chat.bsky.convo.getConvo({ convoId }));
      return toConvo(data.convo, did);
    },
    enabled,
  });
}

export function useBskyConvoMembers(convoId: string) {
  const enabled = useChatEnabled();
  const account = useAccountScope();
  return useQuery({
    queryKey: keys.bskyConvoMembers(account, convoId),
    queryFn: async () => {
      const { data } = await call(() =>
        chatContext(account).agent.chat.bsky.convo.getConvoMembers({ convoId, limit: MEMBER_PAGE }),
      );
      return data.members.filter(isCurrentMember).map(toMember);
    },
    enabled,
  });
}

function useGroupUpdated(convoId: string) {
  const queryClient = useQueryClient();
  const account = useAccountScope();
  return (view: ChatBskyConvoDefs.ConvoView) => {
    const convo = toConvo(view, chatContext(account).did);
    queryClient.setQueryData(keys.bskyConvo(account, convoId), convo);
    patchConvos(queryClient, account, replaceConvo(convoId, () => convo));
  };
}

export function useCreateBskyGroup() {
  const queryClient = useQueryClient();
  const account = useAccountScope();
  return useMutation({
    mutationFn: async (input: { name: string; members: string[] }) => {
      const { agent, did } = chatContext(account);
      const { data } = await call(() => agent.chat.bsky.group.createGroup(input));
      return toConvo(data.convo, did);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.bskyConvos(account) }),
  });
}

export function useStartBskyChat() {
  const account = useAccountScope();
  return useMutation({
    mutationFn: async (member: string) => {
      const { agent, did } = chatContext(account);
      const { data } = await call(() => agent.chat.bsky.convo.getConvoForMembers({ members: [member] }));
      return toConvo(data.convo, did);
    },
    meta: handlesError,
    onError: (error) => toastFailure('chat.startFailed', error),
  });
}

export function useRenameBskyGroup(convoId: string) {
  const account = useAccountScope();
  const updated = useGroupUpdated(convoId);
  return useMutation({
    mutationFn: async (name: string) =>
      (await call(() => chatContext(account).agent.chat.bsky.group.editGroup({ convoId, name }))).data.convo,
    onSuccess: updated,
  });
}

export function useBskyGroupMembership(convoId: string) {
  const queryClient = useQueryClient();
  const account = useAccountScope();
  const updated = useGroupUpdated(convoId);
  return useMutation({
    mutationFn: async ({ did, member }: { did: string; member: boolean }) => {
      const { agent } = chatContext(account);
      const input = { convoId, members: [did] };
      const request = () =>
        member ? agent.chat.bsky.group.addMembers(input) : agent.chat.bsky.group.removeMembers(input);
      return (await call(request)).data.convo;
    },
    // Stays pending until the members are refetched, so a row doesn't flip back to Add in between.
    onSuccess: (view) => {
      updated(view);
      return queryClient.invalidateQueries({ queryKey: keys.bskyConvoMembers(account, convoId) });
    },
  });
}

export function useLeaveBskyConvo(convoId: string) {
  const queryClient = useQueryClient();
  const account = useAccountScope();
  const updated = useGroupUpdated(convoId);
  return useMutation({
    mutationFn: async (lock: boolean) => {
      const { agent } = chatContext(account);
      if (lock) updated((await call(() => agent.chat.bsky.convo.lockConvo({ convoId }))).data.convo);
      return call(() => agent.chat.bsky.convo.leaveConvo({ convoId }));
    },
    onSuccess: () => {
      patchConvos(queryClient, account, (items) => items.filter((c) => c.id !== convoId));
      queryClient.removeQueries({ queryKey: keys.bskyConvo(account, convoId) });
    },
  });
}
