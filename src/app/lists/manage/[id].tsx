import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Switch } from 'react-native';

import {
  useDeleteList,
  useList,
  useListMembers,
  useListMembership,
  useUpdateList,
} from '@/api/lists';
import { useCapabilities } from '@/api/backend';
import type { ListSettings, UserList } from '@/api/backend/types';
import { AccountSearch, AccountToggleRow } from '@/components/account-toggle';
import { Button } from '@/components/button';
import { QueryState } from '@/components/query-state';
import { Row, Section, SettingsScreen } from '@/components/settings';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { confirmAction } from '@/utils/dialog';
import { showError } from '@/utils/toast';

const POLICIES = ['list', 'followed', 'none'] as const;

export default function ManageListRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const { t } = useTranslation();
  const { data: list } = useList(id);
  if (list) return <ManageList list={list} />;
  return (
    <SettingsScreen title={t('common.nav.manageList')}>
      <ActivityIndicator color={theme.muted} />
    </SettingsScreen>
  );
}

function ManageList({ list }: { list: UserList }) {
  const { t } = useTranslation();
  const { listSettings } = useCapabilities();
  const { id } = list;
  const theme = useTheme();
  const update = useUpdateList(id);
  const remove = useDeleteList();
  const [title, setTitle] = useState(list.title);

  const save = (changes: Partial<ListSettings>) =>
    update.mutate(
      { title: list.title, repliesPolicy: list.repliesPolicy, exclusive: list.exclusive, ...changes },
      { onError: (e) => showError(t('profile.lists.updateFailed'), e.message) },
    );
  const rename = () => {
    const trimmed = title.trim();
    if (trimmed && trimmed !== list.title) save({ title: trimmed });
  };

  return (
    <SettingsScreen title={t('common.nav.manageList')}>
      <Section title={t('profile.lists.nameSection')}>
        <TextField
          value={title}
          onChangeText={setTitle}
          onBlur={rename}
          onSubmitEditing={rename}
          returnKeyType="done"
          accessibilityLabel={t('profile.lists.name')}
        />
      </Section>

      {listSettings && (
        <>
          <Section title={t('profile.lists.repliesSection')}>
            {POLICIES.map((p) => (
              <Row
                key={p}
                title={t(`profile.lists.policy.${p}.label`)}
                detail={t(`profile.lists.policy.${p}.detail`)}
                role="radio"
                selected={list.repliesPolicy === p}
                onPress={() => save({ repliesPolicy: p })}
              />
            ))}
          </Section>

          <Section title={t('profile.lists.homeTimeline')}>
            <Row
              title={t('profile.lists.exclusive')}
              detail={t('profile.lists.exclusiveSwitchDetail')}
              trailing={
                <Switch
                  value={list.exclusive}
                  onValueChange={(exclusive) => save({ exclusive })}
                  trackColor={{ true: theme.primary }}
                  accessibilityLabel={t('profile.lists.exclusiveA11y')}
                />
              }
            />
          </Section>

        </>
      )}

      <Members listId={id} />

      <Button
        label={t('profile.lists.delete')}
        variant="outline"
        loading={remove.isPending}
        onPress={() =>
          confirmAction(t('profile.lists.deleteConfirm', { title: list.title }), t('common.delete'), () =>
            remove.mutate(id, {
              onSuccess: () => router.dismissTo('/lists'),
              onError: (e) => showError(t('profile.lists.deleteFailed'), e.message),
            }),
          )
        }
      />
    </SettingsScreen>
  );
}

function Members({ listId }: { listId: string }) {
  const { t } = useTranslation();
  const { data: members, isPending, error } = useListMembers(listId);
  const membership = useListMembership(listId);
  const { listSettings } = useCapabilities();
  const memberIds = new Set(members?.map((m) => m.id));
  const listA11y = (member: boolean, acct: string) => t(member ? 'profile.lists.removeA11y' : 'profile.lists.addA11y', { acct });
  const toggle = (accountId: string, member: boolean) =>
    membership.mutate({ accountId, member }, { onError: (e) => showError(t('profile.lists.updateFailed'), e.message) });

  return (
    <>
      <Section title={t('profile.lists.members')}>
        <QueryState pending={isPending} error={error} emptyText={members?.length === 0 ? t('profile.lists.noMembers') : undefined} />
        {members?.map((a) => (
          <AccountToggleRow key={a.id} account={a} member a11yLabel={listA11y} onToggle={() => toggle(a.id, false)} />
        ))}
      </Section>

      <Section title={t('profile.lists.addPeople')}>
        <ThemedText type="meta">{t(listSettings ? 'profile.lists.addPeopleIntro' : 'profile.lists.addAnyoneIntro')}</ThemedText>
        <AccountSearch
          placeholder={t(listSettings ? 'profile.lists.searchPlaceholder' : 'profile.lists.searchAnyone')}
          noMatch={t(listSettings ? 'profile.lists.noMatch' : 'profile.lists.noMatchAnyone')}
          isMember={(accountId) => memberIds.has(accountId)}
          a11yLabel={listA11y}
          onToggle={(a) => toggle(a.id, !memberIds.has(a.id))}
        />
      </Section>
    </>
  );
}
