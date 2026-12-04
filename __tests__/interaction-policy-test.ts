jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('masto', () => ({ MastoHttpError: class extends Error {} }));
jest.mock('@/auth/session', () => ({}));
jest.mock('@/api/clients', () => ({}));
jest.mock('@/api/ap/server', () => ({}));
jest.mock('@/utils/toast', () => ({}));

import { fetch } from 'expo/fetch';
import type { mastodon } from 'masto';

import { updateDefaultPolicies } from '@/api/ap/interaction-policies';
import { GTS_INTERACTION_CONTROLS } from '@/api/backend/capabilities';
import { audiencesFor, fromInteractionPolicy, interactionChanged, interactionSetting, OPEN_INTERACTIONS, toInteractionPolicy } from '@/api/backend/draft';
import { toPost, toVisitorPost } from '@/model/adapters/ap';
import { canInteract, type InteractionPolicy } from '@/model/post';

import accountLocal from './fixtures/account-local.json';
import statusFixture from './fixtures/status.json';

const status = (extra: object) => ({ ...statusFixture, account: accountLocal, reblog: null, quote: null, ...extra }) as unknown as mastodon.v1.Status;

const rules = (automaticApproval: string[], manualApproval: string[] = []) => ({ automaticApproval, manualApproval });

describe('toInteractionPolicy', () => {
  it('sends every rule, so an open interaction is not read as "only the author"', () => {
    expect(toInteractionPolicy({ ...OPEN_INTERACTIONS, replies: 'followers' }, 'public')).toEqual({
      canReply: rules(['author', 'followers']),
      canReblog: rules(['public']),
      canFavourite: rules(['public']),
    });
  });

  it('asks for approval from everyone who can see the post', () => {
    const policy = toInteractionPolicy({ ...OPEN_INTERACTIONS, reblogs: 'nobody', approval: ['reblog'] }, 'unlisted');
    expect(policy?.canReblog).toEqual(rules(['author'], ['public']));
  });

  it('stays within a followers-only post and leaves direct posts to the server', () => {
    const policy = toInteractionPolicy({ replies: 'everyone', quotes: true, reblogs: 'everyone', favourites: 'mentioned', approval: ['favourite'] }, 'private');
    expect(policy).toEqual({
      canReply: rules(['followers']),
      canReblog: rules(['author']),
      canFavourite: rules(['author', 'mentioned'], ['followers']),
    });
    expect(toInteractionPolicy(OPEN_INTERACTIONS, 'direct')).toBeUndefined();
  });
});

describe('fromInteractionPolicy', () => {
  it('reads the defaults GoToSocial starts with', () => {
    const publicDefault: InteractionPolicy = { canReply: rules(['public']), canReblog: rules(['public']), canFavourite: rules(['public']) };
    expect(fromInteractionPolicy(publicDefault, 'public')).toMatchObject({ replies: 'everyone', reblogs: 'everyone', favourites: 'everyone', approval: [] });
    const privateDefault: InteractionPolicy = {
      canReply: rules(['author', 'followers', 'mentioned']),
      canReblog: rules(['author']),
      canFavourite: rules(['author', 'followers', 'mentioned']),
    };
    expect(fromInteractionPolicy(privateDefault, 'private')).toMatchObject({ replies: 'everyone', reblogs: 'nobody', favourites: 'everyone' });
  });

  it('asks no approval when followers are everyone who can see the post', () => {
    const choice = { ...OPEN_INTERACTIONS, favourites: 'followers' as const, approval: ['favourite' as const] };
    expect(toInteractionPolicy(choice, 'private')?.canFavourite).toEqual(rules(['followers']));
    expect(fromInteractionPolicy(toInteractionPolicy(choice, 'private')!, 'private')).toMatchObject({ favourites: 'everyone', approval: [] });
  });

  it('round-trips a choice', () => {
    const choice = { replies: 'following' as const, quotes: true, reblogs: 'nobody' as const, favourites: 'everyone' as const, approval: ['reblog' as const] };
    expect(fromInteractionPolicy(toInteractionPolicy(choice, 'public')!, 'public')).toEqual(choice);
  });
});

describe('audiencesFor', () => {
  it('offers only what the visibility allows', () => {
    expect(audiencesFor(GTS_INTERACTION_CONTROLS, 'reply', 'public')).toEqual(['everyone', 'followers', 'following', 'mentioned']);
    expect(audiencesFor(GTS_INTERACTION_CONTROLS, 'favourite', 'private')).toEqual(['followers', 'following', 'mentioned', 'nobody']);
    expect(audiencesFor(GTS_INTERACTION_CONTROLS, 'reblog', 'private')).toEqual([]);
    expect(audiencesFor(GTS_INTERACTION_CONTROLS, 'reply', 'direct')).toEqual([]);
  });
});

describe('interactionSetting', () => {
  it('reads a missing audience as everyone', () => {
    expect(interactionSetting(OPEN_INTERACTIONS, 'reblog', 'public')).toEqual({ audience: 'everyone', open: true, asking: false });
  });

  it('shows everyone as followers on a followers-only post', () => {
    expect(interactionSetting(OPEN_INTERACTIONS, 'reply', 'private')).toEqual({ audience: 'followers', open: true, asking: false });
  });

  it('asks for approval only below the widest audience', () => {
    const interactions = { ...OPEN_INTERACTIONS, favourites: 'mentioned' as const, approval: ['reply' as const, 'favourite' as const] };
    expect(interactionSetting(interactions, 'reply', 'public').asking).toBe(false);
    expect(interactionSetting(interactions, 'favourite', 'public')).toEqual({ audience: 'mentioned', open: false, asking: true });
  });
});

describe('interactionChanged', () => {
  const defaults = { ...OPEN_INTERACTIONS, reblogs: 'followers' as const, approval: ['reblog' as const] };

  it('compares what the post would show, not how the choice is stored', () => {
    expect(interactionChanged({ ...defaults, approval: ['reblog', 'reply'] }, defaults, 'reply', 'public')).toBe(false);
    expect(interactionChanged({ ...defaults, replies: 'followers' }, defaults, 'reply', 'private')).toBe(false);
    expect(interactionChanged(OPEN_INTERACTIONS, { ...OPEN_INTERACTIONS, favourites: 'everyone' }, 'favourite', 'public')).toBe(false);
  });

  it('sees a different audience or approval', () => {
    expect(interactionChanged({ ...defaults, replies: 'mentioned' }, defaults, 'reply', 'public')).toBe(true);
    expect(interactionChanged({ ...defaults, approval: [] }, defaults, 'reblog', 'public')).toBe(true);
  });
});

describe('a post’s policy for the viewer', () => {
  it('disables what the policy forbids and marks what needs approval', () => {
    const post = toPost(
      status({
        interactionPolicy: {
          canReply: rules(['author', 'followers']),
          canReblog: rules(['author'], ['public', 'me']),
          canFavourite: rules(['public', 'me']),
        },
      }),
    );
    expect(post.viewer).toMatchObject({ replyDisabled: true, reblogDisabled: undefined, likeDisabled: undefined, approval: ['reblog'] });
  });

  it('lets the viewer undo a favourite the policy no longer allows', () => {
    const post = toPost(status({ favourited: true, interactionPolicy: { canReply: rules(['author']), canReblog: rules(['author']), canFavourite: rules(['author']) } }));
    expect(canInteract(post)).toEqual({ reply: false, reblog: false, favourite: true });
  });

  it('ignores the policy of a post fetched without an account, which names no viewer', () => {
    const interactionPolicy = { canReply: rules(['public']), canReblog: rules(['public']), canFavourite: rules(['public']) };
    const { viewer } = toVisitorPost(status({ interactionPolicy }));
    expect([viewer.replyDisabled, viewer.reblogDisabled, viewer.likeDisabled]).toEqual([undefined, undefined, undefined]);
    expect(toPost(status({ interactionPolicy })).viewer).toMatchObject({ replyDisabled: true, likeDisabled: true });
  });

  it('leaves every action open without a policy or with rules named before GoToSocial 0.20', () => {
    for (const interactionPolicy of [undefined, { canReply: { always: ['author'] } }]) {
      expect(toPost(status({ interactionPolicy })).viewer).toMatchObject({ replyDisabled: undefined, reblogDisabled: undefined, likeDisabled: undefined, approval: undefined });
    }
  });
});

describe('updateDefaultPolicies', () => {
  it('sends every visibility with GoToSocial’s field names', async () => {
    const send = jest.mocked(fetch).mockResolvedValue({ ok: true, json: async () => ({}) } as unknown as Awaited<ReturnType<typeof fetch>>);
    const open: InteractionPolicy = { canReply: rules(['public']), canReblog: rules(['public']), canFavourite: rules(['public']) };
    const direct: InteractionPolicy = { canReply: rules(['author', 'mentioned']), canReblog: rules(['author']), canFavourite: rules(['author', 'mentioned']) };
    await updateDefaultPolicies(
      { protocol: 'ap', instance: 'https://g.test', token: 't', accountId: '1' },
      { public: open, unlisted: open, private: open, direct },
    );
    const [url, init] = send.mock.calls[0];
    expect(url).toBe('https://g.test/api/v1/interaction_policies/defaults');
    expect(init?.method).toBe('PATCH');
    const body = JSON.parse(init?.body as string);
    expect(Object.keys(body)).toEqual(['public', 'unlisted', 'private', 'direct']);
    expect(body.direct).toEqual({
      can_reply: { automatic_approval: ['author', 'mentioned'], manual_approval: [] },
      can_reblog: { automatic_approval: ['author'], manual_approval: [] },
      can_favourite: { automatic_approval: ['author', 'mentioned'], manual_approval: [] },
    });
  });
});
