import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  authorizeDomainRequest,
  createDomainRecord,
  deleteDomainWithKvRevocation,
  extractBearerToken,
  generateIngestKey,
  listCallerOrganizations,
  listDomainRecords,
  loadSupabaseDomainConfig,
  rotateDomainIngestKey,
  UpdateDomainPolicyRequestSchema,
  updateDomainPolicyPreset,
  type SupabaseDomainConfig,
} from './domain-provisioning';

const SAMPLE_ORG_ID = '11111111-1111-4111-8111-111111111111';
const SAMPLE_DOMAIN_ID = '22222222-2222-4222-8222-222222222222';
const SAMPLE_USER_ID = '33333333-3333-4333-8333-333333333333';
const SAMPLE_ADMIN_TOKEN = 'fixture-admin-token-1';
const SAMPLE_CONFIG: SupabaseDomainConfig = {
  supabaseUrl: 'https://example-project.supabase.co',
  serviceRoleKey: 'sb_secret_mock',
  adminToken: SAMPLE_ADMIN_TOKEN,
};

const SAMPLE_ROW = {
  id: SAMPLE_DOMAIN_ID,
  org_id: SAMPLE_ORG_ID,
  hostname: 'example.com',
  ingest_key_prefix: 'atg_live_12345678',
  verified_at: null,
  latest_gravity_score: null,
  policy_json: { preset: 'visibility', bots: {} },
  created_at: '2026-12-31T12:00:00Z',
};

test('generateIngestKey produces unique CSPRNG atg_live_ keys with matching SHA-256 hash', async () => {
  const first = await generateIngestKey();
  const second = await generateIngestKey();

  assert.notEqual(first.rawKey, second.rawKey);
  assert.equal(first.rawKey.startsWith('atg_live_'), true);
  assert.equal(first.keyPrefix.startsWith('atg_live_'), true);
  assert.equal(first.keyPrefix.length, 'atg_live_'.length + 8);
  assert.equal(first.rawKey.startsWith(first.keyPrefix), true);
  assert.match(first.keyHash, /^[0-9a-f]{64}$/);

  const expectedHash = crypto.createHash('sha256').update(first.rawKey).digest('hex');
  assert.equal(first.keyHash, expectedHash);
});

test('loadSupabaseDomainConfig fails closed on missing or insecure URLs and reads optional adminToken', () => {
  assert.equal(loadSupabaseDomainConfig({}), null);
  assert.equal(
    loadSupabaseDomainConfig({
      SUPABASE_URL: 'http://insecure.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test',
    }),
    null
  );
  const loaded = loadSupabaseDomainConfig({
    SUPABASE_URL: 'https://example-project.supabase.co/',
    SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test',
    DOMAINS_ADMIN_TOKEN: 'short',
  });
  assert.deepEqual(loaded, {
    supabaseUrl: 'https://example-project.supabase.co',
    serviceRoleKey: 'sb_secret_test',
  });

  const withAdmin = loadSupabaseDomainConfig({
    SUPABASE_URL: 'https://example-project.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test',
    DOMAINS_ADMIN_TOKEN: SAMPLE_ADMIN_TOKEN,
  });
  assert.equal(withAdmin?.adminToken, SAMPLE_ADMIN_TOKEN);
});

test('createDomainRecord fails closed when unconfigured and rejects SSRF/invalid hostnames and bad orgId', async () => {
  let called = false;
  const guardFetch: typeof fetch = async () => {
    called = true;
    throw new Error('fetch should not be called');
  };

  const unconfigured = await createDomainRecord(
    { orgId: SAMPLE_ORG_ID, hostname: 'example.com' },
    null,
    guardFetch
  );
  assert.equal(unconfigured.statusCode, 503);
  assert.equal(called, false);

  for (const badHost of ['127.0.0.1', 'localhost', '169.254.169.254', '10.0.0.1', '::1', 'example.com:8080', 'ftp://example.com']) {
    const res = await createDomainRecord(
      { orgId: SAMPLE_ORG_ID, hostname: badHost },
      SAMPLE_CONFIG,
      guardFetch
    );
    assert.equal(res.statusCode, 400, `Expected 400 for blocked host ${badHost}`);
    assert.equal(called, false);
  }

  const badOrg = await createDomainRecord(
    { orgId: 'not-a-uuid', hostname: 'example.com' },
    SAMPLE_CONFIG,
    guardFetch
  );
  assert.equal(badOrg.statusCode, 400);
  assert.equal(called, false);
});

test('createDomainRecord stores only SHA-256 hash, omits Authorization Bearer for sb_secret_, and returns raw key once', async () => {
  let capturedUrl = '';
  let capturedHeaders: Record<string, string> = {};
  let capturedBody = '';

  const mockFetch: typeof fetch = async (input, init) => {
    capturedUrl = String(input);
    capturedHeaders = Object.fromEntries(new Headers(init?.headers).entries());
    capturedBody = typeof init?.body === 'string' ? init.body : '';
    const payload = JSON.parse(capturedBody) as { ingest_key_prefix: string; hostname: string };
    return new Response(
      JSON.stringify([
        {
          ...SAMPLE_ROW,
          hostname: payload.hostname,
          ingest_key_prefix: payload.ingest_key_prefix,
        },
      ]),
      { status: 201, headers: { 'Content-Type': 'application/json' } }
    );
  };

  const result = await createDomainRecord(
    { orgId: SAMPLE_ORG_ID, hostname: 'HTTPS://Example.COM/docs', policyPreset: 'protect_training' },
    SAMPLE_CONFIG,
    mockFetch
  );

  assert.equal(result.statusCode, 201);
  if (result.statusCode !== 201) return;

  assert.equal(result.body.domain.hostname, 'example.com');
  assert.equal(result.body.ingestKey.startsWith('atg_live_'), true);
  assert.equal(result.body.domain.ingestKeyPrefix.startsWith('atg_live_'), true);
  assert.equal('ingest_key_hash' in result.body.domain, false);
  assert.equal('ingestKeyHash' in result.body.domain, false);

  assert.equal(capturedUrl.includes('select=id,org_id,hostname,ingest_key_prefix,'), true);
  assert.equal(capturedUrl.includes('ingest_key_hash'), false);
  assert.equal(capturedHeaders.apikey, SAMPLE_CONFIG.serviceRoleKey);
  assert.equal('authorization' in capturedHeaders, false);

  // Raw ingest key MUST NEVER appear in the database payload.
  assert.equal(capturedBody.includes(result.body.ingestKey), false);
  const parsedDbPayload = JSON.parse(capturedBody) as Record<string, unknown>;
  const expectedHash = crypto.createHash('sha256').update(result.body.ingestKey).digest('hex');
  assert.equal(parsedDbPayload.ingest_key_hash, expectedHash);
  assert.equal(parsedDbPayload.org_id, SAMPLE_ORG_ID);
  assert.equal(parsedDbPayload.hostname, 'example.com');
  assert.deepEqual(parsedDbPayload.policy_json, { preset: 'protect_training', bots: {} });
});

test('createDomainRecord returns 409 on duplicate constraint conflict', async () => {
  const mockFetch: typeof fetch = async () =>
    new Response(JSON.stringify({ code: '23505', message: 'duplicate key value violates unique constraint' }), {
      status: 409,
      headers: { 'Content-Type': 'application/json' },
    });

  const result = await createDomainRecord(
    { orgId: SAMPLE_ORG_ID, hostname: 'example.com' },
    SAMPLE_CONFIG,
    mockFetch
  );
  assert.equal(result.statusCode, 409);
});

test('listDomainRecords projects safe columns, omits hashes, and uses Bearer for legacy JWT service key', async () => {
  let capturedUrl = '';
  let capturedHeaders: Record<string, string> = {};

  const legacyConfig: SupabaseDomainConfig = {
    supabaseUrl: 'https://example-project.supabase.co',
    serviceRoleKey: 'legacy.jwt.service-key',
  };

  const mockFetch: typeof fetch = async (input, init) => {
    capturedUrl = String(input);
    capturedHeaders = Object.fromEntries(new Headers(init?.headers).entries());
    return new Response(JSON.stringify([SAMPLE_ROW]), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  const result = await listDomainRecords(SAMPLE_ORG_ID, legacyConfig, mockFetch);
  assert.equal(result.statusCode, 200);
  if (result.statusCode !== 200) return;

  assert.equal(result.body.domains.length, 1);
  assert.equal(result.body.domains[0]?.hostname, 'example.com');
  assert.equal('ingest_key_hash' in (result.body.domains[0] ?? {}), false);
  assert.equal(capturedUrl.includes('ingest_key_hash'), false);
  assert.equal(capturedUrl.includes(`org_id=eq.${SAMPLE_ORG_ID}`), true);
  assert.equal(capturedHeaders.authorization, `Bearer ${legacyConfig.serviceRoleKey}`);

  const invalid = await listDomainRecords('bad-org-id', legacyConfig, mockFetch);
  assert.equal(invalid.statusCode, 400);

  const missingCfg = await listDomainRecords(SAMPLE_ORG_ID, null, mockFetch);
  assert.equal(missingCfg.statusCode, 503);
});

test('authorizeDomainRequest enforces fail-closed 401/403/503 and verifies org membership role', async () => {
  assert.equal(extractBearerToken(null), null);
  assert.equal(extractBearerToken('Basic abc'), null);
  assert.equal(extractBearerToken('Bearer tok_123'), 'tok_123');

  const unconfigured = await authorizeDomainRequest(`Bearer ${SAMPLE_ADMIN_TOKEN}`, SAMPLE_ORG_ID, 'write', null);
  assert.equal(unconfigured.ok, false);
  if (!unconfigured.ok) assert.equal(unconfigured.statusCode, 503);

  const noHeader = await authorizeDomainRequest(null, SAMPLE_ORG_ID, 'read', SAMPLE_CONFIG);
  assert.equal(noHeader.ok, false);
  if (!noHeader.ok) assert.equal(noHeader.statusCode, 401);

  const adminOk = await authorizeDomainRequest(
    `Bearer ${SAMPLE_ADMIN_TOKEN}`,
    SAMPLE_ORG_ID,
    'write',
    SAMPLE_CONFIG
  );
  assert.deepEqual(adminOk, { ok: true, kind: 'admin' });

  // Non-admin member: allowed to read, denied to write.
  const memberFetch: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: SAMPLE_USER_ID }), { status: 200 });
    }
    return new Response(JSON.stringify([{ role: 'member' }]), { status: 200 });
  };

  const memberRead = await authorizeDomainRequest('Bearer user-jwt', SAMPLE_ORG_ID, 'read', SAMPLE_CONFIG, memberFetch);
  assert.deepEqual(memberRead, { ok: true, kind: 'user', userId: SAMPLE_USER_ID });

  const memberWrite = await authorizeDomainRequest('Bearer user-jwt', SAMPLE_ORG_ID, 'write', SAMPLE_CONFIG, memberFetch);
  assert.equal(memberWrite.ok, false);
  if (!memberWrite.ok) assert.equal(memberWrite.statusCode, 403);

  // Admin member: allowed to write.
  const adminMemberFetch: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: SAMPLE_USER_ID }), { status: 200 });
    }
    return new Response(JSON.stringify([{ role: 'admin' }]), { status: 200 });
  };
  const adminWrite = await authorizeDomainRequest(
    'Bearer admin-jwt',
    SAMPLE_ORG_ID,
    'write',
    SAMPLE_CONFIG,
    adminMemberFetch
  );
  assert.deepEqual(adminWrite, { ok: true, kind: 'user', userId: SAMPLE_USER_ID });

  // Non-member: denied read with 403.
  const outsiderFetch: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: SAMPLE_USER_ID }), { status: 200 });
    }
    return new Response(JSON.stringify([]), { status: 200 });
  };
  const outsiderRead = await authorizeDomainRequest('Bearer other-jwt', SAMPLE_ORG_ID, 'read', SAMPLE_CONFIG, outsiderFetch);
  assert.equal(outsiderRead.ok, false);
  if (!outsiderRead.ok) assert.equal(outsiderRead.statusCode, 403);

  // Invalid JWT: 401.
  const invalidJwtFetch: typeof fetch = async () => new Response(JSON.stringify({ msg: 'Invalid JWT' }), { status: 401 });
  const badJwt = await authorizeDomainRequest('Bearer bad-jwt', SAMPLE_ORG_ID, 'read', SAMPLE_CONFIG, invalidJwtFetch);
  assert.equal(badJwt.ok, false);
  if (!badJwt.ok) assert.equal(badJwt.statusCode, 401);
});

test('app/api/domains/route.ts enforces runtime nodejs, auth gate, no-store, and zero hash exposure', () => {
  const routeSource = fs.readFileSync(path.join(process.cwd(), 'app/api/domains/route.ts'), 'utf8');
  assert.match(routeSource, /export const runtime = 'nodejs'/);
  assert.match(routeSource, /loadSupabaseDomainConfig/);
  assert.match(routeSource, /authorizeDomainRequest/);
  assert.match(routeSource, /'Cache-Control': 'no-store'/);
  assert.match(routeSource, /503/);
  assert.equal(/ingest_key_hash/.test(routeSource), false);
});

test('DomainProvisioningPanel keeps tokens in memory only, never exposes hashes, and mounts on /settings', () => {
  const panelSource = fs.readFileSync(
    path.join(process.cwd(), 'components/DomainProvisioningPanel.tsx'),
    'utf8'
  );
  assert.match(panelSource, /\/api\/domains/);
  assert.match(panelSource, /type="password"/);
  assert.match(panelSource, /setOneTimeKey\(null\)/);
  assert.match(panelSource, /role="alert"/);
  assert.equal(/localStorage/.test(panelSource), false);
  assert.equal(/sessionStorage/.test(panelSource), false);
  assert.equal(/document\.cookie/.test(panelSource), false);
  assert.equal(/ingest_key_hash/.test(panelSource), false);

  const settingsSource = fs.readFileSync(path.join(process.cwd(), 'app/settings/page.tsx'), 'utf8');
  assert.match(settingsSource, /DomainProvisioningPanel/);
  assert.match(panelSource, /edgeSync/);
  assert.match(panelSource, /Edge KV:/);
});

test('createDomainRecord returns honest edgeSync status and never sends raw ingestKey to Cloudflare KV', async () => {
  const requests: Array<{ url: string; method: string; body: string }> = [];
  const kvConfig = {
    accountId: 'a'.repeat(32),
    namespaceId: 'b'.repeat(32),
    apiToken: 'cf-mock-tok',
  };

  const mockFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    const body = typeof init?.body === 'string' ? init.body : '';
    requests.push({ url, method: init?.method ?? 'GET', body });

    if (url.includes('/rest/v1/domains')) {
      const payload = JSON.parse(body) as { ingest_key_prefix: string; hostname: string };
      return new Response(
        JSON.stringify([
          { ...SAMPLE_ROW, hostname: payload.hostname, ingest_key_prefix: payload.ingest_key_prefix },
        ]),
        { status: 201 }
      );
    }

    return new Response(JSON.stringify({ success: true }), { status: 200 });
  };

  const synced = await createDomainRecord(
    { orgId: SAMPLE_ORG_ID, hostname: 'example.com' },
    SAMPLE_CONFIG,
    mockFetch,
    { kvConfig }
  );
  assert.equal(synced.statusCode, 201);
  if (synced.statusCode !== 201) return;

  assert.deepEqual(synced.body.edgeSync, { status: 'synced' });
  const kvReq = requests.find((r) => r.url.includes('api.cloudflare.com'));
  assert.equal(Boolean(kvReq), true);
  assert.equal(kvReq?.method, 'PUT');
  assert.equal(kvReq?.body, SAMPLE_DOMAIN_ID);
  assert.equal(kvReq?.url.includes(synced.body.ingestKey), false);
  const expectedHash = crypto.createHash('sha256').update(synced.body.ingestKey).digest('hex');
  assert.equal(kvReq?.url.endsWith(`/values/keyhash:${expectedHash}`), true);

  // Skipped when kvConfig is null (does not fail domain creation).
  const skipped = await createDomainRecord(
    { orgId: SAMPLE_ORG_ID, hostname: 'example.com' },
    SAMPLE_CONFIG,
    mockFetch,
    { kvConfig: null }
  );
  assert.equal(skipped.statusCode, 201);
  if (skipped.statusCode === 201) {
    assert.equal(skipped.body.edgeSync.status, 'skipped');
  }
});

test('rotateDomainIngestKey enforces UUIDs, cross-tenant 404, CAS 409, and safe KV PUT-before-DELETE', async () => {
  const oldHash = 'd'.repeat(64);
  const kvConfig = {
    accountId: 'a'.repeat(32),
    namespaceId: 'b'.repeat(32),
    apiToken: 'cf-mock-tok',
  };

  const unconfigured = await rotateDomainIngestKey(SAMPLE_DOMAIN_ID, SAMPLE_ORG_ID, null);
  assert.equal(unconfigured.statusCode, 503);

  const badIds = await rotateDomainIngestKey('bad-id', SAMPLE_ORG_ID, SAMPLE_CONFIG);
  assert.equal(badIds.statusCode, 400);

  // Cross-tenant or missing domain returns 404 without patching or touching KV.
  const notFound = await rotateDomainIngestKey(
    SAMPLE_DOMAIN_ID,
    SAMPLE_ORG_ID,
    SAMPLE_CONFIG,
    async () => new Response(JSON.stringify([]), { status: 200 }),
    { kvConfig }
  );
  assert.equal(notFound.statusCode, 404);

  // Concurrent rotation CAS conflict returns 409 without touching KV.
  let kvCalledOnConflict = false;
  const casConflict = await rotateDomainIngestKey(
    SAMPLE_DOMAIN_ID,
    SAMPLE_ORG_ID,
    SAMPLE_CONFIG,
    async (input, init) => {
      const url = String(input);
      if (url.includes('api.cloudflare.com')) {
        kvCalledOnConflict = true;
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }
      if ((init?.method ?? 'GET') === 'GET') {
        return new Response(JSON.stringify([{ id: SAMPLE_DOMAIN_ID, ingest_key_hash: oldHash }]), {
          status: 200,
        });
      }
      return new Response(JSON.stringify([]), { status: 200 });
    },
    { kvConfig }
  );
  assert.equal(casConflict.statusCode, 409);
  assert.equal(kvCalledOnConflict, false);

  // Happy path: CAS PATCH -> KV PUT new hash -> KV DELETE old hash (never sending raw key).
  const sequence: Array<{ method: string; url: string; body: string }> = [];
  const rotated = await rotateDomainIngestKey(
    SAMPLE_DOMAIN_ID,
    SAMPLE_ORG_ID,
    SAMPLE_CONFIG,
    async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const body = typeof init?.body === 'string' ? init.body : '';
      sequence.push({ method, url, body });

      if (url.includes('api.cloudflare.com')) {
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }
      if (method === 'GET') {
        return new Response(JSON.stringify([{ id: SAMPLE_DOMAIN_ID, ingest_key_hash: oldHash }]), {
          status: 200,
        });
      }
      const patch = JSON.parse(body) as { ingest_key_prefix: string };
      return new Response(
        JSON.stringify([{ ...SAMPLE_ROW, ingest_key_prefix: patch.ingest_key_prefix }]),
        { status: 200 }
      );
    },
    { kvConfig }
  );

  assert.equal(rotated.statusCode, 200);
  if (rotated.statusCode !== 200) return;

  assert.equal(rotated.body.ingestKey.startsWith('atg_live_'), true);
  assert.deepEqual(rotated.body.edgeSync, { status: 'synced' });
  assert.deepEqual(rotated.body.oldKeyRevoked, { status: 'synced' });
  assert.equal('ingest_key_hash' in rotated.body.domain, false);
  assert.equal('ingestKeyHash' in rotated.body.domain, false);

  const newHash = crypto.createHash('sha256').update(rotated.body.ingestKey).digest('hex');
  assert.deepEqual(
    sequence.map((entry) => entry.method),
    ['GET', 'PATCH', 'PUT', 'DELETE']
  );
  assert.equal(sequence[1]?.url.includes(`ingest_key_hash=eq.${oldHash}`), true);
  assert.equal(sequence[1]?.body.includes(rotated.body.ingestKey), false);
  assert.equal(sequence[2]?.url.endsWith(`/values/keyhash:${newHash}`), true);
  assert.equal(sequence[2]?.body, SAMPLE_DOMAIN_ID);
  assert.equal(sequence[3]?.url.endsWith(`/values/keyhash:${oldHash}`), true);

  // If new key KV sync fails, old key MUST NOT be revoked (prevents live outage).
  let deletedOldAfterFailure = false;
  const syncFail = await rotateDomainIngestKey(
    SAMPLE_DOMAIN_ID,
    SAMPLE_ORG_ID,
    SAMPLE_CONFIG,
    async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.includes('api.cloudflare.com')) {
        if (method === 'DELETE') deletedOldAfterFailure = true;
        return new Response('err', { status: 500 });
      }
      if (method === 'GET') {
        return new Response(JSON.stringify([{ id: SAMPLE_DOMAIN_ID, ingest_key_hash: oldHash }]), {
          status: 200,
        });
      }
      const patch = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as {
        ingest_key_prefix: string;
      };
      return new Response(
        JSON.stringify([{ ...SAMPLE_ROW, ingest_key_prefix: patch.ingest_key_prefix }]),
        { status: 200 }
      );
    },
    { kvConfig }
  );
  assert.equal(syncFail.statusCode, 200);
  if (syncFail.statusCode === 200) {
    assert.equal(syncFail.body.edgeSync.status, 'failed');
    assert.equal(syncFail.body.oldKeyRevoked.status, 'skipped');
  }
  assert.equal(deletedOldAfterFailure, false);
});

test('rotate-key route enforces runtime nodejs, auth gate, no-store, and zero hash exposure', () => {
  const routeSource = fs.readFileSync(
    path.join(process.cwd(), 'app/api/domains/[id]/rotate-key/route.ts'),
    'utf8'
  );
  assert.match(routeSource, /export const runtime = 'nodejs'/);
  assert.match(routeSource, /loadSupabaseDomainConfig/);
  assert.match(routeSource, /extractBearerToken/);
  assert.match(routeSource, /authorizeDomainRequest/);
  assert.match(routeSource, /rotateDomainIngestKey/);
  assert.match(routeSource, /'Cache-Control': 'no-store'/);
  assert.equal(/ingest_key_hash/.test(routeSource), false);

  const panelSource = fs.readFileSync(
    path.join(process.cwd(), 'components/DomainProvisioningPanel.tsx'),
    'utf8'
  );
  assert.match(panelSource, /rotate-key/);
  assert.match(panelSource, /Old key revocation:/);
});

test('deleteDomainWithKvRevocation enforces UUIDs, cross-tenant 404, CAS 409, and honest KV revocation', async () => {
  const existingHash = 'e'.repeat(64);
  const kvConfig = {
    accountId: 'a'.repeat(32),
    namespaceId: 'b'.repeat(32),
    apiToken: 'cf-mock-tok',
  };

  const unconfigured = await deleteDomainWithKvRevocation(SAMPLE_DOMAIN_ID, SAMPLE_ORG_ID, null);
  assert.equal(unconfigured.statusCode, 503);

  const badIds = await deleteDomainWithKvRevocation('bad-id', SAMPLE_ORG_ID, SAMPLE_CONFIG);
  assert.equal(badIds.statusCode, 400);

  // Cross-tenant or missing domain -> 404, KV DELETE MUST NOT be called.
  let kvCalledOn404 = false;
  const notFound = await deleteDomainWithKvRevocation(
    SAMPLE_DOMAIN_ID,
    SAMPLE_ORG_ID,
    SAMPLE_CONFIG,
    async (input) => {
      if (String(input).includes('api.cloudflare.com')) {
        kvCalledOn404 = true;
      }
      return new Response(JSON.stringify([]), { status: 200 });
    },
    { kvConfig }
  );
  assert.equal(notFound.statusCode, 404);
  assert.equal(kvCalledOn404, false);

  // CAS DELETE conflict -> 409, KV DELETE MUST NOT be called.
  let kvCalledOn409 = false;
  const conflict = await deleteDomainWithKvRevocation(
    SAMPLE_DOMAIN_ID,
    SAMPLE_ORG_ID,
    SAMPLE_CONFIG,
    async (input, init) => {
      const url = String(input);
      if (url.includes('api.cloudflare.com')) {
        kvCalledOn409 = true;
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }
      if ((init?.method ?? 'GET') === 'GET') {
        return new Response(
          JSON.stringify([
            {
              id: SAMPLE_DOMAIN_ID,
              org_id: SAMPLE_ORG_ID,
              hostname: 'example.com',
              ingest_key_hash: existingHash,
            },
          ]),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify([]), { status: 200 });
    },
    { kvConfig }
  );
  assert.equal(conflict.statusCode, 409);
  assert.equal(kvCalledOn409, false);

  // Happy path: GET -> CAS DELETE -> Cloudflare KV DELETE keyhash:<sha256>.
  const sequence: Array<{ method: string; url: string }> = [];
  const deleted = await deleteDomainWithKvRevocation(
    SAMPLE_DOMAIN_ID,
    SAMPLE_ORG_ID,
    SAMPLE_CONFIG,
    async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      sequence.push({ method, url });
      if (url.includes('api.cloudflare.com')) {
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }
      if (method === 'GET') {
        return new Response(
          JSON.stringify([
            {
              id: SAMPLE_DOMAIN_ID,
              org_id: SAMPLE_ORG_ID,
              hostname: 'example.com',
              ingest_key_hash: existingHash,
            },
          ]),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify([{ id: SAMPLE_DOMAIN_ID }]), { status: 200 });
    },
    { kvConfig }
  );

  assert.equal(deleted.statusCode, 200);
  if (deleted.statusCode !== 200) return;

  assert.equal(deleted.body.deleted, true);
  assert.equal(deleted.body.domainId, SAMPLE_DOMAIN_ID);
  assert.equal(deleted.body.orgId, SAMPLE_ORG_ID);
  assert.equal(deleted.body.hostname, 'example.com');
  assert.deepEqual(deleted.body.edgeKeyRevoked, { status: 'synced' });
  assert.equal('ingest_key_hash' in deleted.body, false);
  assert.equal(JSON.stringify(deleted.body).includes(existingHash), false);
  assert.deepEqual(
    sequence.map((entry) => entry.method),
    ['GET', 'DELETE', 'DELETE']
  );
  assert.equal(sequence[1]?.url.includes(`ingest_key_hash=eq.${existingHash}`), true);
  assert.equal(sequence[2]?.url.endsWith(`/values/keyhash:${existingHash}`), true);

  // Skipped when KV config unset; failed reported honestly without failing Supabase delete.
  const skipped = await deleteDomainWithKvRevocation(
    SAMPLE_DOMAIN_ID,
    SAMPLE_ORG_ID,
    SAMPLE_CONFIG,
    async (_input, init) => {
      if ((init?.method ?? 'GET') === 'GET') {
        return new Response(
          JSON.stringify([
            {
              id: SAMPLE_DOMAIN_ID,
              org_id: SAMPLE_ORG_ID,
              hostname: 'example.com',
              ingest_key_hash: existingHash,
            },
          ]),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify([{ id: SAMPLE_DOMAIN_ID }]), { status: 200 });
    },
    { kvConfig: null }
  );
  assert.equal(skipped.statusCode, 200);
  if (skipped.statusCode === 200) {
    assert.equal(skipped.body.edgeKeyRevoked.status, 'skipped');
  }

  const kvFailed = await deleteDomainWithKvRevocation(
    SAMPLE_DOMAIN_ID,
    SAMPLE_ORG_ID,
    SAMPLE_CONFIG,
    async (input, init) => {
      if (String(input).includes('api.cloudflare.com')) {
        return new Response('err', { status: 500 });
      }
      if ((init?.method ?? 'GET') === 'GET') {
        return new Response(
          JSON.stringify([
            {
              id: SAMPLE_DOMAIN_ID,
              org_id: SAMPLE_ORG_ID,
              hostname: 'example.com',
              ingest_key_hash: existingHash,
            },
          ]),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify([{ id: SAMPLE_DOMAIN_ID }]), { status: 200 });
    },
    { kvConfig }
  );
  assert.equal(kvFailed.statusCode, 200);
  if (kvFailed.statusCode === 200) {
    assert.equal(kvFailed.body.edgeKeyRevoked.status, 'failed');
  }
});

test('DELETE /api/domains/[id] route enforces runtime nodejs, auth gate, no-store, and inline UI confirmation', () => {
  const routeSource = fs.readFileSync(
    path.join(process.cwd(), 'app/api/domains/[id]/route.ts'),
    'utf8'
  );
  assert.match(routeSource, /export const runtime = 'nodejs'/);
  assert.match(routeSource, /export async function DELETE/);
  assert.match(routeSource, /loadSupabaseDomainConfig/);
  assert.match(routeSource, /extractBearerToken/);
  assert.match(routeSource, /authorizeDomainRequest/);
  assert.match(routeSource, /deleteDomainWithKvRevocation/);
  assert.match(routeSource, /'Cache-Control': 'no-store'/);
  assert.equal(/ingest_key_hash/.test(routeSource), false);

  const panelSource = fs.readFileSync(
    path.join(process.cwd(), 'components/DomainProvisioningPanel.tsx'),
    'utf8'
  );
  assert.match(panelSource, /method:\s*'DELETE'/);
  assert.match(panelSource, /Edge KV key revocation/);
  assert.match(panelSource, /Confirm/);
  assert.match(panelSource, /Cancel/);
  assert.equal(/window\.confirm/.test(panelSource), false);
  assert.equal(/window\.alert/.test(panelSource), false);
});

test('updateDomainPolicyPreset enforces UUIDs, preset validation, 404 isolation, and preserves bots overrides', async () => {
  const unconfigured = await updateDomainPolicyPreset(
    SAMPLE_DOMAIN_ID,
    SAMPLE_ORG_ID,
    'protect_training',
    null
  );
  assert.equal(unconfigured.statusCode, 503);

  const badId = await updateDomainPolicyPreset(
    'bad-id',
    SAMPLE_ORG_ID,
    'protect_training',
    SAMPLE_CONFIG
  );
  assert.equal(badId.statusCode, 400);

  // Cross-tenant or missing domain -> 404 without issuing PATCH.
  let patchedOn404 = false;
  const notFound = await updateDomainPolicyPreset(
    SAMPLE_DOMAIN_ID,
    SAMPLE_ORG_ID,
    'monetize_402',
    SAMPLE_CONFIG,
    async (_input, init) => {
      if ((init?.method ?? 'GET') === 'PATCH') {
        patchedOn404 = true;
      }
      return new Response(JSON.stringify([]), { status: 200 });
    }
  );
  assert.equal(notFound.statusCode, 404);
  assert.equal(patchedOn404, false);

  // Happy path: preserves existing policy_json.bots overrides and never exposes ingest_key_hash.
  let capturedPatchUrl = '';
  let capturedPatchBody = '';
  const updated = await updateDomainPolicyPreset(
    SAMPLE_DOMAIN_ID,
    SAMPLE_ORG_ID,
    'monetize_402',
    SAMPLE_CONFIG,
    async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (method === 'GET') {
        return new Response(
          JSON.stringify([
            {
              id: SAMPLE_DOMAIN_ID,
              policy_json: {
                preset: 'visibility',
                bots: { gptbot: 'block' },
                customFlag: true,
              },
            },
          ]),
          { status: 200 }
        );
      }
      capturedPatchUrl = url;
      capturedPatchBody = typeof init?.body === 'string' ? init.body : '';
      const payload = JSON.parse(capturedPatchBody) as { policy_json: Record<string, unknown> };
      return new Response(
        JSON.stringify([{ ...SAMPLE_ROW, policy_json: payload.policy_json }]),
        { status: 200 }
      );
    }
  );

  assert.equal(updated.statusCode, 200);
  if (updated.statusCode !== 200) return;

  assert.equal(capturedPatchUrl.includes(`id=eq.${SAMPLE_DOMAIN_ID}`), true);
  assert.equal(capturedPatchUrl.includes(`org_id=eq.${SAMPLE_ORG_ID}`), true);
  assert.equal(capturedPatchUrl.includes('ingest_key_hash'), false);
  assert.deepEqual(updated.body.domain.policy, {
    preset: 'monetize_402',
    bots: { gptbot: 'block' },
    customFlag: true,
  });
  assert.equal('ingest_key_hash' in updated.body.domain, false);
});

test('PATCH /api/domains/[id] route enforces auth gate, no-store, and inline policy selector UI', () => {
  const routeSource = fs.readFileSync(
    path.join(process.cwd(), 'app/api/domains/[id]/route.ts'),
    'utf8'
  );
  assert.match(routeSource, /export async function PATCH/);
  assert.match(routeSource, /UpdateDomainPolicyRequestSchema/);
  assert.match(routeSource, /updateDomainPolicyPreset/);
  assert.match(routeSource, /'Cache-Control': 'no-store'/);
  assert.equal(/ingest_key_hash/.test(routeSource), false);

  const panelSource = fs.readFileSync(
    path.join(process.cwd(), 'components/DomainProvisioningPanel.tsx'),
    'utf8'
  );
  assert.match(panelSource, /method:\s*'PATCH'/);
  assert.match(panelSource, /policyPreset:\s*nextPreset/);
  assert.match(panelSource, /Default edge policy for/);
});

test('updateDomainPolicyPreset validates botOverrides against AI_BOT_REGISTRY and merges cleanly', async () => {
  // Backwards-compatible request without botOverrides still parses cleanly.
  const baseParsed = UpdateDomainPolicyRequestSchema.safeParse({
    orgId: SAMPLE_ORG_ID,
    policyPreset: 'visibility',
  });
  assert.equal(baseParsed.success, true);

  // Unknown bot ID rejected by schema and by updateDomainPolicyPreset (400 without fetch).
  const badBotParsed = UpdateDomainPolicyRequestSchema.safeParse({
    orgId: SAMPLE_ORG_ID,
    policyPreset: 'protect_training',
    botOverrides: { 'fake-scraper-bot': 'block' },
  });
  assert.equal(badBotParsed.success, false);

  let fetchedOnBadBot = false;
  const badBotRes = await updateDomainPolicyPreset(
    SAMPLE_DOMAIN_ID,
    SAMPLE_ORG_ID,
    'protect_training',
    SAMPLE_CONFIG,
    async () => {
      fetchedOnBadBot = true;
      return new Response('[]', { status: 200 });
    },
    { 'fake-scraper-bot': 'block' }
  );
  assert.equal(badBotRes.statusCode, 400);
  assert.equal(fetchedOnBadBot, false);

  // Invalid BotAction rejected cleanly by schema.
  const badActionParsed = UpdateDomainPolicyRequestSchema.safeParse({
    orgId: SAMPLE_ORG_ID,
    policyPreset: 'monetize_402',
    botOverrides: { gptbot: 'explode' },
  });
  assert.equal(badActionParsed.success, false);

  // Valid botOverrides merge into existing policy_json.bots while preserving unknown metadata keys.
  const updated = await updateDomainPolicyPreset(
    SAMPLE_DOMAIN_ID,
    SAMPLE_ORG_ID,
    'monetize_402',
    SAMPLE_CONFIG,
    async (_input, init) => {
      const method = init?.method ?? 'GET';
      if (method === 'GET') {
        return new Response(
          JSON.stringify([
            {
              id: SAMPLE_DOMAIN_ID,
              policy_json: {
                preset: 'visibility',
                bots: { claudebot: 'allow', gptbot: 'allow' },
                customFlag: true,
              },
            },
          ]),
          { status: 200 }
        );
      }
      const payload = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as {
        policy_json: Record<string, unknown>;
      };
      return new Response(
        JSON.stringify([{ ...SAMPLE_ROW, policy_json: payload.policy_json }]),
        { status: 200 }
      );
    },
    { gptbot: 'charge_402', 'oai-searchbot': 'markdown' }
  );

  assert.equal(updated.statusCode, 200);
  if (updated.statusCode !== 200) return;

  assert.deepEqual(updated.body.domain.policy, {
    preset: 'monetize_402',
    bots: {
      claudebot: 'allow',
      gptbot: 'charge_402',
      'oai-searchbot': 'markdown',
    },
    customFlag: true,
  });
  assert.equal('ingest_key_hash' in updated.body.domain, false);
});

test('PolicySyncPanel uses memory-only password input, supports round-trip load/save, never touches browser storage, and /policies wires robots.txt + hydrateDomainPolicy', () => {
  const panelSource = fs.readFileSync(
    path.join(process.cwd(), 'components/PolicySyncPanel.tsx'),
    'utf8'
  );
  assert.match(panelSource, /type="password"/);
  assert.match(panelSource, /method:\s*'GET'/);
  assert.match(panelSource, /\/api\/domains\?/);
  assert.match(panelSource, /Load Live Policy/);
  assert.match(panelSource, /method:\s*'PATCH'/);
  assert.match(panelSource, /\/api\/domains\//);
  assert.match(panelSource, /botOverrides/);
  assert.match(panelSource, /onPolicyLoaded/);
  assert.match(panelSource, /setBearerToken\(''\)/);
  assert.match(panelSource, /setError\(null\)/);
  assert.match(panelSource, /setStatusMessage\(null\)/);
  assert.equal(/localStorage/.test(panelSource), false);
  assert.equal(/sessionStorage/.test(panelSource), false);
  assert.equal(/document\.cookie/.test(panelSource), false);

  const pageSource = fs.readFileSync(path.join(process.cwd(), 'app/policies/page.tsx'), 'utf8');
  assert.match(pageSource, /PolicySyncPanel/);
  assert.match(pageSource, /hydrateDomainPolicy/);
  assert.match(pageSource, /buildRobotsSnippet/);
  assert.match(pageSource, /Copy robots\.txt/);

  const storeSource = fs.readFileSync(path.join(process.cwd(), 'lib/store.tsx'), 'utf8');
  assert.match(storeSource, /hydrateDomainPolicy/);
});

test('listCallerOrganizations enforces fail-closed 503/401, protects admin tenants, and returns sanitized user memberships', async () => {
  const unconfigured = await listCallerOrganizations(`Bearer ${SAMPLE_ADMIN_TOKEN}`, null);
  assert.equal(unconfigured.statusCode, 503);

  const missingBearer = await listCallerOrganizations(null, SAMPLE_CONFIG);
  assert.equal(missingBearer.statusCode, 401);

  let adminFetched = false;
  const adminRes = await listCallerOrganizations(
    `Bearer ${SAMPLE_ADMIN_TOKEN}`,
    SAMPLE_CONFIG,
    async () => {
      adminFetched = true;
      return new Response('[]', { status: 200 });
    }
  );
  assert.equal(adminFetched, false);
  assert.equal(adminRes.statusCode, 200);
  if (adminRes.statusCode !== 200) return;
  assert.deepEqual(adminRes.body, { mode: 'admin', organizations: [] });

  const rejectedJwt = await listCallerOrganizations(
    'Bearer expired.jwt.fixture',
    SAMPLE_CONFIG,
    async () => new Response(JSON.stringify({ message: 'invalid JWT' }), { status: 401 })
  );
  assert.equal(rejectedJwt.statusCode, 401);

  let capturedMembershipUrl = '';
  const userRes = await listCallerOrganizations(
    'Bearer valid.jwt.fixture',
    SAMPLE_CONFIG,
    async (input) => {
      const url = String(input);
      if (url.endsWith('/auth/v1/user')) {
        return new Response(JSON.stringify({ id: SAMPLE_USER_ID }), { status: 200 });
      }
      capturedMembershipUrl = url;
      return new Response(
        JSON.stringify([
          {
            role: 'owner',
            organizations: {
              id: SAMPLE_ORG_ID,
              name: 'Acme Analytics',
              slug: 'acme-analytics',
              plan: 'growth',
              subscription_status: 'active',
              current_period_end: '2027-02-01T00:00:00Z',
              past_due_ends_at: null,
            },
          },
        ]),
        { status: 200 }
      );
    }
  );

  assert.equal(userRes.statusCode, 200);
  if (userRes.statusCode !== 200) return;
  assert.equal(capturedMembershipUrl.includes(`user_id=eq.${SAMPLE_USER_ID}`), true);
  assert.equal(capturedMembershipUrl.includes('dodo_customer_id'), false);
  assert.equal(capturedMembershipUrl.includes('dodo_subscription_id'), false);
  assert.equal(capturedMembershipUrl.includes('flagged_for_review'), false);
  assert.deepEqual(userRes.body, {
    mode: 'user',
    userId: SAMPLE_USER_ID,
    organizations: [
      {
        id: SAMPLE_ORG_ID,
        name: 'Acme Analytics',
        slug: 'acme-analytics',
        role: 'owner',
        plan: 'growth',
        subscriptionStatus: 'active',
        currentPeriodEnd: '2027-02-01T00:00:00Z',
        pastDueEndsAt: null,
      },
    ],
  });
  const serialized = JSON.stringify(userRes.body);
  assert.equal(serialized.includes('dodo_customer_id'), false);
  assert.equal(serialized.includes('dodo_subscription_id'), false);
});

test('GET /api/orgs route and lib/store.tsx memory-only liveSession keep tokens out of browser storage', () => {
  const routeSource = fs.readFileSync(
    path.join(process.cwd(), 'app/api/orgs/route.ts'),
    'utf8'
  );
  assert.match(routeSource, /export const runtime = 'nodejs'/);
  assert.match(routeSource, /export async function GET/);
  assert.match(routeSource, /listCallerOrganizations/);
  assert.match(routeSource, /'Cache-Control': 'no-store'/);
  assert.equal(/dodo_customer_id|dodo_subscription_id/.test(routeSource), false);

  const storeSource = fs.readFileSync(path.join(process.cwd(), 'lib/store.tsx'), 'utf8');
  assert.match(storeSource, /export interface LiveConsoleSession/);
  assert.match(storeSource, /liveSession:\s*LiveConsoleSession/);
  assert.match(storeSource, /setLiveSession:\s*\(next:\s*Partial<LiveConsoleSession>\)\s*=>\s*void/);
  assert.match(storeSource, /clearLiveSession:\s*\(\)\s*=>\s*void/);
  assert.match(storeSource, /localStorage\.setItem\(STORAGE_KEY,\s*JSON\.stringify\(state\)\)/);
  assert.equal(/sessionStorage/.test(storeSource), false);
  assert.equal(/document\.cookie/.test(storeSource), false);

  const storedStateBlock = storeSource.match(/interface StoredState \{[\s\S]*?\}/)?.[0] ?? '';
  assert.equal(storedStateBlock.includes('liveSession'), false);
  assert.equal(storedStateBlock.includes('bearerToken'), false);
});

test('WorkspaceSessionBar uses GET /api/orgs with memory-only liveSession across panels and console routes', () => {
  const barSource = fs.readFileSync(
    path.join(process.cwd(), 'components/WorkspaceSessionBar.tsx'),
    'utf8'
  );
  assert.match(barSource, /useGravity/);
  assert.match(barSource, /liveSession/);
  assert.match(barSource, /setLiveSession/);
  assert.match(barSource, /clearLiveSession/);
  assert.match(barSource, /\/api\/orgs/);
  assert.match(barSource, /cache:\s*'no-store'/);
  assert.match(barSource, /type="password"/);
  assert.match(barSource, /role="alert"/);
  assert.match(barSource, /Discover Organizations/);
  assert.match(barSource, /Disconnect/);
  assert.equal(/localStorage/.test(barSource), false);
  assert.equal(/sessionStorage/.test(barSource), false);
  assert.equal(/document\.cookie/.test(barSource), false);

  for (const panelFile of [
    'components/DomainProvisioningPanel.tsx',
    'components/PolicySyncPanel.tsx',
    'components/LiveTelemetryPanel.tsx',
  ]) {
    const panelSource = fs.readFileSync(path.join(process.cwd(), panelFile), 'utf8');
    assert.match(panelSource, /useGravity/, `${panelFile} must bind to useGravity()`);
    assert.match(panelSource, /liveSession/, `${panelFile} must read shared liveSession`);
    assert.match(panelSource, /setLiveSession/, `${panelFile} must update shared liveSession`);
  }

  for (const routeFile of [
    'app/settings/page.tsx',
    'app/policies/page.tsx',
    'app/traffic/page.tsx',
    'app/dashboard/page.tsx',
  ]) {
    const pageSource = fs.readFileSync(path.join(process.cwd(), routeFile), 'utf8');
    assert.match(pageSource, /WorkspaceSessionBar/, `${routeFile} must mount WorkspaceSessionBar`);
  }
});

test('Milestone 70 shared memory-only domainId and discoveredDomains sync across WorkspaceSessionBar and console panels', () => {
  const storeSource = fs.readFileSync(path.join(process.cwd(), 'lib/store.tsx'), 'utf8');
  assert.match(storeSource, /export interface DiscoveredLiveDomain/);
  assert.match(storeSource, /domainId:\s*string/);
  assert.match(storeSource, /discoveredDomains:\s*DiscoveredLiveDomain\[\]/);
  assert.match(storeSource, /discoveredDomains:\s*Array\.isArray\(next\.discoveredDomains\)/);

  const storedStateBlock = storeSource.match(/interface StoredState \{[\s\S]*?\}/)?.[0] ?? '';
  assert.equal(storedStateBlock.includes('domainId'), false);
  assert.equal(storedStateBlock.includes('discoveredDomains'), false);
  assert.equal(storedStateBlock.includes('liveSession'), false);
  assert.equal(storedStateBlock.includes('bearerToken'), false);

  const barSource = fs.readFileSync(
    path.join(process.cwd(), 'components/WorkspaceSessionBar.tsx'),
    'utf8'
  );
  assert.match(barSource, /Load Domains/);
  assert.match(barSource, /\/api\/domains\?orgId=/);
  assert.match(barSource, /name="workspaceDomainId"/);
  assert.match(barSource, /workspace-discovered-domain/);
  assert.match(barSource, /liveSession\.discoveredDomains/);
  assert.match(barSource, /liveSession\.domainId/);
  assert.equal(/localStorage/.test(barSource), false);
  assert.equal(/sessionStorage/.test(barSource), false);
  assert.equal(/document\.cookie/.test(barSource), false);

  const domainPanelSource = fs.readFileSync(
    path.join(process.cwd(), 'components/DomainProvisioningPanel.tsx'),
    'utf8'
  );
  assert.match(domainPanelSource, /discoveredDomains/);
  assert.match(domainPanelSource, /liveSession\.domainId/);
  assert.match(domainPanelSource, /Use in session/);
  assert.equal(/localStorage/.test(domainPanelSource), false);
  assert.equal(/sessionStorage/.test(domainPanelSource), false);
  assert.equal(/document\.cookie/.test(domainPanelSource), false);

  for (const panelFile of [
    'components/PolicySyncPanel.tsx',
    'components/LiveTelemetryPanel.tsx',
  ]) {
    const panelSource = fs.readFileSync(path.join(process.cwd(), panelFile), 'utf8');
    assert.match(panelSource, /const domainId = liveSession\.domainId/);
    assert.match(panelSource, /setLiveSession\(\{\s*domainId:\s*next\s*\}\)/);
    assert.equal(/localStorage/.test(panelSource), false);
    assert.equal(/sessionStorage/.test(panelSource), false);
    assert.equal(/document\.cookie/.test(panelSource), false);
  }
});

test('Milestone 75 shared memory-only discoveredOrgs sync and live billing summary on /settings', () => {
  const storeSource = fs.readFileSync(path.join(process.cwd(), 'lib/store.tsx'), 'utf8');
  assert.match(storeSource, /export interface DiscoveredLiveOrg/);
  assert.match(storeSource, /discoveredOrgs:\s*DiscoveredLiveOrg\[\]/);
  assert.match(storeSource, /discoveredOrgs:\s*Array\.isArray\(next\.discoveredOrgs\)/);
  assert.equal(/dodo_customer_id|dodo_subscription_id/.test(storeSource), false);

  const storedStateBlock = storeSource.match(/interface StoredState \{[\s\S]*?\}/)?.[0] ?? '';
  assert.equal(storedStateBlock.includes('discoveredOrgs'), false);
  assert.equal(storedStateBlock.includes('discoveredDomains'), false);
  assert.equal(storedStateBlock.includes('orgId'), false);
  assert.equal(storedStateBlock.includes('domainId'), false);
  assert.equal(storedStateBlock.includes('liveSession'), false);
  assert.equal(storedStateBlock.includes('bearerToken'), false);

  const barSource = fs.readFileSync(
    path.join(process.cwd(), 'components/WorkspaceSessionBar.tsx'),
    'utf8'
  );
  assert.match(barSource, /liveSession\.discoveredOrgs/);
  assert.match(barSource, /discoveredOrgs:\s*parsed/);
  assert.equal(/useState<DiscoveredOrganization/.test(barSource), false);
  assert.equal(/dodo_customer_id|dodo_subscription_id/.test(barSource), false);
  assert.equal(/localStorage/.test(barSource), false);
  assert.equal(/sessionStorage/.test(barSource), false);
  assert.equal(/document\.cookie/.test(barSource), false);

  const settingsSource = fs.readFileSync(
    path.join(process.cwd(), 'app/settings/page.tsx'),
    'utf8'
  );
  assert.match(settingsSource, /liveSession\.discoveredOrgs/);
  assert.match(settingsSource, /Live organization billing summary/);
  assert.match(settingsSource, /past_due/);
  assert.match(settingsSource, /pastDueEndsAt/);
  assert.match(settingsSource, /currentPeriodEnd/);
  assert.match(settingsSource, /Grace period active/);
  assert.equal(/dodo_customer_id|dodo_subscription_id/.test(settingsSource), false);
  assert.equal(/localStorage/.test(settingsSource), false);
  assert.equal(/sessionStorage/.test(settingsSource), false);
  assert.equal(/document\.cookie/.test(settingsSource), false);
});

test('Milestone 79/82 WorkspaceSessionBar and /settings share formatSubscriptionStatus and getSubscriptionStatusTone from @/lib/billing-state without browser storage', () => {
  const barSource = fs.readFileSync(
    path.join(process.cwd(), 'components/WorkspaceSessionBar.tsx'),
    'utf8'
  );
  assert.match(barSource, /from '@\/lib\/billing-state'/);
  assert.match(barSource, /formatSubscriptionStatus/);
  assert.match(barSource, /getSubscriptionStatusTone/);
  assert.equal(/function formatSubscriptionStatus/.test(barSource), false);
  assert.equal(/function getSubscriptionStatusTone/.test(barSource), false);
  assert.match(barSource, /positive:\s*'text-\[#059669\]'/);
  assert.match(barSource, /warning:\s*'text-\[#D97706\]'/);
  assert.match(barSource, /danger:\s*'text-\[#DC2626\]'/);
  assert.match(barSource, /neutral:\s*'text-\[#64748B\]'/);
  assert.match(
    barSource,
    /getSubscriptionStatusTone\(selectedKnownOrg\.subscriptionStatus\)/
  );
  assert.match(
    barSource,
    /formatSubscriptionStatus\(selectedKnownOrg\.subscriptionStatus\)/
  );
  assert.match(barSource, /formatSubscriptionStatus\(org\.subscriptionStatus\)/);
  assert.equal(
    barSource.includes('· {selectedKnownOrg.plan} ({selectedKnownOrg.subscriptionStatus})'),
    false
  );
  assert.equal(barSource.includes('({org.plan} · {org.subscriptionStatus}'), false);
  assert.equal(/localStorage/.test(barSource), false);
  assert.equal(/sessionStorage/.test(barSource), false);
  assert.equal(/document\.cookie/.test(barSource), false);

  const settingsSource = fs.readFileSync(
    path.join(process.cwd(), 'app/settings/page.tsx'),
    'utf8'
  );
  assert.match(settingsSource, /from '@\/lib\/billing-state'/);
  assert.match(settingsSource, /formatSubscriptionStatus/);
  assert.match(settingsSource, /getSubscriptionStatusTone/);
  assert.equal(/function formatSubscriptionStatus/.test(settingsSource), false);
  assert.match(settingsSource, /neutral:\s*'border-\[#E5E7EB\] bg-\[#F4F5F7\] text-\[#64748B\]'/);
});

test('Milestone 84/86/91/93 ConsoleShell surfaces live past_due grace-period banner, syncs sidebar plan, hardens mobile drawer ARIA/focus return, and labels CommandPalette Esc', () => {
  const shellSource = fs.readFileSync(
    path.join(process.cwd(), 'components/console-shell.tsx'),
    'utf8'
  );
  assert.match(shellSource, /import \{ formatUtcDate \} from '@\/lib\/billing-state'/);
  assert.equal(/function formatUtcDate/.test(shellSource), false);
  assert.match(shellSource, /liveSession/);
  assert.match(shellSource, /liveSession\.discoveredOrgs/);
  assert.match(shellSource, /activeLiveOrg \? activeLiveOrg\.plan : billing\.plan/);
  assert.match(shellSource, />\s*Live\s*<\/span>/);
  assert.match(shellSource, /activeLiveOrg\?\.subscriptionStatus\.toLowerCase\(\)\s*===\s*'past_due'/);
  assert.match(shellSource, /activeLiveOrg\.pastDueEndsAt/);
  assert.match(shellSource, /activeLiveOrg\.name/);
  assert.match(shellSource, /Live organization past due grace period/);
  assert.match(shellSource, /Local simulator past due grace period/);
  assert.match(shellSource, /Local simulator: payment past due/);
  assert.match(shellSource, /mobileMenuButtonRef/);
  assert.match(shellSource, /id="mobile-console-drawer"/);
  assert.match(shellSource, /aria-expanded=\{mobileNavOpen\}/);
  assert.match(shellSource, /aria-controls="mobile-console-drawer"/);
  assert.match(shellSource, /role="dialog"/);
  assert.match(shellSource, /aria-modal="true"/);
  assert.match(shellSource, /aria-label="Console navigation menu"/);
  assert.match(shellSource, /mobileMenuButtonRef\.current\?\.focus\(\)/);
  assert.match(shellSource, /e\.key === 'Escape'[\s\S]*?closeMobileDrawerAndRestoreFocus\(\)/);
  assert.match(shellSource, /onClick=\{closeMobileDrawerAndRestoreFocus\}/);
  assert.match(shellSource, /setMobileNavOpen\(false\);\s*setCommandOpen\(true\);/);
  assert.equal(/dodo_customer_id|dodo_subscription_id/.test(shellSource), false);
  assert.equal(/localStorage/.test(shellSource), false);
  assert.equal(/sessionStorage/.test(shellSource), false);
  assert.equal(/document\.cookie/.test(shellSource), false);

  const paletteSource = fs.readFileSync(
    path.join(process.cwd(), 'components/command-palette.tsx'),
    'utf8'
  );
  assert.match(paletteSource, /aria-label="Close command palette"/);
  assert.equal(/localStorage|sessionStorage|document\.cookie/.test(paletteSource), false);

  const settingsSource = fs.readFileSync(
    path.join(process.cwd(), 'app/settings/page.tsx'),
    'utf8'
  );
  assert.match(settingsSource, /formatUtcDate/);
  assert.equal(/function formatUtcDate/.test(settingsSource), false);
  assert.match(settingsSource, /formatSubscriptionStatus\(billing\.status\)/);
  assert.equal(settingsSource.includes("billing.status.replaceAll('_', ' ')"), false);
});

