import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Hairline, Radius, Shadow, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

// Floats on the hovered row's top edge; the row needs `zIndex` so a neighbour can't cover it.
export function HoverToolbar({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const theme = useTheme();
  return <View style={[styles.toolbar, { backgroundColor: theme.page, borderColor: theme.border }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  toolbar: {
    position: 'absolute',
    top: -Spacing.three,
    borderWidth: Hairline,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    paddingHorizontal: Spacing.one,
    boxShadow: Shadow.raised,
  },
});
