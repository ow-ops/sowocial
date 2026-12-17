import { FlashList, useRecyclingState, type FlashListRef } from '@shopify/flash-list';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBskyConvo, useBskyMessages, useMarkBskyConvoRead, useSendBskyMessage } from '@/api/bsky/chat';
import { ActingAccount, useAuthedSession } from '@/auth/session';
import { Button } from '@/components/button';
import { HoverToolbar } from '@/components/hover-toolbar';
import { INTERACTION_ICONS } from '@/components/interaction-icons';
import { QueryState } from '@/components/query-state';
import { ActionIcon, StatusActionButton } from '@/components/status-actions';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Hairline, Press, Radius, Spacing, TouchTarget } from '@/constants/theme';
import { useColumn } from '@/hooks/use-column';
import { useTheme } from '@/hooks/use-theme';
import type { ChatMessage, ChatReply } from '@/model/chat';
import { useOverlay } from '@/overlay/store';
import { tapHaptic } from '@/utils/haptics';
import { copyText } from '@/utils/share';
import { shortRelativeTime } from '@/utils/relative-time';

const MAX_LENGTH = 1000;

export default function ConversationScreen() {
  const { account } = useLocalSearchParams<{ account?: string }>();
  return (
    <ActingAccount account={account}>
      <Conversation />
    </ActingAccount>
  );
}

function Conversation() {
  const { t } = useTranslation();
  const theme = useTheme();
  const column = useColumn();
  const insets = useSafeAreaInsets();
  const { accountId, acct } = useAuthedSession();
  const router = useRouter();
  const { id, title } = useLocalSearchParams<{ id: string; title?: string }>();
  const { data: convo } = useBskyConvo(id);
  const query = useBskyMessages(id);
  const send = useSendBskyMessage(id);
  const { mutate: markRead } = useMarkBskyConvoRead(id);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const marked = useRef<string | null>(null);
  const listRef = useRef<FlashListRef<ChatMessage>>(null);

  const messages = query.data?.pages.flat() ?? [];
  const newest = messages[0];

  useEffect(() => {
    if (!newest || marked.current === newest.id) return;
    marked.current = newest.id;
    markRead(newest.id);
  }, [newest, markRead]);

  const submit = () => {
    const text = draft.trim();
    if (!text || send.isPending) return;
    send.mutate(
      { text, replyTo: replyTo?.id },
      {
        onSuccess: () => {
          setDraft('');
          setReplyTo(null);
        },
      },
    );
  };

  const scrollTo = (messageId: string) => {
    const index = messages.findIndex((m) => m.id === messageId);
    if (index >= 0) void listRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0.5 });
  };
  const loaded = (messageId: string) => messages.some((m) => m.id === messageId);
  const hoverActions = column.wide && Platform.OS === 'web';
  const handleOf = (did: string) => (did === accountId ? acct : convo?.members.find((m) => m.id === did)?.handle);
  const replyHandle = replyTo ? handleOf(replyTo.senderDid) : undefined;
  const replyText = replyTo ? withFallback(replyTo.text, t) : '';
  const replyLine = replyHandle
    ? t('status.card.replyingToPost', { acct: replyHandle, text: replyText })
    : t('chat.replyingTo', { text: replyText });

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.screen, column.listStyle]}>
      <Stack.Screen
        options={{
          title: convo?.title ?? title ?? t('common.nav.messages'),
          headerRight: convo?.group
            ? () => (
                <Button
                  label={t('chat.group.info')}
                  size="small"
                  variant="outline"
                  onPress={() => router.push({ pathname: '/messages/group/[id]', params: { id } })}
                />
              )
            : undefined,
        }}
      />
      <FlashList
        ref={listRef}
        inverted
        data={messages}
        keyExtractor={(m) => m.id}
        renderItem={({ item }) => {
          const target = item.replyTo && 'id' in item.replyTo ? item.replyTo.id : undefined;
          return (
            <Bubble
              message={item}
              mine={item.senderDid === accountId}
              replyHandle={item.replyTo?.kind === 'message' ? handleOf(item.replyTo.senderDid) : undefined}
              hoverActions={hoverActions}
              onReply={() => setReplyTo(item)}
              onOpenReply={target && loaded(target) ? () => scrollTo(target) : undefined}
            />
          );
        }}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[column.contentStyle, styles.list]}
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) query.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        ListEmptyComponent={
          <View style={styles.empty}>
            <QueryState
              pending={query.isPending}
              error={query.error}
              emptyText={t('chat.noMessages')}
              onRetry={() => void query.refetch()}
            />
          </View>
        }
        ListFooterComponent={query.isFetchingNextPage ? <QueryState pending error={null} /> : null}
      />
      <View
        style={[
          styles.composer,
          column.contentStyle,
          { backgroundColor: theme.page, borderTopColor: theme.border, paddingBottom: Math.max(insets.bottom, Spacing.two) },
        ]}>
        {replyTo && (
          <View style={styles.replying}>
            <SymbolView
              name={INTERACTION_ICONS.reply}
              size={14}
              tintColor={theme.muted}
            />
            <ThemedText type="meta" numberOfLines={1} style={styles.replyText}>
              {replyLine}
            </ThemedText>
            <Pressable
              onPress={() => setReplyTo(null)}
              style={styles.dismiss}
              accessibilityRole="button"
              accessibilityLabel={t('chat.cancelReply')}>
              <SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' }} size={14} tintColor={theme.muted} />
            </Pressable>
          </View>
        )}
        <View style={styles.inputRow}>
          <TextField
            value={draft}
            onChangeText={setDraft}
            placeholder={t('chat.placeholder')}
            accessibilityLabel={t('chat.messageLabel')}
            maxLength={MAX_LENGTH}
            multiline
            style={styles.input}
          />
          <Button
            label={t('chat.send')}
            onPress={submit}
            disabled={!draft.trim()}
            loading={send.isPending}
            size="small"
          />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

// A message can be only an embed, with no text.
const withFallback = (text: string, t: TFunction) => text || t('chat.attachment');

function replyExcerpt(reply: ChatReply, t: TFunction, acct?: string) {
  if (reply.kind !== 'message') return t(reply.kind === 'deleted' ? 'chat.deleted' : 'chat.replyUnavailable');
  const text = withFallback(reply.text, t);
  return acct ? t('chat.replyExcerpt', { acct, text }) : text;
}

function Bubble({
  message,
  mine,
  replyHandle,
  hoverActions,
  onReply,
  onOpenReply,
}: {
  message: ChatMessage;
  mine: boolean;
  replyHandle?: string;
  hoverActions: boolean;
  onReply: () => void;
  onOpenReply?: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const time = shortRelativeTime(message.sentAt);
  const text = message.deleted ? t('chat.deleted') : message.text;
  const reply = message.replyTo;
  const excerpt = reply && replyExcerpt(reply, t, replyHandle);
  const openActions = () => {
    if (message.deleted) return;
    tapHaptic();
    useOverlay.getState().open({ kind: 'message', text: message.text, onReply });
  };
  const label = t(mine ? 'chat.sentByYou' : 'chat.sentByThem', { text, time });
  const [hovered, setHovered] = useRecyclingState(false, [message.id]);
  const toolbar = hoverActions && hovered && !message.deleted;

  return (
    <View style={[styles.item, mine ? styles.mine : styles.theirs, toolbar && styles.raised]}>
      {reply && (
        <Pressable
          disabled={!onOpenReply}
          onPress={onOpenReply}
          accessibilityRole={onOpenReply ? 'button' : undefined}
          accessibilityLabel={t('chat.inReplyTo', { text: excerpt })}
          style={styles.replyTo}>
          <SymbolView
            name={INTERACTION_ICONS.reply}
            size={12}
            tintColor={theme.muted}
          />
          <ThemedText type="meta" numberOfLines={1} style={styles.replyText}>
            {excerpt}
          </ThemedText>
        </Pressable>
      )}
      <Pressable
        onLongPress={openActions}
        disabled={message.deleted}
        accessibilityLabel={label}
        accessibilityActions={message.deleted ? undefined : [{ name: 'reply', label: t('chat.reply') }]}
        onAccessibilityAction={onReply}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        style={({ pressed }) => [
          styles.bubble,
          { backgroundColor: mine ? theme.primary : theme.surface },
          pressed && { opacity: Press.opacity },
        ]}>
        <ThemedText
          // Native long press opens the message actions, which include copying.
          selectable={Platform.OS === 'web'}
          style={[{ color: mine ? theme.onPrimary : theme.text }, message.deleted && styles.deleted]}>
          {text}
        </ThemedText>
        {toolbar && (
          <HoverToolbar style={mine ? styles.toolbarMine : styles.toolbarTheirs}>
            <View style={styles.toolbarRow}>
              <StatusActionButton
                icon={INTERACTION_ICONS.reply}
                label={t('chat.reply')}
                count={null}
                color={theme.muted}
                iconSize={ActionIcon.regular}
                onPress={onReply}
              />
              {!!message.text && (
                <StatusActionButton
                  icon={{ ios: 'doc.on.doc', android: 'content_copy', web: 'content_copy' }}
                  label={t('status.menu.copyText')}
                  count={null}
                  color={theme.muted}
                  iconSize={ActionIcon.regular}
                  onPress={() => void copyText(message.text)}
                />
              )}
            </View>
          </HoverToolbar>
        )}
      </Pressable>
      <ThemedText type="meta" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {time}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  list: {
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.three,
  },
  empty: {
    padding: Spacing.four,
  },
  item: {
    gap: Spacing.half,
    marginVertical: Spacing.one,
    maxWidth: '85%',
  },
  mine: {
    alignSelf: 'flex-end',
    alignItems: 'flex-end',
  },
  theirs: {
    alignSelf: 'flex-start',
    alignItems: 'flex-start',
  },
  bubble: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
  },
  deleted: {
    fontStyle: 'italic',
  },
  raised: {
    zIndex: 1,
  },
  toolbarMine: {
    right: Spacing.two,
  },
  toolbarTheirs: {
    left: Spacing.two,
  },
  toolbarRow: {
    flexDirection: 'row',
  },
  replyTo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    maxWidth: '100%',
    minHeight: TouchTarget,
  },
  replyText: {
    flexShrink: 1,
  },
  replying: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  dismiss: {
    width: TouchTarget,
    height: TouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: -Spacing.two,
  },
  composer: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    borderTopWidth: Hairline,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
  },
  input: {
    flex: 1,
    maxHeight: 120,
  },
});
