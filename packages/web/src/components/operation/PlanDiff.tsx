import { Plus, Minus, RefreshCw } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import type { PlanSummary } from '@mxdev/types';

interface PlanDiffProps {
  planSummary: PlanSummary;
}

const actionStyles = {
  create: { icon: Plus,       className: 'text-green-400', label: 'add' },
  update: { icon: RefreshCw,  className: 'text-yellow-400', label: 'change' },
  delete: { icon: Minus,      className: 'text-red-400',   label: 'destroy' },
  'no-op':{ icon: RefreshCw,  className: 'text-gray-600',  label: 'no-op' },
} as const;

export function PlanDiff({ planSummary }: PlanDiffProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Plan Summary</CardTitle>
        <div className="flex items-center gap-3 text-xs">
          <span className="text-green-400">+{planSummary.toAdd} to add</span>
          <span className="text-yellow-400">~{planSummary.toChange} to change</span>
          <span className="text-red-400">-{planSummary.toDestroy} to destroy</span>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="divide-y divide-gray-800/50">
          {planSummary.resources.map((r, i) => {
            const style = actionStyles[r.action];
            const Icon = style.icon;
            return (
              <div key={i} className="flex items-center gap-3 px-4 py-2">
                <Icon className={`w-3.5 h-3.5 flex-shrink-0 ${style.className}`} />
                <code className="text-xs text-gray-300 flex-1 truncate">{r.address}</code>
                <span className={`text-[11px] font-medium ${style.className}`}>
                  {style.label}
                </span>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
