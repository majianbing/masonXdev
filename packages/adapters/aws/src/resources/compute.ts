import type { CloudResource, SynthesisContext, SynthesisResult } from '@mxdev/types';
import { AppError } from '@mxdev/types';
import { resolveAwsProfile } from '../profiles.js';

export function synthesizeCompute(
  resource: CloudResource,
  _ctx: SynthesisContext,
): SynthesisResult {
  const spec = resource.spec;
  const region = spec.region;

  let instanceType: string;
  let volumeSize: number;

  if (spec.mode === 'profile') {
    const resolved = resolveAwsProfile(spec.profile);
    if (!resolved) {
      throw new AppError('IAC_SYNTHESIS_ERROR', `Unknown profile: ${spec.profile}`);
    }
    instanceType = String(resolved['instanceType']);
    volumeSize = Number(resolved['volumeSize'] ?? 20);
  } else {
    instanceType = String(spec.provider['instance_type'] ?? 't3.small');
    volumeSize = Number(spec.provider['volume_size'] ?? 20);
  }

  const resourceName = resource.name.replace(/-/g, '_');
  const tagEntries = Object.entries(resource.tags)
    .map(([k, v]) => `    ${k} = "${v}"`)
    .join('\n');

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

resource "aws_instance" "${resourceName}" {
  ami           = data.aws_ami.ubuntu.id
  instance_type = "${instanceType}"

  root_block_device {
    volume_size = ${volumeSize}
  }

  tags = {
    Name        = "${resource.name}"
    ManagedBy   = "mxdev"
    Environment = var.environment_name
${tagEntries}
  }
}

data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"]

  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd/ubuntu-*-22.04-amd64-server-*"]
  }
}

output "instance_id" {
  value = aws_instance.${resourceName}.id
}

output "public_ip" {
  value = aws_instance.${resourceName}.public_ip
}
`;

  const variablesTf = `
variable "environment_name" {
  type    = string
  default = "dev"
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
      resourceKind: 'compute',
      spec: { instanceType, volumeSize },
    },
  };
}
