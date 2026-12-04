import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useListCandidates } from '@/api/lists';
import { useSearch } from '@/api/search';
import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { QueryState } from '@/components/query-state';
import { Row } from '@/components/settings';
import { TextField } from '@/components/text-field';
import { Spacing } from '@/constants/theme';
import type { Author } from '@/model/post';

type Account = Pick<Author, 'id' | 'handle' | 'displayName' | 'avatar'>;

export function AccountToggleRow({
  account,
  detail,
  member,
  loading,
  a11yLabel,
  onToggle,
}: {
  account: Account;
  detail?: string;
  member: boolean;
  loading?: boolean;
  a11yLabel?: (member: boolean, handle: string) => string;
  onToggle?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Row
      title={account.displayName}
      detail={detail ?? `@${account.handle}`}
      leading={<Avatar uri={account.avatar} />}
      trailing={
        onToggle && (
          <View style={styles.action}>
            <Button
              label={member ? t('common.remove') : t('common.add')}
              accessibilityLabel={
                a11yLabel?.(member, account.handle) ?? t(member ? 'common.removeAccountA11y' : 'common.addAccountA11y', { acct: account.handle })
              }
              size="small"
              variant="outline"
              loading={loading}
              onPress={onToggle}
            />
          </View>
        )
      }
    />
  );
}

export function AccountSearch({
  placeholder,
  noMatch,
  anyone,
  exclude,
  isMember,
  pendingId,
  a11yLabel,
  onToggle,
}: {
  placeholder: string;
  noMatch: string;
  // Searches every account instead of the ones the backend offers for lists.
  anyone?: boolean;
  exclude?: string;
  isMember: (id: string) => boolean;
  pendingId?: string;
  a11yLabel?: (member: boolean, handle: string) => string;
  onToggle: (account: Author) => void;
}) {
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const candidates = useListCandidates(anyone ? '' : query);
  const everyone = useSearch(anyone ? query : '');
  const search = anyone ? everyone : candidates;
  const results = (anyone ? everyone.data?.accounts : candidates.data)?.filter((a) => a.id !== exclude);

  return (
    <>
      <TextField
        value={input}
        onChangeText={(text) => {
          setInput(text);
          if (!text.trim()) setQuery('');
        }}
        onSubmitEditing={() => setQuery(input.trim())}
        placeholder={placeholder}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        clearButtonMode="while-editing"
        accessibilityLabel={placeholder}
      />
      <QueryState pending={search.isFetching} error={search.error} emptyText={results?.length === 0 ? noMatch : undefined} />
      {results?.map((a) => (
        <AccountToggleRow key={a.id} account={a} member={isMember(a.id)} loading={pendingId === a.id} a11yLabel={a11yLabel} onToggle={() => onToggle(a)} />
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  action: { marginLeft: Spacing.two },
});
