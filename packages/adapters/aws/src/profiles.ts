import { computeProfiles, databaseProfiles, k8sProfiles } from '@mxdev/types';
import type { ResolvedProfile } from '@mxdev/types';

export function resolveAwsProfile(profile: string): ResolvedProfile | null {
  if (profile in computeProfiles) {
    const p = computeProfiles[profile];
    return p ? { ...p.aws } : null;
  }
  if (profile in databaseProfiles) {
    const p = databaseProfiles[profile];
    return p ? { ...p.aws } : null;
  }
  if (profile in k8sProfiles) {
    const p = k8sProfiles[profile];
    return p ? { ...p.aws } : null;
  }
  return null;
}
