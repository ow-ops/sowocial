jest.mock('masto', () => ({ MastoHttpError: class extends Error {} }));
jest.mock('@/auth/session', () => ({}));
jest.mock('@/api/clients', () => ({}));
jest.mock('@/utils/toast', () => ({}));

import { actorUri, moveAccount, setAliases } from '@/api/ap/migration';
import type { Masto } from '@/api/clients';

// masto turns these calls into POST /api/v1/accounts/alias and /move with JSON bodies in snake_case.
function fakeMasto(aliasResponse: object = {}) {
  const alias = jest.fn(async () => ({ id: '1', source: aliasResponse }));
  const move = jest.fn(async () => ({ message: 'accepted' }));
  return { masto: { v1: { accounts: { alias, move } } } as unknown as Masto, alias, move };
}

describe('account migration', () => {
  it('sends the whole alias list and reads back what the server kept', async () => {
    const { masto, alias } = fakeMasto({ alsoKnownAsUris: ['https://old.example/users/me'] });
    expect(await setAliases(masto, ['https://old.example/users/me', 'https://gts.example/users/self'])).toEqual(['https://old.example/users/me']);
    expect(alias).toHaveBeenCalledWith({ alsoKnownAsUris: ['https://old.example/users/me', 'https://gts.example/users/self'] });
  });

  it('clears the aliases with an empty list, which GoToSocial then leaves out', async () => {
    const { masto, alias } = fakeMasto();
    expect(await setAliases(masto, [])).toEqual([]);
    expect(alias).toHaveBeenCalledWith({ alsoKnownAsUris: [] });
  });

  it('moves with the password and the target account URI', async () => {
    const { masto, move } = fakeMasto();
    await moveAccount(masto, 'https://new.example/users/me', 'secret');
    expect(move).toHaveBeenCalledWith({ password: 'secret', movedToUri: 'https://new.example/users/me' });
  });

  it('reads the ActivityPub URI from the WebFinger self link', () => {
    const jrd = {
      links: [
        { rel: 'http://webfinger.net/rel/profile-page', type: 'text/html', href: 'https://gts.example/@me' },
        { rel: 'self', type: 'application/activity+json', href: 'https://gts.example/users/me' },
      ],
    };
    expect(actorUri(jrd)).toBe('https://gts.example/users/me');
    expect(actorUri({})).toBeUndefined();
  });
});
