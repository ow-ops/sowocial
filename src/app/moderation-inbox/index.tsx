import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { intlLocale, t as translate } from '@/i18n';
import {
  actionName,
  subjectId,
  subjectKind,
  useAccountStanding,
  useActionedSubjects,
  useYourReports,
  type ActionedSubject,
  type YourReport,
} from '@/api/bsky/moderation-inbox';
import { InfiniteList } from '@/components/infinite-list';
import { QueryState } from '@/components/query-state';
import { SegmentedControl } from '@/components/segmented-control';
import { Row, Section } from '@/components/settings';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { shortRelativeTime } from '@/utils/relative-time';

const STANDINGS = ['good', 'warning', 'atRisk'] as const;

type Tab = 'actioned' | 'reports';
const TABS: Tab[] = ['reports', 'actioned'];

export default function ModerationInbox() {
  const { t } = useTranslation();
  const theme = useTheme();
  const standing = useAccountStanding();
  const [tab, setTab] = useState<Tab>('reports');
  const status = standing.data && standingRow(standing.data);
  const header = (
    <View style={[styles.header, { backgroundColor: theme.page }]}>
      {(status || !standing.data) && (
        <Section title={t('moderation.inbox.status')}>
          <QueryState pending={standing.isPending} error={standing.error} onRetry={() => void standing.refetch()} />
          {status}
        </Section>
      )}
      <SegmentedControl
        label={t('moderation.inbox.title')}
        options={TABS.map((value) => ({ value, label: t(`moderation.inbox.${value}`) }))}
        value={tab}
        onChange={setTab}
      />
    </View>
  );
  const List = tab === 'actioned' ? ActionedList : ReportList;
  return <List header={header} refreshStanding={() => standing.refetch()} />;
}

type ListProps = { header: ReactElement; refreshStanding: () => Promise<unknown> };

function ActionedList({ header, refreshStanding }: ListProps) {
  const { t } = useTranslation();
  const query = useActionedSubjects();
  return (
    <InfiniteList
      title={t('moderation.inbox.title')}
      header={header}
      query={query}
      onRefresh={() => Promise.all([refreshStanding(), query.refetch({ throwOnError: true })])}
      keyExtractor={(item) => `${item.src}:${subjectId(item.subject)}`}
      renderItem={subjectRow}
      emptyText={t('moderation.inbox.noActions')}
    />
  );
}

function ReportList({ header, refreshStanding }: ListProps) {
  const { t } = useTranslation();
  const query = useYourReports();
  return (
    <InfiniteList
      title={t('moderation.inbox.title')}
      header={header}
      query={query}
      onRefresh={() => Promise.all([refreshStanding(), query.refetch({ throwOnError: true })])}
      keyExtractor={(report) => `${report.src}:${report.id}`}
      renderItem={reportRow}
      emptyText={t('moderation.inbox.noReports')}
    />
  );
}

// Rows are built here rather than in components, so Section can group them with the rows around them.
// A standing this app does not know still shows a suspension.
function standingRow(status: NonNullable<ReturnType<typeof useAccountStanding>['data']>) {
  const standing = STANDINGS.find((s) => s === status.standing);
  const { state, expiresAt } = status.enforcement ?? {};
  const until = expiresAt ?? status.expiresAt;
  const detail =
    state !== 'suspended' && state !== 'takendown'
      ? undefined
      : until
        ? translate('moderation.inbox.suspendedUntil', { date: new Date(until).toLocaleDateString(intlLocale()) })
        : translate('moderation.inbox.suspended');
  if (standing) return <Row title={translate(`moderation.inbox.standing.${standing}`)} detail={detail} />;
  return detail ? <Row title={detail} /> : null;
}

function subjectRow(item: ActionedSubject) {
  const subject = subjectId(item.subject);
  const detail = [
    item.latestAction && translate(`moderation.inbox.action.${actionName(item.latestAction.type)}`),
    item.appeal?.state === 'pending' && translate('moderation.inbox.appealed'),
    shortRelativeTime(item.updatedAt),
  ];
  return (
    <View style={styles.item}>
      <Row
        title={translate(`moderation.inbox.own.${subjectKind(item.subject)}`)}
        detail={detail.filter(Boolean).join(' · ')}
        chevron={!!subject}
        href={subject ? `/moderation-inbox/subject?subject=${encodeURIComponent(subject)}&src=${encodeURIComponent(item.src)}` : undefined}
      />
    </View>
  );
}

function reportRow(report: YourReport) {
  const outcome =
    report.status === 'pending'
      ? translate('moderation.inbox.pending')
      : report.lastActionTaken
        ? translate(`moderation.inbox.action.${actionName(report.lastActionTaken)}`)
        : translate('moderation.inbox.resolved');
  const { handle, text, href } = report.about;
  const kind = subjectKind(report.subject);
  const account = kind === 'account';
  return (
    <View style={styles.item}>
      <Row
        title={text ?? (account && handle ? `@${handle}` : translate(`moderation.inbox.reported.${kind}`))}
        detail={[!account && handle && `@${handle}`, outcome, shortRelativeTime(report.updatedAt)].filter(Boolean).join(' · ')}
        numberOfLines={1}
        titleEllipsize={text ? 'tail' : 'middle'}
        chevron={!!href}
        href={href}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    padding: Spacing.three,
    gap: Spacing.four,
  },
  // Spaced like ActionRow, the other settings row in a paged list.
  item: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
  },
});
