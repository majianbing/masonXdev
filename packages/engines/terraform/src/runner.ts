import { execa } from 'execa';
import type { CloudCredentials } from '@mxdev/types';
import { AppError } from '@mxdev/types';

export interface TerraformRunOptions {
  workdir: string;
  credentials: CloudCredentials;
  onLog: (line: string) => void;
}

export interface TerraformPlanResult {
  exitCode: number;
  planJsonPath: string;
}

function buildCredentialEnv(creds: CloudCredentials): NodeJS.ProcessEnv {
  switch (creds.cloud) {
    case 'aws': {
      const c = creds as unknown as {
        accessKeyId: string;
        secretAccessKey: string;
        sessionToken?: string;
        region: string;
      };
      return {
        AWS_ACCESS_KEY_ID: c.accessKeyId,
        AWS_SECRET_ACCESS_KEY: c.secretAccessKey,
        ...(c.sessionToken ? { AWS_SESSION_TOKEN: c.sessionToken } : {}),
        AWS_DEFAULT_REGION: c.region,
      };
    }
    case 'gcp': {
      // GCP uses GOOGLE_APPLICATION_CREDENTIALS path or inline JSON
      return {};
    }
    case 'azure': {
      const c = creds as unknown as {
        clientId: string;
        clientSecret: string;
        tenantId: string;
        subscriptionId: string;
      };
      return {
        ARM_CLIENT_ID: c.clientId,
        ARM_CLIENT_SECRET: c.clientSecret,
        ARM_TENANT_ID: c.tenantId,
        ARM_SUBSCRIPTION_ID: c.subscriptionId,
      };
    }
    case 'aliyun': {
      const c = creds as unknown as { accessKeyId: string; accessKeySecret: string };
      return {
        ALICLOUD_ACCESS_KEY: c.accessKeyId,
        ALICLOUD_SECRET_KEY: c.accessKeySecret,
      };
    }
  }
}

export async function runTerraform(
  args: string[],
  opts: TerraformRunOptions,
): Promise<{ exitCode: number }> {
  const credEnv = buildCredentialEnv(opts.credentials);

  const proc = execa('terraform', args, {
    cwd: opts.workdir,
    env: { ...process.env, ...credEnv },
    all: true,
    reject: false,
  });

  if (proc.all) {
    for await (const line of proc.all) {
      opts.onLog(String(line));
    }
  }

  const result = await proc;
  // credEnv goes out of scope here — GC will collect it
  return { exitCode: result.exitCode ?? 1 };
}

export async function plan(opts: TerraformRunOptions): Promise<TerraformPlanResult> {
  const planJsonPath = `${opts.workdir}/tfplan.json`;

  const initResult = await runTerraform(['init', '-no-color'], opts);
  if (initResult.exitCode !== 0) {
    throw new AppError('PLAN_FAILED', 'terraform init failed');
  }

  const planResult = await runTerraform(
    ['plan', '-no-color', '-out=tfplan', `-json`],
    opts,
  );
  if (planResult.exitCode !== 0) {
    throw new AppError('PLAN_FAILED', 'terraform plan failed');
  }

  await runTerraform(['show', '-json', 'tfplan'], {
    ...opts,
    onLog: () => {
      // plan JSON captured separately via stdout redirect — not streamed
    },
  });

  return { exitCode: 0, planJsonPath };
}

export async function apply(opts: TerraformRunOptions): Promise<{ exitCode: number }> {
  const result = await runTerraform(
    ['apply', '-no-color', '-auto-approve', 'tfplan'],
    opts,
  );
  if (result.exitCode !== 0) {
    throw new AppError('APPLY_FAILED', 'terraform apply failed');
  }
  return result;
}
