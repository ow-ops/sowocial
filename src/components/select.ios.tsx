import { Host, Picker, Text } from '@expo/ui/swift-ui';
import { pickerStyle, tag, tint } from '@expo/ui/swift-ui/modifiers';

import type { SelectProps } from '@/components/select';
import { useTheme } from '@/hooks/use-theme';

export function Select<T extends string>({ label, value, options, onChange }: SelectProps<T>) {
  const theme = useTheme();
  return (
    <Host matchContents>
      <Picker
        label={label}
        selection={value}
        onSelectionChange={(next: string) => onChange(next as T)}
        modifiers={[pickerStyle('menu'), tint(theme.primary)]}>
        {options.map((o) => (
          <Text key={o.value} modifiers={[tag(o.value)]}>
            {o.label}
          </Text>
        ))}
      </Picker>
    </Host>
  );
}
