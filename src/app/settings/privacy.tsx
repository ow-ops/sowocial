import { useTranslation } from 'react-i18next';

import { useBskyPrivacy, useSetBskyPrivacy } from '@/api/bsky/privacy';
import { QueryState } from '@/components/query-state';
import { Row, Section, SettingsScreen, ToggleRow } from '@/components/settings';

const SUBSCRIBERS = {
  followers: 'compose.options.audiences.followers',
  mutuals: 'settings.privacy.mutuals',
  none: 'compose.options.audiences.nobody',
} as const;

export default function PrivacyScreen() {
  const { t } = useTranslation();
  const { data, isPending, error, refetch } = useBskyPrivacy();
  const update = useSetBskyPrivacy();
  return (
    <SettingsScreen title={t('settings.privacy.notificationsAndDiscovery')}>
      <Section title={t('settings.privacy.subscribers')}>
        <QueryState pending={isPending} error={error} onRetry={() => void refetch()} />
        {data &&
          (Object.keys(SUBSCRIBERS) as (keyof typeof SUBSCRIBERS)[]).map((value) => (
            <Row
              key={value}
              title={t(SUBSCRIBERS[value])}
              role="radio"
              selected={data.allowSubscriptions === value}
              onPress={() => update.mutate({ allowSubscriptions: value })}
            />
          ))}
      </Section>
      {data && (
        <Section title={t('profile.editProfile.discovery')}>
          <ToggleRow
            title={t('settings.privacy.hideFromRecommendations')}
            detail={t('settings.privacy.hideFromRecommendationsDetail')}
            value={data.hideFromRecommendations}
            onChange={(hideFromRecommendations) => update.mutate({ hideFromRecommendations })}
          />
          <ToggleRow
            title={t('settings.privacy.hideFromLoggedOut')}
            detail={t('settings.privacy.hideFromLoggedOutDetail')}
            value={data.hideFromLoggedOut}
            onChange={(hideFromLoggedOut) => update.mutate({ hideFromLoggedOut })}
          />
        </Section>
      )}
    </SettingsScreen>
  );
}
