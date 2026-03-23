'use client';

import useSWR from 'swr';
import useSWRInfinite from 'swr/infinite';
import type { Operation } from '@mxdev/types';
import { paginatedFetcher } from '@/lib/api';
import { PAGINATION_DEFAULT_LIMIT } from '@/lib/constants';

interface PaginatedResponse<T> {
  data: T[];
  meta: { cursor?: string; total?: number };
}

interface UseOperationsOptions {
  envId?: string;
  limit?: number;
}

export function useOperations({ envId, limit = PAGINATION_DEFAULT_LIMIT }: UseOperationsOptions = {}) {
  const base = envId
    ? `/environments/${envId}/operations`
    : `/operations`;

  const getKey = (pageIndex: number, previousData: PaginatedResponse<Operation> | null) => {
    if (previousData && previousData.data.length < limit) return null;
    if (pageIndex === 0) return `${base}?limit=${limit}`;
    const cursor = previousData?.meta?.cursor;
    if (!cursor) return null;
    return `${base}?limit=${limit}&after=${cursor}`;
  };

  const { data: pages, error, isLoading, size, setSize } = useSWRInfinite<PaginatedResponse<Operation>>(
    getKey,
    paginatedFetcher,
  );

  const operations = pages ? pages.flatMap((p) => p.data) : undefined;
  const hasMore = pages
    ? (pages[pages.length - 1]?.data.length ?? 0) >= limit
    : false;

  return {
    pages,
    operations,
    isLoading,
    error,
    hasMore,
    loadMore: () => setSize(size + 1),
  };
}

export function useOperation(operationId: string | undefined) {
  const { data, error, isLoading } = useSWR<Operation>(
    operationId ? `/operations/${operationId}` : null,
  );
  return { operation: data, error, isLoading };
}
