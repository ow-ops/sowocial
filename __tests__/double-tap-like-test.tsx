import { renderHook } from '@testing-library/react-native';

import { useDoubleTapLike } from '@/hooks/use-double-tap-like';
import type { Post } from '@/model/post';

jest.mock('@/utils/haptics', () => ({ tapHaptic: jest.fn() }));

const event = { nativeEvent: {} } as Parameters<ReturnType<typeof useDoubleTapLike>>[0];

async function doubleTap(viewer: Partial<Post['viewer']>) {
  const onLike = jest.fn();
  const like = jest.fn();
  const { result } = await renderHook(() => useDoubleTapLike({ viewer } as Post, { current: null }, jest.fn(), onLike, like));
  result.current(event);
  result.current(event);
  return { onLike, like };
}

describe('double-tap to favourite', () => {
  it('favourites the post and shows the heart', async () => {
    const { onLike, like } = await doubleTap({ liked: false });
    expect(like).toHaveBeenCalledTimes(1);
    expect(onLike).toHaveBeenCalledTimes(1);
  });

  it('shows the heart again on a post already favourited', async () => {
    const { onLike, like } = await doubleTap({ liked: true });
    expect(like).not.toHaveBeenCalled();
    expect(onLike).toHaveBeenCalledTimes(1);
  });

  it('does nothing where the policy forbids favouriting, even on a post favourited before', async () => {
    const { onLike, like } = await doubleTap({ liked: true, likeDisabled: true });
    expect(like).not.toHaveBeenCalled();
    expect(onLike).not.toHaveBeenCalled();
  });
});
