import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useCreateBskyGroup } from '@/api/bsky/chat';
import { useAuthedSession } from '@/auth/session';
import { AccountSearch, AccountToggleRow } from '@/components/account-toggle';
import { Button } from '@/components/button';
import { GroupNameField } from '@/components/group-name-field';
import { Section, SettingsScreen } from '@/components/settings';
import { groupNameValid } from '@/model/chat';
import type { Author } from '@/model/post';

export default function NewGroupScreen() {
  const { t } = useTranslation();
  const { accountId } = useAuthedSession();
  const create = useCreateBskyGroup();
  const [name, setName] = useState('');
  const [people, setPeople] = useState<Author[]>([]);
  const valid = groupNameValid(name) && people.length > 0;

  const toggle = (person: Author) =>
    setPeople((current) =>
      current.some((p) => p.id === person.id) ? current.filter((p) => p.id !== person.id) : [...current, person],
    );

  const submit = () => {
    if (!valid) return;
    create.mutate(
      { name: name.trim(), members: people.map((p) => p.id) },
      {
        onSuccess: (convo) =>
          router.replace({ pathname: '/messages/[id]', params: { id: convo.id, title: convo.title } }),
      },
    );
  };

  return (
    <SettingsScreen title={t('chat.group.newTitle')}>
      <Section title={t('chat.group.nameSection')}>
        <GroupNameField value={name} onChangeText={setName} />
      </Section>
      {people.length > 0 && (
        <Section title={t('chat.group.members')}>
          {people.map((p) => (
            <AccountToggleRow key={p.id} account={p} member onToggle={() => toggle(p)} />
          ))}
        </Section>
      )}
      <Section title={t('chat.group.addPeople')}>
        <AccountSearch
          placeholder={t('profile.lists.searchAnyone')}
          noMatch={t('profile.lists.noMatchAnyone')}
          exclude={accountId}
          isMember={(id) => people.some((p) => p.id === id)}
          onToggle={toggle}
        />
      </Section>
      <Button label={t('chat.group.create')} loading={create.isPending} disabled={!valid} onPress={submit} />
    </SettingsScreen>
  );
}
