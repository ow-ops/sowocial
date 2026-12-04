import { useQuery } from '@tanstack/react-query';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { Platform } from 'react-native';

import { keys } from '@/api/keys';
import { completeRedirectSignIn } from '@/auth/oauth';
import { handOverSignUp } from '@/auth/sign-up';
import { OAuthCallback } from '@/components/oauth-callback';

export default function OAuthRoute() {
  // Native sign-in already got the code from the auth session; an Android redirect link
  // that starts the app lands here.
  if (Platform.OS !== 'web') return <Redirect href="/" />;
  return <FediverseCallback />;
}

function FediverseCallback() {
  const { code = '', state = '', error } = useLocalSearchParams<{
    code?: string;
    state?: string;
    error?: string;
  }>();

  // useQuery dedupes, so the single-use code is exchanged once even under StrictMode.
  const result = useQuery({
    queryKey: keys.oauthCallback(code, state),
    queryFn: async () => {
      const completed = await completeRedirectSignIn(code, state);
      if ('outcome' in completed) handOverSignUp(completed);
      return completed;
    },
    enabled: !!code,
    retry: false,
    staleTime: Infinity,
  });

  if (result.data && 'outcome' in result.data) {
    return <Redirect href={{ pathname: '/sign-up', params: { server: result.data.account.instance } }} />;
  }

  return (
    <OAuthCallback
      data={result.data}
      error={error ?? (result.isError ? result.error.message : undefined)}
      idle={!code && !error}
    />
  );
}
