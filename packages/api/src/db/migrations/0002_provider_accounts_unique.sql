-- Rollback: ALTER TABLE provider_accounts DROP CONSTRAINT IF EXISTS provider_accounts_org_id_cloud_name_key;

ALTER TABLE provider_accounts
  ADD CONSTRAINT provider_accounts_org_id_cloud_name_key UNIQUE (org_id, cloud, name);
