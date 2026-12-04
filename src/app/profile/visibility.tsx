import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet } from 'react-native';

import { useCredentialAccount, useUpdateProfile } from '@/api/accounts';
import type { EditableProfile, WebProfile } from '@/api/backend/types';
import { ErrorView } from '@/components/error-view';
import { HeaderSubmit } from '@/components/header-submit';
import { Select } from '@/components/select';
import { Row, Section, SettingsScreen, ToggleRow } from '@/components/settings';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const WEB_VISIBILITIES = ['public', 'unlisted', 'none'] as const satisfies WebProfile['visibility'][];
const WEB_LAYOUTS = ['microblog', 'gallery'] as const satisfies NonNullable<WebProfile['layout']>[];

export default function ProfileVisibility() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { data: account, isError, error, refetch } = useCredentialAccount();

  return (
    <>
      <Stack.Screen options={{ title: t('profile.editProfile.visibility') }} />
      {account ? (
        <VisibilityForm account={account} />
      ) : isError ? (
        <ErrorView error={error} retry={async () => void (await refetch())} />
      ) : (
        <ActivityIndicator color={theme.muted} style={styles.loading} />
      )}
    </>
  );
}

// Saves on its own, sending the server's copy of the rest of the profile, so edits still open on the edit screen are kept there.
function VisibilityForm({ account }: { account: EditableProfile }) {
  const { t } = useTranslation();
  const save = useUpdateProfile();
  const [discoverable, setDiscoverable] = useState(account.discoverable);
  const [indexable, setIndexable] = useState(account.indexable);
  const [web, setWeb] = useState(account.web);
  const setWebValue = <K extends keyof WebProfile>(key: K) => (value: WebProfile[K]) => setWeb((current) => current && { ...current, [key]: value });
  const themes = account.webThemes ?? [];

  const submit = () =>
    save.mutate(
      {
        displayName: account.displayName,
        note: account.note,
        locked: account.locked,
        bot: account.bot,
        fields: account.fields,
        discoverable,
        indexable,
        web,
      },
      { onSuccess: () => router.back() },
    );

  return (
    <SettingsScreen>
      <Stack.Screen
        options={{ headerRight: () => <HeaderSubmit label={t('common.save')} loading={save.isPending} onPress={submit} /> }}
      />
      {(discoverable !== undefined || indexable !== undefined) && (
        <Section title={t('profile.editProfile.discovery')}>
          {discoverable !== undefined && (
            <ToggleRow
              title={t('profile.editProfile.discoverable')}
              detail={t(account.discoverableOnWeb ? 'profile.editProfile.discoverableWebDetail' : 'profile.editProfile.discoverableDetail')}
              value={discoverable}
              onChange={setDiscoverable}
            />
          )}
          {indexable !== undefined && (
            <ToggleRow
              title={t('profile.editProfile.indexable')}
              detail={t('profile.editProfile.indexableDetail')}
              value={indexable}
              onChange={setIndexable}
            />
          )}
        </Section>
      )}

      {web && (
        <Section title={t('profile.editProfile.web')}>
          <Row
            title={t('profile.editProfile.webPosts')}
            trailing={
              <Select
                label={t('profile.editProfile.webPosts')}
                value={web.visibility}
                options={WEB_VISIBILITIES.map((value) => ({ value, label: t(`profile.editProfile.webVisibilities.${value}`) }))}
                onChange={setWebValue('visibility')}
              />
            }
          />
          {web.layout && (
            <Row
              title={t('profile.editProfile.webLayout')}
              trailing={
                <Select
                  label={t('profile.editProfile.webLayout')}
                  value={web.layout}
                  options={WEB_LAYOUTS.map((value) => ({ value, label: t(`profile.editProfile.webLayouts.${value}`) }))}
                  onChange={setWebValue('layout')}
                />
              }
            />
          )}
          {web.boosts !== undefined && (
            <ToggleRow title={t('profile.editProfile.webBoosts')} value={web.boosts} onChange={setWebValue('boosts')} />
          )}
          {themes.length > 0 && (
            <Row
              title={t('profile.editProfile.theme')}
              trailing={
                <Select
                  label={t('profile.editProfile.theme')}
                  value={web.theme}
                  options={[
                    { value: '', label: t('profile.editProfile.defaultTheme') },
                    ...themes.map((theme) => ({ value: theme.fileName, label: theme.title })),
                  ]}
                  onChange={setWebValue('theme')}
                />
              }
            />
          )}
          <ToggleRow title={t('profile.editProfile.rss')} detail={t('profile.editProfile.rssDetail')} value={web.rss} onChange={setWebValue('rss')} />
        </Section>
      )}
    </SettingsScreen>
  );
}

const styles = StyleSheet.create({
  loading: {
    padding: Spacing.five,
  },
});
