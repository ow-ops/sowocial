import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useQueryClient, type InfiniteData, type QueryKey, type UseInfiniteQueryResult } from '@tanstack/react-query';
import { Stack, useNavigation, useScrollToTop } from 'expo-router';
import { useEffect, useRef, useState, type ReactElement, type RefObject } from 'react';
import { RefreshControl, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { refreshOrThrow } from '@/api/timeline-source';
import { QueryState } from '@/components/query-state';
import { Spacing } from '@/constants/theme';
import { useColumn } from '@/hooks/use-column';
import { useTheme } from '@/hooks/use-theme';
import { t } from '@/i18n';
import { tapHaptic } from '@/utils/haptics';
import { scrollListTo } from '@/utils/list-scroll';
import { onTabReselect } from '@/utils/tab-reselect';
import { showError, showToast } from '@/utils/toast';

export function useRefreshColors() {
  const theme = useTheme();
  return { tintColor: theme.muted, colors: [theme.primary], progressBackgroundColor: theme.surface };
}

const SETTLE_MS = 1000;
const POSITION_OFF = { disabled: true };

type Props<T> = {
  query: UseInfiniteQueryResult<InfiniteData<T[]>>;
  renderItem: (item: T) => ReactElement;
  keyExtractor: (item: T) => string;
  getItemType?: (item: T) => string;
  emptyText: string;
  header?: ReactElement;
  underTabs?: boolean;
  // Height of a transparent header the list scrolls under.
  topInset?: number;
  listRef?: RefObject<FlashListRef<T> | null>;
  queryKey?: QueryKey;
  title?: string;
  onVisibleChange?: (items: T[]) => void;
  onRefresh?: () => Promise<unknown>;
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  // Off while new posts go in above a list that is about to scroll to them.
  keepPosition?: boolean;
  toTop?: () => void;
};

export function InfiniteList<T>({
  query,
  renderItem,
  keyExtractor,
  getItemType,
  emptyText,
  header,
  underTabs = false,
  topInset = 0,
  listRef,
  queryKey,
  title,
  onVisibleChange,
  onRefresh,
  onScroll,
  keepPosition = true,
  toTop,
}: Props<T>) {
  const queryClient = useQueryClient();
  const theme = useTheme();
  const column = useColumn();
  const insets = useSafeAreaInsets();
  const refreshColors = useRefreshColors();
  const items = query.data?.pages.flat() ?? [];
  const [refreshing, setRefreshing] = useState(false);
  const ownRef = useRef<FlashListRef<T>>(null);
  const ref = listRef ?? ownRef;
  const scrollToTop = toTop ?? (() => scrollListTo(ref, 0, true));
  const tab = useRef({ scrollToTop });
  useEffect(() => {
    tab.current.scrollToTop = scrollToTop;
  });
  // The native tab bar only finds a scroll view that is the tab's first child, which ours are not.
  useScrollToTop(tab);
  const navigation = useNavigation();
  useEffect(() => onTabReselect(() => navigation.isFocused() && tab.current.scrollToTop()), [navigation]);
  const firstKey = items[0] === undefined ? undefined : keyExtractor(items[0]);
  // Posts a user refresh merges at index 0 would land above the viewport, so a changed top scrolls to it.
  const refreshedFrom = useRef<{ key: string | undefined } | null>(null);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(settle.current), []);

  // FlashList only reports visible rows when their indices change, which posts added above the top don't do.
  useEffect(() => {
    const frame = requestAnimationFrame(() => ref.current?.recomputeViewableItems());
    return () => cancelAnimationFrame(frame);
  }, [firstKey, ref]);

  useEffect(() => {
    if (!refreshedFrom.current || refreshedFrom.current.key === firstKey) return;
    refreshedFrom.current = null;
    const frame = requestAnimationFrame(() => scrollListTo(ref, 0, true));
    return () => cancelAnimationFrame(frame);
  }, [firstKey, ref]);

  const refresh = async () => {
    tapHaptic();
    setRefreshing(true);
    clearTimeout(settle.current);
    refreshedFrom.current = { key: firstKey };
    let failed = false;
    try {
      await (onRefresh ? onRefresh() : queryKey ? refreshOrThrow(queryClient, queryKey) : query.refetch({ throwOnError: true }));
    } catch (error) {
      failed = true;
      showError(t('timeline.gaps.refreshFailed'), error instanceof Error ? error.message : undefined);
    } finally {
      setRefreshing(false);
      settle.current = setTimeout(() => {
        // The top did not change.
        if (refreshedFrom.current && !failed) showToast(t('timeline.gaps.nothingNew'));
        refreshedFrom.current = null;
      }, SETTLE_MS);
    }
  };

  return (
    <>
      {title && <Stack.Screen options={{ title }} />}
      <FlashList
        ref={ref}
        data={items}
        keyExtractor={keyExtractor}
        getItemType={getItemType}
        renderItem={({ item }) => renderItem(item)}
        onViewableItemsChanged={
          onVisibleChange && (({ viewableItems }) => onVisibleChange(viewableItems.map((v) => v.item)))
        }
        onScroll={onScroll}
        maintainVisibleContentPosition={keepPosition ? undefined : POSITION_OFF}
        contentInsetAdjustmentBehavior={topInset ? 'never' : 'automatic'}
        style={column.listStyle}
        contentContainerStyle={[
          column.contentStyle,
          underTabs && { paddingTop: column.tabBarInset },
          topInset > 0 && { paddingBottom: insets.bottom },
        ]}
        ListHeaderComponent={header}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refresh()}
            progressViewOffset={topInset}
            {...refreshColors}
          />
        }
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) query.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        ListEmptyComponent={
          <View style={[styles.empty, { backgroundColor: theme.page }]}>
            <QueryState
              pending={query.isPending}
              error={query.error}
              emptyText={emptyText}
              onRetry={() => void query.refetch()}
            />
          </View>
        }
        ListFooterComponent={
          query.isFetchingNextPage || (query.isError && items.length > 0) ? (
            <View style={[styles.footer, { backgroundColor: theme.page }]}>
              <QueryState
                pending={query.isFetchingNextPage}
                error={query.error}
                onRetry={() => void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())}
              />
            </View>
          ) : null
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  empty: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.five,
    gap: Spacing.two,
  },
  footer: {
    padding: Spacing.four,
    gap: Spacing.two,
  },
});
