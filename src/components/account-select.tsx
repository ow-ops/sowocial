import { accountKey } from '@/auth/session';
import type { Session } from '@/auth/types';
import { Select } from '@/components/select';
import { sessionHandle } from '@/components/source-badge';

export function AccountSelect({ label, current, choices, onSelect }: { label: string; current: Session; choices: Session[]; onSelect: (session: Session) => void }) {
  const currentKey = accountKey(current);
  return (
    <Select
      label={label}
      value={currentKey}
      options={choices.map((s) => ({ value: accountKey(s), label: sessionHandle(s) }))}
      icon="person.crop.circle"
      onChange={(key) => {
        const target = choices.find((s) => accountKey(s) === key);
        if (target && key !== currentKey) onSelect(target);
      }}
    />
  );
}
