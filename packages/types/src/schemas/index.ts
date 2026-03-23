import { z } from 'zod';

// ── Primitive schemas ─────────────────────────────────────────────────────────

export const CloudProviderSchema = z.enum(['aws', 'gcp', 'azure', 'aliyun']);

export const ResourceKindSchema = z.enum([
  'compute',
  'database',
  'network',
  'storage',
  'k8s',
  'queue',
  'cdn',
]);

export const EnvironmentTierSchema = z.enum(['dev', 'staging', 'prod']);

export const OperationStatusSchema = z.enum([
  'queued',
  'planning',
  'awaiting_approval',
  'applying',
  'configuring',
  'completed',
  'failed',
  'rolled_back',
]);

// ── Spec schemas ──────────────────────────────────────────────────────────────

export const ProfileSpecSchema = z.object({
  mode: z.literal('profile'),
  profile: z.string().min(1),
  cloud: CloudProviderSchema,
  region: z.string().min(1),
});

export const ExplicitSpecSchema = z.object({
  mode: z.literal('explicit'),
  cloud: CloudProviderSchema,
  region: z.string().min(1),
  provider: z.record(z.unknown()),
});

export const ResourceSpecSchema = z.discriminatedUnion('mode', [
  ProfileSpecSchema,
  ExplicitSpecSchema,
]);

// ── Resource schemas ──────────────────────────────────────────────────────────

export const CreateResourceInputSchema = z.object({
  kind: ResourceKindSchema,
  name: z
    .string()
    .min(1)
    .max(63)
    .regex(/^[a-z0-9-]+$/, 'Name must be lowercase alphanumeric with hyphens'),
  tags: z.record(z.string()).default({}),
  spec: ResourceSpecSchema,
});

export type CreateResourceInput = z.infer<typeof CreateResourceInputSchema>;

// ── Environment schemas ───────────────────────────────────────────────────────

export const CreateEnvironmentInputSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(63)
    .regex(/^[a-z0-9-]+$/),
  tier: EnvironmentTierSchema,
  providerAccountId: z.string().uuid(),
  gitRepoUrl: z.string().url().optional(),
  requireApproval: z.boolean().optional(),
});

export type CreateEnvironmentInput = z.infer<typeof CreateEnvironmentInputSchema>;

// ── Organization & team schemas ───────────────────────────────────────────────

export const CreateTeamInputSchema = z.object({
  name: z.string().min(1).max(100),
  slug: z
    .string()
    .min(1)
    .max(50)
    .regex(/^[a-z0-9-]+$/),
});

export type CreateTeamInput = z.infer<typeof CreateTeamInputSchema>;

// ── Provider account schemas ──────────────────────────────────────────────────

export const CreateProviderAccountInputSchema = z.object({
  cloud: CloudProviderSchema,
  name: z.string().min(1).max(100),
  region: z.string().min(1),
  credentialType: z.enum(['access_key', 'role_arn', 'service_account']),
  // raw credential — validated, encrypted, then discarded; never stored
  credential: z.record(z.string()),
});

export type CreateProviderAccountInput = z.infer<
  typeof CreateProviderAccountInputSchema
>;

// ── Pagination ────────────────────────────────────────────────────────────────

export const PaginationQuerySchema = z.object({
  after: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;
