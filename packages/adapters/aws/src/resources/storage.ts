import type { CloudResource, SynthesisContext, SynthesisResult } from '@mxdev/types';

export function synthesizeStorage(
  resource: CloudResource,
  _ctx: SynthesisContext,
): SynthesisResult {
  const spec = resource.spec;
  const region = spec.region;
  const resourceName = resource.name.replace(/-/g, '_');
  const bucketName = spec.mode === 'explicit'
    ? String(spec.provider['bucket'] ?? resource.name)
    : resource.name;

  const mainTf = `
terraform {
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 5.0" }
  }
}

provider "aws" {
  region = "${region}"
}

resource "aws_s3_bucket" "${resourceName}" {
  bucket = "${bucketName}"
  tags = { Name = "${resource.name}", ManagedBy = "mxdev" }
}

resource "aws_s3_bucket_versioning" "${resourceName}_versioning" {
  bucket = aws_s3_bucket.${resourceName}.id
  versioning_configuration { status = "Enabled" }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "${resourceName}_sse" {
  bucket = aws_s3_bucket.${resourceName}.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_public_access_block" "${resourceName}_pab" {
  bucket                  = aws_s3_bucket.${resourceName}.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

output "bucket_name" {
  value = aws_s3_bucket.${resourceName}.bucket
}
`;

  return {
    terraform: { files: { 'main.tf': mainTf.trimStart() }, backendConfig: {} },
    estimatedCostInputs: { cloud: 'aws', region, resourceKind: 'storage', spec: { bucketName } },
  };
}
