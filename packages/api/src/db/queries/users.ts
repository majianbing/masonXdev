import { db } from '../client.js';

export interface DbUser {
  id: string;
  orgId: string;
  email: string;
  name: string;
  ssoSubject: string | null;
  role: string;
  createdAt: Date;
}

export async function getUserById(id: string): Promise<DbUser | null> {
  const rows = await db<DbUser[]>`
    SELECT id, org_id AS "orgId", email, name, sso_subject AS "ssoSubject", role, created_at AS "createdAt"
    FROM users WHERE id = ${id}
  `;
  return rows[0] ?? null;
}

export async function getUserByEmail(orgId: string, email: string): Promise<DbUser | null> {
  const rows = await db<DbUser[]>`
    SELECT id, org_id AS "orgId", email, name, sso_subject AS "ssoSubject", role, created_at AS "createdAt"
    FROM users WHERE org_id = ${orgId} AND email = ${email}
  `;
  return rows[0] ?? null;
}

export async function getUserByEmailAnyOrg(email: string): Promise<DbUser | null> {
  const rows = await db<DbUser[]>`
    SELECT id, org_id AS "orgId", email, name, sso_subject AS "ssoSubject", role, created_at AS "createdAt"
    FROM users WHERE email = ${email}
    LIMIT 1
  `;
  return rows[0] ?? null;
}
