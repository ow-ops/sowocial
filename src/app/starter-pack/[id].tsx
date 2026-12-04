import { FlashList } from '@shopify/flash-list';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { useCapabilities } from '@/api/backend';
import { useListMembers } from '@/api/lists';
import { useDeleteStarterPack, useFollowStarterPack, useRevokeStarterPack, useStarterPack } from '@/api/starter-packs';
import { useAuthedSession } from '@/auth/session';
import { AccountRow } from '@/components/account-row';
import { Button } from '@/components/button';
import { languageName } from '@/components/compose-extras';
import { FeedRow } from '@/components/feed-row';
import { useRefreshColors } from '@/components/infinite-list';
import { QueryState } from '@/components/query-state';
import { StarterPackGate } from '@/components/server-feature-gate';
import { Section, SectionTitle, SettingsScreen } from '@/components/settings';
import { ThemedText } from '@/components/themed-text';
import { Spacing, TouchTarget } from '@/constants/theme';
import { useColumn } from '@/hooks/use-column';
import { accountPath } from '@/hooks/use-open-account';
import { useTagHref } from '@/hooks/use-tag-href';
import { useTheme } from '@/hooks/use-theme';
import type { StarterPack } from '@/model/starter-pack';
import { confirmAction } from '@/utils/dialog';
import { tapHaptic } from '@/utils/haptics';
import { showError, showToast } from '@/utils/toast';
import { webLink } from '@/utils/web-link';

export default function StarterPackRoute() {
  const { t } = useTranslation();
  const { strings } = useCapabilities().starterPacks;
  return (
    <StarterPackGate title={t(`profile.${strings}.title`)}>
      <StarterPackScreen />
    </StarterPackGate>
  );
}

function StarterPackScreen() {
  const { t } = useTranslation();
  const { strings } = useCapabilities().starterPacks;
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useStarterPack(id);
  if (!query.data) {
    return (
      <SettingsScreen title={t(`profile.${strings}.title`)}>
        <QueryState pending={query.isPending} error={query.error} onRetry={() => query.refetch()} />
      </SettingsScreen>
    );
  }
  return <StarterPackBody pack={query.data} refetchPack={query.refetch} />;
}

function StarterPackBody({ pack, refetchPack }: { pack: StarterPack; refetchPack: () => Promise<unknown> }) {
  const { t } = useTranslation();
  const { strings } = useCapabilities().starterPacks;
  const theme = useTheme();
  const column = useColumn();
  const refreshColors = useRefreshColors();
  const { accountId } = useAuthedSession();
  const { list } = pack;
  const members = useListMembers(list);
  const people = pack.members?.map((m) => m.account) ?? (list ? (members.data ?? []) : []);
  const [refreshing, setRefreshing] = useState(false);
  const owner = pack.creator.id === accountId;
  const featured = !!pack.members?.some((m) => m.account.id === accountId);

  const refresh = async () => {
    tapHaptic();
    setRefreshing(true);
    try {
      await Promise.all([refetchPack(), list ? members.refetch() : undefined]);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <>
      <Stack.Screen options={{ title: t(`profile.${strings}.title`) }} />
      <FlashList
        data={people}
        keyExtractor={(member) => member.id}
        renderItem={({ item }) => <AccountRow account={item} />}
        contentInsetAdjustmentBehavior="automatic"
        style={column.listStyle}
        contentContainerStyle={column.contentStyle}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} {...refreshColors} />}
        ListHeaderComponent={<Header pack={pack} count={people.length} owner={owner} />}
        ListEmptyComponent={
          <View style={[styles.state, { backgroundColor: theme.page }]}>
            <QueryState
              pending={!!list && members.isPending}
              error={list ? members.error : null}
              emptyText={t(`profile.${strings}.noPeople`)}
              onRetry={() => void members.refetch()}
            />
          </View>
        }
        ListFooterComponent={owner ? <Footer pack={pack} /> : featured ? <Revoke pack={pack} /> : null}
      />
    </>
  );
}

function Header({ pack, count, owner }: { pack: StarterPack; count: number; owner: boolean }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const tagHref = useTagHref();
  const { strings, editInPlace } = useCapabilities().starterPacks;
  const { name, description, list, tag, language } = pack;

  return (
    <View style={[styles.header, { backgroundColor: theme.page }]}>
      <View>
        <ThemedText type="title" selectable>
          {name}
        </ThemedText>
        <Pressable
          accessibilityRole="link"
          {...webLink(accountPath(pack.creator.id), () => router.push(accountPath(pack.creator.id)))}
          style={styles.creator}>
          <ThemedText type="meta" themeColor="primary">
            {t(`profile.${strings}.by`, { handle: pack.creator.handle })}
          </ThemedText>
        </Pressable>
        {(tag || language) && (
          <View style={styles.topic}>
            {tag && (
              <Pressable accessibilityRole="link" {...webLink(tagHref(tag), () => router.push(tagHref(tag)))} style={styles.creator}>
                <ThemedText type="meta" themeColor="primary">
                  #{tag}
                </ThemedText>
              </Pressable>
            )}
            {language && <ThemedText type="meta">{languageName(language)}</ThemedText>}
          </View>
        )}
      </View>

      {description && <ThemedText selectable>{description}</ThemedText>}

      {count > 0 && <FollowAll pack={pack} />}
      {owner && (list || editInPlace) && (
        <Button
          label={t(list ? 'profile.starterPacks.editMembers' : 'profile.collections.edit')}
          variant="outline"
          onPress={() =>
            list
              ? router.push({ pathname: '/lists/manage/[id]', params: { id: list } })
              : router.push({ pathname: '/starter-pack/edit/[id]', params: { id: pack.id } })
          }
        />
      )}

      {pack.feeds && pack.feeds.length > 0 && (
        <Section title={t('profile.starterPacks.feeds')}>
          {pack.feeds.map((feed) => <FeedRow key={feed.uri} view={feed} pathname="/feeds/info/[id]" />)}
        </Section>
      )}

      <SectionTitle title={t('profile.packs.people')} />
    </View>
  );
}

function FollowAll({ pack }: { pack: StarterPack }) {
  const { t } = useTranslation();
  const { strings } = useCapabilities().starterPacks;
  const follow = useFollowStarterPack(pack);
  const [progress, setProgress] = useState({ done: 0, total: 0 });

  const run = () => {
    setProgress({ done: 0, total: 0 });
    follow.mutate((done, total) => setProgress({ done, total }), {
      onSuccess: (count) => showToast(count > 0 ? t('profile.packs.followAll.done', { count }) : t(`profile.${strings}.followAll.none`)),
      onError: (e) => showError(t('profile.packs.followAll.failed'), e.message),
    });
  };

  return (
    <View style={styles.followAll}>
      <Button
        label={t('profile.packs.followAll.action')}
        loading={follow.isPending}
        onPress={() => confirmAction(t(`profile.${strings}.followAll.confirm`), t('profile.packs.followAll.action'), run, { destructive: false })}
      />
      {follow.isPending && (
        <ThemedText type="meta" accessibilityLiveRegion="polite">
          {t('profile.packs.followAll.progress', progress)}
        </ThemedText>
      )}
    </View>
  );
}

function Footer({ pack }: { pack: StarterPack }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { strings } = useCapabilities().starterPacks;
  const remove = useDeleteStarterPack();
  const { name } = pack;

  return (
    <View style={[styles.footer, { backgroundColor: theme.page }]}>
      <Button
        label={t(`profile.${strings}.delete`)}
        variant="outline"
        destructive
        loading={remove.isPending}
        onPress={() =>
          confirmAction(t(`profile.${strings}.deleteConfirm`, { name }), t('common.delete'), () =>
            remove.mutate(pack, {
              onSuccess: () => router.dismissTo('/lists'),
              onError: (e) => showError(t(`profile.${strings}.deleteFailed`), e.message),
            }),
          )
        }
      />
    </View>
  );
}

function Revoke({ pack }: { pack: StarterPack }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const revoke = useRevokeStarterPack();

  return (
    <View style={[styles.footer, { backgroundColor: theme.page }]}>
      <Button
        label={t('profile.collections.revoke')}
        variant="outline"
        destructive
        loading={revoke.isPending}
        onPress={() =>
          confirmAction(t('profile.collections.revokeConfirm', { name: pack.name }), t('profile.collections.revokeAction'), () =>
            revoke.mutate(pack, { onError: (e) => showError(t('profile.collections.revokeFailed'), e.message) }),
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    padding: Spacing.three,
    gap: Spacing.four,
  },
  creator: {
    alignSelf: 'flex-start',
    minHeight: TouchTarget,
    justifyContent: 'center',
  },
  topic: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  followAll: {
    gap: Spacing.two,
  },
  state: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.five,
  },
  footer: {
    padding: Spacing.three,
    paddingTop: Spacing.five,
  },
});
