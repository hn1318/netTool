# 发布流程

## 分支与手动触发

| 动作 | 触发内容 |
| --- | --- |
| 推送到 `master` / `main`（改动涉及 `src`、`src-tauri`、`package.json`、`pnpm-lock.yaml`） | `ci.yml`：类型检查 → 前端构建 → 后端单测 → release 构建（预热缓存） |
| Pull Request | `ci.yml` 同上（不写缓存） |
| 推送 `v*` tag（例如 `v0.1.1`） | `release.yml`：校验 tag 与版本号一致 → 构建 `.msi` + `-setup.exe` → 创建 GitHub Release |
| Actions 页面手动运行 release | `release.yml`：用输入的版本号构建，Release 默认为 **草稿** |

## 发布新版本（推荐流程）

版本号必须同时出现在三处：

1. `package.json` → `"version"`
2. `src-tauri/tauri.conf.json` → `"version"`
3. `src-tauri/Cargo.toml` → `version`（`Cargo.lock` 会在构建时自动更新）

然后：

```bash
# 1. 改上面三处版本号，例如 0.1.0 -> 0.1.1
git add package.json src-tauri/tauri.conf.json src-tauri/Cargo.toml
git commit -m "chore(release): v0.1.1"
git push origin master

# 2. 打 tag 并推送，触发发布流水线
git tag v0.1.1
git push origin v0.1.1
```

推送 tag 后，`release.yml` 会：

- 校验 `v0.1.1` 与 `tauri.conf.json`、`package.json` 的版本号一致（不一致直接失败）
- 从 `ci.yml` 预热的 rust 缓存恢复，显著缩短编译时间
- 打包 NSIS（`-setup.exe`）与 MSI（`.msi`）
- 创建 GitHub Release 并上传安装包

## 可选：最小化脚本

```bash
# 用法：./scripts/bump.sh 0.1.2
npm version <version> --no-git-tag-version   # 改 package.json（不建 tag）
```

随后手动同步 `src-tauri/tauri.conf.json` 与 `src-tauri/Cargo.toml`，再按上面的方式打 tag。
（`npm version` 没有直接覆盖 TOML 的能力，因此这里不强制脚本化。）

## 常见失败原因

| 现象 | 原因 / 处理 |
| --- | --- |
| `Tag vX.Y.Z does not match tauri.conf.json version` | 三处版本号没同步，改完重新打 tag |
| `Port 1420 is already in use` | 仅出现在本地 `pnpm tauri dev` 多开，与流水线无关 |
| Release 没有产物 | 查看 Actions 中 `Build and publish` 步骤日志，通常是 bundler 报错 |
| 需要自动更新（updater） | 需在仓库 Secrets 配置 `TAURI_SIGNING_PRIVATE_KEY` 与 `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`；未配置时安装包照常构建，仅不产出签名更新清单 |

## Windows 代码签名（Authenticode）与「报毒 / SmartScreen」

> 关键结论：**GitHub 不提供、也不会给你的 exe 签名**。GitHub Releases 只是文件托管。
> 浏览器下载时的「可能有害」和杀毒软件报毒，需要你自己的 **Windows 代码签名证书（Authenticode）**，
> 在打包时用 `signtool` 签名；这与 Tauri 的 `TAURI_SIGNING_PRIVATE_KEY`（minisign，只用于**自动更新包完整性校验**）是两回事。

### 为什么会产生「报毒 / SmartScreen 提示」

1. **Windows SmartScreen**：未签名或「无信誉」的 MSI/EXE，浏览器（Edge/Chrome 调用 SmartScreen）会提示「Windows 已保护你的电脑」。
   - 使用 **EV 代码签名证书**：签完立即获得 SmartScreen 信誉，通常不再拦截。
   - 使用 **OV 代码签名证书**：需要一定下载量/时间积累信誉后才会消失。
2. **杀毒软件误报**（Heur/Gen/Wacatac 之类）：签名能显著降低但无法 100% 保证；还应避免加壳、向各厂商提交误报样本、保持版本稳定。
3. **GitHub 托管本身不改变**上面的判断，也不影响证书签名。

### 已内置的签名能力

`src-tauri/tauri.conf.json` 的 `bundle.windows.signCommand` 调用仓库内的签名脚本
`src-tauri/sign-windows.ps1`（路径相对 tauri.conf.json，跨机器可用）：

- 当环境变量 `WINDOWS_CERT_BASE64` 存在时：脚本把 base64 的 `.pfx` 解码到临时文件，用 `signtool`
   以 SHA-256 + RFC3161 时间戳签名，然后销毁临时 pfx。
- 当**未配置**时：打印「跳过代码签名」并 `exit 0`，安装包照常构建（只是不签名）。

> 注意：这里用的是「脚本文件 + 简单命令行」，**不要**把一段内联 PowerShell 直接塞进 `signCommand`。
> Tauri 在打包 NSIS 时会把签名命令原样写进 `!uninstfinalize '<命令>'`，内联命令里的单引号会提前截断
> NSIS 的引号，导致 `!uninstfinalize expects 1-3 parameters` 构建失败。脚本文件的方式没有这个问题。
> 同时 `sign-windows.ps1` 保持**纯 ASCII**（PowerShell 5.1 在中文代码页下读取无 BOM 的 UTF-8 会乱码并解析失败）。

### 如何启用（获取证书后）

1. 购买 OV 或 EV 代码签名证书（DigiCert / Sectigo / SSL.com 等），导出为带密码的 `.pfx`。
2. 把 `.pfx` 转成 base64：
   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("path\to\cert.pfx")) | Set-Clipboard
   ```
3. 在仓库 **Settings → Secrets and variables → Actions** 新增：
   - `WINDOWS_CERT_BASE64`：上面复制的 base64
   - `WINDOWS_CERT_PASSWORD`：pfx 密码
4. 之后推送 `v*` tag 触发的 release 里，`Build and publish` 步骤会带上这两个变量，自动签名。
   在本地签名构建：先 `setx WINDOWS_CERT_BASE64 ...` / 设置 `$env:WINDOWS_CERT_PASSWORD`，再 `pnpm tauri build`。

### 验证签名

```powershell
Get-AuthenticodeSignature .\NetTool_0.6.0_x64-setup.exe | Format-List Status, SignerCertificate
# Status 应为 Valid；SignerCertificate 是你的公司证书
```

### 备注

- 若使用 **Azure Trusted Signing / 云签名**：可把 `signCommand` 换成调用其客户端（官方 Tauri 文档有示例），其余流程不变。
- 证书泄露风险：`.pfx` 只放 Secrets，切勿提交到仓库。

