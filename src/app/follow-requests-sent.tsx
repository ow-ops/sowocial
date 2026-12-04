import { useTranslation } from 'react-i18next';

import { useOutgoingFollowRequests } from '@/api/ap/profile-extras';
import { SentFollowRequestRow } from '@/components/follow-request-row';
import { InfiniteList } from '@/components/infinite-list';
import { ServerFeatureGate } from '@/components/server-feature-gate';

export default function SentFollowRequests() {
  const { t } = useTranslation();
  return (
    <ServerFeatureGate title={t('profile.followRequests.sentTitle')} feature={(f) => f.outgoingFollowRequests}>
      <RequestList />
    </ServerFeatureGate>
  );
}

function RequestList() {
  const { t } = useTranslation();
  return (
    <InfiniteList
      title={t('profile.followRequests.sentTitle')}
      query={useOutgoingFollowRequests()}
      keyExtractor={(a) => a.id}
      renderItem={(a) => <SentFollowRequestRow account={a} />}
      emptyText={t('profile.followRequests.sentEmpty')}
    />
  );
}
