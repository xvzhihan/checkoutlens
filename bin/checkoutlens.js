#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { readFile, writeFile } from 'node:fs/promises';
import { scanRepository } from '../src/index.js';
import { demoReport } from '../src/demo.js';
import { renderText, visible } from '../src/display.js';
import { policyOptions, shouldFail } from '../src/policy.js';

const help = [
  'Usage: checkoutlens [--repo DIR] [--ref REV | --staged] [--base REV] [options]',
  '       checkoutlens --demo [options]',
  '',
  'Check full Git snapshots for Windows and macOS filename conflicts.',
  '  --repo DIR          Git work tree or bare repository (default: current directory)',
  '  --ref REV           Inspect a local commit, tag or tree (default: HEAD)',
  '  --staged            Inspect the full Git index including unchanged paths',
  '  --base REV          Report only new or worsened findings relative to REV',
  '  --demo              Compare built-in example snapshots, no Git required',
  '  --platform TARGET   all (default), windows, macos',
  '  --max-path N        Relative Windows path budget in UTF-16 units (0 disables)',
  '  --fail-on LEVEL     error (default), warning, never',
  '  --format FORMAT     text (default), json, markdown, html',
  '  --lang LANG         en (default), zh. JSON remains language-independent',
  '  --output FILE       Create a UTF-8 file instead of writing to stdout',
  '  --force             Allow overwriting the output file',
  '  -h, --help          Show help',
  '  -v, --version       Print version',
  '',
  'Exit status: 0 passed, 1 configured threshold reached, 2 usage or scan failure.',
  '',
].join('\n');

async function main() {
  const string = { type: 'string' };
  const bool = { type: 'boolean' };
  const { values: args } = parseArgs({ options: {
    help: { ...bool, short: 'h' }, version: { ...bool, short: 'v' },
    repo: string, ref: string, staged: bool, base: string, demo: bool,
    platform: string, 'max-path': string, 'fail-on': string, format: string,
    lang: string, output: string, force: bool,
  } });
  if (args.help) return process.stdout.write(help);
  if (args.version) {
    const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
    return process.stdout.write(pkg.version + '\n');
  }
  for (const [key, value] of Object.entries(args)) {
    if (value === '') throw new Error('--' + key + ' cannot be empty.');
  }
  const { format = 'text', repo, ref, staged, base } = args;
  const { lang, threshold, platform, maxPath } = policyOptions(args);
  if (!['text', 'json', 'markdown', 'html'].includes(format)) {
    throw new Error('Expected --format to be one of text, json, markdown, html.');
  }
  if (args.force && !args.output) throw new Error('--force requires --output.');
  if (args.demo && (repo || ref || staged || base)) {
    throw new Error('--demo cannot be combined with Git inputs.');
  }
  const options = { platform, maxPath };
  const report = args.demo ? demoReport(options)
    : await scanRepository({ ...options, cwd: repo, ref, staged, base });

  let output;
  if (format === 'json') output = JSON.stringify(report, null, 2) + '\n';
  else if (format === 'html') {
    const { renderHtml } = await import('../src/html.js');
    output = renderHtml(report, { lang, demo: Boolean(args.demo) });
  } else output = renderText(report, { lang, markdown: format === 'markdown' });

  if (args.output) {
    try {
      await writeFile(args.output, output, { flag: args.force ? 'w' : 'wx' });
    } catch (error) {
      if (error.code === 'EEXIST') throw new Error('Output already exists. Choose another file or use --force.');
      throw error;
    }
  } else process.stdout.write(output);

  if (shouldFail(report.summary, threshold)) process.exitCode = 1;
}

main().catch(error => {
  console.error('checkoutlens: ' + visible(error.message));
  process.exitCode = 2;
});
