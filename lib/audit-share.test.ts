import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  buildBadgeImagePath,
  buildBadgeMarkdown,
  buildEdgeSdkSnippet,
  buildShareAuditUrl,
  escapeMarkdownAlt,
  parseShareDomain,
} from './audit-share';

test('parseShareDomain normalizes valid public domains and strips protocol/path', () => {
  assert.deepEqual(parseShareDomain('aitrafficgravity.com'), {
    ok: true,
    domain: 'aitrafficgravity.com',
    url: 'https://aitrafficgravity.com/',
  });

  assert.deepEqual(parseShareDomain('https%3A%2F%2FSUB.Example.CO.UK%2Fdocs%3Fref%3Dhn'), {
    ok: true,
    domain: 'sub.example.co.uk',
    url: 'https://sub.example.co.uk/',
  });

  assert.deepEqual(parseShareDomain('Example.com.'), {
    ok: true,
    domain: 'example.com',
    url: 'https://example.com/',
  });
});

test('parseShareDomain rejects loopback, private IPs, public IP literals, internal hosts, and malformed input', () => {
  const blockedInputs = [
    '',
    '   ',
    '%E0%A4%A',
    'localhost',
    'LOCALHOST',
    'app.localhost',
    'service.local',
    'db.internal',
    'metadata.google.internal',
    '127.0.0.1',
    '169.254.169.254',
    '10.0.0.1',
    '192.168.1.10',
    '8.8.8.8',
    '::1',
    '[::1]',
    'fc00::1',
    'user:pass@example.com',
    'example.com:8080',
    'ftp://example.com',
    '-bad.example.com',
    'bad-.example.com',
    'example.123',
    'singlelabel',
    'example.com<script>',
    'bad domain.com',
    `${'a'.repeat(64)}.com`,
  ];

  for (const raw of blockedInputs) {
    const res = parseShareDomain(raw);
    assert.equal(res.ok, false, `Expected "${raw}" to be rejected`);
  }
});

test('escapeMarkdownAlt escapes Markdown control characters and newlines', () => {
  assert.equal(
    escapeMarkdownAlt('Score [100] `ok` \\ test\nline2'),
    'Score \\[100\\] \\`ok\\` \\\\ test line2'
  );
});

test('buildShareAuditUrl, buildBadgeImagePath, and buildBadgeMarkdown return safe URLs and clamp scores', () => {
  assert.equal(
    buildShareAuditUrl('aitrafficgravity.com'),
    'https://aitrafficgravity.com/audit/aitrafficgravity.com'
  );
  assert.equal(
    buildBadgeImagePath('aitrafficgravity.com', 142),
    '/api/badge/aitrafficgravity.com?score=100'
  );
  assert.equal(
    buildBadgeImagePath('aitrafficgravity.com', -5),
    '/api/badge/aitrafficgravity.com?score=0'
  );
  assert.equal(
    buildBadgeMarkdown('aitrafficgravity.com', 100),
    '[![AI Gravity Score for aitrafficgravity.com: 100/100](https://aitrafficgravity.com/api/badge/aitrafficgravity.com?score=100)](https://aitrafficgravity.com/audit/aitrafficgravity.com)'
  );
});

test('buildEdgeSdkSnippet emits zero-cookie fail-open example without raw secret keys', () => {
  const snippet = buildEdgeSdkSnippet('aitrafficgravity.com');
  assert.equal(snippet.includes('@aitrafficgravity/edge'), true);
  assert.equal(snippet.includes("domain: 'aitrafficgravity.com'"), true);
  assert.equal(snippet.includes('process.env.GRAVITY_INGEST_KEY'), true);
  assert.equal(snippet.includes('atg_live_'), false);
});

test('AuditScorecard links to /audit/<hostname> and /audit/[domain] disables self-link while staying noindex', () => {
  const scorecard = fs.readFileSync(path.join(process.cwd(), 'components/audit-scorecard.tsx'), 'utf8');
  assert.match(scorecard, /showShareLink\s*=\s*true/);
  assert.match(scorecard, /href=\{`\/audit\/\$\{encodeURIComponent\(audit\.hostname\)\}`\}/);
  assert.match(scorecard, /Open shareable report/);

  const reportPage = fs.readFileSync(path.join(process.cwd(), 'app/audit/[domain]/page.tsx'), 'utf8');
  assert.match(reportPage, /<AuditScorecard\s+audit=\{result\}\s+showShareLink=\{false\}\s*\/>/);
  assert.match(reportPage, /robots:\s*\{\s*index:\s*false,\s*follow:\s*false\s*\}/);
});
