import * as AuthSession from 'expo-auth-session';
import { createOAuthAPIClient, createRestAPIClient, MastoHttpError } from 'masto';

import { detectServer } from '@/api/ap/server-detect';
import i18n, { t } from '@/i18n';

import { discoverInstance } from './instance';
import { SCOPES } from './oauth';
import type { PendingAccount, SignUpParams, WaitingSignUp } from './sign-up-plan';
import type { ApSession } from './types';

export async function loadSignUpInfo(input: string) {
  const instance = await discoverInstance(input);
  const info = await createRestAPIClient({ url: instance }).v2.instance.fetch();
  const { title, domain, rules, registrations, sourceUrl } = info;
  return { instance, title, domain, rules, registrations, sourceUrl, oauthSignUp: detectServer(info).oauthSignUp };
}

// Web sign-up comes back through the /oauth route, which hands a waiting account to the sign-up screen.
let handedOver: WaitingSignUp | null = null;

export const handOverSignUp = (waiting: WaitingSignUp) => {
  handedOver = waiting;
};

export const takeSignUp = () => {
  const waiting = handedOver;
  handedOver = null;
  return waiting;
};

export async function createAccount(instance: string, params: SignUpParams): Promise<PendingAccount> {
  const redirectUri = AuthSession.makeRedirectUri({ path: 'oauth', scheme: 'sowocial' });
  const scope = SCOPES.join(' ');
  const app = await createRestAPIClient({ url: instance }).v1.apps.create({
    clientName: 'Sowocial',
    redirectUris: redirectUri,
    scopes: scope,
  });
  if (!app.clientId || !app.clientSecret) throw new Error(t('auth.errors.notRegistered'));

  const appToken = await createOAuthAPIClient({ url: instance }).token.create({
    grantType: 'client_credentials',
    clientId: app.clientId,
    clientSecret: app.clientSecret,
    redirectUri,
    scope,
  });
  const { accessToken } = await createRestAPIClient({ url: instance, accessToken: appToken.accessToken }).v1.accounts.create({
    ...params,
    agreement: true,
    locale: i18n.language,
  });
  return { instance, token: accessToken, clientId: app.clientId, clientSecret: app.clientSecret };
}

// Servers refuse the new account's token until the email is confirmed and, if required, a moderator approves it.
export async function activate(account: PendingAccount): Promise<ApSession | null> {
  try {
    const me = await createRestAPIClient({ url: account.instance, accessToken: account.token }).v1.accounts.verifyCredentials();
    return {
      protocol: 'ap',
      instance: account.instance,
      token: account.token,
      accountId: me.id,
      acct: me.acct,
      clientId: account.clientId,
      clientSecret: account.clientSecret,
    };
  } catch (error) {
    if (error instanceof MastoHttpError && (error.statusCode === 401 || error.statusCode === 403)) return null;
    throw error;
  }
}

export const resendConfirmation = (account: PendingAccount) =>
  createRestAPIClient({ url: account.instance, accessToken: account.token }).v1.emails.confirmations.create({});
