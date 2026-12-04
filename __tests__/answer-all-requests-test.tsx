import { act, renderHook } from '@testing-library/react-native';
import { createElement, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider, type InfiniteData } from '@tanstack/react-query';

import { useAnswerAll } from '@/api/ap/interaction-requests';
import { keys } from '@/api/keys';
import type { InteractionRequest } from '@/model/post';
import { showError } from '@/utils/toast';

const mockAuthorize = jest.fn();

jest.mock('@/auth/session', () => ({ useAccountScope: () => 'me' }));
jest.mock('@/api/clients', () => ({ getMasto: () => ({}) }));
jest.mock('@/api/ap/server', () => ({ useServerFeature: () => true }));
jest.mock('@/api/ap/gts', () => ({
  gts: () => ({ interactionRequests: { $select: (id: string) => ({ authorize: () => mockAuthorize(id) }) } }),
}));
jest.mock('@/model/adapters/ap', () => ({ toInteractionRequest: (r: unknown) => r }));
jest.mock('@/utils/toast', () => ({ showError: jest.fn(), showToast: jest.fn() }));

const list = keys.accountList('me', 'interaction-requests');
const request = (id: string) => ({ id, post: { id: `post-${id}` } }) as InteractionRequest;

describe('useAnswerAll', () => {
  it('keeps the requests answered before one fails', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
    const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children);
    client.setQueryData<InfiniteData<InteractionRequest[]>>(list, { pages: [[request('a'), request('b')]], pageParams: [0] });
    mockAuthorize.mockImplementation((id: string) => (id === 'a' ? Promise.resolve({ id }) : Promise.reject(new Error('gone'))));

    const { result } = await renderHook(() => useAnswerAll(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ requests: [request('a'), request('b')], accept: true, onProgress: jest.fn() }).catch(() => {});
    });

    const [page] = client.getQueryData<InfiniteData<InteractionRequest[]>>(list)!.pages;
    expect(page.map((r) => r.outcome)).toEqual(['accepted', undefined]);
    expect(showError).toHaveBeenCalledWith('Could not accept every request', 'gone');
  });
});
