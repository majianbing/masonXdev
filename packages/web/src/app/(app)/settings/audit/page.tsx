'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { GitBranch, Filter } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatDate } from '@/lib/format';
import type { AuditLogEntry } from '@mxdev/types';

const actionColors: Record<string, 'info' | 'error' | 'warning' | 'success' | 'muted'> = {
  'login':                'success',
  'logout':               'muted',
  'credential.access':    'warning',
  'permission.change':    'warning',
  'operation.approve':    'success',
  'operation.reject':     'error',
  'resource.destroy':     'error',
  'provider-account.create': 'info',
};

function AuditRow({ entry }: { entry: AuditLogEntry }) {
  const colorVariant = actionColors[entry.action] ?? 'muted';
  return (
    <div className="flex items-start gap-4 px-4 py-3 hover:bg-gray-800/20 transition-colors">
      <div className="flex-shrink-0 pt-0.5">
        <Badge variant={colorVariant}>{entry.action}</Badge>
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <span className="text-xs text-gray-300 font-medium truncate">{entry.resourceType}/{entry.resourceId.slice(0, 8)}</span>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-gray-600">
          <span>Actor: <span className="text-gray-500 font-mono">{entry.actorId.slice(0, 8)}</span></span>
          {entry.ipAddress && <span>{entry.ipAddress}</span>}
        </div>
      </div>
      <span className="text-[11px] text-gray-600 flex-shrink-0">
        {formatDate(new Date(entry.timestamp))}
      </span>
    </div>
  );
}

export default function AuditLogPage() {
  const { data: entries, isLoading } = useSWR<AuditLogEntry[]>('/audit-log?limit=50');

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-base font-semibold text-gray-100">Audit Log</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Immutable record of all sensitive actions in your organization.
          </p>
        </div>
        <Button variant="secondary" size="sm" disabled>
          <Filter className="w-3.5 h-3.5" />
          Filter
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Events</CardTitle>
          {!isLoading && entries && (
            <span className="text-xs text-gray-500">{entries.length} entries</span>
          )}
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-4 space-y-3">
              {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12" />)}
            </div>
          ) : !entries || entries.length === 0 ? (
            <EmptyState
              icon={<GitBranch className="w-8 h-8" />}
              title="No audit events"
              description="Sensitive actions like logins, credential access, and approvals will appear here."
              className="py-12"
            />
          ) : (
            <div className="divide-y divide-gray-800/50">
              {entries.map((entry) => (
                <AuditRow key={entry.id} entry={entry} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
