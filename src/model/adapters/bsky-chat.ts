import type { ChatBskyActorDefs, ChatBskyConvoDefs } from '@atproto/api';

import type { ChatConvo, ChatMember, ChatMessage, ChatReply } from '../chat';

const GROUP = 'chat.bsky.convo.defs#groupConvo';
const GROUP_MEMBER = 'chat.bsky.actor.defs#groupConvoMember';

const isOwner = (profile: ChatBskyActorDefs.ProfileViewBasic) => {
  const kind = profile.kind as { $type?: string; role?: string } | undefined;
  return kind?.$type === GROUP_MEMBER && kind.role === 'owner';
};

// The member union includes past members; only current ones belong in the list.
export const isCurrentMember = (profile: ChatBskyActorDefs.ProfileViewBasic) =>
  (profile.kind as { $type?: string } | undefined)?.$type !== 'chat.bsky.actor.defs#pastGroupConvoMember';

export const toMember = (profile: ChatBskyActorDefs.ProfileViewBasic): ChatMember => ({
  id: profile.did,
  handle: profile.handle,
  displayName: profile.displayName?.trim() || profile.handle,
  avatar: profile.avatar ?? '',
  chatDisabled: !!profile.chatDisabled,
  owner: isOwner(profile),
});

function toReply(view: { $type?: string } | undefined): ChatReply | undefined {
  if (view?.$type === 'chat.bsky.convo.defs#messageView') {
    const m = view as ChatBskyConvoDefs.MessageView;
    return { kind: 'message', id: m.id, senderDid: m.sender.did, text: m.text };
  }
  if (view?.$type === 'chat.bsky.convo.defs#deletedMessageView') {
    return { kind: 'deleted', id: (view as ChatBskyConvoDefs.DeletedMessageView).id };
  }
  if (view?.$type === 'chat.bsky.convo.defs#messageBeforeUserJoinedGroupView') return { kind: 'unavailable' };
  return undefined;
}

export function toMessage(view: { $type?: string } | undefined): ChatMessage | undefined {
  if (!view) return undefined;
  if (view.$type === 'chat.bsky.convo.defs#messageView') {
    const m = view as ChatBskyConvoDefs.MessageView;
    return { id: m.id, sentAt: m.sentAt, senderDid: m.sender.did, text: m.text, deleted: false, replyTo: toReply(m.replyTo) };
  }
  if (view.$type === 'chat.bsky.convo.defs#deletedMessageView') {
    const m = view as ChatBskyConvoDefs.DeletedMessageView;
    return { id: m.id, sentAt: m.sentAt, senderDid: m.sender.did, text: '', deleted: true };
  }
  return undefined;
}

export function toConvo(view: ChatBskyConvoDefs.ConvoView, myDid: string): ChatConvo {
  const members = view.members.filter((m) => m.did !== myDid).map(toMember);
  const kind = view.kind as { $type?: string; name?: string; lockStatus?: string } | undefined;
  const isGroup = kind?.$type === GROUP;
  const groupName = isGroup ? kind.name?.trim() : undefined;
  const me = view.members.find((m) => m.did === myDid);
  return {
    id: view.id,
    title: groupName || members.map((m) => m.displayName).join(', '),
    members,
    lastMessage: toMessage(view.lastMessage),
    unread: view.unreadCount,
    muted: view.muted,
    accepted: view.status !== 'request',
    group: isGroup ? { owned: !!me && isOwner(me), locked: kind.lockStatus !== 'unlocked' } : undefined,
  };
}
