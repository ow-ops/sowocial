import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { useCapabilities } from '@/api/backend';
import type { PostInteractions } from '@/api/backend/draft';
import { deleteServerDraft, saveServerDraft } from '@/api/drafts';
import { t } from '@/i18n';
import type { Post } from '@/model/post';
import { deleteDraft, isDraftEmpty, saveDraft, type SavedDraft } from '@/utils/drafts';
import { showError, showToast } from '@/utils/toast';

const SAVE_DELAY_MS = 500;

type ServerParts = { quoted?: Post; interactions: PostInteractions };

// Saving rewrites every draft, so it waits for a pause in typing, and is forced when the screen loses focus or the app
// leaves the foreground. `baseline` is the text the form opened with, which does not make a draft worth keeping.
// Where the account keeps drafts on its server, leaving the composer moves the draft there, if the server can hold it,
// and says so once the composer has closed, since the next composer opens empty. Opening Drafts or Scheduled on top of
// the composer moves it quietly, as the post is still on screen when you come back.
export function useComposeDraft(owner: string, draft: SavedDraft | null, baseline: string, server: ServerParts) {
  const { serverDrafts } = useCapabilities();
  const queryClient = useQueryClient();
  const latest = useRef(draft);
  const parts = useRef(server);
  const unsaved = useRef(false);
  const discarded = useRef(false);
  const mounted = useRef(true);
  const serverId = useRef(draft?.serverId);
  // One server write at a time, so a second one uses the id the first created.
  const writes = useRef(Promise.resolve());
  useEffect(() => {
    latest.current = draft;
    parts.current = server;
  });

  const flush = useCallback(() => {
    if (!unsaved.current) return;
    unsaved.current = false;
    if (latest.current && !discarded.current) saveDraft(owner, { ...latest.current, serverId: serverId.current }, baseline);
  }, [owner, baseline]);

  const leave = useCallback((announce = false) => {
    flush();
    const current = latest.current;
    if (!serverDrafts || !current || discarded.current) return;
    const snapshot = JSON.stringify(current);
    const empty = isDraftEmpty(current, baseline);
    const { quoted, interactions } = parts.current;
    writes.current = writes.current.then(async () => {
      try {
        if (!empty) {
          const saved = await saveServerDraft(queryClient, owner, current, quoted, interactions, serverId.current);
          if (!saved) return;
          serverId.current = saved.draft.id;
          if (announce && !mounted.current) showToast(t('compose.drafts.saved'));
        } else if (serverId.current) {
          await deleteServerDraft(queryClient, owner, serverId.current);
          serverId.current = undefined;
        }
        if (JSON.stringify(latest.current) === snapshot) deleteDraft(owner, current.id);
      } catch (error) {
        showError(t('compose.drafts.keptHere'), error instanceof Error ? error.message : undefined);
      }
    });
  }, [flush, serverDrafts, baseline, queryClient, owner]);

  const snapshot = JSON.stringify(draft);
  useEffect(() => {
    unsaved.current = true;
    const timer = setTimeout(flush, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [flush, snapshot]);
  useFocusEffect(useCallback(() => () => leave(true), [leave]));
  useEffect(() => () => {
    mounted.current = false;
  }, []);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => state !== 'active' && leave());
    return () => subscription.remove();
  }, [leave]);

  return () => {
    discarded.current = true;
    if (draft) deleteDraft(owner, draft.id);
    writes.current = writes.current.then(async () => {
      if (!serverId.current) return;
      try {
        await deleteServerDraft(queryClient, owner, serverId.current);
      } catch (error) {
        showError(t('compose.drafts.deleteFailed'), error instanceof Error ? error.message : undefined);
      }
    });
  };
}
