'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { OperationStatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatRelativeTime } from '@/lib/format';
import { useOperations } from '@/hooks/useOperations';

interface OperationHistoryProps {
  envId: string;
}

export function OperationHistory({ envId }: OperationHistoryProps) {
  const { operations, isLoading, hasMore, loadMore } = useOperations({ envId });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Operations</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? (
          <div className="p-4 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : !operations || operations.length === 0 ? (
          <EmptyState
            title="No operations"
            description="Operations will appear here after deploying resources."
            className="py-10"
          />
        ) : (
          <>
            <div className="divide-y divide-gray-800/50">
              {operations.map((op) => (
                <Link
                  key={op.id}
                  href={`/operations/${op.id}`}
                  className="flex items-center gap-3 px-4 py-2.5 hover:bg-gray-800/50 transition-colors group"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-xs font-medium text-gray-200 capitalize">{op.type}</span>
                      <OperationStatusBadge status={op.status} />
                    </div>
                    {op.planSummary && (
                      <p className="text-[11px] text-gray-500">
                        +{op.planSummary.toAdd} -{op.planSummary.toDestroy} ~{op.planSummary.toChange}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className="text-[11px] text-gray-600">
                      {op.startedAt ? formatRelativeTime(new Date(op.startedAt)) : '—'}
                    </span>
                    <ArrowRight className="w-3 h-3 text-gray-700 group-hover:text-gray-500 transition-colors" />
                  </div>
                </Link>
              ))}
            </div>
            {hasMore && (
              <div className="p-3 border-t border-gray-800">
                <Button variant="ghost" size="sm" onClick={loadMore} className="w-full">
                  Load more
                </Button>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
