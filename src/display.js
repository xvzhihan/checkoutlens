export const platformName = { windows: 'Windows', macos: 'macOS', all: 'Windows + macOS' };

const titles = {
  'case-collision': ['Case collision', '大小写冲突'],
  'unicode-collision': ['Unicode collision', 'Unicode 规范化冲突'],
  'windows-reserved': ['Reserved device name', 'Windows 保留设备名'],
  'windows-character': ['Unsupported character', '不支持的字符'],
  'windows-trailing': ['Trailing dot or space', '名称末尾有句点或空格'],
  'windows-component-length': ['Component too long', '单个名称过长'],
  'windows-path-length': ['Path over budget', '相对路径超出限制'],
  'path-type-conflict': ['File and directory conflict', '文件与目录同名'],
  'invalid-utf8': ['Invalid UTF-8', '无效的 UTF-8 编码'],
};

export function title(issue, zh) {
  if (issue.severity === 'warning' && issue.rule.endsWith('-collision')) {
    return zh ? '目录将被合并' : 'Directories will merge';
  }
  return titles[issue.rule][zh ? 1 : 0];
}

export function guidance(issue, zh, limit) {
  if (!zh) return issue.message;
  switch (issue.rule) {
    case 'case-collision':
    case 'unicode-collision': {
      const match = issue.rule === 'case-collision' ? '忽略大小写' : '按 Unicode 规范化并忽略大小写';
      return issue.severity === 'warning'
        ? match + '后，这些目录会合并。请统一拼写，或改用不同的目录名。'
        : match + '后，这些路径指向同一位置。请为它们取不同的名称。';
    }
    case 'windows-reserved': return '即使加上扩展名，Windows 仍会把这个名称识别为设备名。请更换主文件名。';
    case 'windows-character': return '请替换名称中 Windows 不支持的标点符号或控制字符。';
    case 'windows-trailing': return '请删除名称末尾的空格和句点。';
    case 'windows-component-length': return '请将这个文件名或目录名缩短到 255 个 UTF-16 代码单元以内。';
    case 'windows-path-length': return '相对路径长度为 ' + issue.paths[0].length + ' 个 UTF-16 代码单元，超过设定的 ' + limit + '。请缩短路径。';
    case 'path-type-conflict': return '文件和目录使用了相同的路径。请为其中一个改名。';
    case 'invalid-utf8': return '路径不是有效的 UTF-8，现以十六进制显示完整字节。请使用 UTF-8 名称。';
  }
}

// Keep untrusted names on a single line. Visible escapes also make visually
// identical Unicode aliases and trailing spaces distinguishable.
function escapeCode(char) {
  return '\\u{' + char.codePointAt(0).toString(16).toUpperCase().padStart(4, '0') + '}';
}

export function visible(text, unicode = false) {
  const cleaned = text.replaceAll('\\', '\\\\')
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, escapeCode)
    .replace(/ +(?=\/|$)/g, spaces => '\\u{0020}'.repeat(spaces.length))
    .replace(/^(\s*)::/, '$1\\u{003A}:')
    .replaceAll('##[', '#\\u{0023}[');
  return unicode ? cleaned.replace(/[^\x00-\x7f]/gu, escapeCode) : cleaned;
}

export function escapeHtml(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

export function renderText(report, { lang = 'en', markdown = false } = {}) {
  const zh = lang === 'zh';
  const { source, base, summary, findings, platform, maxPath } = report;
  const { paths, errors, warnings, existing } = summary;
  const code = text => markdown ? '<code>' + escapeHtml(text)
    .replace(/[|\\\x60[\]*_~]/g, char => '&#' + char.charCodeAt(0) + ';') + '</code>' : text;
  const count = (n, label) => n + ' ' + label + (n === 1 ? '' : 's');
  const compare = (base ? code(visible(base)) + ' → ' : '') + code(visible(source));
  const heading = 'CheckoutLens · ' + compare + ' · ' + platformName[platform];
  const counts = zh
    ? paths + ' 条路径 · ' + errors + ' 个错误 · ' + warnings + ' 个警告'
    : [count(paths, 'path'), count(errors, 'error'), count(warnings, 'warning')].join(' · ');
  const skipped = zh ? ' · 已忽略 ' + existing + ' 个已有问题' : ' · ' + count(existing, 'existing finding') + ' excluded';
  const lines = [(markdown ? '## ' : '') + heading, '', counts + (base ? skipped : ''), ''];
  if (markdown && findings.length) {
    lines.push(zh ? '| 级别 | 规则 | 平台 | 路径 | 建议 |' : '| Level | Rule | Platform | Paths | Suggestion |',
      '| --- | --- | --- | --- | --- |');
  }
  // Keep job summaries manageable. JSON, text and HTML retain all results.
  const shown = markdown ? findings.slice(0, 50) : findings;
  for (const issue of shown) {
    const names = issue.paths.map(path => code(visible(path, issue.rule === 'unicode-collision')));
    const systems = issue.platforms.map(p => platformName[p]).join(', ');
    const level = zh ? (issue.severity === 'error' ? '错误' : '警告') : issue.severity.toUpperCase();
    const advice = guidance(issue, zh, maxPath);
    if (markdown) {
      lines.push('| ' + [level, code(issue.rule), systems, names.join('<br>'), advice].join(' | ') + ' |');
    } else {
      lines.push(level + '  ' + issue.rule + '  [' + systems + ']',
        ...names.map(name => '  ' + name), '  ' + advice, '');
    }
  }
  if (shown.length < findings.length) {
    lines.push('', zh ? '仅显示前 50 项，完整结果请使用 JSON。' : 'Showing the first 50 findings. Use JSON for the full report.');
  }
  return lines.join('\n').trimEnd() + '\n';
}
