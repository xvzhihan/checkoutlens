import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzePaths } from '../src/analyze.js';

function summarize(paths, options) {
  return analyzePaths(paths, options).map(({ rule, platforms, paths, severity, message }) => {
    assert.ok(message.length > 0);
    return [rule, platforms.join(','), severity, paths];
  });
}

const both = 'windows,macos';

test('clean names, duplicate input, hidden files and same basenames in different folders', () => {
  assert.deepEqual(analyzePaths([]), []);
  assert.deepEqual(analyzePaths([
    'LICENSE', 'LICENSE', '.github/workflows/test.yml', 'a/foo', 'b/FOO',
    '中文/测试.md', 'foo bar', 'constructor', '__proto__', 'toString',
    'auxiliary', 'COM0', 'COM10.txt', 'LD/COM¹a', 'LPT⁴', 'com1x',
    'ok.con', '.nul', ' con', 'normal.nul.txt', 'CONIN', 'CONOUT', 'LPT1\u00a0',
  ]), []);
});

test('order and repetition do not change groups, even with three aliases', () => {
  const paths = ['z', 'Z', 'doc/File', 'doc/FILE', 'doc/file', 'DOCS', 'z', 'NUL'];
  const expected = [
    ['case-collision', both, 'error', ['Z', 'z']],
    ['case-collision', both, 'error', ['doc/FILE', 'doc/File', 'doc/file']],
    ['windows-reserved', 'windows', 'error', ['NUL']],
  ];
  assert.deepEqual(summarize(paths), expected);
  assert.deepEqual(summarize(new Set(paths.slice().reverse())), expected);
  assert.deepEqual(summarize(paths.values()), expected);
});

test('merging implicit directories does not repeat every shared subtree', () => {
  assert.deepEqual(summarize(['a/lib/src/c', 'A/lib/src/b', 'A/lib/src/c']), [
    ['case-collision', both, 'warning', ['A', 'a']],
    ['case-collision', both, 'error', ['A/lib/src/c', 'a/lib/src/c']],
  ]);
  assert.deepEqual(summarize(['src/UI/Docs/x', 'src/ui/docs/y']), [
    ['case-collision', both, 'warning', ['src/UI', 'src/ui']],
    ['case-collision', both, 'warning', ['src/UI/Docs', 'src/ui/docs']],
  ]);
});

test('file vs directory conflicts are errors for exact or case-folded names', () => {
  for (const paths of [['doc', 'DOC/page'], ['DOC/page', 'doc']]) {
    assert.deepEqual(summarize(paths), [['case-collision', both, 'error', ['DOC', 'doc']]]);
  }
  for (const paths of [['doc', 'doc/page'], ['doc/page', 'doc']]) {
    assert.deepEqual(summarize(paths), [['path-type-conflict', both, 'error', ['doc']]]);
  }
});

test('macOS canonical aliases include implicit directories, casing and file vs directory', () => {
  const paths = ['CAFE\u0301/one', 'café/two', 'café/ONE/page'];
  assert.deepEqual(summarize(paths), [
    ['unicode-collision', 'macos', 'warning', ['CAFE\u0301', 'café']],
    ['unicode-collision', 'macos', 'error', ['CAFE\u0301/one', 'café/ONE']],
  ]);
  assert.deepEqual(analyzePaths(paths, { platform: 'windows' }), []);
});

test('case and normalization groups preserve distinct affected sets', () => {
  assert.deepEqual(summarize(['résumé', 'RÉSUMÉ', 're\u0301sume\u0301']), [
    ['case-collision', both, 'error', ['RÉSUMÉ', 'résumé']],
    ['unicode-collision', 'macos', 'error', ['RÉSUMÉ', 're\u0301sume\u0301', 'résumé']],
  ]);
});

test('does not expand characters or apply compatibility normalization', () => {
  assert.deepEqual(analyzePaths(['Straße', 'STRASSE', '①', '1', 'Ａ', 'A', 'ﬂ', 'fl']), []);
  assert.deepEqual(summarize(['Straße', 'straße', '\u01f0', 'j\u030c']), [
    ['case-collision', both, 'error', ['Straße', 'straße']],
    ['unicode-collision', 'macos', 'error', ['j\u030c', '\u01f0']],
  ]);
});

test('device stems apply to every path component and arbitrary extensions', () => {
  const devices = [
    'Con', 'PRN.doc', 'aUx.tar.gz', 'NUL .cfg', 'CONIN$', 'CONOUT$.txt',
    'com1', 'CoM9.ini', 'lpt1.foo', 'lpt9', 'COM¹', 'com²', 'COM³.bak', 'LPT¹', 'lpt²', 'LPT³',
  ];
  for (const name of devices) {
    const dir = 'pkg/' + name;
    assert.deepEqual(summarize([dir + '/a', dir + '/b']), [
      ['windows-reserved', 'windows', 'error', [dir]],
    ]);
  }
});

test('Windows punctuation and control characters are literal Git filename data', () => {
  for (const symbol of '<>:"\\|?*\n\r\t\x01\x1f') {
    const name = 'd/x' + symbol + 'y';
    assert.deepEqual(summarize([name]), [['windows-character', 'windows', 'error', [name]]]);
  }
  assert.deepEqual(summarize(['bad:/ok', 'bad:/also', 'dir./end ', 'dir./x']), [
    ['windows-character', 'windows', 'error', ['bad:']],
    ['windows-trailing', 'windows', 'error', ['dir.']],
    ['windows-trailing', 'windows', 'error', ['dir./end ']],
  ]);
});

test('255 UTF-16 units is inclusive and checked once per component', () => {
  const exact = '🌍'.repeat(127) + 'x';
  const over = '🌍'.repeat(128);
  assert.deepEqual(analyzePaths([exact + '/' + exact]), []);
  assert.deepEqual(summarize([over + '/a', over + '/b']), [
    ['windows-component-length', 'windows', 'error', [over]],
  ]);
});

test('maxPath counts UTF-16 units and slashes for full files only and defaults to off', () => {
  const paths = ['a/🌳', 'a/🌳x', 'large/leaf'];
  assert.deepEqual(summarize(paths, { maxPath: 4 }), [
    ['windows-path-length', 'windows', 'warning', ['a/🌳x']],
    ['windows-path-length', 'windows', 'warning', ['large/leaf']],
  ]);
  assert.deepEqual(analyzePaths(paths, { maxPath: 0 }), []);
  assert.deepEqual(analyzePaths(paths, { platform: 'macos', maxPath: 1 }), []);
});

test('platform selection filters checks and labels', () => {
  const paths = ['aux', 'A', 'a', 'Å', 'A\u030a'];
  assert.deepEqual(summarize(paths, { platform: 'macos' }), [
    ['case-collision', 'macos', 'error', ['A', 'a']],
    ['unicode-collision', 'macos', 'error', ['A\u030a', 'Å']],
  ]);
  assert.deepEqual(summarize(paths, { platform: 'windows' }), [
    ['case-collision', 'windows', 'error', ['A', 'a']],
    ['windows-reserved', 'windows', 'error', ['aux']],
  ]);
});

test('rejects invalid Git paths and malformed API inputs', () => {
  for (const paths of [
    null, {}, 'abc', [null], [1], [''], ['.'], ['..'], ['/a'], ['a/'], ['a//b'],
    ['../a'], ['a/./b'], ['a/..'], ['a/../b'], ['a\0b'],
  ]) {
    assert.throws(() => analyzePaths(paths), TypeError);
  }
  assert.throws(() => analyzePaths([], { platform: 'win' }), TypeError);
  for (const maxPath of [-1, Infinity, NaN, 1.5, Number.MAX_SAFE_INTEGER + 1, '5']) {
    assert.throws(() => analyzePaths([], { maxPath }), RangeError);
  }
});
