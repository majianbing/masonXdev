'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { OperationStatusBadge } from '@/components/ui/Badge';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { LiveLogStream } from '@/components/operation/LiveLogStream';
import { PlanDiff } from '@/components/operation/PlanDiff';
import { CostEstimatePanel } from '@/components/operation/CostEstimatePanel';
import { ApprovalPanel } from '@/components/operation/ApprovalPanel';
import { useOperation } from '@/hooks/useOperation';
import { formatDate, formatDuration } from '@/lib/format';

interface PageProps {
  params: { operationId: string };
}

export default function OperationPage({ params }: PageProps) {
  const { operation, events, connected, reconnecting, error } = useOperation(params.operationId);

  const duration =
    operation?.startedAt && operation?.completedAt
      ? formatDuration(
          new Date(operation.completedAt).getTime() - new Date(operation.startedAt).getTime(),
        )
      : null;

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div>
        <Link
          href={operation?.environmentId ? `/environments/${operation.environmentId}` : '/'}
          className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-300 transition-colors mb-3"
        >
          <ArrowLeft className="w-3 h-3" />
          Back to environment
        </Link>
        <div className="flex items-start justify-between gap-4">
          <div>
            {!operation ? (
              <Skeleton className="h-5 w-48 mb-1" />
            ) : (
              <div className="flex items-center gap-2 mb-1">
                <h1 className="text-base font-semibold text-gray-100 capitalize">
                  {operation.type} operation
                </h1>
                <OperationStatusBadge status={operation.status} />
              </div>
            )}
            <p className="text-[11px] text-gray-600 font-mono">{params.operationId}</p>
          </div>
          <div className="text-right text-xs text-gray-500 flex-shrink-0">
            {operation?.startedAt && (
              <p>Started {formatDate(new Date(operation.startedAt))}</p>
            )}
            {duration && <p>Duration: {duration}</p>}
          </div>
        </div>
      </div>

      {/* Approval gate */}
      {operation?.status === 'awaiting_approval' && (
        <ApprovalPanel operationId={params.operationId} />
      )}

      {/* Main content */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: live log */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Operation Log</CardTitle>
            </CardHeader>
            <CardContent>
              <LiveLogStream
                events={events}
                connected={connected}
                reconnecting={reconnecting}
                error={error}
              />
            </CardContent>
          </Card>
        </div>

        {/* Right: plan diff + cost */}
        <div className="space-y-4">
          {operation?.planSummary && (
            <PlanDiff planSummary={operation.planSummary} />
          )}
          {operation?.costEstimate && (
            <CostEstimatePanel estimate={operation.costEstimate} />
          )}
          {!operation?.planSummary && !operation?.costEstimate && (
            <Card>
              <CardContent className="py-6">
                <p className="text-xs text-gray-600 text-center">
                  Plan details will appear here once the plan step completes.
                </p>
              </CardContent>
            </Card>
          )}

          {/* Git commit */}
          {operation?.gitCommit && (
            <Card>
              <CardHeader>
                <CardTitle>IaC Snapshot</CardTitle>
              </CardHeader>
              <CardContent>
                <code className="text-xs text-brand-400 font-mono">
                  {operation.gitCommit.slice(0, 12)}
                </code>
              </CardContent>
            </Card>
          )}

          {/* Failure reason */}
          {operation?.failureReason && (
            <Card className="border-red-900/60">
              <CardHeader>
                <CardTitle className="text-red-400">Failure Reason</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-red-300">{operation.failureReason}</p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
