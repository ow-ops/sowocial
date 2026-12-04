import { useRecyclingState } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import type { TFunction } from 'i18next';
import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { useFollowRequest, useRelationship, useToggleFollow } from '@/api/accounts';
import { useAnswerRequest, useNotificationRequest } from '@/api/ap/interaction-requests';
import { capabilitiesFor } from '@/api/backend/capabilities';
import type { NotificationGroup } from '@/api/notification-groups';
import { listId } from '@/api/bsky/lists';
import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { NetworkGlyph, useAccountSource, useBothNetworks } from '@/components/source-badge';
import { StatusCard } from '@/components/status-card';
import { EmojiText, StatusContent } from '@/components/status-content';
import { ThemedText } from '@/components/themed-text';
import { Hairline, Pill, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { contentToText } from '@/model/content';
import type { Author, Interaction, InteractionRequest, Notification, NotificationType, Post } from '@/model/post';
import { tapHaptic } from '@/utils/haptics';
import { shortRelativeTime } from '@/utils/relative-time';
import { webLink } from '@/utils/web-link';

type LabelKey = 'favourite' | 'reblog' | 'follow' | 'followRequest' | 'poll' | 'update' | 'liked' | 'reposted';

const BSKY_LABELS: Record<string, 'starterpackJoined' | 'verified' | 'unverified'> = {
  'starterpack-joined': 'starterpackJoined',
  verified: 'verified',
  unverified: 'unverified',
};

const bskyKey = (n: Notification): LabelKey | undefined =>
  n.protocol !== 'bsky' ? undefined : n.type === 'like' ? 'liked' : n.type === 'repost' ? 'reposted' : undefined;

function actionText(t: TFunction, n: Notification, label: { text: LabelKey } | undefined, count: number): string {
  if (n.protocol === 'bsky' && n.type === 'other') return t(`notifications.bsky.${BSKY_LABELS[n.nativeType] ?? 'other'}`);
  if (n.protocol === 'bsky' && n.nativeType === 'reply') return t('notifications.bsky.replied');
  if (n.detail?.kind === 'pending') return t(`notifications.pending.${n.detail.interaction}`);
  if (n.type === 'added_to_starter_pack' || n.type === 'starter_pack_update') {
    const key = n.type === 'starter_pack_update' ? 'updated' : 'added';
    return n.detail?.kind === 'starterPack' ? t(`notifications.collection.${key}`, { name: n.detail.name }) : t(`notifications.collection.${key}Deleted`);
  }
  return label ? t(`notifications.types.${bskyKey(n) ?? label.text}`, { count }) : n.nativeType;
}

const LABELS: Partial<
  Record<NotificationType, { text: LabelKey; icon: SymbolViewProps['name'] }>
> = {
  like: { text: 'favourite', icon: { ios: 'star.fill', android: 'star', web: 'star' } },
  repost: {
    text: 'reblog',
    icon: { ios: 'arrow.2.squarepath', android: 'repeat', web: 'repeat' },
  },
  follow: {
    text: 'follow',
    icon: { ios: 'person.badge.plus', android: 'person_add', web: 'person_add' },
  },
  follow_request: {
    text: 'followRequest',
    icon: { ios: 'person.badge.clock', android: 'person_add', web: 'person_add' },
  },
  poll: { text: 'poll', icon: { ios: 'chart.bar', android: 'poll', web: 'poll' } },
  update: { text: 'update', icon: { ios: 'pencil', android: 'edit', web: 'edit' } },
};

export const PENDING_ICONS: Record<Interaction, SymbolViewProps['name']> = {
  favourite: { ios: 'star', android: 'star', web: 'star' },
  reblog: { ios: 'arrow.2.squarepath', android: 'repeat', web: 'repeat' },
  reply: { ios: 'arrowshape.turn.up.left', android: 'reply', web: 'reply' },
};

const STARTER_PACK_ICON: SymbolViewProps['name'] = { ios: 'person.3', android: 'group', web: 'group' };

const OPENS_STARTER_PACK = {
  starterPacks: 'notifications.row.opensStarterPack',
  collections: 'notifications.row.opensCollection',
} as const;

const AVATAR_HIT_SLOP = 6;

const HIDDEN = {
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
} as const;

export function UnreadMarker({ unread, children }: { unread: boolean; children: ReactElement }) {
  const theme = useTheme();
  return (
    <View>
      {children}
      {unread && <View style={[styles.unread, { backgroundColor: theme.primary }]} />}
    </View>
  );
}

export function summarize(
  t: TFunction,
  { text, unread, status, createdAt }: { text: string; unread: boolean; status?: Post; createdAt: string },
) {
  return [
    unread ? t('notifications.row.unread', { text }) : text,
    status && (status.contentWarning ? t('a11y.contentWarning', { text: status.contentWarning }) : contentToText(status.content)),
    shortRelativeTime(createdAt),
  ]
    .filter(Boolean)
    .join('. ');
}

type ShellProps = {
  summary: string;
  hint: string;
  expanded?: boolean;
  onPress: () => void;
  href?: string;
  icon: SymbolViewProps['name'];
  children: ReactNode;
};

export function RowShell({ summary, hint, expanded, onPress, href, icon, children }: ShellProps) {
  const theme = useTheme();
  const source = useAccountSource(useBothNetworks());
  return (
    <View style={[styles.row, { backgroundColor: theme.page, borderBottomColor: theme.border }]}>
      <Pressable
        accessibilityRole="button"
        {...(href ? webLink(href, onPress) : { onPress })}
        accessibilityLabel={source ? `${source.label}. ${summary}` : summary}
        accessibilityHint={hint}
        accessibilityState={expanded === undefined ? undefined : { expanded }}
        style={({ pressed }) => [StyleSheet.absoluteFill, pressed && { backgroundColor: theme.surface }]}
      />
      <View style={styles.icon} pointerEvents="none" {...HIDDEN}>
        <SymbolView name={icon} size={20} tintColor={theme.primary} />
        {source && <NetworkGlyph protocol={source.protocol} />}
      </View>
      <View style={styles.body} pointerEvents="box-none">
        {children}
      </View>
    </View>
  );
}

// The author's avatar, which opens their profile, then their name and what they did.
export function RowAuthor({ author, action }: { author: Author; action: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const profile = `/account/${author.id}` as const;
  return (
    <>
      <Pressable
        hitSlop={AVATAR_HIT_SLOP}
        accessibilityRole="button"
        {...webLink(profile, () => router.push(profile))}
        accessibilityLabel={t('notifications.row.openAccount', { acct: author.handle })}>
        <Avatar uri={author.avatar} size={36} />
      </Pressable>
      <View pointerEvents="none" {...HIDDEN}>
        <EmojiText type="name" numberOfLines={1} text={author.displayName} emojis={author.emojis} />
        <ThemedText type="meta">{action}</ThemedText>
      </View>
    </>
  );
}

export function Excerpt({ status }: { status: Post }) {
  return (
    <View style={styles.excerpt} pointerEvents="none" {...HIDDEN}>
      <StatusContent content={status.content} muted />
    </View>
  );
}

export function NotificationRow({
  notification: n,
  unread,
}: {
  notification: Notification;
  unread: boolean;
}) {
  const { t } = useTranslation();
  const router = useRouter();

  if ((n.type === 'mention' || n.type === 'post' || n.type === 'quote') && n.post) {
    return <StatusCard status={n.post} />;
  }

  const label = LABELS[n.type];
  const action = actionText(t, n, label, 1);
  const bskyPack = n.protocol === 'bsky' && n.nativeType === 'starterpack-joined' ? n.raw?.bsky.reasonSubject : undefined;
  const starterPack = n.detail?.kind === 'starterPack' ? n.detail.id : bskyPack && listId(bskyPack);
  const summary = summarize(t, {
    text: t('notifications.row.sentence', { who: n.author.displayName, action }),
    unread,
    status: n.post,
    createdAt: n.createdAt,
  });

  const profile = `/account/${n.author.id}` as const;
  const target = starterPack ? `/starter-pack/${starterPack}` : n.post ? `/post/${n.post.id}` : profile;

  return (
    <RowShell
      summary={summary}
      hint={starterPack ? t(OPENS_STARTER_PACK[capabilitiesFor(n.protocol).starterPacks.strings]) : n.post ? t('notifications.row.opensPost') : t('notifications.row.opensProfile')}
      onPress={() =>
        starterPack
          ? router.push({ pathname: '/starter-pack/[id]', params: { id: starterPack } })
          : n.post
            ? router.push(`/post/${n.post.id}`)
            : router.push(profile)
      }
      href={target}
      icon={
        label?.icon ??
        (n.detail?.kind === 'pending'
          ? PENDING_ICONS[n.detail.interaction]
          : n.detail?.kind === 'starterPack'
            ? STARTER_PACK_ICON
            : { ios: 'bell', android: 'notifications', web: 'notifications' })
      }>
      <RowAuthor author={n.author} action={action} />
      {n.type === 'follow_request' && <FollowRequestActions accountId={n.author.id} />}
      {n.detail?.kind === 'pending' && <PendingRequestActions notification={n} interaction={n.detail.interaction} />}
      {n.type === 'follow' && n.protocol === 'bsky' && <FollowBack accountId={n.author.id} />}
      {n.post && <Excerpt status={n.post} />}
    </RowShell>
  );
}

const STACK_SIZE = 32;
const STACK_OVERLAP = 10;
const MAX_STACKED = 3;

function whoText(names: string[], t: TFunction) {
  if (names.length === 1) return names[0];
  if (names.length === 2) return t('notifications.who.two', { first: names[0], second: names[1] });
  return t('notifications.who.more', { first: names[0], second: names[1], count: names.length - 2 });
}

export function GroupRow({ group, unread }: { group: NotificationGroup; unread: boolean }) {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const [expanded, setExpanded] = useRecyclingState(false, [group.key]);
  const { notifications, type } = group;
  const label = LABELS[type]!;
  const status = notifications[0].post;
  const who = whoText(notifications.map((n) => n.author.displayName), t);
  const action = actionText(t, notifications[0], label, notifications.length);
  const isFollows = type === 'follow';
  const summary = summarize(t, {
    text: t('notifications.row.sentence', { who, action }),
    unread,
    status,
    createdAt: notifications[0].createdAt,
  });

  return (
    <RowShell
      summary={summary}
      hint={
        isFollows
          ? expanded
            ? t('notifications.row.hidesAccounts')
            : t('notifications.row.showsAccounts')
          : t('notifications.row.opensPost')
      }
      expanded={isFollows ? expanded : undefined}
      onPress={() => (isFollows ? setExpanded(!expanded) : router.push(`/post/${status!.id}`))}
      href={isFollows || !status ? undefined : `/post/${status.id}`}
      icon={label.icon}>
      <View style={styles.stack} pointerEvents="none" {...HIDDEN}>
        {notifications.slice(0, MAX_STACKED).map((n, i) => (
          <View
            key={n.id}
            style={[
              styles.stacked,
              { borderColor: theme.page, marginLeft: i === 0 ? 0 : -STACK_OVERLAP },
            ]}>
            <Avatar uri={n.author.avatar} size={STACK_SIZE} />
          </View>
        ))}
      </View>
      <View pointerEvents="none" {...HIDDEN}>
        <ThemedText type="name">{who}</ThemedText>
        <ThemedText type="meta">{action}</ThemedText>
      </View>
      {status && <Excerpt status={status} />}
      {isFollows && expanded && (
        <View>
          {notifications.map((n) => (
            <Pressable
              key={n.id}
              accessibilityRole="button"
              {...webLink(`/account/${n.author.id}`, () => router.push(`/account/${n.author.id}`))}
              accessibilityLabel={t('notifications.row.openAccount', { acct: n.author.handle })}
              style={styles.member}>
              <Avatar uri={n.author.avatar} size={STACK_SIZE} />
              <View style={styles.memberName}>
                <EmojiText type="name" numberOfLines={1} text={n.author.displayName} emojis={n.author.emojis} />
                <ThemedText type="meta" numberOfLines={1}>
                  @{n.author.handle}
                </ThemedText>
              </View>
            </Pressable>
          ))}
        </View>
      )}
    </RowShell>
  );
}

function FollowBack({ accountId }: { accountId: string }) {
  const { t } = useTranslation();
  const { data: relationship } = useRelationship(accountId);
  const toggle = useToggleFollow(accountId);
  if (!relationship || relationship.following) return null;
  return (
    <View style={styles.requestActions}>
      <Button
        label={t('notifications.followBack')}
        size="small"
        loading={toggle.isPending}
        onPress={() => toggle.mutate(true)}
      />
    </View>
  );
}

function FollowRequestActions({ accountId }: { accountId: string }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { data: relationship, isPending } = useRelationship(accountId);
  const respond = useFollowRequest(accountId);

  if (isPending) return <ActivityIndicator color={theme.muted} style={styles.requestStatus} />;

  // Servers that omit `requested_by` still get the buttons.
  if (relationship?.followedBy || relationship?.requestedBy === false) {
    return (
      <ThemedText type="meta">{relationship.followedBy ? t('common.request.accepted') : t('common.request.noLongerPending')}</ThemedText>
    );
  }

  return (
    <View style={styles.requestActions}>
      <Button
        label={t('common.request.accept')}
        size="small"
        loading={respond.isPending && respond.variables}
        disabled={respond.isPending}
        onPress={() => respond.mutate(true)}
      />
      <Button
        label={t('common.request.reject')}
        variant="outline"
        size="small"
        loading={respond.isPending && !respond.variables}
        disabled={respond.isPending}
        onPress={() => respond.mutate(false)}
      />
    </View>
  );
}

function PendingRequestActions({ notification, interaction }: { notification: Notification; interaction: Interaction }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { data: request, isLoading } = useNotificationRequest(notification, interaction);

  if (isLoading) return <ActivityIndicator color={theme.muted} style={styles.requestStatus} />;
  if (request === null) return <ThemedText type="meta">{t('common.request.noLongerPending')}</ThemedText>;
  return request ? <InteractionRequestActions key={request.id} request={request} /> : null;
}

export function InteractionRequestActions({ request }: { request: InteractionRequest }) {
  const { t } = useTranslation();
  const answer = useAnswerRequest(request);
  const respond = (accept: boolean) => {
    tapHaptic();
    answer.mutate(accept);
  };

  if (request.outcome) return <ThemedText type="meta">{t(`common.request.${request.outcome}`)}</ThemedText>;

  return (
    <View style={styles.requestActions}>
      <Button
        label={t('common.request.accept')}
        accessibilityLabel={t('notifications.pending.acceptLabel', { acct: request.author.handle })}
        size="small"
        loading={answer.isPending && answer.variables}
        disabled={answer.isPending}
        onPress={() => respond(true)}
      />
      <Button
        label={t('common.request.reject')}
        accessibilityLabel={t('notifications.pending.rejectLabel', { acct: request.author.handle })}
        variant="outline"
        size="small"
        loading={answer.isPending && !answer.variables}
        disabled={answer.isPending}
        onPress={() => respond(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  unread: {
    position: 'absolute',
    top: Spacing.three,
    left: Spacing.one,
    width: 8,
    height: 8,
    borderRadius: Pill,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.three,
    padding: Spacing.three,
    borderBottomWidth: Hairline,
  },
  icon: {
    width: 44,
    alignItems: 'flex-end',
    gap: Spacing.two,
  },
  body: {
    flex: 1,
    gap: Spacing.two,
  },
  stack: {
    flexDirection: 'row',
  },
  stacked: {
    borderWidth: 2,
    borderRadius: Pill,
  },
  member: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: 48,
  },
  memberName: {
    flex: 1,
  },
  excerpt: {
    maxHeight: 92,
    overflow: 'hidden',
  },
  requestActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
  },
  requestStatus: {
    alignSelf: 'flex-start',
  },
});
