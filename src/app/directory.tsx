import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useDirectory, type DirectoryOrder } from '@/api/ap/directory';
import { isUnsupported } from '@/api/ap/unsupported';
import { useAuthedSession } from '@/auth/session';
import { AccountRow } from '@/components/account-row';
import { FollowButton } from '@/components/follow-button';
import { InfiniteList } from '@/components/infinite-list';
import { SegmentedControl } from '@/components/segmented-control';
import { ServerFeatureGate } from '@/components/server-feature-gate';

const ORDERS: DirectoryOrder[] = ['active', 'new'];

export default function Directory() {
  const { t } = useTranslation();
  return (
    <ServerFeatureGate title={t('timeline.directory.title')} feature={(f) => f.directory}>
      <DirectoryList />
    </ServerFeatureGate>
  );
}

function DirectoryList() {
  const { t } = useTranslation();
  const { accountId } = useAuthedSession();
  const [order, setOrder] = useState<DirectoryOrder>('active');
  const query = useDirectory(order);
  return (
    <InfiniteList
      title={t('timeline.directory.title')}
      // A server whose admin turned the directory off answers 404, which the list shows as unavailable.
      header={
        isUnsupported(query.error) ? undefined : (
          <SegmentedControl
            label={t('timeline.directory.order')}
            options={ORDERS.map((value) => ({ value, label: t(`timeline.directory.${value}`) }))}
            value={order}
            onChange={setOrder}
          />
        )
      }
      query={query}
      keyExtractor={(a) => a.id}
      renderItem={(a) => <AccountRow account={a} trailing={a.id !== accountId && <FollowButton id={a.id} locked={!!a.locked} />} />}
      emptyText={t('timeline.directory.empty')}
    />
  );
}
