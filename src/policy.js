export function policyOptions({
  platform = 'all', lang = 'en', 'max-path': budget = '0', 'fail-on': threshold = 'error',
}) {
  const choices = [
    ['lang', lang, ['en', 'zh']],
    ['platform', platform, ['all', 'windows', 'macos']],
    ['fail-on', threshold, ['error', 'warning', 'never']],
  ];
  for (const [name, value, allowed] of choices) {
    if (!allowed.includes(value)) throw new Error('Expected --' + name + ' to be one of ' + allowed.join(', ') + '.');
  }
  if (!/^\d+$/.test(budget) || !Number.isSafeInteger(Number(budget))) {
    throw new Error('--max-path needs a non-negative integer.');
  }
  return { platform, lang, maxPath: Number(budget), threshold };
}

export function shouldFail({ errors, warnings }, threshold) {
  if (threshold === 'never') return false;
  return errors > 0 || (threshold === 'warning' && warnings > 0);
}
