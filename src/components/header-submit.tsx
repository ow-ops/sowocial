import { ActivityIndicator, Platform, Pressable, StyleSheet } from 'react-native';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
};

// The header's confirm action: a pill on Android, a text button elsewhere, like the system headers.
export function HeaderSubmit({ label, onPress, disabled = false, loading = false }: Props) {
  const theme = useTheme();
  if (Platform.OS === 'android') {
    return <Button label={label} onPress={onPress} disabled={disabled} loading={loading} size="small" />;
  }
  if (loading) return <ActivityIndicator color={theme.primary} />;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={12}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={styles.button}>
      <ThemedText type="label" themeColor={disabled ? 'muted' : 'primary'}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    paddingHorizontal: Spacing.two,
  },
});
