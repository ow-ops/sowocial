import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Switch } from 'react-native';

import type { DefaultPolicies } from '@/api/ap/gts';
import { useDefaultPolicies, useUpdateDefaultPolicies } from '@/api/ap/interaction-policies';
import { GTS_INTERACTION_CONTROLS } from '@/api/backend/capabilities';
import { AUDIENCE_FIELDS, audiencesFor, fromInteractionPolicy, shownAudience, toInteractionPolicy, type PostInteractions } from '@/api/backend/draft';
import { QueryState } from '@/components/query-state';
import { ServerFeatureGate } from '@/components/server-feature-gate';
import { Row, Section, SettingsScreen } from '@/components/settings';
import { SegmentedControl } from '@/components/segmented-control';
import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { INTERACTIONS, POLICY_KEYS, type Interaction } from '@/model/post';

// GoToSocial's own settings leave direct posts to their mentions.
const EDITED_VISIBILITIES = ['public', 'unlisted', 'private'] as const;

type EditedVisibility = (typeof EDITED_VISIBILITIES)[number];

export default function InteractionsScreen() {
  const { t } = useTranslation();
  return (
    <ServerFeatureGate title={t('settings.interactions.title')} feature="interactionPolicies">
      <PolicySettings />
    </ServerFeatureGate>
  );
}

function PolicySettings() {
  const { t } = useTranslation();
  const { data: policies, isLoading, error, refetch } = useDefaultPolicies();
  const [visibility, setVisibility] = useState<EditedVisibility>('public');

  return (
    <SettingsScreen title={t('settings.interactions.title')}>
      <Section title={t('settings.interactions.newPosts')}>
        <ThemedText type="meta">{t('settings.interactions.hint')}</ThemedText>
        <SegmentedControl
          label={t('settings.interactions.newPosts')}
          options={EDITED_VISIBILITIES.map((value) => ({ value, label: t(`compose.options.visibilities.${value}`) }))}
          value={visibility}
          onChange={setVisibility}
        />
        <QueryState pending={isLoading} error={error} onRetry={() => void refetch()} />
      </Section>

      {policies && <PolicySections policies={policies} visibility={visibility} />}
    </SettingsScreen>
  );
}

function PolicySections({ policies, visibility }: { policies: DefaultPolicies; visibility: EditedVisibility }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const update = useUpdateDefaultPolicies();
  // The row being saved shows it; every row waits, since each save sends all the rules.
  const [saving, setSaving] = useState<string>();
  const busy = update.isPending;
  const interactions = fromInteractionPolicy(policies[visibility], visibility);
  const approval = interactions.approval ?? [];
  // Only the changed rule is replaced; the rest go back as the server gave them, which may say more than this screen.
  const change = (row: string, key: Interaction, next: Partial<PostInteractions>) => {
    const rule = POLICY_KEYS[key];
    const changed = toInteractionPolicy({ ...interactions, ...next }, visibility)!;
    setSaving(row);
    update.mutate({ ...policies, [visibility]: { ...policies[visibility], [rule]: changed[rule] } }, { onSettled: () => setSaving(undefined) });
  };
  const spinner = <ActivityIndicator color={theme.muted} accessibilityLabel={t('common.saving')} />;

  return INTERACTIONS.map((key) => {
    const audiences = audiencesFor(GTS_INTERACTION_CONTROLS, key, visibility);
    if (!audiences.length) return null;
    const current = shownAudience(interactions[AUDIENCE_FIELDS[key]] ?? 'everyone', visibility);
    const asking = approval.includes(key);
    const approvalRow = `${visibility}:${key}:approval`;
    const toggleApproval = (on: boolean) => change(approvalRow, key, { approval: on ? [...approval, key] : approval.filter((i) => i !== key) });
    return (
      <Section key={key} title={t(`settings.interactions.${key}`)}>
        {audiences.map((audience) => {
          const row = `${visibility}:${key}:${audience}`;
          return (
            <Row
              key={audience}
              title={t(`compose.options.audiences.${audience}`)}
              role="radio"
              selected={current === audience}
              onPress={busy ? undefined : () => change(row, key, { [AUDIENCE_FIELDS[key]]: audience })}
              trailing={saving === row ? spinner : undefined}
            />
          );
        })}
        {current !== shownAudience('everyone', visibility) && (
          // ToggleRow, with the switch held while a save runs.
          <Row
            title={t('compose.options.othersWithApproval')}
            role="switch"
            selected={asking}
            onPress={busy ? undefined : () => toggleApproval(!asking)}
            trailing={
              saving === approvalRow ? (
                spinner
              ) : (
                <Switch value={asking} disabled={busy} onValueChange={toggleApproval} trackColor={{ true: theme.primary }} accessibilityLabel={t('compose.options.othersWithApproval')} />
              )
            }
          />
        )}
      </Section>
    );
  });
}
