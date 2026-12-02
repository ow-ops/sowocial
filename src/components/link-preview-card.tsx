import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { LinkPreview } from '@/api/link-preview';
import { useLinkPreview } from '@/api/search';
import { ThemedText } from '@/components/themed-text';
import { Outlined, Radius, Spacing } from '@/constants/theme';
import { useOpenUrl } from '@/hooks/use-open-url';
import { useTheme } from '@/hooks/use-theme';
import type { Card } from '@/model/post';
import { usePref } from '@/prefs/store';
import { isWebUrl } from '@/utils/links';
import { webLink } from '@/utils/web-link';

const THUMBNAIL = 80;

export function LinkPreviewCard({ url, card }: { url: string; card?: Card }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const openUrl = useOpenUrl();
  const collapsed = usePref('compactLinkPreviews');
  const { data: fetched } = useLinkPreview(card ? undefined : url);
  const preview: LinkPreview | null | undefined = card
    ? {
        'og:title': card.title,
        'og:description': card.description,
        'og:site_name': card.provider,
        'og:image': card.image,
      }
    : fetched;
  const title = preview?.['og:title'];
  if (!preview || !title) return null;

  const image = preview['og:image'];
  const width = preview['og:image:width'];
  const height = preview['og:image:height'];
  const description = preview['og:description'];
  const site = preview['og:site_name'] ?? new URL(url).hostname;
  // A square or portrait image is usually a logo or avatar, which reads better as a thumbnail.
  const compact = collapsed || (!!width && !!height && width <= height);

  const thumbnail = image && (
    <Image
      source={image}
      recyclingKey={image}
      cachePolicy="memory-disk"
      accessibilityLabel={preview['og:image:alt']}
      contentFit="cover"
      style={
        compact
          ? [styles.thumbnail, { backgroundColor: theme.surface }]
          : [styles.image, { backgroundColor: theme.surface, aspectRatio: width && height ? width / height : 16 / 9 }]
      }
    />
  );

  return (
    <Pressable
      {...(isWebUrl(url) ? webLink(url, () => openUrl(url)) : { onPress: () => openUrl(url) })}
      accessibilityRole="link"
      accessibilityLabel={title}
      accessibilityHint={t('status.linkPreview.opens', { site })}
      style={({ hovered }) => [styles.card, compact && styles.row, { borderColor: hovered ? theme.outline : theme.border }]}>
      {!compact && thumbnail}
      <View style={[styles.text, compact && styles.compactText]}>
        <ThemedText type="meta" numberOfLines={1}>
          {site}
        </ThemedText>
        <ThemedText type="label" themeColor="heading" numberOfLines={collapsed ? 1 : 2}>
          {title}
        </ThemedText>
        {!!description && <ThemedText numberOfLines={collapsed ? 1 : compact ? 2 : 3}>{description}</ThemedText>}
      </View>
      {compact && thumbnail}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    ...Outlined,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  image: {
    width: '100%',
  },
  thumbnail: {
    width: THUMBNAIL,
    height: THUMBNAIL,
    margin: Spacing.two,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
  },
  text: {
    padding: Spacing.three,
    gap: Spacing.one,
  },
  compactText: {
    flex: 1,
    minWidth: 0,
  },
});
