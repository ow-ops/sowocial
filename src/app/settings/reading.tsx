import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Platform, View } from 'react-native';

import type { HomeFilterPref } from '@/api/ap/home-filters';
import { useServerFeature } from '@/api/ap/server';
import { capabilitiesFor } from '@/api/backend/capabilities';
import { setHomeFilter } from '@/api/home-sources';
import { useSession } from '@/auth/session';
import { Section, SettingsScreen, ToggleRow } from '@/components/settings';
import { useBothNetworks } from '@/components/source-badge';
import { SegmentedControl } from '@/components/segmented-control';
import { ThemedText } from '@/components/themed-text';
import { Outlined, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { PREF_OPTIONS, setPref, usePref } from '@/prefs/store';

type Toggle = 'alwaysShowSensitive' | 'alwaysExpandWarnings' | 'haptics' | 'altReminder' | 'compressImages' | 'columns' | 'mixedTimeline' | 'highlightDirect' | 'compactLinkPreviews' | 'resumeHome' | 'boostsCarousel';

function PrefToggleRow({ pref, title, detail }: { pref: Toggle; title: string; detail?: string }) {
  const value = usePref(pref);
  return <ToggleRow title={title} detail={detail} value={value} onChange={(next) => setPref(pref, next)} />;
}

function HomeFilterRow({ pref, title }: { pref: HomeFilterPref; title: string }) {
  const value = usePref(pref);
  const queryClient = useQueryClient();
  const { sessions } = useSession();
  return <ToggleRow title={title} value={value} onChange={(next) => setHomeFilter(queryClient, sessions, pref, next)} />;
}

export default function ReadingScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const autoplay = usePref('mediaAutoplay');
  const textSize = usePref('textSize');
  const density = usePref('density');
  const links = usePref('links');
  const bothNetworks = useBothNetworks();
  const { sessions } = useSession();
  const compressChoice = sessions.some((s) => capabilitiesFor(s.protocol).optionalImageCompression);
  const homeFilters = useServerFeature('homeFilters');
  const autoplayOptions = PREF_OPTIONS.mediaAutoplay.filter((value) => value !== 'wifi' || Platform.OS !== 'web');

  return (
    <SettingsScreen title={t('settings.reading.title')}>
      <Section title={t('settings.reading.textSize')}>
        <SegmentedControl
          label={t('settings.reading.textSize')}
          options={PREF_OPTIONS.textSize.map((value) => ({ value, label: t(`settings.reading.sizes.${value}`) }))}
          value={textSize}
          onChange={(value) => setPref('textSize', value)}
        />
        <View style={[Outlined, { borderColor: theme.border, padding: Spacing.three }]}>
          <ThemedText>{t('settings.reading.preview')}</ThemedText>
        </View>
      </Section>

      <Section title={t('settings.reading.density')}>
        <SegmentedControl
          label={t('settings.reading.density')}
          options={PREF_OPTIONS.density.map((value) => ({ value, label: t(`settings.reading.densities.${value}`) }))}
          value={density}
          onChange={(value) => setPref('density', value)}
        />
        {Platform.OS === 'web' && <PrefToggleRow pref="columns" title={t('settings.reading.columns')} />}
        <PrefToggleRow
          pref="highlightDirect"
          title={t('settings.reading.highlightDirect')}
          detail={t('settings.reading.highlightDirectDetail')}
        />
      </Section>

      <Section title={t('settings.reading.home')}>
        <PrefToggleRow pref="resumeHome" title={t('settings.reading.resumeHome')} detail={t('settings.reading.resumeHomeDetail')} />
        <PrefToggleRow
          pref="boostsCarousel"
          title={t('settings.reading.boostsCarousel')}
          detail={t('settings.reading.boostsCarouselDetail')}
        />
        {homeFilters && (
          <>
            <HomeFilterRow pref="homeBoosts" title={t('settings.reading.homeBoosts')} />
            <HomeFilterRow pref="homeReplies" title={t('settings.reading.homeReplies')} />
            <HomeFilterRow pref="homeQuotes" title={t('settings.reading.homeQuotes')} />
            <HomeFilterRow pref="homeDirect" title={t('settings.reading.homeDirect')} />
          </>
        )}
        {bothNetworks && (
          <PrefToggleRow
            pref="mixedTimeline"
            title={t('settings.reading.mixedTimeline')}
            detail={t('settings.reading.mixedTimelineDetail')}
          />
        )}
      </Section>

      <Section title={t('settings.reading.media')}>
        <ThemedText type="meta">{t('settings.reading.autoplay')}</ThemedText>
        <SegmentedControl
          label={t('settings.reading.autoplay')}
          options={autoplayOptions.map((value) => ({ value, label: t(`settings.reading.autoplayOptions.${value}`) }))}
          value={autoplay === 'wifi' && Platform.OS === 'web' ? 'always' : autoplay}
          onChange={(value) => setPref('mediaAutoplay', value)}
        />
        {Platform.OS !== 'ios' && (
          <PrefToggleRow pref="alwaysShowSensitive" title={t('settings.reading.alwaysShowSensitive')} />
        )}
        <PrefToggleRow pref="alwaysExpandWarnings" title={t('settings.reading.alwaysExpandWarnings')} />
        <PrefToggleRow
          pref="compactLinkPreviews"
          title={t('settings.reading.compactLinkPreviews')}
          detail={t('settings.reading.compactLinkPreviewsDetail')}
        />
        {compressChoice && (
          <PrefToggleRow
            pref="compressImages"
            title={t('settings.reading.compressImages')}
            detail={bothNetworks ? t('settings.reading.compressImagesDetail') : undefined}
          />
        )}
      </Section>

      {Platform.OS !== 'web' && (
        <Section title={t('settings.reading.links')}>
          <SegmentedControl
            label={t('settings.reading.links')}
            options={PREF_OPTIONS.links.map((value) => ({ value, label: t(`settings.reading.linkOptions.${value}`) }))}
            value={links}
            onChange={(value) => setPref('links', value)}
          />
        </Section>
      )}

      <Section title={t('settings.reading.feedback')}>
        {Platform.OS === 'ios' && <PrefToggleRow pref="haptics" title={t('settings.reading.haptics')} />}
        <PrefToggleRow pref="altReminder" title={t('settings.reading.altReminder')} />
      </Section>
    </SettingsScreen>
  );
}
