import { useTranslation } from 'react-i18next';

import { useInteractionRequests } from '@/api/ap/interaction-requests';
import { InfiniteList } from '@/components/infinite-list';
import { InteractionRequestRow } from '@/components/interaction-request-row';
import { ServerFeatureGate } from '@/components/server-feature-gate';

export default function InteractionRequests() {
  const { t } = useTranslation();
  return (
    <ServerFeatureGate title={t('notifications.pending.title')} feature={(f) => f.interactionPolicies}>
      <RequestList />
    </ServerFeatureGate>
  );
}

function RequestList() {
  const { t } = useTranslation();
  return (
    <InfiniteList
      title={t('notifications.pending.title')}
      query={useInteractionRequests()}
      keyExtractor={(r) => r.id}
      renderItem={(r) => <InteractionRequestRow request={r} />}
      emptyText={t('notifications.pending.empty')}
    />
  );
}
