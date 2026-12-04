import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useCreateBskyGroup } from '@/api/bsky/chat';
import { Button } from '@/components/button';
import { GroupNameField, PeopleSearch, PersonRow, type Person } from '@/components/chat-people';
import { Section, SettingsScreen } from '@/components/settings';
import { groupNameValid } from '@/model/chat';

export default function NewGroupScreen() {
  const { t } = useTranslation();
  const create = useCreateBskyGroup();
  const [name, setName] = useState('');
  const [people, setPeople] = useState<Person[]>([]);
  const valid = groupNameValid(name) && people.length > 0;

  const toggle = (person: Person) =>
    setPeople((current) =>
      current.some((p) => p.did === person.did) ? current.filter((p) => p.did !== person.did) : [...current, person],
    );

  const submit = () => {
    if (!valid) return;
    create.mutate(
      { name: name.trim(), members: people.map((p) => p.did) },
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
            <PersonRow key={p.did} person={p} member onToggle={() => toggle(p)} />
          ))}
        </Section>
      )}
      <PeopleSearch isMember={(did) => people.some((p) => p.did === did)} onToggle={toggle} />
      <Button label={t('chat.group.create')} loading={create.isPending} disabled={!valid} onPress={submit} />
    </SettingsScreen>
  );
}
