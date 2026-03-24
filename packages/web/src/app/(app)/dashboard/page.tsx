'use client';

import { useState } from 'react';
import { Plus, Server } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { EnvironmentCard } from '@/components/dashboard/EnvironmentCard';
import { RecentOperations } from '@/components/dashboard/RecentOperations';
import { NewEnvironmentDialog } from '@/components/NewEnvironmentDialog';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useEnvironments } from '@/hooks/useEnvironment';
import type { Environment } from '@mxdev/types';

export default function DashboardPage() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const router = useRouter();
  const { user, isLoading: userLoading, isAuthenticated } = useCurrentUser();
  const teamId = (user as (typeof user & { teamId?: string }) | undefined)?.teamId;

  useEffect(() => {
    if (!userLoading && !isAuthenticated) {
      router.replace('/login');
    }
  }, [userLoading, isAuthenticated, router]);
  const { environments, isLoading, mutate } = useEnvironments(teamId);

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-base font-semibold text-gray-100">Dashboard</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Overview of your environments and recent activity.
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={() => setDialogOpen(true)}>
          <Plus className="w-3.5 h-3.5" />
          New Environment
        </Button>
      </div>

      <section>
        <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">
          Environments
        </h2>
        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-20" />
            ))}
          </div>
        ) : !environments || environments.length === 0 ? (
          <EmptyState
            icon={<Server className="w-8 h-8" />}
            title="No environments yet"
            description="Create an environment to start provisioning cloud resources."
            action={
              <Button variant="primary" size="sm" onClick={() => setDialogOpen(true)}>
                <Plus className="w-3.5 h-3.5" />
                Create Environment
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(environments as Environment[]).map((env) => (
              <EnvironmentCard
                key={env.id}
                env={{ id: env.id, name: env.name, tier: env.tier, resourceCount: 0, driftCount: 0 }}
              />
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">
          Recent Operations
        </h2>
        <div className="max-w-2xl">
          <RecentOperations />
        </div>
      </section>

      <NewEnvironmentDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        teamId={teamId}
        onCreated={() => {
          setDialogOpen(false);
          mutate();
        }}
      />
    </div>
  );
}
