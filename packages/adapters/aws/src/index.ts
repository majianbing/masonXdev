import type {
  CloudAdapter,
  CloudCredentials,
  CloudProvider,
  CloudResource,
  PolicyScope,
  ResourceSpec,
  ResourceState,
  ResolvedProfile,
  SynthesisContext,
  SynthesisResult,
  ValidationResult,
} from '@mxdev/types';
import { AppError, AWS_REGIONS } from '@mxdev/types';
import { resolveAwsProfile } from './profiles.js';
import { getRequiredPolicy } from './policy.js';
import { synthesizeCompute } from './resources/compute.js';
import { synthesizeDatabase } from './resources/database.js';
import { synthesizeNetwork } from './resources/network.js';
import { synthesizeStorage } from './resources/storage.js';
import { synthesizeK8s } from './resources/k8s.js';

export class AwsAdapter implements CloudAdapter {
  readonly cloud: CloudProvider = 'aws';

  synthesize(resource: CloudResource, ctx: SynthesisContext): SynthesisResult {
    switch (resource.kind) {
      case 'compute':  return synthesizeCompute(resource, ctx);
      case 'database': return synthesizeDatabase(resource, ctx);
      case 'network':  return synthesizeNetwork(resource, ctx);
      case 'storage':  return synthesizeStorage(resource, ctx);
      case 'k8s':      return synthesizeK8s(resource, ctx);
      default:
        throw new AppError(
          'UNSUPPORTED_RESOURCE_KIND',
          `AWS adapter does not support kind: ${resource.kind}`,
          { kind: resource.kind },
        );
    }
  }

  async getActualState(
    _resource: CloudResource,
    _credentials: CloudCredentials,
  ): Promise<ResourceState> {
    // Phase 1: state is read from Terraform state file, not queried live.
    // Live AWS API queries are wired in phase 2.
    return { exists: true, raw: {}, fetchedAt: new Date() };
  }

  validate(spec: ResourceSpec): ValidationResult {
    const errors: Array<{ field: string; message: string }> = [];

    if (!(AWS_REGIONS as readonly string[]).includes(spec.region)) {
      errors.push({ field: 'region', message: `Unknown AWS region: ${spec.region}` });
    }

    if (spec.mode === 'profile' && resolveAwsProfile(spec.profile) === null) {
      errors.push({ field: 'spec.profile', message: `Unknown profile: ${spec.profile}` });
    }

    return { valid: errors.length === 0, errors };
  }

  resolveProfile(profile: string, _region: string): ResolvedProfile | null {
    return resolveAwsProfile(profile);
  }

  getRequiredPolicy(scope: PolicyScope): string {
    return getRequiredPolicy(scope);
  }
}
