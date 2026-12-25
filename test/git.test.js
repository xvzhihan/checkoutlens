import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { readGitPaths } from '../src/git.js';

function repo(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'checkoutlens-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  // Keep writes inside the fixture even when tests run from a Git hook.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)));
  Object.assign(env, {
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: join(cwd, 'unused-config'),
    GIT_AUTHOR_NAME: 'Example',
    GIT_AUTHOR_EMAIL: 'example@example.org',
    GIT_COMMITTER_NAME: 'Example',
    GIT_COMMITTER_EMAIL: 'example@example.org',
  });
  function git(args, input = '') {
    return execFileSync('git', args, { cwd, input, env, windowsHide: true, encoding: 'utf8' }).trim();
  }
  git(['init', '--quiet']);
  const blob = git(['hash-object', '-w', '--stdin'], 'sample');
  // Build the object database directly so tests can include names that even
  // the OS running the test cannot check out.
  function tree(names) {
    const records = names.flatMap(name => [
      Buffer.from(`100644 blob ${blob}\t`), Buffer.from(name), Buffer.from([0]),
    ]);
    return git(['mktree', '-z'], Buffer.concat(records));
  }
  return { cwd, git, blob, tree };
}

test('reads a full commit, tag or tree from a subdirectory without consulting the index', async t => {
  const { cwd, git, tree, blob } = repo(t);
  const sub = join(cwd, 'sub');
  mkdirSync(sub);
  const nested = tree(['read me.md', '文档.txt']);
  const root = git(['mktree'], `100644 blob ${blob}\troot.txt\n040000 tree ${nested}\tsub\n`);
  const commit = git(['commit-tree', root, '-m', 'fixture']);
  git(['update-ref', 'HEAD', commit]);
  git(['update-ref', 'refs/tags/v1', commit]);
  for (const ref of [undefined, 'v1', commit, root, 'HEAD^{tree}']) {
    assert.deepEqual(await readGitPaths({ cwd: sub, ref }), {
      paths: ['root.txt', 'sub/read me.md', 'sub/文档.txt'], invalid: [],
    });
  }
  assert.deepEqual(await readGitPaths({ cwd, staged: true }), { paths: [], invalid: [] });
});

test('preserves BOMs, newlines, backslashes and valid replacement characters, isolates invalid bytes', async t => {
  const { cwd, tree } = repo(t);
  const names = ['hello\nworld', 'a\\b', '\uFEFFname', 'a\uFFFDb', 'a\tb', 'foo ', 'é', 'e\u0301'];
  const ref = tree([...names, Buffer.from([0x61, 0xff, 0x62]), Buffer.from([0x61, 0x80, 0x62])]);
  const { paths, invalid } = await readGitPaths({ cwd, ref });
  assert.deepEqual(paths.sort(), names.sort());
  assert.deepEqual(invalid.sort(), ['618062', '61ff62']);
});

test('unborn repository supports the index, including paths outside cwd and unmerged stages', async t => {
  const { cwd, git, blob } = repo(t);
  await assert.rejects(readGitPaths({ cwd }), /--staged/);
  assert.deepEqual(await readGitPaths({ cwd, staged: true }), { paths: [], invalid: [] });
  const sub = join(cwd, 'sub');
  mkdirSync(sub);
  git(['update-index', '-z', '--index-info'], [
    `100644 ${blob}\troot.txt\0`,
    `100644 ${blob}\tsub/file\0`,
    ...[1, 2, 3].map(stage => `100644 ${blob} ${stage}\tsub/merge\0`),
  ].join(''));
  assert.deepEqual(await readGitPaths({ cwd: sub, staged: true }), {
    paths: ['root.txt', 'sub/file', 'sub/merge'], invalid: [],
  });
});

test('rejects option-like and malformed revisions, and surfaces Git failures', async t => {
  const { cwd, blob } = repo(t);
  for (const ref of ['--help', '-z', '', null, 'abc\0def']) {
    await assert.rejects(readGitPaths({ cwd, ref }), /Git revision/);
  }
  for (const ref of ['not-a-branch', blob]) {
    await assert.rejects(readGitPaths({ cwd, ref }), /Cannot read Git tree/);
  }
  await assert.rejects(readGitPaths({ cwd: join(cwd, 'missing') }), /Cannot start Git/);
});

test('streams more than 1 MiB of names without corrupting split records', async t => {
  const { cwd, tree } = repo(t);
  const names = Array.from({ length: 6000 }, (_, i) => `${String(i).padStart(5, '0')}-${'树'.repeat(60)}`);
  const ref = tree(names);
  assert.deepEqual(await readGitPaths({ cwd, ref }), { paths: names, invalid: [] });
});
