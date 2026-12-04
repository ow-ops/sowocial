import { BottomSheetScrollView } from '@expo/ui/community/bottom-sheet';
import type { TFunction } from 'i18next';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Switch, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCapabilities } from '@/api/backend';
import { AUDIENCE_FIELDS, audiencesFor, interactionChanged, interactionSetting, type Audience } from '@/api/backend/draft';
import { deviceLanguage } from '@/api/compose-defaults';
import { useInteractionControls } from '@/api/statuses';
import { Button } from '@/components/button';
import { useCompose, type ComposeState } from '@/components/compose-state';
import { DateTimeField } from '@/components/date-time-field';
import { Row, ToggleRow } from '@/components/settings';
import { Sheet } from '@/components/sheet';
import { Spacing } from '@/constants/theme';
import { intlLocale } from '@/i18n';
import { useTheme } from '@/hooks/use-theme';
import { INTERACTIONS, type Interaction } from '@/model/post';

export const LANGUAGES = [
  'en', 'fr', 'de', 'es', 'it', 'pt', 'nl', 'sv', 'da', 'nb', 'fi', 'pl', 'cs', 'ru', 'uk',
  'tr', 'el', 'he', 'ar', 'fa', 'hi', 'bn', 'id', 'vi', 'th', 'zh', 'ja', 'ko', 'eo', 'ca',
];

const DEFAULT_LEAD_MS = 60 * 60 * 1000;

// Drag handle plus bottom padding.
const SHEET_CHROME = 24 + Spacing.five;

const displayNames = typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames(intlLocale(), { type: 'language' }) : null;
export const languageName = (code: string) => displayNames?.of(code) ?? code;

type Settings = Pick<ComposeState, 'localOnly' | 'markdown' | 'language' | 'scheduledAt'>;

export function changedSettings(state: Settings, t: TFunction) {
  const parts: string[] = [];
  if (state.localOnly) parts.push(t('compose.extras.localOnly'));
  if (state.markdown) parts.push(t('compose.extras.markdown'));
  if (state.language !== deviceLanguage()) parts.push(languageName(state.language));
  if (state.scheduledAt) {
    const date = state.scheduledAt.toLocaleString(intlLocale(), { dateStyle: 'medium', timeStyle: 'short' });
    parts.push(t('compose.extras.scheduledAt', { date }));
  }
  return parts;
}

const INTERACTION_LABELS = {
  reply: 'compose.options.whoCanReplyValue',
  reblog: 'compose.options.whoCanBoostValue',
  favourite: 'compose.options.whoCanFavouriteValue',
} as const satisfies Record<Interaction, string>;

// Who can reply, boost or favourite a new post, for the interactions its account can limit.
export function useInteractionChoices(isReply: boolean) {
  const { t } = useTranslation();
  const { editing, visibility, interactions, interactionDefaults, setInteractions } = useCompose();
  const gates = useInteractionControls();
  if (!gates || editing) return [];
  const approval = interactions.approval ?? [];
  return INTERACTIONS.flatMap((key) => {
    const audiences = key === 'reply' && isReply && gates.rootOnly ? [] : audiencesFor(gates, key, visibility);
    if (!audiences.length) return [];
    const { audience, open, asking } = interactionSetting(interactions, key, visibility);
    const value = t(`compose.options.audiences.${audience}`);
    return [
      {
        key,
        audiences,
        audience,
        asking,
        canAsk: gates.approval && !open,
        changed: interactionChanged(interactions, interactionDefaults, key, visibility),
        label: t(INTERACTION_LABELS[key], { value: asking ? t('compose.options.withApproval', { value }) : value }),
        shortLabel: asking ? t('compose.options.withApprovalShort', { value }) : value,
        choose: (a: Audience) => setInteractions({ [AUDIENCE_FIELDS[key]]: a }),
        toggleApproval: () => setInteractions({ approval: asking ? approval.filter((i) => i !== key) : [...approval, key] }),
      },
    ];
  });
}

type InteractionChoice = ReturnType<typeof useInteractionChoices>[number];

function InteractionPicker({ choice }: { choice: InteractionChoice }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Row title={choice.label} chevron selected={open} onPress={() => setOpen((v) => !v)} />
      {open && (
        <View style={styles.wrap} accessibilityRole="radiogroup">
          {choice.audiences.map((audience) => (
            <Button
              key={audience}
              label={t(`compose.options.audiences.${audience}`)}
              size="small"
              variant="outline"
              role="radio"
              selected={choice.audience === audience}
              onPress={() => choice.choose(audience)}
            />
          ))}
        </View>
      )}
      {open && choice.canAsk && (
        <ToggleRow title={t('compose.options.othersWithApproval')} value={choice.asking} onChange={choice.toggleApproval} />
      )}
    </>
  );
}

// With `noneLabel`, no language is a choice too.
export function LanguagePicker(
  props:
    | { value: string; onChange: (code: string) => void }
    | { value: string | undefined; onChange: (code: string | undefined) => void; noneLabel: string },
) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { value } = props;
  const noneLabel = 'noneLabel' in props ? props.noneLabel : undefined;
  const languages = useMemo(() => (!value || LANGUAGES.includes(value) ? LANGUAGES : [value, ...LANGUAGES]), [value]);
  const choose = (pick: () => void) => () => {
    pick();
    setOpen(false);
  };
  return (
    <>
      <Row
        title={t('compose.extras.language', { name: value ? languageName(value) : noneLabel })}
        chevron
        selected={open}
        onPress={() => setOpen((v) => !v)}
      />
      {open && (
        <ScrollView nestedScrollEnabled style={styles.languages}>
          <View style={styles.wrap} accessibilityRole="radiogroup">
            {'noneLabel' in props && (
              <Button
                label={props.noneLabel}
                size="small"
                variant="outline"
                role="radio"
                selected={!value}
                onPress={choose(() => props.onChange(undefined))}
              />
            )}
            {languages.map((code) => (
              <Button
                key={code}
                label={languageName(code)}
                size="small"
                variant="outline"
                role="radio"
                selected={value === code}
                onPress={choose(() => props.onChange(code))}
              />
            ))}
          </View>
        </ScrollView>
      )}
    </>
  );
}

export function ComposeMoreSheet({ open, onClose, isReply }: { open: boolean; onClose: () => void; isReply: boolean }) {
  const { t } = useTranslation();
  const state = useCompose();
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const capabilities = useCapabilities();
  const interactionChoices = useInteractionChoices(isReply);
  const quotes = useInteractionControls()?.quotes && !state.editing;

  const goTo = (path: '/drafts' | '/scheduled') => {
    onClose();
    router.push(path);
  };

  return (
    <Sheet open={open} onClose={onClose}>
      <BottomSheetScrollView
        style={{ maxHeight: windowHeight - insets.top - SHEET_CHROME }}
        contentContainerStyle={styles.body}
        nestedScrollEnabled>
        <LanguagePicker value={state.language} onChange={state.setLanguage} />

        {interactionChoices.map((choice) => (
          <InteractionPicker key={choice.key} choice={choice} />
        ))}

        {quotes && (
          <ToggleRow
            title={t('compose.options.allowQuotes')}
            value={state.interactions.quotes}
            onChange={(on) => state.setInteractions({ quotes: on })}
          />
        )}

        {capabilities.visibility && (
          <>
            <Row
              title={t('compose.extras.localOnly')}
              role="switch"
              selected={state.localOnly}
              onPress={() => state.setLocalOnly(!state.localOnly)}
              trailing={
                <Switch
                  value={state.localOnly}
                  onValueChange={state.setLocalOnly}
                  trackColor={{ true: theme.primary }}
                  accessibilityLabel={t('compose.extras.localOnly')}
                />
              }
            />
            <Row
              title={t('compose.extras.markdown')}
              role="switch"
              selected={state.markdown}
              onPress={() => state.setMarkdown(!state.markdown)}
              trailing={
                <Switch
                  value={state.markdown}
                  onValueChange={state.setMarkdown}
                  trackColor={{ true: theme.primary }}
                  accessibilityLabel={t('compose.extras.markdown')}
                />
              }
            />
          </>
        )}

        {capabilities.scheduled && (
          <>
            <Row
              title={t('compose.extras.schedule')}
              role="switch"
              selected={!!state.scheduledAt}
              onPress={() => state.setScheduledAt(state.scheduledAt ? null : new Date(Date.now() + DEFAULT_LEAD_MS))}
              trailing={
                <Switch
                  value={!!state.scheduledAt}
                  onValueChange={(on) => state.setScheduledAt(on ? new Date(Date.now() + DEFAULT_LEAD_MS) : null)}
                  trackColor={{ true: theme.primary }}
                  accessibilityLabel={t('compose.extras.schedule')}
                />
              }
            />
            {state.scheduledAt && <DateTimeField value={state.scheduledAt} onChange={state.setScheduledAt} />}
            <Row title={t('compose.extras.scheduledPosts')} chevron onPress={() => goTo('/scheduled')} />
          </>
        )}

        <Row title={t('compose.drafts.link')} chevron onPress={() => goTo('/drafts')} />
      </BottomSheetScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: Spacing.two,
    paddingTop: Spacing.two,
  },
  languages: {
    maxHeight: 176,
  },
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
