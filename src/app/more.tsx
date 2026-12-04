import { useTranslation } from 'react-i18next';

import { useCapabilities } from '@/api/backend';
import { useHomeSources } from '@/api/home-sources';
import { useWrapstodonYear } from '@/api/ap/annual-report';
import { useInteractionRequestCount } from '@/api/ap/interaction-requests';
import { useFollowRequestCount } from '@/api/ap/profile-extras';
import { useServerFeature } from '@/api/ap/server';
import { useTrendsAvailable } from '@/api/ap/trends';
import { Row, Section, SettingsScreen } from '@/components/settings';

export default function More() {
  return useCapabilities().feeds ? <BlueskyMore /> : <FediverseMore />;
}

function BlueskyMore() {
  const { t } = useTranslation();
  const { trendingTopics, activitySubscriptions, moderationInbox } = useCapabilities();
  const { accounts } = useHomeSources();
  return (
    <SettingsScreen title={t('common.nav.more')}>
      <Section title={t('timeline.more.timelines')}>
        <Row title={t('timeline.feeds.title')} chevron href="/feeds" />
        {trendingTopics && <Row title={t('common.nav.trending')} chevron href="/trending" />}
      </Section>
      <Section title={t('timeline.search.saved')}>
        <Row
          title={t('timeline.search.bookmarks')}
          chevron
          href="/saved/bookmarks"
        />
      </Section>
      <Section title={t('timeline.more.organise')}>
        <Row title={t('timeline.search.lists')} chevron href="/lists" />
        <Row title={t('common.nav.drafts')} chevron href="/drafts" />
        {activitySubscriptions && <Row title={t('profile.followOptions.notifiedTitle')} chevron href="/notified-accounts" />}
        {accounts && <Row title={t('timeline.more.findFollows')} chevron href="/find-follows" />}
      </Section>
      <Section title={t('timeline.more.safety')}>
        <Row title={t('settings.mutedWords.title')} chevron href="/settings/muted-words" />
        {moderationInbox && <Row title={t('moderation.inbox.title')} chevron href="/moderation-inbox" />}
      </Section>
    </SettingsScreen>
  );
}

function FediverseMore() {
  const { t } = useTranslation();
  const trends = useTrendsAvailable().data;
  const requests = useFollowRequestCount();
  const interactionPolicies = useServerFeature('interactionPolicies');
  const interactionRequests = useInteractionRequestCount();
  const sentRequests = useServerFeature('sentFollowRequests');
  const directory = useServerFeature('directory');
  const wrapstodon = useWrapstodonYear();
  const { accounts } = useHomeSources();
  return (
    <SettingsScreen title={t('common.nav.more')}>
      <Section title={t('timeline.more.timelines')}>
        <Row title={t('common.nav.federated')} chevron href="/federated" />
        {trends === true && <Row title={t('common.nav.trending')} chevron href="/trending" />}
        {trends === false && <Row title={t('common.nav.trending')} detail={t('common.unavailable')} />}
        {directory && <Row title={t('timeline.directory.title')} chevron href="/directory" />}
        {wrapstodon && <Row title={t('timeline.wrapstodon.title', { year: wrapstodon })} chevron href="/wrapstodon" />}
      </Section>
      <Section title={t('timeline.search.saved')}>
        <Row
          title={t('timeline.search.bookmarks')}
          chevron
          href="/saved/bookmarks"
        />
        <Row
          title={t('timeline.search.favourites')}
          chevron
          href="/saved/favourites"
        />
      </Section>
      <Section title={t('timeline.more.organise')}>
        <Row title={t('timeline.search.lists')} chevron href="/lists" />
        <Row title={t('timeline.search.followedHashtags')} chevron href="/followed-tags" />
        <Row title={t('common.nav.scheduled')} chevron href="/scheduled" />
        <Row title={t('common.nav.drafts')} chevron href="/drafts" />
        <Row
          title={t('profile.followRequests.title')}
          detail={requests ? t('profile.followRequests.pending', { count: requests }) : undefined}
          chevron
          href="/follow-requests"
        />
        {sentRequests && <Row title={t('profile.followRequests.sentTitle')} chevron href="/follow-requests-sent" />}
        {interactionPolicies && (
          <Row
            title={t('notifications.pending.title')}
            detail={
              interactionRequests?.count
                ? t(interactionRequests.more ? 'notifications.pending.countMore' : 'profile.followRequests.pending', { count: interactionRequests.count })
                : undefined
            }
            chevron
            href="/interaction-requests"
          />
        )}
        {accounts && <Row title={t('timeline.more.findFollows')} chevron href="/find-follows" />}
      </Section>
      <Section title={t('timeline.more.safety')}>
        <Row title={t('settings.content.filters')} chevron href="/settings/filters" />
        <Row title={t('settings.privacy.muted')} chevron href="/settings/muted" />
        <Row title={t('settings.privacy.blocked')} chevron href="/settings/blocked" />
        <Row title={t('settings.privacy.blockedServers')} chevron href="/settings/blocked-domains" />
      </Section>
    </SettingsScreen>
  );
}
