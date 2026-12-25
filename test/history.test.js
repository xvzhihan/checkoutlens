import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../bin/checkoutlens.js', import.meta.url));

test('compare complete Git trees without checking out nonportable names', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'checkoutlens-history-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true, maxRetries: 3 }));
  // Never inherit a surrounding hook's Git directory, index or object store.
  const env = {
    ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key))),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: join(cwd, 'empty-config'),
    GIT_AUTHOR_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.invalid',
    GIT_COMMITTER_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.invalid',
  };
  const options = { cwd, env, encoding: 'utf8' };
  const git = (args, input = '') => execFileSync('git', args, { ...options, input }).trim();
  git(['init', '--quiet', '--bare']);
  const blob = git(['hash-object', '-w', '--stdin'], 'fixture');
  function commit(names, parent) {
    // Write raw tree entries so even case-insensitive hosts can run this test.
    const entries = names.map(name => `100644 blob ${blob}\t${name}\0`).join('');
    const tree = git(['mktree', '-z'], entries);
    return git(['commit-tree', tree, ...(parent ? ['-p', parent] : []), '-m', 'fixture']);
  }
  const original = ['legacy?.txt', 'README.md', 'caf\u00e9.md'];
  const base = commit(original);
  const head = commit([...original, 'readme.md', 'cafe\u0301.md', 'AUX.txt'], base);
  const clean = commit([...original, 'LICENSE'], base);

  function check(ref, expectedStatus, ...args) {
    const result = spawnSync(process.execPath, [
      cli, '--ref', ref, '--base', base, '--format', 'json', ...args,
    ], options);
    if (result.error) throw result.error;
    assert.equal(result.status, expectedStatus, result.stderr || result.stdout);
    assert.ok(result.stdout.trim(), result.stderr || 'Expected JSON output');
    return JSON.parse(result.stdout).findings;
  }

  const findings = check(head, 1);
  assert.deepEqual(findings.map(f => f.rule).sort(), [
    'case-collision', 'unicode-collision', 'windows-reserved',
  ]);
  const byRule = Object.fromEntries(findings.map(f => [f.rule, f.paths]));
  assert.deepEqual(byRule['case-collision'], ['README.md', 'readme.md']);
  assert.deepEqual(byRule['unicode-collision'], ['cafe\u0301.md', 'caf\u00e9.md']);
  assert.deepEqual(byRule['windows-reserved'], ['AUX.txt']);

  const mac = check(head, 1, '--platform', 'macos');
  assert.deepEqual(mac.map(f => f.rule).sort(), ['case-collision', 'unicode-collision']);
  assert.deepEqual(check(clean, 0), []);
});
