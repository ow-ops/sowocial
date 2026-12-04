import { useTranslation } from 'react-i18next';

import { useRelationship, useToggleFollow } from '@/api/accounts';
import { Button } from '@/components/button';
import { tapHaptic } from '@/utils/haptics';

export function FollowButton({ id, locked }: { id: string; locked: boolean }) {
  const { t } = useTranslation();
  const { data: relationship } = useRelationship(id);
  const toggle = useToggleFollow(id);

  if (!relationship) return null;

  const active = relationship.following || relationship.requested;
  const label = relationship.following
    ? t('profile.follow.unfollow')
    : relationship.requested
      ? t('profile.follow.cancelRequest')
      : locked
        ? t('profile.follow.request')
        : t('profile.follow.follow');

  return (
    <Button
      label={label}
      variant={active ? 'outline' : 'primary'}
      size="small"
      loading={toggle.isPending}
      onPress={() => {
        tapHaptic();
        toggle.mutate(!active);
      }}
    />
  );
}
