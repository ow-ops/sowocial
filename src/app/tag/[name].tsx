import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useSetTagFollowing, useTag } from '@/api/ap/tags';
import { ActingAccount } from '@/auth/session';
import { Button } from '@/components/button';
import { TagPosts } from '@/components/tag-posts';
import { tapHaptic } from '@/utils/haptics';
import { tagLabel } from '@/utils/text';
import { showError } from '@/utils/toast';

export default function TagScreen() {
  const { name, account } = useLocalSearchParams<{ name: string; account?: string }>();
  return (
    <ActingAccount account={account}>
      <TagTimeline name={name} />
    </ActingAccount>
  );
}

function TagTimeline({ name }: { name: string }) {
  const { t } = useTranslation();
  const { data: tag } = useTag(name);
  const setFollowing = useSetTagFollowing();
  return (
    <>
      <Stack.Screen
        options={{
          title: tagLabel(name),
          headerRight: tag
            ? () => (
                <Button
                  label={tag.following ? t('timeline.tag.following') : t('timeline.tag.follow')}
                  accessibilityLabel={t(tag.following ? 'timeline.tag.unfollowLabel' : 'timeline.tag.followLabel', { name })}
                  variant="outline"
                  size="small"
                  role="togglebutton"
                  selected={!!tag.following}
                  onPress={() => {
                    tapHaptic();
                    setFollowing.mutate(
                      { name, follow: !tag.following },
                      { onError: (e) => showError(t(tag.following ? 'timeline.tag.unfollowError' : 'timeline.tag.followError'), e.message) },
                    );
                  }}
                />
              )
            : undefined,
        }}
      />
      <TagPosts name={name} />
    </>
  );
}
