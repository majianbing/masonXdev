import type { PolicyScope } from '@mxdev/types';

const READ_ONLY_ACTIONS = [
  'ec2:Describe*',
  'rds:Describe*',
  'eks:Describe*',
  'eks:List*',
  's3:GetObject',
  's3:ListBucket',
];

const FULL_ACTIONS = [
  'ec2:*',
  'rds:*',
  'eks:*',
  's3:*',
  'iam:PassRole',
  'iam:CreateRole',
  'iam:AttachRolePolicy',
  'iam:DetachRolePolicy',
  'iam:DeleteRole',
  'elasticloadbalancing:*',
  'autoscaling:*',
];

export function getRequiredPolicy(scope: PolicyScope): string {
  const actions = scope === 'read-only' ? READ_ONLY_ACTIONS : FULL_ACTIONS;
  return JSON.stringify(
    {
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Action: actions,
          Resource: '*',
        },
      ],
    },
    null,
    2,
  );
}
