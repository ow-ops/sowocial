import { Platform, type GestureResponderEvent } from 'react-native';

// A keyboard press has no `button`, so it counts as a plain click.
type Click = { metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean; altKey?: boolean; button?: number };

// A modified or non-left click belongs to the browser: new tab, new window, download.
const plainClick = (event: GestureResponderEvent) => {
  const click = event as unknown as Click;
  return !click.metaKey && !click.ctrlKey && !click.shiftKey && !click.altKey && (click.button ?? 0) === 0;
};

// Props for a Text or Pressable that should act as a link. On web it renders as <a href>, so hover,
// cmd-click, middle-click and "copy link" behave like any site; a plain click still runs `open`.
export function webLink(href: string, open: () => void) {
  if (Platform.OS !== 'web') return { onPress: open };
  return {
    href,
    accessibilityRole: 'link' as const,
    onPress: (event: GestureResponderEvent) => {
      if (!plainClick(event)) return;
      event.preventDefault();
      open();
    },
  };
}

// For containers that hold other links and so cannot be an <a>: cmd or ctrl-click opens `href` in a new tab.
// Shift is left alone since it extends a text selection.
export function openInNewTab(event: GestureResponderEvent, href: string) {
  const click = event as unknown as Click;
  if (Platform.OS !== 'web' || !(click.metaKey || click.ctrlKey)) return false;
  window.open(href, '_blank', 'noopener');
  return true;
}
