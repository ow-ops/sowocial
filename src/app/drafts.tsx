import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useCapabilities } from '@/api/backend';
import { deleteServerDraft, useServerDrafts } from '@/api/drafts';
import { accountKey, useAuthedSession } from '@/auth/session';
import { Button } from '@/components/button';
import { QueryState } from '@/components/query-state';
import { Row, Section, SettingsScreen } from '@/components/settings';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { shortRelativeTime } from '@/utils/relative-time';
import { confirmAction } from '@/utils/dialog';
import { showError } from '@/utils/toast';
import { deleteDraft, loadDrafts, onDraftsChange, saveDraft, sweepDraftFiles, type SavedDraft } from '@/utils/drafts';

type Item = { draft: SavedDraft; server: boolean; loadable: boolean };

export default function DraftsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const owner = accountKey(useAuthedSession());
  const queryClient = useQueryClient();
  const [drafts, setDrafts] = useState<SavedDraft[]>([]);
  const serverDrafts = useServerDrafts();
  const capabilities = useCapabilities();
  useFocusEffect(
    useCallback(() => {
      const reload = () => setDrafts(loadDrafts(owner));
      reload();
      sweepDraftFiles();
      return onDraftsChange(reload);
    }, [owner]),
  );

  // A Bluesky draft opened here is copied to this device, where the composer reads it, and the copy stands in for it.
  const copied = new Set(drafts.map((d) => d.serverId));
  const items: Item[] = [
    ...drafts.map((draft) => ({ draft, server: false, loadable: true })),
    ...(serverDrafts.data ?? []).filter((s) => !copied.has(s.draft.id)).map((s) => ({ ...s, server: true })),
  ].sort((a, b) => b.draft.updatedAt - a.draft.updatedAt);

  const open = ({ draft, server }: Item) => {
    if (server) saveDraft(owner, draft);
    router.replace({ pathname: '/compose', params: { draft: draft.id } });
  };

  const remove = ({ draft, server }: Item) =>
    confirmAction(t('compose.drafts.discardConfirm'), t('compose.drafts.discard'), async () => {
      try {
        if (!server) deleteDraft(owner, draft.id);
        if (draft.serverId) await deleteServerDraft(queryClient, owner, draft.serverId);
      } catch (error) {
        showError(t('compose.drafts.deleteFailed'), error instanceof Error ? error.message : undefined);
      }
    });

  return (
    <SettingsScreen title={t('common.nav.drafts')}>
      {items.length === 0 && !serverDrafts.isLoading && !serverDrafts.error ? (
        <ThemedText themeColor="muted" style={styles.empty}>
          {t('compose.drafts.empty')}
        </ThemedText>
      ) : (
        <Section title={t('common.nav.drafts')}>
          {items.map((item) => {
            const { draft, server, loadable } = item;
            const [first] = draft.segments;
            const title = first.text.trim() || draft.warning.trim() || t('compose.drafts.noText');
            const details = [
              shortRelativeTime(new Date(draft.updatedAt).toISOString()),
              draft.replyTo ? t('compose.drafts.reply') : draft.quote ? t('compose.drafts.quote') : null,
              draft.segments.length > 1 ? t('compose.drafts.posts', { count: draft.segments.length }) : null,
              first.media.length ? t('compose.scheduled.attachments', { count: first.media.length }) : null,
              first.poll ? t('compose.drafts.poll') : null,
              capabilities.serverDrafts && !server && !draft.serverId ? t('compose.drafts.onDevice') : null,
              loadable ? null : t('compose.drafts.cannotOpen'),
            ].filter(Boolean);
            return (
              <View key={draft.id} style={styles.item}>
                <Row
                  title={title}
                  detail={details.join(' · ')}
                  chevron={loadable}
                  onPress={loadable ? () => open(item) : undefined}
                  trailing={
                    <Button
                      label={t('compose.drafts.discard')}
                      accessibilityLabel={t('compose.drafts.discardA11y', { text: title })}
                      variant="outline"
                      size="small"
                      onPress={() => remove(item)}
                    />
                  }
                />
              </View>
            );
          })}
          <QueryState pending={serverDrafts.isLoading} error={serverDrafts.error} onRetry={() => void serverDrafts.refetch()} />
        </Section>
      )}
    </SettingsScreen>
  );
}

const styles = StyleSheet.create({
  empty: {
    padding: Spacing.four,
  },
  item: {
    paddingHorizontal: Spacing.three,
  },
});
