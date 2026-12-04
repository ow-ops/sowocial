import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useServerFeatures } from '@/api/ap/server';
import type { ServerFeatures } from '@/api/ap/server-detect';
import { QueryState } from '@/components/query-state';
import { SettingsScreen } from '@/components/settings';

// The route guard only knows the protocol; a screen opened by link on a server without the feature says so.
export function ServerFeatureGate({ title, feature, children }: { title: string; feature: (features: ServerFeatures) => boolean; children: ReactNode }) {
  const { t } = useTranslation();
  const { data, isPending, error, refetch } = useServerFeatures(feature);
  if (data) return children;
  return (
    <SettingsScreen title={title}>
      <QueryState pending={isPending} error={error} emptyText={t('common.unavailable')} onRetry={() => void refetch()} />
    </SettingsScreen>
  );
}
