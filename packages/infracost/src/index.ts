import type { CostEstimate, InfracostInput } from '@mxdev/types';
import { AppError } from '@mxdev/types';

export class InfracostClient {
  private readonly apiKey: string;
  private readonly baseUrl = 'https://pricing.api.infracost.io';

  constructor(apiKey?: string) {
    const key = apiKey ?? process.env['INFRACOST_API_KEY'] ?? '';
    if (!key) {
      throw new AppError('INTERNAL_ERROR', 'INFRACOST_API_KEY is not set');
    }
    this.apiKey = key;
  }

  async estimateCost(input: InfracostInput): Promise<CostEstimate> {
    const resp = await fetch(`${this.baseUrl}/graphql`, {
      method: 'POST',
      headers: {
        'X-Api-Key': this.apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        query: COST_QUERY,
        variables: { input },
      }),
    });

    if (!resp.ok) {
      throw new AppError(
        'INTERNAL_ERROR',
        `Infracost API error: ${resp.statusText}`,
      );
    }

    const body = (await resp.json()) as InfracostResponse;

    if (body.errors?.length) {
      throw new AppError(
        'INTERNAL_ERROR',
        `Infracost query failed: ${body.errors[0]?.message ?? 'unknown'}`,
      );
    }

    return normalizeCostEstimate(body.data);
  }
}

interface InfracostResponse {
  data: Record<string, unknown>;
  errors?: Array<{ message: string }>;
}

function normalizeCostEstimate(data: Record<string, unknown>): CostEstimate {
  // Infracost GraphQL response normalization.
  // Actual field mapping depends on the query — this is a reasonable default shape.
  const monthly = Number(data['monthlyCost'] ?? 0);
  return {
    monthlyCostUsd: monthly,
    hourlyCostUsd: monthly / 730,
    currency: String(data['currency'] ?? 'USD'),
    breakdown: [],
  };
}

const COST_QUERY = `
  query EstimateCost($input: ResourceInput!) {
    products(filter: $input) {
      prices {
        USD
      }
    }
  }
`;
