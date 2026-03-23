'use client';

import { useState, useEffect } from 'react';
import useSWR from 'swr';
import type { User } from '@mxdev/types';

export function useCurrentUser() {
  // Don't attempt /me if there's no token — avoids 401 → redirect loop on /login.
  const [hasToken, setHasToken] = useState<boolean | null>(null);

  useEffect(() => {
    setHasToken(!!localStorage.getItem('mxdev_token'));
  }, []);

  const { data, error, isLoading } = useSWR<User>(
    hasToken ? '/me' : null,
    { revalidateOnFocus: false, shouldRetryOnError: false },
  );

  // While we're checking localStorage, treat as loading.
  if (hasToken === null) {
    return { user: undefined, isLoading: true, isAuthenticated: false };
  }

  return {
    user: data,
    isLoading: hasToken ? isLoading : false,
    isAuthenticated: !!data && !error,
  };
}
