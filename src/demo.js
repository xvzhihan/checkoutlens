import { compareSnapshots } from './index.js';

// No example path needs to exist on the host filesystem.
export function demoReport(options) {
  const original = [
    'LICENSE', 'README.md', 'package.json', 'docs/café.md', 'src/Icon.tsx',
    'src/index.ts', 'assets/logo.svg', 'legacy/task?.txt', 'test/render.js',
  ];
  const added = [
    'src/icon.tsx', 'docs/cafe\u0301.md', 'logs/aux.txt', 'Assets/cover.svg',
    'scripts/build.ts', 'docs/手册.md', 'test/preview.js', 'src/colors.ts',
  ];
  return compareSnapshots(
    { paths: [...original, ...added], invalid: [] },
    { paths: original, invalid: [] },
    { ...options, source: 'demo/feature', base: 'demo/main' },
  );
}
