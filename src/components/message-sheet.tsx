import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Row } from '@/components/settings';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { copyText } from '@/utils/share';

export function MessageSheet({ text, onReply, onDone }: { text: string; onReply: () => void; onDone: () => void }) {
  const { t } = useTranslation();
  const run = (action: () => void) => () => {
    onDone();
    action();
  };
  return (
    <View style={styles.content}>
      <ThemedText type="name" accessibilityRole="header">
        {t('chat.messageActions')}
      </ThemedText>
      <Row title={t('chat.reply')} onPress={run(onReply)} />
      {!!text && <Row title={t('status.menu.copyText')} onPress={run(() => void copyText(text))} />}
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: Spacing.three,
  },
});
