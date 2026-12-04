import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useListCandidates } from '@/api/lists';
import { useAuthedSession } from '@/auth/session';
import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { LengthCounter } from '@/components/length-counter';
import { QueryState } from '@/components/query-state';
import { Row, Section } from '@/components/settings';
import { TextField } from '@/components/text-field';
import { GROUP_NAME_MAX } from '@/model/chat';
import { graphemesLeft } from '@/utils/graphemes';

export type Person = { did: string; handle: string; name: string; avatar?: string };

export function GroupNameField({ value, onChangeText, onDone }: { value: string; onChangeText: (name: string) => void; onDone?: () => void }) {
  const { t } = useTranslation();
  return (
    <>
      <TextField
        value={value}
        onChangeText={onChangeText}
        // Submitting blurs the field, so saving on blur alone sends one rename.
        onBlur={onDone}
        placeholder={t('chat.group.namePlaceholder')}
        accessibilityLabel={t('chat.group.namePlaceholder')}
        returnKeyType="done"
      />
      <LengthCounter left={graphemesLeft(value, GROUP_NAME_MAX)} max={GROUP_NAME_MAX} />
    </>
  );
}

export function PersonRow({
  person,
  detail,
  member,
  onToggle,
  loading,
}: {
  person: Person;
  detail?: string;
  member: boolean;
  onToggle?: () => void;
  loading?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Row
      title={person.name}
      detail={detail ?? `@${person.handle}`}
      leading={<Avatar uri={person.avatar ?? ''} />}
      trailing={
        onToggle && (
          <Button
            label={member ? t('common.remove') : t('common.add')}
            accessibilityLabel={t(member ? 'chat.group.removeA11y' : 'chat.group.addA11y', { handle: person.handle })}
            size="small"
            variant="outline"
            loading={loading}
            onPress={onToggle}
          />
        )
      }
    />
  );
}

// Search Bluesky accounts to add to a group, the way list members are found.
export function PeopleSearch({ isMember, onToggle }: { isMember: (did: string) => boolean; onToggle: (person: Person) => void }) {
  const { t } = useTranslation();
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const search = useListCandidates(query);
  const { accountId } = useAuthedSession();
  const results = search.data?.filter((a) => a.id !== accountId);

  return (
    <Section title={t('chat.group.addPeople')}>
      <TextField
        value={input}
        onChangeText={(text) => {
          setInput(text);
          if (!text.trim()) setQuery('');
        }}
        onSubmitEditing={() => setQuery(input.trim())}
        placeholder={t('chat.group.searchPlaceholder')}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        clearButtonMode="while-editing"
        accessibilityLabel={t('chat.group.searchPlaceholder')}
      />
      <QueryState
        pending={search.isFetching}
        error={search.error}
        emptyText={results?.length === 0 ? t('chat.group.noMatch') : undefined}
      />
      {results?.map((a) => {
        const person = { did: a.id, handle: a.handle, name: a.displayName, avatar: a.avatar };
        return <PersonRow key={a.id} person={person} member={isMember(a.id)} onToggle={() => onToggle(person)} />;
      })}
    </Section>
  );
}
