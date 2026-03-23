export interface K8sProfile {
  description: string;
  aws: { instanceType: string; minNodes: number; maxNodes: number; desiredNodes: number; version: string };
  gcp: { machineType: string; minNodes: number; maxNodes: number; desiredNodes: number; version: string };
  azure: { vmSize: string; minNodes: number; maxNodes: number; desiredNodes: number; version: string };
  aliyun: { instanceType: string; minNodes: number; maxNodes: number; desiredNodes: number; version: string };
}

export const k8sProfiles: Record<string, K8sProfile> = {
  'k8s-cluster-dev': {
    description: 'Kubernetes cluster for development (single node pool, no HA)',
    aws: { instanceType: 't3.medium', minNodes: 1, maxNodes: 3, desiredNodes: 1, version: '1.30' },
    gcp: { machineType: 'e2-medium', minNodes: 1, maxNodes: 3, desiredNodes: 1, version: '1.30' },
    azure: { vmSize: 'Standard_B2s', minNodes: 1, maxNodes: 3, desiredNodes: 1, version: '1.30' },
    aliyun: { instanceType: 'ecs.c6.large', minNodes: 1, maxNodes: 3, desiredNodes: 1, version: '1.30' },
  },
  'k8s-cluster-prod': {
    description: 'Kubernetes cluster for production (multi-node, autoscaling)',
    aws: { instanceType: 'm5.large', minNodes: 3, maxNodes: 20, desiredNodes: 3, version: '1.30' },
    gcp: { machineType: 'e2-standard-4', minNodes: 3, maxNodes: 20, desiredNodes: 3, version: '1.30' },
    azure: { vmSize: 'Standard_D4s_v3', minNodes: 3, maxNodes: 20, desiredNodes: 3, version: '1.30' },
    aliyun: { instanceType: 'ecs.c6.xlarge', minNodes: 3, maxNodes: 20, desiredNodes: 3, version: '1.30' },
  },
};
