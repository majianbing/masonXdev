'use client';

import { useCurrentUser } from './useCurrentUser';
import type { Action } from '@mxdev/types';

const ORG_ADMIN_ONLY: Action[] = ['provider-account:manage', 'audit-log:read'];
const TEAM_ADMIN_PLUS: Action[] = ['operation:approve', 'resource:destroy'];

export function usePermission(action: Action): boolean {
  const { user } = useCurrentUser();
  if (!user) return false;

  if (ORG_ADMIN_ONLY.includes(action)) {
    return user.role === 'org:admin';
  }

  if (TEAM_ADMIN_PLUS.includes(action)) {
    return user.role === 'org:admin' || user.role === 'team:admin';
  }

  // team:member and above can do everything else
  return true;
}
