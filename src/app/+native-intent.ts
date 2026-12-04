// iOS share opens sowocial://dataUrl=<key>, which is not a route; expo-share-intent reads it.
// Android also delivers the OAuth redirect as a link while the auth session is open; the screen
// that opened it gets the code, so staying there keeps a sign-up waiting on email or approval in view.
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  if (!initial && /^sowocial:\/\/oauth(\?|$)/.test(path)) return null;
  return path.includes('dataUrl=') || path.startsWith('eu.ow-ops.sowocial:') ? '/' : path;
}
