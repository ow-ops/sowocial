import { useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TextInput } from 'react-native';

import { useCapabilities } from '@/api/backend';
import type { StarterPackInput } from '@/api/backend/types';
import { deviceLanguage } from '@/api/compose-defaults';
import { Button } from '@/components/button';
import { LanguagePicker } from '@/components/compose-extras';
import { LengthCounter } from '@/components/length-counter';
import { Section } from '@/components/settings';
import { TextField } from '@/components/text-field';
import { Radius, Spacing } from '@/constants/theme';
import { charactersLeft, graphemesLeft } from '@/utils/graphemes';

// Saving is offered once something changed.
export function StarterPackForm({
  initial,
  submitLabel,
  loading,
  onSubmit,
}: {
  initial?: StarterPackInput;
  submitLabel: string;
  loading: boolean;
  onSubmit: (input: StarterPackInput) => void;
}) {
  const { t } = useTranslation();
  const { graphemeLimit, starterPacks } = useCapabilities();
  const { strings, limits, topic } = starterPacks;
  const descriptionRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [tag, setTag] = useState(initial?.tag ?? '');
  // A new collection starts in the device's language; one saved without a language keeps none until one is picked.
  const initialLanguage = initial ? initial.language : deviceLanguage();
  const [language, setLanguage] = useState(initialLanguage);
  const left = graphemeLimit ? graphemesLeft : charactersLeft;
  const nameLeft = left(name, limits.name);
  const descriptionLeft = left(description, limits.description);

  const input: StarterPackInput = {
    name: name.trim(),
    description: description.trim() || undefined,
    ...(topic && { tag: tag.trim().replace(/^#/, '') || undefined, language }),
  };
  const changed =
    !initial ||
    input.name !== initial.name ||
    input.description !== initial.description ||
    input.tag !== initial.tag ||
    language !== initialLanguage;
  const valid = !!input.name && nameLeft >= 0 && descriptionLeft >= 0 && changed;

  return (
    <>
      <Section title={t('profile.packs.nameSection')}>
        <TextField
          value={name}
          onChangeText={setName}
          placeholder={t('profile.packs.namePlaceholder')}
          accessibilityLabel={t('profile.packs.namePlaceholder')}
          returnKeyType="next"
          onSubmitEditing={() => descriptionRef.current?.focus()}
        />
        <LengthCounter left={nameLeft} max={limits.name} />
      </Section>
      <Section title={t('profile.packs.descriptionSection')}>
        <TextField
          ref={descriptionRef}
          value={description}
          onChangeText={setDescription}
          placeholder={t(`profile.${strings}.descriptionPlaceholder`)}
          accessibilityLabel={t(`profile.${strings}.descriptionPlaceholder`)}
          multiline
          style={styles.description}
        />
        <LengthCounter left={descriptionLeft} max={limits.description} />
      </Section>
      {topic && (
        <Section title={t('profile.collections.topicSection')}>
          <TextField
            value={tag}
            onChangeText={setTag}
            placeholder={t('profile.collections.tagPlaceholder')}
            accessibilityLabel={t('profile.collections.tagPlaceholder')}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <LanguagePicker value={language} onChange={setLanguage} noneLabel={t('profile.collections.noLanguage')} />
        </Section>
      )}
      <Button label={submitLabel} loading={loading} disabled={!valid} onPress={() => onSubmit(input)} />
    </>
  );
}

const styles = StyleSheet.create({
  description: {
    minHeight: 100,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    paddingVertical: Spacing.two,
    textAlignVertical: 'top',
  },
});
