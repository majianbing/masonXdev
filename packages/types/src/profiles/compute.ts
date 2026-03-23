export interface ComputeProfile {
  description: string;
  aws: { instanceType: string; volumeSize: number };
  gcp: { machineType: string; diskSizeGb: number };
  azure: { vmSize: string; osDiskSizeGb: number };
  aliyun: { instanceType: string; systemDiskSize: number };
}

export const computeProfiles: Record<string, ComputeProfile> = {
  'web-server-small': {
    description: 'Single web server, low traffic (2 vCPU, 2 GB RAM)',
    aws: { instanceType: 't3.small', volumeSize: 20 },
    gcp: { machineType: 'e2-small', diskSizeGb: 20 },
    azure: { vmSize: 'Standard_B1s', osDiskSizeGb: 30 },
    aliyun: { instanceType: 'ecs.s2.small', systemDiskSize: 20 },
  },
  'web-server-medium': {
    description: 'Single web server, moderate traffic (2 vCPU, 4 GB RAM)',
    aws: { instanceType: 't3.medium', volumeSize: 40 },
    gcp: { machineType: 'e2-medium', diskSizeGb: 40 },
    azure: { vmSize: 'Standard_B2s', osDiskSizeGb: 50 },
    aliyun: { instanceType: 'ecs.s6.large', systemDiskSize: 40 },
  },
  'web-server-large': {
    description: 'Single web server, high traffic (4 vCPU, 8 GB RAM)',
    aws: { instanceType: 't3.large', volumeSize: 80 },
    gcp: { machineType: 'e2-standard-4', diskSizeGb: 80 },
    azure: { vmSize: 'Standard_D2s_v3', osDiskSizeGb: 100 },
    aliyun: { instanceType: 'ecs.c6.xlarge', systemDiskSize: 80 },
  },
};
