import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useAnswerAll, useInteractionRequests } from '@/api/ap/interaction-requests';
import { Button } from '@/components/button';
import { InfiniteList } from '@/components/infinite-list';
import { InteractionRequestRow } from '@/components/interaction-request-row';
import { ServerFeatureGate } from '@/components/server-feature-gate';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { InteractionRequest } from '@/model/post';
import { confirmAction } from '@/utils/dialog';
import { showToast } from '@/utils/toast';

export default function InteractionRequests() {
  const { t } = useTranslation();
  return (
    <ServerFeatureGate title={t('notifications.pending.title')} feature="interactionPolicies">
      <RequestList />
    </ServerFeatureGate>
  );
}

function RequestList() {
  const { t } = useTranslation();
  const query = useInteractionRequests();
  return (
    <InfiniteList
      title={t('notifications.pending.title')}
      header={<AnswerAll requests={query.data?.pages.flat() ?? []} />}
      query={query}
      keyExtractor={(r) => r.id}
      renderItem={(r) => <InteractionRequestRow request={r} />}
      emptyText={t('notifications.pending.empty')}
    />
  );
}

// Answers the requests loaded so far.
function AnswerAll({ requests }: { requests: InteractionRequest[] }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const answerAll = useAnswerAll();
  const [progress, setProgress] = useState({ done: 0, total: 0 });

  if (!answerAll.isPending && requests.length < 2) return null;

  const run = (accept: boolean) => {
    confirmAction(
      t(accept ? 'notifications.pending.acceptAllConfirm' : 'notifications.pending.rejectAllConfirm', { count: requests.length }),
      t(accept ? 'notifications.pending.acceptAll' : 'notifications.pending.rejectAll'),
      () => {
        setProgress({ done: 0, total: requests.length });
        answerAll.mutate(
          { requests, accept, onProgress: (done, total) => setProgress({ done, total }) },
          { onSuccess: (count) => showToast(t(accept ? 'notifications.pending.acceptedAll' : 'notifications.pending.rejectedAll', { count })) },
        );
      },
      { destructive: !accept },
    );
  };

  return (
    <View style={[styles.header, { backgroundColor: theme.page }]}>
      <View style={styles.actions}>
        <Button
          label={t('notifications.pending.acceptAll')}
          size="small"
          loading={answerAll.isPending && answerAll.variables.accept}
          disabled={answerAll.isPending}
          onPress={() => run(true)}
        />
        <Button
          label={t('notifications.pending.rejectAll')}
          variant="outline"
          size="small"
          loading={answerAll.isPending && !answerAll.variables.accept}
          disabled={answerAll.isPending}
          onPress={() => run(false)}
        />
      </View>
      {answerAll.isPending && (
        <ThemedText type="meta" accessibilityLiveRegion="polite">
          {t('notifications.pending.answering', progress)}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    padding: Spacing.three,
    gap: Spacing.two,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
