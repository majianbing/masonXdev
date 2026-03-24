'use client';

import useSWR from 'swr';
import type { Environment } from '@mxdev/types';

export function useEnvironment(envId: string | undefined) {
  const { data, error, isLoading } = useSWR<Environment>(
    envId ? `/environments/${envId}` : null,
  );
  return { environment: data, error, isLoading };
}

export function useEnvironments(teamId: string | undefined) {
  const { data, error, isLoading, mutate } = useSWR<Environment[]>(
    teamId ? `/teams/${teamId}/environments` : null,
  );
  return { environments: data, error, isLoading, mutate };
}
