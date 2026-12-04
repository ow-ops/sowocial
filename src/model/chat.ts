import type { Author } from '@/model/post';
import { graphemesLeft } from '@/utils/graphemes';

// chat.bsky.group.createGroup and editGroup allow up to 50 graphemes.
export const GROUP_NAME_MAX = 50;

export const groupNameValid = (name: string) => !!name.trim() && graphemesLeft(name, GROUP_NAME_MAX) >= 0;

export type ChatMember = Pick<Author, 'id' | 'handle' | 'displayName' | 'avatar'> & {
  chatDisabled: boolean;
  owner: boolean;
};

// The message a reply points to. `unavailable` covers one sent before you joined the group.
export type ChatReply =
  | { kind: 'message'; id: string; senderDid: string; text: string }
  | { kind: 'deleted'; id: string }
  | { kind: 'unavailable' };

export type ChatMessage = {
  id: string;
  sentAt: string;
  senderDid: string;
  text: string;
  deleted: boolean;
  replyTo?: ChatReply;
};

export type ChatConvo = {
  id: string;
  title: string;
  members: ChatMember[];
  lastMessage?: ChatMessage;
  unread: number;
  muted: boolean;
  accepted: boolean;
  // Only the owner may rename, add or remove; the owner can leave only once the group is locked.
  group?: { owned: boolean; locked: boolean };
};
