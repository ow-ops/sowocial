import type { FlashListRef } from '@shopify/flash-list';
import type { RefObject } from 'react';

type ListRef<T> = RefObject<FlashListRef<T> | null>;

// Under an iOS large title a list rests at minus the header's inset, which JS can't read.
// The first scroll event is UIKit applying that inset, so it gives the top.
const tops = new WeakMap<object, number>();

export function rememberListTop<T>(list: ListRef<T>, y: number) {
  if (!tops.has(list)) tops.set(list, Math.min(0, y));
}

export function listTop<T>(list: ListRef<T>) {
  return tops.get(list) ?? 0;
}

export function isAtListTop<T>(list: ListRef<T>) {
  return (list.current?.getAbsoluteLastScrollOffset() ?? 0) <= listTop(list) + 1;
}

export function scrollListToTop<T>(list: ListRef<T>, animated: boolean) {
  list.current?.scrollToOffset({ offset: listTop(list), animated });
}
