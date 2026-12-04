import type { mastodon } from 'masto';

import type { Masto } from '../clients';
import { isUnsupported } from './unsupported';

// Mastodon 4.6 is API version 10.
export const MASTODON_4_6 = 10;
// API version 9 added image descriptions to the Profile API.
export const PROFILE_DESCRIPTIONS = 9;

// GoToSocial and Mastodon before 4.3 report no API version.
export const hasApiVersion = (instance: Pick<mastodon.v2.Instance, 'apiVersions'> | undefined, version: number) =>
  Number(instance?.apiVersions?.mastodon ?? 0) >= version;

const instances = new WeakMap<Masto, Promise<mastodon.v2.Instance | undefined>>();

// One lookup per client. A failed lookup counts as no instance; one that did not 404 is tried again next time.
export function serverInstance(masto: Masto) {
  let instance = instances.get(masto);
  if (!instance) {
    instance = masto.v2.instance.fetch().catch((error: unknown) => {
      if (!isUnsupported(error)) instances.delete(masto);
      return undefined;
    });
    instances.set(masto, instance);
  }
  return instance;
}

export const serverHasApiVersion = async (masto: Masto, version: number) => hasApiVersion(await serverInstance(masto), version);
