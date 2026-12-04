import { Image } from 'expo-image';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useModeratedPost } from '@/api/bsky/moderation';
import { Avatar } from '@/components/avatar';
import { HoverLink } from '@/components/hover-link';
import { EmojiText, StatusContent } from '@/components/status-content';
import { ThemedText } from '@/components/themed-text';
import { Outlined, Radius, Spacing } from '@/constants/theme';
import { useAccountHref, useOpenAccount } from '@/hooks/use-open-account';
import { useOpenStatus, useStatusHref } from '@/hooks/use-open-status';
import { useTheme } from '@/hooks/use-theme';
import type { Post } from '@/model/post';
import { quoteCover, quoteLabel } from '@/utils/accessibility';
import { selectingText } from '@/utils/text-selection';
import { openInNewTab } from '@/utils/web-link';

export function QuotedPost({ post: original }: { post: Post }) {
  const { t } = useTranslation();
  const post = useModeratedPost(original);
  const theme = useTheme();
  const open = useOpenStatus();
  const statusHref = useStatusHref();
  const openAccount = useOpenAccount();
  const accountHref = useAccountHref();
  const covered = quoteCover(post);
  const image = covered ? undefined : post.media[0];
  return (
    <Pressable
      // Holds the quote's own links, so it cannot be an <a>.
      onPress={(event) => openInNewTab(event, statusHref(post)) || (!selectingText() && open(post, `/post/${post.id}`))}
      accessibilityRole="button"
      accessibilityLabel={quoteLabel(post)}
      accessibilityHint={t('status.card.opensPost')}
      // Sits inside the post, which has its own hover, so it needs a stronger one of its own.
      style={({ hovered, pressed }) => [
        styles.card,
        { borderColor: theme.border },
        (hovered || pressed) && { borderColor: theme.outline, backgroundColor: theme.page },
      ]}>
      <View style={styles.author}>
        <Avatar uri={post.author.avatar} size={20} />
        {Platform.OS === 'web' ? (
          <HoverLink
            href={accountHref(post.author.id, post.accountKey)}
            onOpen={() => openAccount(post.author.id, post.accountKey)}
            style={styles.name}>
            {(underline) => (
              <EmojiText type="name" numberOfLines={1} style={underline} text={post.author.displayName} emojis={post.author.emojis} />
            )}
          </HoverLink>
        ) : (
          <EmojiText type="name" numberOfLines={1} style={styles.name} text={post.author.displayName} emojis={post.author.emojis} />
        )}
        <ThemedText type="meta" numberOfLines={1} style={styles.handle}>
          @{post.author.handle}
        </ThemedText>
      </View>
      {covered ? <ThemedText themeColor="muted">{covered}</ThemedText> : <StatusContent content={post.content} account={post.accountKey} />}
      {image && !post.sensitive && (
        <Image
          source={image.previewUrl ?? image.url}
          recyclingKey={image.id}
          placeholder={image.blurhash ? { blurhash: image.blurhash } : undefined}
          cachePolicy="memory-disk"
          accessibilityLabel={image.alt}
          contentFit="cover"
          style={[styles.image, { backgroundColor: theme.surface }]}
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    ...Outlined,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  author: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  name: {
    flexShrink: 1,
  },
  handle: {
    flexShrink: 1,
  },
  image: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
  },
});
