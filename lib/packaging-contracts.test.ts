import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

interface PackageManifest {
  name?: unknown;
  version?: unknown;
  license?: unknown;
  private?: unknown;
  type?: unknown;
  main?: unknown;
  exports?: unknown;
  files?: unknown;
  bin?: unknown;
}

const EXPECTED_MIT_PACKAGES = [
  { dir: 'packages/edge-sdk', name: '@aitrafficgravity/edge', requiresBin: false },
  { dir: 'packages/mcp-server', name: '@aitrafficgravity/mcp-server', requiresBin: false },
  { dir: 'packages/cli', name: '@aitrafficgravity/cli', requiresBin: true },
] as const;

const SECRET_PATTERNS = [
  /sk-[a-zA-Z0-9]{20,}/,
  /atg_live_[a-zA-Z0-9]{16,}/,
  /whsec_[a-zA-Z0-9+/=]{16,}/,
  /AIza[a-zA-Z0-9_-]{30,}/,
  /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/,
];

function readText(relativePath: string): string {
  return fs.readFileSync(path.join(process.cwd(), relativePath), 'utf8');
}

function fileExists(relativePath: string): boolean {
  return fs.existsSync(path.join(process.cwd(), relativePath));
}

test('root LICENSE declares AGPL-3.0 default scope and MIT package exceptions', () => {
  assert.equal(fileExists('LICENSE'), true, 'Root LICENSE must exist');
  const licenseText = readText('LICENSE');
  assert.match(licenseText, /GNU AFFERO GENERAL PUBLIC LICENSE/i);
  assert.match(licenseText, /AGPL-3\.0-only/);
  assert.match(licenseText, /packages\/edge-sdk/);
  assert.match(licenseText, /packages\/mcp-server/);
  assert.match(licenseText, /packages\/cli/);
  assert.match(licenseText, /TRADEMARK\.md/);
});

test('every MIT package has valid package.json, LICENSE, README, exports, and zero secrets', () => {
  for (const pkg of EXPECTED_MIT_PACKAGES) {
    const manifestPath = `${pkg.dir}/package.json`;
    const licensePath = `${pkg.dir}/LICENSE`;
    const readmePath = `${pkg.dir}/README.md`;

    assert.equal(fileExists(manifestPath), true, `${manifestPath} must exist`);
    assert.equal(fileExists(licensePath), true, `${licensePath} must exist`);
    assert.equal(fileExists(readmePath), true, `${readmePath} must exist`);

    const rawManifest = readText(manifestPath);
    for (const pattern of SECRET_PATTERNS) {
      assert.equal(pattern.test(rawManifest), false, `Potential secret detected in ${manifestPath}`);
    }

    const parsed: PackageManifest = JSON.parse(rawManifest) as PackageManifest;
    assert.equal(parsed.name, pkg.name);
    assert.equal(parsed.license, 'MIT');
    assert.equal(parsed.private, false);
    assert.equal(parsed.type, 'module');
    assert.equal(typeof parsed.version, 'string');
    assert.equal(typeof parsed.main, 'string');

    const mainTarget = path.join(pkg.dir, String(parsed.main));
    assert.equal(parsed.main, './dist/index.js', `${manifestPath} main must target ./dist/index.js`);
    assert.equal(fileExists(mainTarget), true, `${mainTarget} referenced by main must exist`);

    assert.equal(
      parsed.exports !== null && typeof parsed.exports === 'object',
      true,
      `${manifestPath} must define exports`
    );
    const exportsRecord = parsed.exports as Record<string, unknown>;
    const rootExport = exportsRecord['.'] as { types?: unknown; default?: unknown } | undefined;
    assert.equal(rootExport?.types, './dist/index.d.ts');
    assert.equal(rootExport?.default, './dist/index.js');
    assert.equal(fileExists(path.join(pkg.dir, String(rootExport?.types))), true);
    assert.equal(fileExists(path.join(pkg.dir, String(rootExport?.default))), true);

    assert.equal(Array.isArray(parsed.files), true, `${manifestPath} must define files array`);
    const filesList = parsed.files as string[];
    assert.equal(filesList.includes('LICENSE'), true);
    assert.equal(filesList.includes('README.md'), true);
    assert.equal(filesList.includes('dist'), true);
    assert.equal(filesList.includes('index.ts'), false);

    if (pkg.requiresBin) {
      assert.equal(
        parsed.bin !== null && typeof parsed.bin === 'object',
        true,
        `${manifestPath} must declare bin entry`
      );
      const binRecord = parsed.bin as Record<string, unknown>;
      assert.equal(binRecord.gravity, './dist/index.js');
      assert.equal(fileExists(path.join(pkg.dir, String(binRecord.gravity))), true);
    }

    const licenseText = readText(licensePath);
    assert.match(licenseText, /^MIT License/m);
  }
});

test('pnpm-workspace.yaml and turbo.json are valid and non-destructive', () => {
  assert.equal(fileExists('pnpm-workspace.yaml'), true);
  const workspace = readText('pnpm-workspace.yaml');
  assert.match(workspace, /^\s*-\s*["']?packages\/\*["']?\s*$/m);
  assert.match(workspace, /^\s*-\s*["']?infra\/edge-worker["']?\s*$/m);

  assert.equal(fileExists('turbo.json'), true);
  const rawTurbo = readText('turbo.json');
  const turbo = JSON.parse(rawTurbo) as { tasks?: Record<string, unknown> };
  assert.equal(turbo.tasks !== null && typeof turbo.tasks === 'object', true);
  assert.equal('build' in (turbo.tasks ?? {}), true);
  assert.equal('lint' in (turbo.tasks ?? {}), true);
  assert.equal('typecheck' in (turbo.tasks ?? {}), true);
  assert.equal('test' in (turbo.tasks ?? {}), true);

  // Confirm root Next.js app directory remains intact for AI Studio Build.
  assert.equal(fileExists('app/layout.tsx'), true);
  assert.equal(fileExists('app/page.tsx'), true);
  assert.equal(fileExists('package.json'), true);
});

test('mcp-server exposes ./stdio dist bin and infra/edge-worker declares private AGPL-3.0-only manifest', () => {
  const mcpManifest = JSON.parse(readText('packages/mcp-server/package.json')) as PackageManifest;
  const mcpExports = mcpManifest.exports as Record<string, unknown>;
  const stdioExport = mcpExports['./stdio'] as { types?: unknown; default?: unknown } | undefined;
  assert.equal(stdioExport?.types, './dist/stdio.d.ts');
  assert.equal(stdioExport?.default, './dist/stdio.js');
  assert.equal(fileExists('packages/mcp-server/dist/stdio.d.ts'), true);
  assert.equal(fileExists('packages/mcp-server/dist/stdio.js'), true);
  const mcpBin = mcpManifest.bin as Record<string, unknown>;
  assert.equal(mcpBin['gravity-mcp'], './dist/stdio.js');
  assert.equal((mcpManifest.files as string[]).includes('dist'), true);

  assert.equal(fileExists('infra/edge-worker/package.json'), true);
  const workerManifest = JSON.parse(readText('infra/edge-worker/package.json')) as PackageManifest;
  assert.equal(workerManifest.name, '@aitrafficgravity/edge-worker');
  assert.equal(workerManifest.private, true);
  assert.equal(workerManifest.license, 'AGPL-3.0-only');
  assert.equal(workerManifest.type, 'module');
  assert.equal(workerManifest.main, './worker.ts');
  assert.equal(fileExists('infra/edge-worker/worker.ts'), true);
});

test('CI workflow and root package.json enforce full verification parity', () => {
  const rootManifest = JSON.parse(readText('package.json')) as {
    engines?: { node?: string };
    scripts?: Record<string, string>;
  };
  assert.match(rootManifest.engines?.node ?? '', />=20/);
  const scripts = rootManifest.scripts ?? {};
  assert.equal(scripts.typecheck, 'tsc --noEmit');
  assert.equal(scripts['build:packages'], 'node scripts/build-packages.mjs');
  assert.equal(typeof scripts.test, 'string');
  assert.match(scripts.test, /lib\/\*\.test\.ts/);
  assert.match(scripts.test, /packages\/edge-sdk\/\*\.test\.ts/);
  assert.match(scripts.test, /packages\/mcp-server\/\*\.test\.ts/);
  assert.match(scripts.test, /packages\/cli\/\*\.test\.ts/);

  assert.equal(fileExists('.github/workflows/ci.yml'), true);
  const ci = readText('.github/workflows/ci.yml');
  if (/bun install --frozen-lockfile/.test(ci)) {
    assert.equal(fileExists('bun.lock'), true, 'CI uses bun --frozen-lockfile so bun.lock must exist');
  } else if (/npm ci/.test(ci)) {
    assert.equal(
      fileExists('package-lock.json'),
      true,
      'CI uses npm ci so package-lock.json must exist'
    );
  } else {
    assert.fail('CI workflow must use a frozen lockfile install command');
  }
  assert.match(ci, /npm run typecheck/);
  assert.match(ci, /--max-warnings 0/);
  assert.match(ci, /npm run build:packages/);
  assert.match(ci, /npm test/);
  const buildPackagesIdx = ci.indexOf('npm run build:packages');
  const testIdx = ci.indexOf('npm test');
  const cliSmokeIdx = ci.indexOf('node packages/cli/dist/index.js --help');
  assert.equal(
    buildPackagesIdx > -1 && testIdx > -1 && buildPackagesIdx < testIdx,
    true,
    'CI must run npm run build:packages before npm test because dist/ is not committed'
  );
  assert.equal(
    buildPackagesIdx < cliSmokeIdx,
    true,
    'CI must run npm run build:packages before plain-Node dist/ smoke checks'
  );
  assert.match(ci, /node packages\/cli\/dist\/index\.js --help/);
  assert.match(ci, /node packages\/cli\/dist\/index\.js audit http:\/\/127\.0\.0\.1/);
  assert.match(ci, /node packages\/mcp-server\/dist\/stdio\.js/);
  assert.match(ci, /npm run build/);
});

test('next.config.ts enforces iframe-safe security headers and hides X-Powered-By', () => {
  assert.equal(fileExists('next.config.ts'), true);
  const nextConfig = readText('next.config.ts');
  assert.match(nextConfig, /poweredByHeader:\s*false/);
  assert.match(nextConfig, /X-Content-Type-Options[\s\S]*nosniff/);
  assert.match(nextConfig, /Referrer-Policy[\s\S]*strict-origin-when-cross-origin/);
  assert.match(nextConfig, /Permissions-Policy[\s\S]*camera=\(\)/);
  assert.match(nextConfig, /X-DNS-Prefetch-Control[\s\S]*off/);
  assert.equal(/x-frame-options/i.test(nextConfig), false, 'Must not block AI Studio preview iframe');
});

test('backup-postgres.yml enforces umask 077, EXIT trap cleanup, non-empty check, AES256, and sha256sum sidecar', () => {
  assert.equal(fileExists('.github/workflows/backup-postgres.yml'), true);
  const backupWorkflow = readText('.github/workflows/backup-postgres.yml');
  assert.match(backupWorkflow, /umask 077/);
  assert.match(backupWorkflow, /trap /);
  assert.match(backupWorkflow, /test -s "\$OUT_FILE"/);
  assert.match(backupWorkflow, /sha256sum "\$OUT_FILE"/);
  assert.match(backupWorkflow, /AES256/);
});

test('mutating API routes enforce Cache-Control: no-store and generate-fixes validates URL with normalizeAuditUrl', () => {
  const generateFixes = readText('app/api/generate-fixes/route.ts');
  assert.match(generateFixes, /import \{ normalizeAuditUrl \} from '@\/lib\/ssrf-guard'/);
  assert.match(generateFixes, /normalizeAuditUrl\(payload\.url\)/);
  assert.match(generateFixes, /model:\s*GEMINI_MODEL/);

  for (const routePath of [
    'app/api/audit/route.ts',
    'app/api/domains/route.ts',
    'app/api/domains/[id]/route.ts',
    'app/api/domains/[id]/rotate-key/route.ts',
    'app/api/generate-fixes/route.ts',
    'app/api/ingest/route.ts',
    'app/api/telemetry/route.ts',
    'app/api/webhooks/dodo/route.ts',
  ]) {
    assert.equal(fileExists(routePath), true, `${routePath} must exist`);
    const source = readText(routePath);
    assert.match(source, /'Cache-Control':\s*'no-store'/, `${routePath} must set Cache-Control: no-store`);
  }
});

test('publish-packages.yml enforces workflow_dispatch, dry_run default true, provenance permissions, build ordering, and fail-closed NPM_TOKEN', () => {
  assert.equal(fileExists('.github/workflows/publish-packages.yml'), true);
  const wf = readText('.github/workflows/publish-packages.yml');
  assert.match(wf, /^on:\s*\n\s+workflow_dispatch:/m);
  assert.match(wf, /dry_run:[\s\S]*?type:\s*boolean[\s\S]*?default:\s*true/);
  assert.match(wf, /permissions:[\s\S]*?contents:\s*read[\s\S]*?id-token:\s*write/);
  assert.match(wf, /bun install --frozen-lockfile/);
  assert.match(wf, /npm run typecheck/);
  assert.match(wf, /--max-warnings 0/);
  assert.match(wf, /npm run build:packages/);
  assert.match(wf, /npm test/);
  assert.equal(
    wf.indexOf('npm run build:packages') < wf.indexOf('npm test'),
    true,
    'publish-packages.yml must build dist/ before npm test'
  );
  assert.match(wf, /node packages\/cli\/dist\/index\.js --help/);
  assert.match(wf, /node packages\/mcp-server\/dist\/stdio\.js/);
  assert.match(wf, /npm pack \.\/packages\/edge-sdk \.\/packages\/mcp-server \.\/packages\/cli --dry-run --json/);
  assert.match(wf, /if:\s*\$\{\{\s*inputs\.dry_run\s*==\s*false\s*\}\}/);
  assert.match(wf, /NODE_AUTH_TOKEN:\s*\$\{\{\s*secrets\.NPM_TOKEN\s*\}\}/);
  assert.match(wf, /if \[ -z "\$\{NODE_AUTH_TOKEN:-\}" \]/);
  assert.match(wf, /npm publish \.\/packages\/edge-sdk --access public --provenance/);
  assert.match(wf, /npm publish \.\/packages\/mcp-server --access public --provenance/);
  assert.match(wf, /npm publish \.\/packages\/cli --access public --provenance/);
  assert.equal(/npm_[A-Za-z0-9]{20,}/.test(wf), false, 'Must never hardcode npm tokens');
  for (const pattern of SECRET_PATTERNS) {
    assert.equal(pattern.test(wf), false, 'Potential secret detected in publish-packages.yml');
  }
});




