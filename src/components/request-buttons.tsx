import { useTranslation } from 'react-i18next';

import { Button } from '@/components/button';
import { tapHaptic } from '@/utils/haptics';

type Answer = { isPending: boolean; variables?: boolean; mutate: (accept: boolean) => void };

// Accept and reject for a pending request; the caller lays them out.
export function RequestButtons({ answer, labels }: { answer: Answer; labels?: { accept: string; reject: string } }) {
  const { t } = useTranslation();
  const respond = (accept: boolean) => {
    tapHaptic();
    answer.mutate(accept);
  };
  return (
    <>
      <Button
        label={t('common.request.accept')}
        accessibilityLabel={labels?.accept}
        size="small"
        loading={answer.isPending && answer.variables}
        disabled={answer.isPending}
        onPress={() => respond(true)}
      />
      <Button
        label={t('common.request.reject')}
        accessibilityLabel={labels?.reject}
        variant="outline"
        size="small"
        loading={answer.isPending && !answer.variables}
        disabled={answer.isPending}
        onPress={() => respond(false)}
      />
    </>
  );
}
