import { Image } from 'expo-image';
import { router, Stack, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { intlLocale } from '@/i18n';
import { useProfileModeration } from '@/api/bsky/moderation';
import { useAccountPinned, useProfileStatuses, useSetAccountNote, type ProfileTab } from '@/api/accounts';
import { capabilitiesFor } from '@/api/backend/capabilities';
import { keys } from '@/api/keys';
import { useAccount, useRelationship } from '@/api/accounts';
import { useInstance } from '@/api/ap/server';
import { useAccountScope, useAuthedSession } from '@/auth/session';
import { AccountQuickSwitch } from '@/components/account-quick-switch';
import { Avatar } from '@/components/avatar';
import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { CrossNetworkRow } from '@/components/cross-network-row';
import { FollowButton } from '@/components/follow-button';
import { AccountMenuButton } from '@/components/post-menu';
import { ActorStarterPacks, EndorsedAccounts, FamiliarFollowers, FeaturedTags, FollowRequestsButton, MovedBanner } from '@/components/profile-extras';
import { SegmentedControl } from '@/components/segmented-control';
import { StatusCard } from '@/components/status-card';
import { EmojiText, StatusContent } from '@/components/status-content';
import { StatusList } from '@/components/status-list';
import { ThemedText, textStyles } from '@/components/themed-text';
import { BorderWidth, Hairline, Outlined, Overlay, Press, Radius, Spacing, TouchTarget } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { germLink } from '@/model/adapters/bsky';
import { isLive, type Author, type ProfileField } from '@/model/post';
import { domainOf, fullHandle } from '@/utils/acct';
import { openLink } from '@/utils/open-link';
import { webLink } from '@/utils/web-link';

export function AccountProfile({ id, underTabs = false }: { id: string; underTabs?: boolean }) {
  const { t } = useTranslation();
  const showMedia = useAccount(id).data?.showMedia !== false;
  const tabs: { value: ProfileTab; label: string }[] = [
    { value: 'posts', label: t('profile.tabs.posts') },
    { value: 'replies', label: t('profile.tabs.replies') },
    ...(showMedia ? [{ value: 'media' as const, label: t('profile.tabs.media') }] : []),
  ];
  const [picked, setTab] = useState<ProfileTab>('posts');
  const tab = picked === 'media' && !showMedia ? 'posts' : picked;
  const [hideBoosts, setHideBoosts] = useState(false);
  const scope = useAccountScope();
  const pinned = useAccountPinned(id, tab === 'posts');
  const pinnedStatuses = tab === 'posts' ? (pinned.data?.pages.flat() ?? []) : [];
  const hidden = new Set(pinnedStatuses.map((s) => s.id));
  const headerHeight = useHeaderHeight();
  const topInset = underTabs ? 0 : headerHeight;
  const [pastBanner, setPastBanner] = useState(false);

  return (
    <>
      {!underTabs && <BannerHeader solid={pastBanner} />}
      <StatusList
        query={useProfileStatuses(id, tab, hidden, tab === 'posts' && hideBoosts)}
        queryKey={keys.accountStatuses(scope, id, tab)}
        emptyText={t(`profile.empty.${tab}`)}
        header={
          <>
            <ProfileHeader id={id} topInset={topInset} />
            <View style={styles.tabs}>
              <SegmentedControl label={t('profile.tabs.label')} options={tabs} value={tab} onChange={setTab} />
              {tab === 'posts' && (
                <View style={styles.hideBoosts}>
                  <Button
                    label={t('profile.tabs.hideBoosts')}
                    size="small"
                    role="switch"
                    selected={hideBoosts}
                    onPress={() => setHideBoosts(!hideBoosts)}
                  />
                </View>
              )}
            </View>
            {pinnedStatuses.map((status) => (
              <StatusCard key={status.key} status={status} pinned />
            ))}
          </>
        }
        underTabs={underTabs}
        topInset={topInset}
        onScroll={(event) => setPastBanner(event.nativeEvent.contentOffset.y > AVATAR_OVERLAP)}
      />
    </>
  );
}

// From iOS 26 the system draws its own glass behind the back button.
const SYSTEM_BACK = Platform.OS === 'ios' && parseInt(Platform.Version, 10) >= 26;

// Lets the banner show behind the back button, then turns solid once posts scroll under it.
function BannerHeader({ solid }: { solid: boolean }) {
  const theme = useTheme();
  return (
    <Stack.Screen
      options={{
        title: '',
        headerTransparent: true,
        headerShadowVisible: solid,
        headerStyle: { backgroundColor: solid ? theme.page : 'transparent' },
        headerLeft: SYSTEM_BACK ? undefined : ({ canGoBack }) => canGoBack && <BannerBackButton />,
      }}
    />
  );
}

function BannerBackButton() {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('common.back')}
      hitSlop={(TouchTarget - ROUND_SIZE) / 2}
      onPress={() => router.back()}
      style={({ pressed }) => [styles.round, styles.back, pressed && { opacity: Press.opacity }]}>
      <SymbolView
        name={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }}
        size={22}
        tintColor={Overlay.onScrim}
      />
    </Pressable>
  );
}

function ProfileHeader({ id, topInset }: { id: string; topInset: number }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { accountId } = useAuthedSession();
  const { data: account } = useAccount(id);
  const domain = useInstance().data?.domain;
  const capabilities = account && capabilitiesFor(account.protocol);
  const moderation = useProfileModeration(account);
  const [editingNote, setEditingNote] = useState(false);

  if (!account) return <ActivityIndicator color={theme.muted} style={[styles.loading, { marginTop: topInset }]} />;
  const privateNotes = id !== accountId && capabilities?.privateNotes;
  // The moved notice takes the banner's place under the back button.
  const bannerInset = account.moved ? 0 : topInset;
  const counts = account.counts ?? { posts: 0, following: 0, followers: 0 };

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: theme.page, borderBottomColor: theme.border, paddingTop: account.moved ? topInset : 0 },
      ]}>
      {account.moved && <MovedBanner target={account.moved} />}
      <Image
        source={account.header}
        accessible={!!account.headerAlt}
        accessibilityLabel={account.headerAlt}
        style={[
          { height: Math.max(BANNER_HEIGHT, bannerInset + AVATAR_OVERLAP), backgroundColor: theme.surface },
          account.moved && styles.movedDim,
        ]}
        contentFit="cover"
      />
      <View style={styles.info}>
        <View style={styles.avatarRow}>
          <View style={[styles.avatarRing, { backgroundColor: theme.page }]}>
            <View style={account.moved && styles.movedDim}>
              <Avatar uri={account.avatar} size={80} blurred={moderation.blurAvatar} alt={account.avatarAlt} />
            </View>
          </View>
          {id === accountId ? (
            <View style={styles.profileActions}>
              {capabilities?.editProfile && (
                <Button label={t('profile.header.edit')} variant="outline" size="small" onPress={() => router.push('/profile/edit')} />
              )}
              {capabilities?.followRequests && <FollowRequestsButton />}
              <AccountQuickSwitch renderTrigger={(open, label, icon, expanded) => <RoundButton onPress={open} icon={icon} label={label} expanded={expanded} />} />
              <AccountMenuButton account={account} own renderTrigger={(open) => <RoundButton onPress={open} />} />
            </View>
          ) : (
            <View style={styles.profileActions}>
              <FollowButton id={id} locked={!!account.locked} />
              {account.germ && <GermButton id={id} germ={account.germ} />}
              <AccountMenuButton account={account} renderTrigger={(open) => <RoundButton onPress={open} />} />
            </View>
          )}
        </View>

        <View style={styles.nameRow}>
          <EmojiText type="display" text={account.displayName} emojis={account.emojis} style={styles.name} />
          {privateNotes && !editingNote && <AddNoteButton id={id} onPress={() => setEditingNote(true)} />}
        </View>
        <View style={styles.handleRow}>
          <ThemedText type="meta" selectable>
            @{fullHandle(account.handle, domain)}
          </ThemedText>
          {account.locked && (
            <SymbolView
              name={{ ios: 'lock.fill', android: 'lock', web: 'lock' }}
              size={14}
              tintColor={theme.muted}
              accessibilityLabel={t('profile.badges.locked')}
            />
          )}
          {id !== accountId && <RelationshipBadges id={id} />}
        </View>

        <AccountBadges account={account} domain={domainOf(fullHandle(account.handle, domain)) ?? undefined} />

        {moderation.labels.length > 0 && (
          <View style={styles.labels}>
            {moderation.labels.map((label) => (
              <Badge key={label}>{label}</Badge>
            ))}
          </View>
        )}

        {account.note ? (
          <View style={styles.note}>
            <StatusContent content={account.note} />
          </View>
        ) : null}

        {account.fields && account.fields.length > 0 && <ProfileFields fields={account.fields} />}

        <CrossNetworkRow account={account} />

        {capabilities?.profileExtras && (
          <>
            {id !== accountId && <FamiliarFollowers id={id} />}
            {account.showFeatured !== false && (
              <>
                <FeaturedTags id={id} />
                <EndorsedAccounts id={id} />
              </>
            )}
          </>
        )}

        <ActorStarterPacks id={id} />

        {privateNotes && <PrivateNote id={id} editing={editingNote} onEditingChange={setEditingNote} />}

        <View style={styles.counts}>
          <Count value={counts.posts} label={t('profile.counts.posts', { count: counts.posts })} />
          <ThemedText type="meta">·</ThemedText>
          <Count
            value={counts.following}
            label={t('profile.counts.following')}
            href={`/follows/${encodeURIComponent(id)}?kind=following`}
          />
          <ThemedText type="meta">·</ThemedText>
          <Count
            value={counts.followers}
            label={t('profile.counts.followers', { count: counts.followers })}
            href={`/follows/${encodeURIComponent(id)}?kind=followers`}
          />
        </View>

        {account.createdAt && (
          <ThemedText type="meta" style={styles.joined}>
            {t('profile.joined', { date: monthYear(account.createdAt) })}
          </ThemedText>
        )}
      </View>
    </View>
  );
}

const monthYear = (iso: string) =>
  new Date(iso).toLocaleDateString(intlLocale(), { month: 'long', year: 'numeric' });

function AccountBadges({ account, domain }: { account: Author; domain?: string }) {
  const { t } = useTranslation();
  const roles = account.roles ?? [];
  const live = isLive(account);
  if (!roles.length && !account.bot && !live) return null;
  return (
    <View style={styles.labels}>
      {roles.map((role) => (
        <Badge key={role.name} accessibilityLabel={t('profile.badges.role', { name: role.name })}>
          <ThemedText type="meta" themeColor="heading">
            {role.name}
          </ThemedText>
          {domain && <ThemedText type="meta">{domain}</ThemedText>}
        </Badge>
      ))}
      {account.bot && <Badge accessibilityLabel={t('profile.badges.botA11y')}>{t('profile.badges.bot')}</Badge>}
      {live && <LiveBadge url={account.live?.url} />}
    </View>
  );
}

function LiveBadge({ url }: { url?: string }) {
  const { t } = useTranslation();
  if (!url) return <Badge>{t('profile.badges.live')}</Badge>;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={t('profile.badges.liveA11y')}
      hitSlop={12}
      onPress={() => void openLink(url)}
      style={({ pressed }) => pressed && { opacity: Press.opacity }}>
      <Badge>
        <ThemedText type="meta" themeColor="primary">
          {t('profile.badges.live')}
        </ThemedText>
      </Badge>
    </Pressable>
  );
}

function ProfileFields({ fields }: { fields: ProfileField[] }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View
      accessibilityRole="list"
      accessibilityLabel={t('profile.fields.label')}
      style={[styles.fields, { backgroundColor: theme.surface }]}>
      {fields.map((field, index) => (
        <View key={`${field.name}:${index}`}>
          {index > 0 && <View style={[styles.fieldSeparator, { backgroundColor: theme.border }]} />}
          <FieldRow field={field} />
        </View>
      ))}
    </View>
  );
}

function FieldRow({ field }: { field: ProfileField }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const verified = field.verifiedAt ? monthYear(field.verifiedAt) : undefined;
  return (
    <View style={styles.field}>
      <ThemedText type="labelSmall" themeColor="muted" style={styles.fieldName} numberOfLines={2}>
        {field.name}
      </ThemedText>
      <View style={styles.fieldValue}>
        <StatusContent content={field.value} compact />
      </View>
      {verified && (
        <SymbolView
          name={{ ios: 'checkmark.seal.fill', android: 'verified', web: 'verified' }}
          size={16}
          tintColor={theme.primary}
          accessibilityLabel={t('profile.fields.verified', { date: verified })}
          style={styles.fieldVerified}
        />
      )}
    </View>
  );
}

function AddNoteButton({ id, onPress }: { id: string; onPress: () => void }) {
  const { t } = useTranslation();
  const { data: relationship } = useRelationship(id);
  if (!relationship || relationship.note) return null;
  return (
    <RoundButton
      onPress={onPress}
      icon={{ ios: 'note.text.badge.plus', android: 'note_add', web: 'note_add' }}
      label={t('profile.note.add')}
    />
  );
}

function PrivateNote({
  id,
  editing,
  onEditingChange,
}: {
  id: string;
  editing: boolean;
  onEditingChange: (editing: boolean) => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const note = useRelationship(id).data?.note;

  if (editing) return <NoteEditor id={id} note={note ?? ''} onClose={() => onEditingChange(false)} />;
  if (!note) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('profile.note.editA11y', { note })}
      accessibilityHint={t('profile.note.hint')}
      onPress={() => onEditingChange(true)}
      style={({ pressed }) => [
        styles.privateNote,
        { backgroundColor: theme.surface, borderColor: theme.border },
        pressed && { opacity: Press.opacity },
      ]}>
      <ThemedText type="meta">{t('profile.note.title')}</ThemedText>
      <ThemedText themeColor="heading">{note}</ThemedText>
    </Pressable>
  );
}

function NoteEditor({ id, note, onClose }: { id: string; note: string; onClose: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const save = useSetAccountNote(id);
  const [draft, setDraft] = useState(note);

  return (
    <View style={[styles.privateNote, { backgroundColor: theme.surface, borderColor: theme.outline }]}>
      <ThemedText type="meta">{t('profile.note.title')}</ThemedText>
      <TextInput
        value={draft}
        onChangeText={setDraft}
        autoFocus
        multiline
        maxLength={2000}
        placeholder={t('profile.note.add')}
        placeholderTextColor={theme.muted}
        selectionColor={theme.primary}
        accessibilityLabel={t('profile.note.inputA11y')}
        style={[styles.noteInput, { color: theme.heading }]}
      />
      <View style={styles.noteActions}>
        <Button label={t('common.cancel')} variant="outline" size="small" onPress={onClose} />
        <Button
          label={t('common.save')}
          size="small"
          loading={save.isPending}
          onPress={() => save.mutate(draft.trim(), { onSuccess: onClose })}
        />
      </View>
    </View>
  );
}

function GermButton({ id, germ }: { id: string; germ: NonNullable<Author['germ']> }) {
  const { t } = useTranslation();
  const { accountId } = useAuthedSession();
  const { data: relationship } = useRelationship(id);
  if (germ.followedOnly && !relationship?.followedBy) return null;
  return (
    <Button
      label={t('profile.header.germ')}
      accessibilityLabel={t('profile.header.germA11y')}
      accessibilityHint={t('profile.header.germHint')}
      variant="outline"
      size="small"
      onPress={() => void openLink(germLink(germ.url, id, accountId, Platform.OS))}
    />
  );
}

function RelationshipBadges({ id }: { id: string }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { data: relationship } = useRelationship(id);
  if (!relationship) return null;

  const labels = [
    relationship.followedBy && t('profile.header.followsYou'),
    relationship.blocking && t('profile.header.blocked'),
    relationship.muting && t('profile.header.muted'),
  ].filter((label) => typeof label === 'string');

  return labels.map((label) => (
    <View key={label} style={[styles.badge, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <ThemedText type="meta" themeColor="heading">
        {label}
      </ThemedText>
    </View>
  ));
}

function Count({ value, label, href }: { value: number; label: string; href?: Extract<Href, string> }) {
  const { t } = useTranslation();
  const text = (
    <ThemedText type="meta">
      <ThemedText type="meta" themeColor="heading">
        {value}
      </ThemedText>{' '}
      {label}
    </ThemedText>
  );
  if (!href) return text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('profile.counts.a11y', { count: value, label })}
      hitSlop={{ top: 13, bottom: 13, left: Spacing.one, right: Spacing.one }}
      {...webLink(href, () => router.push(href))}
      style={({ pressed }) => pressed && { opacity: Press.opacity }}>
      {text}
    </Pressable>
  );
}

const ELLIPSIS: SymbolViewProps['name'] = { ios: 'ellipsis', android: 'more_horiz', web: 'more_horiz' };

function RoundButton({
  onPress,
  icon = ELLIPSIS,
  label,
  expanded,
}: {
  onPress: () => void;
  icon?: SymbolViewProps['name'];
  label?: string;
  expanded?: boolean;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? t('status.actions.more')}
      aria-haspopup={expanded === undefined ? undefined : 'menu'}
      aria-expanded={expanded}
      hitSlop={(TouchTarget - ROUND_SIZE) / 2}
      onPress={onPress}
      style={({ pressed }) => [styles.round, { borderColor: theme.outline }, pressed && { opacity: Press.opacity }]}>
      <SymbolView name={icon} size={18} tintColor={theme.heading} />
    </Pressable>
  );
}

const ROUND_SIZE = 36;

const AVATAR_OVERLAP = 40;

const BANNER_HEIGHT = 104;

const styles = StyleSheet.create({
  round: {
    width: ROUND_SIZE,
    height: ROUND_SIZE,
    borderRadius: ROUND_SIZE / 2,
    borderWidth: BorderWidth.input,
    alignItems: 'center',
    justifyContent: 'center',
  },
  back: {
    borderWidth: 0,
    marginHorizontal: Spacing.three,
    backgroundColor: Overlay.scrim,
  },
  movedDim: {
    opacity: 0.5,
  },
  tabs: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    gap: Spacing.two,
  },
  hideBoosts: {
    flexDirection: 'row',
  },
  handleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: Spacing.two,
    rowGap: Spacing.one,
  },
  badge: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    borderWidth: Hairline,
  },
  profileActions: {
    flex: 1,
    alignSelf: 'flex-start',
    // Starts below the banner, so wrapped buttons grow down instead of over the header photo.
    marginTop: AVATAR_OVERLAP + Spacing.two,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: Spacing.two,
  },
  fields: {
    marginVertical: Spacing.three,
    overflow: 'hidden',
    borderRadius: Radius.md,
    borderCurve: 'continuous',
  },
  fieldSeparator: {
    height: Hairline,
    marginLeft: Spacing.three,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: TouchTarget,
    paddingVertical: Spacing.oneHalf,
    paddingHorizontal: Spacing.three,
  },
  fieldName: {
    width: '32%',
    maxWidth: 160,
    textTransform: 'uppercase',
  },
  fieldValue: {
    flex: 1,
    minWidth: 0,
  },
  fieldVerified: {
    alignSelf: 'center',
  },
  joined: {
    marginTop: Spacing.one,
  },
  loading: {
    padding: Spacing.five,
  },
  container: {
    borderBottomWidth: Hairline,
    paddingBottom: Spacing.three,
  },
  info: {
    paddingHorizontal: Spacing.three,
    gap: Spacing.one,
  },
  avatarRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: -AVATAR_OVERLAP,
    marginBottom: Spacing.two,
  },
  avatarRing: {
    padding: 4,
    borderRadius: 44,
  },
  labels: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one,
    marginTop: Spacing.two,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  name: {
    flex: 1,
  },
  note: {
    marginTop: Spacing.two,
  },
  privateNote: {
    marginVertical: Spacing.two,
    padding: Spacing.oneHalf,
    gap: Spacing.one,
    ...Outlined,
  },
  noteInput: {
    ...textStyles.input,
    minHeight: 44,
    padding: 0,
    textAlignVertical: 'top',
  },
  noteActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.two,
  },
  counts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: Spacing.one,
  },
});
