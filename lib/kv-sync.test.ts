import assert from 'node:assert/strict';
import test from 'node:test';
import {
  deleteDomainKeyHashFromKv,
  loadCloudflareKvConfig,
  syncDomainKeyHashToKv,
  type CloudflareKvConfig,
} from './kv-sync';

const SAMPLE_ACCOUNT_ID = 'a'.repeat(32);
const SAMPLE_NAMESPACE_ID = 'b'.repeat(32);
const SAMPLE_KEY_HASH = 'c'.repeat(64);
const SAMPLE_DOMAIN_ID = '11111111-1111-4111-8111-111111111111';
const SAMPLE_KV_CONFIG: CloudflareKvConfig = {
  accountId: SAMPLE_ACCOUNT_ID,
  namespaceId: SAMPLE_NAMESPACE_ID,
  apiToken: 'cf-mock-tok',
};

test('loadCloudflareKvConfig returns null when missing or invalid and lowercases valid IDs', () => {
  assert.equal(loadCloudflareKvConfig({}), null);
  assert.equal(
    loadCloudflareKvConfig({
      CLOUDFLARE_ACCOUNT_ID: '../traversal',
      CLOUDFLARE_KV_NAMESPACE_ID: SAMPLE_NAMESPACE_ID,
      CLOUDFLARE_API_TOKEN: 'cf-mock-tok',
    }),
    null
  );
  assert.equal(
    loadCloudflareKvConfig({
      CLOUDFLARE_ACCOUNT_ID: SAMPLE_ACCOUNT_ID,
      CLOUDFLARE_KV_NAMESPACE_ID: 'not-hex',
      CLOUDFLARE_API_TOKEN: 'cf-mock-tok',
    }),
    null
  );

  const loaded = loadCloudflareKvConfig({
    CLOUDFLARE_ACCOUNT_ID: SAMPLE_ACCOUNT_ID.toUpperCase(),
    CLOUDFLARE_KV_NAMESPACE_ID: SAMPLE_NAMESPACE_ID.toUpperCase(),
    CLOUDFLARE_API_TOKEN: ' cf-mock-tok ',
  });
  assert.deepEqual(loaded, SAMPLE_KV_CONFIG);
});

test('syncDomainKeyHashToKv skips when unconfigured without calling fetch', async () => {
  let called = false;
  const guardFetch: typeof fetch = async () => {
    called = true;
    throw new Error('fetch should not be called');
  };

  const result = await syncDomainKeyHashToKv(
    { keyHash: SAMPLE_KEY_HASH, domainId: SAMPLE_DOMAIN_ID },
    null,
    guardFetch
  );
  assert.equal(result.status, 'skipped');
  assert.equal(called, false);
});

test('syncDomainKeyHashToKv rejects raw ingest keys, bad hashes, path traversal IDs, and bad UUIDs', async () => {
  let called = false;
  const guardFetch: typeof fetch = async () => {
    called = true;
    throw new Error('fetch should not be called');
  };

  const rawKeyAttempt = await syncDomainKeyHashToKv(
    { keyHash: 'atg_live_raw_key_must_fail', domainId: SAMPLE_DOMAIN_ID },
    SAMPLE_KV_CONFIG,
    guardFetch
  );
  assert.equal(rawKeyAttempt.status, 'failed');

  const upperHash = await syncDomainKeyHashToKv(
    { keyHash: SAMPLE_KEY_HASH.toUpperCase(), domainId: SAMPLE_DOMAIN_ID },
    SAMPLE_KV_CONFIG,
    guardFetch
  );
  assert.equal(upperHash.status, 'failed');

  const traversalCfg: CloudflareKvConfig = {
    accountId: 'a/../b',
    namespaceId: SAMPLE_NAMESPACE_ID,
    apiToken: 'cf-mock-tok',
  };
  const badCfgAttempt = await syncDomainKeyHashToKv(
    { keyHash: SAMPLE_KEY_HASH, domainId: SAMPLE_DOMAIN_ID },
    traversalCfg,
    guardFetch
  );
  assert.equal(badCfgAttempt.status, 'failed');

  const badDomainAttempt = await syncDomainKeyHashToKv(
    { keyHash: SAMPLE_KEY_HASH, domainId: 'not-a-uuid' },
    SAMPLE_KV_CONFIG,
    guardFetch
  );
  assert.equal(badDomainAttempt.status, 'failed');
  assert.equal(called, false);
});

test('syncDomainKeyHashToKv sends PUT to keyhash:<sha256> with plain domainId and Bearer auth', async () => {
  let capturedUrl = '';
  let capturedMethod = '';
  let capturedHeaders: Record<string, string> = {};
  let capturedBody = '';

  const mockFetch: typeof fetch = async (input, init) => {
    capturedUrl = String(input);
    capturedMethod = init?.method ?? '';
    capturedHeaders = Object.fromEntries(new Headers(init?.headers).entries());
    capturedBody = typeof init?.body === 'string' ? init.body : '';
    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  const result = await syncDomainKeyHashToKv(
    { keyHash: SAMPLE_KEY_HASH, domainId: SAMPLE_DOMAIN_ID },
    SAMPLE_KV_CONFIG,
    mockFetch
  );

  assert.deepEqual(result, { status: 'synced' });
  assert.equal(capturedMethod, 'PUT');
  assert.equal(
    capturedUrl,
    `https://api.cloudflare.com/client/v4/accounts/${SAMPLE_ACCOUNT_ID}/storage/kv/namespaces/${SAMPLE_NAMESPACE_ID}/values/keyhash:${SAMPLE_KEY_HASH}`
  );
  assert.equal(capturedHeaders.authorization, `Bearer ${SAMPLE_KV_CONFIG.apiToken}`);
  assert.match(capturedHeaders['content-type'] ?? '', /^text\/plain/);
  assert.equal(capturedBody, SAMPLE_DOMAIN_ID);
});

test('syncDomainKeyHashToKv returns failed on HTTP 500, invalid JSON, success:false, or network error', async () => {
  const httpFail = await syncDomainKeyHashToKv(
    { keyHash: SAMPLE_KEY_HASH, domainId: SAMPLE_DOMAIN_ID },
    SAMPLE_KV_CONFIG,
    async () => new Response('boom', { status: 500 })
  );
  assert.equal(httpFail.status, 'failed');
  assert.match(httpFail.reason ?? '', /500/);

  const badJson = await syncDomainKeyHashToKv(
    { keyHash: SAMPLE_KEY_HASH, domainId: SAMPLE_DOMAIN_ID },
    SAMPLE_KV_CONFIG,
    async () => new Response('not-json', { status: 200 })
  );
  assert.equal(badJson.status, 'failed');

  const cfFalse = await syncDomainKeyHashToKv(
    { keyHash: SAMPLE_KEY_HASH, domainId: SAMPLE_DOMAIN_ID },
    SAMPLE_KV_CONFIG,
    async () => new Response(JSON.stringify({ success: false }), { status: 200 })
  );
  assert.equal(cfFalse.status, 'failed');

  const networkFail = await syncDomainKeyHashToKv(
    { keyHash: SAMPLE_KEY_HASH, domainId: SAMPLE_DOMAIN_ID },
    SAMPLE_KV_CONFIG,
    async () => {
      throw new Error('timeout');
    }
  );
  assert.equal(networkFail.status, 'failed');
});

test('deleteDomainKeyHashFromKv handles skipped, validation failure, and DELETE success', async () => {
  const skipped = await deleteDomainKeyHashFromKv(SAMPLE_KEY_HASH, null);
  assert.equal(skipped.status, 'skipped');

  const invalid = await deleteDomainKeyHashFromKv('atg_live_raw_key', SAMPLE_KV_CONFIG);
  assert.equal(invalid.status, 'failed');

  let capturedUrl = '';
  let capturedMethod = '';
  const ok = await deleteDomainKeyHashFromKv(SAMPLE_KEY_HASH, SAMPLE_KV_CONFIG, async (input, init) => {
    capturedUrl = String(input);
    capturedMethod = init?.method ?? '';
    return new Response(JSON.stringify({ success: true }), { status: 200 });
  });

  assert.deepEqual(ok, { status: 'synced' });
  assert.equal(capturedMethod, 'DELETE');
  assert.equal(
    capturedUrl,
    `https://api.cloudflare.com/client/v4/accounts/${SAMPLE_ACCOUNT_ID}/storage/kv/namespaces/${SAMPLE_NAMESPACE_ID}/values/keyhash:${SAMPLE_KEY_HASH}`
  );
});
