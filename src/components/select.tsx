import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet } from 'react-native';

import { NativeMenu } from '@/components/native-menu';
import { ThemedText } from '@/components/themed-text';
import { Press, Spacing, TouchTarget } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type SelectProps<T extends string> = {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  // SF Symbol for the options that are not selected; the Android menu is text only.
  icon?: string;
};

export function Select<T extends string>({ label, value, options, onChange, icon = 'circle' }: SelectProps<T>) {
  const theme = useTheme();
  const current = options.find((o) => o.value === value)?.label ?? value;
  return (
    <NativeMenu
      label={label}
      trigger="custom"
      groups={[
        {
          key: 'own',
          items: options.map((o) => ({
            key: o.value,
            title: o.label,
            icon: o.value === value ? 'checkmark' : icon,
            onPress: () => onChange(o.value),
          })),
        },
      ]}
      renderTrigger={(open, expanded) => (
        <Pressable
          onPress={open}
          accessibilityRole="button"
          accessibilityLabel={`${label}, ${current}`}
          aria-haspopup="menu"
          aria-expanded={expanded}
          style={({ pressed }) => [styles.select, pressed && { opacity: Press.opacity }]}>
          <ThemedText type="meta" themeColor="primary" numberOfLines={1} style={styles.value}>
            {current}
          </ThemedText>
          <SymbolView name={{ ios: 'chevron.up.chevron.down', android: 'unfold_more', web: 'unfold_more' }} size={14} tintColor={theme.primary} />
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  select: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.half,
    minHeight: TouchTarget,
    flexShrink: 1,
  },
  value: {
    flexShrink: 1,
  },
});
