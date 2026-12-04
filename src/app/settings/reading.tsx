import { useTranslation } from 'react-i18next';
import { Platform, View } from 'react-native';

import { Section, SettingsScreen, ToggleRow } from '@/components/settings';
import { useBothNetworks } from '@/components/source-badge';
import { SegmentedControl } from '@/components/segmented-control';
import { ThemedText } from '@/components/themed-text';
import { Outlined, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { PREF_OPTIONS, setPref, usePref } from '@/prefs/store';

type Toggle = 'alwaysShowSensitive' | 'alwaysExpandWarnings' | 'haptics' | 'altReminder' | 'columns' | 'mixedTimeline' | 'highlightDirect' | 'compactLinkPreviews';

function PrefToggleRow({ pref, title, detail }: { pref: Toggle; title: string; detail?: string }) {
  const value = usePref(pref);
  return <ToggleRow title={title} detail={detail} value={value} onChange={(next) => setPref(pref, next)} />;
}

export default function ReadingScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const autoplay = usePref('mediaAutoplay');
  const textSize = usePref('textSize');
  const density = usePref('density');
  const links = usePref('links');
  const bothNetworks = useBothNetworks();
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

      {bothNetworks && (
        <Section title={t('settings.reading.home')}>
          <PrefToggleRow
            pref="mixedTimeline"
            title={t('settings.reading.mixedTimeline')}
            detail={t('settings.reading.mixedTimelineDetail')}
          />
        </Section>
      )}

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
