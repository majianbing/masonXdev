'use client';

import Link from 'next/link';
import {
  Server, Database, Network, HardDrive, Box, Plus,
  AlertTriangle, CheckCircle2, Clock,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { useResources } from '@/hooks/useResources';
import type { CloudResource, ResourceKind } from '@mxdev/types';

const kindIcons: Record<ResourceKind, React.ElementType> = {
  compute:  Server,
  database: Database,
  network:  Network,
  storage:  HardDrive,
  k8s:      Box,
  queue:    Box,
  cdn:      Box,
};

function ResourceRow({ resource }: { resource: CloudResource }) {
  const Icon = kindIcons[resource.kind] ?? Box;
  const hasDrift = !!resource.state && !resource.state.exists;

  return (
    <div className="flex items-center gap-3 px-4 py-3 hover:bg-gray-800/30 transition-colors">
      <div className="w-7 h-7 rounded-md bg-gray-800 flex items-center justify-center flex-shrink-0">
        <Icon className="w-3.5 h-3.5 text-gray-400" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-gray-200">{resource.name}</span>
          <Badge variant="muted">{resource.kind}</Badge>
          {resource.spec.mode === 'profile' && (
            <Badge variant="default" className="font-mono text-[10px]">
              {resource.spec.profile}
            </Badge>
          )}
        </div>
        <p className="text-[11px] text-gray-600 mt-0.5 font-mono">
          {resource.spec.cloud} · {resource.spec.region}
        </p>
      </div>
      <div className="flex items-center gap-2 flex-shrink-0">
        {hasDrift ? (
          <span className="flex items-center gap-1 text-[11px] text-yellow-500">
            <AlertTriangle className="w-3 h-3" />
            Drift
          </span>
        ) : resource.state ? (
          <span className="flex items-center gap-1 text-[11px] text-green-500">
            <CheckCircle2 className="w-3 h-3" />
            In sync
          </span>
        ) : (
          <span className="flex items-center gap-1 text-[11px] text-gray-600">
            <Clock className="w-3 h-3" />
            Unknown
          </span>
        )}
      </div>
    </div>
  );
}

interface ResourceListProps {
  envId: string;
}

export function ResourceList({ envId }: ResourceListProps) {
  const { resources, isLoading } = useResources(envId);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Resources</CardTitle>
        <Link href={`/environments/${envId}/resources/new`}>
          <Button variant="primary" size="sm">
            <Plus className="w-3.5 h-3.5" />
            Add Resource
          </Button>
        </Link>
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? (
          <div className="p-4 space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : !resources || resources.length === 0 ? (
          <EmptyState
            icon={<Server className="w-8 h-8" />}
            title="No resources"
            description="Add a resource to start provisioning infrastructure."
            className="py-10"
          />
        ) : (
          <div className="divide-y divide-gray-800/50">
            {resources.map((r) => (
              <ResourceRow key={r.id} resource={r} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
