const FILE = 1;
const DIRECTORY = 2;

// Win32 checks the device stem even before an extension and treats the
// superscript forms of 1, 2 and 3 as device numbers.
const device = /^(?:CON(?:IN\$|OUT\$)?|PRN|AUX|NUL|(?:COM|LPT)[1-9¹²³]) *(?:\.|$)/i;
const forbidden = /[\x00-\x1f<>:"\\|?*]/;

// Approximate case-insensitive lookup without locale-specific mappings or
// expansions such as Straße -> STRASSE. NFC is a separate macOS-only pass.
function caseKey(name) {
  const upper = name.toUpperCase();
  if (upper.length === name.length) return upper;
  let key = '';
  for (const char of name) {
    const mapped = char.toUpperCase();
    key += mapped.length === char.length ? mapped : char;
  }
  return key;
}

function basename(path) {
  return path.slice(path.lastIndexOf('/') + 1);
}

// Expand a shared ancestor only once, even for a very wide or deep tree.
function indexNames(paths) {
  if (typeof paths === 'string' || typeof paths?.[Symbol.iterator] !== 'function') {
    throw new TypeError('Expected an iterable of paths.');
  }
  const names = new Map();
  for (const path of paths) {
    if (typeof path !== 'string' || /\0|(?:^|\/)\.{0,2}(?:\/|$)/.test(path)) {
      throw new TypeError('Expected relative Git paths without empty, "." or ".." components or NUL.');
    }
    let name = path;
    let kind = FILE;
    while (true) {
      const previous = names.get(name) ?? 0;
      names.set(name, previous | kind);
      if (previous) break;
      const slash = name.lastIndexOf('/');
      if (slash < 0) break;
      name = name.slice(0, slash);
      kind = DIRECTORY;
    }
  }
  return names;
}

// For the common case of a unique key, store just a reference to its name.
function group(index, key, name) {
  const existing = index.get(key);
  if (existing === undefined) index.set(key, name);
  else if (typeof existing === 'string') index.set(key, [existing, name]);
  else existing.push(name);
}

function checkWindows(name, kind, maxPath, results) {
  const component = basename(name);
  function report(rule, message, severity = 'error') {
    results.push({ rule, platforms: ['windows'], paths: [name], message, severity });
  }
  if (device.test(component)) {
    report('windows-reserved', 'Choose a different name. Windows reserves this device name even with an extension.');
  }
  if (forbidden.test(component)) {
    report('windows-character', 'Replace Windows-forbidden punctuation or control characters in this name.');
  }
  if (/[. ]$/.test(component)) {
    report('windows-trailing', 'Remove trailing spaces and periods from this name.');
  }
  if (component.length > 255) {
    report('windows-component-length', 'Shorten this component to at most 255 UTF-16 code units.');
  }
  if (maxPath && (kind & FILE) && name.length > maxPath) {
    report('windows-path-length',
      'Shorten this relative path (' + name.length + ' UTF-16 code units) to fit the configured limit of ' + maxPath + '.',
      'warning');
  }
}

function compare(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Check Git-style paths without inspecting the host filesystem. Use complete
 * tracked file names, including symlinks and submodules, without a trailing /.
 * @param {Iterable<string>} paths
 * @param {{platform?: 'all'|'windows'|'macos', maxPath?: number}} [options]
 */
export function analyzePaths(paths, { platform = 'all', maxPath = 0 } = {}) {
  if (!['all', 'windows', 'macos'].includes(platform)) {
    throw new TypeError('platform must be all, windows or macos.');
  }
  if (!Number.isSafeInteger(maxPath) || maxPath < 0) {
    throw new RangeError('maxPath must be a non-negative safe integer.');
  }
  const platforms = platform === 'all' ? ['windows', 'macos'] : [platform];
  const names = indexNames(paths);
  const byCase = new Map();
  const byUnicode = new Map();
  const results = [];

  for (const [name, kind] of names) {
    if (platform !== 'macos') checkWindows(name, kind, maxPath, results);
    if (kind === (FILE | DIRECTORY)) {
      results.push({
        rule: 'path-type-conflict', platforms: [...platforms], paths: [name], severity: 'error',
        message: 'This path is both a file and a directory. Rename one of them.',
      });
    }
    // Fold the entire prefix so Src/Foo and src/foo also collide below a
    // merged parent. Comparing basenames inside the original tree misses this.
    const key = caseKey(name);
    group(byCase, key, name);
    if (platform !== 'windows') {
      // Compose before casing as well: U+01F0 would otherwise have a
      // different key from j + U+030C because its uppercase expands.
      const nfc = name.normalize('NFC');
      const macKey = nfc === name ? key : caseKey(nfc);
      group(byUnicode, macKey.normalize('NFC'), name);
    }
  }

  function collision(rule, targets, aliases) {
    const hasFile = aliases.some(name => names.get(name) & FILE);
    // A parent alias can merge many identically named descendants. Only
    // report another directory warning where a new spelling diverges.
    if (!hasFile) {
      const first = basename(aliases[0]);
      if (aliases.every(name => basename(name) === first)) return;
    }
    const match = rule === 'case-collision' ? 'ignoring case' : 'normalizing Unicode and ignoring case';
    const message = hasFile
      ? 'These paths conflict after ' + match + '. Rename one or more entries so each is distinct.'
      : 'These directories merge after ' + match + '. Use one spelling or choose distinct names.';
    results.push({
      rule, platforms: [...targets], paths: aliases.sort(), message, severity: hasFile ? 'error' : 'warning',
    });
  }

  for (const aliases of byCase.values()) {
    if (Array.isArray(aliases)) collision('case-collision', platforms, aliases);
  }
  for (const aliases of byUnicode.values()) {
    if (!Array.isArray(aliases)) continue;
    // Exact case groups have already been reported for both platforms.
    const first = caseKey(aliases[0]);
    if (aliases.some(name => caseKey(name) !== first)) {
      collision('unicode-collision', ['macos'], aliases);
    }
  }
  return results.sort((a, b) => compare(a.rule, b.rule) || compare(a.paths[0], b.paths[0]));
}
