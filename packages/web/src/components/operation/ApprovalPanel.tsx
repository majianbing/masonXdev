'use client';

import { useState } from 'react';
import { CheckCircle2, XCircle, Shield } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { usePermission } from '@/hooks/usePermission';
import { endpoints } from '@/lib/api';

interface ApprovalPanelProps {
  operationId: string;
  onApproved?: () => void;
  onRejected?: () => void;
}

export function ApprovalPanel({ operationId, onApproved, onRejected }: ApprovalPanelProps) {
  const canApprove = usePermission('operation:approve');
  const [loading, setLoading] = useState<'approve' | 'reject' | null>(null);
  const [done, setDone] = useState<'approved' | 'rejected' | null>(null);

  if (!canApprove) {
    return (
      <Card className="border-yellow-900/60">
        <CardContent className="py-4">
          <div className="flex items-center gap-3 text-sm text-yellow-400">
            <Shield className="w-4 h-4 flex-shrink-0" />
            <span>This operation is awaiting approval from a team admin.</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (done) {
    return (
      <Card className={done === 'approved' ? 'border-green-900/60' : 'border-red-900/60'}>
        <CardContent className="py-4">
          <div className={`flex items-center gap-3 text-sm ${done === 'approved' ? 'text-green-400' : 'text-red-400'}`}>
            {done === 'approved'
              ? <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              : <XCircle className="w-4 h-4 flex-shrink-0" />
            }
            <span>Operation {done}.</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  const handle = async (action: 'approve' | 'reject') => {
    setLoading(action);
    try {
      if (action === 'approve') {
        await endpoints.approveOperation(operationId);
      } else {
        await endpoints.rejectOperation(operationId, 'Rejected by admin');
      }
      setDone(action === 'approve' ? 'approved' : 'rejected');
      action === 'approve' ? onApproved?.() : onRejected?.();
    } finally {
      setLoading(null);
    }
  };

  return (
    <Card className="border-yellow-900/60">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Shield className="w-3.5 h-3.5 text-yellow-400" />
          Approval Required
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-xs text-gray-400 mb-4">
          This operation targets a production environment and requires team admin approval
          before the apply step proceeds.
        </p>
        <div className="flex gap-2">
          <Button
            variant="primary"
            size="sm"
            loading={loading === 'approve'}
            onClick={() => void handle('approve')}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Approve
          </Button>
          <Button
            variant="danger"
            size="sm"
            loading={loading === 'reject'}
            onClick={() => void handle('reject')}
          >
            <XCircle className="w-3.5 h-3.5" />
            Reject
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
