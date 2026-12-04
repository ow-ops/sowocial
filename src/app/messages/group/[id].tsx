import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  useBskyConvo,
  useBskyConvoMembers,
  useBskyGroupMembership,
  useLeaveBskyConvo,
  useRenameBskyGroup,
} from '@/api/bsky/chat';
import { useAuthedSession } from '@/auth/session';
import { AccountSearch, AccountToggleRow } from '@/components/account-toggle';
import { Button } from '@/components/button';
import { GroupNameField } from '@/components/group-name-field';
import { QueryState } from '@/components/query-state';
import { Section, SettingsScreen } from '@/components/settings';
import { groupNameValid, type ChatConvo } from '@/model/chat';
import { confirmAction } from '@/utils/dialog';

export default function GroupRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { data: convo, isPending, error, refetch } = useBskyConvo(id);
  if (convo?.group) return <Group convo={convo} group={convo.group} />;
  return (
    <SettingsScreen title={t('chat.group.info')}>
      <QueryState pending={isPending} error={error} onRetry={() => void refetch()} />
    </SettingsScreen>
  );
}

function Group({ convo, group }: { convo: ChatConvo; group: NonNullable<ChatConvo['group']> }) {
  const { t } = useTranslation();
  const { accountId } = useAuthedSession();
  const members = useBskyConvoMembers(convo.id);
  const membership = useBskyGroupMembership(convo.id);
  const rename = useRenameBskyGroup(convo.id);
  const leave = useLeaveBskyConvo(convo.id);
  const [name, setName] = useState(convo.title);
  const editable = group.owned && !group.locked;
  const memberIds = new Set(members.data?.map((m) => m.id));
  const toggle = (did: string, member: boolean) => membership.mutate({ did, member });
  const pendingId = membership.isPending ? membership.variables.did : undefined;
  // The owner can leave only a locked group, so an open one is locked on the way out.
  const leaveLabel = t(editable ? 'chat.group.lockAndLeave' : 'chat.group.leave');

  const save = () => {
    const trimmed = name.trim();
    if (groupNameValid(name) && trimmed !== convo.title) rename.mutate(trimmed);
  };

  return (
    <SettingsScreen title={t('chat.group.info')}>
      {editable && (
        <Section title={t('chat.group.nameSection')}>
          <GroupNameField value={name} onChangeText={setName} onDone={save} />
        </Section>
      )}

      <Section title={t('chat.group.members')}>
        <QueryState pending={members.isPending} error={members.error} onRetry={() => void members.refetch()} />
        {members.data?.map((m) => (
          <AccountToggleRow
            key={m.id}
            account={m}
            detail={m.owner ? `@${m.handle} · ${t('chat.group.owner')}` : undefined}
            member
            loading={pendingId === m.id}
            onToggle={group.owned && !m.owner ? () => toggle(m.id, false) : undefined}
          />
        ))}
      </Section>

      {editable && members.data && (
        <Section title={t('chat.group.addPeople')}>
          <AccountSearch
            placeholder={t('profile.lists.searchAnyone')}
            noMatch={t('profile.lists.noMatchAnyone')}
            exclude={accountId}
            isMember={(id) => memberIds.has(id)}
            pendingId={pendingId}
            onToggle={(a) => toggle(a.id, !memberIds.has(a.id))}
          />
        </Section>
      )}

      <Button
        label={leaveLabel}
        variant="outline"
        destructive
        loading={leave.isPending}
        onPress={() =>
          confirmAction(
            t(editable ? 'chat.group.lockAndLeaveConfirm' : 'chat.group.leaveConfirm', { name: convo.title }),
            leaveLabel,
            () => leave.mutate(editable, { onSuccess: () => router.dismissTo('/messages') }),
          )
        }
      />
    </SettingsScreen>
  );
}
