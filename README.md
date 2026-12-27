# vscode-close-to-tray

[English](#english) | [简体中文](#简体中文)

## English

Make the close button (×) of Visual Studio Code on Windows hide the window to the system tray instead of quitting. Terminals, dev servers and other tasks keep running.

> **Unofficial.** Not affiliated with or endorsed by Microsoft. It modifies a file inside your VS Code installation, because extensions cannot intercept the window's close event. Use at your own risk.

### Features

- × and Alt+F4 hide the window to the tray; click the tray icon to bring it back
- Right-click the tray icon to show VS Code or quit
- File > Exit and the tray's Quit item still quit; unsaved files are handled as usual
- Copies itself into the new version folder when VS Code updates
- No background process and no dependencies

### Install

[**Download the latest release**](https://github.com/flashiro666/vscode-close-to-tray/releases/latest) (the `vscode-close-to-tray-*.zip` file) and extract it. Then run in PowerShell from the extracted folder:

```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

If VS Code is not found automatically, add `-VSCodeRoot 'D:\Path\To\VS Code'` (the folder that contains `Code.exe`). If it is installed under `Program Files`, use an administrator PowerShell.

Then quit VS Code completely (File > Exit) and open it again.

Recommended setting, so that launching VS Code again restores the hidden window instead of opening a new one:

```json
"window.openWithoutArgumentsInNewWindow": "off"
```

### Uninstall

```powershell
powershell -ExecutionPolicy Bypass -File .\uninstall.ps1
```

### How it works

`install.ps1` copies `vscode-tray.cjs` next to VS Code's `resources\app\out\main.js` and adds one line at the top of `main.js` that loads it (and is skipped if the script is missing). The script then runs in the main process, cancels the `close` event of workbench windows and hides them. `uninstall.ps1` removes both.

### Limitations

- Windows only. Tested with VS Code 1.151.1 on Windows 11.
- If an update lands without the patch, run `install.ps1` again. This is always needed when VS Code is installed under `Program Files`, where it cannot write to its own folder.
- The "Close Window" command hides the window too, so a single window cannot be closed on its own; it stays loaded until you quit. To switch projects, open the other folder in the same window.
- `code --wait` (for example as the Git editor): close the tab, not the window. Hiding the window keeps the waiting command running.
- Extension Development Host windows are also hidden when a debug session stops. Extension authors may want to quit from the tray now and then.
- With several windows open, clicking the tray icon restores all hidden ones.

## 简体中文

让 Windows 上的 VS Code 点关闭（×）时缩到系统托盘，而不是退出。终端、开发服务器等任务会继续运行。

> **非官方项目**，与微软无关。扩展无法拦截窗口关闭事件，所以本项目会修改 VS Code 安装目录里的一个文件，风险自负。

### 功能

- 点 × 或按 Alt+F4 会隐藏到托盘，单击托盘图标恢复
- 右键托盘图标可以显示 VS Code 或退出
- “文件 > 退出”和托盘里的“退出”照常退出，未保存的文件按 VS Code 原来的方式处理
- VS Code 更新时，会自动把自己复制到新版本目录
- 没有常驻进程，没有依赖

### 安装

[**下载最新版本**](https://github.com/flashiro666/vscode-close-to-tray/releases/latest)（`vscode-close-to-tray-*.zip`）并解压，然后在解压出来的文件夹里用 PowerShell 运行：

```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

如果没有自动找到 VS Code，加上 `-VSCodeRoot 'D:\你的\VS Code'`（`Code.exe` 所在的文件夹）。如果装在 `Program Files` 下，请用管理员身份运行 PowerShell。

然后完全退出 VS Code（文件 > 退出），再重新打开。

建议加上这条设置，这样再次启动 VS Code 会恢复藏起来的窗口，而不是新开一个：

```json
"window.openWithoutArgumentsInNewWindow": "off"
```

### 卸载

```powershell
powershell -ExecutionPolicy Bypass -File .\uninstall.ps1
```

### 原理

`install.ps1` 把 `vscode-tray.cjs` 复制到 VS Code 的 `resources\app\out\main.js` 旁边，并在 `main.js` 顶部加一行来加载它（脚本不存在时会跳过）。脚本在主进程里运行，拦下工作台窗口的 `close` 事件并改为隐藏。`uninstall.ps1` 会把两处改动都去掉。

### 已知限制

- 仅支持 Windows。在 Windows 11 和 VS Code 1.151.1 上测试过。
- 如果更新后又变回直接退出，重新运行一次 `install.ps1`。装在 `Program Files` 下时每次更新后都要重新运行，因为 VS Code 没有权限写自己的目录。
- “关闭窗口”命令也会变成隐藏，所以没法单独关掉某一个窗口，它会一直占着内存直到退出。想换项目，请在同一个窗口里打开另一个文件夹。
- 使用 `code --wait`（例如当作 Git 编辑器）时，请关闭标签页而不是窗口，否则等待的命令不会结束。
- 停止调试扩展时，扩展开发宿主窗口也会被隐藏。扩展作者可以不时从托盘退出一次。
- 开了多个窗口时，单击托盘图标会恢复所有藏起来的窗口。

## License

[MIT](LICENSE)
