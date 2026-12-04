import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useCapabilities } from '@/api/backend';
import { useCreateStarterPack } from '@/api/starter-packs';
import { StarterPackGate } from '@/components/server-feature-gate';
import { SettingsScreen } from '@/components/settings';
import { StarterPackForm } from '@/components/starter-pack-form';
import { showError } from '@/utils/toast';

export default function CreateStarterPackRoute() {
  const { t } = useTranslation();
  const { strings } = useCapabilities().starterPacks;
  return (
    <StarterPackGate title={t(`profile.${strings}.new`)}>
      <CreateStarterPackScreen />
    </StarterPackGate>
  );
}

function CreateStarterPackScreen() {
  const { t } = useTranslation();
  const { strings } = useCapabilities().starterPacks;
  const create = useCreateStarterPack();

  return (
    <SettingsScreen title={t(`profile.${strings}.new`)}>
      <StarterPackForm
        submitLabel={t('profile.packs.create')}
        loading={create.isPending}
        onSubmit={(input) =>
          create.mutate(input, {
            onSuccess: (id) => router.replace({ pathname: '/starter-pack/[id]', params: { id } }),
            onError: (e) => showError(t(`profile.${strings}.createFailed`), e.message),
          })
        }
      />
    </SettingsScreen>
  );
}
