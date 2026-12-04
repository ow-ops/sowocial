import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { nearLimit } from '@/utils/graphemes';

export function LengthCounter({ left, max }: { left: number; max: number }) {
  const { t } = useTranslation();
  if (!nearLimit(left, max)) return null;
  return (
    <ThemedText
      type="meta"
      themeColor={left < 0 ? 'danger' : 'muted'}
      accessibilityLabel={t('compose.options.charactersLeft', { count: left })}
      accessibilityLiveRegion="polite"
      style={styles.counter}>
      {left}
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  counter: {
    alignSelf: 'flex-end',
    paddingHorizontal: Spacing.three,
  },
});
