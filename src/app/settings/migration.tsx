import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useActorUri, useAliases, useMoveAccount, useSetAliases } from '@/api/ap/migration';
import { Button } from '@/components/button';
import { QueryState } from '@/components/query-state';
import { ServerFeatureGate } from '@/components/server-feature-gate';
import { Row, Section, SettingsScreen } from '@/components/settings';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { confirmAction } from '@/utils/dialog';
import { copyText } from '@/utils/share';

export default function Migration() {
  const { t } = useTranslation();
  return (
    <ServerFeatureGate title={t('settings.migration.title')} feature={(f) => f.migration}>
      <MigrationSettings />
    </ServerFeatureGate>
  );
}

function MigrationSettings() {
  const { t } = useTranslation();
  const { data: aliases, isPending, error, refetch } = useAliases();
  const save = useSetAliases();
  const move = useMoveAccount();
  const actorUri = useActorUri().data;
  const [alias, setAlias] = useState('');
  const [target, setTarget] = useState('');
  const [password, setPassword] = useState('');

  const canAdd = !!aliases && alias.trim().length > 0 && !aliases.includes(alias.trim()) && !save.isPending;
  const addAlias = () => aliases && save.mutate([...aliases, alias.trim()], { onSuccess: () => setAlias('') });
  const canMove = target.trim().length > 0 && password.length > 0;
  const submitMove = () =>
    confirmAction(t('settings.migration.moveConfirm', { target: target.trim() }), t('settings.migration.move'), () =>
      move.mutate({ target: target.trim(), password }, { onSuccess: () => setPassword('') }),
    );

  return (
    <SettingsScreen title={t('settings.migration.title')}>
      <Section title={t('settings.migration.aliases')}>
        <ThemedText type="meta">{t('settings.migration.aliasesHint')}</ThemedText>
        <QueryState
          pending={isPending}
          error={error}
          emptyText={aliases?.length === 0 ? t('settings.migration.noAliases') : undefined}
          onRetry={() => void refetch()}
        />
        {aliases?.map((uri) => (
          <Row
            key={uri}
            title={uri}
            trailing={
              <Button
                label={t('common.remove')}
                accessibilityLabel={t('settings.migration.removeLabel', { uri })}
                size="small"
                variant="outline"
                disabled={save.isPending}
                onPress={() => save.mutate(aliases.filter((u) => u !== uri))}
              />
            }
          />
        ))}
        <TextField
          value={alias}
          onChangeText={setAlias}
          onSubmitEditing={() => canAdd && addAlias()}
          placeholder={t('settings.migration.uriPlaceholder')}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          returnKeyType="done"
          accessibilityLabel={t('settings.migration.aliasLabel')}
        />
        <Button label={t('settings.migration.addAlias')} variant="outline" disabled={!canAdd} loading={save.isPending} onPress={addAlias} />
      </Section>

      <Section title={t('settings.migration.moveTitle')}>
        <ThemedText type="meta">{t('settings.migration.moveHint')}</ThemedText>
        {actorUri && (
          <Row
            title={t('settings.migration.ownUri')}
            detail={actorUri}
            trailing={<Button label={t('common.copy')} size="small" variant="outline" onPress={() => void copyText(actorUri)} />}
          />
        )}
        <TextField
          value={target}
          onChangeText={setTarget}
          placeholder={t('settings.migration.uriPlaceholder')}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          returnKeyType="next"
          editable={!move.isPending}
          accessibilityLabel={t('settings.migration.targetLabel')}
        />
        <TextField
          value={password}
          onChangeText={setPassword}
          placeholder={t('settings.migration.passwordPlaceholder')}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry
          returnKeyType="done"
          editable={!move.isPending}
          accessibilityLabel={t('settings.migration.passwordPlaceholder')}
        />
        <Button label={t('settings.migration.move')} variant="outline" destructive disabled={!canMove} loading={move.isPending} onPress={submitMove} />
      </Section>
    </SettingsScreen>
  );
}
