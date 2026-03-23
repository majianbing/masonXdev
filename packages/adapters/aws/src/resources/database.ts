import type { CloudResource, SynthesisContext, SynthesisResult } from '@mxdev/types';
import { AppError } from '@mxdev/types';
import { resolveAwsProfile } from '../profiles.js';

export function synthesizeDatabase(
  resource: CloudResource,
  _ctx: SynthesisContext,
): SynthesisResult {
  const spec = resource.spec;
  const region = spec.region;

  let instanceClass: string;
  let allocatedStorage: number;
  let engine: string;
  let engineVersion: string;

  if (spec.mode === 'profile') {
    const resolved = resolveAwsProfile(spec.profile);
    if (!resolved) {
      throw new AppError('IAC_SYNTHESIS_ERROR', `Unknown profile: ${spec.profile}`);
    }
    instanceClass = String(resolved['instanceClass'] ?? 'db.t3.small');
    allocatedStorage = Number(resolved['allocatedStorage'] ?? 20);
    engine = String(resolved['engine'] ?? 'postgres');
    engineVersion = String(resolved['engineVersion'] ?? '16.2');
  } else {
    instanceClass = String(spec.provider['instance_class'] ?? 'db.t3.small');
    allocatedStorage = Number(spec.provider['allocated_storage'] ?? 20);
    engine = String(spec.provider['engine'] ?? 'postgres');
    engineVersion = String(spec.provider['engine_version'] ?? '16.2');
  }

  const resourceName = resource.name.replace(/-/g, '_');

  const mainTf = `
terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region = "${region}"
}

resource "aws_db_instance" "${resourceName}" {
  identifier        = "${resource.name}"
  engine            = "${engine}"
  engine_version    = "${engineVersion}"
  instance_class    = "${instanceClass}"
  allocated_storage = ${allocatedStorage}
  storage_encrypted = true
  skip_final_snapshot = true

  username = var.db_username
  password = var.db_password

  tags = {
    Name      = "${resource.name}"
    ManagedBy = "mxdev"
  }
}

output "endpoint" {
  value     = aws_db_instance.${resourceName}.endpoint
  sensitive = false
}
`;

  const variablesTf = `
variable "db_username" {
  type      = string
  sensitive = true
}

variable "db_password" {
  type      = string
  sensitive = true
}
`;

  return {
    terraform: {
      files: {
        'main.tf': mainTf.trimStart(),
        'variables.tf': variablesTf.trimStart(),
      },
      backendConfig: {},
    },
    estimatedCostInputs: {
      cloud: 'aws',
      region,
      resourceKind: 'database',
      spec: { instanceClass, allocatedStorage, engine, engineVersion },
    },
  };
}
