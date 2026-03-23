#!/usr/bin/env node
// Phase 2 CLI — scaffold only. Commands will be implemented in phase 2.
import { Command } from 'commander';

const program = new Command();

program
  .name('mxdev')
  .description('Ship infrastructure. Not YAML.')
  .version('0.1.0');

program
  .command('plan')
  .description('Preview changes for an environment')
  .requiredOption('--env <envId>', 'Environment ID')
  .action((_opts) => {
    console.error('mxdev CLI is not yet implemented (phase 2)');
    process.exit(1);
  });

program
  .command('apply')
  .description('Apply changes to an environment')
  .requiredOption('--env <envId>', 'Environment ID')
  .action((_opts) => {
    console.error('mxdev CLI is not yet implemented (phase 2)');
    process.exit(1);
  });

program
  .command('rollback')
  .description('Roll back the last operation in an environment')
  .requiredOption('--env <envId>', 'Environment ID')
  .action((_opts) => {
    console.error('mxdev CLI is not yet implemented (phase 2)');
    process.exit(1);
  });

program.parse();
