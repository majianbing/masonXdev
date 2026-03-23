-- Rollback: DROP TABLE IF EXISTS audit_log, operation_events, operations, resources,
--   environments, provider_accounts, team_memberships, users, teams, organizations,
--   schema_migrations CASCADE;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version     TEXT PRIMARY KEY,
  applied_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS organizations (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  slug        TEXT NOT NULL UNIQUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS teams (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  slug        TEXT NOT NULL,
  UNIQUE (org_id, slug)
);

CREATE TABLE IF NOT EXISTS users (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email        TEXT NOT NULL,
  name         TEXT NOT NULL,
  sso_subject  TEXT,
  role         TEXT NOT NULL DEFAULT 'team:member',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (org_id, email)
);

CREATE TABLE IF NOT EXISTS team_memberships (
  user_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  team_id   UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  role      TEXT NOT NULL DEFAULT 'team:member',
  PRIMARY KEY (user_id, team_id)
);

CREATE TABLE IF NOT EXISTS provider_accounts (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id           UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  cloud            TEXT NOT NULL,
  name             TEXT NOT NULL,
  region           TEXT NOT NULL,
  credential_ref   TEXT NOT NULL,   -- vault path, never plaintext
  credential_type  TEXT NOT NULL,   -- access_key | role_arn | service_account
  last_rotated_at  TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (org_id, cloud, name)
);

CREATE TABLE IF NOT EXISTS environments (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id              UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  name                 TEXT NOT NULL,
  tier                 TEXT NOT NULL,   -- dev | staging | prod
  provider_account_id  UUID NOT NULL REFERENCES provider_accounts(id),
  git_repo_url         TEXT,
  require_approval     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (team_id, name)
);

-- Automatically enforce require_approval for prod environments
CREATE OR REPLACE FUNCTION enforce_prod_approval()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.tier = 'prod' THEN
    NEW.require_approval := TRUE;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_enforce_prod_approval
  BEFORE INSERT OR UPDATE ON environments
  FOR EACH ROW EXECUTE FUNCTION enforce_prod_approval();

CREATE TABLE IF NOT EXISTS resources (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  environment_id      UUID NOT NULL REFERENCES environments(id) ON DELETE CASCADE,
  kind                TEXT NOT NULL,
  name                TEXT NOT NULL,
  tags                JSONB NOT NULL DEFAULT '{}',
  spec                JSONB NOT NULL,
  desired_state       JSONB,
  actual_state        JSONB,
  drift_detected_at   TIMESTAMPTZ,
  created_by          UUID NOT NULL REFERENCES users(id),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at          TIMESTAMPTZ,
  deleted_by          UUID REFERENCES users(id),
  UNIQUE (environment_id, name)
);

CREATE TABLE IF NOT EXISTS operations (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type             TEXT NOT NULL,   -- deploy | destroy | plan | rollback | drift-check | promote
  status           TEXT NOT NULL DEFAULT 'queued',
  environment_id   UUID NOT NULL REFERENCES environments(id),
  resource_ids     TEXT[] NOT NULL DEFAULT '{}',
  triggered_by     UUID NOT NULL REFERENCES users(id),
  approved_by      UUID REFERENCES users(id),
  cost_estimate    JSONB,
  plan_summary     JSONB,
  git_commit       TEXT,
  started_at       TIMESTAMPTZ,
  completed_at     TIMESTAMPTZ,
  failure_reason   TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Append-only: no UPDATE or DELETE grants in production
CREATE TABLE IF NOT EXISTS operation_events (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  operation_id  UUID NOT NULL REFERENCES operations(id) ON DELETE CASCADE,
  type          TEXT NOT NULL,
  payload       JSONB NOT NULL DEFAULT '{}',
  timestamp     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Append-only: no UPDATE or DELETE grants in production
CREATE TABLE IF NOT EXISTS audit_log (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id       UUID REFERENCES users(id),
  action         TEXT NOT NULL,
  resource_type  TEXT NOT NULL,
  resource_id    TEXT NOT NULL,
  ip_address     TEXT,
  user_agent     TEXT,
  payload        JSONB NOT NULL DEFAULT '{}',
  timestamp      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_resources_environment    ON resources(environment_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_operations_environment   ON operations(environment_id);
CREATE INDEX IF NOT EXISTS idx_operations_status        ON operations(status);
CREATE INDEX IF NOT EXISTS idx_operation_events_op      ON operation_events(operation_id, timestamp);
CREATE INDEX IF NOT EXISTS idx_audit_log_actor          ON audit_log(actor_id, timestamp);
CREATE INDEX IF NOT EXISTS idx_audit_log_resource       ON audit_log(resource_type, resource_id);
