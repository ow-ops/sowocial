import * as AuthSession from 'expo-auth-session';
import { createOAuthAPIClient, createRestAPIClient } from 'masto';

import { requestJson } from '@/api/ap/request';
import { t } from '@/i18n';

import { discoverInstance } from './instance';
import { waitingOutcome, type AccountState, type WaitingSignUp } from './sign-up-plan';
import * as storage from './storage';
import type { ApSession } from './types';

export const SCOPES = ['read', 'write', 'push'];
// Granted only through the moderation re-authorisation, never at sign-in.
export const MODERATION_SCOPES = ['admin:read:reports', 'admin:write:reports', 'admin:read:accounts', 'admin:write:accounts'];
const PENDING_KEY = 'pending-oauth';

type Client = {
  instance: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  scope: string;
};

type PendingSignIn = Client & { state: string; codeVerifier?: string; signUp?: boolean };

// Mastodon 4.3+ advertises PKCE in its OAuth metadata; GoToSocial currently doesn't.
async function supportsPkce(instance: string) {
  try {
    const res = await fetch(`${instance}/.well-known/oauth-authorization-server`);
    if (!res.ok) return false;
    const meta = (await res.json()) as { code_challenge_methods_supported?: string[] };
    return meta.code_challenge_methods_supported?.includes('S256') ?? false;
  } catch {
    return false;
  }
}

async function prepare(instanceInput: string, extraParams?: Record<string, string>, scopes = SCOPES) {
  const instance = await discoverInstance(instanceInput);
  const redirectUri = AuthSession.makeRedirectUri({ path: 'oauth', scheme: 'sowocial' });

  const [app, usePKCE] = await Promise.all([
    createRestAPIClient({ url: instance }).v1.apps.create({
      clientName: 'Sowocial',
      redirectUris: redirectUri,
      scopes: scopes.join(' '),
    }),
    supportsPkce(instance),
  ]);
  if (!app.clientId || !app.clientSecret) {
    throw new Error(t('auth.errors.notRegistered'));
  }

  const request = new AuthSession.AuthRequest({
    clientId: app.clientId,
    redirectUri,
    scopes,
    usePKCE,
    extraParams,
  });
  const discovery = { authorizationEndpoint: `${instance}/oauth/authorize` };
  const client: Client = { instance, clientId: app.clientId, clientSecret: app.clientSecret, redirectUri, scope: scopes.join(' ') };
  return { request, discovery, client };
}

// Lets a second account sign in when the browser is still logged in as the first.
const signInParams = (forceLogin: boolean) => (forceLogin ? { force_login: 'true' } : undefined);
const SIGN_UP_PARAMS = { prompt: 'create' };

async function requestToken(client: Client, code: string, codeVerifier?: string) {
  // masto's types omit code_verifier; it serializes extra keys to snake_case.
  const params = {
    grantType: 'authorization_code' as const,
    code,
    clientId: client.clientId,
    clientSecret: client.clientSecret,
    redirectUri: client.redirectUri,
    scope: client.scope,
    ...(codeVerifier ? { codeVerifier } : {}),
  };
  return (await createOAuthAPIClient({ url: client.instance }).token.create(params)).accessToken;
}

const toSession = (client: Client, token: string, me: { id: string; acct: string }): ApSession => ({
  protocol: 'ap',
  instance: client.instance,
  token,
  accountId: me.id,
  acct: me.acct,
  clientId: client.clientId,
  clientSecret: client.clientSecret,
});

async function exchange(client: Client, code: string, codeVerifier?: string): Promise<ApSession> {
  const token = await requestToken(client, code, codeVerifier);
  const me = await createRestAPIClient({ url: client.instance, accessToken: token }).v1.accounts.verifyCredentials();
  return toSession(client, token, me);
}

// A new account can wait on its email or a moderator; allow_nonfunctional answers with its state instead of a 403.
async function exchangeSignUp(client: Client, code: string, codeVerifier?: string): Promise<ApSession | WaitingSignUp> {
  const token = await requestToken(client, code, codeVerifier);
  const me = await requestJson<{ id: string; acct: string; state: AccountState }>(
    `${client.instance}/api/v1/accounts/verify_credentials?allow_nonfunctional=true`,
    { token },
  );
  if (me.state.functional) return toSession(client, token, me);
  const { instance, clientId, clientSecret } = client;
  return { account: { instance, token, clientId, clientSecret }, outcome: waitingOutcome(me.state) };
}

type Prepared = Awaited<ReturnType<typeof prepare>>;

async function authorize({ request, discovery }: Prepared) {
  const result = await request.promptAsync(discovery);
  if (result.type === 'error') {
    throw new Error(result.error?.message ?? t('auth.errors.notApproved'));
  }
  return result.type === 'success' ? result.params.code : null;
}

export async function signIn(instanceInput: string, forceLogin = false, scopes = SCOPES): Promise<ApSession | null> {
  const prepared = await prepare(instanceInput, signInParams(forceLogin), scopes);
  const code = await authorize(prepared);
  return code === null ? null : exchange(prepared.client, code, prepared.request.codeVerifier);
}

export async function signUp(instanceInput: string): Promise<ApSession | WaitingSignUp | null> {
  const prepared = await prepare(instanceInput, SIGN_UP_PARAMS);
  const code = await authorize(prepared);
  return code === null ? null : exchangeSignUp(prepared.client, code, prepared.request.codeVerifier);
}

// Web uses a full-page redirect: a popup loses `window.opener` when the server sends
// Cross-Origin-Opener-Policy, so the /oauth route finishes the flow.
async function redirect({ request, discovery, client }: Prepared, signUp?: boolean) {
  const url = await request.makeAuthUrlAsync(discovery);
  const pending: PendingSignIn = { ...client, state: request.state, codeVerifier: request.codeVerifier, signUp };
  await storage.setItem(PENDING_KEY, JSON.stringify(pending));
  window.location.assign(url);
}

export async function startRedirectSignIn(instanceInput: string, forceLogin = false, scopes = SCOPES): Promise<void> {
  await redirect(await prepare(instanceInput, signInParams(forceLogin), scopes));
}

export async function startRedirectSignUp(instanceInput: string): Promise<void> {
  await redirect(await prepare(instanceInput, SIGN_UP_PARAMS), true);
}

export async function completeRedirectSignIn(code: string, state: string): Promise<ApSession | WaitingSignUp> {
  const raw = await storage.getItem(PENDING_KEY);
  if (!raw) throw new Error(t('auth.errors.linkExpired'));

  const pending = JSON.parse(raw) as PendingSignIn;
  if (pending.state !== state) {
    throw new Error(t('auth.errors.notVerified'));
  }
  await storage.removeItem(PENDING_KEY);
  return pending.signUp ? exchangeSignUp(pending, code, pending.codeVerifier) : exchange(pending, code, pending.codeVerifier);
}

// Best effort: GoToSocial has no revocation endpoint, Mastodon does.
export async function revokeToken(session: ApSession) {
  if (!session.clientId || !session.clientSecret) return;
  await createOAuthAPIClient({ url: session.instance }).revoke({
    clientId: session.clientId,
    clientSecret: session.clientSecret,
    token: session.token,
  });
}
