# How CheckoutLens compares paths

[English guide](../README.md) · [中文说明](../README.zh-CN.md)

The input is a set of slash-separated file paths from one Git snapshot. Each submodule or symlink occupies one name. The scanner adds implicit directory prefixes, then groups names by their full path. An unchanged parent can be part of a new conflict.

For example, `Lib/UI/Icon.ts` and `lib/UI/icon.ts` produce a directory warning for `Lib` and `lib`, plus a file error for the two complete paths. The unchanged spelling of `UI` needs no separate warning.

## Rules

| Rule ID | Targets | Condition and suggested fix |
| --- | --- | --- |
| `case-collision` | Windows, macOS | Paths differ but compare equal after approximate case folding. Use one directory spelling or give files distinct names. |
| `unicode-collision` | macOS | Canonical Unicode normalization exposes a further collision. Pick a single spelling for the same file or use distinct basenames. |
| `path-type-conflict` | Both | A caller supplies both `doc` and `doc/page.md`. A normal Git tree cannot store this exact conflict. |
| `windows-reserved` | Windows | A component uses a device name such as `AUX.txt`, `NUL`, `COM1` or `LPT²`. Replace the stem. Adding a suffix after a dot is insufficient. |
| `windows-character` | Windows | A component contains a control character in U+0001–U+001F or one of `< > : " \ &#124; ? *`. Replace it with a portable character. |
| `windows-trailing` | Windows | A component ends with a space or period. Remove the suffix. |
| `windows-component-length` | Windows | A single component exceeds 255 UTF-16 code units. Shorten that component. |
| `windows-path-length` | Windows | Relative path exceeds the optional `--max-path` budget, counting separators. The repository root is excluded. Shorten the path or adjust your project budget. |
| `invalid-utf8` | Both | Git returned bytes that cannot be decoded as UTF-8. The report uses `hex:` followed by the complete original bytes. These entries skip all string-based checks. |

A group containing only directories is a warning. A group containing any file, symlink or submodule is an error. The optional path budget is a warning. All other findings are errors. These levels express a portability policy across common configurations.

### Why two paths can look identical

The sequence `e` + U+0301 and the single character U+00E9 can both display as é. A Unicode collision shows escaped code points in the text report and both representations in the HTML report. JSON retains the original strings. Escaped control characters, trailing spaces and literal backslashes are visible in human-readable reports.

### Choosing a baseline

`--base` compares the requested snapshots directly. It does not compute a merge base. For pull requests, compare the proposed merge commit with the exact base commit. A stale local branch can give misleading results. A missing revision stops the scan.

- An unchanged finding is excluded, as is a smaller set of the same aliases.
- Adding a spelling, introducing another rule, or changing a directory warning to a file error produces a finding.
- Removing a conflict entirely produces no finding. `summary.existing` counts current groups excluded by the baseline, not resolved issues.
- `summary.paths` counts Git entries in the target snapshot. The other counts measure findings, so two colliding files can yield a single error.

### A safe repair workflow

If both versions of a file exist, inspect both on a case-sensitive volume first. Preserve any different contents and update imports and links. For a case-only rename of a **single** file, a temporary spelling makes the change explicit on a case-insensitive workstation. Choose an unused intermediate filename.

```sh
git mv src/icon.tsx src/icon-rename-tmp.tsx
git mv src/icon-rename-tmp.tsx src/Icon.tsx
checkoutlens --staged --base HEAD
git diff --cached --name-status
```

### Boundaries

Case comparison uses locale-independent uppercase mappings without multi-character expansion. The macOS pass adds NFC normalization. This approximates common case-insensitive volumes. It does not reproduce the exact tables of every filesystem or Unicode revision. The reserved-name and length rules use conservative Windows defaults. Path budgets depend on the intended checkout directory and toolchain.

The scanner does not resolve symlinks, expand submodules, test OS access permissions, emulate short-name aliases, or verify case-sensitive imports in source code. A scan cannot guarantee checkout success. A repository may intentionally require a case-sensitive filesystem.

The input reader uses [Git ls-tree](https://git-scm.com/docs/git-ls-tree) or [Git ls-files](https://git-scm.com/docs/git-ls-files) with NUL-delimited names. It requests no optional locks or lazy fetches and disables Git transports for the read. Use a trusted Git installation and local repository configuration. No project build step is required.

For filesystem details see [Microsoft's naming rules](https://learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file), [Apple's APFS filename notes](https://developer.apple.com/library/archive/documentation/FileManagement/Conceptual/APFS_Guide/FAQ/FAQ.html) and [Git's filesystem settings](https://git-scm.com/docs/git-config#Documentation/git-config.txt-coreignoreCase).
