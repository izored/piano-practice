#requires -Version 5.1
# SPDX-License-Identifier: GPL-3.0-or-later
# Opens Piano Practice in its own window: starts the local server if it is not answering, then opens
# the page as a Chrome app window (or Edge without Chrome; else the default browser).
# Used by the Start menu shortcut that install-shortcuts.ps1 makes.
param([string]$Root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path, [int]$Port = 8765)
$url = "http://localhost:$Port/"

function Test-Up {
  try { return ((Invoke-WebRequest -Uri "http://127.0.0.1:$Port/api/pieces" -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200) } catch { return $false }
}

if (-not (Test-Up)) {
  $start = Join-Path $PSScriptRoot 'start-server.ps1'
  Start-Process powershell.exe -WindowStyle Hidden -ArgumentList ('-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $start + '" -Port ' + $Port)
  for ($i = 0; $i -lt 60 -and -not (Test-Up); $i++) { Start-Sleep -Milliseconds 250 }
}

$browser = $null
foreach ($exe in 'chrome.exe', 'msedge.exe') {
  foreach ($hive in 'HKCU', 'HKLM') {
    $p = (Get-ItemProperty "${hive}:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\$exe" -ErrorAction SilentlyContinue).'(default)'
    if ($p) { $p = $p.Trim('"') }
    if ($p -and (Test-Path -LiteralPath $p)) { $browser = $p; break }
  }
  if ($browser) { break }
}
if ($browser) { Start-Process -FilePath $browser -ArgumentList "--app=$url" }
else { Start-Process $url }
