'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronRight } from 'lucide-react';
import { setToken } from '@/lib/api';
import { API_BASE } from '@/lib/constants';

const DEV_USERS = [
  { email: 'admin@acme.dev', role: 'org:admin / team:admin', label: 'Admin' },
  { email: 'dev@acme.dev',   role: 'team:member',            label: 'Developer' },
];

export default function LoginPage() {
  const router = useRouter();
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const login = async (email: string) => {
    setLoading(email);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/auth/dev-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const body = await res.json() as { data?: { token: string }; error?: { message: string } };
      if (!res.ok || !body.data?.token) {
        setError(body.error?.message ?? 'Login failed');
        return;
      }
      setToken(body.data.token);
      router.push('/dashboard');
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="flex items-center gap-2 mb-8">
          <div className="w-7 h-7 rounded bg-brand-600 flex items-center justify-center">
            <ChevronRight className="w-4 h-4 text-white" strokeWidth={3} />
          </div>
          <span className="text-lg font-semibold text-gray-100 tracking-tight">mxdev</span>
        </div>

        <h1 className="text-xl font-semibold text-gray-100 mb-1">Sign in</h1>
        <p className="text-sm text-gray-500 mb-6">
          Dev mode — select an account to sign in instantly.
        </p>

        <div className="space-y-2">
          {DEV_USERS.map((u) => (
            <button
              key={u.email}
              onClick={() => void login(u.email)}
              disabled={!!loading}
              className="w-full flex items-center gap-3 p-3 rounded-lg border border-gray-800 hover:border-gray-700 hover:bg-gray-900 transition-colors text-left disabled:opacity-50"
            >
              <div className="w-8 h-8 rounded-full bg-gray-700 flex items-center justify-center text-sm font-medium text-gray-300 flex-shrink-0">
                {u.label[0]}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-200">{u.email}</p>
                <p className="text-xs text-gray-500">{u.role}</p>
              </div>
              {loading === u.email && (
                <svg className="animate-spin h-4 w-4 text-brand-400" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              )}
            </button>
          ))}
        </div>

        {error && (
          <p className="mt-4 text-sm text-red-400">{error}</p>
        )}

        <p className="mt-6 text-xs text-gray-600 text-center">
          Development mode · Not for production use
        </p>
      </div>
    </div>
  );
}
