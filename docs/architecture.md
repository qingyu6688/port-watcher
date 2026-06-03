# 架构设计

开发者备注：maorongkang@gmail.com

## 技术选型

| 层级 | 技术 |
| --- | --- |
| 桌面容器 | Tauri |
| 前端 | React + TypeScript + Vite |
| UI | Ant Design |
| 图标 | lucide-react |
| 图表 | ECharts |
| 状态管理 | React 状态与本地服务封装 |
| 系统能力 | Rust + Windows 命令兜底 |
| 配置存储 | 本地 JSON |

## 选型理由

Tauri 负责生成 Windows 桌面程序和 exe 安装包，前端使用 React 与 Ant Design 保证界面质量和开发效率。端口扫描、进程查询、结束进程等系统能力放在 Rust 侧实现，前端只调用明确的命令接口。

Ant Design 适合表格密集、表单密集、状态明确的工具软件。端口监听工具主要是数据查询和进程操作，使用 Ant Design 可以保持界面专业、清晰、稳定。

## 目录结构

```text
src/
  api/          # Tauri 命令调用封装
  assets/       # 静态资源
  components/   # 可复用 UI 组件
  pages/        # 页面组件
  stores/       # 状态管理
  types/        # TypeScript 类型
  utils/        # 工具函数
src-tauri/
  src/
    main.rs     # Tauri 入口
    commands.rs # 前端可调用命令
    ports.rs    # 端口扫描与进程查询
tests/          # 测试文件
docs/           # 项目文档
```

## 数据流

```mermaid
flowchart LR
  A["React 页面"] --> B["src/api 封装"]
  B --> C["Tauri invoke"]
  C --> D["Rust 命令"]
  D --> E["Windows netstat / PowerShell"]
  D --> F["进程查询"]
  E --> G["端口列表"]
  F --> G
  G --> A
```

## 关键接口

| 命令 | 说明 |
| --- | --- |
| `scan_ports` | 扫描当前端口列表 |
| `get_process_detail` | 查询进程详情 |
| `kill_process` | 结束指定 PID 进程 |
| `read_settings` | 读取本地设置 |
| `save_settings` | 保存本地设置 |

## 安全约定

- 结束进程前必须二次确认。
- 系统进程和权限不足场景必须返回友好错误。
- 不在代码中硬编码密码、Token 或数据库连接。
- 只读取本机端口和进程信息，不做远程扫描。
