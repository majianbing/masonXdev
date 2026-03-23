import { DollarSign } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { formatCost } from '@/lib/format';
import type { CostEstimate } from '@mxdev/types';

export function CostEstimatePanel({ estimate }: { estimate: CostEstimate }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <DollarSign className="w-3.5 h-3.5 text-brand-400" />
          Cost Estimate
        </CardTitle>
        <div className="text-right">
          <p className="text-sm font-semibold text-gray-100">
            {formatCost(estimate.monthlyCostUsd)}<span className="text-xs text-gray-500">/mo</span>
          </p>
          <p className="text-[11px] text-gray-500">
            {formatCost(estimate.hourlyCostUsd)}/hr
          </p>
        </div>
      </CardHeader>
      {estimate.breakdown.length > 0 && (
        <CardContent className="p-0">
          <div className="divide-y divide-gray-800/50">
            {estimate.breakdown.map((line, i) => (
              <div key={i} className="flex items-center justify-between px-4 py-2">
                <code className="text-xs text-gray-400 truncate flex-1">{line.resource}</code>
                <span className="text-xs text-gray-300 flex-shrink-0 ml-4">
                  {formatCost(line.monthlyCostUsd)}/mo
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      )}
    </Card>
  );
}
