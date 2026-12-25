# Checking real Git trees

These are reproducible checks of public snapshots. They were run by the CheckoutLens project. They do not imply use or endorsement by any upstream project.

The scans ran on Windows with Git 2.56.1.windows.1 and Node.js 24.15.0. Each run used both platform profiles, the default disabled length budget, and no baseline. Only Git trees and commit metadata were needed.

| Repository and commit | Git entries | Case conflicts | Other findings |
| --- | ---: | ---: | ---: |
| [git/git · b8df996](https://github.com/git/git/tree/b8df996a24bc06948c56486b388fbc1434fcb18b) | 4,882 | 0 | 0 |
| [python/cpython · a2f5d8a](https://github.com/python/cpython/tree/a2f5d8aa74ff9160bb8a9bd236b512f88b45b112) | 5,722 | 0 | 0 |
| [microsoft/vscode · f5b2b95](https://github.com/microsoft/vscode/tree/f5b2b95fc58245ca7c5f0b3f99eca15ae33e18fe) | 21,765 | 0 | 0 |
| [torvalds/linux · a79543c](https://github.com/torvalds/linux/tree/a79543c10b2022bbe6bc557a4c2f945f3b959e9e) | 98,370 | 13 | 0 |

A second pass grouped the output of `git ls-tree -rz --name-only` by lowercasing ASCII letters in the complete filenames. It found the same 13 groups across these snapshots. That cross-check covers ASCII case pairs in tracked entries only. It does not test directory merges, Unicode normalization or actual operating system behavior. Comparing each snapshot with itself reported zero new findings.

## Reproduce the Linux case

These header names coexist on case-sensitive volumes.

- [xt_CONNMARK.h](https://github.com/torvalds/linux/blob/a79543c10b2022bbe6bc557a4c2f945f3b959e9e/include/uapi/linux/netfilter/xt_CONNMARK.h)
- [xt_connmark.h](https://github.com/torvalds/linux/blob/a79543c10b2022bbe6bc557a4c2f945f3b959e9e/include/uapi/linux/netfilter/xt_connmark.h)

A case-insensitive checkout may map both names to the same location. Projects that require case-sensitive storage can intentionally retain these pairs. An error here is a portability finding, not a claim that the upstream code is defective.

From the CheckoutLens root, choose a new, empty sibling directory for the bare repository. The fetch step needs network access. Subsequent scans use local objects.

```sh
git init --bare ../linux.paths.git
git -C ../linux.paths.git remote add origin https://github.com/torvalds/linux.git
git -C ../linux.paths.git fetch --depth=1 --no-tags --filter=blob:none origin a79543c10b2022bbe6bc557a4c2f945f3b959e9e
node bin/checkoutlens.js --repo ../linux.paths.git --ref FETCH_HEAD --fail-on never
node bin/checkoutlens.js --repo ../linux.paths.git --ref FETCH_HEAD --base FETCH_HEAD
```

Expect 13 errors in the first report, then zero new errors and 13 excluded findings in the second. Use a different sibling directory and the corresponding repository and full commit ID from the table to reproduce another row.
