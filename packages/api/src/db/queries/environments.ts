import { db } from '../client.js';

export interface DbEnvironment {
  id: string;
  teamId: string;
  name: string;
  tier: string;
  providerAccountId: string;
  gitRepoUrl: string | null;
  requireApproval: boolean;
  createdAt: Date;
}

export async function getEnvironmentsByTeam(teamId: string): Promise<DbEnvironment[]> {
  return db<DbEnvironment[]>`
    SELECT id, team_id AS "teamId", name, tier, provider_account_id AS "providerAccountId",
           git_repo_url AS "gitRepoUrl", require_approval AS "requireApproval", created_at AS "createdAt"
    FROM environments WHERE team_id = ${teamId}
    ORDER BY created_at ASC
  `;
}

export async function getEnvironmentById(id: string): Promise<DbEnvironment | null> {
  const rows = await db<DbEnvironment[]>`
    SELECT id, team_id AS "teamId", name, tier, provider_account_id AS "providerAccountId",
           git_repo_url AS "gitRepoUrl", require_approval AS "requireApproval", created_at AS "createdAt"
    FROM environments WHERE id = ${id}
  `;
  return rows[0] ?? null;
}

export async function createEnvironment(params: {
  teamId: string;
  name: string;
  tier: string;
  providerAccountId: string;
  requireApproval: boolean;
}): Promise<DbEnvironment> {
  const rows = await db<DbEnvironment[]>`
    INSERT INTO environments (team_id, name, tier, provider_account_id, require_approval)
    VALUES (${params.teamId}, ${params.name}, ${params.tier}, ${params.providerAccountId}, ${params.requireApproval})
    RETURNING id, team_id AS "teamId", name, tier, provider_account_id AS "providerAccountId",
              git_repo_url AS "gitRepoUrl", require_approval AS "requireApproval", created_at AS "createdAt"
  `;
  return rows[0]!;
}

export async function getTeamOrgId(teamId: string): Promise<string | null> {
  const rows = await db<{ orgId: string }[]>`
    SELECT org_id AS "orgId" FROM teams WHERE id = ${teamId}
  `;
  return rows[0]?.orgId ?? null;
}
