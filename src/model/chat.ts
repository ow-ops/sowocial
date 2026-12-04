import { countGraphemes } from 'unicode-segmenter/grapheme';

// chat.bsky.group.createGroup and editGroup allow up to 50 graphemes.
export const GROUP_NAME_MAX = 50;

export const groupNameValid = (name: string) => !!name.trim() && countGraphemes(name.trim()) <= GROUP_NAME_MAX;

export type ChatMember = {
  did: string;
  handle: string;
  name: string;
  avatar?: string;
  chatDisabled: boolean;
  owner: boolean;
};

export type ChatMessage = {
  id: string;
  sentAt: string;
  senderDid: string;
  text: string;
  deleted: boolean;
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
