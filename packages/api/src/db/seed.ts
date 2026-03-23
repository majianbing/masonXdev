import { db } from './client.js';

async function seed() {
  console.log('Seeding development data...\n');

  // ── Organization ──────────────────────────────────────────────────────────
  const [org] = await db`
    INSERT INTO organizations (name, slug)
    VALUES ('Acme Corp', 'acme')
    ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
    RETURNING id, slug
  `;
  console.log(`✓ Organization: ${org.slug} (${org.id})`);

  // ── Team ──────────────────────────────────────────────────────────────────
  const [team] = await db`
    INSERT INTO teams (org_id, name, slug)
    VALUES (${org.id}, 'Platform', 'platform')
    ON CONFLICT (org_id, slug) DO UPDATE SET name = EXCLUDED.name
    RETURNING id, slug
  `;
  console.log(`✓ Team: ${team.slug} (${team.id})`);

  // ── Users ─────────────────────────────────────────────────────────────────
  const [adminUser] = await db`
    INSERT INTO users (org_id, email, name, role)
    VALUES (${org.id}, 'admin@acme.dev', 'Admin User', 'org:admin')
    ON CONFLICT (org_id, email) DO UPDATE SET name = EXCLUDED.name, role = EXCLUDED.role
    RETURNING id, email
  `;
  console.log(`✓ User (org:admin): ${adminUser.email} (${adminUser.id})`);

  const [memberUser] = await db`
    INSERT INTO users (org_id, email, name, role)
    VALUES (${org.id}, 'dev@acme.dev', 'Dev User', 'team:member')
    ON CONFLICT (org_id, email) DO UPDATE SET name = EXCLUDED.name
    RETURNING id, email
  `;
  console.log(`✓ User (team:member): ${memberUser.email} (${memberUser.id})`);

  // ── Team memberships ──────────────────────────────────────────────────────
  await db`
    INSERT INTO team_memberships (user_id, team_id, role)
    VALUES
      (${adminUser.id},  ${team.id}, 'team:admin'),
      (${memberUser.id}, ${team.id}, 'team:member')
    ON CONFLICT (user_id, team_id) DO UPDATE SET role = EXCLUDED.role
  `;
  console.log(`✓ Team memberships set`);

  // ── Provider account (placeholder — no real credentials) ──────────────────
  const credentialRef = `secret/mxdev/${org.id}/dev-aws`;

  await db`
    INSERT INTO provider_accounts (org_id, cloud, name, region, credential_ref, credential_type)
    VALUES (${org.id}, 'aws', 'AWS Dev Account', 'us-east-1', ${credentialRef}, 'access_key')
    ON CONFLICT (org_id, cloud, name) DO NOTHING
  `;
  const [pa] = await db<{ id: string; name: string }[]>`
    SELECT id, name FROM provider_accounts WHERE org_id = ${org.id} AND cloud = 'aws' LIMIT 1
  `;
  console.log(`✓ Provider account: ${pa.name} (${pa.id})`);

  // ── Environments ──────────────────────────────────────────────────────────
  const environments = [
    { name: 'dev',     tier: 'dev',     requireApproval: false },
    { name: 'staging', tier: 'staging', requireApproval: false },
    { name: 'prod',    tier: 'prod',    requireApproval: true  },
  ];

  for (const env of environments) {
    const [row] = await db`
      INSERT INTO environments (team_id, name, tier, provider_account_id, require_approval)
      VALUES (
        ${team.id},
        ${env.name},
        ${env.tier},
        ${pa.id},
        ${env.requireApproval}
      )
      ON CONFLICT (team_id, name) DO UPDATE
        SET tier = EXCLUDED.tier, require_approval = EXCLUDED.require_approval
      RETURNING id, name, tier
    `;
    console.log(`✓ Environment: ${row.name} (${row.tier}) — ${row.id}`);
  }

  console.log('\nSeed complete.');
  console.log('\nDev credentials:');
  console.log('  admin@acme.dev  — org:admin / team:admin');
  console.log('  dev@acme.dev    — team:member');
  console.log('  (password auth not yet implemented — use SSO or a dev JWT)');
}

seed()
  .catch((err) => {
    console.error('\nSeed failed:', err);
    process.exit(1);
  })
  .finally(() => db.end());
