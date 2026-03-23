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
import { AppError } from '@mxdev/types';

export class AzureAdapter implements CloudAdapter {
  readonly cloud: CloudProvider = 'azure';

  synthesize(_resource: CloudResource, _ctx: SynthesisContext): SynthesisResult {
    throw new AppError('UNSUPPORTED_RESOURCE_KIND', 'Azure adapter not yet implemented');
  }

  async getActualState(
    _resource: CloudResource,
    _credentials: CloudCredentials,
  ): Promise<ResourceState> {
    throw new AppError('UNSUPPORTED_RESOURCE_KIND', 'Azure adapter not yet implemented');
  }

  validate(_spec: ResourceSpec): ValidationResult {
    return { valid: false, errors: [{ field: 'cloud', message: 'Azure adapter not yet implemented' }] };
  }

  resolveProfile(_profile: string, _region: string): ResolvedProfile | null {
    return null;
  }

  getRequiredPolicy(_scope: PolicyScope): string {
    return '{}';
  }
}
