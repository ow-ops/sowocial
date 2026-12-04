import { useTranslation } from 'react-i18next';

import { useActivitySubscriptions } from '@/api/bsky/activity-subscriptions';
import { AccountRow } from '@/components/account-row';
import { InfiniteList } from '@/components/infinite-list';

export default function NotifiedAccounts() {
  const { t } = useTranslation();
  return (
    <InfiniteList
      title={t('profile.followOptions.notifiedTitle')}
      query={useActivitySubscriptions()}
      keyExtractor={(a) => a.id}
      renderItem={(a) => <AccountRow account={a} />}
      emptyText={t('profile.followOptions.notifiedEmpty')}
    />
  );
}
