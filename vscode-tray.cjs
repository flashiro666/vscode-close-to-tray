// vscode-close-to-tray —— 点击关闭时把 VS Code 主窗口隐藏到系统托盘
// Hide the VS Code window to the system tray when it is closed. MIT License.
// 由 install.ps1 复制到 <VS Code>\<版本>\resources\app\out\ 并在 out\main.js 顶部 import。
// 任何异常都被吞掉，保证不会影响 VS Code 正常启动。
'use strict';
try {
	const fs = require('fs');
	const path = require('path');
	const { app, BrowserWindow, Tray, Menu, nativeImage } = require('electron');

	// 只拦截工作台主窗口；浮动编辑器等辅助窗口、进程管理器等照常关闭
	const MAIN_PAGE = /\/(workbench|sessions)\.html(?:[?#]|$)/;

	let quitting = false; // 真正退出（菜单退出 / 托盘退出 / 注销关机）时放行
	let tray = null;
	const hidden = new Set(); // 被我们藏起来的窗口

	const closing = new WeakSet(); // close 已交给 VS Code 处理、正在走关闭流程的窗口
	let sessionEndAt = -Infinity; // 最近一次收到注销/关机询问的时间
	const SESSION_END_MS = 60 * 1000; // 注销可能被取消，过了这段时间就恢复拦截

	app.on('before-quit', () => {
		quitting = true;
		// 先把窗口显示出来，未保存文件的确认框才看得见
		try { [...hidden].filter(alive).forEach(reveal); } catch { /* ignore */ }
	});

	// 界面文字：中文系统显示中文，其余显示英文
	const zh = () => { try { return /^zh/i.test(app.getLocale()); } catch { return false; } };
	const t = (cn, en) => (zh() ? cn : en);

	const alive = (w) => w && !w.isDestroyed();

	function isMainWindow(win) {
		try { return MAIN_PAGE.test(win.webContents.getURL()); } catch { return false; }
	}

	function reveal(win) {
		if (!alive(win)) return;
		hidden.delete(win);
		if (!win.isVisible()) win.show();
		if (win.isMinimized()) win.restore();
	}

	function showAll() {
		const list = [...hidden].filter(alive);
		if (list.length) {
			list.forEach(reveal);
			list[list.length - 1].focus();
			return;
		}
		// 没有藏起来的窗口：把最近的主窗口拉到前台
		const win = BrowserWindow.getFocusedWindow()
			|| BrowserWindow.getAllWindows().filter(alive).find(isMainWindow);
		if (win) { reveal(win); win.focus(); }
	}

	function quitApp() {
		app.quit(); // 会触发 before-quit
	}

	function firstHideTip() {
		try {
			const marker = path.join(app.getPath('userData'), '.vscode-tray-tip-shown');
			if (fs.existsSync(marker)) return;
			fs.writeFileSync(marker, String(Date.now()));
			tray?.displayBalloon({
				iconType: 'info',
				title: t('VS Code 已最小化到托盘', 'VS Code is still running in the tray'),
				content: t('单击托盘图标恢复窗口，右键可退出。', 'Click the tray icon to restore it, right-click to quit.'),
			});
		} catch { /* ignore */ }
	}

	function hideToTray(win) {
		hidden.add(win);
		win.hide();
		firstHideTip();
	}

	function createTray() {
		if (tray && !tray.isDestroyed()) return;
		let icon = nativeImage.createFromPath(path.join(__dirname, '..', 'resources', 'win32', 'code.ico'));
		if (icon.isEmpty()) icon = nativeImage.createFromPath(process.execPath);
		tray = new Tray(icon);
		tray.setToolTip('Visual Studio Code');
		tray.setContextMenu(Menu.buildFromTemplate([
			{ label: t('显示 VS Code', 'Show VS Code'), click: showAll },
			{ type: 'separator' },
			{ label: t('退出', 'Quit'), click: quitApp },
		]));
		tray.on('click', showAll);
		tray.on('double-click', showAll);
	}

	// 没有托盘图标就不能隐藏窗口，否则用户找不回来
	function trayReady() {
		try { createTray(); return !!tray && !tray.isDestroyed(); } catch (err) {
			console.error('[vscode-tray]', err);
			return false;
		}
	}

	function shouldHide(win) {
		return !quitting && !closing.has(win)
			&& Date.now() - sessionEndAt > SESSION_END_MS
			&& isMainWindow(win) && trayReady();
	}

	function patchWindow(win) {
		// Electron 从原生层派发事件时会调用实例上的 emit，所以在这里改写即可
		// 抢在 VS Code 自己的 close 监听器（它会走 unload → 真正关闭）之前拦下。
		const origEmit = win.emit;
		win.emit = function (name, ...args) {
			if (name === 'query-session-end') sessionEndAt = Date.now();
			if (name === 'session-end') quitting = true;
			if (name === 'close') {
				const ev = args[0];
				if (ev && typeof ev.preventDefault === 'function' && shouldHide(win)) {
					ev.preventDefault();
					hideToTray(win);
					return true;
				}
				closing.add(win);
			}
			return origEmit.call(this, name, ...args);
		};

		// 再次启动 VS Code / 从终端 `code xxx` 时，VS Code 会对最近窗口调用 focus()，
		// 窗口若被藏在托盘里，这里顺手把它显示出来。
		const origFocus = win.focus;
		win.focus = function (...a) {
			if (hidden.has(win)) reveal(win);
			return origFocus.apply(this, a);
		};

		// 用户在“未保存”等确认框里点了取消时，渲染进程会发 vscode:cancel<N>，
		// 退出已作废，之后点关闭应当继续隐藏到托盘。
		win.webContents.on('ipc-message', (_e, channel) => {
			if (!/^vscode:cancel\d+$/.test(channel)) return;
			quitting = false;
			closing.delete(win);
		});

		// 等工作台窗口真正出现再建图标：`code xxx` 的临时进程不会闪一下图标
		win.webContents.on('dom-ready', () => { if (isMainWindow(win)) trayReady(); });

		win.on('show', () => hidden.delete(win));
		win.once('closed', () => hidden.delete(win));
	}

	// VS Code 更新会装到 <root>\<新commit>\ 目录，补丁随之丢失。
	// 这里定期 + 退出前扫描同级版本目录，把自己复制过去并给 main.js 打上 import。
	// 只处理本次运行的 Code.exe 旁边、以 commit 命名的目录；旧版布局（<root>\resources\app）
	// 没有版本目录，直接跳过，以免碰到同级的 Cursor、VSCodium 等其他软件。
	const MARKER = '/* vscode-tray */';
	// 找不到脚本（例如被杀毒软件删除）时跳过，不影响 VS Code 启动。须与 install.ps1 保持一致
	const LOADER = 'import{createRequire as __vscodeTrayRequire}from"node:module";'
		+ `try{__vscodeTrayRequire(import.meta.url)("./vscode-tray.cjs")}catch{} ${MARKER}`;
	const VERSION_DIR = /^[0-9a-f]{10,40}$/;
	const SETTLE_MS = 15 * 1000; // 刚写入的 main.js 可能还没解压完，先不动
	const samePath = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();

	function patchVersionDir(out) {
		const main = path.join(out, 'main.js');
		if (!fs.existsSync(main)) return;
		const text = fs.readFileSync(main, 'utf8');
		if (text.includes(MARKER)) return;
		// LOADER 是 ES module 语法，main.js 若不是 ES module 就不要动
		const pkg = JSON.parse(fs.readFileSync(path.join(out, '..', 'package.json'), 'utf8'));
		if (pkg.type !== 'module') return;
		const st = fs.statSync(main);
		if (Date.now() - Math.max(st.ctimeMs, st.birthtimeMs) < SETTLE_MS) return;
		fs.copyFileSync(__filename, path.join(out, 'vscode-tray.cjs'));
		// 先写临时文件再改名，中途断电也不会留下半个 main.js
		const tmp = `${main}.tray-tmp`;
		fs.writeFileSync(tmp, `${LOADER}\n${text}`, 'utf8');
		fs.renameSync(tmp, main);
	}

	function propagate() {
		try {
			const versionDir = path.resolve(__dirname, '..', '..', '..');
			const root = path.dirname(versionDir);
			if (!VERSION_DIR.test(path.basename(versionDir))) return;
			if (!samePath(root, path.dirname(process.execPath))) return;
			for (const d of fs.readdirSync(root, { withFileTypes: true })) {
				if (!d.isDirectory() || !VERSION_DIR.test(d.name)) continue;
				const out = path.join(root, d.name, 'resources', 'app', 'out');
				if (samePath(out, __dirname)) continue;
				try { patchVersionDir(out); } catch { /* 单个目录失败不影响其他目录 */ }
			}
		} catch { /* ignore */ }
	}
	app.on('will-quit', propagate);
	setInterval(propagate, 10 * 60 * 1000).unref?.();

	app.on('browser-window-created', (_e, win) => {
		try { patchWindow(win); } catch (err) { console.error('[vscode-tray]', err); }
	});
} catch (err) {
	console.error('[vscode-tray] init failed', err);
}
