import { useActingHref } from '@/hooks/use-open-account';

const tagPath = (name: string) => `/tag/${encodeURIComponent(name)}` as const;

export const useTagHref = () => useActingHref(tagPath);
