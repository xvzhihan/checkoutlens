import test from 'node:test';
import assert from 'node:assert/strict';
import { compareSnapshots } from '../src/index.js';
import { demoReport } from '../src/demo.js';
import { renderText, visible } from '../src/display.js';
import { renderHtml } from '../src/html.js';
import { shouldFail, policyOptions } from '../src/policy.js';

const snapshot = (...paths) => ({ paths, invalid: [] });

test('baselines ignore existing and shrinking groups but keep new members', () => {
  const old = snapshot('bin/aux', 'DOC', 'Doc', 'doc');
  const smaller = compareSnapshots(snapshot('bin/aux', 'Doc', 'doc'), old);
  assert.deepEqual(smaller.summary, { paths: 3, errors: 0, warnings: 0, existing: 2 });
  assert.deepEqual(smaller.findings, []);
  const changed = compareSnapshots(snapshot('Doo', 'Doc', 'dOc', 'doc'), old);
  assert.equal(changed.summary.errors, 1);
  assert.deepEqual(changed.findings[0].paths, ['Doc', 'dOc', 'doc']);
});

test('a directory merge that becomes a file conflict is a regression', () => {
  const dirs = snapshot('DOC/index', 'doc/readme');
  const file = snapshot('DOC/index', 'doc');
  assert.equal(compareSnapshots(file, dirs).findings[0].severity, 'error');
  assert.equal(compareSnapshots(dirs, file).findings.length, 0);
});

test('invalid bytes are never collapsed into a literal replacement character', () => {
  const report = compareSnapshots({ paths: ['\uFFFD'], invalid: ['ff', '80'] },
    { paths: [], invalid: ['ff'] }, { platform: 'macos', base: 'old' });
  assert.deepEqual(report.summary, { paths: 3, errors: 1, warnings: 0, existing: 1 });
  assert.equal(report.findings[0].rule, 'invalid-utf8');
  assert.deepEqual(report.findings[0].paths, ['hex:80']);
  assert.deepEqual(report.findings[0].platforms, ['macos']);
});

test('text rendering exposes visually ambiguous Unicode, spaces, and control characters', () => {
  const output = renderText(demoReport(), { lang: 'zh' });
  assert.match(output, /3 个错误 · 1 个警告 · 已忽略 1 个已有问题/);
  assert.ok(output.includes('cafe\\u{0301}.md'));
  assert.ok(output.includes('caf\\u{00E9}.md'));
  assert.equal(visible('a \t\n\u001B\u202E\\x  '), 'a \\u{0009}\\u{000A}\\u{001B}\\u{202E}\\\\x\\u{0020}\\u{0020}');
  assert.ok(!visible(' ::warning::x').includes('::warning'));
  assert.ok(!visible('##[warning]x').includes('##['));
});

test('HTML and markdown do not interpret filenames, revisions or table separators as markup', () => {
  const report = compareSnapshots(snapshot("bugs/\x60![x](url)|<img onerror='bad'>"),
    undefined, { source: '</title><script>bad()</script>', base: '</code><img>' });
  const html = renderHtml(report);
  const markdown = renderText(report, { markdown: true });
  for (const output of [html, markdown]) {
    assert.ok(!output.includes('<script>bad()'));
    assert.ok(!output.includes('<img'));
    assert.ok(output.includes('&lt;img'));
  }
  assert.ok(markdown.includes('&#124;'));
  assert.ok(!markdown.includes('![x]'));
  assert.ok(html.includes("default-src 'none'"));
  assert.ok(!html.includes('innerHTML'));
});

test('markdown has an explicit row cap, JSON data and full text remain intact', () => {
  const report = compareSnapshots(snapshot(...Array.from({ length: 51 }, (_, i) => i + '?')));
  assert.equal(report.findings.length, 51);
  assert.equal(renderText(report).match(/windows-character/g).length, 51);
  const md = renderText(report, { markdown: true });
  assert.equal(md.match(/windows-character/g).length, 50);
  assert.match(md, /first 50/);
});

test('warning policy is opt-in and never ignores bad configuration', () => {
  const warning = { errors: 0, warnings: 1 };
  assert.equal(shouldFail(warning, 'error'), false);
  assert.equal(shouldFail(warning, 'warning'), true);
  assert.equal(shouldFail({ errors: 1, warnings: 0 }, 'never'), false);
  for (const value of ['no', '-1', '+3', '0x3', '1.5', '3e3', '9007199254740992']) {
    assert.throws(() => policyOptions({ 'max-path': value, 'fail-on': 'never' }), /--max-path/);
  }
});
