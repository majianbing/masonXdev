# mxdev

**Ship infrastructure. Not YAML.**

mxdev is a production-grade, open-source Internal Developer Platform (IDP) for cross-cloud infrastructure management. Give your engineering team a single Web UI and REST API to provision, configure, monitor, and destroy cloud resources across AWS, GCP, Azure, and Alibaba Cloud — without writing Terraform or Ansible directly.

- Encode best practices as **profiles** (`web-server-small`, `postgres-medium`, `k8s-cluster-prod`)
- Enforce **approval gates** for production environments
- Every operation is **async, streamed, and auditable**
- Credentials never touch your database — stored in **HashiCorp Vault**

---

## Table of Contents

- [Architecture overview](#architecture-overview)
- [Prerequisites](#prerequisites)
- [Quickstart](#quickstart)
- [Dev accounts](#dev-accounts)
- [API reference](#api-reference)
- [Project structure](#project-structure)
- [Configuration](#configuration)
- [Running tests](#running-tests)
- [How operations work](#how-operations-work)
- [Adding a cloud provider](#adding-a-cloud-provider)
- [Roadmap](#roadmap)

---

## Architecture overview

```
Browser / API client
  → POST /api/v1/environments/:envId/apply   (submit intent, returns operationId)
  → GET  /api/v1/operations/:id/events       (SSE stream of live logs)

API server (Fastify)  →  pg-boss job queue  →  Worker process
                                                  ↓
                                          Terraform / Ansible subprocess
                                                  ↓
                                          Cloud provider API
```

No operation that touches cloud infrastructure ever blocks an HTTP response. Every such action is a background job. The HTTP layer only submits and streams.

---

## Prerequisites

| Tool | Version |
|---|---|
| Node.js | >= 20 |
| npm | >= 10 |
| Docker + Docker Compose | v2 |
| Terraform | >= 1.8 (on `PATH` for workers) |
| Ansible | >= 2.16 (optional, for configuration jobs) |

> **Port note:** Docker PostgreSQL is mapped to **5433** (not 5432) to avoid conflicts with a locally-installed Postgres instance. All `DATABASE_URL` defaults already use 5433.

---

## Quickstart

### 1. Clone and install

```bash
git clone https://github.com/masonxdev/mxdev.git
cd mxdev
npm install
```

### 2. Start infrastructure services

```bash
docker compose up -d postgres vault
```

This starts:
- **PostgreSQL 16** on `localhost:5433`
- **HashiCorp Vault** (dev mode) on `localhost:8200` — root token `dev-root-token`

### 3. Configure environment variables

The repo ships with pre-filled `.env.example` that works for local dev:

```bash
# Copy for API
cp .env.example packages/api/.env.local

# Copy for worker
cp .env.example packages/worker/.env.local
```

All defaults work out of the box. The only optional fields are:
- `SSO_*` — skip for local dev; use the dev-login UI instead
- `INFRACOST_API_KEY` — skip to disable cost estimates
- `GIT_SNAPSHOT_REPO_URL` — skip to disable IaC Git snapshots

### 4. Run database migrations

```bash
npm run db:migrate
```

Creates all tables: `organizations`, `teams`, `users`, `team_memberships`, `provider_accounts`, `environments`, `resources`, `operations`, `operation_events`, `audit_log`.

### 5. Seed development data

```bash
npm run db:seed
```

Creates:

| Resource | Value |
|---|---|
| Organization | `acme` |
| Team | `platform` |
| Environment (dev) | `dev` tier, no approval required |
| Environment (staging) | `staging` tier, no approval required |
| Environment (prod) | `prod` tier, **approval required** |
| Provider account | AWS Dev Account (`us-east-1`) |
| User — admin | `admin@acme.dev` — `org:admin` / `team:admin` |
| User — developer | `dev@acme.dev` — `team:member` |

### 6. Start all services

```bash
npm run dev
```

Turborepo starts all packages in parallel:

| Service | URL |
|---|---|
| **Web UI** | http://localhost:3000 |
| **API** | http://localhost:3001/api/v1 |
| **Vault UI** | http://localhost:8200/ui (token: `dev-root-token`) |

### 7. Sign in

Open **http://localhost:3000/login** and click one of the dev accounts. A JWT is stored in `localStorage` and you are redirected to the dashboard.

No password — dev-login is a local-only shortcut that returns a signed JWT for any seeded user. In production, sign-in goes through OIDC/SAML SSO.

---

## Dev accounts

| Email | Role | Can do |
|---|---|---|
| `admin@acme.dev` | `org:admin` / `team:admin` | Everything: manage providers, approve prod operations, view audit log |
| `dev@acme.dev` | `team:member` | Deploy resources, view state — cannot approve prod operations or manage providers |

To get a token directly (for `curl` testing):

```bash
curl -s -X POST http://localhost:3001/api/v1/auth/dev-login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@acme.dev"}' | jq .data.token
```

---

## API reference

All routes are under `http://localhost:3001/api/v1`. Every protected route requires `Authorization: Bearer <token>`.

### Auth

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/auth/dev-login` | — | Dev-only: returns JWT for a seeded user by email |
| `GET` | `/me` | ✓ | Current user + primary team ID |

### Environments

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/teams/:teamId/environments` | ✓ | List environments |
| `POST` | `/teams/:teamId/environments` | ✓ | Create environment |
| `GET` | `/environments/:envId` | ✓ | Get environment |
| `GET` | `/environments/:envId/resources` | ✓ | List resources |
| `POST` | `/environments/:envId/resources` | ✓ | Create resource → returns `{ operationId }` |
| `DELETE` | `/environments/:envId/resources/:id` | ✓ | Destroy resource → returns `{ operationId }` |
| `POST` | `/environments/:envId/plan` | ✓ | Queue plan operation |
| `POST` | `/environments/:envId/apply` | ✓ | Queue apply operation |
| `POST` | `/environments/:envId/rollback` | ✓ | Queue rollback operation |
| `POST` | `/environments/:envId/drift-check` | ✓ | Queue drift-check |
| `GET` | `/environments/:envId/operations` | ✓ | Paginated operation history |

### Operations

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/operations` | ✓ | Global paginated operation list |
| `GET` | `/operations/:id` | ✓ | Get operation |
| `GET` | `/operations/:id/events` | ✓ | **SSE stream** — live log and step events |
| `POST` | `/operations/:id/approve` | `team:admin` | Approve awaiting-approval operation |
| `POST` | `/operations/:id/reject` | `team:admin` | Reject operation |

### Settings

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/provider-accounts` | `org:admin` | List provider accounts |
| `POST` | `/provider-accounts` | `org:admin` | Add provider account |
| `GET` | `/audit-log` | `org:admin` | Immutable audit log (paginated) |

### Pagination

All list endpoints support cursor-based pagination:

```
GET /api/v1/operations?limit=20&after=<cursor>
```

Response envelope:
```json
{ "data": [...], "meta": { "cursor": "<next-cursor>" } }
```

---

## Project structure

```
mxdev/
├── packages/
│   ├── types/              # @mxdev/types   — shared interfaces, Zod schemas, profiles
│   ├── api/                # @mxdev/api     — Fastify REST API (all Phase 1 routes)
│   │   └── src/
│   │       ├── routes/     # auth, environments, operations, providers, audit
│   │       ├── middleware/ # JWT auth hook
│   │       ├── db/
│   │       │   ├── client.ts
│   │       │   ├── migrate.ts
│   │       │   ├── seed.ts
│   │       │   ├── migrations/
│   │       │   └── queries/   # typed postgres.js helpers per domain
│   │       └── lib/        # jwt.ts, audit.ts
│   ├── worker/             # @mxdev/worker  — pg-boss background job executor
│   ├── web/                # @mxdev/web     — Next.js 14 frontend
│   │   └── src/
│   │       ├── app/        # App Router pages
│   │       │   ├── (app)/  # Authenticated shell (sidebar + layout)
│   │       │   │   ├── dashboard/
│   │       │   │   ├── environments/[envId]/
│   │       │   │   ├── operations/[operationId]/
│   │       │   │   └── settings/providers|audit/
│   │       │   └── login/
│   │       ├── components/
│   │       │   ├── layout/    # AppShell, Sidebar, TopBar
│   │       │   ├── ui/        # Badge, Button, Card, Skeleton, EmptyState
│   │       │   ├── dashboard/ # EnvironmentCard, RecentOperations
│   │       │   ├── environment/ # ResourceList, OperationHistory
│   │       │   └── operation/   # LiveLogStream, PlanDiff, CostEstimatePanel, ApprovalPanel
│   │       ├── hooks/      # useCurrentUser, useOperation (SSE), useOperations, useResources, …
│   │       └── lib/        # api.ts (typed fetch), format.ts, constants.ts
│   ├── adapters/
│   │   └── aws/            # @mxdev/adapter-aws — EC2, RDS, VPC, EKS, S3
│   ├── engines/
│   │   ├── terraform/      # @mxdev/engine-terraform — HCL codegen + subprocess
│   │   └── ansible/        # @mxdev/engine-ansible   — playbook codegen + subprocess
│   ├── infracost/          # @mxdev/infracost — pre-deploy cost estimation
│   ├── vault/              # @mxdev/vault     — Vault credential storage/retrieval
│   └── cli/                # mxdev            — Commander.js CLI (phase 2)
├── .env.example
├── turbo.json
├── tsconfig.base.json
├── docker-compose.yml
└── package.json
```

---

## Configuration

All configuration is via environment variables. See `.env.example` for the full list.

| Variable | Package | Description |
|---|---|---|
| `DATABASE_URL` | api, worker | PostgreSQL connection string (default: port **5433**) |
| `VAULT_ADDR` | api, worker | Vault server URL |
| `VAULT_TOKEN` | api, worker | Vault root/service token |
| `JWT_SECRET` | api | Secret for signing JWTs — **change in production** |
| `SSO_CLIENT_ID` | api | OIDC client ID (optional for local dev) |
| `SSO_CLIENT_SECRET` | api | OIDC client secret |
| `SSO_ISSUER_URL` | api | OIDC issuer (e.g. Okta, Auth0) |
| `INFRACOST_API_KEY` | api | Infracost API key (optional) |
| `GIT_SNAPSHOT_REPO_URL` | worker | Git repo for IaC snapshots per org (optional) |
| `NEXT_PUBLIC_API_URL` | web | Override API base URL (default: `http://localhost:3001/api/v1`) |

---

## Running tests

```bash
# All packages
npm run test

# Single package
npm run test --workspace=packages/api
npm run test --workspace=packages/adapters/aws

# Type-check only (no build)
npm run typecheck
```

Tests use **Vitest**. API integration tests run against a real PostgreSQL instance (`DATABASE_URL` or `TEST_DATABASE_URL`). No mocking the database.

---

## How operations work

Every cloud action follows the same async lifecycle:

```
1.  POST /api/v1/environments/:envId/resources
      → validates spec, creates resource row, returns { operationId }

2.  GET /api/v1/operations/:id/events          (SSE — connect immediately)
      ← step.started   { step: "synthesize" }
      ← step.completed { step: "synthesize" }
      ← step.started   { step: "plan" }
      ← log            { message: "aws_vpc.main: Refreshing state..." }
      ← step.completed { step: "plan", summary: { toAdd: 2, toChange: 0, toDestroy: 0 } }

3.  If environment.tier === "prod":
      ← operation.awaiting_approval {}
      → POST /api/v1/operations/:id/approve    (team:admin only)

4.  Worker resumes:
      ← step.started   { step: "apply" }
      ← log            { message: "aws_vpc.main: Creating..." }
      ← log            { message: "aws_vpc.main: Creation complete after 12s" }
      ← step.completed { step: "apply" }
      ← operation.completed { resourceIds: [...] }
```

Credentials are fetched from Vault at job execution time, injected as subprocess environment variables, and zeroed from memory after use. They never appear in logs, database rows, or API responses.

---

## Adding a cloud provider

Implement the `CloudAdapter` interface from `@mxdev/types`:

```typescript
import type { CloudAdapter, CloudResource, SynthesisContext, SynthesisResult } from '@mxdev/types';

export class MyCloudAdapter implements CloudAdapter {
  readonly cloud = 'gcp' as const;

  synthesize(resource: CloudResource, ctx: SynthesisContext): SynthesisResult {
    // Return HCL files and/or Ansible artifacts
  }

  validate(spec: ResourceSpec): ValidationResult {
    // Return errors array — never throw
  }

  resolveProfile(profile: string, region: string): ResolvedProfile | null {
    // Map profile name → cloud-specific values, or null if unknown
  }

  async getActualState(resource: CloudResource, creds: CloudCredentials): Promise<ResourceState> {
    // Query the cloud API — creds.zero() is the caller's responsibility
  }

  getRequiredPolicy(scope: PolicyScope): string {
    // Return minimal IAM JSON shown to users in the UI
  }
}
```

Then register the adapter in `packages/worker/src/runner.ts` alongside the AWS adapter.

See `packages/adapters/aws/src/index.ts` for a complete reference implementation.

---

## Roadmap

### Phase 1 — complete
- [x] Monorepo structure (npm workspaces + Turborepo), shared types, profiles
- [x] PostgreSQL 16 schema + migrations (`organizations` → `audit_log`)
- [x] Fastify REST API — auth, environments, resources, operations, providers, audit log
- [x] Dev login UI (`/login`) — instant JWT for seeded users, no SSO required locally
- [x] pg-boss worker — deploy/destroy/drift-check jobs with state locking
- [x] AWS adapter — EC2, RDS, VPC, EKS, S3 HCL codegen
- [x] Terraform engine — HCL codegen, plan, apply, subprocess wrapper
- [x] Ansible engine — playbook + inventory codegen, subprocess wrapper
- [x] HashiCorp Vault credential management (envelope encryption)
- [x] SSE live log streaming (`/operations/:id/events`)
- [x] Prod approval gate (`awaiting_approval` → approve/reject)
- [x] Immutable audit log (login, credential access, approvals, destroys)
- [x] Next.js 14 web UI — dashboard, environment detail, operation detail, settings
- [x] Cursor-based pagination on all list endpoints
- [ ] Infracost pre-deploy cost estimation (API integration scaffolded, key needed)
- [ ] Drift detection scheduled job (schema + worker stub ready)
- [ ] SSO (OIDC/SAML) — dev-login only for now

### Phase 2
- [ ] GCP, Azure, Aliyun adapters
- [ ] `mxdev` CLI binary (Commander.js)
- [ ] Slack / email / PagerDuty notifications
- [ ] Environment promotion workflow (`promote --from staging --to prod`)
- [ ] Resource quotas per team

### Phase 3+
- [ ] GitHub integration (plan on PR, apply on merge)
- [ ] Policy-as-code (OPA / Sentinel)
- [ ] SOC 2 Type II readiness

---

## Contributing

1. Read `CLAUDE.md` for the full project spec and domain model.
2. Read `SKILL.md` for code patterns, security rules, and the pre-PR checklist.
3. Every PR must pass `npm run typecheck && npm run test`.
4. No `any`. No credentials in logs. No synchronous cloud calls in route handlers.

---

## License

Apache 2.0
