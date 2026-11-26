#requires -Version 5.1
# SPDX-License-Identifier: GPL-3.0-or-later
# Starts the Piano Practice server (node server.js) and keeps it running. Safe to run twice: if the
# server already answers, it does nothing. Used by the Startup shortcut (no window, see
# install-shortcuts.ps1). Messages go to %LOCALAPPDATA%\PianoPractice\server.log.
param([string]$Root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path, [int]$Port = 8765)

try {
  if ((Invoke-WebRequest -Uri "http://127.0.0.1:$Port/api/pieces" -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200) { exit 0 }
} catch { }

$node = (Get-Command node.exe -ErrorAction SilentlyContinue).Source
if (-not $node) {
  foreach ($p in "$env:ProgramFiles\nodejs\node.exe", "${env:ProgramFiles(x86)}\nodejs\node.exe", "$env:LOCALAPPDATA\Programs\nodejs\node.exe") {
    if (Test-Path -LiteralPath $p) { $node = $p; break }
  }
}
$logDir = Join-Path $env:LOCALAPPDATA 'PianoPractice'
New-Item -ItemType Directory -Force $logDir | Out-Null
$log = Join-Path $logDir 'server.log'
if (-not $node) {
  Add-Content -LiteralPath $log -Value "$(Get-Date -Format s)  Node.js was not found. Install it from https://nodejs.org"
  exit 1
}
$env:PORT = "$Port"
Set-Location -LiteralPath $Root
Add-Content -LiteralPath $log -Value "$(Get-Date -Format s)  starting $node server.js in $Root"
& $node (Join-Path $Root 'server.js') 2>&1 | ForEach-Object { "$_" } | Out-File -LiteralPath $log -Append -Encoding utf8
