import type { mastodon } from 'masto';

import { GTS_INTERACTION_CONTROLS } from '@/api/backend/capabilities';
import { audiencesFor, fromInteractionPolicy, OPEN_INTERACTIONS, toInteractionPolicy, type InteractionPolicy } from '@/api/backend/draft';
import { toPost } from '@/model/adapters/ap';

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
    const policy = toInteractionPolicy({ ...OPEN_INTERACTIONS, reblogs: 'nobody', approval: ['reblogs'] }, 'unlisted');
    expect(policy?.canReblog).toEqual(rules(['author'], ['public']));
  });

  it('stays within a followers-only post and leaves direct posts to the server', () => {
    const policy = toInteractionPolicy({ replies: 'everyone', quotes: true, reblogs: 'everyone', favourites: 'mentioned', approval: ['favourites'] }, 'private');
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

  it('round-trips a choice', () => {
    const choice = { replies: 'following' as const, quotes: true, reblogs: 'nobody' as const, favourites: 'everyone' as const, approval: ['reblogs' as const] };
    expect(fromInteractionPolicy(toInteractionPolicy(choice, 'public')!, 'public')).toEqual(choice);
  });
});

describe('audiencesFor', () => {
  it('offers only what the visibility allows', () => {
    expect(audiencesFor(GTS_INTERACTION_CONTROLS, 'replies', 'public')).toEqual(['everyone', 'followers', 'following', 'mentioned']);
    expect(audiencesFor(GTS_INTERACTION_CONTROLS, 'favourites', 'private')).toEqual(['followers', 'following', 'mentioned', 'nobody']);
    expect(audiencesFor(GTS_INTERACTION_CONTROLS, 'reblogs', 'private')).toEqual([]);
    expect(audiencesFor(GTS_INTERACTION_CONTROLS, 'replies', 'direct')).toEqual([]);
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

  it('leaves every action open without a policy or with rules named before GoToSocial 0.20', () => {
    for (const interactionPolicy of [undefined, { canReply: { always: ['author'] } }]) {
      expect(toPost(status({ interactionPolicy })).viewer).toMatchObject({ replyDisabled: undefined, reblogDisabled: undefined, likeDisabled: undefined, approval: undefined });
    }
  });
});
