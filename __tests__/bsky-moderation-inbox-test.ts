import { actionName, appealError, appealTarget, reportedSubject, subjectKind, type SubjectDetail } from '@/api/bsky/moderation-inbox';
import type { Post } from '@/model/post';
import en from '@/i18n/locales/en/moderation.json';

jest.mock('@/auth/session', () => ({ useAccountScope: jest.fn() }));
jest.mock('@/api/clients', () => ({ getAgent: jest.fn(), getBskySession: jest.fn() }));
jest.mock('@/utils/toast', () => ({}));

const account = { $type: 'com.atproto.admin.defs#repoRef' as const, did: 'did:plc:me' };
const post = { $type: 'com.atproto.repo.strongRef' as const, uri: 'at://did:plc:me/app.bsky.feed.post/3k', cid: 'bafy' };

const detail = (subject: SubjectDetail['subject'], state: string, actions: SubjectDetail['actions']): SubjectDetail => ({
  src: 'did:plc:mod',
  isRead: true,
  subject,
  enforcement: { state },
  actions,
  createdAt: '2026-11-01T00:00:00Z',
  updatedAt: '2026-11-02T00:00:00Z',
});

const action = (id: number, type: string, reversedAt?: string) => ({ id, type, createdAt: '2026-11-01T00:00:00Z', reversedAt });

describe('subjectKind', () => {
  it('tells accounts, posts, messages and other records apart', () => {
    expect(subjectKind(account)).toBe('account');
    expect(subjectKind(post)).toBe('post');
    expect(subjectKind({ $type: 'chat.bsky.convo.defs#messageRef', did: 'did:plc:x', convoId: 'c', messageId: 'm' })).toBe('message');
    expect(subjectKind({ ...post, uri: 'at://did:plc:me/app.bsky.graph.list/3k' })).toBe('content');
  });
});

describe('reportedSubject', () => {
  const handles = new Map([['did:plc:me', 'me.test']]);
  const reported = { id: 'did:plc:me@3k', author: { handle: 'me.test' }, content: { kind: 'html', html: '<p>Hello there</p>', emojis: [] } } as unknown as Post;

  it('names an account by its handle and links to it', () => {
    expect(reportedSubject(account, new Map(), handles)).toEqual({ handle: 'me.test', href: '/account/did%3Aplc%3Ame' });
  });

  it('names a post by its text and author and links to it', () => {
    expect(reportedSubject(post, new Map([[post.uri, reported]]), handles)).toEqual({ handle: 'me.test', text: 'Hello there', href: '/post/did:plc:me@3k' });
  });

  it('keeps only the author of a post that is gone', () => {
    expect(reportedSubject(post, new Map(), handles)).toEqual({ handle: 'me.test' });
  });

  it('names nothing for a message', () => {
    expect(reportedSubject({ $type: 'chat.bsky.convo.defs#messageRef', did: 'did:plc:x', convoId: 'c', messageId: 'm' }, new Map(), handles)).toEqual({ handle: undefined });
  });
});

describe('actionName', () => {
  it('keeps known public actions and names the rest as an action taken', () => {
    expect(actionName('labelApplied')).toBe('labelApplied');
    expect(actionName('somethingNew')).toBe('other');
  });
});

describe('appealTarget', () => {
  it('appeals the latest decision still in force on a post', () => {
    const target = appealTarget(detail(post, 'removed', [action(3, 'labelRemoved'), action(2, 'contentRemoved'), action(1, 'labelApplied', '2026-11-03T00:00:00Z')]));
    expect(target).toEqual({ $type: 'tools.ozone.inbox.appealActionedSubject#actionRef', id: 2 });
  });

  it('appeals the suspension of a suspended account', () => {
    const target = appealTarget(detail(account, 'suspended', [action(5, 'labelApplied'), action(4, 'accountSuspended')]));
    expect(target).toEqual({ $type: 'tools.ozone.inbox.appealActionedSubject#actionRef', id: 4 });
  });

  it('falls back to the takedown when the suspension is not in the history', () => {
    expect(appealTarget(detail(account, 'takendown', []))).toEqual({ $type: 'tools.ozone.inbox.appealActionedSubject#takedownRef' });
  });

  it('names nothing when no decision is in force', () => {
    expect(appealTarget(detail(post, 'none', [action(1, 'contentRestored')]))).toBeUndefined();
  });
});

describe('appealError', () => {
  it('words the refusals the server names and keeps other errors', () => {
    const refused = Object.assign(new Error('AppealWindowExpired'), { error: 'AppealWindowExpired' });
    expect(appealError(refused).message).toBe(en.inbox.appealClosed);
    const other = new Error('boom');
    expect(appealError(other)).toBe(other);
  });
});
