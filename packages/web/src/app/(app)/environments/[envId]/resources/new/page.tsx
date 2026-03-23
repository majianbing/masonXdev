'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useEnvironment } from '@/hooks/useEnvironment';
import { endpoints } from '@/lib/api';
import type { CloudProvider, ResourceKind } from '@mxdev/types';

interface PageProps {
  params: { envId: string };
}

type SpecMode = 'profile' | 'explicit';

const PROFILES = [
  { id: 'web-server-small',  label: 'Web Server (small)',   kind: 'compute' as ResourceKind },
  { id: 'web-server-medium', label: 'Web Server (medium)',  kind: 'compute' as ResourceKind },
  { id: 'postgres-small',    label: 'PostgreSQL (small)',   kind: 'database' as ResourceKind },
  { id: 'postgres-medium',   label: 'PostgreSQL (medium)',  kind: 'database' as ResourceKind },
  { id: 'k8s-cluster-dev',   label: 'Kubernetes Dev',      kind: 'k8s' as ResourceKind },
  { id: 'k8s-cluster-prod',  label: 'Kubernetes Prod',     kind: 'k8s' as ResourceKind },
];

const CLOUDS: CloudProvider[] = ['aws', 'gcp', 'azure', 'aliyun'];

export default function NewResourcePage({ params }: PageProps) {
  const router = useRouter();
  const { environment } = useEnvironment(params.envId);

  const [specMode, setSpecMode] = useState<SpecMode>('profile');
  const [name, setName] = useState('');
  const [cloud, setCloud] = useState<CloudProvider>('aws');
  const [region, setRegion] = useState('us-east-1');
  const [profile, setProfile] = useState(PROFILES[0]!.id);
  const [explicitJson, setExplicitJson] = useState('{\n  "instance_type": "t3.small"\n}');
  const [kind, setKind] = useState<ResourceKind>('compute');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      let spec;
      if (specMode === 'profile') {
        spec = { mode: 'profile' as const, profile, cloud, region };
      } else {
        let provider: Record<string, unknown>;
        try {
          provider = JSON.parse(explicitJson) as Record<string, unknown>;
        } catch {
          setError('Invalid JSON in explicit spec.');
          setLoading(false);
          return;
        }
        spec = { mode: 'explicit' as const, cloud, region, provider };
      }

      const result = await endpoints.createResource(params.envId, {
        name,
        kind,
        tags: {},
        spec,
      });

      if (result.ok) {
        router.push(`/operations/${result.data.operationId}`);
      } else {
        setError(result.error.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const selectedProfile = PROFILES.find((p) => p.id === profile);

  return (
    <div className="p-6 max-w-2xl space-y-6">
      <div>
        <Link
          href={`/environments/${params.envId}`}
          className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-300 transition-colors mb-3"
        >
          <ArrowLeft className="w-3 h-3" />
          Back to {environment?.name ?? 'environment'}
        </Link>
        <h1 className="text-base font-semibold text-gray-100">Add Resource</h1>
        <p className="text-xs text-gray-500 mt-0.5">
          Provision a new cloud resource in this environment.
        </p>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {/* Spec mode toggle */}
        <div className="flex gap-1 p-1 bg-gray-900 rounded-lg border border-gray-800 w-fit">
          {(['profile', 'explicit'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setSpecMode(m)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                specMode === m
                  ? 'bg-gray-700 text-gray-100'
                  : 'text-gray-500 hover:text-gray-300'
              }`}
            >
              {m === 'profile' ? 'Profile (recommended)' : 'Explicit (advanced)'}
            </button>
          ))}
        </div>

        {/* Name */}
        <Card>
          <CardContent className="pt-4 space-y-3">
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">
                Resource name <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="my-app-server"
                required
                className="w-full px-3 py-1.5 rounded-md bg-gray-800 border border-gray-700 text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:ring-1 focus:ring-brand-500 focus:border-brand-500"
              />
            </div>

            {/* Cloud + Region */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1.5">Cloud</label>
                <select
                  value={cloud}
                  onChange={(e) => setCloud(e.target.value as CloudProvider)}
                  className="w-full px-3 py-1.5 rounded-md bg-gray-800 border border-gray-700 text-sm text-gray-100 focus:outline-none focus:ring-1 focus:ring-brand-500"
                >
                  {CLOUDS.map((c) => (
                    <option key={c} value={c}>{c.toUpperCase()}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1.5">Region</label>
                <input
                  type="text"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  placeholder="us-east-1"
                  className="w-full px-3 py-1.5 rounded-md bg-gray-800 border border-gray-700 text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:ring-1 focus:ring-brand-500"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Profile picker */}
        {specMode === 'profile' && (
          <Card>
            <CardHeader>
              <CardTitle>Select Profile</CardTitle>
            </CardHeader>
            <CardContent className="p-2">
              <div className="grid grid-cols-2 gap-1.5">
                {PROFILES.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => { setProfile(p.id); setKind(p.kind); }}
                    className={`flex flex-col items-start p-3 rounded-md border text-left transition-colors ${
                      profile === p.id
                        ? 'border-brand-600 bg-brand-950/30 text-gray-100'
                        : 'border-gray-800 hover:border-gray-700 text-gray-400 hover:text-gray-200'
                    }`}
                  >
                    <span className="text-xs font-medium">{p.label}</span>
                    <span className="text-[11px] text-gray-600 mt-0.5">{p.kind}</span>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Explicit editor */}
        {specMode === 'explicit' && (
          <Card>
            <CardHeader>
              <CardTitle>Explicit Spec</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1.5">Kind</label>
                <select
                  value={kind}
                  onChange={(e) => setKind(e.target.value as ResourceKind)}
                  className="w-full px-3 py-1.5 rounded-md bg-gray-800 border border-gray-700 text-sm text-gray-100 focus:outline-none focus:ring-1 focus:ring-brand-500"
                >
                  {(['compute','database','network','storage','k8s','queue','cdn'] as const).map((k) => (
                    <option key={k} value={k}>{k}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1.5">
                  Provider config (raw Terraform resource args as JSON)
                </label>
                <textarea
                  value={explicitJson}
                  onChange={(e) => setExplicitJson(e.target.value)}
                  rows={8}
                  className="w-full px-3 py-2 rounded-md bg-gray-900 border border-gray-700 text-xs text-gray-100 font-mono focus:outline-none focus:ring-1 focus:ring-brand-500 resize-y"
                />
              </div>
            </CardContent>
          </Card>
        )}

        {error && (
          <p className="text-xs text-red-400">{error}</p>
        )}

        <div className="flex justify-end gap-2">
          <Link href={`/environments/${params.envId}`}>
            <Button type="button" variant="secondary" size="sm">Cancel</Button>
          </Link>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            loading={loading}
            disabled={!name.trim()}
          >
            Create resource
          </Button>
        </div>
      </form>
    </div>
  );
}
