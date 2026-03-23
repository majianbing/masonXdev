# mxdev — Project Bible

## What is mxdev?

mxdev (masonXdev) is a production-grade, open-source **Internal Developer Platform (IDP)** for cross-cloud infrastructure management. It gives engineering teams a single Web UI and REST API to provision, configure, monitor, and destroy cloud resources across AWS, GCP, Azure, and Alibaba Cloud — without writing Terraform or Ansible directly.

The core value proposition: encode your organization's infrastructure best practices as profiles, enforce security and approval gates, and give every engineer a safe, auditable path to ship infrastructure.

**CLI binary name:** `mxdev`
**GitHub org:** `masonxdev`
**Tagline:** "Ship infrastructure. Not YAML."

---

## Tech Stack

### Language
TypeScript end-to-end. Strict mode always. No `any`. Shared types between frontend, API, and worker via the `@mxdev/types` package.

### Packages (monorepo — npm workspaces + Turborepo)
```
packages/
  types/          # @mxdev/types   — shared interfaces, enums, Zod schemas
  api/            # @mxdev/api     — Fastify REST API server
  worker/         # @mxdev/worker  — background job executor (Terraform + Ansible)
  web/            # @mxdev/web     — Next.js frontend
  adapters/
    aws/          # @mxdev/adapter-aws
    gcp/          # @mxdev/adapter-gcp
    azure/        # @mxdev/adapter-azure
    aliyun/       # @mxdev/adapter-aliyun
  engines/
    terraform/    # @mxdev/engine-terraform  — HCL codegen + subprocess wrapper
    ansible/      # @mxdev/engine-ansible    — playbook codegen + subprocess wrapper
  infracost/      # @mxdev/infracost  — Infracost API integration
  vault/          # @mxdev/vault      — HashiCorp Vault / KMS credential management
  cli/            # mxdev             — Commander.js CLI (phase 2)
```

### Key dependencies
- **API:** Fastify, Zod, pg-boss, postgres (postgres.js), jose (JWT)
- **Web:** Next.js 14 (App Router), React, TailwindCSS, shadcn/ui, SWR, EventSource
- **Worker:** execa (subprocess), js-yaml, @cdktf/provider-* 
- **Database:** PostgreSQL 16 (single instance for state + job queue)
- **Secrets:** HashiCorp Vault (self-hosted or HCP Vault)
- **Cost:** Infracost API
- **Auth:** OIDC/SAML SSO (phase 1 with Passport.js or Auth.js), local dev fallback
- **Testing:** Vitest, Supertest, Playwright (E2E)

### Infrastructure for mxdev itself
- Single Docker Compose for local dev (postgres, vault-dev, api, worker, web)
- Kubernetes manifests for production deployment
- mxdev dog-foods itself for its own infra in phase 2

---

## Architecture

### Request lifecycle (async operation pattern)
```
Browser/API client
  → POST /api/operations          (submit intent)
  ← { operationId, status: "queued" }
  → GET /api/operations/:id/events  (SSE stream)
  ← event: step.started { step: "plan" }
  ← event: step.completed { step: "plan", durationMs: 12400 }
  ← event: step.started { step: "apply" }
  ← event: log { message: "aws_vpc.main: Creating..." }
  ← event: operation.completed { resourceIds: [...] }
```

**Rule:** No operation that touches cloud infrastructure ever blocks an HTTP response. Every such operation is a job. The HTTP layer only submits and streams.

### Event-driven job system (no Kafka, no Redis in phase 1)
- PostgreSQL + `pg-boss` for job queue
- Workers are separate Node.js processes (not threads, not serverless)
- Workers poll pg-boss, execute the job, write events to `operation_events` table
- API server streams events from `operation_events` to browser via SSE
- State locking: pg-boss advisory locks prevent concurrent applies to the same environment

### Credential security (non-negotiable)
- Provider credentials NEVER stored in plaintext in the database
- Phase 1: Envelope encryption — credentials encrypted with a key stored in Vault/KMS, only the `{ encrypted_blob, kms_key_id, iv }` tuple in Postgres
- Workers fetch credentials at job execution time, hold in memory for minimum duration, zero after use
- Credentials NEVER appear in logs (logger-level masking), NEVER returned in API responses
- Every credential access written to immutable audit log

### Data hierarchy
```
Organization
  └── Team
        └── Environment (dev / staging / prod)
              └── Resource (compute / database / network / storage / k8s)
```

### Permission model
```
org:admin    — full org control, provider account management, all teams
team:admin   — team membership, create/destroy resources, approve prod operations  
team:member  — deploy resources, view state, cannot touch prod without approval
```
- Permissions enforced at the API query layer, not just UI visibility
- Production environments require team:admin approval gate before apply
- SSO (OIDC/SAML) is the primary auth — local username/password only for dev

---

## Domain Model (core types live in @mxdev/types)

```typescript
// Every cloud resource is expressed through these canonical interfaces.
// Cloud-specific details live in adapters, not here.

type CloudProvider = 'aws' | 'gcp' | 'azure' | 'aliyun';
type ResourceKind = 'compute' | 'database' | 'network' | 'storage' | 'k8s' | 'queue' | 'cdn';
type EnvironmentTier = 'dev' | 'staging' | 'prod';
type OperationStatus = 'queued' | 'planning' | 'awaiting_approval' | 'applying' | 'configuring' | 'completed' | 'failed' | 'rolled_back';

interface CloudResource {
  id: string;
  environmentId: string;
  kind: ResourceKind;
  name: string;
  tags: Record<string, string>;
  // Tiered spec: profile-based (abstract) OR provider-explicit (escape hatch)
  spec: ProfileSpec | ExplicitSpec;
  state?: ResourceState;     // last known actual state from cloud API
  desiredState: ResourceSpec; // what mxdev last applied
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

// Abstract — user picks a profile, mxdev resolves to cloud-specific values
interface ProfileSpec {
  mode: 'profile';
  profile: string;           // e.g. 'web-server-small', 'postgres-medium'
  cloud: CloudProvider;
  region: string;
}

// Explicit — user provides raw cloud values, mxdev passes through without mapping
interface ExplicitSpec {
  mode: 'explicit';
  cloud: CloudProvider;
  region: string;
  provider: Record<string, unknown>; // raw Terraform resource args
}

interface Operation {
  id: string;
  type: 'deploy' | 'destroy' | 'plan' | 'rollback' | 'drift-check' | 'promote';
  status: OperationStatus;
  environmentId: string;
  resourceIds: string[];
  triggeredBy: string;      // user id
  approvedBy?: string;      // user id, for prod operations
  costEstimate?: CostEstimate;
  planSummary?: PlanSummary; // +N resources, -N resources, ~N resources
  gitCommit?: string;        // commit hash of generated IaC snapshot
  startedAt?: Date;
  completedAt?: Date;
  failureReason?: string;
}

interface OperationEvent {
  id: string;
  operationId: string;
  type: 'step.started' | 'step.completed' | 'step.failed' | 'log' | 'operation.completed' | 'operation.failed';
  payload: Record<string, unknown>;
  timestamp: Date;
}
```

---

## Cloud Adapter Interface

Every cloud adapter implements this interface. Nothing else. The control plane only calls these methods.

```typescript
interface CloudAdapter {
  readonly cloud: CloudProvider;

  // Translate canonical resource spec → IaC artifacts
  synthesize(resource: CloudResource, context: SynthesisContext): SynthesisResult;

  // Query actual state from the cloud API (for drift detection)
  getActualState(resource: CloudResource, credentials: CloudCredentials): Promise<ResourceState>;

  // Validate a spec before synthesis — return errors, never throw
  validate(spec: ResourceSpec): ValidationResult;

  // Map a profile name to cloud-specific values for this provider
  resolveProfile(profile: string, region: string): ResolvedProfile | null;

  // Return the minimum IAM policy JSON needed for mxdev to operate
  getRequiredPolicy(scope: PolicyScope): string;
}

interface SynthesisResult {
  terraform?: TerraformModule;  // HCL files to write
  ansible?: AnsibleArtifact;    // playbook + inventory
  estimatedCostInputs: InfracostInput; // passed to Infracost before apply
}
```

---

## Workflow: Full Deploy Lifecycle

```
1. User defines resource (Web UI form or POST /api/resources)
2. API validates spec (Zod schema + adapter.validate())
3. API calls Infracost → returns cost estimate
4. UI shows cost estimate + asks user to confirm
5. API synthesizes IaC (adapter.synthesize())
6. IaC files committed to Git snapshot (one repo per org)
7. Worker runs: terraform init → terraform plan → parse plan JSON
8. UI shows plan diff (+N add / -N destroy / ~N change)
9. If environment tier === 'prod': operation enters 'awaiting_approval' state
   - team:admin receives notification (email + in-app)
   - team:admin reviews plan diff + cost in UI → approves or rejects
10. Worker runs: terraform apply (streams log events via SSE)
11. If Ansible playbook exists: worker runs ansible-playbook
12. Resource state written to DB
13. Operation marked 'completed', final event emitted
14. User notified (in-app + configurable: Slack / email)
```

**Rollback:** `mxdev rollback` checks out the previous Git commit for that environment, re-synthesizes, and runs `terraform apply` against it. The rollback is itself an Operation with full audit trail.

**Drift detection:** A scheduled job (cron via pg-boss) calls `adapter.getActualState()` for each resource and diffs against `resource.desiredState`. Drift surfaces in the UI with severity (critical / warning / info) and options to reconcile or accept.

---

## Database Schema (key tables)

```sql
-- Core tables. Full schema in packages/api/src/db/schema.sql

organizations       (id, name, slug, created_at)
teams               (id, org_id, name, slug)
users               (id, org_id, email, name, sso_subject, role)
team_memberships    (user_id, team_id, role)  -- role: admin | member

provider_accounts   (id, org_id, cloud, name, region,
                     credential_ref,        -- vault path, never plaintext
                     credential_type,       -- access_key | role_arn | service_account
                     last_rotated_at)

environments        (id, team_id, name, tier,  -- tier: dev|staging|prod
                     provider_account_id,
                     git_repo_url,             -- IaC snapshot repo
                     require_approval)         -- bool, auto-true for prod

resources           (id, environment_id, kind, name, tags,
                     spec jsonb,               -- ProfileSpec | ExplicitSpec
                     desired_state jsonb,
                     actual_state jsonb,
                     drift_detected_at,
                     created_by, created_at, updated_at)

operations          (id, type, status, environment_id, resource_ids text[],
                     triggered_by, approved_by,
                     cost_estimate jsonb,
                     plan_summary jsonb,
                     git_commit,
                     started_at, completed_at, failure_reason)

operation_events    (id, operation_id, type, payload jsonb, timestamp)
-- append-only, no updates, no deletes

audit_log           (id, actor_id, action, resource_type, resource_id,
                     ip_address, user_agent, payload jsonb, timestamp)
-- append-only, no updates, no deletes. Separate from operation_events.
-- Covers: login, logout, credential access, permission change, approval, destroy
```

---

## API Design

### REST conventions
- Base path: `/api/v1`
- Auth: Bearer JWT (issued on SSO callback), checked on every request
- All responses: `{ data, meta }` on success, `{ error: { code, message, details } }` on failure
- Pagination: cursor-based (`?after=<cursor>&limit=<n>`)
- Operations always return immediately with `{ operationId }` — never block

### Key endpoints
```
POST   /api/v1/auth/sso/callback
POST   /api/v1/auth/token/refresh

GET    /api/v1/organizations/:orgId/teams
POST   /api/v1/organizations/:orgId/teams

GET    /api/v1/teams/:teamId/environments
POST   /api/v1/teams/:teamId/environments

GET    /api/v1/environments/:envId/resources
POST   /api/v1/environments/:envId/resources       → { operationId }
DELETE /api/v1/environments/:envId/resources/:id   → { operationId }

POST   /api/v1/environments/:envId/plan            → { operationId }
POST   /api/v1/environments/:envId/apply           → { operationId }
POST   /api/v1/environments/:envId/rollback        → { operationId }
POST   /api/v1/environments/:envId/drift-check     → { operationId }
POST   /api/v1/environments/:envId/promote         → { operationId }

GET    /api/v1/operations/:id
GET    /api/v1/operations/:id/events               → SSE stream
POST   /api/v1/operations/:id/approve              → team:admin only
POST   /api/v1/operations/:id/reject

GET    /api/v1/provider-accounts                   → org:admin only
POST   /api/v1/provider-accounts                   → org:admin only

GET    /api/v1/audit-log                            → org:admin only
```

---

## Security Rules (enforced in code, not convention)

1. **No plaintext credentials in DB.** Credential storage always goes through `@mxdev/vault`.
2. **No credentials in logs.** All loggers initialized with a `redact` list covering known credential field names.
3. **No credentials in API responses.** Provider account endpoints return `{ ...account, credentialRef: '[REDACTED]' }`.
4. **Audit log on every sensitive action.** Use the `auditLog(actor, action, resource)` helper — never write to audit_log directly.
5. **Append-only tables.** `operation_events` and `audit_log` have no UPDATE/DELETE grants in production.
6. **API-level permission checks.** Every route handler calls `assertPermission(user, action, resource)` — never rely on UI to hide things.
7. **State locking.** Before any apply, acquire a pg-boss advisory lock on `environment_id`. Release on completion or failure.
8. **Prod approval gate.** Any operation on an environment where `tier === 'prod'` or `require_approval === true` must have `approvedBy` set before the worker proceeds to apply.

---

## Code Conventions

### File structure within a package
```
src/
  routes/         # Fastify route handlers (thin — validate, call service, respond)
  services/       # Business logic (no HTTP concerns)
  db/             # Database queries (postgres.js tagged templates)
  types/          # Package-local types (re-export from @mxdev/types where possible)
  utils/          # Pure functions
  __tests__/      # Vitest tests co-located with source
```

### TypeScript rules
- Strict mode, no `any`, no non-null assertions without comment explaining why
- Zod schemas are the source of truth for runtime validation; infer TypeScript types from them
- `Result<T, E>` pattern for operations that can fail — no throwing for expected errors
- All async functions that can fail return `Promise<Result<T, AppError>>`

### Error handling
```typescript
// Use the AppError class from @mxdev/types
throw new AppError('RESOURCE_NOT_FOUND', 'Resource not found', { resourceId })
// Never: throw new Error('not found')
// Never: res.status(404).send('not found')
```

### Logging
```typescript
// Use the logger from @mxdev/api/src/logger — never console.log in production code
logger.info({ operationId, step: 'plan' }, 'Starting Terraform plan')
// Structured, JSON, with context objects always first
```

### Testing requirements
- Every service function has unit tests
- Every API route has integration tests (Supertest against a real test DB)
- Every adapter has tests against mocked cloud API responses
- E2E tests (Playwright) cover the critical paths: deploy flow, approval flow, rollback

---

## Profiles (resource abstraction layer)

Profiles live in `packages/types/src/profiles/`. They are the curated defaults that encode best practices.

```typescript
// Example: packages/types/src/profiles/compute.ts
export const computeProfiles: Record<string, ComputeProfile> = {
  'web-server-small': {
    description: 'Single web server, low traffic',
    aws: { instanceType: 't3.small', volumeSize: 20 },
    gcp: { machineType: 'e2-small', diskSizeGb: 20 },
    azure: { vmSize: 'Standard_B1s', osDiskSizeGb: 30 },
    aliyun: { instanceType: 'ecs.s2.small', systemDiskSize: 20 },
  },
  'web-server-medium': { ... },
  'postgres-small': { ... },
  'postgres-medium': { ... },
  'k8s-cluster-dev': { ... },
  'k8s-cluster-prod': { ... },
}
```

When `spec.mode === 'explicit'`, the `provider` block is passed directly to the Terraform resource without mapping. This is the escape hatch — always available, always documented in the UI.

---

## Phase Roadmap

### Phase 1 (build now)
- Web UI (Next.js) + REST API (Fastify)
- PostgreSQL state + job queue (pg-boss)
- SSO authentication (OIDC)
- Org / Team / Environment / Resource hierarchy
- Credential management via Vault (envelope encryption fallback)
- AWS adapter (EC2, RDS, VPC, EKS, S3)
- Terraform engine (HCL codegen, plan, apply, state)
- Ansible engine (playbook codegen, run)
- Cost estimation via Infracost
- Approval gate for production environments
- SSE live operation log stream
- Git snapshot of all generated IaC
- Immutable audit log
- Drift detection (scheduled)

### Phase 2
- GCP, Azure, Aliyun adapters
- CLI (`mxdev` binary via Bun)
- SCIM user provisioning
- Slack / email / PagerDuty notifications
- Rollback as first-class operation
- Environment promotion workflow (`promote --from staging --to prod`)
- Resource quotas per team
- Blast radius calculation
- Toolchain version pinning per operation
- mxdev health status page + metrics export

### Phase 3+
- GitHub integration (plan on PR, apply on merge)
- Policy-as-code (OPA / Sentinel)
- SOC 2 Type II readiness
- Data residency controls
- Multi-region deployment of mxdev itself
- Worker network isolation per cloud account

---

## Local Development

```bash
# Start all services
docker compose up -d          # postgres, vault (dev mode)
npm run dev                   # starts api, worker, web in parallel via Turborepo

# Run tests
npm run test                  # all packages
npm run test --filter=@mxdev/api   # single package

# Database
npm run db:migrate            # run pending migrations
npm run db:seed               # seed dev data (orgs, teams, users, provider accounts)

# Vault (dev mode — not for production)
# Dev Vault runs with a root token 'dev-root-token', no persistence
# Set VAULT_ADDR=http://localhost:8200 VAULT_TOKEN=dev-root-token
```

### Required environment variables
```bash
# packages/api/.env.local
DATABASE_URL=postgresql://mxdev:mxdev@localhost:5432/mxdev
VAULT_ADDR=http://localhost:8200
VAULT_TOKEN=dev-root-token
JWT_SECRET=dev-secret-change-in-production
SSO_CLIENT_ID=
SSO_CLIENT_SECRET=
SSO_ISSUER_URL=
INFRACOST_API_KEY=
GIT_SNAPSHOT_REPO_URL=        # org-level IaC snapshot repo
```

---

## What mxdev is NOT

- Not a PaaS. It does not manage application deployments, containers, or CI/CD pipelines.
- Not a Terraform Cloud replacement for teams that want to write HCL themselves (though GitHub integration in phase 2 moves toward that).
- Not a cost management platform. Cost estimation is pre-deploy only; ongoing cost tracking is out of scope.
- Not a monitoring platform. Resource health and application metrics are the responsibility of the cloud provider's native tools or the user's observability stack.
