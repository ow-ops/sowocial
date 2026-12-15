import { SymbolView } from 'expo-symbols';
import { useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { StatusCard } from '@/components/status-card';
import { ThemedText } from '@/components/themed-text';
import { Hairline, Outlined, Press, Spacing } from '@/constants/theme';
import { useColumn } from '@/hooks/use-column';
import { useTheme } from '@/hooks/use-theme';
import type { Post } from '@/model/post';

const MAX_CARD_WIDTH = 320;
const CARD_HEIGHT = 380;

export function BoostsCarousel({ boosts }: { boosts: Post[] }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { columnWidth, card } = useColumn();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const [offset, setOffset] = useState(0);
  const [atEnd, setAtEnd] = useState(false);
  const cardWidth = Math.min(MAX_CARD_WIDTH, Math.round(columnWidth * 0.85));
  const step = cardWidth + Spacing.two;
  const page = (direction: 1 | -1) =>
    scroller.current?.scrollTo({ x: Math.max(0, offset + direction * step), animated: true });

  const row = (
    <View
      style={[
        styles.carousel,
        { borderColor: theme.border, backgroundColor: theme.surface },
        card ? [Outlined, styles.clip] : styles.bottomEdge,
      ]}>
      <View style={styles.header}>
        <ThemedText type="meta" accessibilityRole="header" style={styles.title}>
          {t('timeline.boostsCarousel.title', { count: boosts.length })}
        </ThemedText>
        {Platform.OS === 'web' && (
          <>
            <Arrow icon="chevron_left" label={t('timeline.boostsCarousel.previous')} disabled={offset <= 0} onPress={() => page(-1)} />
            <Arrow icon="chevron_right" label={t('timeline.boostsCarousel.next')} disabled={atEnd} onPress={() => page(1)} />
          </>
        )}
      </View>
      <ScrollView
        ref={scroller}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={step}
        decelerationRate="fast"
        onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
          setOffset(contentOffset.x);
          setAtEnd(contentOffset.x + layoutMeasurement.width >= contentSize.width - 1);
        }}
        scrollEventThrottle={100}
        contentContainerStyle={styles.strip}>
        {boosts.map((boost) => (
          <View
            key={boost.key}
            style={[styles.card, { width: cardWidth, borderColor: theme.border, backgroundColor: theme.page }]}>
            <StatusCard status={boost} flat separator={false} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
  // Matches the post cards around it on wide web.
  return card ? <View style={styles.cardGap}>{row}</View> : row;
}

function Arrow({ icon, label, disabled, onPress }: { icon: 'chevron_left' | 'chevron_right'; label: string; disabled: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.arrow, { opacity: disabled ? Press.disabled : pressed ? Press.opacity : 1 }]}>
      <SymbolView name={{ web: icon }} size={20} tintColor={theme.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  carousel: {
    paddingVertical: Spacing.three,
    gap: Spacing.two,
  },
  bottomEdge: {
    borderBottomWidth: Hairline,
  },
  clip: {
    overflow: 'hidden',
  },
  cardGap: {
    paddingBottom: Spacing.two,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
  },
  title: {
    flex: 1,
  },
  arrow: {
    padding: Spacing.one,
  },
  strip: {
    paddingHorizontal: Spacing.three,
    gap: Spacing.two,
  },
  card: {
    ...Outlined,
    maxHeight: CARD_HEIGHT,
    overflow: 'hidden',
  },
});
