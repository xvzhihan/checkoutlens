# CheckoutLens

[English](README.md) · [规则与边界](docs/rules.md) · [参与贡献](CONTRIBUTING.md)

在合并代码前，检查 Git 仓库在 Windows 和 macOS 上可能遇到的检出问题。

例如，某个拉取请求增加了 `src/icon.tsx`，但仓库中早有 `src/Icon.tsx`。如果只看本次改动，列表中就只有一个文件。CheckoutLens 会读取整棵 Git 树，找出相互冲突的路径。指定基准版本后，工具只报告新增或恶化的问题。

## 快速上手

需要 Git 和 Node.js 20 或更高版本。克隆后可以直接运行，无需安装 npm 依赖。

```sh
git clone https://github.com/xvzhihan/checkoutlens.git
cd checkoutlens
node bin/checkoutlens.js --demo --lang zh --fail-on never
```

示例包含 17 条路径，会报告 3 个新增错误、1 个新增警告，排除 1 个原有问题。它不会在硬盘上创建这些冲突文件。

也可以[复现 Linux 内核快照中的 13 组冲突](docs/field-checks.md#reproduce-the-linux-case)。例子只读取 98,370 条 Git 路径，无需把内核源码检出到本地。

### 检查自己的仓库

将下面的路径替换成你本机的 Git 仓库路径。默认读取最新提交。

```powershell
node bin/checkoutlens.js --repo "D:\work\my-project" --lang zh
```

生成可离线打开的中文报告，可以按文件名、规则、平台或严重程度筛选。

```powershell
node bin/checkoutlens.js --repo "D:\work\my-project" --lang zh --format html --output checkoutlens-report.html --fail-on never
```

如果文件已存在，请换个文件名，或明确添加 `--force` 覆盖。报告中有仓库路径，分享前请先检查是否包含敏感信息。

### 提交前检查

在 CheckoutLens 项目根目录执行 `npm install --global .` 后，可以在其他仓库直接使用下列命令。也可以用指向 `bin/checkoutlens.js` 的完整路径运行，无需全局安装。

```sh
# 只检查暂存区相对 HEAD 新增的问题
checkoutlens --staged --base HEAD --lang zh

# 比较两个已在本地的版本，不用切换分支
checkoutlens --ref feature --base main --format json

# 检查 Windows，在相对路径超过 210 个 UTF-16 代码单元时发出警告
checkoutlens --platform windows --max-path 210 --fail-on warning --lang zh
```

第一次提交前请单独用 `--staged`，此时还没有 `HEAD`。检查范围包括未修改的已跟踪文件，不包含尚未暂存的新文件或重命名。可使用裸仓库和只获取了 Git 树的仓库。缺少所需对象时，工具会报错退出。

## GitHub 自动检查

把下列内容保存到需要检查的仓库的 `.github/workflows/checkoutlens.yml`。在 Linux 上运行，可以在 Windows 或 macOS 用户检出代码之前发现潜在问题。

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
          lang: zh
          fail-on: error
```

工具会将报告写入工作流摘要。输出的 `errors`、`warnings`、`existing` 和 `paths` 分别表示错误数、警告数、排除的旧问题数和检查路径数。

## 规则和结果

- 检查大小写冲突、Unicode 规范化冲突、文件与目录冲突和目录合并。
- 检查 Windows 保留设备名、禁用字符、末尾空格或句点、过长的单个名称，以及可选的相对路径长度。
- 非 UTF-8 路径会展示原始字节的十六进制形式。JSON 输出始终使用稳定的英文标识。
- `--platform` 可选 `all`、`windows` 或 `macos`。输出格式可选 `text`、`json`、`markdown` 或 `html`。Markdown 最多展示 50 项。
- 默认遇到错误时返回退出码 1。使用 `--fail-on warning` 可让警告也阻止合并。使用 `--fail-on never` 可以只生成报告。读取失败、参数错误或无法写入时，退出码始终是 2。

不同卷的大小写设置、Unicode 版本和 Windows 路径配置会影响实际行为。工具采用近似规则，无法保证所有机器的检出结果一致。详见[规则说明](docs/rules.md)。

运行 `node --test` 执行测试。欢迎用最小路径示例[报告误报或漏报](https://github.com/xvzhihan/checkoutlens/issues/new/choose)。

[MIT 开源许可证](LICENSE)
