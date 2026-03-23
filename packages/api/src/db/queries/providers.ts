import { db } from '../client.js';

export interface DbProviderAccount {
  id: string;
  orgId: string;
  cloud: string;
  name: string;
  region: string;
  credentialRef: string;
  credentialType: string;
  lastRotatedAt: Date | null;
  createdAt: Date;
}

export async function getProviderAccountsByOrg(orgId: string): Promise<DbProviderAccount[]> {
  return db<DbProviderAccount[]>`
    SELECT id, org_id AS "orgId", cloud, name, region,
           credential_ref AS "credentialRef", credential_type AS "credentialType",
           last_rotated_at AS "lastRotatedAt", created_at AS "createdAt"
    FROM provider_accounts WHERE org_id = ${orgId}
    ORDER BY created_at ASC
  `;
}

export async function createProviderAccount(params: {
  orgId: string;
  cloud: string;
  name: string;
  region: string;
  credentialRef: string;
  credentialType: string;
}): Promise<DbProviderAccount> {
  const rows = await db<DbProviderAccount[]>`
    INSERT INTO provider_accounts (org_id, cloud, name, region, credential_ref, credential_type)
    VALUES (${params.orgId}, ${params.cloud}, ${params.name}, ${params.region},
            ${params.credentialRef}, ${params.credentialType})
    RETURNING id, org_id AS "orgId", cloud, name, region,
              credential_ref AS "credentialRef", credential_type AS "credentialType",
              last_rotated_at AS "lastRotatedAt", created_at AS "createdAt"
  `;
  return rows[0]!;
}
