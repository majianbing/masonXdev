'use client';

import useSWR from 'swr';
import type { CloudResource } from '@mxdev/types';

export function useResources(envId: string | undefined) {
  const { data, error, isLoading, mutate } = useSWR<CloudResource[]>(
    envId ? `/environments/${envId}/resources` : null,
  );
  return { resources: data, error, isLoading, mutate };
}
