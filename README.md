# 端口监听工具

开发者备注：maorongkang@gmail.com

端口监听工具是一款面向 Windows 的本机桌面工具，用来查看端口占用、定位对应进程、关注常用端口变化，并在需要时快速结束进程。项目使用 Tauri + React + Ant Design 构建，界面采用蓝白风格，底层通过 Rust 调用 Windows 系统能力。

## 下载

推荐下载最新版安装包：

- [GitHub Releases](https://github.com/qingyu6688/port-watcher/releases)

当前版本：`1.0.6`

本地构建产物路径：

```text
src-tauri/target/release/port-watcher.exe
src-tauri/target/release/bundle/nsis/端口监听工具_1.0.6_x64-setup.exe
```

## 主要功能

- 查看本机 TCP / UDP 端口占用。
- 展示协议、本地地址、远程地址、状态、PID、进程名和进程路径。
- 支持按端口、PID、进程名、协议和状态搜索。
- 查看进程详情，包括路径、命令行和启动时间。
- 支持结束普通进程，危险操作会二次确认。
- 支持关注常用端口，端口占用变化时页面内提醒。
- 支持自动刷新和手动刷新。
- 支持导出当前端口列表为 JSON 或 CSV。
- 对系统保护进程、权限不足、进程已退出等场景给出明确说明。

## 界面风格

应用采用蓝白工具台风格：

- 左侧导航用于切换端口监控、关注端口和设置。
- 主区域以表格为核心，适合快速筛选和排查。
- 状态标签、统计面板和图表统一使用蓝色高亮。

本地预览截图保存在：

```text
artifacts/port-watcher-blue-white-theme.png
```

截图目录不会提交到 Git 仓库。

## 使用说明

1. 打开安装包 `端口监听工具_1.0.6_x64-setup.exe`。
2. 安装完成后启动应用。
3. 在端口监控页搜索端口号或进程名，例如 `3306`、`8080`、`mysql`、`node`。
4. 点击表格行查看进程详情。
5. 如需释放端口，点击结束进程并确认。

部分系统进程、高权限进程无法在普通权限下读取完整路径或结束。遇到这类情况，请右键以管理员身份运行。

## 技术栈

| 层级 | 技术 |
| --- | --- |
| 桌面容器 | Tauri |
| 前端 | React + TypeScript + Vite |
| UI | Ant Design |
| 图标 | lucide-react |
| 图表 | ECharts |
| 系统能力 | Rust |
| 测试 | Vitest + Rust 单元测试 |

## 本地开发

环境要求：

- Node.js
- npm
- Rust
- Windows 10 或更高版本
- Visual Studio Build Tools C++ 桌面开发组件

安装依赖：

```bash
npm install
```

启动前端预览：

```bash
npm run dev
```

启动 Tauri 开发模式：

```bash
npm run tauri:dev
```

运行测试：

```bash
npm test
cargo test --manifest-path src-tauri/Cargo.toml
```

构建前端：

```bash
npm run build
```

打包 Windows 安装程序：

```bash
npm run tauri:build
```

## 项目结构

```text
src/
  api/          # Tauri 命令调用封装
  components/   # 可复用 UI 组件
  types/        # TypeScript 类型定义
  utils/        # 前端工具函数
src-tauri/
  src/
    main.rs     # Tauri 入口
    ports.rs    # 端口扫描、进程查询、结束进程
    settings.rs # 本地设置读写
  icons/        # 应用图标
tests/          # 前端单元测试
docs/           # 项目文档
```

## 进程路径读取策略

进程路径读取按以下顺序尝试：

1. Windows API：`QueryFullProcessImageNameW`
2. CIM：`Win32_Process.ExecutablePath`
3. PowerShell：`Get-Process.Path`
4. PowerShell：`MainModule.FileName`

如果仍无法读取，通常是以下原因：

- 系统核心进程没有普通可执行文件路径。
- 进程受 Windows 权限保护。
- 进程已退出。
- 当前应用不是管理员权限。

## 文档

- [需求分析](docs/requirements.md)
- [架构设计](docs/architecture.md)
- [构建部署说明](docs/deploy.md)
- [更新日志](docs/changelog.md)
- [环境记录](docs/环境记录.md)

## 常见问题

### 为什么仍有少量进程路径显示权限不足？

Windows 会保护部分系统进程和服务进程。普通权限下无法读取它们的完整路径，这是系统限制。以管理员身份运行可以读取更多进程，但仍不保证所有系统进程都开放。

### 为什么不把安装包提交到仓库？

安装包属于构建产物，放在 GitHub Releases 中更合适。源码仓库只保留代码、配置、文档和必要资源。

### 为什么前端浏览器预览不是实时系统数据？

普通浏览器环境不能调用 Tauri 的系统命令。真实端口扫描、进程查询和结束进程功能需要运行桌面 exe。
