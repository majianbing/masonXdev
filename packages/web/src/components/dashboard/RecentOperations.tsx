'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { OperationStatusBadge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatRelativeTime } from '@/lib/format';
import { useOperations } from '@/hooks/useOperations';
import type { Operation } from '@mxdev/types';

function OperationRow({ op }: { op: Operation }) {
  return (
    <Link
      href={`/operations/${op.id}`}
      className="flex items-center gap-3 px-4 py-2.5 hover:bg-gray-800/50 transition-colors group"
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <span className="text-xs font-medium text-gray-200 capitalize">{op.type}</span>
          <OperationStatusBadge status={op.status} />
        </div>
        <p className="text-[11px] text-gray-500 truncate font-mono">
          {op.id.slice(0, 8)}
        </p>
      </div>
      <div className="flex items-center gap-2 flex-shrink-0">
        <span className="text-[11px] text-gray-600">
          {op.startedAt ? formatRelativeTime(new Date(op.startedAt)) : '—'}
        </span>
        <ArrowRight className="w-3 h-3 text-gray-700 group-hover:text-gray-500 transition-colors" />
      </div>
    </Link>
  );
}

export function RecentOperations() {
  const { operations, isLoading } = useOperations({ limit: 8 });
  const ops = operations ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Recent Operations</CardTitle>
        <Link
          href="/operations"
          className="text-xs text-brand-400 hover:text-brand-300 transition-colors"
        >
          View all
        </Link>
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? (
          <div className="p-4 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : ops.length === 0 ? (
          <EmptyState
            title="No operations yet"
            description="Operations will appear here once you deploy resources."
            className="py-10"
          />
        ) : (
          <div className="divide-y divide-gray-800/50">
            {ops.slice(0, 8).map((op) => (
              <OperationRow key={op.id} op={op} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
