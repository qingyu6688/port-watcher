# 端口监听工具

开发者备注：maorongkang@gmail.com

端口监听工具是一款面向 Windows 的本机桌面工具，用于查看端口占用、识别进程、关注端口变化、结束进程并导出结果。

## 技术栈

- Tauri
- React
- TypeScript
- Vite
- Ant Design
- Rust

## 开发命令

```bash
npm install
npm run dev
npm test
npm run build
npm run tauri:dev
npm run tauri:build
```

## 构建产物

```text
src-tauri/target/release/port-watcher.exe
src-tauri/target/release/bundle/nsis/端口监听工具_1.0.5_x64-setup.exe
```

## 文档

- [需求分析](docs/requirements.md)
- [架构设计](docs/architecture.md)
- [构建部署说明](docs/deploy.md)
- [更新日志](docs/changelog.md)
- [环境记录](docs/环境记录.md)
