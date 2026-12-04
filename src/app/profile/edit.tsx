import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { useCredentialAccount, useUpdateProfile } from '@/api/accounts';
import { useCapabilities } from '@/api/backend';
import type { EditableProfile, ProfileTabs } from '@/api/backend/types';
import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { ErrorView } from '@/components/error-view';
import { HeaderSubmit } from '@/components/header-submit';
import { ProfileFieldsEditor } from '@/components/profile-fields-editor';
import { Row, Section, SettingsScreen, ToggleRow } from '@/components/settings';
import { TextField } from '@/components/text-field';
import { Radius, Spacing } from '@/constants/theme';
import { t } from '@/i18n';
import { useTheme } from '@/hooks/use-theme';
import { showError } from '@/utils/toast';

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
  const maxFields = Math.max(account.maxFields, fields.length);
  const [avatarUri, setAvatarUri] = useState<string>();
  const [headerUri, setHeaderUri] = useState<string>();
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [removeHeader, setRemoveHeader] = useState(false);
  const [avatarAlt, setAvatarAlt] = useState(account.avatarAlt);
  const [headerAlt, setHeaderAlt] = useState(account.headerAlt);
  const [tabs, setTabs] = useState(account.tabs);
  const setTab = (tab: keyof ProfileTabs) => (on: boolean) => setTabs((current) => current && { ...current, [tab]: on });
  const [hideCollections, setHideCollections] = useState(account.hideCollections);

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
        hideCollections,
      },
      { onSuccess: () => router.back() },
    );

  return (
    <SettingsScreen>
      <Stack.Screen
        options={{ headerRight: () => <HeaderSubmit label={t('common.save')} loading={save.isPending} onPress={submit} /> }}
      />
      <Section title={t('profile.editProfile.avatar')}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('profile.editProfile.changeAvatar')}
          style={styles.start}
          onPress={changeAvatar}>
          <Avatar uri={removeAvatar ? '' : (avatarUri ?? account.avatar)} size={80} />
        </Pressable>
        {avatarAlt !== undefined && (
          <TextField
            value={avatarAlt}
            onChangeText={setAvatarAlt}
            placeholder={t('profile.editProfile.avatarAlt')}
            accessibilityLabel={t('profile.editProfile.avatarAlt')}
          />
        )}
        {account.imagesRemovable && !removeAvatar && (
          <View style={styles.start}>
            <Button
              label={t('profile.editProfile.removeAvatar')}
              variant="outline"
              size="small"
              onPress={() => {
                setRemoveAvatar(true);
                setAvatarUri(undefined);
              }}
            />
          </View>
        )}
      </Section>

      <Section title={t('profile.editProfile.header')}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('profile.editProfile.changeHeader')} onPress={changeHeader}>
          <Image
            source={removeHeader ? null : (headerUri ?? account.header)}
            style={[styles.header, { backgroundColor: theme.surface }]}
            contentFit="cover"
          />
        </Pressable>
        {headerAlt !== undefined && (
          <TextField
            value={headerAlt}
            onChangeText={setHeaderAlt}
            placeholder={t('profile.editProfile.headerAlt')}
            accessibilityLabel={t('profile.editProfile.headerAlt')}
          />
        )}
        {account.imagesRemovable && !removeHeader && (
          <View style={styles.start}>
            <Button
              label={t('profile.editProfile.removeHeader')}
              variant="outline"
              size="small"
              onPress={() => {
                setRemoveHeader(true);
                setHeaderUri(undefined);
              }}
            />
          </View>
        )}
      </Section>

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

      {profileFields && (
        <Section title={t('profile.editProfile.fields')}>
          <ProfileFieldsEditor fields={fields} max={maxFields} onChange={setFields} />
        </Section>
      )}

      {links && (
        <Section title={t('profile.editProfile.links')}>
          <ProfileFieldsEditor fields={links} max={account.maxFields} onChange={setLinks} links />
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
          {(account.discoverable !== undefined || account.indexable !== undefined || account.web) && (
            <Row title={t('profile.editProfile.visibility')} chevron href="/profile/visibility" />
          )}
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
  start: {
    alignSelf: 'flex-start',
  },
  note: {
    minHeight: 100,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    paddingVertical: Spacing.two,
    textAlignVertical: 'top',
  },
});
