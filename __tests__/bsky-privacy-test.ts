import { XRPCError, type Agent } from '@atproto/api';

import { bskyPrivacy, bskySetPrivacy, withLoggedOutLabel } from '@/api/bsky/privacy';

jest.mock('@/auth/session', () => ({ useAccountScope: jest.fn() }));
jest.mock('@/api/clients', () => ({ getAgent: jest.fn() }));

const ME = 'did:plc:me';

const missing = (): Promise<{ value: object }> => Promise.reject(new XRPCError(400, 'RecordNotFound'));
const record = (value: object) => jest.fn(async () => ({ value }));
const selfLabels = (...vals: string[]) => ({ $type: 'com.atproto.label.defs#selfLabels' as const, values: vals.map((val) => ({ val })) });

const agentWith = ({ declaration = jest.fn(missing), visibility = jest.fn(missing), profile = jest.fn(missing), put = jest.fn() } = {}) =>
  ({
    assertDid: ME,
    app: {
      bsky: {
        notification: { declaration: { get: declaration, put } },
        actor: { contentVisibilityDeclaration: { get: visibility, put }, profile: { get: profile } },
      },
    },
  }) as unknown as Agent;

describe('Bluesky privacy', () => {
  it('uses the defaults when there are no records', async () => {
    expect(await bskyPrivacy(agentWith())).toEqual({
      allowSubscriptions: 'followers',
      hideFromRecommendations: false,
      hideFromLoggedOut: false,
    });
  });

  it('reads the declarations and the profile self-label', async () => {
    const agent = agentWith({
      declaration: record({ allowSubscriptions: 'mutuals' }),
      visibility: record({ hideFromAlgorithmicRecommendations: true }),
      profile: record({ labels: selfLabels('bot', '!no-unauthenticated') }),
    });
    expect(await bskyPrivacy(agent)).toEqual({ allowSubscriptions: 'mutuals', hideFromRecommendations: true, hideFromLoggedOut: true });
  });

  it('writes only the changed records', async () => {
    const put = jest.fn(async () => ({}));
    await bskySetPrivacy(agentWith({ put }), { allowSubscriptions: 'none' });
    expect(put).toHaveBeenCalledTimes(1);
    expect(put).toHaveBeenCalledWith({ repo: ME, rkey: 'self' }, { allowSubscriptions: 'none' });
  });
});

describe('logged-out visibility label', () => {
  it('adds the label next to other self-labels', () => {
    expect(withLoggedOutLabel({ $type: 'app.bsky.actor.profile', labels: selfLabels('bot') }, true).labels).toEqual(
      selfLabels('bot', '!no-unauthenticated'),
    );
  });

  it('removes only that label, and the labels field once empty', () => {
    expect(withLoggedOutLabel({ $type: 'app.bsky.actor.profile', labels: selfLabels('bot', '!no-unauthenticated') }, false).labels).toEqual(
      selfLabels('bot'),
    );
    expect(withLoggedOutLabel({ $type: 'app.bsky.actor.profile', labels: selfLabels('!no-unauthenticated') }, false)).not.toHaveProperty('labels');
  });

  it('labels a profile that has no record yet', () => {
    expect(withLoggedOutLabel(undefined, true).labels).toEqual(selfLabels('!no-unauthenticated'));
  });
});
