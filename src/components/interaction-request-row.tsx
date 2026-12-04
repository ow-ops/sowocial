import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { INTERACTION_ICONS } from '@/components/interaction-icons';
import { Excerpt, InteractionRequestActions, RowAuthor, RowShell, summarize } from '@/components/notification-rows';
import type { InteractionRequest } from '@/model/post';

export function InteractionRequestRow({ request }: { request: InteractionRequest }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { author } = request;
  // A reply is what gets approved, so it is shown instead of the post it answers.
  const post = request.reply ?? request.post;
  const action = t(`notifications.pending.${request.interaction}`);
  const path = `/post/${post.id}` as const;

  return (
    <RowShell
      summary={summarize(t, { text: t('notifications.row.sentence', { who: author.displayName, action }), unread: false, status: post, createdAt: request.createdAt })}
      hint={t('notifications.row.opensPost')}
      onPress={() => router.push(path)}
      href={path}
      icon={INTERACTION_ICONS[request.interaction]}>
      <RowAuthor author={author} action={action} />
      {/* Keyed, so a recycled row does not keep another request's answer in flight. */}
      <InteractionRequestActions key={request.id} request={request} />
      <Excerpt status={post} />
    </RowShell>
  );
}
