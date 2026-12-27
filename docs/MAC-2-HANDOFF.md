# 番茄农场 Mac.2 本机适配交接

给这台 Mac 上的 Codex

请先确认机主希望测试的项目。优先使用现有安装包，保留用户记录，不要直接修改已签名的 App 或使用其他人的设置。每次验证只用机主同意的资料。不要向公开仓库提交个人路径、任务、截图或连接信息。

## 先验证不登录的体验

1. 在「关于本机」核对 Apple 芯片和 macOS 12 以上版本。在 [发布页](https://github.com/Luoddu/pomatez-focus/releases/tag/v0.1.0-mac.2) 下载 arm64 DMG，按同页 SHA256SUMS.txt 校验，再拖入「应用程序」。已有旧版本先保存专注并退出。该包采用 ad-hoc 签名，未经 Apple 公证。遵循 [Apple 的打开应用说明](https://support.apple.com/zh-cn/102445)。遇到恶意软件或损坏提示请停止，保留错误原文，不关闭系统安全保护。
2. 打开 Pomatez Focus，在「设置」核对 Mac.2。无需飞书。四象限添加两颗番茄，开始、暂停、继续、结束、保存，然后用 Command+Q 退出再打开，确认任务和记录都在。检查 Command+V、菜单栏恢复窗口、通知和提示音。测试记录请使用独立临时档案。
3. 试用农场、统计、饭后自评和身体趋势。科学专注统计只展示本机已有的 B 站和小红书记录。没有记录时不应显示虚构的使用时长。
4. 如果需要网站用时，先只读核对本机的 ActivityWatch 和浏览器采集源，检查时间、前台与离开状态、跨日去重。先向机主说明采集范围并征得同意再安装或启用。Windows Edge 注册表、游戏拦截和系统启动项不适合照搬到 Mac。没有飞书时不配置账号，连接前请让机主确认是否希望把已有记录同步到自己的表格。

## 需要改代码时

从 [固定源码](https://github.com/Luoddu/pomatez-focus/tree/v0.1.0-mac.2) 新建本地分支，先读 AGENTS.md 和 docs/MAC-PERSONAL.md。使用独立测试档案，参考 .github/workflows/mac-personal.yml 的原生构建和回归流程。Mac 界面编译依赖 REACT_APP_MAC_VERSION，开发构建请设置为 0.1.0-mac.2。不要覆盖已发布的版本和标签。

本机任务在 app/renderer/src/focus/macLocalTasks.ts，桌面用例为 tests/mac-local-desktop.cjs。科学专注入口在 components/LocalUsageTrend.tsx，按日拆分在 dailyUsage.js，采集端在 app/electron/src/focus/activitywatch.ts。反馈时列明 macOS 版本、芯片、复现步骤、通过项及未通过项，隐去个人数据。

如需自行制作新安装包，scripts/package-mac-personal.cjs 会拒绝已发布的 mac.2 标签。请在独立工作树中使用尚未占用的 Mac 测试版本，保留原包，不改 Windows 版本。不要自行推送、发布或连接他人的飞书表格。
