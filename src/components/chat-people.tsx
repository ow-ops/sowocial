import { useTranslation } from 'react-i18next';

import { LengthCounter } from '@/components/length-counter';
import { TextField } from '@/components/text-field';
import { GROUP_NAME_MAX } from '@/model/chat';
import { graphemesLeft } from '@/utils/graphemes';

export function GroupNameField({ value, onChangeText, onDone }: { value: string; onChangeText: (name: string) => void; onDone?: () => void }) {
  const { t } = useTranslation();
  return (
    <>
      <TextField
        value={value}
        onChangeText={onChangeText}
        // Submitting blurs the field, so saving on blur alone sends one rename.
        onBlur={onDone}
        placeholder={t('chat.group.namePlaceholder')}
        accessibilityLabel={t('chat.group.namePlaceholder')}
        returnKeyType="done"
      />
      <LengthCounter left={graphemesLeft(value, GROUP_NAME_MAX)} max={GROUP_NAME_MAX} />
    </>
  );
}
