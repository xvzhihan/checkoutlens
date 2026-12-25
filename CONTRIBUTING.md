# Contributing

## Reproduce a checkout mismatch

Open an [issue](https://github.com/xvzhihan/checkoutlens/issues/new/choose) with the smallest set of filenames that demonstrates the problem. Include the actual and expected results, OS, volume settings if known, Git and Node.js versions, and the command you ran. Use synthetic names for private paths. For invisible Unicode differences, include escaped code points.

Please avoid attaching a whole private repository or sharing credentials. For a sensitive issue, use GitHub's private vulnerability reporting if enabled, or request a private reporting channel without disclosing details.

## Local development

Use Git and Node.js 20 or newer. There are no runtime or development packages to install.

```sh
node --test
node --test test/analyze.test.js
npm run demo
npm run verify:package
npm run check
```

The last command inspects the staged index, including unchanged names. Run it after staging changes. The integration tests write temporary repositories and clean them up. Use `git mktree -z` or a string fixture when a name cannot be created on Windows or macOS.

Before a release, `npm run verify:package` packs the project, installs it offline in a fresh directory, imports the public library and renders an HTML report using the installed CLI. CI runs this check on Ubuntu, Windows and macOS 26 Intel with Node.js 20 and 24.

## Where changes belong

- Put host-independent file rules in `src/analyze.js`. Include a positive case, a near miss, and the affected platform.
- Keep byte decoding and Git invocations in `src/git.js`. Keep baseline logic in `src/index.js`.
- For new rules, update the type declarations, English and Chinese messages, the rule reference and the tests.
- Keep the CLI and GitHub Action consistent. For example, a missing baseline must produce an operational error in both.

In a pull request, describe a real use case and include the smallest reproducible paths and test output. For a new approximation, explain when it can disagree with the filesystem and how a maintainer can check the result.
