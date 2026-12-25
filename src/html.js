import { readFileSync } from 'node:fs';
import { escapeHtml, guidance, platformName, title, visible } from './display.js';

const styles = readFileSync(new URL('./report.css', import.meta.url), 'utf8');
const script = readFileSync(new URL('./filter.js', import.meta.url), 'utf8');

function display(text, unicode) {
  return escapeHtml(visible(text, unicode));
}

function card(issue, zh, maxPath) {
  const warning = issue.severity === 'warning';
  const label = warning ? (zh ? '警告' : 'Warning') : (zh ? '错误' : 'Error');
  const names = issue.paths.map(path => {
    const name = display(path);
    const escaped = issue.rule === 'unicode-collision' ? display(path, true) : name;
    const detail = name === escaped ? '' : `<small>${escaped}</small>`;
    return `<li><bdi>${name}</bdi>${detail}</li>`;
  }).join('');
  const systems = issue.platforms.map(p => `<span>${platformName[p]}</span>`).join('');
  return `<article data-level="${issue.severity}" data-platform="${issue.platforms.join(' ')}">
    <div class="kind">
      <span class="badge">${label}</span>
      <h3>${title(issue, zh)}</h3>
      <code>${issue.rule}</code>
    </div>
    <div class="why">
      <ul>${names}</ul>
      <p>${escapeHtml(guidance(issue, zh, maxPath))}</p>
    </div>
    <div class="platform">${systems}</div>
  </article>`;
}

export function renderHtml(report, { lang = 'en', demo = false } = {}) {
  const zh = lang === 'zh';
  const t = (en, cn) => zh ? cn : en;
  const { base, source, findings, summary, maxPath, platform } = report;
  const { paths, errors, warnings, existing } = summary;
  const metric = (label, amount) => `<div><dt>${label}</dt><dd>${amount}</dd></div>`;
  const heading = t('Checkout compatibility', '跨平台检出报告');
  const order = [...findings].sort((a, b) => Number(a.severity === 'warning') - Number(b.severity === 'warning'));
  const scope = [base, source].filter(Boolean).map(ref => `<code>${display(ref)}</code>`).join(' → ');
  const details = base ? t('Changes against baseline', '相对基准的新增问题') : t('All findings', '全部问题');
  const empty = findings.length ? t('No matching findings.', '没有符合筛选条件的问题。')
    : t('No issues detected for this scope.', '本次检查范围内没有发现问题。');
  return `<!doctype html>
<html lang="${zh ? 'zh-CN' : 'en'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${heading} · CheckoutLens</title>
<style>${styles}</style>
</head>
<body>
<header><div class="wrap">
  <div class="brand"><svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
    <rect width="32" height="32" rx="9" fill="#075c4c"/>
    <g stroke="white" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="14" cy="14" r="8"/><path d="m20 20 6 6M10.5 14l2.5 2.5 4.6-5"/>
    </g></svg>CheckoutLens</div>
  <span class="tag">${demo ? t('Demo data', '示例数据') : t('Local report', '本地报告')}</span>
</div></header>
<main class="wrap">
  <h1>${heading}</h1>
  <div class="meta"><span>${scope}</span><span>${platformName[platform]}</span></div>
  <dl>
    ${metric(t('Paths checked', '已检查路径'), paths)}
    ${metric(base ? t('New errors', '新增错误') : t('Errors', '错误'), errors)}
    ${metric(base ? t('New warnings', '新增警告') : t('Warnings', '警告'), warnings)}
    ${base ? metric(t('Existing, excluded', '已排除旧问题'), existing) : ''}
  </dl>
  <section>
    <div class="toolbar">
      <h2>${details} <span aria-live="polite" id="total">${findings.length}</span></h2>
      <div id="filters" hidden>
        <input type="search" id="search" placeholder="${t('Search path or rule', '搜索路径或规则')}" aria-label="${t('Search path or rule', '搜索路径或规则')}">
        <select id="level" aria-label="${t('Severity', '问题级别')}">
          <option value="">${t('All levels', '全部级别')}</option>
          <option value="error">${t('Errors', '错误')}</option>
          <option value="warning">${t('Warnings', '警告')}</option>
        </select>
        ${platform === 'all' ? `<select id="platform" aria-label="${t('Platform', '目标平台')}">
          <option value="">${t('All platforms', '全部平台')}</option>
          <option value="windows">Windows</option><option value="macos">macOS</option>
        </select>` : ''}
      </div>
    </div>
    <div class="list">
      ${order.map(issue => card(issue, zh, maxPath)).join('\n')}
      <div id="empty" ${findings.length ? 'hidden' : ''}>${empty}</div>
    </div>
  </section>
  <footer>${t('Case and Unicode matching are estimates. Results depend on volume settings.',
    '大小写和 Unicode 匹配采用近似规则，实际行为取决于文件系统设置。')}
    ${maxPath && platform !== 'macos' ? t(' Windows relative path budget is ', ' Windows 相对路径长度限制为 ') + maxPath + ' (UTF-16).' : ''}
  </footer>
</main>
<script>${script}</script>
</body>
</html>
`;
}
