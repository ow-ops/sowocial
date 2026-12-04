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
import { Button } from '@/components/button';
import { GroupNameField, PeopleSearch, PersonRow } from '@/components/chat-people';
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
  const members = useBskyConvoMembers(convo.id);
  const membership = useBskyGroupMembership(convo.id);
  const rename = useRenameBskyGroup(convo.id);
  const leave = useLeaveBskyConvo(convo.id);
  const [name, setName] = useState(convo.title);
  const editable = group.owned && !group.locked;
  const memberDids = new Set(members.data?.map((m) => m.did));
  const toggle = (did: string, member: boolean) => membership.mutate({ did, member });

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
          <PersonRow
            key={m.did}
            person={m}
            detail={m.owner ? `@${m.handle} · ${t('chat.group.owner')}` : undefined}
            member
            loading={membership.isPending && membership.variables?.did === m.did}
            onToggle={group.owned && !m.owner ? () => toggle(m.did, false) : undefined}
          />
        ))}
      </Section>

      {editable && <PeopleSearch isMember={(did) => memberDids.has(did)} onToggle={(p) => toggle(p.did, !memberDids.has(p.did))} />}

      {(!group.owned || group.locked) && (
        <Button
          label={t('chat.group.leave')}
          variant="outline"
          destructive
          loading={leave.isPending}
          onPress={() =>
            confirmAction(t('chat.group.leaveConfirm', { name: convo.title }), t('chat.group.leave'), () =>
              leave.mutate(undefined, { onSuccess: () => router.dismissTo('/messages') }),
            )
          }
        />
      )}
    </SettingsScreen>
  );
}
