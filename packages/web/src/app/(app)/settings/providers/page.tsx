'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { Plus, Cloud, Shield, RotateCcw } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import type { PublicProviderAccount } from '@mxdev/types';

const cloudLabels: Record<string, string> = {
  aws:    'Amazon Web Services',
  gcp:    'Google Cloud Platform',
  azure:  'Microsoft Azure',
  aliyun: 'Alibaba Cloud',
};

function ProviderRow({ account }: { account: PublicProviderAccount }) {
  return (
    <div className="flex items-center gap-4 px-4 py-3 hover:bg-gray-800/30 transition-colors">
      <div className="w-8 h-8 rounded-md bg-gray-800 flex items-center justify-center flex-shrink-0">
        <Cloud className="w-4 h-4 text-gray-400" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <span className="text-sm font-medium text-gray-200">{account.name}</span>
          <Badge variant="muted">{account.cloud.toUpperCase()}</Badge>
          <Badge variant={account.hasCredential ? 'success' : 'error'}>
            {account.hasCredential ? 'Credential set' : 'No credential'}
          </Badge>
        </div>
        <p className="text-xs text-gray-500">
          {cloudLabels[account.cloud] ?? account.cloud} · {account.region} ·{' '}
          <span className="text-gray-600">{account.credentialType}</span>
        </p>
      </div>
      <div className="flex items-center gap-2 flex-shrink-0">
        {account.lastRotatedAt && (
          <span className="text-[11px] text-gray-600 flex items-center gap-1">
            <RotateCcw className="w-3 h-3" />
            Rotated {new Date(account.lastRotatedAt).toLocaleDateString()}
          </span>
        )}
        <Button variant="ghost" size="sm">
          <Shield className="w-3.5 h-3.5" />
          Update credential
        </Button>
      </div>
    </div>
  );
}

export default function ProvidersPage() {
  const { data: accounts, isLoading } = useSWR<PublicProviderAccount[]>('/provider-accounts');

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-base font-semibold text-gray-100">Provider Accounts</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Manage cloud provider credentials for your organization.
          </p>
        </div>
        <Button variant="primary" size="sm">
          <Plus className="w-3.5 h-3.5" />
          Add Provider
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Connected Accounts</CardTitle>
          {!isLoading && accounts && (
            <span className="text-xs text-gray-500">{accounts.length} account{accounts.length !== 1 ? 's' : ''}</span>
          )}
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-4 space-y-3">
              {Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-14" />)}
            </div>
          ) : !accounts || accounts.length === 0 ? (
            <EmptyState
              icon={<Cloud className="w-8 h-8" />}
              title="No provider accounts"
              description="Add a cloud provider account to start provisioning resources."
              action={
                <Button variant="primary" size="sm">
                  <Plus className="w-3.5 h-3.5" />
                  Add Provider
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-gray-800/50">
              {accounts.map((account) => (
                <ProviderRow key={account.id} account={account} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border-yellow-900/40">
        <CardContent className="py-4">
          <div className="flex items-start gap-3">
            <Shield className="w-4 h-4 text-yellow-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-medium text-yellow-300 mb-0.5">Credential Security</p>
              <p className="text-xs text-gray-400">
                Credentials are encrypted at rest using envelope encryption and stored in HashiCorp Vault.
                They are never stored in plaintext and never appear in logs or API responses.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
