import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TextInput } from 'react-native';

import { intlLocale } from '@/i18n';
import { actionName, subjectKind, useActionedSubject, useAppeal, type SubjectDetail } from '@/api/bsky/moderation-inbox';
import { Button } from '@/components/button';
import { QueryState } from '@/components/query-state';
import { Row, Section, SettingsScreen } from '@/components/settings';
import { ThemedText, textStyles } from '@/components/themed-text';
import { BorderWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { confirmAction } from '@/utils/dialog';
import { shortRelativeTime } from '@/utils/relative-time';
import { showToast } from '@/utils/toast';

const ENFORCEMENTS = ['none', 'labeled', 'removed', 'suspended', 'takendown'] as const;
// maxGraphemes of the appeal reason.
const REASON_LIMIT = 2000;

const dateOf = (iso: string) => new Date(iso).toLocaleDateString(intlLocale());

export default function ActionedSubjectScreen() {
  const { t } = useTranslation();
  const { subject, src } = useLocalSearchParams<{ subject: string; src: string }>();
  const query = useActionedSubject(src, subject);
  return (
    <SettingsScreen title={query.data ? t(`moderation.inbox.own.${subjectKind(query.data.subject)}`) : t('moderation.inbox.title')} onRefresh={() => query.refetch()}>
      <QueryState pending={query.isPending} error={query.error} onRetry={() => void query.refetch()} />
      {query.data && <SubjectBody detail={query.data} />}
    </SettingsScreen>
  );
}

function SubjectBody({ detail }: { detail: SubjectDetail }) {
  const { t } = useTranslation();
  const { state, expiresAt, labels } = detail.enforcement;
  const enforcement = ENFORCEMENTS.find((e) => e === state);
  const until = expiresAt && state === 'suspended' ? t('moderation.inbox.suspendedUntil', { date: dateOf(expiresAt) }) : undefined;
  return (
    <>
      {enforcement && (
        <Section title={t('moderation.inbox.status')}>
          <Row title={until ?? t(`moderation.inbox.enforcement.${enforcement}`)} detail={labels?.length ? labels.join(', ') : undefined} />
        </Section>
      )}
      {detail.actions.length > 0 && (
        <Section title={t('moderation.inbox.history')}>
          {detail.actions.map((action) => (
            <Row
              key={action.id}
              title={t(`moderation.inbox.action.${actionName(action.type)}`)}
              detail={[action.labels?.join(', '), shortRelativeTime(action.createdAt), action.reversedAt && t('moderation.inbox.reversed')]
                .filter(Boolean)
                .join(' · ')}
            />
          ))}
        </Section>
      )}
      <AppealSection detail={detail} />
    </>
  );
}

function AppealSection({ detail }: { detail: SubjectDetail }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [reason, setReason] = useState('');
  const appeal = useAppeal(detail);
  const { state, outcome, appealableUntil } = detail.appeal ?? {};

  if (!detail.availableActions?.includes('appeal')) {
    const status =
      state === 'pending'
        ? t('moderation.inbox.appealPending')
        : state === 'resolved'
          ? t(outcome === 'approved' ? 'moderation.inbox.appealApproved' : outcome === 'denied' ? 'moderation.inbox.appealDenied' : 'moderation.inbox.appealReviewed')
          : state === 'expired'
            ? t('moderation.inbox.appealClosed')
            : undefined;
    return status ? (
      <Section title={t('moderation.inbox.appeal')}>
        <ThemedText themeColor="muted">{status}</ThemedText>
      </Section>
    ) : null;
  }

  const send = () =>
    confirmAction(
      t('moderation.inbox.appealConfirm'),
      t('moderation.inbox.appeal'),
      () =>
        appeal.mutate(reason.trim(), {
          onSuccess: () => {
            setReason('');
            showToast(t('moderation.inbox.appealSent'));
          },
        }),
      { destructive: false },
    );

  return (
    <Section title={t('moderation.inbox.appeal')}>
      {appealableUntil && <ThemedText type="meta">{t('moderation.inbox.appealUntil', { date: dateOf(appealableUntil) })}</ThemedText>}
      <TextInput
        value={reason}
        onChangeText={setReason}
        placeholder={t('moderation.inbox.appealPlaceholder')}
        placeholderTextColor={theme.muted}
        selectionColor={theme.primary}
        multiline
        maxLength={REASON_LIMIT}
        accessibilityLabel={t('moderation.inbox.appeal')}
        style={[styles.reason, { color: theme.heading, borderColor: theme.outline }]}
      />
      <Button label={t('moderation.inbox.appeal')} loading={appeal.isPending} disabled={!reason.trim()} onPress={send} />
    </Section>
  );
}

const styles = StyleSheet.create({
  reason: {
    minHeight: 120,
    ...textStyles.input,
    padding: Spacing.three,
    borderWidth: BorderWidth.input,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    textAlignVertical: 'top',
  },
});
