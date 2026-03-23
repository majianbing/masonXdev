'use client';

import { notFound } from 'next/navigation';
import { Play, RotateCcw, Search } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { TierBadge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { ResourceList } from '@/components/environment/ResourceList';
import { OperationHistory } from '@/components/environment/OperationHistory';
import { useEnvironment } from '@/hooks/useEnvironment';

interface PageProps {
  params: { envId: string };
}

export default function EnvironmentPage({ params }: PageProps) {
  const { environment, isLoading } = useEnvironment(params.envId);

  if (!isLoading && !environment) {
    notFound();
  }

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          {isLoading ? (
            <Skeleton className="h-5 w-48 mb-1" />
          ) : (
            <div className="flex items-center gap-2 mb-1">
              <h1 className="text-base font-semibold text-gray-100">{environment?.name}</h1>
              {environment && <TierBadge tier={environment.tier} />}
            </div>
          )}
          <p className="text-xs text-gray-500 font-mono">{params.envId}</p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <Button variant="secondary" size="sm">
            <Search className="w-3.5 h-3.5" />
            Plan
          </Button>
          <Button variant="primary" size="sm">
            <Play className="w-3.5 h-3.5" />
            Deploy
          </Button>
          <Button variant="ghost" size="sm">
            <RotateCcw className="w-3.5 h-3.5" />
            Drift Check
          </Button>
        </div>
      </div>

      {/* Content grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <ResourceList envId={params.envId} />
        </div>
        <div>
          <OperationHistory envId={params.envId} />
        </div>
      </div>
    </div>
  );
}
