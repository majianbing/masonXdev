import type { PlanSummary } from '@mxdev/types';

interface TerraformPlanJson {
  resource_changes?: Array<{
    address: string;
    change: { actions: string[] };
  }>;
}

export function parsePlanOutput(planJson: string): PlanSummary {
  const parsed = JSON.parse(planJson) as TerraformPlanJson;
  const changes = parsed.resource_changes ?? [];

  const summary: PlanSummary = {
    toAdd: 0,
    toChange: 0,
    toDestroy: 0,
    resources: [],
  };

  for (const change of changes) {
    const actions = change.change.actions;

    let action: PlanSummary['resources'][number]['action'] = 'no-op';
    if (actions.includes('create')) {
      action = 'create';
      summary.toAdd++;
    } else if (actions.includes('delete') && actions.includes('create')) {
      action = 'update'; // replace
      summary.toChange++;
    } else if (actions.includes('delete')) {
      action = 'delete';
      summary.toDestroy++;
    } else if (actions.includes('update')) {
      action = 'update';
      summary.toChange++;
    }

    summary.resources.push({ address: change.address, action });
  }

  return summary;
}
