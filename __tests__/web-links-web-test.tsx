import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Pressable, Text } from 'react-native';

import { Row } from '@/components/settings';
import { StatusContent } from '@/components/status-content';
import { openInNewTab, webLink } from '@/utils/web-link';

const mockPush = jest.fn();
const mockOpenAccount = jest.fn();
const mockOpenUrl = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  router: { push: (...args: unknown[]) => mockPush(...args) },
}));
// Row's module pulls in scroll views that need reanimated; only Row itself is under test.
jest.mock('react-native-keyboard-controller', () => ({ KeyboardAwareScrollView: () => null }));
jest.mock('@/components/infinite-list', () => ({ useRefreshColors: () => ({}) }));
jest.mock('@/utils/haptics', () => ({ tapHaptic: jest.fn() }));
jest.mock('@/hooks/use-open-url', () => ({ useOpenUrl: () => mockOpenUrl }));
jest.mock('@/hooks/use-open-account', () => ({
  ...jest.requireActual('@/hooks/use-open-account'),
  useOpenAccount: () => mockOpenAccount,
  useAccountHref: () => (id: string) => `/account/${id}`,
}));
jest.mock('@/auth/session', () => ({
  accountKey: (s: { key: string }) => s.key,
  useActingKey: () => undefined,
  useSession: () => ({ session: { key: 'active' } }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
beforeEach(() => {
  jest.clearAllMocks();
  root = createRoot(document.body.appendChild(document.createElement('div')));
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = '';
});

// Returns whether the browser would have followed the link.
function click(element: Element, init: MouseEventInit = {}) {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...init });
  act(() => {
    element.dispatchEvent(event);
  });
  return !event.defaultPrevented;
}

const anchor = (href: string) => document.querySelector(`a[href="${href}"]`)!;

describe('links inside a clickable card on web', () => {
  const card = jest.fn();
  const open = jest.fn();

  beforeEach(async () => {
    await act(async () =>
      root.render(
        <Pressable onPress={(event) => openInNewTab(event, '/post/1') || card()}>
          <Pressable accessibilityRole="button" {...webLink('/account/7', open)}>
            <Text>Alice</Text>
          </Pressable>
          <Text>body</Text>
        </Pressable>,
      ),
    );
  });

  it('renders a real anchor, announced as a link', () => {
    expect(anchor('/account/7').textContent).toBe('Alice');
    expect(anchor('/account/7').getAttribute('role')).not.toBe('button');
  });

  it('opens in the app on a plain click without opening the card', () => {
    expect(click(anchor('/account/7'))).toBe(false);
    expect(open).toHaveBeenCalledTimes(1);
    expect(card).not.toHaveBeenCalled();
  });

  it('leaves a cmd or ctrl click to the browser', () => {
    expect(click(anchor('/account/7'), { metaKey: true })).toBe(true);
    expect(click(anchor('/account/7'), { ctrlKey: true })).toBe(true);
    expect(open).not.toHaveBeenCalled();
    expect(card).not.toHaveBeenCalled();
  });

  it('opens the card in place on a keyboard press or shift-click', () => {
    const windowOpen = jest.spyOn(window, 'open').mockReturnValue(null);
    const body = document.querySelector('a')!.nextElementSibling!;
    const cardElement = body.parentElement!;
    act(() => {
      cardElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      cardElement.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
    });
    click(body, { shiftKey: true });
    expect(windowOpen).not.toHaveBeenCalled();
    expect(card).toHaveBeenCalledTimes(2);
    windowOpen.mockRestore();
  });

  it('opens the card in a new tab on a cmd click', () => {
    const windowOpen = jest.spyOn(window, 'open').mockReturnValue(null);
    click(document.querySelector('a')!.nextElementSibling!, { metaKey: true });
    expect(windowOpen).toHaveBeenCalledWith('/post/1', '_blank', 'noopener');
    expect(card).not.toHaveBeenCalled();
    windowOpen.mockRestore();
  });
});

describe('links in post text on web', () => {
  it('gives HTML mentions, hashtags and links real hrefs', async () => {
    const html =
      '<p>hi <a href="https://m.social/@bob" class="u-url mention">@bob</a> ' +
      '<a href="https://m.social/tags/cats" class="mention hashtag">#cats</a> ' +
      '<a href="https://example.com/a">example</a> <a href="/relative">rel</a></p>';
    await act(async () =>
      root.render(
        <StatusContent
          content={{ kind: 'html', html, emojis: [] }}
          mentions={[{ id: '9', handle: 'bob@m.social', url: 'https://m.social/@bob' }]}
          tags={[{ name: 'cats', url: 'https://m.social/tags/cats' }]}
        />,
      ),
    );

    expect(anchor('/account/9').getAttribute('data-post-link')).toBe('');
    expect(click(anchor('/account/9'))).toBe(false);
    expect(mockOpenAccount).toHaveBeenCalledWith('9', undefined);
    expect(click(anchor('/tag/cats'))).toBe(false);
    expect(mockPush).toHaveBeenCalledWith('/tag/cats');
    expect(click(anchor('https://example.com/a'), { metaKey: true })).toBe(true);
    expect(mockOpenUrl).not.toHaveBeenCalled();
    expect(click(anchor('https://example.com/a'))).toBe(false);
    expect(mockOpenUrl).toHaveBeenCalledWith('https://example.com/a', false);
    expect(document.querySelector('a[href="/relative"]')).toBeNull();
  });

  it('gives Bluesky segments real hrefs', async () => {
    await act(async () =>
      root.render(
        <StatusContent
          content={{
            kind: 'segments',
            segments: [
              { type: 'mention', text: '@bob', id: 'did:plc:bob' },
              { type: 'text', text: ' ' },
              { type: 'tag', text: '#cats', name: 'cats' },
            ],
          }}
        />,
      ),
    );

    expect(anchor('/account/did:plc:bob').getAttribute('data-post-link')).toBe('');
    expect(click(anchor('/account/did:plc:bob'))).toBe(false);
    expect(mockOpenAccount).toHaveBeenCalledWith('did:plc:bob', undefined);
    expect(click(anchor('/tag/cats'), { metaKey: true })).toBe(true);
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('opens tags as the account the post was loaded as', async () => {
    await act(async () =>
      root.render(
        <StatusContent content={{ kind: 'segments', segments: [{ type: 'tag', text: '$TSLA', name: '$TSLA' }] }} account="bsky" />,
      ),
    );

    expect(click(anchor('/tag/%24TSLA?account=bsky'))).toBe(false);
    expect(mockPush).toHaveBeenCalledWith('/tag/%24TSLA?account=bsky');
  });

  it('opens mentions as the account the post was loaded as', async () => {
    await act(async () =>
      root.render(<StatusContent content={{ kind: 'segments', segments: [{ type: 'mention', text: '@bob', id: 'did:plc:bob' }] }} account="bsky" />),
    );

    click(anchor('/account/did:plc:bob'));
    expect(mockOpenAccount).toHaveBeenCalledWith('did:plc:bob', 'bsky');
  });
});

describe('navigation rows on web', () => {
  it('navigate in the app once on a plain click and leave a cmd-click to the browser', async () => {
    await act(async () => root.render(<Row title="Lists" chevron href="/lists" />));

    expect(click(anchor('/lists'), { metaKey: true })).toBe(true);
    expect(mockPush).not.toHaveBeenCalled();
    expect(click(anchor('/lists'))).toBe(false);
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith('/lists');
  });
});
