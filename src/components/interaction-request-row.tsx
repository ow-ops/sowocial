import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Excerpt, InteractionRequestActions, PENDING_ICONS, RowShell, summarize } from '@/components/notification-rows';
import { EmojiText } from '@/components/status-content';
import { ThemedText } from '@/components/themed-text';
import type { InteractionRequest } from '@/model/post';
import { webLink } from '@/utils/web-link';

const AVATAR_HIT_SLOP = 6;

export function InteractionRequestRow({ request }: { request: InteractionRequest }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { author } = request;
  // A reply is what gets approved, so it is shown instead of the post it answers.
  const post = request.reply ?? request.post;
  const action = t(`notifications.pending.${request.interaction}`);
  const path = `/post/${post.id}` as const;
  const profile = `/account/${author.id}` as const;

  return (
    <RowShell
      summary={summarize(t, { text: t('notifications.row.sentence', { who: author.displayName, action }), unread: false, status: post, createdAt: request.createdAt })}
      hint={t('notifications.row.opensPost')}
      onPress={() => router.push(path)}
      href={path}
      icon={PENDING_ICONS[request.interaction]}>
      <Pressable
        hitSlop={AVATAR_HIT_SLOP}
        accessibilityRole="button"
        {...webLink(profile, () => router.push(profile))}
        accessibilityLabel={t('notifications.row.openAccount', { acct: author.handle })}>
        <Avatar uri={author.avatar} size={36} />
      </Pressable>
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <EmojiText type="name" numberOfLines={1} text={author.displayName} emojis={author.emojis} />
        <ThemedText type="meta">{action}</ThemedText>
      </View>
      {/* Keyed, so a recycled row does not keep another request's answer in flight. */}
      <InteractionRequestActions key={request.id} request={request} />
      <Excerpt status={post} />
    </RowShell>
  );
}
