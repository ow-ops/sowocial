import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useAnnualReport, useAnnualReportState, useGenerateAnnualReport, useWrapstodonYear } from '@/api/ap/annual-report';
import { Button } from '@/components/button';
import { QueryState } from '@/components/query-state';
import { ServerFeatureGate } from '@/components/server-feature-gate';
import { Row, Section, SettingsScreen } from '@/components/settings';
import { StatusCard } from '@/components/status-card';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { intlLocale } from '@/i18n';
import { shareUrl } from '@/utils/share';

export default function Wrapstodon() {
  const { t } = useTranslation();
  // wrapstodonYear only ever gives the current year.
  const title = t('timeline.wrapstodon.title', { year: new Date().getFullYear() });
  return (
    <ServerFeatureGate title={title} feature="annualReports">
      <WrapstodonScreen title={title} />
    </ServerFeatureGate>
  );
}

function WrapstodonScreen({ title }: { title: string }) {
  const { t } = useTranslation();
  const year = useWrapstodonYear();
  return (
    <SettingsScreen title={title}>
      {year ? <AnnualReport year={year} /> : <ThemedText themeColor="muted">{t('common.unavailable')}</ThemedText>}
    </SettingsScreen>
  );
}

function AnnualReport({ year }: { year: number }) {
  const { t } = useTranslation();
  const state = useAnnualReportState(year);
  const generate = useGenerateAnnualReport(year);
  const available = state.data === 'available';
  const report = useAnnualReport(year, available);

  if (state.data === 'eligible') {
    return <Button label={t('timeline.wrapstodon.build')} loading={generate.isPending} onPress={() => generate.mutate()} />;
  }
  if (state.data === 'ineligible') return <ThemedText themeColor="muted">{t('timeline.wrapstodon.ineligible')}</ThemedText>;
  if (!available || !report.data) {
    return (
      <QueryState
        pending={state.isPending || state.data === 'generating' || (available && report.isPending)}
        pendingLabel={state.data === 'generating' ? t('timeline.wrapstodon.building') : undefined}
        error={state.error ?? report.error}
        onRetry={() => void (state.error ? state.refetch() : report.refetch())}
      />
    );
  }

  const { archetype, posts, followers, hashtag, post, shareUrl: link } = report.data;
  return (
    <>
      {archetype && (
        <View style={styles.intro}>
          <ThemedText type="title" accessibilityRole="header">
            {t(`timeline.wrapstodon.archetypes.${archetype}.name`)}
          </ThemedText>
          <ThemedText>{t(`timeline.wrapstodon.archetypes.${archetype}.description`)}</ThemedText>
        </View>
      )}
      <View style={styles.stats}>
        <Stat value={posts} label={t('timeline.wrapstodon.posts', { count: posts })} />
        <Stat value={followers} label={t('timeline.wrapstodon.followers', { count: followers })} />
      </View>
      {hashtag && (
        <Section title={t('timeline.wrapstodon.hashtag')}>
          <Row
            title={`#${hashtag.name}`}
            detail={t('timeline.wrapstodon.hashtagCount', { count: hashtag.count })}
            chevron
            href={`/tag/${encodeURIComponent(hashtag.name)}`}
          />
        </Section>
      )}
      {post && (
        <Section title={t('timeline.wrapstodon.post')}>
          <StatusCard status={post} />
        </Section>
      )}
      {link && <Button label={t('common.share')} variant="outline" onPress={() => void shareUrl(link)} />}
    </>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  const number = new Intl.NumberFormat(intlLocale()).format(value);
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${number} ${label}`}>
      <ThemedText type="display" style={styles.number}>
        {number}
      </ThemedText>
      <ThemedText type="meta">{label}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  intro: {
    gap: Spacing.oneHalf,
    paddingHorizontal: Spacing.three,
  },
  stats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.four,
    paddingHorizontal: Spacing.three,
  },
  stat: {
    flexGrow: 1,
    minWidth: 120,
    gap: Spacing.one,
  },
  number: {
    fontVariant: ['tabular-nums'],
  },
});
