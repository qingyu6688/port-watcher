# 构建部署说明

开发者备注：maorongkang@gmail.com

## 本地开发

```bash
npm install
npm run dev
```

## 前端验证

```bash
npm test
npm run build
```

## Tauri 开发模式

```bash
npm run tauri:dev
```

## 打包 Windows exe

```bash
npm run tauri:build
```

构建完成后，主程序输出在：

```text
src-tauri/target/release/port-watcher.exe
```

安装程序输出在：

```text
src-tauri/target/release/bundle/nsis/端口监听工具_1.0.6_x64-setup.exe
```

当前项目默认使用 NSIS 生成安装程序。MSI 需要 WiX 链路，中文路径和本机 WiX 环境更容易出问题，第一版先以 exe 安装程序为交付目标。

## 常见问题

### 找不到 MSVC 链接器

如果构建时报 `link.exe` 或 MSVC 工具链相关错误，需要安装 Visual Studio Build Tools，并勾选“使用 C++ 的桌面开发”。

### 无法结束进程

普通权限无法结束部分系统进程或高权限进程。遇到权限不足时，请右键以管理员身份运行程序。
