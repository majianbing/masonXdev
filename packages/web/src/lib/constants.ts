export const API_BASE =
  process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:3001/api/v1';

export const SSE_RETRY_BASE_MS = 100;
export const SSE_RETRY_MAX_MS  = 4000;
export const SSE_MAX_ATTEMPTS  = 5;

export const PAGINATION_DEFAULT_LIMIT = 20;
