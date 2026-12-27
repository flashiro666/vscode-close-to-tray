# vscode-close-to-tray: 安装 / install
# 用法 / usage:  .\install.ps1
#                .\install.ps1 -VSCodeRoot 'D:\VS Code'
# 可重复运行。Safe to run again.
param(
	[string]$VSCodeRoot
)
$ErrorActionPreference = 'Stop'

$Marker = '/* vscode-tray */'
$zh = (Get-UICulture).Name -like 'zh*'
function T($cn, $en) { if ($zh) { $cn } else { $en } }

function Find-VSCodeRoot {
	$candidates = @()
	$cmd = Get-Command code -ErrorAction SilentlyContinue | Select-Object -First 1
	if ($cmd -and $cmd.Source -like '*\bin\code.cmd') {
		$candidates += Split-Path (Split-Path $cmd.Source -Parent) -Parent
	}
	$candidates += "$env:LOCALAPPDATA\Programs\Microsoft VS Code", "$env:ProgramFiles\Microsoft VS Code"
	foreach ($p in $candidates) {
		if (Test-Path -LiteralPath (Join-Path $p 'Code.exe')) { return $p }
	}
	throw (T '找不到 VS Code 安装目录，请用 -VSCodeRoot 指定。' 'VS Code not found. Pass its folder with -VSCodeRoot.')
}

if (-not $VSCodeRoot) { $VSCodeRoot = Find-VSCodeRoot }
if (-not (Test-Path -LiteralPath (Join-Path $VSCodeRoot 'Code.exe'))) {
	throw (T "$VSCodeRoot 里没有 Code.exe，不是 VS Code 安装目录。" "No Code.exe in $VSCodeRoot - not a VS Code folder.")
}
Write-Host "VS Code: $VSCodeRoot"

# 新版是 <root>\<commit>\resources\app，旧版是 <root>\resources\app。只认以 commit 命名的目录，不碰其他软件
$outDirs = @(Get-ChildItem -LiteralPath $VSCodeRoot -Directory | Where-Object { $_.Name -match '^[0-9a-f]{10,40}$' } | ForEach-Object { Join-Path $_.FullName 'resources\app\out' })
$outDirs += Join-Path $VSCodeRoot 'resources\app\out'
$outDirs = @($outDirs | Where-Object { Test-Path -LiteralPath (Join-Path $_ 'main.js') })
if (-not $outDirs) { throw (T "在 $VSCodeRoot 下没有找到 resources\app\out\main.js" "resources\app\out\main.js not found under $VSCodeRoot") }

$utf8 = New-Object System.Text.UTF8Encoding($false)
$Src = Join-Path $PSScriptRoot 'vscode-tray.cjs'
# 找不到脚本时跳过，不影响 VS Code 启动。须与 vscode-tray.cjs 里的 LOADER 保持一致
$Loader = 'import{createRequire as __vscodeTrayRequire}from"node:module";try{__vscodeTrayRequire(import.meta.url)("./vscode-tray.cjs")}catch{} /* vscode-tray */'

$done = 0
foreach ($out in $outDirs) {
	$main = Join-Path $out 'main.js'
	$pkg = [IO.File]::ReadAllText((Join-Path (Split-Path $out -Parent) 'package.json'), $utf8) | ConvertFrom-Json
	if ($pkg.type -ne 'module') {
		Write-Warning (T "跳过 $out：VS Code 版本太旧，请先更新。" "Skipped ${out}: this VS Code version is too old, please update it first.")
		continue
	}
	$done++
	Copy-Item -LiteralPath $Src -Destination (Join-Path $out 'vscode-tray.cjs') -Force
	$old = [IO.File]::ReadAllText($main, $utf8)
	$body = (($old -split "`n") | Where-Object { -not $_.Contains($Marker) }) -join "`n"
	$new = "$Loader`n$body"
	if ($new -ceq $old) {
		Write-Host (T "已安装，已更新脚本：$out" "Already installed, script updated: $out")
		continue
	}
	# 先写临时文件再替换，中途失败也不会留下半个 main.js
	[IO.File]::WriteAllText("$main.tray-tmp", $new, $utf8)
	Move-Item -LiteralPath "$main.tray-tmp" -Destination $main -Force
	Write-Host (T "已打补丁：$main" "Patched: $main")
}

if (-not $done) { throw (T '没有可安装的 VS Code 版本。' 'No supported VS Code version was found.') }

Write-Host ''
Write-Host (T '完成。完全退出 VS Code（文件 > 退出）后重新打开即可生效。' 'Done. Quit VS Code completely (File > Exit) and open it again.')
