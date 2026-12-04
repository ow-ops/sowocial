import { redirectSystemPath } from '@/app/+native-intent';

describe('redirectSystemPath', () => {
  it('stays on the screen that opened the auth session when the OAuth redirect arrives', () => {
    expect(redirectSystemPath({ path: 'sowocial://oauth?code=c&state=s', initial: false })).toBeNull();
  });

  it('opens the OAuth route when the redirect starts the app', () => {
    const path = 'sowocial://oauth?code=c&state=s';
    expect(redirectSystemPath({ path, initial: true })).toBe(path);
  });

  it('keeps other links', () => {
    expect(redirectSystemPath({ path: 'sowocial://oauth/callback?code=c', initial: false })).toBe('sowocial://oauth/callback?code=c');
    expect(redirectSystemPath({ path: 'sowocial://profile/me', initial: false })).toBe('sowocial://profile/me');
    expect(redirectSystemPath({ path: 'eu.ow-ops.sowocial:/oauth/callback', initial: false })).toBe('/');
  });
});
