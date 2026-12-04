import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useCancelFollowRequest, useFollowRequest } from '@/api/accounts';
import { AccountRow } from '@/components/account-row';
import { Button } from '@/components/button';
import { RequestButtons } from '@/components/request-buttons';
import { Spacing } from '@/constants/theme';
import type { Author } from '@/model/post';
import { tapHaptic } from '@/utils/haptics';

export function FollowRequestRow({ account }: { account: Author }) {
  const { t } = useTranslation();
  const respond = useFollowRequest(account.id);
  return (
    <AccountRow
      account={account}
      trailing={
        <View style={styles.actions}>
          <RequestButtons
            answer={respond}
            labels={{
              accept: t('profile.followRequests.acceptLabel', { acct: account.handle }),
              reject: t('profile.followRequests.rejectLabel', { acct: account.handle }),
            }}
          />
        </View>
      }
    />
  );
}

export function SentFollowRequestRow({ account }: { account: Author }) {
  const { t } = useTranslation();
  const cancel = useCancelFollowRequest(account.id);
  return (
    <AccountRow
      account={account}
      trailing={
        <Button
          label={t('profile.follow.cancelRequest')}
          accessibilityLabel={t('profile.followRequests.cancelLabel', { acct: account.handle })}
          variant="outline"
          size="small"
          loading={cancel.isPending}
          onPress={() => {
            tapHaptic();
            cancel.mutate();
          }}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  actions: {
    gap: Spacing.one,
  },
});
