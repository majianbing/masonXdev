import type { CloudResource, SynthesisContext, SynthesisResult } from '@mxdev/types';

export function synthesizeNetwork(
  resource: CloudResource,
  _ctx: SynthesisContext,
): SynthesisResult {
  const spec = resource.spec;
  const region = spec.region;
  const resourceName = resource.name.replace(/-/g, '_');

  const cidr = spec.mode === 'explicit'
    ? String(spec.provider['cidr_block'] ?? '10.0.0.0/16')
    : '10.0.0.0/16';

  const mainTf = `
terraform {
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 5.0" }
  }
}

provider "aws" {
  region = "${region}"
}

resource "aws_vpc" "${resourceName}" {
  cidr_block           = "${cidr}"
  enable_dns_hostnames = true
  enable_dns_support   = true
  tags = { Name = "${resource.name}", ManagedBy = "mxdev" }
}

resource "aws_subnet" "${resourceName}_public_a" {
  vpc_id            = aws_vpc.${resourceName}.id
  cidr_block        = cidrsubnet("${cidr}", 8, 0)
  availability_zone = "${region}a"
  map_public_ip_on_launch = true
  tags = { Name = "${resource.name}-public-a", ManagedBy = "mxdev" }
}

resource "aws_subnet" "${resourceName}_public_b" {
  vpc_id            = aws_vpc.${resourceName}.id
  cidr_block        = cidrsubnet("${cidr}", 8, 1)
  availability_zone = "${region}b"
  map_public_ip_on_launch = true
  tags = { Name = "${resource.name}-public-b", ManagedBy = "mxdev" }
}

resource "aws_internet_gateway" "${resourceName}_igw" {
  vpc_id = aws_vpc.${resourceName}.id
  tags = { Name = "${resource.name}-igw", ManagedBy = "mxdev" }
}

output "vpc_id" {
  value = aws_vpc.${resourceName}.id
}
`;

  return {
    terraform: { files: { 'main.tf': mainTf.trimStart() }, backendConfig: {} },
    estimatedCostInputs: { cloud: 'aws', region, resourceKind: 'network', spec: { cidr } },
  };
}
