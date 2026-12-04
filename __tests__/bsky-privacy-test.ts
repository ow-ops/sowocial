import { XRPCError, type Agent } from '@atproto/api';

import { bskyPrivacy, bskySetPrivacy } from '@/api/bsky/privacy';

jest.mock('@/auth/session', () => ({ useAccountScope: jest.fn() }));
jest.mock('@/api/clients', () => ({ getAgent: jest.fn() }));

const ME = 'did:plc:me';

const agentWith = (declaration: { get: jest.Mock; put?: jest.Mock }) =>
  ({ assertDid: ME, app: { bsky: { notification: { declaration } } } }) as unknown as Agent;

const missing = () => Promise.reject(new XRPCError(400, 'RecordNotFound'));

describe('Bluesky privacy', () => {
  it('lets followers subscribe when there is no declaration', async () => {
    expect(await bskyPrivacy(agentWith({ get: jest.fn(missing) }))).toEqual({ allowSubscriptions: 'followers' });
  });

  it('reads the declared policy', async () => {
    const get = jest.fn(async () => ({ value: { allowSubscriptions: 'mutuals' } }));
    expect(await bskyPrivacy(agentWith({ get }))).toEqual({ allowSubscriptions: 'mutuals' });
    expect(get).toHaveBeenCalledWith({ repo: ME, rkey: 'self' });
  });

  it('writes the declaration record', async () => {
    const put = jest.fn(async () => ({}));
    await bskySetPrivacy(agentWith({ get: jest.fn(), put }), { allowSubscriptions: 'none' });
    expect(put).toHaveBeenCalledWith({ repo: ME, rkey: 'self' }, { allowSubscriptions: 'none' });
  });
});
