import type { CloudResource, SynthesisContext, SynthesisResult } from '@mxdev/types';
import { AppError } from '@mxdev/types';
import { resolveAwsProfile } from '../profiles.js';

export function synthesizeK8s(
  resource: CloudResource,
  _ctx: SynthesisContext,
): SynthesisResult {
  const spec = resource.spec;
  const region = spec.region;
  const resourceName = resource.name.replace(/-/g, '_');

  let instanceType: string;
  let desiredNodes: number;
  let minNodes: number;
  let maxNodes: number;
  let version: string;

  if (spec.mode === 'profile') {
    const resolved = resolveAwsProfile(spec.profile);
    if (!resolved) {
      throw new AppError('IAC_SYNTHESIS_ERROR', `Unknown profile: ${spec.profile}`);
    }
    instanceType = String(resolved['instanceType'] ?? 't3.medium');
    desiredNodes = Number(resolved['desiredNodes'] ?? 2);
    minNodes = Number(resolved['minNodes'] ?? 1);
    maxNodes = Number(resolved['maxNodes'] ?? 5);
    version = String(resolved['version'] ?? '1.30');
  } else {
    instanceType = String(spec.provider['instance_type'] ?? 't3.medium');
    desiredNodes = Number(spec.provider['desired_nodes'] ?? 2);
    minNodes = Number(spec.provider['min_nodes'] ?? 1);
    maxNodes = Number(spec.provider['max_nodes'] ?? 5);
    version = String(spec.provider['version'] ?? '1.30');
  }

  const mainTf = `
terraform {
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 5.0" }
  }
}

provider "aws" {
  region = "${region}"
}

resource "aws_eks_cluster" "${resourceName}" {
  name     = "${resource.name}"
  version  = "${version}"
  role_arn = aws_iam_role.${resourceName}_cluster.arn

  vpc_config {
    subnet_ids = var.subnet_ids
  }

  tags = { Name = "${resource.name}", ManagedBy = "mxdev" }
}

resource "aws_eks_node_group" "${resourceName}_nodes" {
  cluster_name    = aws_eks_cluster.${resourceName}.name
  node_group_name = "${resource.name}-nodes"
  node_role_arn   = aws_iam_role.${resourceName}_node.arn
  subnet_ids      = var.subnet_ids
  instance_types  = ["${instanceType}"]

  scaling_config {
    desired_size = ${desiredNodes}
    min_size     = ${minNodes}
    max_size     = ${maxNodes}
  }

  tags = { ManagedBy = "mxdev" }
}

resource "aws_iam_role" "${resourceName}_cluster" {
  name = "${resource.name}-cluster-role"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{ Action = "sts:AssumeRole", Effect = "Allow",
      Principal = { Service = "eks.amazonaws.com" } }]
  })
}

resource "aws_iam_role" "${resourceName}_node" {
  name = "${resource.name}-node-role"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{ Action = "sts:AssumeRole", Effect = "Allow",
      Principal = { Service = "ec2.amazonaws.com" } }]
  })
}

output "cluster_endpoint" {
  value = aws_eks_cluster.${resourceName}.endpoint
}
`;

  const variablesTf = `
variable "subnet_ids" {
  type = list(string)
}
`;

  return {
    terraform: {
      files: { 'main.tf': mainTf.trimStart(), 'variables.tf': variablesTf.trimStart() },
      backendConfig: {},
    },
    estimatedCostInputs: {
      cloud: 'aws', region, resourceKind: 'k8s',
      spec: { instanceType, desiredNodes, minNodes, maxNodes, version },
    },
  };
}
