import type { QueryClient } from '@tanstack/react-query';

import { homeFiltersDiffer } from '@/api/ap/home-filters';
import { resetHome } from '@/api/home-sources';
import type { Session } from '@/auth/types';
import { t } from '@/i18n';
import { prefsStore } from '@/prefs/store';
import { newThemeId } from '@/theme/store';
import { confirmAction } from '@/utils/dialog';
import { showError, showToast } from '@/utils/toast';

import { buildBackup, planRestore } from './backup';
import { pickBackupFile, shareBackupFile } from './share';
import { applySnapshot, readSnapshot } from './state';

const messageOf = (error: unknown) => (error instanceof Error ? error.message : undefined);

export async function exportBackup() {
  try {
    await shareBackupFile(buildBackup(readSnapshot()));
  } catch (error) {
    showError(t('settings.backup.exportFailed'), messageOf(error));
  }
}

export async function importBackup(queryClient: QueryClient, sessions: Session[]) {
  let text: string | null;
  try {
    text = await pickBackupFile();
  } catch (error) {
    return showError(t('settings.backup.pickFailed'), messageOf(error));
  }
  if (text === null) return;
  const plan = planRestore(text, readSnapshot(), newThemeId);
  if ('error' in plan) return showError(t('settings.backup.importFailed'), t(`settings.backup.errors.${plan.error}`));
  confirmAction(
    t('settings.backup.importConfirm'),
    t('settings.backup.import'),
    () => {
      const homeChanged = homeFiltersDiffer(prefsStore.getState(), plan.snapshot.prefs);
      applySnapshot(plan.snapshot);
      if (homeChanged) resetHome(queryClient, sessions);
      showToast(t('settings.backup.imported'));
    },
    { destructive: false },
  );
}
