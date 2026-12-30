import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

/**
 * Build standalone ESM JavaScript + TypeScript declarations for each MIT package
 * using the installed TypeScript compiler API (zero extra dependencies).
 *
 * Each package's dist/ directory contains its full self-contained transitive
 * module closure with rewritten relative `.js` specifiers so consumers can
 * install and execute the packages on plain Node.js >=20 without `tsx` or
 * repository-relative `../../lib/*` paths.
 */
const PACKAGE_BUILDS = [
  {
    name: '@aitrafficgravity/edge',
    dir: 'packages/edge-sdk',
    executableFiles: [],
    files: [
      { source: 'packages/edge-sdk/index.ts', dest: 'index.ts' },
      { source: 'lib/bot-registry.ts', dest: 'lib/bot-registry.ts' },
      { source: 'lib/types.ts', dest: 'lib/types.ts' },
    ],
  },
  {
    name: '@aitrafficgravity/mcp-server',
    dir: 'packages/mcp-server',
    executableFiles: ['stdio.js'],
    files: [
      { source: 'packages/mcp-server/index.ts', dest: 'index.ts' },
      { source: 'packages/mcp-server/stdio.ts', dest: 'stdio.ts' },
      { source: 'packages/edge-sdk/index.ts', dest: 'edge-sdk/index.ts' },
      { source: 'lib/bot-registry.ts', dest: 'lib/bot-registry.ts' },
      { source: 'lib/geo-auditor.ts', dest: 'lib/geo-auditor.ts' },
      { source: 'lib/ssrf-guard.ts', dest: 'lib/ssrf-guard.ts' },
      { source: 'lib/types.ts', dest: 'lib/types.ts' },
    ],
  },
  {
    name: '@aitrafficgravity/cli',
    dir: 'packages/cli',
    executableFiles: ['index.js'],
    files: [
      { source: 'packages/cli/index.ts', dest: 'index.ts' },
      { source: 'packages/mcp-server/index.ts', dest: 'mcp-server/index.ts' },
      { source: 'packages/edge-sdk/index.ts', dest: 'edge-sdk/index.ts' },
      { source: 'lib/bot-registry.ts', dest: 'lib/bot-registry.ts' },
      { source: 'lib/geo-auditor.ts', dest: 'lib/geo-auditor.ts' },
      { source: 'lib/ssrf-guard.ts', dest: 'lib/ssrf-guard.ts' },
      { source: 'lib/types.ts', dest: 'lib/types.ts' },
    ],
  },
];

function normalizePosix(p) {
  return p.split(path.sep).join('/');
}

function toJsRelativeSpecifier(fromDestPath, toDestPath) {
  const fromDir = path.posix.dirname(normalizePosix(fromDestPath));
  const targetJs = normalizePosix(toDestPath).replace(/\.ts$/, '.js');
  let rel = path.posix.relative(fromDir, targetJs);
  if (!rel.startsWith('.')) {
    rel = `./${rel}`;
  }
  return rel;
}

function resolveSourceDependency(sourceAbsPath, specifier) {
  const baseDir = path.dirname(sourceAbsPath);
  const candidates = [
    path.resolve(baseDir, specifier),
    path.resolve(baseDir, `${specifier}.ts`),
    path.resolve(baseDir, specifier, 'index.ts'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  throw new Error(`Unable to resolve relative import "${specifier}" from ${sourceAbsPath}`);
}

function rewriteRelativeImports(sourceText, sourceAbsPath, destRelPath, sourceToDestMap) {
  const sourceFile = ts.createSourceFile(
    sourceAbsPath,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS
  );
  const replacements = [];

  function queueSpecifier(specifierNode) {
    if (!specifierNode || !ts.isStringLiteral(specifierNode)) {
      return;
    }
    const specifier = specifierNode.text;
    if (!specifier.startsWith('.')) {
      return;
    }
    const targetAbs = resolveSourceDependency(sourceAbsPath, specifier);
    const targetDest = sourceToDestMap.get(targetAbs);
    if (!targetDest) {
      throw new Error(
        `Missing transitive dependency in build manifest: ${path.relative(ROOT_DIR, targetAbs)} (imported by ${path.relative(ROOT_DIR, sourceAbsPath)})`
      );
    }
    const nextSpecifier = toJsRelativeSpecifier(destRelPath, targetDest);
    const start = specifierNode.getStart(sourceFile);
    const end = specifierNode.getEnd();
    const quoteChar = sourceText[start] === '"' ? '"' : "'";
    replacements.push({
      start,
      end,
      text: `${quoteChar}${nextSpecifier}${quoteChar}`,
    });
  }

  function visit(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      queueSpecifier(node.moduleSpecifier);
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments.length === 1
    ) {
      queueSpecifier(node.arguments[0]);
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);

  replacements.sort((a, b) => b.start - a.start);
  let output = sourceText;
  for (const item of replacements) {
    output = output.slice(0, item.start) + item.text + output.slice(item.end);
  }
  return output;
}

function verifyDistClosure(distDir, pkgName) {
  const entries = [];
  function walk(currentDir) {
    for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.name.endsWith('.js') || entry.name.endsWith('.d.ts')) {
        entries.push(fullPath);
      }
    }
  }
  walk(distDir);

  const normalizedDist = path.resolve(distDir);
  for (const filePath of entries) {
    const content = fs.readFileSync(filePath, 'utf8');
    const info = ts.preProcessFile(content, true, true);
    for (const ref of info.importedFiles) {
      if (ref.fileName.startsWith('node:')) {
        continue;
      }
      if (!ref.fileName.startsWith('.')) {
        throw new Error(
          `[${pkgName}] Unexpected external import "${ref.fileName}" in ${path.relative(ROOT_DIR, filePath)}`
        );
      }
      const resolved = path.resolve(path.dirname(filePath), ref.fileName);
      if (!resolved.startsWith(`${normalizedDist}${path.sep}`)) {
        throw new Error(
          `[${pkgName}] Escaping relative import "${ref.fileName}" in ${path.relative(ROOT_DIR, filePath)}`
        );
      }
      if (!fs.existsSync(resolved)) {
        const dtsSibling = resolved.replace(/\.js$/, '.d.ts');
        if (!filePath.endsWith('.d.ts') || !fs.existsSync(dtsSibling)) {
          throw new Error(
            `[${pkgName}] Broken relative import "${ref.fileName}" in ${path.relative(ROOT_DIR, filePath)}`
          );
        }
      }
    }
  }
}

function formatDiagnostics(diagnostics) {
  return ts.formatDiagnosticsWithColorAndContext(diagnostics, {
    getCurrentDirectory: () => ROOT_DIR,
    getCanonicalFileName: (fileName) => fileName,
    getNewLine: () => '\n',
  });
}

function buildPackage(spec) {
  const pkgRoot = path.join(ROOT_DIR, spec.dir);
  const distDir = path.join(pkgRoot, 'dist');
  const stagingDir = fs.mkdtempSync(path.join(os.tmpdir(), 'atg-pkg-build-'));

  try {
    const sourceToDestMap = new Map();
    for (const file of spec.files) {
      sourceToDestMap.set(path.resolve(ROOT_DIR, file.source), file.dest);
    }

    const stagedInputs = [];
    for (const file of spec.files) {
      const sourceAbs = path.resolve(ROOT_DIR, file.source);
      const rawSource = fs.readFileSync(sourceAbs, 'utf8');
      const rewritten = rewriteRelativeImports(rawSource, sourceAbs, file.dest, sourceToDestMap);
      const stagedPath = path.join(stagingDir, file.dest);
      fs.mkdirSync(path.dirname(stagedPath), { recursive: true });
      fs.writeFileSync(stagedPath, rewritten, 'utf8');
      stagedInputs.push(stagedPath);
    }

    fs.rmSync(distDir, { recursive: true, force: true });
    fs.mkdirSync(distDir, { recursive: true });

    const compilerOptions = {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      declaration: true,
      emitDeclarationOnly: false,
      strict: true,
      skipLibCheck: true,
      esModuleInterop: true,
      isolatedModules: true,
      rootDir: stagingDir,
      outDir: distDir,
      types: ['node'],
      noEmitOnError: true,
    };

    const program = ts.createProgram(stagedInputs, compilerOptions);
    const emitResult = program.emit();
    const diagnostics = ts.getPreEmitDiagnostics(program).concat(emitResult.diagnostics);

    if (diagnostics.length > 0 || emitResult.emitSkipped) {
      throw new Error(`[${spec.name}] TypeScript emit failed:\n${formatDiagnostics(diagnostics)}`);
    }

    for (const relExec of spec.executableFiles) {
      const execPath = path.join(distDir, relExec);
      const current = fs.readFileSync(execPath, 'utf8');
      if (!current.startsWith('#!/usr/bin/env node\n')) {
        fs.writeFileSync(execPath, `#!/usr/bin/env node\n${current}`, 'utf8');
      }
      fs.chmodSync(execPath, 0o755);
    }

    verifyDistClosure(distDir, spec.name);
    console.log(`Built ${spec.name} -> ${spec.dir}/dist (${spec.files.length} modules)`);
  } finally {
    fs.rmSync(stagingDir, { recursive: true, force: true });
  }
}

for (const spec of PACKAGE_BUILDS) {
  buildPackage(spec);
}
