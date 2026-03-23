'use client';

import Link from 'next/link';
import { Server, AlertTriangle } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { TierBadge } from '@/components/ui/Badge';
import { cn } from '@/lib/cn';

interface EnvironmentSummary {
  id: string;
  name: string;
  tier: 'dev' | 'staging' | 'prod';
  resourceCount: number;
  driftCount: number;
  lastOperationStatus?: string;
}

export function EnvironmentCard({ env }: { env: EnvironmentSummary }) {
  const hasDrift = env.driftCount > 0;

  return (
    <Link href={`/environments/${env.id}`}>
      <Card className={cn(
        'hover:border-gray-700 transition-colors cursor-pointer',
        hasDrift && 'border-yellow-900/60',
      )}>
        <div className="p-4">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div className="flex items-center gap-2 min-w-0">
              <Server className="w-4 h-4 text-gray-500 flex-shrink-0" />
              <span className="text-sm font-medium text-gray-100 truncate">{env.name}</span>
            </div>
            <TierBadge tier={env.tier} />
          </div>

          <div className="flex items-center gap-4 text-xs text-gray-500">
            <span>{env.resourceCount} resource{env.resourceCount !== 1 ? 's' : ''}</span>
            {hasDrift && (
              <span className="flex items-center gap-1 text-yellow-500">
                <AlertTriangle className="w-3 h-3" />
                {env.driftCount} drift{env.driftCount !== 1 ? 's' : ''}
              </span>
            )}
          </div>
        </div>
      </Card>
    </Link>
  );
}
