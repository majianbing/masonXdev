export type ErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'OPERATION_IN_PROGRESS'
  | 'AWAITING_APPROVAL'
  | 'CREDENTIAL_ERROR'
  | 'CLOUD_API_ERROR'
  | 'IAC_SYNTHESIS_ERROR'
  | 'PLAN_FAILED'
  | 'APPLY_FAILED'
  | 'DRIFT_DETECTED'
  | 'UNSUPPORTED_RESOURCE_KIND'
  | 'CONFLICT'
  | 'INTERNAL_ERROR';

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly details: Record<string, unknown>;
  readonly statusCode: number;

  constructor(
    code: ErrorCode,
    message: string,
    details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.details = details;
    this.statusCode = statusCodeFor(code);
  }
}

function statusCodeFor(code: ErrorCode): number {
  switch (code) {
    case 'UNAUTHORIZED':
      return 401;
    case 'FORBIDDEN':
      return 403;
    case 'NOT_FOUND':
      return 404;
    case 'CONFLICT':
    case 'OPERATION_IN_PROGRESS':
      return 409;
    case 'VALIDATION_ERROR':
      return 422;
    case 'AWAITING_APPROVAL':
    case 'CREDENTIAL_ERROR':
    case 'CLOUD_API_ERROR':
    case 'IAC_SYNTHESIS_ERROR':
    case 'PLAN_FAILED':
    case 'APPLY_FAILED':
    case 'DRIFT_DETECTED':
    case 'UNSUPPORTED_RESOURCE_KIND':
    case 'INTERNAL_ERROR':
      return 500;
  }
}
