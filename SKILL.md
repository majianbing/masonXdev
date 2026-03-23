---
name: mxdev
description: >
  Domain knowledge and code patterns for building mxdev — a cross-cloud
  infrastructure management platform. Use this skill for every task in this
  repository: writing adapters, API routes, UI components, database migrations,
  IaC engines, security-sensitive code, or tests. Always read this before
  writing any code in this project.
---

# mxdev Skill

This skill encodes the patterns, decisions, and rules that keep mxdev
consistent, secure, and production-grade. Read CLAUDE.md first for project
context. This file is for how-to-build-it; CLAUDE.md is what-we-are-building.

---

## 1. Before Writing Any Code

Ask yourself these four questions:

1. **Does this touch credentials?** → Read section 3 (Credential Rules) fully before proceeding.
2. **Does this touch production environments?** → Check that the approval gate is respected.
3. **Is this a long-running operation?** → It must be a job, not a synchronous HTTP handler.
4. **Does this add a new API endpoint?** → It needs permission checks, Zod validation, and integration tests.

If you skip any of these checks, the PR will be rejected.

---

## 2. Project Navigation

```
packages/types/src/
  index.ts              ← start here for all shared interfaces
  schemas/              ← Zod schemas (source of truth for validation)
  profiles/             ← resource profile definitions
  errors.ts             ← AppError class and error codes

packages/api/src/
  app.ts                ← Fastify app factory
  routes/               ← route handlers (thin layer only)
  services/             ← all business logic lives here
  db/                   ← postgres.js queries, migrations
  middleware/           ← auth, permission, audit middleware
  sse/                  ← SSE stream management
  logger.ts             ← structured logger with credential redaction

packages/worker/src/
  runner.ts             ← pg-boss worker setup and job dispatch
  jobs/                 ← one file per job type
  executor.ts           ← runs Terraform + Ansible subprocesses

packages/adapters/aws/src/
  index.ts              ← implements CloudAdapter interface
  resources/            ← one file per resource kind (compute.ts, database.ts, ...)
  profiles.ts           ← AWS profile → instance type mappings
  policy.ts             ← minimum IAM policy generator

packages/engines/terraform/src/
  codegen.ts            ← CloudResource → HCL string
  runner.ts             ← terraform subprocess wrapper (init/plan/apply)
  parser.ts             ← parse terraform plan JSON output
  state.ts              ← terraform state file management

packages/web/src/
  app/                  ← Next.js App Router pages
  components/           ← React components
    operations/         ← operation log stream, status badges
    resources/          ← resource form, resource card, drift badge
    environments/       ← environment overview, approval panel
  hooks/                ← useOperation (SSE), useResources, usePermission
  lib/
    api.ts              ← typed fetch wrapper for all API calls
```

---

## 3. Credential Rules (read every time)

These rules are absolute. No exceptions, no shortcuts.

### Storage
```typescript
// CORRECT — store only the vault reference
await db.providerAccounts.create({
  orgId,
  cloud,
  name,
  credentialRef: await vault.storeCredential(orgId, providerId, rawCredential),
  //             ^^ returns 'secret/mxdev/{orgId}/{providerId}' — never the value
});

// WRONG — never do this
await db.providerAccounts.create({ orgId, cloud, accessKeyId, secretAccessKey });
```

### Retrieval (worker only)
```typescript
// Only workers fetch credentials, only at job execution time
const credential = await vault.getCredential(account.credentialRef);
try {
  await runTerraform(credential, ...args);
} finally {
  credential.zero(); // zero memory after use
}
```

### Logging
```typescript
// logger.ts initializes pino with these redacted paths — never bypass
const REDACTED_PATHS = [
  'credential', 'accessKey', 'secretKey', 'apiKey', 'password',
  'token', 'privateKey', 'clientSecret', 'connectionString',
];
// If you add a new sensitive field name, add it here first.
```

### API responses
```typescript
// providerAccountsService.ts — always sanitize before returning
function sanitizeAccount(account: ProviderAccount): PublicProviderAccount {
  const { credentialRef: _, ...safe } = account;
  return { ...safe, hasCredential: true }; // confirm it exists, never expose ref
}
```

---

## 4. Operation Pattern (async jobs)

Every action that touches cloud infrastructure follows this exact pattern.
No exceptions for "quick" operations — even a describe call can hang.

### Route handler (thin)
```typescript
// routes/environments.ts
fastify.post('/:envId/resources', {
  preHandler: [authenticate, requirePermission('resource:create')],
  schema: { body: CreateResourceSchema },
}, async (req, reply) => {
  const operation = await operationsService.submitDeploy({
    environmentId: req.params.envId,
    spec: req.body,
    triggeredBy: req.user.id,
  });
  return reply.status(202).send({ data: { operationId: operation.id } });
});
// Note: 202 Accepted, not 201 Created. The resource doesn't exist yet.
```

### Service (enqueue job)
```typescript
// services/operations.ts
async function submitDeploy(input: DeployInput): Promise<Operation> {
  const operation = await db.operations.create({ ...input, status: 'queued' });
  await audit.log(input.triggeredBy, 'operation.submitted', 'operation', operation.id);
  await jobQueue.send('deploy', { operationId: operation.id });
  return operation;
}
```

### Worker job
```typescript
// worker/jobs/deploy.ts
async function deployJob({ operationId }: { operationId: string }) {
  const op = await db.operations.findById(operationId);

  // Acquire state lock — throws if environment is already locked
  await stateLock.acquire(op.environmentId);
  try {
    await emitEvent(operationId, 'step.started', { step: 'synthesize' });
    const iac = await synthesize(op);

    await emitEvent(operationId, 'step.started', { step: 'plan' });
    const plan = await terraformEngine.plan(iac);
    await db.operations.update(operationId, { planSummary: plan.summary });

    await emitEvent(operationId, 'step.completed', { step: 'plan' });

    // Check prod approval gate BEFORE apply
    const env = await db.environments.findById(op.environmentId);
    if (env.requireApproval) {
      await db.operations.update(operationId, { status: 'awaiting_approval' });
      await emitEvent(operationId, 'operation.awaiting_approval', {});
      return; // job ends here — resume job picks up after approval
    }

    await applyAndConfigure(op, iac, plan);
  } catch (err) {
    await db.operations.update(operationId, { status: 'failed', failureReason: err.message });
    await emitEvent(operationId, 'operation.failed', { error: err.message });
  } finally {
    await stateLock.release(op.environmentId);
  }
}
```

### SSE stream
```typescript
// routes/operations.ts
fastify.get('/:id/events', {
  preHandler: [authenticate, requirePermission('operation:read')],
}, async (req, reply) => {
  reply.raw.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
  });

  const send = (event: OperationEvent) => {
    reply.raw.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  // Send buffered past events first (client may reconnect mid-operation)
  const past = await db.operationEvents.findByOperation(req.params.id);
  past.forEach(send);

  // Subscribe to new events
  const unsub = eventBus.subscribe(req.params.id, send);
  req.socket.on('close', unsub);
});
```

---

## 5. Permission Checks

Every route that accesses org/team/environment-scoped data must call `assertPermission`.
Do not rely on filtering results — assert access before the query.

```typescript
// middleware/permission.ts
export function requirePermission(action: Action) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const resourceId = req.params.envId ?? req.params.teamId ?? req.params.orgId;
    await assertPermission(req.user, action, resourceId);
    // throws AppError('FORBIDDEN') if not allowed — caught by global error handler
  };
}

// Usage in routes — always as preHandler, never inline
preHandler: [authenticate, requirePermission('environment:deploy')]

// Permission matrix (assertPermission enforces this):
// resource:create     → team:member+
// resource:destroy    → team:admin+
// environment:deploy  → team:member+ (prod: team:admin+ OR has approval)
// operation:approve   → team:admin+
// provider-account:*  → org:admin only
// audit-log:read      → org:admin only
```

---

## 6. Database Patterns

Use postgres.js tagged templates. No ORM. No raw string concatenation.

```typescript
// db/resources.ts

// CORRECT — tagged template (safe, parameterized)
async function findByEnvironment(envId: string): Promise<Resource[]> {
  return db<Resource[]>`
    SELECT * FROM resources
    WHERE environment_id = ${envId}
      AND deleted_at IS NULL
    ORDER BY created_at DESC
  `;
}

// WRONG — never do this
db.query(`SELECT * FROM resources WHERE environment_id = '${envId}'`);

// Soft deletes — never hard delete resources or operations
async function deleteResource(id: string, deletedBy: string) {
  await db`
    UPDATE resources
    SET deleted_at = NOW(), deleted_by = ${deletedBy}
    WHERE id = ${id}
  `;
  await audit.log(deletedBy, 'resource.deleted', 'resource', id);
}

// Append-only tables — operation_events and audit_log have no update/delete queries
// If you find yourself writing UPDATE on these tables, stop and reconsider.
```

### Migrations
```
packages/api/src/db/migrations/
  0001_initial_schema.sql
  0002_add_drift_columns.sql
  ...
```
- One migration per logical change
- Always include a rollback comment at the top of the file
- Never modify an existing migration — add a new one
- Run `npm run db:migrate` to apply

---

## 7. Writing a Cloud Adapter

When adding a new adapter (e.g., GCP, Azure), follow this exact structure:

```typescript
// packages/adapters/gcp/src/index.ts
import type { CloudAdapter, CloudResource, SynthesisResult } from '@mxdev/types';

export class GcpAdapter implements CloudAdapter {
  readonly cloud = 'gcp' as const;

  synthesize(resource: CloudResource, ctx: SynthesisContext): SynthesisResult {
    // Dispatch to resource-kind-specific synthesizer
    switch (resource.kind) {
      case 'compute': return synthesizeCompute(resource, ctx);
      case 'database': return synthesizeDatabase(resource, ctx);
      // ...
      default:
        throw new AppError('UNSUPPORTED_RESOURCE_KIND',
          `GCP adapter does not support kind: ${resource.kind}`);
    }
  }

  validate(spec: ResourceSpec): ValidationResult {
    // Validate cloud-specific constraints (region exists, profile supported, etc.)
    // Return errors array — never throw from validate()
    const errors: ValidationError[] = [];
    if (!GCP_REGIONS.includes(spec.region)) {
      errors.push({ field: 'region', message: `Unknown GCP region: ${spec.region}` });
    }
    return { valid: errors.length === 0, errors };
  }

  resolveProfile(profile: string, region: string): ResolvedProfile | null {
    return gcpProfiles[profile] ?? null;
    // Return null (not throw) for unknown profiles — control plane handles fallback
  }

  async getActualState(resource: CloudResource, creds: CloudCredentials): Promise<ResourceState> {
    // Call GCP API with credentials — never store credentials, receive as parameter
  }

  getRequiredPolicy(scope: PolicyScope): string {
    // Return minimal IAM JSON for this adapter's operations
    // This is shown to the user in the UI when they add a provider account
  }
}
```

### Adapter test requirements
```typescript
// packages/adapters/gcp/src/__tests__/gcp-adapter.test.ts
describe('GcpAdapter', () => {
  it('synthesizes compute resource from profile', () => { ... });
  it('synthesizes compute resource from explicit spec', () => { ... });
  it('returns validation error for unknown region', () => { ... });
  it('returns null from resolveProfile for unknown profile', () => { ... });
  it('never logs credential values', () => { ... }); // spy on logger
});
```

---

## 8. Terraform Engine Patterns

```typescript
// engines/terraform/src/codegen.ts

// Generated HCL is stored in a temp directory per operation.
// The directory structure is:
//   /tmp/mxdev-ops/{operationId}/
//     main.tf
//     variables.tf
//     outputs.tf
//     terraform.tfvars.json   ← never contains credentials
//     backend.tf              ← remote state config (S3/GCS per environment)

// Credentials are injected as environment variables to the subprocess,
// NEVER written to files on disk.
function buildEnv(creds: CloudCredentials): NodeJS.ProcessEnv {
  switch (creds.cloud) {
    case 'aws': return {
      AWS_ACCESS_KEY_ID: creds.accessKeyId,
      AWS_SECRET_ACCESS_KEY: creds.secretAccessKey,
      AWS_REGION: creds.region,
    };
    // Never put these in a .tf file or tfvars file
  }
}

// subprocess wrapper
async function runTerraform(
  args: string[],
  workdir: string,
  env: NodeJS.ProcessEnv,
  onLog: (line: string) => void,
): Promise<{ exitCode: number }> {
  const proc = execa('terraform', args, {
    cwd: workdir,
    env: { ...process.env, ...env },
    all: true,
  });

  for await (const line of proc.all) {
    onLog(line); // streamed to SSE via emitEvent
  }

  // Credentials leave scope here — env object garbage collected
  return { exitCode: (await proc).exitCode };
}
```

---

## 9. Frontend Patterns

### Operation log stream hook
```typescript
// web/hooks/useOperation.ts
export function useOperation(operationId: string) {
  const [events, setEvents] = useState<OperationEvent[]>([]);
  const [status, setStatus] = useState<OperationStatus>('queued');

  useEffect(() => {
    const es = new EventSource(`/api/v1/operations/${operationId}/events`);
    es.onmessage = (e) => {
      const event: OperationEvent = JSON.parse(e.data);
      setEvents(prev => [...prev, event]);
      if (event.type === 'operation.completed') setStatus('completed');
      if (event.type === 'operation.failed') setStatus('failed');
      if (event.type === 'operation.awaiting_approval') setStatus('awaiting_approval');
    };
    return () => es.close();
  }, [operationId]);

  return { events, status };
}
```

### Permission-aware UI
```typescript
// web/hooks/usePermission.ts
// Never hide UI elements by checking user role in component state.
// Use this hook which calls GET /api/v1/me/permissions — server is the source of truth.
export function usePermission(action: Action, resourceId: string): boolean {
  const { data } = useSWR(`/api/v1/me/permissions/${action}/${resourceId}`, fetcher);
  return data?.allowed ?? false;
}

// Usage
const canApprove = usePermission('operation:approve', operation.environmentId);
return canApprove ? <ApproveButton /> : null;
```

### Resource form
```typescript
// The resource form has two modes: Profile (simple) and Explicit (advanced).
// Profile mode is the default — users pick a profile name from a dropdown.
// Explicit mode shows a raw JSON editor for the provider block.
// Never make Explicit mode hard to reach — it's the escape hatch.
```

---

## 10. Audit Log Usage

Every sensitive action must be logged. Use the helper — never write to `audit_log` directly.

```typescript
import { audit } from '@mxdev/api/src/services/audit';

// Correct usage
await audit.log(req.user.id, 'provider_account.accessed', 'provider_account', accountId, {
  ip: req.ip,
  userAgent: req.headers['user-agent'],
  jobId: context.jobId, // if triggered by a worker job
});

// Actions that MUST be audit logged (non-exhaustive):
// user.login, user.logout, user.invited, user.removed
// provider_account.created, provider_account.accessed, provider_account.deleted
// credential.accessed   ← every time vault.getCredential() is called
// operation.submitted, operation.approved, operation.rejected
// resource.destroyed
// permission.changed
// approval_gate.bypassed  ← break-glass access
```

---

## 11. Error Codes

Use codes from `@mxdev/types/src/errors.ts`. Add new codes there — never invent inline strings.

```typescript
// Common codes
'UNAUTHORIZED'           // not authenticated
'FORBIDDEN'              // authenticated but not permitted
'NOT_FOUND'              // resource does not exist or is not visible to this user
'VALIDATION_ERROR'       // Zod schema failure — include details
'OPERATION_IN_PROGRESS'  // state lock held — another operation is running
'AWAITING_APPROVAL'      // prod operation needs team:admin approval
'CREDENTIAL_ERROR'       // vault fetch failed or credential invalid
'CLOUD_API_ERROR'        // upstream cloud API returned an error
'IaC_SYNTHESIS_ERROR'    // adapter failed to generate HCL/playbook
'PLAN_FAILED'            // terraform plan exited non-zero
'APPLY_FAILED'           // terraform apply exited non-zero
'DRIFT_DETECTED'         // actual state differs from desired state
'UNSUPPORTED_RESOURCE_KIND' // adapter doesn't support this resource kind
```

---

## 12. Testing Checklist

Before marking any task complete, verify:

- [ ] Unit tests for all new service functions
- [ ] Integration tests for all new API routes (Supertest + test database)
- [ ] Adapter tests with mocked cloud API responses
- [ ] No credentials appear in any test fixture, snapshot, or log output
- [ ] Permission tests: verify that a team:member cannot perform team:admin actions
- [ ] SSE stream test: verify events arrive in correct order for the operation lifecycle
- [ ] Audit log test: verify sensitive actions produce audit entries
- [ ] `npm run test` passes in CI (no flaky async tests — always await properly)

---

## 13. Common Mistakes to Avoid

| Mistake | Correct pattern |
|---|---|
| `console.log(credential)` | Never log credential objects |
| `res.send(providerAccount)` | Always sanitize via `sanitizeAccount()` first |
| Synchronous cloud API call in route handler | Submit as job, return `operationId` |
| `UPDATE audit_log` | audit_log is append-only — no updates |
| Hardcoded region strings | Import `AWS_REGIONS` / `GCP_REGIONS` from `@mxdev/types` |
| `throw new Error('not found')` | `throw new AppError('NOT_FOUND', ...)` |
| Permission check in UI only | Always enforce at API layer via `requirePermission` |
| Two concurrent applies to same env | Always acquire `stateLock` before apply |
| Credential in terraform .tfvars file | Inject via subprocess environment variables only |
| `any` type | Fix the type — never suppress with `any` |
