import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useServerFeatures } from '@/api/ap/server';
import type { ServerFeatures } from '@/api/ap/server-detect';
import { useCapabilities } from '@/api/backend';
import { QueryState } from '@/components/query-state';
import { SettingsScreen } from '@/components/settings';

type Flag = { [K in keyof ServerFeatures]-?: ServerFeatures[K] extends boolean ? K : never }[keyof ServerFeatures];

// The route guard only knows the protocol; a screen opened by link on a server without the feature says so.
export function ServerFeatureGate({ title, feature, children }: { title: string; feature: Flag; children: ReactNode }) {
  const { t } = useTranslation();
  const { data, isPending, error, refetch } = useServerFeatures();
  if (data?.[feature]) return children;
  return (
    <SettingsScreen title={title}>
      <QueryState pending={isPending} error={error} emptyText={t('common.unavailable')} onRetry={() => void refetch()} />
    </SettingsScreen>
  );
}

export function StarterPackGate({ title, children }: { title: string; children: ReactNode }) {
  if (useCapabilities().protocol === 'bsky') return children;
  return (
    <ServerFeatureGate title={title} feature="collections">
      {children}
    </ServerFeatureGate>
  );
}
