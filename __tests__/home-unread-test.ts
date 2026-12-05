import { renderHook, waitFor } from '@testing-library/react-native';

import { unreadAbove, useHomeResume } from '@/hooks/use-home-resume';
import type { Post } from '@/model/post';

jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));
jest.mock('@/hooks/use-column', () => ({ useColumn: () => ({ tabBarInset: 0 }) }));

const post = (id: string) => ({ key: id, cursor: id }) as Post;
const positionOf = (p: Post) => p.cursor;
const START = '100';

describe('unread posts above the one reached', () => {
  const items = ['104', '103', '102', '101', '100', '99'].map(post);

  it('counts the newer posts above the reached post', () => {
    expect(unreadAbove(items, '101', START, positionOf)).toBe(3);
  });

  it('still counts them after newer posts load above', () => {
    const prepended = [post('106'), post('105'), ...items];
    expect(unreadAbove(prepended, '101', START, positionOf)).toBe(5);
  });

  it('is zero at the top, without a start, or once the reached post is gone', () => {
    expect(unreadAbove(items, '104', START, positionOf)).toBe(0);
    expect(unreadAbove(items, '101', null, positionOf)).toBe(0);
    expect(unreadAbove(items, 'gone', START, positionOf)).toBe(0);
  });
});

describe('resuming Home', () => {
  const pages = (ids: string[]) => ({ pages: [ids.map(post)], pageParams: [undefined] });

  it('resumes again from the saved position when the list starts over', async () => {
    const scrollToIndex = jest.fn(() => Promise.resolve());
    let offset = 0;
    const listRef = { current: { scrollToIndex, getAbsoluteLastScrollOffset: () => offset, computeVisibleIndices: () => ({ startIndex: 0 }), getLayout: () => undefined } };
    const position = { of: positionOf, marker: { data: START, isFetchedAfterMount: true }, save: jest.fn() };
    const query = (data: ReturnType<typeof pages> | undefined) => ({ data, hasNextPage: false, fetchNextPage: jest.fn() });
    const { rerender } = await renderHook((props: { data?: ReturnType<typeof pages> }) =>
      useHomeResume(query(props.data) as never, listRef as never, position as never), { initialProps: { data: pages(['102', '101', '100']) } });
    await waitFor(() => expect(scrollToIndex).toHaveBeenCalledTimes(1));
    offset = 500;

    await rerender({ data: undefined });
    await rerender({ data: pages(['103', '101', '100']) });
    await waitFor(() => expect(scrollToIndex).toHaveBeenCalledTimes(2));
    expect(scrollToIndex).toHaveBeenLastCalledWith(expect.objectContaining({ index: 2 }));
  });
});
