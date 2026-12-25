# CheckoutLens

[![CI](https://github.com/xvzhihan/checkoutlens/actions/workflows/ci.yml/badge.svg)](https://github.com/xvzhihan/checkoutlens/actions/workflows/ci.yml)
[中文说明](README.zh-CN.md) · [Rules and limitations](docs/rules.md) · [Real Git trees](docs/field-checks.md) · [Contributing](CONTRIBUTING.md)

Catch Windows and macOS checkout conflicts before merging a pull request.

A contributor on Linux adds `src/icon.tsx`. The repository already contains `src/Icon.tsx`. A check limited to the changed files sees a single path. CheckoutLens reads the **entire Git tree**, pairs both paths, and can exclude unrelated problems that were already on the base branch.

- Check a local commit, tag, bare repository, or staged index without switching branches.
- Find case and Unicode collisions across directory boundaries, Windows device names, forbidden characters and more.
- Run offline with Git and Node.js 20+. There are no npm dependencies or build steps.
- Use the CLI, GitHub Action or ESM API. Reports are available in English and Simplified Chinese.

## Try it

```sh
git clone https://github.com/xvzhihan/checkoutlens.git
cd checkoutlens
npm run demo
node bin/checkoutlens.js --repo ../your-project
```

The demo uses two built-in snapshots. It reports three errors and a directory warning, and excludes an older invalid name. It does not create any of these paths on disk.

```text
ERROR  case-collision  [Windows, macOS]
  src/Icon.tsx
  src/icon.tsx
  These paths conflict after ignoring case. Rename one or more entries so each is distinct.
```

For a real example, [reproduce the 13 case conflicts in a Linux kernel snapshot](docs/field-checks.md#reproduce-the-linux-case) without checking out any of its 98,370 paths.

For a standalone, searchable report, run the command below and open the file locally.

```sh
node bin/checkoutlens.js --demo --format html --output checkoutlens-report.html --fail-on never
```

<details>
<summary>Preview the report with example data</summary>

![An offline report showing a case conflict, a Unicode conflict, a Windows device name and a directory merge](docs/demo.png)

</details>

## Use it in pull requests

Save this workflow as `.github/workflows/checkoutlens.yml` in the repository you want to check. It compares the proposed merge tree with the target branch commit. The second revision must be present locally, so this example fetches the history. [Checkout documentation](https://github.com/actions/checkout#fetch-all-history-for-all-tags-and-branches).

```yaml
name: Checkout compatibility
on: pull_request
permissions:
  contents: read
jobs:
  paths:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          fetch-depth: 0
          persist-credentials: false
      - uses: xvzhihan/checkoutlens@v0.1.0
        with:
          base: ${{ github.event.pull_request.base.sha }}
          fail-on: error
```

The Action prints findings, appends a Markdown job summary and exposes numeric outputs `paths`, `errors`, `warnings` and `existing`. Inputs are `ref`, `base`, `platform`, `max-path`, `fail-on` and `lang`. Omit `base` to check everything. Pin the Action to a reviewed commit SHA if your workflow requires immutable references.

## Use it from a terminal

For a reusable command, run `npm install --global .` from this clone. You can also substitute `node /path/to/checkoutlens/bin/checkoutlens.js` for `checkoutlens` below.

```sh
# In the repository you maintain
checkoutlens
checkoutlens --staged --base HEAD
checkoutlens --ref feature --base main --format json
checkoutlens --platform windows --max-path 210 --fail-on warning
checkoutlens --lang zh --format markdown
checkoutlens --repo ../project.git --ref HEAD --format html --output report.html
```

| Option | Behavior |
| --- | --- |
| `--repo DIR` | Directory for Git. Defaults to the current directory. |
| `--ref REV` | Local tree, tag or commit. Defaults to `HEAD`. |
| `--staged` | Full index, including unchanged entries. Use without `--ref`. Works before the first commit. |
| `--base REV` | Suppress unchanged or improved findings. Both snapshots use the same rules. |
| `--platform` | `all` (default), `windows` or `macos`. |
| `--max-path N` | Optional Windows relative-path budget in UTF-16 code units. Zero disables it. |
| `--fail-on` | `error` (default), `warning` (both levels) or `never` (report only). |
| `--format` | `text` (default), `json`, `markdown` (first 50 findings) or `html`. |
| `--lang` | `en` (default) or `zh`. JSON fields and messages stay in English. |
| `--output FILE` | Create a UTF-8 file relative to the current directory. Add `--force` to overwrite it. |
| `--demo` | Compare synthetic snapshots without Git. Cannot be combined with Git inputs. |

Exit codes are **0** for a pass, **1** when findings reach the selected threshold, and **2** for invalid options or a failed read or write. A missing baseline fails with code 2, even with `--fail-on never`.

The scanner reads Git names only. Untracked files and unstaged renames do not appear. Submodules and symlinks are treated as single entries. Reports can include private filenames, so review them before sharing.

## JavaScript API

From the project root, run this as an ES module. Consumers who install the package locally can import from `'checkoutlens'`. TypeScript declarations are included.

```js
import { analyzePaths, scanRepository } from './src/index.js';

const issues = analyzePaths(['README.md', 'readme.md', 'docs/AUX.txt']);
console.log(issues.map(issue => issue.rule));
// ['case-collision', 'windows-reserved']

const report = await scanRepository({ cwd: '.', staged: true, base: 'HEAD' });
console.log(report.summary);
```

`analyzePaths` accepts an iterable of repository-relative file paths with forward slashes. `readGitPaths` returns a snapshot with decoded paths and hex strings for invalid UTF-8. `compareSnapshots(target, baseline, options)` compares two such snapshots. See [the public types](src/index.d.ts) and [test cases](test).

Filesystem matching is approximate. Case-sensitive volumes, Unicode versions and Windows path settings can change the result. Review the [rule reference](docs/rules.md) before using a warning as a merge requirement.

## Development

```sh
node --test
npm run verify:package
npm run check
```

The tests create temporary Git objects directly, including paths that a Windows work tree cannot represent. Read [CONTRIBUTING.md](CONTRIBUTING.md) for how to add a case.

[MIT license](LICENSE)
