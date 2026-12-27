import assert from 'node:assert/strict';
import test from 'node:test';
import {
  TimeoutError,
  parseAndValidateFixesResponse,
  withTimeout,
} from './fix-response';

test('parseAndValidateFixesResponse accepts valid JSON and valid JSON-LD object or array', () => {
  const validObj = parseAndValidateFixesResponse(
    JSON.stringify({
      llmsTxt: '# Example\n\n> Summary',
      robotsTxt: 'User-agent: OAI-SearchBot\nAllow: /',
      jsonLd: JSON.stringify({ '@context': 'https://schema.org', '@type': 'Organization', name: 'Example' }),
      summary: '- Publish /llms.txt\n- Keep bots allowed',
    })
  );
  assert.equal(validObj.ok, true);

  const validArr = parseAndValidateFixesResponse(
    JSON.stringify({
      llmsTxt: '# Example',
      robotsTxt: 'User-agent: *\nAllow: /',
      jsonLd: JSON.stringify([{ '@context': 'https://schema.org', '@type': 'WebSite' }]),
      summary: '- Add schema array',
    })
  );
  assert.equal(validArr.ok, true);
});

test('parseAndValidateFixesResponse rejects empty, malformed, incomplete, invalid JSON-LD, and script tags', () => {
  assert.equal(parseAndValidateFixesResponse('   ').ok, false);
  assert.equal(parseAndValidateFixesResponse('{not-json').ok, false);

  const missingField = parseAndValidateFixesResponse(
    JSON.stringify({ llmsTxt: '# Example', robotsTxt: 'Allow: /' })
  );
  assert.equal(missingField.ok, false);

  const invalidJsonLd = parseAndValidateFixesResponse(
    JSON.stringify({
      llmsTxt: '# Example',
      robotsTxt: 'User-agent: *\nAllow: /',
      jsonLd: '{invalid json-ld}',
      summary: 'Summary',
    })
  );
  assert.equal(invalidJsonLd.ok, false);

  const primitiveJsonLd = parseAndValidateFixesResponse(
    JSON.stringify({
      llmsTxt: '# Example',
      robotsTxt: 'User-agent: *\nAllow: /',
      jsonLd: '"just a string"',
      summary: 'Summary',
    })
  );
  assert.equal(primitiveJsonLd.ok, false);

  const scriptInjection = parseAndValidateFixesResponse(
    JSON.stringify({
      llmsTxt: '# Example',
      robotsTxt: 'User-agent: *\nAllow: /',
      jsonLd: JSON.stringify({ '@type': 'Organization', name: '</script><script>alert(1)</script>' }),
      summary: 'Summary',
    })
  );
  assert.equal(scriptInjection.ok, false);
});

test('withTimeout resolves fast promises and rejects slow promises with TimeoutError', async () => {
  const fast = await withTimeout(Promise.resolve('ok'), 200);
  assert.equal(fast, 'ok');

  let pendingTimer: ReturnType<typeof setTimeout> | undefined;
  await assert.rejects(
    () =>
      withTimeout(
        new Promise<string>((resolve) => {
          pendingTimer = setTimeout(() => resolve('late'), 250);
        }),
        40
      ),
    (err: unknown) => err instanceof TimeoutError && err.timeoutMs === 40
  );
  if (pendingTimer) {
    clearTimeout(pendingTimer);
  }
});
