# vscode-close-to-tray: 卸载，恢复默认的关闭行为 / uninstall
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
# 先还原全部 main.js，再删脚本
foreach ($out in $outDirs) {
	$main = Join-Path $out 'main.js'
	$text = [IO.File]::ReadAllText($main, $utf8)
	if ($text.Contains($Marker)) {
		$text = (($text -split "`n") | Where-Object { -not $_.Contains($Marker) }) -join "`n"
		[IO.File]::WriteAllText("$main.tray-tmp", $text, $utf8)
		Move-Item -LiteralPath "$main.tray-tmp" -Destination $main -Force
		Write-Host (T "已移除补丁：$main" "Patch removed: $main")
	}
}
foreach ($out in $outDirs) {
	foreach ($f in 'vscode-tray.cjs', 'main.js.tray-bak', 'main.js.tray-tmp') {
		$p = Join-Path $out $f
		if (Test-Path -LiteralPath $p) { Remove-Item -LiteralPath $p -Force }
	}
}
$tip = Join-Path $env:APPDATA 'Code\.vscode-tray-tip-shown'
if (Test-Path -LiteralPath $tip) { Remove-Item -LiteralPath $tip -Force }
Write-Host (T '完成。重启 VS Code 后恢复默认关闭行为。' 'Done. Restart VS Code to get the default close behaviour back.')
