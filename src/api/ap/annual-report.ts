import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAccountScope } from '@/auth/session';
import { toPost } from '@/model/adapters/ap';

import { getApSession, getMasto, type Masto } from '../clients';
import { keys } from '../keys';
import { requestJson } from './request';
import { useInstance, useServerFeature } from './server';
import { wrapstodonYear } from './server-detect';

// Mastodon asks clients to check again every 2 seconds while a report is generated.
const GENERATING_POLL_MS = 2000;

// Schema 2, which Mastodon 4.6 generates: one time series entry for the whole year, at most one hashtag, and the
// most boosted post.
type ReportData = {
  archetype: string;
  timeSeries?: { statuses: number; followers: number }[];
  topHashtags?: { name: string; count: number }[];
  topStatuses?: { byReblogs?: string | null };
};

// masto does not export the type of the reports it fetches.
type WrappedAnnualReports = Awaited<ReturnType<ReturnType<Masto['v1']['annualReports']['$select']>['fetch']>>;

const ARCHETYPES = ['lurker', 'booster', 'pollster', 'replier', 'oracle'] as const;

export function toAnnualReport({ annualReports, statuses }: WrappedAnnualReports) {
  const report = annualReports[0];
  if (!report) return null;
  const data = report.data as unknown as ReportData;
  const top = data.topStatuses?.byReblogs;
  const status = top ? statuses.find((s) => s.id === top) : undefined;
  return {
    archetype: ARCHETYPES.find((a) => a === data.archetype),
    posts: data.timeSeries?.reduce((sum, month) => sum + month.statuses, 0) ?? 0,
    followers: data.timeSeries?.reduce((sum, month) => sum + month.followers, 0) ?? 0,
    hashtag: data.topHashtags?.[0],
    post: status && toPost(status),
    shareUrl: report.shareUrl ?? undefined,
  };
}

export function useWrapstodonYear() {
  const instance = useInstance().data;
  const annualReports = useServerFeature('annualReports');
  return annualReports && instance ? wrapstodonYear(instance) : undefined;
}

const select = (account: string, year: number) => getMasto(account).v1.annualReports.$select(String(year));

export function useAnnualReportState(year: number) {
  const account = useAccountScope();
  return useQuery({
    queryKey: keys.annualReport(account, year, 'state'),
    queryFn: async () => (await select(account, year).state.fetch()).state,
    refetchInterval: (query) => (query.state.data === 'generating' ? GENERATING_POLL_MS : false),
  });
}

export function useAnnualReport(year: number, enabled: boolean) {
  const account = useAccountScope();
  return useQuery({
    queryKey: keys.annualReport(account, year, 'report'),
    queryFn: async () => toAnnualReport(await select(account, year).fetch()),
    enabled,
  });
}

export function useGenerateAnnualReport(year: number) {
  const account = useAccountScope();
  const queryClient = useQueryClient();
  return useMutation({
    // masto reads a body from the reply, and the 202 that starts a report has none.
    mutationFn: () => {
      const { instance, token } = getApSession(account);
      return requestJson<void>(`${instance}/api/v1/annual_reports/${year}/generate`, { method: 'POST', token });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.annualReport(account, year, 'state') }),
  });
}
