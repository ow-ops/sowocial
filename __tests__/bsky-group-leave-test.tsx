import { act, renderHook } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';

import { useLeaveBskyConvo } from '@/api/bsky/chat';

const mockCalls: string[] = [];
const mockConvo = {
  lockConvo: jest.fn(async () => {
    mockCalls.push('lock');
    return { data: { convo: { id: 'c1', rev: '2', members: [], muted: false, unreadCount: 0 } } };
  }),
  leaveConvo: jest.fn(async () => {
    mockCalls.push('leave');
    return { data: { convoId: 'c1', rev: '3' } };
  }),
};

jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('@/auth/session', () => ({ useAccountScope: () => 'did:plc:me' }));
jest.mock('@/auth/bsky-loader', () => ({
  getBskyAgent: () => ({ withProxy: () => ({ chat: { bsky: { convo: mockConvo } } }) }),
}));
jest.mock('@/auth/bsky-services', () => ({
  resolveServices: () => ({ chat: 'did:web:api.bsky.chat#bsky_chat' }),
  splitService: () => ({ did: 'did:web:api.bsky.chat', type: 'bsky_chat' }),
}));
jest.mock('@/api/clients', () => ({ getBskySession: () => ({ accountId: 'did:plc:me' }) }));
jest.mock('@/api/backend', () => ({ useCapabilities: () => ({ chat: true }) }));
jest.mock('@/utils/toast', () => ({}));
jest.mock('@/hooks/use-app-active', () => ({ useAppActive: () => true }));

const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } } });
const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children);

beforeEach(() => {
  mockCalls.length = 0;
});

describe('useLeaveBskyConvo', () => {
  it('locks an open group before its owner leaves', async () => {
    const { result } = await renderHook(() => useLeaveBskyConvo('c1'), { wrapper });
    await act(async () => void (await result.current.mutateAsync(true)));
    expect(mockCalls).toEqual(['lock', 'leave']);
    expect(mockConvo.lockConvo).toHaveBeenCalledWith({ convoId: 'c1' });
  });

  it('only leaves otherwise', async () => {
    const { result } = await renderHook(() => useLeaveBskyConvo('c1'), { wrapper });
    await act(async () => void (await result.current.mutateAsync(false)));
    expect(mockCalls).toEqual(['leave']);
  });
});
