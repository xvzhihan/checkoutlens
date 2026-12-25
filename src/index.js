import { analyzePaths } from './analyze.js';
import { readGitPaths } from './git.js';

export { analyzePaths, readGitPaths };

// A smaller alias group is progress. Fail only if a group gains a new spelling
// or a directory-only warning becomes a file conflict. Each (rule, path)
// belongs to at most one group in a snapshot.
function regressions(before, after) {
  const byPath = new Map();
  for (const issue of before) {
    if (!byPath.has(issue.rule)) byPath.set(issue.rule, new Map());
    const names = byPath.get(issue.rule);
    for (const path of issue.paths) names.set(path, issue);
  }
  return after.filter(issue => {
    const names = byPath.get(issue.rule);
    const old = names?.get(issue.paths[0]);
    if (!old || (old.severity === 'warning' && issue.severity === 'error')) return true;
    return issue.paths.some(path => names.get(path) !== old);
  });
}

function inspect({ paths, invalid }, options) {
  const findings = analyzePaths(paths, options);
  for (const hex of invalid) {
    findings.push({
      rule: 'invalid-utf8',
      severity: 'error',
      platforms: options.platform === 'all' ? ['windows', 'macos'] : [options.platform],
      paths: ['hex:' + hex],
      message: 'This path is not valid UTF-8. The full byte sequence is shown in hex. Rename it with a UTF-8 name.',
    });
  }
  return findings;
}

/** Compare two complete snapshots using identical rules. */
export function compareSnapshots(target, baseline, {
  platform = 'all', maxPath = 0, source = 'paths', base = null,
} = {}) {
  const options = { platform, maxPath };
  const current = inspect(target, options);
  const findings = baseline ? regressions(inspect(baseline, options), current) : current;
  const errors = findings.filter(issue => issue.severity === 'error').length;
  return {
    schemaVersion: 1,
    source, base, platform, maxPath,
    summary: {
      paths: target.paths.length + target.invalid.length,
      errors, warnings: findings.length - errors,
      existing: current.length - findings.length,
    },
    findings,
  };
}

/** Scan the entire index or a Git tree, optionally excluding baseline findings. */
export async function scanRepository({
  cwd, ref, staged = false, base = null, platform, maxPath,
} = {}) {
  if (staged && ref !== undefined) throw new Error('Choose either --ref or --staged.');
  const target = await readGitPaths({ cwd, ref, staged });
  const baseline = base === null ? null : await readGitPaths({ cwd, ref: base });
  return compareSnapshots(target, baseline, {
    platform, maxPath, source: staged ? 'index' : ref ?? 'HEAD', base,
  });
}
