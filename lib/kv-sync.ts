import { z } from 'zod';
import { Sha256HexSchema } from './persistence-contracts';

export interface CloudflareKvConfig {
  accountId: string;
  namespaceId: string;
  apiToken: string;
}

export interface KvSyncResult {
  status: 'synced' | 'skipped' | 'failed';
  reason?: string;
}

const CLOUDFLARE_ID_REGEX = /^[0-9a-f]{32}$/i;
const DomainUuidSchema = z.string().uuid();
const CloudflareApiResponseSchema = z.object({
  success: z.boolean(),
});

const CLOUDFLARE_API_BASE = 'https://api.cloudflare.com/client/v4';
const CLOUDFLARE_TIMEOUT_MS = 8000;

export function loadCloudflareKvConfig(
  env: Record<string, string | undefined> = process.env
): CloudflareKvConfig | null {
  const accountId = env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const namespaceId = env.CLOUDFLARE_KV_NAMESPACE_ID?.trim();
  const apiToken = env.CLOUDFLARE_API_TOKEN?.trim();

  if (!accountId || !namespaceId || !apiToken) {
    return null;
  }

  if (!CLOUDFLARE_ID_REGEX.test(accountId) || !CLOUDFLARE_ID_REGEX.test(namespaceId)) {
    return null;
  }

  return {
    accountId: accountId.toLowerCase(),
    namespaceId: namespaceId.toLowerCase(),
    apiToken,
  };
}

function buildKvEntryUrl(config: CloudflareKvConfig, keyHash: string): string | null {
  if (
    !CLOUDFLARE_ID_REGEX.test(config.accountId) ||
    !CLOUDFLARE_ID_REGEX.test(config.namespaceId)
  ) {
    return null;
  }
  const parsedHash = Sha256HexSchema.safeParse(keyHash);
  if (!parsedHash.success) {
    return null;
  }
  const cleanAccount = config.accountId.toLowerCase();
  const cleanNamespace = config.namespaceId.toLowerCase();
  return `${CLOUDFLARE_API_BASE}/accounts/${cleanAccount}/storage/kv/namespaces/${cleanNamespace}/values/keyhash:${parsedHash.data}`;
}

export async function syncDomainKeyHashToKv(
  input: { keyHash: string; domainId: string },
  config: CloudflareKvConfig | null,
  fetchImpl: typeof fetch = fetch
): Promise<KvSyncResult> {
  if (!config) {
    return {
      status: 'skipped',
      reason: 'Cloudflare KV sync env vars are not configured.',
    };
  }

  const parsedDomainId = DomainUuidSchema.safeParse(input.domainId);
  if (!parsedDomainId.success) {
    return {
      status: 'failed',
      reason: 'Invalid domain UUID for KV sync.',
    };
  }

  const url = buildKvEntryUrl(config, input.keyHash);
  if (!url) {
    return {
      status: 'failed',
      reason: 'Invalid Cloudflare ID or SHA-256 key hash format.',
    };
  }

  try {
    const response = await fetchImpl(url, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${config.apiToken}`,
        'Content-Type': 'text/plain; charset=utf-8',
      },
      body: parsedDomainId.data,
      signal: AbortSignal.timeout(CLOUDFLARE_TIMEOUT_MS),
    });

    if (!response.ok) {
      return {
        status: 'failed',
        reason: `Cloudflare KV responded with HTTP ${response.status}.`,
      };
    }

    const parsedBody = CloudflareApiResponseSchema.safeParse(
      await response.json().catch(() => null)
    );
    if (!parsedBody.success || !parsedBody.data.success) {
      return {
        status: 'failed',
        reason: 'Cloudflare KV returned an unexpected response.',
      };
    }

    return { status: 'synced' };
  } catch {
    return {
      status: 'failed',
      reason: 'Cloudflare KV sync request failed or timed out.',
    };
  }
}

export async function deleteDomainKeyHashFromKv(
  keyHash: string,
  config: CloudflareKvConfig | null,
  fetchImpl: typeof fetch = fetch
): Promise<KvSyncResult> {
  if (!config) {
    return {
      status: 'skipped',
      reason: 'Cloudflare KV sync env vars are not configured.',
    };
  }

  const url = buildKvEntryUrl(config, keyHash);
  if (!url) {
    return {
      status: 'failed',
      reason: 'Invalid Cloudflare ID or SHA-256 key hash format.',
    };
  }

  try {
    const response = await fetchImpl(url, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${config.apiToken}`,
      },
      signal: AbortSignal.timeout(CLOUDFLARE_TIMEOUT_MS),
    });

    if (!response.ok) {
      return {
        status: 'failed',
        reason: `Cloudflare KV delete responded with HTTP ${response.status}.`,
      };
    }

    const parsedBody = CloudflareApiResponseSchema.safeParse(
      await response.json().catch(() => null)
    );
    if (!parsedBody.success || !parsedBody.data.success) {
      return {
        status: 'failed',
        reason: 'Cloudflare KV delete returned an unexpected response.',
      };
    }

    return { status: 'synced' };
  } catch {
    return {
      status: 'failed',
      reason: 'Cloudflare KV delete request failed or timed out.',
    };
  }
}
