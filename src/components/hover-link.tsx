import type { ReactNode } from 'react';
import { Pressable, StyleSheet, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { webLink } from '@/utils/web-link';

// Web only: an <a> that underlines on hover. Kept out of the tab order since the row it sits in
// already has a keyboard path to the same place.
export function HoverLink({
  href,
  onOpen,
  style,
  children,
}: {
  href: string;
  onOpen: () => void;
  style?: StyleProp<ViewStyle>;
  children: (underline: StyleProp<TextStyle>) => ReactNode;
}) {
  return (
    <Pressable {...webLink(href, onOpen)} accessible={false} focusable={false} style={style}>
      {({ hovered }) => children(hovered && styles.underline)}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  underline: {
    textDecorationLine: 'underline',
  },
});
