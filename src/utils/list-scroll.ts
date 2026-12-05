import type { FlashListRef } from '@shopify/flash-list';
import { requireOptionalNativeModule } from 'expo';
import type { RefObject } from 'react';

type ListScroll = { scrollTo(tag: number, y: number, animated: boolean): Promise<void> };

const native = requireOptionalNativeModule<ListScroll>('ListScroll');

export function scrollListTo<T>(list: RefObject<FlashListRef<T> | null>, y: number, animated: boolean) {
  const tag: unknown = list.current?.getScrollableNode();
  if (native && typeof tag === 'number') void native.scrollTo(tag, y, animated);
  else list.current?.scrollToOffset({ offset: y, animated });
}
