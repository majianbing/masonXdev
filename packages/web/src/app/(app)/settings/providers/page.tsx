'use client';

import { useState } from 'react';
import useSWR from 'swr';
import * as Dialog from '@radix-ui/react-dialog';
import { Plus, Cloud, Shield, RotateCcw, X } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { endpoints } from '@/lib/api';
import type { PublicProviderAccount, CloudProvider } from '@mxdev/types';

const cloudLabels: Record<string, string> = {
  aws:    'Amazon Web Services',
  gcp:    'Google Cloud Platform',
  azure:  'Microsoft Azure',
  aliyun: 'Alibaba Cloud',
};

// ── Add Provider Dialog ────────────────────────────────────────────────────────

function AddProviderDialog({ open, onClose, onCreated }: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [cloud, setCloud] = useState<CloudProvider>('aws');
  const [name, setName] = useState('');
  const [region, setRegion] = useState('');
  const [credentialType, setCredentialType] = useState<'access_key' | 'role_arn' | 'service_account'>('access_key');
  const [credentialJson, setCredentialJson] = useState('{}');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    let credential: Record<string, string>;
    try {
      credential = JSON.parse(credentialJson) as Record<string, string>;
    } catch {
      setError('Credential must be valid JSON.');
      return;
    }
    setSubmitting(true);
    const result = await endpoints.createProviderAccount({ cloud, name, region, credentialType, credential });
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    setName('');
    setRegion('');
    setCredentialJson('{}');
    onCreated();
  }

  return (
    <Dialog.Root open={open} onOpenChange={(v) => !v && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/60 z-40" />
        <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-md bg-gray-900 border border-gray-800 rounded-lg shadow-xl p-6 focus:outline-none">
          <div className="flex items-center justify-between mb-5">
            <Dialog.Title className="text-sm font-semibold text-gray-100">Add Provider Account</Dialog.Title>
            <Dialog.Close asChild>
              <button className="text-gray-500 hover:text-gray-300 transition-colors">
                <X className="w-4 h-4" />
              </button>
            </Dialog.Close>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">Cloud</label>
              <select
                value={cloud}
                onChange={(e) => setCloud(e.target.value as CloudProvider)}
                className="w-full bg-gray-800 border border-gray-700 rounded-md px-3 py-2 text-sm text-gray-100 focus:outline-none focus:border-brand-500"
              >
                <option value="aws">Amazon Web Services</option>
                <option value="gcp">Google Cloud Platform</option>
                <option value="azure">Microsoft Azure</option>
                <option value="aliyun">Alibaba Cloud</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">Account Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="aws-production"
                required
                className="w-full bg-gray-800 border border-gray-700 rounded-md px-3 py-2 text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">Region</label>
              <input
                type="text"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                placeholder="us-east-1"
                required
                className="w-full bg-gray-800 border border-gray-700 rounded-md px-3 py-2 text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">Credential Type</label>
              <select
                value={credentialType}
                onChange={(e) => setCredentialType(e.target.value as typeof credentialType)}
                className="w-full bg-gray-800 border border-gray-700 rounded-md px-3 py-2 text-sm text-gray-100 focus:outline-none focus:border-brand-500"
              >
                <option value="access_key">Access Key</option>
                <option value="role_arn">Role ARN</option>
                <option value="service_account">Service Account</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">Credentials (JSON)</label>
              <textarea
                value={credentialJson}
                onChange={(e) => setCredentialJson(e.target.value)}
                rows={4}
                className="w-full bg-gray-800 border border-gray-700 rounded-md px-3 py-2 text-xs text-gray-100 font-mono placeholder-gray-600 focus:outline-none focus:border-brand-500 resize-none"
                placeholder={'{\n  "accessKeyId": "...",\n  "secretAccessKey": "..."\n}'}
              />
              <p className="mt-1 text-[11px] text-gray-600">Encrypted at rest via Vault. Never stored in plaintext.</p>
            </div>

            {error && <p className="text-xs text-red-400">{error}</p>}

            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="ghost" size="sm" onClick={onClose}>Cancel</Button>
              <Button type="submit" variant="primary" size="sm" loading={submitting}>Add Provider</Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

// ── Update Credential Dialog ───────────────────────────────────────────────────

function UpdateCredentialDialog({ account, open, onClose, onUpdated }: {
  account: PublicProviderAccount | null;
  open: boolean;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [credentialJson, setCredentialJson] = useState('{}');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!account) return;
    setError(null);
    let credential: Record<string, string>;
    try {
      credential = JSON.parse(credentialJson) as Record<string, string>;
    } catch {
      setError('Credential must be valid JSON.');
      return;
    }
    setSubmitting(true);
    const result = await endpoints.updateProviderCredential(account.id, credential);
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    setCredentialJson('{}');
    onUpdated();
  }

  return (
    <Dialog.Root open={open} onOpenChange={(v) => !v && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/60 z-40" />
        <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-md bg-gray-900 border border-gray-800 rounded-lg shadow-xl p-6 focus:outline-none">
          <div className="flex items-center justify-between mb-5">
            <div>
              <Dialog.Title className="text-sm font-semibold text-gray-100">Update Credential</Dialog.Title>
              {account && (
                <p className="text-xs text-gray-500 mt-0.5">{account.name} · {account.cloud.toUpperCase()}</p>
              )}
            </div>
            <Dialog.Close asChild>
              <button className="text-gray-500 hover:text-gray-300 transition-colors">
                <X className="w-4 h-4" />
              </button>
            </Dialog.Close>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">New Credentials (JSON)</label>
              <textarea
                value={credentialJson}
                onChange={(e) => setCredentialJson(e.target.value)}
                rows={5}
                className="w-full bg-gray-800 border border-gray-700 rounded-md px-3 py-2 text-xs text-gray-100 font-mono placeholder-gray-600 focus:outline-none focus:border-brand-500 resize-none"
                placeholder={'{\n  "accessKeyId": "...",\n  "secretAccessKey": "..."\n}'}
              />
              <p className="mt-1 text-[11px] text-gray-600">The existing credential will be replaced and re-encrypted via Vault.</p>
            </div>

            {error && <p className="text-xs text-red-400">{error}</p>}

            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="ghost" size="sm" onClick={onClose}>Cancel</Button>
              <Button type="submit" variant="primary" size="sm" loading={submitting}>Update Credential</Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

// ── Provider Row ───────────────────────────────────────────────────────────────

function ProviderRow({ account, onUpdateCredential }: {
  account: PublicProviderAccount;
  onUpdateCredential: (account: PublicProviderAccount) => void;
}) {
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
        <Button variant="ghost" size="sm" onClick={() => onUpdateCredential(account)}>
          <Shield className="w-3.5 h-3.5" />
          Update credential
        </Button>
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function ProvidersPage() {
  const { data: accounts, isLoading, mutate } = useSWR<PublicProviderAccount[]>('/provider-accounts');
  const [addOpen, setAddOpen] = useState(false);
  const [updateAccount, setUpdateAccount] = useState<PublicProviderAccount | null>(null);

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-base font-semibold text-gray-100">Provider Accounts</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Manage cloud provider credentials for your organization.
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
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
                <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
                  <Plus className="w-3.5 h-3.5" />
                  Add Provider
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-gray-800/50">
              {accounts.map((account) => (
                <ProviderRow
                  key={account.id}
                  account={account}
                  onUpdateCredential={setUpdateAccount}
                />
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

      <AddProviderDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onCreated={() => { setAddOpen(false); mutate(); }}
      />

      <UpdateCredentialDialog
        account={updateAccount}
        open={updateAccount !== null}
        onClose={() => setUpdateAccount(null)}
        onUpdated={() => { setUpdateAccount(null); mutate(); }}
      />
    </div>
  );
}
