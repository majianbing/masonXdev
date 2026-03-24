'use client';

import { API_BASE } from './constants';
import type {
  CloudResource, Operation, OperationEvent,
  Environment, Team, User, PublicProviderAccount, AuditLogEntry,
  CreateResourceInput, CreateEnvironmentInput, CreateTeamInput,
  CreateProviderAccountInput,
} from '@mxdev/types';

// ── Response envelope ─────────────────────────────────────────────────────────

interface ApiSuccess<T> {
  data: T;
  meta?: { cursor?: string; total?: number };
}

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export type ApiResult<T> =
  | { ok: true; data: T; meta?: ApiSuccess<T>['meta'] }
  | { ok: false; error: ApiError; status: number };

// ── JWT helper ────────────────────────────────────────────────────────────────

function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('mxdev_token');
}

export function setToken(token: string): void {
  localStorage.setItem('mxdev_token', token);
}

export function clearToken(): void {
  localStorage.removeItem('mxdev_token');
}

// ── Core request ──────────────────────────────────────────────────────────────

async function request<T>(
  path: string,
  options: RequestInit & { params?: Record<string, string> } = {},
): Promise<ApiResult<T>> {
  const { params, ...fetchOptions } = options;

  const url = new URL(`${API_BASE}${path}`);
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      url.searchParams.set(k, v);
    }
  }

  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(fetchOptions.headers as Record<string, string> | undefined ?? {}),
  };

  let resp: Response;
  try {
    resp = await fetch(url.toString(), { ...fetchOptions, headers });
  } catch (err) {
    return {
      ok: false,
      error: { code: 'NETWORK_ERROR', message: String(err) },
      status: 0,
    };
  }

  if (resp.status === 401) {
    clearToken();
    if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
      window.location.href = '/login';
    }
    return { ok: false, error: { code: 'UNAUTHORIZED', message: 'Session expired' }, status: 401 };
  }

  let body: unknown;
  try {
    body = await resp.json();
  } catch {
    return { ok: false, error: { code: 'PARSE_ERROR', message: 'Invalid JSON response' }, status: resp.status };
  }

  if (!resp.ok) {
    const errBody = body as { error?: ApiError };
    return {
      ok: false,
      error: errBody.error ?? { code: 'UNKNOWN_ERROR', message: resp.statusText },
      status: resp.status,
    };
  }

  const successBody = body as ApiSuccess<T>;
  return { ok: true, data: successBody.data, meta: successBody.meta };
}

// ── Convenience methods ───────────────────────────────────────────────────────

export const api = {
  get<T>(path: string, params?: Record<string, string>): Promise<ApiResult<T>> {
    if (params !== undefined) {
      return request<T>(path, { method: 'GET', params });
    }
    return request<T>(path, { method: 'GET' });
  },
  post<T>(path: string, body: unknown): Promise<ApiResult<T>> {
    return request<T>(path, { method: 'POST', body: JSON.stringify(body) });
  },
  delete<T>(path: string): Promise<ApiResult<T>> {
    return request<T>(path, { method: 'DELETE' });
  },
};

// SWR global fetcher — throws on error (SWR catches it as error state)
export async function swrFetcher<T>(url: string): Promise<T> {
  const result = await api.get<T>(url);
  if (!result.ok) throw result.error;
  return result.data;
}

// Paginated fetcher — preserves the { data, meta } envelope for useSWRInfinite
export async function paginatedFetcher<T>(url: string): Promise<{ data: T[]; meta: { cursor?: string } }> {
  const result = await api.get<T[]>(url);
  if (!result.ok) throw result.error;
  return { data: result.data, meta: { cursor: result.meta?.cursor } };
}

// ── Typed endpoint helpers ────────────────────────────────────────────────────

export const endpoints = {
  // Auth
  getMe: () => api.get<User>('/me'),

  // Teams
  getTeams: (orgId: string) => api.get<Team[]>(`/organizations/${orgId}/teams`),
  createTeam: (orgId: string, input: CreateTeamInput) =>
    api.post<Team>(`/organizations/${orgId}/teams`, input),

  // Environments
  getEnvironments: (teamId: string) => api.get<Environment[]>(`/teams/${teamId}/environments`),
  getEnvironment: (envId: string) => api.get<Environment>(`/environments/${envId}`),
  createEnvironment: (teamId: string, input: CreateEnvironmentInput) =>
    api.post<Environment>(`/teams/${teamId}/environments`, input),

  // Resources
  getResources: (envId: string) => api.get<CloudResource[]>(`/environments/${envId}/resources`),
  createResource: (envId: string, input: CreateResourceInput) =>
    api.post<{ operationId: string }>(`/environments/${envId}/resources`, input),
  destroyResource: (envId: string, resourceId: string) =>
    api.delete<{ operationId: string }>(`/environments/${envId}/resources/${resourceId}`),

  // Operations
  getOperation: (operationId: string) => api.get<Operation>(`/operations/${operationId}`),
  getOperations: (envId: string, params?: { after?: string; limit?: string }) =>
    api.get<Operation[]>(`/environments/${envId}/operations`, params),
  approveOperation: (operationId: string) =>
    api.post<Operation>(`/operations/${operationId}/approve`, {}),
  rejectOperation: (operationId: string, reason: string) =>
    api.post<Operation>(`/operations/${operationId}/reject`, { reason }),

  // Environment-level actions
  planEnvironment:      (envId: string) => api.post<{ operationId: string }>(`/environments/${envId}/plan`, {}),
  applyEnvironment:     (envId: string) => api.post<{ operationId: string }>(`/environments/${envId}/apply`, {}),
  rollbackEnvironment:  (envId: string) => api.post<{ operationId: string }>(`/environments/${envId}/rollback`, {}),
  driftCheckEnvironment:(envId: string) => api.post<{ operationId: string }>(`/environments/${envId}/drift-check`, {}),

  // Provider accounts
  getProviderAccounts: () => api.get<PublicProviderAccount[]>('/provider-accounts'),
  createProviderAccount: (input: CreateProviderAccountInput) =>
    api.post<PublicProviderAccount>('/provider-accounts', input),
  updateProviderCredential: (accountId: string, credential: Record<string, string>) =>
    api.post<PublicProviderAccount>(`/provider-accounts/${accountId}/credential`, { credential }),

  // Audit log
  getAuditLog: (params?: Record<string, string>) => api.get<AuditLogEntry[]>('/audit-log', params),
};
