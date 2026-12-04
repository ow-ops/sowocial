import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useStarterPack, useStarterPackMembership, useUpdateStarterPack } from '@/api/starter-packs';
import { useAuthedSession } from '@/auth/session';
import { AccountSearch, AccountToggleRow } from '@/components/account-toggle';
import { QueryState } from '@/components/query-state';
import { ServerFeatureGate } from '@/components/server-feature-gate';
import { Section, SettingsScreen } from '@/components/settings';
import { StarterPackForm } from '@/components/starter-pack-form';
import { ThemedText } from '@/components/themed-text';
import type { StarterPack } from '@/model/starter-pack';
import { showError } from '@/utils/toast';

export default function EditStarterPackRoute() {
  const { t } = useTranslation();
  return (
    <ServerFeatureGate title={t('profile.collections.edit')} feature="collections">
      <EditStarterPackScreen />
    </ServerFeatureGate>
  );
}

function EditStarterPackScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useStarterPack(id);
  if (query.data) return <EditStarterPack pack={query.data} />;
  return (
    <SettingsScreen title={t('profile.collections.edit')}>
      <QueryState pending={query.isPending} error={query.error} onRetry={() => query.refetch()} />
    </SettingsScreen>
  );
}

function EditStarterPack({ pack }: { pack: StarterPack }) {
  const { t } = useTranslation();
  const update = useUpdateStarterPack(pack.id);

  return (
    <SettingsScreen title={t('profile.collections.edit')}>
      <StarterPackForm
        initial={pack}
        submitLabel={t('common.save')}
        loading={update.isPending}
        onSubmit={(input) => update.mutate(input, { onError: (e) => showError(t('profile.collections.updateFailed'), e.message) })}
      />
      <Members pack={pack} />
    </SettingsScreen>
  );
}

function Members({ pack }: { pack: StarterPack }) {
  const { t } = useTranslation();
  const { accountId } = useAuthedSession();
  const membership = useStarterPackMembership(pack);
  const members = pack.members ?? [];
  const memberIds = new Set(members.map((m) => m.account.id));
  const pendingId = membership.isPending ? membership.variables.accountId : undefined;
  const a11y = (member: boolean, acct: string) => t(member ? 'profile.collections.removeA11y' : 'profile.collections.addA11y', { acct });
  const toggle = (id: string, member: boolean) =>
    membership.mutate({ accountId: id, member }, { onError: (e) => showError(t('profile.collections.updateFailed'), e.message) });

  return (
    <>
      <Section title={t('profile.packs.people')}>
        {members.length === 0 && <ThemedText themeColor="muted">{t('profile.collections.noPeople')}</ThemedText>}
        {members.map(({ item, account, pending }) => (
          <AccountToggleRow
            key={item}
            account={account}
            detail={pending ? t('profile.collections.pendingDetail', { acct: account.handle }) : undefined}
            member
            loading={pendingId === account.id}
            a11yLabel={a11y}
            onToggle={() => toggle(account.id, false)}
          />
        ))}
      </Section>

      <Section title={t('profile.lists.addPeople')}>
        <AccountSearch
          placeholder={t('profile.lists.searchAnyone')}
          noMatch={t('profile.lists.noMatchAnyone')}
          anyone
          exclude={accountId}
          isMember={(id) => memberIds.has(id)}
          pendingId={pendingId}
          a11yLabel={a11y}
          onToggle={(a) => toggle(a.id, !memberIds.has(a.id))}
        />
      </Section>
    </>
  );
}
