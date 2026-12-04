import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, Switch, View } from 'react-native';

import { useCanModerate } from '@/api/ap/moderation';
import { useServerFeature } from '@/api/ap/server';
import { capabilitiesFor } from '@/api/backend/capabilities';
import { exportBackup, importBackup } from '@/backup/transfer';
import { useSession } from '@/auth/session';
import { AccountSwitcher } from '@/components/account-switcher';
import { AboutServerRow } from '@/components/about-server-row';
import { Button } from '@/components/button';
import { SegmentedControl } from '@/components/segmented-control';
import { PushSettings } from '@/components/push-settings';
import { Row, Section, SettingsScreen } from '@/components/settings';
import { OwnThemeNote, ThemeSlot } from '@/components/theme-slot';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme, useThemeState } from '@/hooks/use-theme';
import { importThemeFile } from '@/theme/import-file';
import { confirmAction } from '@/utils/dialog';
import {
  removeTweak,
  setAppearance,
  setTweakEnabled,
  APPEARANCES,
} from '@/theme/store';

export default function SettingsScreenRoute() {
  const { t } = useTranslation();
  const state = useThemeState();
  const theme = useTheme();
  const { session, sessions } = useSession();
  const queryClient = useQueryClient();
  const capabilities = session && capabilitiesFor(session.protocol);
  const moderator = useCanModerate();
  const interactionPolicies = useServerFeature('interactionPolicies');
  const migration = useServerFeature('migration');

  return (
    <SettingsScreen title={t('common.nav.settings')}>
      {session && <AccountSwitcher />}
      {capabilities?.push && Platform.OS !== 'web' && <PushSettings />}

      <Section title={t('settings.appearance.title')}>
        <SegmentedControl
          label={t('settings.appearance.title')}
          options={APPEARANCES.map((value) => ({ value, label: t(`settings.appearance.${value}`) }))}
          value={state.appearance}
          onChange={setAppearance}
        />
      </Section>

      <Section title={t('settings.reading.title')}>
        <Row title={t('settings.reading.title')} chevron href="/settings/reading" />
      </Section>

      {capabilities?.moderationLists && (
        <Section title={t('settings.privacy.title')}>
          <Row title={t('settings.privacy.muted')} chevron href="/settings/muted" />
          <Row title={t('settings.privacy.blocked')} chevron href="/settings/blocked" />
          <Row title={t('settings.privacy.blockedServers')} chevron href="/settings/blocked-domains" />
          {interactionPolicies && <Row title={t('settings.interactions.title')} chevron href="/settings/interactions" />}
        </Section>
      )}

      {capabilities?.listPurposes && (
        <Section title={t('settings.privacy.title')}>
          <Row title={t('settings.moderationLists.title')} chevron href="/settings/moderation-lists" />
          {capabilities.privacySettings && <Row title={t('settings.privacy.notificationsAndDiscovery')} chevron href="/settings/privacy" />}
        </Section>
      )}

      {capabilities?.filters && (
        <Section title={t('settings.content.title')}>
          <Row title={t('settings.content.filters')} chevron href="/settings/filters" />
        </Section>
      )}

      {capabilities?.mutedWords && (
        <Section title={t('settings.content.title')}>
          <Row title={t('settings.mutedWords.title')} chevron href="/settings/muted-words" />
        </Section>
      )}

      {capabilities?.services && (
        <Section title={t('settings.services.section')}>
          <Row title={t('settings.services.title')} chevron href="/settings/services" />
        </Section>
      )}

      {migration && (
        <Section title={t('settings.migration.section')}>
          <Row title={t('settings.migration.title')} chevron href="/settings/migration" />
        </Section>
      )}

      {capabilities?.serverInfo && (
        <Section title={t('settings.serverSection')}>
          <AboutServerRow />
        </Section>
      )}

      {moderator && (
        <Section title={t('moderation.title')}>
          <Row title={t('moderation.title')} chevron href="/moderation" />
        </Section>
      )}

      {session && <OwnThemeNote session={session} />}
      <ThemeSlot kind="light" />
      <ThemeSlot kind="dark" />

      {state.tweaks.length > 0 && (
        <Section title={t('settings.tweaks.title')}>
          <ThemedText type="meta">{t('settings.tweaks.hint')}</ThemedText>
          {state.tweaks.map((tweak) => (
            <Row
              key={tweak.id}
              title={tweak.name}
              trailing={
                <View style={styles.tweakActions}>
                  <Button
                    label={t('common.remove')}
                    accessibilityLabel={t('settings.tweaks.removeLabel', { name: tweak.name })}
                    size="small"
                    variant="outline"
                    onPress={() =>
                      confirmAction(t('settings.tweaks.removeConfirm', { name: tweak.name }), t('common.remove'), () =>
                        removeTweak(tweak.id),
                      )
                    }
                  />
                  <Switch
                    value={tweak.enabled}
                    onValueChange={(enabled) => setTweakEnabled(tweak.id, enabled)}
                    trackColor={{ true: theme.primary }}
                    accessibilityLabel={t('settings.tweaks.useLabel', { name: tweak.name })}
                  />
                </View>
              }
            />
          ))}
        </Section>
      )}

      <Section title={t('settings.backup.title')}>
        <ThemedText type="meta">{t('settings.backup.hint')}</ThemedText>
        <View style={styles.actions}>
          <Button label={t('settings.backup.export')} variant="outline" onPress={exportBackup} />
          <Button label={t('settings.backup.import')} variant="outline" onPress={() => importBackup(queryClient, sessions)} />
        </View>
      </Section>

      <View style={styles.actions}>
        <Button label={t('settings.themes.browse')} onPress={() => router.push('/settings/catalog')} />
        <Button label={t('settings.themes.new')} variant="outline" onPress={() => router.push('/settings/theme/new')} />
        <Button label={t('settings.themes.import')} variant="outline" onPress={importThemeFile} />
      </View>
    </SettingsScreen>
  );
}

const styles = StyleSheet.create({
  actions: {
    gap: Spacing.two,
  },
  tweakActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
