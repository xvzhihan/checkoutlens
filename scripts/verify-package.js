import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('../', import.meta.url));
const npm = process.env.npm_execpath;
if (!npm) throw new Error('Run through npm run verify:package.');
const work = mkdtempSync(join(tmpdir(), 'checkoutlens-package-'));

// Resolve imports in a clean consumer directory, outside the source tree.
// Calling the npm CLI with Node avoids platform-specific npm wrappers.
function node(args, cwd = work) {
  return execFileSync(process.execPath, args, {
    cwd, encoding: 'utf8', windowsHide: true,
    env: { ...process.env, npm_config_offline: 'true', npm_config_cache: join(work, 'cache') },
  });
}

try {
  const [packed] = JSON.parse(node([
    npm, 'pack', '--ignore-scripts', '--json', '--pack-destination', work,
  ], project));
  writeFileSync(join(work, 'package.json'), '{"private":true}');
  node([npm, 'install', '--offline', '--no-audit', '--no-fund', '--no-save',
    '--ignore-scripts', './' + packed.filename]);

  const installed = join(work, 'node_modules', 'checkoutlens');
  const manifest = JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8'));
  const cli = join(installed, manifest.bin.checkoutlens);
  assert.equal(node([cli, '--version']).trim(), packed.version);
  const html = node([cli, '--demo', '--lang', 'zh', '--format', 'html', '--fail-on', 'never']);
  assert.match(html, /跨平台检出报告/);
  assert.match(html, /src\/Icon\.tsx/);
  const library = node(['--input-type=module', '--eval', [
    "import { analyzePaths } from 'checkoutlens';",
    "console.log(analyzePaths(['File', 'file'])[0].rule);",
  ].join('\n')]);
  assert.equal(library.trim(), 'case-collision');
  console.log('Offline package verified:', packed.filename);
} finally {
  rmSync(work, { recursive: true, force: true, maxRetries: 3 });
}
