import type { FlashListRef } from '@shopify/flash-list';
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import type { Post } from '@/model/post';

const GIVE_UP_MS = 5000;
const SETTLE_MS = 150;

// Shows the waiting posts and brings the list to the newest. While they go in, the list stops keeping its place
// for the posts on screen, since that adjustment cancels or shortens the scroll to the top; it resumes at the top.
// `show` returns whether it can change the list; if not, there is nothing to wait for.
export function useScrollToNew(listRef: RefObject<FlashListRef<Post> | null>, firstKey: string | undefined, show: () => boolean) {
  const reduceMotion = useReducedMotion();
  const [jumping, setJumping] = useState(false);
  const [jumps, setJumps] = useState(0);
  const waiting = useRef(false);
  const giveUp = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);

  const finish = () => {
    waiting.current = false;
    if (giveUp.current) clearTimeout(giveUp.current);
    giveUp.current = null;
    clearTimeout(settle.current);
    setJumping(false);
  };

  const start = () => {
    if (giveUp.current) clearTimeout(giveUp.current);
    giveUp.current = setTimeout(finish, GIVE_UP_MS);
    waiting.current = true;
    setJumping(true);
  };

  useEffect(() => {
    if (!waiting.current) return;
    // Cleared once the frame runs, so a frame cancelled by another change of the top is scheduled again.
    const frame = requestAnimationFrame(() => {
      waiting.current = false;
      if ((listRef.current?.getAbsoluteLastScrollOffset() ?? 0) <= 1) finish();
      else listRef.current?.scrollToOffset({ offset: 0, animated: !reduceMotion });
    });
    return () => cancelAnimationFrame(frame);
  }, [firstKey, jumps, listRef, reduceMotion]);

  useEffect(() => () => {
    if (giveUp.current) clearTimeout(giveUp.current);
    clearTimeout(settle.current);
  }, []);

  return {
    showNew: () => {
      start();
      if (!show()) finish();
    },
    toTop: () => {
      start();
      setJumps((n) => n + 1);
    },
    keepPosition: !jumping,
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (!jumping || waiting.current) return;
      if (event.nativeEvent.contentOffset.y <= 1) return finish();
      // Rows measured on the way up can stop the scroll short.
      clearTimeout(settle.current);
      settle.current = setTimeout(() => listRef.current?.scrollToOffset({ offset: 0, animated: false }), SETTLE_MS);
    },
  };
}
