export interface DatabaseProfile {
  description: string;
  aws: { instanceClass: string; allocatedStorage: number; engine: string; engineVersion: string };
  gcp: { tier: string; diskSizeGb: number; databaseVersion: string };
  azure: { sku: string; storageMb: number; version: string };
  aliyun: { dbInstanceClass: string; dbInstanceStorage: number; engine: string; engineVersion: string };
}

export const databaseProfiles: Record<string, DatabaseProfile> = {
  'postgres-small': {
    description: 'PostgreSQL, small workloads (2 vCPU, 4 GB RAM, 20 GB storage)',
    aws: {
      instanceClass: 'db.t3.small',
      allocatedStorage: 20,
      engine: 'postgres',
      engineVersion: '16.2',
    },
    gcp: {
      tier: 'db-g1-small',
      diskSizeGb: 20,
      databaseVersion: 'POSTGRES_16',
    },
    azure: {
      sku: 'B_Standard_B1ms',
      storageMb: 20480,
      version: '16',
    },
    aliyun: {
      dbInstanceClass: 'pg.n2.small.2c',
      dbInstanceStorage: 20,
      engine: 'PostgreSQL',
      engineVersion: '16.0',
    },
  },
  'postgres-medium': {
    description: 'PostgreSQL, medium workloads (4 vCPU, 16 GB RAM, 100 GB storage)',
    aws: {
      instanceClass: 'db.t3.large',
      allocatedStorage: 100,
      engine: 'postgres',
      engineVersion: '16.2',
    },
    gcp: {
      tier: 'db-n1-standard-4',
      diskSizeGb: 100,
      databaseVersion: 'POSTGRES_16',
    },
    azure: {
      sku: 'GP_Standard_D4s_v3',
      storageMb: 102400,
      version: '16',
    },
    aliyun: {
      dbInstanceClass: 'pg.n4.large.2c',
      dbInstanceStorage: 100,
      engine: 'PostgreSQL',
      engineVersion: '16.0',
    },
  },
};
