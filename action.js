import { appendFile } from 'node:fs/promises';
import { scanRepository } from './src/index.js';
import { renderText, visible } from './src/display.js';
import { policyOptions, shouldFail } from './src/policy.js';

async function run() {
  const inputs = {};
  for (const key of ['ref', 'base', 'platform', 'lang', 'max-path', 'fail-on']) {
    const value = process.env['INPUT_' + key.toUpperCase()];
    if (value) inputs[key] = value;
  }
  const { lang, threshold, platform, maxPath } = policyOptions(inputs);
  const report = await scanRepository({
    cwd: process.env.GITHUB_WORKSPACE, ref: inputs.ref, base: inputs.base, platform, maxPath,
  });

  // Only numeric counts are sent to the runner as step outputs.
  if (process.env.GITHUB_OUTPUT) {
    const lines = Object.entries(report.summary).map(([key, value]) => key + '=' + value);
    await appendFile(process.env.GITHUB_OUTPUT, lines.join('\n') + '\n');
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    const markdown = renderText(report, { lang, markdown: true });
    const summary = Buffer.byteLength(markdown) <= 950_000 ? markdown
      : markdown.split('\n', 3).join('\n') + (lang === 'zh'
        ? '\n\n报告过长，完整内容见运行日志。\n' : '\n\nReport too large. See the run log for details.\n');
    await appendFile(process.env.GITHUB_STEP_SUMMARY, summary);
  }
  process.stdout.write(renderText(report, { lang }));
  if (shouldFail(report.summary, threshold)) process.exitCode = 1;
}

run().catch(error => {
  console.error('CheckoutLens: ' + visible(error.message));
  process.exitCode = 2;
});
