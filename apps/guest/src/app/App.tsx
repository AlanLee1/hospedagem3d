import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { GuestApi } from '@resort3d/api-client';
import { config } from '../config';
import { ResortPage } from '../features/resort/ResortPage';
import { createApi } from './api';
import { AnnouncerProvider } from './announcer';
import { navigate, useLocationState } from './location';

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false, staleTime: 60_000 } },
  });
}

export function App({ api, queryClient }: { api?: GuestApi; queryClient?: QueryClient }) {
  const [client] = useState(() => queryClient ?? createQueryClient());
  const [guestApi] = useState(() => api ?? createApi());
  const { slug } = useLocationState();

  useEffect(() => {
    // "/" has no resort: the demo opens the fictional resort.
    if (!slug) navigate(`${config.basePath}${config.defaultSlug}${location.search}`, { replace: true });
  }, [slug]);

  return (
    <QueryClientProvider client={client}>
      <AnnouncerProvider>{slug ? <ResortPage key={slug} slug={slug} api={guestApi} /> : null}</AnnouncerProvider>
    </QueryClientProvider>
  );
}
