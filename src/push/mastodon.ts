import { fetch } from 'expo/fetch';
import { MastoHttpError, type mastodon } from 'masto';

import { serverInstance } from '@/api/ap/api-version';
import { isGoToSocial } from '@/api/ap/server-detect';
import type { ApSession } from '@/auth/types';

import { PUSH_RELAY_URL } from './config';
import { allowNotifications, deliveryFor, relayEndpoint } from './delivery';
import {
  activeDistributor,
  endpointRecord,
  forgetDistributor,
  registerEndpoint,
  saveEndpoint,
  savedEndpoint,
  savedEndpointUrl,
} from './distributor';
import { tokenHash } from './payload';

type SubscriptionParams = Parameters<mastodon.rest.Client['v1']['push']['subscription']['create']>[0];

const ALERTS = {
  mention: true,
  status: true,
  reblog: true,
  follow: true,
  followRequest: true,
  favourite: true,
  poll: true,
  update: true,
  quote: true,
  quoted_update: true,
  // masto leaves keys containing a colon as they are; `admin.*` alerts would be rewritten to `admin_*`.
  'pleroma:emoji_reaction': true,
};

// masto would rewrite `pending.*` to `pending_*`, which GoToSocial ignores, so its subscription is sent as is.
const GTS_ALERTS = {
  mention: true,
  status: true,
  reblog: true,
  follow: true,
  follow_request: true,
  favourite: true,
  poll: true,
  update: true,
  'pending.favourite': true,
  'pending.reply': true,
  'pending.reblog': true,
};

type PushAccount = Pick<ApSession, 'instance' | 'token'>;

// Another app may have subscribed with this token; only ours goes through the relay or the saved endpoint.
export function isOurSubscription(endpoint: string, accountToken: string) {
  return endpoint.startsWith(PUSH_RELAY_URL) || savedEndpointUrl(tokenHash(accountToken)) === endpoint;
}

function params(endpoint: string, p256dh: string, auth: string) {
  // `standard` makes Mastodon 4.4+ use RFC 8291, the only encoding the relay and app accept.
  // masto's types omit it and put `policy` at the top level instead of under `data`, so fill both.
  return {
    subscription: { endpoint, keys: { p256dh, auth }, standard: true },
    data: { alerts: ALERTS, policy: 'all' },
    policy: 'all',
  } as SubscriptionParams;
}

async function subscribe(masto: mastodon.rest.Client, { instance, token }: PushAccount, endpoint: string, p256dh: string, auth: string) {
  const server = await serverInstance(masto);
  if (!server || !isGoToSocial(server.version)) {
    await masto.v1.push.subscription.create(params(endpoint, p256dh, auth));
    return;
  }
  const res = await fetch(`${instance}/api/v1/push/subscription`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ subscription: { endpoint, keys: { p256dh, auth } }, data: { alerts: GTS_ALERTS, policy: 'all' } }),
  });
  // A MastoHttpError, so a token without the push scope still asks to sign in again.
  if (!res.ok) throw new MastoHttpError({ statusCode: res.status, message: `${res.status} ${await res.text()}` });
}

async function vapidKey(masto: mastodon.rest.Client) {
  const instance = await masto.v2.instance.fetch();
  return instance.configuration.vapid?.publicKey ?? null;
}

// The server encrypts to our keys and posts to the relay, which forwards the ciphertext to APNs or FCM.
// With a UnifiedPush distributor, the server posts straight to the distributor's endpoint instead.
export async function enablePush(masto: mastodon.rest.Client, account: PushAccount) {
  await allowNotifications();

  const { delivery, remember } = await deliveryFor(tokenHash(account.token), () => vapidKey(masto));
  await subscribe(masto, account, delivery.endpoint, delivery.p256dh, delivery.auth);
  remember();
}

export async function disablePush(masto: mastodon.rest.Client, { token }: PushAccount) {
  forgetDistributor(tokenHash(token));
  await masto.v1.push.subscription.remove();
}

// Runs at app start: a distributor can hand out a new endpoint or disappear between runs, and
// APNs or FCM can issue a new device token.
export async function syncPush(masto: mastodon.rest.Client, account: PushAccount) {
  const instance = tokenHash(account.token);
  const saved = savedEndpoint(instance);
  const distributor = activeDistributor();
  if (await lacksPendingAlerts(masto, account.token)) {
    await enablePush(masto, account);
    return;
  }
  if (saved && distributor) {
    const endpoint = await registerEndpoint(distributor, instance, await vapidKey(masto));
    if (endpointRecord(endpoint) !== saved) {
      await subscribe(masto, account, endpoint.url, endpoint.pubKey, endpoint.auth);
      saveEndpoint(instance, endpoint);
    }
    return;
  }
  if (saved) {
    await enablePush(masto, account);
    return;
  }
  const current = await masto.v1.push.subscription.fetch().catch(() => null);
  if (current?.endpoint.startsWith(PUSH_RELAY_URL) && current.endpoint !== (await relayEndpoint())) {
    await enablePush(masto, account);
  }
}

// GoToSocial subscriptions made before the pending alerts were asked for. masto reads `pending.reply` back as `pendingReply`.
async function lacksPendingAlerts(masto: mastodon.rest.Client, token: string) {
  const server = await serverInstance(masto);
  if (!server || !isGoToSocial(server.version)) return false;
  const current = await masto.v1.push.subscription.fetch().catch(() => null);
  return !!current && isOurSubscription(current.endpoint, token) && !(current.alerts as { pendingReply?: boolean }).pendingReply;
}
