import type { mastodon } from 'masto';

import type { ApInteractionRequest } from '@/model/adapters/ap';
import type { Visibility } from '@/model/post';

import type { InteractionPolicy } from '../backend/draft';
import type { Masto } from '../clients';

export type DefaultPolicies = Record<Visibility, InteractionPolicy>;

// GoToSocial reports aliases in `source`, and leaves them out when there are none.
export type AliasedAccount = mastodon.v1.CredentialAccount & { source: { alsoKnownAsUris?: string[] } };

export type ProfileTheme = { title: string; fileName: string };

type RequestFilter = { statusId?: string; favourites?: boolean; replies?: boolean; reblogs?: boolean; limit: number };

type List<T> = AsyncIterable<T[]> & PromiseLike<T[]>;

// GoToSocial endpoints masto does not type. Its client turns the property chain into the path, the last call into
// the method (anything but fetch, list, create, update and remove is a POST to that name), and sends params as
// snake_case JSON.
type GtsClient = {
  interactionPolicies: { defaults: { fetch(): Promise<DefaultPolicies> } };
  interactionRequests: {
    list(params: RequestFilter): List<ApInteractionRequest>;
    $select(id: string): { authorize(): Promise<ApInteractionRequest>; reject(): Promise<ApInteractionRequest> };
  };
  followRequests: { outgoing: { list(params: { limit: number }): List<mastodon.v1.Account> } };
  accounts: {
    themes: { list(): PromiseLike<ProfileTheme[]> };
    alias(params: { alsoKnownAsUris: string[] }): Promise<AliasedAccount>;
    move(params: { password: string; movedToUri: string }): Promise<unknown>;
  };
};

export const gts = (masto: Masto) => masto.v1 as unknown as GtsClient;
