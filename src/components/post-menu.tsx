import { useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ActingAccount } from '@/auth/session';
import { useAccountActions, useStatusActions, type MenuGroup } from '@/components/menu-actions';
import { NativeMenu, type NativeMenuProps } from '@/components/native-menu';
import type { Author, Post } from '@/model/post';

// SwiftUI menus can't be opened from code, so iOS mounts the native menu up front.
export function PostMenu({
  status,
  icon,
  lead,
  trigger,
}: {
  status: Post;
  icon?: NativeMenuProps['icon'];
  // Items shown above the post's own menu, which drops any it repeats.
  lead?: MenuGroup;
  trigger: (onPress: () => void) => ReactNode;
}) {
  const [armed, setArmed] = useState(false);
  if (Platform.OS !== 'ios' && !armed) return trigger(() => setArmed(true));
  return (
    <ActingAccount account={status.accountKey}>
      <StatusNativeMenu status={status} icon={icon} lead={lead} trigger={trigger} initiallyOpen={armed} />
    </ActingAccount>
  );
}

function StatusNativeMenu({
  status,
  icon,
  lead,
  trigger,
  initiallyOpen,
}: {
  status: Post;
  icon?: NativeMenuProps['icon'];
  lead?: MenuGroup;
  trigger: (onPress: () => void) => ReactNode;
  initiallyOpen: boolean;
}) {
  const { t } = useTranslation();
  const own = useStatusActions(status);
  const leading = new Set(lead?.items.map((item) => item.key));
  const groups = own.map((group) => ({ ...group, items: group.items.filter((item) => !leading.has(item.key)) }));
  return (
    <NativeMenu
      label={t('status.actions.more')}
      trigger="icon"
      icon={icon}
      groups={lead ? [lead, ...groups] : groups}
      renderTrigger={trigger}
      initiallyOpen={initiallyOpen}
    />
  );
}

export function AccountMenuButton({
  account,
  renderTrigger,
  own,
}: {
  account: Author;
  renderTrigger: (onPress: () => void) => ReactNode;
  own?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <NativeMenu
      label={t('status.actions.more')}
      trigger="icon"
      groups={useAccountActions(account, { own })}
      renderTrigger={renderTrigger}
    />
  );
}
