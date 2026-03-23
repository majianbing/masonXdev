export * from './errors.js';
export * from './constants.js';
export * from './schemas/index.js';
export * from './profiles/index.js';

// ── Primitive types ───────────────────────────────────────────────────────────

export type CloudProvider = 'aws' | 'gcp' | 'azure' | 'aliyun';

export type ResourceKind =
  | 'compute'
  | 'database'
  | 'network'
  | 'storage'
  | 'k8s'
  | 'queue'
  | 'cdn';

export type EnvironmentTier = 'dev' | 'staging' | 'prod';

export type OperationStatus =
  | 'queued'
  | 'planning'
  | 'awaiting_approval'
  | 'applying'
  | 'configuring'
  | 'completed'
  | 'failed'
  | 'rolled_back';

export type OperationType =
  | 'deploy'
  | 'destroy'
  | 'plan'
  | 'rollback'
  | 'drift-check'
  | 'promote';

export type OrgRole = 'org:admin';
export type TeamRole = 'team:admin' | 'team:member';

export type Action =
  | 'resource:create'
  | 'resource:destroy'
  | 'resource:read'
  | 'environment:deploy'
  | 'environment:read'
  | 'operation:approve'
  | 'operation:read'
  | 'provider-account:manage'
  | 'audit-log:read';

// ── Resource spec ─────────────────────────────────────────────────────────────

export interface ProfileSpec {
  mode: 'profile';
  profile: string;
  cloud: CloudProvider;
  region: string;
}

export interface ExplicitSpec {
  mode: 'explicit';
  cloud: CloudProvider;
  region: string;
  provider: Record<string, unknown>;
}

export type ResourceSpec = ProfileSpec | ExplicitSpec;

// ── Core domain models ────────────────────────────────────────────────────────

export interface ResourceState {
  exists: boolean;
  raw: Record<string, unknown>;
  fetchedAt: Date;
}

export interface CloudResource {
  id: string;
  environmentId: string;
  kind: ResourceKind;
  name: string;
  tags: Record<string, string>;
  spec: ResourceSpec;
  state?: ResourceState;
  desiredState: ResourceSpec;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

export interface PlanSummary {
  toAdd: number;
  toChange: number;
  toDestroy: number;
  resources: Array<{
    address: string;
    action: 'create' | 'update' | 'delete' | 'no-op';
  }>;
}

export interface CostEstimate {
  monthlyCostUsd: number;
  hourlyCostUsd: number;
  breakdown: Array<{ resource: string; monthlyCostUsd: number }>;
  currency: string;
}

export interface Operation {
  id: string;
  type: OperationType;
  status: OperationStatus;
  environmentId: string;
  resourceIds: string[];
  triggeredBy: string;
  approvedBy?: string;
  costEstimate?: CostEstimate;
  planSummary?: PlanSummary;
  gitCommit?: string;
  startedAt?: Date;
  completedAt?: Date;
  failureReason?: string;
}

export interface OperationEvent {
  id: string;
  operationId: string;
  type:
    | 'step.started'
    | 'step.completed'
    | 'step.failed'
    | 'log'
    | 'operation.completed'
    | 'operation.failed'
    | 'operation.awaiting_approval';
  payload: Record<string, unknown>;
  timestamp: Date;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  createdAt: Date;
}

export interface Team {
  id: string;
  orgId: string;
  name: string;
  slug: string;
}

export interface User {
  id: string;
  orgId: string;
  email: string;
  name: string;
  ssoSubject?: string;
  role: OrgRole | TeamRole;
}

export interface TeamMembership {
  userId: string;
  teamId: string;
  role: TeamRole;
}

export interface ProviderAccount {
  id: string;
  orgId: string;
  cloud: CloudProvider;
  name: string;
  region: string;
  credentialRef: string;
  credentialType: 'access_key' | 'role_arn' | 'service_account';
  lastRotatedAt?: Date;
}

// credentialRef is never returned to callers outside @mxdev/vault
export type PublicProviderAccount = Omit<ProviderAccount, 'credentialRef'> & {
  hasCredential: boolean;
};

export interface Environment {
  id: string;
  teamId: string;
  name: string;
  tier: EnvironmentTier;
  providerAccountId: string;
  gitRepoUrl?: string;
  requireApproval: boolean;
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  action: string;
  resourceType: string;
  resourceId: string;
  ipAddress?: string;
  userAgent?: string;
  payload: Record<string, unknown>;
  timestamp: Date;
}

// ── Cloud adapter interface ───────────────────────────────────────────────────

export interface CloudCredentials {
  cloud: CloudProvider;
  region: string;
  // Specific credential fields vary by cloud — accessed via discriminated union
  // in adapters. Never log or serialize this object.
  zero(): void;
}

export interface SynthesisContext {
  operationId: string;
  environment: Environment;
  providerAccount: PublicProviderAccount;
  workdir: string;
}

export interface TerraformModule {
  files: Record<string, string>; // filename → HCL content
  backendConfig: Record<string, unknown>;
}

export interface AnsibleArtifact {
  playbook: string;
  inventory: string;
}

export interface InfracostInput {
  cloud: CloudProvider;
  region: string;
  resourceKind: ResourceKind;
  spec: Record<string, unknown>;
}

export interface SynthesisResult {
  terraform?: TerraformModule;
  ansible?: AnsibleArtifact;
  estimatedCostInputs: InfracostInput;
}

export interface ValidationError {
  field: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

export interface ResolvedProfile {
  instanceType?: string;
  machineType?: string;
  vmSize?: string;
  diskSizeGb?: number;
  [key: string]: unknown;
}

export type PolicyScope = 'read-only' | 'full';

export interface CloudAdapter {
  readonly cloud: CloudProvider;
  synthesize(resource: CloudResource, context: SynthesisContext): SynthesisResult;
  getActualState(
    resource: CloudResource,
    credentials: CloudCredentials,
  ): Promise<ResourceState>;
  validate(spec: ResourceSpec): ValidationResult;
  resolveProfile(profile: string, region: string): ResolvedProfile | null;
  getRequiredPolicy(scope: PolicyScope): string;
}

// ── Result type ───────────────────────────────────────────────────────────────

export type Result<T, E = import('./errors.js').AppError> =
  | { ok: true; value: T }
  | { ok: false; error: E };

export function ok<T>(value: T): Result<T> {
  return { ok: true, value };
}

export function err<E = import('./errors.js').AppError>(error: E): Result<never, E> {
  return { ok: false, error };
}
