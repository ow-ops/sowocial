import type { FlashListRef } from '@shopify/flash-list';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

import { listTop } from '@/utils/list-top';

const IDLE_MS = 600;

// True while the list moves, and for a moment after it stops; offset is how far it had scrolled when it stopped.
export function useScrolling<T>(list: RefObject<FlashListRef<T> | null>) {
  const [scrolling, setScrolling] = useState(false);
  const [offset, setOffset] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const onScroll = useCallback((event?: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = event ? event.nativeEvent.contentOffset.y - listTop(list) : 0;
    setScrolling(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setScrolling(false);
      setOffset(Math.max(0, y));
    }, IDLE_MS);
  }, [list]);
  return { scrolling, offset, onScroll };
}
