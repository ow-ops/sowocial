import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { useCredentialAccount, useUpdateProfile } from '@/api/accounts';
import { useInstance } from '@/api/ap/instance';
import { useProfileThemes } from '@/api/ap/profile-extras';
import { useCapabilities } from '@/api/backend';
import type { EditableProfile, ProfileTabs, WebProfile } from '@/api/backend/types';
import { MAX_LINKS } from '@/api/bsky/profile-edit';
import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { ErrorView } from '@/components/error-view';
import { ProfileFieldsEditor } from '@/components/profile-fields-editor';
import { Select } from '@/components/select';
import { Row, Section, SettingsScreen, ToggleRow } from '@/components/settings';
import { TextField } from '@/components/text-field';
import { Radius, Spacing } from '@/constants/theme';
import { t } from '@/i18n';
import { useTheme } from '@/hooks/use-theme';
import { showError } from '@/utils/toast';

const DEFAULT_MAX_FIELDS = 4;
const WEB_VISIBILITIES = ['public', 'unlisted', 'none'] as const satisfies WebProfile['visibility'][];
const WEB_LAYOUTS = ['microblog', 'gallery'] as const satisfies NonNullable<WebProfile['layout']>[];

export default function EditProfile() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { data: account, isError, error, refetch } = useCredentialAccount();

  return (
    <>
      <Stack.Screen options={{ title: t('profile.editProfile.title') }} />
      {account ? (
        <EditForm account={account} />
      ) : isError ? (
        <ErrorView error={error} retry={async () => void (await refetch())} />
      ) : (
        <ActivityIndicator color={theme.muted} style={styles.loading} />
      )}
    </>
  );
}

const filled = (field: { name: string; value: string }) => !!(field.name.trim() || field.value.trim());

async function pickImage(aspect: [number, number]) {
  try {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: 'images',
      allowsEditing: true,
      aspect,
      quality: 0.8,
    });
    return result.canceled ? undefined : result.assets[0].uri;
  } catch (error) {
    showError(t('profile.editProfile.pickImageFailed'), error instanceof Error ? error.message : undefined);
  }
}

function EditForm({ account }: { account: EditableProfile }) {
  const { t } = useTranslation();
  const { profileFields } = useCapabilities();
  const theme = useTheme();
  const save = useUpdateProfile();
  const [displayName, setDisplayName] = useState(account.displayName);
  const [note, setNote] = useState(account.note);
  const [locked, setLocked] = useState(account.locked);
  const [bot, setBot] = useState(account.bot);
  const [fields, setFields] = useState(account.fields);
  const [links, setLinks] = useState(account.links);
  const accountsConfig = useInstance().data?.configuration?.accounts as { maxProfileFields?: number } | undefined;
  const maxFields = Math.max(accountsConfig?.maxProfileFields ?? DEFAULT_MAX_FIELDS, fields.length);
  const [avatarUri, setAvatarUri] = useState<string>();
  const [headerUri, setHeaderUri] = useState<string>();
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [removeHeader, setRemoveHeader] = useState(false);
  const [avatarAlt, setAvatarAlt] = useState(account.avatarAlt);
  const [headerAlt, setHeaderAlt] = useState(account.headerAlt);
  const [tabs, setTabs] = useState(account.tabs);
  const setTab = (tab: keyof ProfileTabs) => (on: boolean) => setTabs((current) => current && { ...current, [tab]: on });
  const [discoverable, setDiscoverable] = useState(account.discoverable);
  const [indexable, setIndexable] = useState(account.indexable);
  const [hideCollections, setHideCollections] = useState(account.hideCollections);
  const [web, setWeb] = useState(account.web);
  const setWebValue = <K extends keyof WebProfile>(key: K) => (value: WebProfile[K]) => setWeb((current) => current && { ...current, [key]: value });
  const themes = useProfileThemes(!!account.web).data ?? [];

  const changeHeader = async () => {
    const uri = await pickImage([3, 1]);
    if (!uri) return;
    setHeaderUri(uri);
    setRemoveHeader(false);
  };
  const changeAvatar = async () => {
    const uri = await pickImage([1, 1]);
    if (!uri) return;
    setAvatarUri(uri);
    setRemoveAvatar(false);
  };

  const submit = () =>
    save.mutate(
      {
        displayName,
        note,
        locked,
        bot,
        fields: fields.filter(filled),
        links: links?.filter(filled),
        avatarUri,
        headerUri,
        removeAvatar,
        removeHeader,
        avatarAlt,
        headerAlt,
        tabs,
        discoverable,
        indexable,
        hideCollections,
        web,
      },
      { onSuccess: () => router.back() },
    );

  return (
    <SettingsScreen>
      <View>
        <Pressable accessibilityRole="button" accessibilityLabel={t('profile.editProfile.changeHeader')} onPress={changeHeader}>
          <Image
            source={removeHeader ? null : (headerUri ?? account.header)}
            style={[styles.header, { backgroundColor: theme.surface }]}
            contentFit="cover"
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('profile.editProfile.changeAvatar')}
          style={[styles.avatar, { backgroundColor: theme.page }]}
          onPress={changeAvatar}>
          <Avatar uri={removeAvatar ? '' : (avatarUri ?? account.avatar)} size={80} />
        </Pressable>
        {account.imagesRemovable && (
          <View style={styles.removeImages}>
            {!removeAvatar && (
              <Button
                label={t('profile.editProfile.removeAvatar')}
                variant="outline"
                size="small"
                onPress={() => {
                  setRemoveAvatar(true);
                  setAvatarUri(undefined);
                }}
              />
            )}
            {!removeHeader && (
              <Button
                label={t('profile.editProfile.removeHeader')}
                variant="outline"
                size="small"
                onPress={() => {
                  setRemoveHeader(true);
                  setHeaderUri(undefined);
                }}
              />
            )}
          </View>
        )}
      </View>

      <Section title={t('profile.editProfile.displayName')}>
        <TextField
          value={displayName}
          onChangeText={setDisplayName}
          accessibilityLabel={t('profile.editProfile.displayName')}
        />
      </Section>

      <Section title={t('profile.editProfile.bio')}>
        <TextField
          value={note}
          onChangeText={setNote}
          accessibilityLabel={t('profile.editProfile.bio')}
          multiline
          style={styles.note}
        />
      </Section>

      {avatarAlt !== undefined && headerAlt !== undefined && (
        <Section title={t('profile.editProfile.altText')}>
          <TextField
            value={avatarAlt}
            onChangeText={setAvatarAlt}
            placeholder={t('profile.editProfile.avatarAlt')}
            accessibilityLabel={t('profile.editProfile.avatarAlt')}
          />
          <TextField
            value={headerAlt}
            onChangeText={setHeaderAlt}
            placeholder={t('profile.editProfile.headerAlt')}
            accessibilityLabel={t('profile.editProfile.headerAlt')}
          />
        </Section>
      )}

      {profileFields && (
        <Section title={t('profile.editProfile.fields')}>
          <ProfileFieldsEditor fields={fields} max={maxFields} onChange={setFields} />
        </Section>
      )}

      {links && (
        <Section title={t('profile.editProfile.links')}>
          <ProfileFieldsEditor fields={links} max={MAX_LINKS} onChange={setLinks} links />
        </Section>
      )}

      {profileFields && (
        <Section title={t('profile.editProfile.account')}>
          <ToggleRow title={t('profile.editProfile.lock')} detail={t('profile.editProfile.lockDetail')} value={locked} onChange={setLocked} />
          <ToggleRow title={t('profile.editProfile.bot')} detail={t('profile.editProfile.botDetail')} value={bot} onChange={setBot} />
          {hideCollections !== undefined && (
            <ToggleRow
              title={t('profile.editProfile.hideCollections')}
              detail={t('profile.editProfile.hideCollectionsDetail')}
              value={hideCollections}
              onChange={setHideCollections}
            />
          )}
        </Section>
      )}

      {(discoverable !== undefined || indexable !== undefined) && (
        <Section title={t('profile.editProfile.discovery')}>
          {discoverable !== undefined && (
            <ToggleRow
              title={t('profile.editProfile.discoverable')}
              // GoToSocial's discoverable flag, which comes with its web settings, also opens the web profile to search engines.
              detail={t(web ? 'profile.editProfile.discoverableWebDetail' : 'profile.editProfile.discoverableDetail')}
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

      {tabs && (
        <Section title={t('profile.editProfile.tabs')}>
          <ToggleRow title={t('profile.editProfile.showMedia')} detail={t('profile.editProfile.showMediaDetail')} value={tabs.media} onChange={setTab('media')} />
          {tabs.media && (
            <ToggleRow
              title={t('profile.editProfile.mediaReplies')}
              detail={t('profile.editProfile.mediaRepliesDetail')}
              value={tabs.mediaReplies}
              onChange={setTab('mediaReplies')}
            />
          )}
          <ToggleRow
            title={t('profile.editProfile.showFeatured')}
            detail={t('profile.editProfile.showFeaturedDetail')}
            value={tabs.featured}
            onChange={setTab('featured')}
          />
        </Section>
      )}

      <Button label={t('common.save')} loading={save.isPending} onPress={submit} />
    </SettingsScreen>
  );
}

const styles = StyleSheet.create({
  loading: {
    padding: Spacing.five,
  },
  header: {
    height: 120,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
  },
  avatar: {
    alignSelf: 'flex-start',
    marginLeft: Spacing.three,
    marginTop: -40,
    padding: 4,
    borderRadius: 44,
  },
  removeImages: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  note: {
    minHeight: 100,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    paddingVertical: Spacing.two,
    textAlignVertical: 'top',
  },
});
