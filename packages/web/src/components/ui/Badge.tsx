import { cn } from '@/lib/cn';
import type { OperationStatus, EnvironmentTier } from '@mxdev/types';

type Variant = 'default' | 'success' | 'warning' | 'error' | 'info' | 'muted' | 'brand';

const variantStyles: Record<Variant, string> = {
  default: 'bg-gray-800 text-gray-300 border-gray-700',
  success: 'bg-emerald-950 text-emerald-400 border-emerald-900',
  warning: 'bg-yellow-950 text-yellow-400 border-yellow-900',
  error:   'bg-red-950   text-red-400   border-red-900',
  info:    'bg-blue-950  text-blue-400  border-blue-900',
  muted:   'bg-gray-900  text-gray-500  border-gray-800',
  brand:   'bg-brand-950 text-brand-400 border-brand-900',
};

interface BadgeProps {
  variant?: Variant;
  children: React.ReactNode;
  className?: string;
  dot?: boolean;
}

export function Badge({ variant = 'default', children, className, dot }: BadgeProps) {
  return (
    <span className={cn(
      'inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded-md border',
      variantStyles[variant],
      className,
    )}>
      {dot && (
        <span className={cn('w-1.5 h-1.5 rounded-full flex-shrink-0', {
          'bg-emerald-400 shadow-[0_0_4px_theme(colors.emerald.400)]': variant === 'success',
          'bg-yellow-400':  variant === 'warning',
          'bg-red-400':     variant === 'error',
          'bg-blue-400':    variant === 'info',
          'bg-gray-500':    variant === 'muted',
          'bg-brand-500':   variant === 'brand',
          'bg-gray-400':    variant === 'default',
        })} />
      )}
      {children}
    </span>
  );
}

// ── Domain-specific badge helpers ─────────────────────────────────────────────

export function OperationStatusBadge({ status }: { status: OperationStatus }) {
  const map: Record<OperationStatus, { variant: Variant; label: string }> = {
    queued:             { variant: 'muted',   label: 'Queued' },
    planning:           { variant: 'info',    label: 'Planning' },
    awaiting_approval:  { variant: 'warning', label: 'Needs Approval' },
    applying:           { variant: 'brand',   label: 'Applying' },
    configuring:        { variant: 'brand',   label: 'Configuring' },
    completed:          { variant: 'success', label: 'Completed' },
    failed:             { variant: 'error',   label: 'Failed' },
    rolled_back:        { variant: 'warning', label: 'Rolled Back' },
  };
  const { variant, label } = map[status];
  return <Badge variant={variant} dot>{label}</Badge>;
}

export function TierBadge({ tier }: { tier: EnvironmentTier }) {
  const map: Record<EnvironmentTier, { variant: Variant }> = {
    dev:     { variant: 'muted' },
    staging: { variant: 'warning' },
    prod:    { variant: 'error' },
  };
  return <Badge variant={map[tier].variant}>{tier}</Badge>;
}
