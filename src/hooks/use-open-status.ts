import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';

import { keys } from '@/api/keys';
import { accountKey, useActingKey, useSession } from '@/auth/session';
import { useOpenInDetail } from '@/hooks/use-open-in-detail';
import type { Post } from '@/model/post';

type StatusPath = `/post/${string}` | `/media/${string}`;

export function useStatusHref() {
  const acting = useActingKey();
  const { session } = useSession();
  const active = session ? accountKey(session) : null;
  return (status: Post, href: StatusPath = `/post/${status.id}`): StatusPath => {
    const owner = status.accountKey ?? acting;
    if (!owner || owner === active) return href;
    return `${href}${href.includes('?') ? '&' : '?'}account=${encodeURIComponent(owner)}` as StatusPath;
  };
}

export function useOpenStatus() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const openInDetail = useOpenInDetail();
  const acting = useActingKey();
  const { session } = useSession();
  const active = session ? accountKey(session) : null;
  const statusHref = useStatusHref();
  // Seeding the cache lets the thread and media viewer render without a fetch.
  return (status: Post, href: StatusPath) => {
    const owner = status.accountKey ?? acting;
    const cachedAs = owner ?? active;
    // The thread is not the feed the post came from, so feed feedback stays behind.
    if (cachedAs) queryClient.setQueryData(keys.status(cachedAs, status.id), { ...status, feedItem: undefined });
    if (owner && owner !== active) router.push(statusHref(status, href));
    else if (openInDetail && href.startsWith('/post/')) openInDetail(status.id);
    else router.push(href);
  };
}
