import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { TerraformModule } from '@mxdev/types';

// Workdir layout per operation:
//   /tmp/mxdev-ops/{operationId}/
//     main.tf
//     variables.tf
//     outputs.tf
//     backend.tf
//     terraform.tfvars.json   ← never contains credentials
//
// Credentials are NEVER written to disk — injected as subprocess env vars.

export async function codegen(
  operationId: string,
  module: TerraformModule,
): Promise<string> {
  const workdir = path.join('/tmp', 'mxdev-ops', operationId);
  await fs.mkdir(workdir, { recursive: true });

  for (const [filename, content] of Object.entries(module.files)) {
    await fs.writeFile(path.join(workdir, filename), content, 'utf8');
  }

  if (Object.keys(module.backendConfig).length > 0) {
    const backendHcl = renderBackendBlock(module.backendConfig);
    await fs.writeFile(path.join(workdir, 'backend.tf'), backendHcl, 'utf8');
  }

  return workdir;
}

function renderBackendBlock(config: Record<string, unknown>): string {
  const entries = Object.entries(config)
    .map(([k, v]) => `  ${k} = ${JSON.stringify(v)}`)
    .join('\n');
  return `terraform {\n  backend "s3" {\n${entries}\n  }\n}\n`;
}
