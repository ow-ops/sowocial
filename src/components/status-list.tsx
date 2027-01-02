import type { FlashListRef } from '@shopify/flash-list';
import { useQueryClient, type InfiniteData, type QueryKey, type UseInfiniteQueryResult } from '@tanstack/react-query';
import { useMemo, useRef, type ReactElement, type RefObject } from 'react';
import { View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { useFollowedTagPosts } from '@/api/ap/followed-tag-posts';
import { useAccountHomePosition, type HomePosition } from '@/api/home-position';
import type { Timeline } from '@/api/keys';
import { dropPending, showPending, usePending, usePendingOverflow } from '@/api/pending';
import { useLiveTimeline } from '@/api/timelines';
import { refreshOrThrow, type LiveSource, type TimelineSource } from '@/api/timeline-source';
import { accountKey, useAuthedSession } from '@/auth/session';
import { useGaps } from '@/components/gap-row';
import { BoostsCarousel } from '@/components/boosts-carousel';
import { InfiniteList } from '@/components/infinite-list';
import { NewPostsButton } from '@/components/new-posts-button';
import { StatusCard } from '@/components/status-card';
import { StatusRows } from '@/components/status-rows';
import { useHomeResume } from '@/hooks/use-home-resume';
import { useListHeaderHeight, usePillPosition } from '@/hooks/use-pill-position';
import { useScrollToNew } from '@/hooks/use-scroll-to-new';
import { useScrolling } from '@/hooks/use-scrolling';
import type { Post } from '@/model/post';
import { usePref } from '@/prefs/store';
import { useStatusListShortcuts } from '@/shortcuts/use-status-list-shortcuts';
import { groupBoosts, NO_CAROUSELS, type BoostCarousels } from '@/utils/boosts-carousel';
import { joinedLines } from '@/utils/timeline';

type Props = {
  query: UseInfiniteQueryResult<InfiniteData<Post[]>>;
  emptyText: string;
  header?: ReactElement;
  underTabs?: boolean;
  queryKey?: QueryKey;
  title?: string;
  onVisibleChange?: (items: Post[]) => void;
};

function statusType(s: Post) {
  const kind = s.contentWarning ? 'cw' : s.poll ? 'poll' : s.media.length > 0 ? 'media' : 'text';
  const filtered = (s.filters ?? []).length > 0;
  const embeds = s.quote ? 'quote-' : s.card ? 'card-' : '';
  return `${s.gap ? 'gap-' : ''}${s.repostedBy ? 'reblog-' : ''}${filtered ? 'filtered' : `${embeds}${kind}`}`;
}

const statusItem = {
  keyExtractor: (s: Post) => s.key,
  getItemType: statusType,
  renderItem: (s: Post) => <StatusCard status={s} {...joinedLines(s)} />,
};

const sourceItem = {
  ...statusItem,
  renderItem: (s: Post) => <StatusCard status={s} showSource {...joinedLines(s)} />,
};

const homeItem = (showSource: boolean, followedTags: Map<string, string>): typeof statusItem => ({
  ...statusItem,
  renderItem: (s) => <StatusCard status={s} showSource={showSource} followedTag={followedTags.get(s.key)} {...joinedLines(s)} />,
});

// Boosts in a carousel keep their rows, empty, so every index still matches a post.
function withCarousels(item: typeof statusItem, { hidden, at }: BoostCarousels): typeof statusItem {
  if (at.size === 0) return item;
  return {
    ...item,
    getItemType: (s) => (at.has(s.key) ? 'carousel' : hidden.has(s.key) ? 'in-carousel' : item.getItemType(s)),
    renderItem: (s) => {
      const carousel = at.get(s.key);
      const card = !hidden.has(s.key) && item.renderItem(s);
      if (!carousel) return <>{card}</>;
      const row = <BoostsCarousel boosts={carousel.boosts} />;
      return carousel.after ? <>{card}{row}</> : <>{row}{card}</>;
    },
  };
}

function useWaitingCount(source: LiveSource, pages: Post[][] | undefined) {
  const waiting = usePending(source.queryKey);
  const shown = useMemo(() => new Set(pages?.flat().map((s) => s.key)), [pages]);
  return waiting.filter((s) => !shown.has(s.key)).length;
}

type StatusListProps = Props & {
  gapSource?: TimelineSource;
  topInset?: number;
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
};

export function StatusList({ gapSource, ...props }: StatusListProps) {
  const listRef = useRef<FlashListRef<Post>>(null);
  const gaps = useGaps(gapSource, statusItem.renderItem);
  useStatusListShortcuts(props.query.data?.pages.flat() ?? [], listRef);
  return (
    <StatusRows>
      <InfiniteList {...props} {...statusItem} {...gaps} listRef={listRef} />
    </StatusRows>
  );
}

// A timeline that streams: new posts wait behind a button instead of shifting the list.
export function LiveStatusList({ timeline, ...props }: Props & { timeline: Timeline }) {
  const source = useLiveTimeline(timeline);
  const listRef = useRef<FlashListRef<Post>>(null);
  const scroll = useScrolling();
  const live = { ...props, source, listRef, scroll };
  return timeline === 'home' ? <AccountHomeList {...live} /> : <LiveList {...live} />;
}

type LiveProps = Props & {
  source: LiveSource;
  showSource?: boolean;
  listRef: RefObject<FlashListRef<Post> | null>;
  scroll: ReturnType<typeof useScrolling>;
};

function AccountHomeList(props: LiveProps) {
  // Resume state belongs to one account; a switch starts it over.
  return <HomeList key={accountKey(useAuthedSession())} position={useAccountHomePosition()} {...props} />;
}

export function HomeList({ position, ...props }: LiveProps & { position: HomePosition }) {
  const resume = useHomeResume(props.query, props.listRef, position);
  const followTop = !usePref('resumeHome');
  const carouselsOn = usePref('boostsCarousel');
  const pages = props.query.data?.pages;
  const carousels = useMemo(() => (carouselsOn && pages ? groupBoosts(pages) : NO_CAROUSELS), [carouselsOn, pages]);
  const posts = useMemo(() => pages?.flat() ?? [], [pages]);
  const followedTags = useFollowedTagPosts(posts);
  return (
    <LiveList
      {...props}
      onVisibleChange={resume.onVisible}
      unread={resume.unread}
      followTop={followTop}
      carousels={carousels}
      followedTags={followedTags}
    />
  );
}

function LiveList({
  source,
  showSource = false,
  listRef,
  scroll,
  unread = 0,
  followTop = false,
  carousels = NO_CAROUSELS,
  followedTags,
  ...props
}: LiveProps & { unread?: number; followTop?: boolean; carousels?: BoostCarousels; followedTags?: Map<string, string> }) {
  const queryClient = useQueryClient();
  // Keeps the pills below the list header (the source switch on Home).
  const headerSize = useListHeaderHeight();
  const pill = usePillPosition(!!props.underTabs, Math.max(0, headerSize.height - scroll.offset));
  const header = props.header && <View onLayout={headerSize.onLayout}>{props.header}</View>;
  const card = followedTags ? homeItem(showSource, followedTags) : showSource ? sourceItem : statusItem;
  const item = withCarousels(card, carousels);
  const items = props.query.data?.pages.flat() ?? [];
  const gaps = useGaps(source, item.renderItem);
  const overflow = usePendingOverflow(source.queryKey);
  const count = useWaitingCount(source, props.query.data?.pages);
  const { showNew, toTop, keepPosition, onScroll: onJumpScroll } = useScrollToNew(listRef, items[0]?.key, () => {
    showPending(queryClient, source);
    return count > 0 || overflow;
  });
  useStatusListShortcuts(items, listRef, showNew);
  const goToNewest = count > 0 || overflow ? showNew : toTop;

  return (
    <View style={{ flex: 1 }}>
      <StatusRows>
        <InfiniteList
          {...props}
          header={header}
          listRef={listRef}
          {...item}
          {...gaps}
          queryKey={source.queryKey}
          onRefresh={async () => {
            await refreshOrThrow(queryClient, source.queryKey);
            // The list starts over from the newest posts, so nothing is left waiting.
            dropPending(source.queryKey);
          }}
          onScroll={(e) => {
            scroll.onScroll(e);
            onJumpScroll(e);
          }}
          // Posts caught up on launch would otherwise go above the screen instead of on top.
          keepPosition={keepPosition && !(followTop && scroll.offset === 0)}
          toTop={goToNewest}
        />
      </StatusRows>
      <NewPostsButton
        count={count + unread}
        more={overflow}
        position={pill}
        hidden={scroll.scrolling}
        onPress={goToNewest}
      />
    </View>
  );
}
