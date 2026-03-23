import { AppError } from '@mxdev/types';
import type { CloudCredentials } from '@mxdev/types';

interface VaultConfig {
  addr: string;
  token: string;
}

interface StoredCredential {
  encryptedBlob: string;
  kmsKeyId: string;
  iv: string;
}

// Credential object with zeroing — ensures sensitive values don't linger in memory
class ZeroableCredential implements CloudCredentials {
  readonly cloud: CloudCredentials['cloud'];
  readonly region: string;
  private readonly _raw: Record<string, string>;

  constructor(
    cloud: CloudCredentials['cloud'],
    region: string,
    raw: Record<string, string>,
  ) {
    this.cloud = cloud;
    this.region = region;
    this._raw = raw;
  }

  get<K extends string>(key: K): string {
    const val = this._raw[key];
    if (val === undefined) {
      throw new AppError('CREDENTIAL_ERROR', `Missing credential field: ${key}`);
    }
    return val;
  }

  zero(): void {
    for (const key of Object.keys(this._raw)) {
      // Overwrite string value — JS doesn't guarantee memory zeroing,
      // but this is best-effort to minimise exposure window.
      this._raw[key] = '\0'.repeat(this._raw[key]?.length ?? 0);
      delete this._raw[key];
    }
  }
}

export class VaultClient {
  private readonly config: VaultConfig;

  constructor(config?: Partial<VaultConfig>) {
    this.config = {
      addr: config?.addr ?? process.env['VAULT_ADDR'] ?? 'http://localhost:8200',
      token: config?.token ?? process.env['VAULT_TOKEN'] ?? '',
    };

    if (!this.config.token) {
      throw new AppError('CREDENTIAL_ERROR', 'VAULT_TOKEN is not set');
    }
  }

  // Store raw credential in Vault, return the Vault path (never the value).
  async storeCredential(
    orgId: string,
    providerId: string,
    raw: Record<string, string>,
  ): Promise<string> {
    const path = `secret/mxdev/${orgId}/${providerId}`;

    const resp = await fetch(`${this.config.addr}/v1/${path}`, {
      method: 'POST',
      headers: {
        'X-Vault-Token': this.config.token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ data: raw }),
    });

    if (!resp.ok) {
      throw new AppError(
        'CREDENTIAL_ERROR',
        `Failed to store credential in Vault: ${resp.statusText}`,
        { path },
      );
    }

    return path;
  }

  // Retrieve credential from Vault by path. Returns a ZeroableCredential.
  // Caller MUST call .zero() in a finally block after use.
  async getCredential(
    credentialRef: string,
    cloud: CloudCredentials['cloud'],
    region: string,
  ): Promise<ZeroableCredential> {
    const resp = await fetch(`${this.config.addr}/v1/${credentialRef}`, {
      headers: { 'X-Vault-Token': this.config.token },
    });

    if (!resp.ok) {
      throw new AppError(
        'CREDENTIAL_ERROR',
        `Failed to retrieve credential from Vault: ${resp.statusText}`,
        { credentialRef },
      );
    }

    const body = (await resp.json()) as { data: { data: Record<string, string> } };
    return new ZeroableCredential(cloud, region, body.data.data);
  }

  async deleteCredential(credentialRef: string): Promise<void> {
    const resp = await fetch(`${this.config.addr}/v1/${credentialRef}`, {
      method: 'DELETE',
      headers: { 'X-Vault-Token': this.config.token },
    });

    if (!resp.ok) {
      throw new AppError(
        'CREDENTIAL_ERROR',
        `Failed to delete credential from Vault: ${resp.statusText}`,
        { credentialRef },
      );
    }
  }
}
