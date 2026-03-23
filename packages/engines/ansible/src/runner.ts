import { execa } from 'execa';
import { AppError } from '@mxdev/types';

export interface AnsibleRunOptions {
  playbookPath: string;
  inventoryPath: string;
  extraVars?: Record<string, unknown>;
  onLog: (line: string) => void;
}

export async function runPlaybook(opts: AnsibleRunOptions): Promise<void> {
  const args = [
    '-i', opts.inventoryPath,
    opts.playbookPath,
  ];

  if (opts.extraVars && Object.keys(opts.extraVars).length > 0) {
    args.push('--extra-vars', JSON.stringify(opts.extraVars));
  }

  const proc = execa('ansible-playbook', args, { all: true, reject: false });

  if (proc.all) {
    for await (const line of proc.all) {
      opts.onLog(String(line));
    }
  }

  const result = await proc;
  if (result.exitCode !== 0) {
    throw new AppError('APPLY_FAILED', 'ansible-playbook exited with non-zero status');
  }
}
