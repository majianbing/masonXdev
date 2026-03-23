import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import yaml from 'js-yaml';

export interface AnsibleArtifact {
  playbookPath: string;
  inventoryPath: string;
}

export interface PlaybookTask {
  name: string;
  module: string;
  args: Record<string, unknown>;
}

export interface PlaybookOptions {
  hosts: string[];
  tasks: PlaybookTask[];
  vars?: Record<string, unknown>;
}

export async function codegen(
  operationId: string,
  opts: PlaybookOptions,
): Promise<AnsibleArtifact> {
  const workdir = path.join('/tmp', 'mxdev-ops', operationId);
  await fs.mkdir(workdir, { recursive: true });

  const playbook = [
    {
      hosts: opts.hosts.join(','),
      gather_facts: true,
      vars: opts.vars ?? {},
      tasks: opts.tasks.map((t) => ({
        name: t.name,
        [t.module]: t.args,
      })),
    },
  ];

  const inventory = opts.hosts
    .map((h) => `${h} ansible_connection=ssh`)
    .join('\n');

  const playbookPath = path.join(workdir, 'playbook.yml');
  const inventoryPath = path.join(workdir, 'inventory.ini');

  await fs.writeFile(playbookPath, yaml.dump(playbook), 'utf8');
  await fs.writeFile(inventoryPath, inventory, 'utf8');

  return { playbookPath, inventoryPath };
}
