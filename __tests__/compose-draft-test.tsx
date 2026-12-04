import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { AppState } from 'react-native';

import { OPEN_INTERACTIONS } from '@/api/backend/draft';
import { deleteServerDraft, saveServerDraft } from '@/api/drafts';
import { useComposeDraft } from '@/hooks/use-compose-draft';
import { deleteDraft, saveDraft, type SavedDraft } from '@/utils/drafts';
import { showError, showToast } from '@/utils/toast';

let mockBlur: (() => void) | undefined;
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    useFocusEffect: (effect: () => (() => void) | undefined) =>
      useEffect(() => {
        mockBlur = effect();
        return mockBlur;
      }, [effect]),
  };
});
jest.mock('@/utils/drafts', () => ({ saveDraft: jest.fn(), deleteDraft: jest.fn(), isDraftEmpty: () => false }));
jest.mock('@/api/drafts', () => ({ saveServerDraft: jest.fn(), deleteServerDraft: jest.fn() }));
jest.mock('@/utils/toast', () => ({ showError: jest.fn(), showToast: jest.fn() }));
let mockServerDrafts = false;
jest.mock('@/api/backend', () => ({ useCapabilities: () => ({ serverDrafts: mockServerDrafts }) }));

const draft = (text: string): SavedDraft => ({
  id: 'auto',
  updatedAt: 0,
  segments: [{ text, media: [] }],
  warning: '',
  showWarning: false,
});

let appStateChange: (state: string) => void;

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    appStateChange = listener as (state: string) => void;
    return { remove: jest.fn() };
  });
});

afterEach(() => jest.useRealTimers());

const queryClient = new QueryClient();
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;

const render = (initial: SavedDraft | null) =>
  renderHook((props: { draft: SavedDraft | null }) => useComposeDraft('me', props.draft, 'base', { interactions: OPEN_INTERACTIONS }), {
    initialProps: { draft: initial },
    wrapper,
  });

describe('useComposeDraft', () => {
  it('saves once typing pauses, with the newest text', async () => {
    const { rerender } = await render(draft('a'));
    await rerender({ draft: draft('ab') });
    await jest.advanceTimersByTimeAsync(400);
    expect(saveDraft).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(200);
    expect(saveDraft).toHaveBeenCalledTimes(1);
    expect(saveDraft).toHaveBeenCalledWith('me', draft('ab'), 'base');
  });

  it('does not save again when nothing changed since the last save', async () => {
    const { rerender } = await render(draft('a'));
    await jest.advanceTimersByTimeAsync(600);
    await rerender({ draft: draft('a') });
    await jest.advanceTimersByTimeAsync(600);
    expect(saveDraft).toHaveBeenCalledTimes(1);
  });

  it('saves immediately when the screen loses focus', async () => {
    const { unmount } = await render(draft('a'));
    await unmount();
    expect(saveDraft).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(600);
    expect(saveDraft).toHaveBeenCalledTimes(1);
  });

  it('saves immediately when the app goes to the background, but not when it becomes active', async () => {
    await render(draft('a'));
    appStateChange('active');
    expect(saveDraft).not.toHaveBeenCalled();
    appStateChange('background');
    expect(saveDraft).toHaveBeenCalledTimes(1);
  });

  it('saves nothing without a draft', async () => {
    const { unmount } = await render(null);
    await jest.advanceTimersByTimeAsync(600);
    await unmount();
    expect(saveDraft).not.toHaveBeenCalled();
  });

  it('deletes the draft on discard and never writes it back', async () => {
    const { result, unmount } = await render(draft('a'));
    result.current();
    expect(deleteDraft).toHaveBeenCalledWith('me', 'auto');
    await jest.advanceTimersByTimeAsync(600);
    await unmount();
    expect(saveDraft).not.toHaveBeenCalled();
  });
});

describe('useComposeDraft on an account with server drafts', () => {
  beforeEach(() => {
    mockServerDrafts = true;
    jest.mocked(saveServerDraft).mockResolvedValue({ draft: { ...draft('a'), id: 'tid1', serverId: 'tid1' }, loadable: true });
  });
  afterEach(() => {
    mockServerDrafts = false;
  });

  it('moves the draft to the server when the composer is left, then updates that one', async () => {
    const { unmount } = await render(draft('a'));
    appStateChange('background');
    await jest.runAllTimersAsync();
    expect(saveServerDraft).toHaveBeenCalledWith(expect.anything(), 'me', draft('a'), undefined, OPEN_INTERACTIONS, undefined);
    expect(deleteDraft).toHaveBeenCalledWith('me', 'auto');
    await unmount();
    await jest.runAllTimersAsync();
    expect(saveServerDraft).toHaveBeenLastCalledWith(expect.anything(), 'me', draft('a'), undefined, OPEN_INTERACTIONS, 'tid1');
  });

  it('says the draft was saved to Drafts when the composer is left, not when the app goes to the background', async () => {
    const { unmount } = await render(draft('a'));
    appStateChange('background');
    await jest.runAllTimersAsync();
    expect(showToast).not.toHaveBeenCalled();
    await unmount();
    await jest.runAllTimersAsync();
    expect(showToast).toHaveBeenCalledTimes(1);
  });

  it('moves the draft quietly when a screen opens on top of the composer', async () => {
    await render(draft('a'));
    mockBlur?.();
    await jest.runAllTimersAsync();
    expect(saveServerDraft).toHaveBeenCalledTimes(1);
    expect(showToast).not.toHaveBeenCalled();
  });

  it('keeps on this device a draft the server cannot hold', async () => {
    jest.mocked(saveServerDraft).mockResolvedValue(null);
    const { unmount } = await render(draft('a'));
    await unmount();
    await jest.runAllTimersAsync();
    expect(saveDraft).toHaveBeenCalledTimes(1);
    expect(deleteDraft).not.toHaveBeenCalled();
    expect(showToast).not.toHaveBeenCalled();
  });

  it('keeps the draft on this device and says so when the server refuses it', async () => {
    jest.mocked(saveServerDraft).mockRejectedValue(new Error('DraftLimitReached'));
    const { unmount } = await render(draft('a'));
    await unmount();
    await jest.runAllTimersAsync();
    expect(deleteDraft).not.toHaveBeenCalled();
    expect(showError).toHaveBeenCalledWith(expect.any(String), 'DraftLimitReached');
  });

  it('deletes the server draft on discard, after a save still under way', async () => {
    const { result } = await render(draft('a'));
    appStateChange('background');
    result.current();
    await jest.runAllTimersAsync();
    expect(deleteServerDraft).toHaveBeenCalledWith(expect.anything(), 'me', 'tid1');
  });
});
