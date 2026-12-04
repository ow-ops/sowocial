import type { SymbolViewProps } from 'expo-symbols';

import type { Interaction } from '@/model/post';

export const INTERACTION_ICONS: Record<Interaction, SymbolViewProps['name']> = {
  reply: { ios: 'arrowshape.turn.up.left', android: 'reply', web: 'reply' },
  reblog: { ios: 'arrow.2.squarepath', android: 'repeat', web: 'repeat' },
  favourite: { ios: 'star', android: 'star', web: 'star' },
};
