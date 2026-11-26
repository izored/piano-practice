#requires -Version 5.1
# SPDX-License-Identifier: GPL-3.0-or-later
# Optional: use Piano Practice like a Windows app.
#   Start Menu\Piano Practice.lnk          opens it in its own window (found by Start11 and Windows search)
#   Desktop\Piano Practice.lnk             the same, on the desktop (skip with -NoDesktop)
#   Startup\Piano Practice Server.lnk      starts the local server, hidden, when you sign in (skip with -NoStartup)
#   with -OpenAtSignIn                     opens the window at sign-in too
# The shortcuts run PowerShell without a window through "conhost --headless" (Windows 10 2004+ and 11).
# Re-running refreshes the shortcuts. -Remove deletes them all. -NoOpen: don't open the app at the end.
#   npm run shortcuts                      (or: powershell -ExecutionPolicy Bypass -File tools\windows\install-shortcuts.ps1)
#   npm run shortcuts -- -NoStartup
#   npm run shortcuts -- -Remove
#   -Into <folder>                         put all shortcuts in that folder instead (to try it out)
param([switch]$Remove, [switch]$NoStartup, [switch]$NoDesktop, [switch]$OpenAtSignIn, [switch]$NoOpen, [string]$Into,
      [string]$Root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path)

$programs = [Environment]::GetFolderPath('Programs')
$desktop = [Environment]::GetFolderPath('Desktop')
$startup = [Environment]::GetFolderPath('Startup')
if ($Into) { New-Item -ItemType Directory -Force $Into | Out-Null; $programs = $desktop = $startup = $Into }
$links = @{
  Menu    = Join-Path $programs 'Piano Practice.lnk'
  Desktop = Join-Path $desktop $(if ($Into) { 'Piano Practice (desktop).lnk' } else { 'Piano Practice.lnk' })
  Server  = Join-Path $startup 'Piano Practice Server.lnk'
  Open    = Join-Path $startup $(if ($Into) { 'Piano Practice (sign-in).lnk' } else { 'Piano Practice.lnk' })
}

if ($Remove) {
  foreach ($l in $links.Values) {
    if (Test-Path -LiteralPath $l) { Remove-Item -LiteralPath $l -Force; Write-Host "Removed $l" }
  }
  Write-Host 'Piano Practice shortcuts removed. The app itself is untouched.'
  exit 0
}

# Files downloaded from the internet are tagged by Windows; untag the app's own scripts once.
Get-ChildItem -LiteralPath (Join-Path $Root 'tools\windows') -File -ErrorAction SilentlyContinue | Unblock-File -ErrorAction SilentlyContinue

$icon = Join-Path $Root 'icons\piano-practice.ico'
if (-not (Test-Path -LiteralPath $icon)) { & (Join-Path $PSScriptRoot 'make-icons.ps1') -Root $Root }

function New-HiddenShortcut([string]$Path, [string]$Script, [string]$Description) {
  $ps = Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
  $conhost = Join-Path $env:WINDIR 'System32\conhost.exe'
  $file = Join-Path $PSScriptRoot $Script
  $wsh = New-Object -ComObject WScript.Shell
  $sc = $wsh.CreateShortcut($Path)
  if ([Environment]::OSVersion.Version.Build -ge 19041 -and (Test-Path $conhost)) {
    $sc.TargetPath = $conhost
    $sc.Arguments = '--headless "' + $ps + '" -NoProfile -ExecutionPolicy Bypass -File "' + $file + '"'
  } else {
    # older Windows: a console window flashes briefly
    $sc.TargetPath = $ps
    $sc.Arguments = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $file + '"'
  }
  $sc.WorkingDirectory = $Root
  if (Test-Path -LiteralPath $icon) { $sc.IconLocation = "$icon,0" }
  $sc.Description = $Description
  $sc.Save()
  Write-Host "Created $Path"
}

New-HiddenShortcut $links.Menu 'open-app.ps1' 'Piano Practice: learn a piece on your digital piano'
if (-not $NoDesktop) { New-HiddenShortcut $links.Desktop 'open-app.ps1' 'Piano Practice: learn a piece on your digital piano' }
elseif (Test-Path -LiteralPath $links.Desktop) { Remove-Item -LiteralPath $links.Desktop -Force }
if (-not $NoStartup) { New-HiddenShortcut $links.Server 'start-server.ps1' 'Starts the Piano Practice server (http://localhost:8765) when you sign in' }
elseif (Test-Path -LiteralPath $links.Server) { Remove-Item -LiteralPath $links.Server -Force; Write-Host 'Not starting at sign-in.' }
if ($OpenAtSignIn) { New-HiddenShortcut $links.Open 'open-app.ps1' 'Opens Piano Practice when you sign in' }
elseif (Test-Path -LiteralPath $links.Open) { Remove-Item -LiteralPath $links.Open -Force }

if (-not $NoOpen) {
  Start-Process powershell.exe -WindowStyle Hidden -ArgumentList ('-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + (Join-Path $PSScriptRoot 'open-app.ps1') + '"')
  Write-Host 'Opening Piano Practice...'
}
Write-Host 'Done. To undo: npm run shortcuts -- -Remove'
