import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../bin/checkoutlens.js', import.meta.url));
const action = fileURLToPath(new URL('../action.js', import.meta.url));
const clean = Object.fromEntries(Object.entries(process.env)
  .filter(([key]) => !/^(GIT_|GITHUB_|INPUT_)/i.test(key)));
function temp(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'checkoutlens-cli-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true, maxRetries: 3 }));
  return cwd;
}

function run(args, status, { entry = cli, env = {}, cwd } = {}) {
  const result = spawnSync(process.execPath, [entry, ...args], {
    encoding: 'utf8', cwd, windowsHide: true, env: { ...clean, ...env },
  });
  if (result.error) throw result.error;
  assert.equal(result.status, status, result.stderr || result.stdout);
  return result;
}

test('demo and JSON are reproducible outside a Git repository', t => {
  const cwd = temp(t);
  const { stdout } = run(['--demo', '--format', 'json'], 1, { cwd });
  const other = run(['--demo', '--format=json', '--lang', 'zh', '--fail-on', 'never'], 0, { cwd });
  assert.equal(stdout, other.stdout);
  const report = JSON.parse(stdout);
  assert.equal(report.schemaVersion, 1);
  assert.deepEqual(report.summary, { paths: 17, errors: 3, warnings: 1, existing: 1 });
  assert.ok(run(['--help'], 0, { cwd }).stdout.includes('--staged'));
  assert.match(run(['-v'], 0, { cwd }).stdout.trim(), /^\d+\.\d+\.\d+/);
});

test('invalid invocations exit 2 even if findings would never fail CI', t => {
  const cwd = temp(t);
  for (const args of [
    ['--demo', '--base', 'HEAD'], ['--ref', 'HEAD', '--staged'], ['--format', 'xml'],
    ['--platform', 'linux'], ['--lang', 'bogus'], ['--unknown'], ['--force'],
    ['--max-path=-1'], ['--ref='], ['--repo', cwd],
  ]) {
    const result = run([...args, '--fail-on', 'never'], 2, { cwd });
    assert.match(result.stderr, /^checkoutlens: /);
    assert.equal(result.stdout, '');
  }
});

test('UTF-8 file output is exclusive by default, with an explicit overwrite option', t => {
  const cwd = temp(t);
  const dest = join(cwd, '报告.html');
  const args = ['--demo', '--output', dest, '--format', 'html', '--lang', 'zh'];
  assert.equal(run(args, 1, { cwd }).stdout, '');
  assert.match(readFileSync(dest, 'utf8'), /跨平台检出报告/);
  assert.match(run(['--demo', '--output', dest], 2, { cwd }).stderr, /already exists/);
  assert.match(readFileSync(dest, 'utf8'), /跨平台检出报告/);
  run(['--demo', '--output', dest, '--force'], 1, { cwd });
  assert.match(readFileSync(dest, 'utf8'), /^CheckoutLens/);
});

test('GitHub Action reads explicit inputs, writes numeric outputs and reports even on failure', t => {
  const cwd = temp(t);
  const git = (args, input = '') => execFileSync('git', args, {
    cwd, input, env: { ...clean, GIT_CONFIG_GLOBAL: join(cwd, 'unused-config'), GIT_CONFIG_NOSYSTEM: '1' },
    encoding: 'utf8', windowsHide: true,
  }).trim();
  git(['init', '--quiet', '--bare']);
  const blob = git(['hash-object', '-w', '--stdin']);
  const tree = git(['mktree', '-z'], '100644 blob ' + blob + '\tlong-file.txt\0');
  const env = {
    GITHUB_WORKSPACE: cwd, INPUT_REF: tree, 'INPUT_MAX-PATH': '4', 'INPUT_FAIL-ON': 'warning',
    GITHUB_OUTPUT: join(cwd, 'counts'), GITHUB_STEP_SUMMARY: join(cwd, 'summary'),
  };
  const fail = run([], 1, { entry: action, env });
  assert.match(fail.stdout, /1 warning/);
  assert.match(readFileSync(env.GITHUB_STEP_SUMMARY, 'utf8'), /windows-path-length/);
  assert.equal(readFileSync(env.GITHUB_OUTPUT, 'utf8'), 'paths=1\nerrors=0\nwarnings=1\nexisting=0\n');
  const pass = run([], 0, { entry: action, env: { ...env, INPUT_BASE: tree } });
  assert.match(pass.stdout, /1 existing finding excluded/);
  const failure = run([], 2, { entry: action, env: { ...env, INPUT_BASE: 'no-such-branch' } });
  assert.match(failure.stderr, /Cannot read Git/);
});
