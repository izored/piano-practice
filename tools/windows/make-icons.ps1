#requires -Version 5.1
# SPDX-License-Identifier: GPL-3.0-or-later
# Draws the Piano Practice icon (piano keys, right hand blue, left hand amber) and writes:
#   icons\icon-192.png, icons\icon-512.png          app icons (web app manifest)
#   icons\icon-maskable-512.png                     the same with a safe margin (Android / installed apps)
#   icons\piano-practice.ico                        Windows shortcuts (256, 64, 48, 32, 16 px)
# Uses only System.Drawing (built into Windows). Run: powershell -ExecutionPolicy Bypass -File tools\windows\make-icons.ps1
param([string]$Root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path)
Add-Type -AssemblyName System.Drawing
$out = Join-Path $Root 'icons'
New-Item -ItemType Directory -Force $out | Out-Null

function C([string]$hex) { return [System.Drawing.ColorTranslator]::FromHtml($hex) }

function RoundRect([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = 2 * $r
  $p.AddArc($x, $y, $d, $d, 180, 90); $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90); $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $p.CloseFigure()
  return $p
}

# $pad: share of the icon left empty around the artwork (maskable icons need ~10%)
function New-IconPng([int]$s, [double]$pad = 0, [bool]$fullBleed = $false) {
  $bmp = New-Object System.Drawing.Bitmap $s, $s, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.PixelOffsetMode = 'HighQuality'
  $g.Clear([System.Drawing.Color]::Transparent)
  $bg = New-Object System.Drawing.SolidBrush (C '#161920')
  if ($fullBleed) { $g.FillRectangle($bg, 0, 0, $s, $s) }
  else { $g.FillPath($bg, (RoundRect 0 0 $s $s ($s * 0.22))) }

  # keyboard area
  $m = $s * (0.16 + $pad)
  $x0 = $m; $y0 = $s * (0.2 + $pad * 0.9); $w = $s - 2 * $m; $h = $s - $y0 - $m
  $white = New-Object System.Drawing.SolidBrush (C '#ebe8e2')
  $black = New-Object System.Drawing.SolidBrush (C '#0f1115')
  $rh = New-Object System.Drawing.SolidBrush (C '#4ea8ff')
  $lh = New-Object System.Drawing.SolidBrush (C '#ffb547')
  $n = 4
  $gap = [Math]::Max(1, $s * 0.025)
  $kw = ($w - ($n - 1) * $gap) / $n
  for ($i = 0; $i -lt $n; $i++) {
    $brush = $white
    if ($i -eq 0) { $brush = $lh }      # a left-hand key
    if ($i -eq 3) { $brush = $rh }      # a right-hand key
    $g.FillPath($brush, (RoundRect ($x0 + $i * ($kw + $gap)) $y0 $kw $h ([Math]::Max(1, $s * 0.04))))
  }
  # black keys between white keys 1-2 and 2-3 (and 3-4 when large enough)
  $bw = $kw * 0.62; $bh = $h * 0.58
  foreach ($j in 1, 2, 3) {
    if ($j -eq 2 -and $s -lt 32) { continue }   # tiny icons: keep it readable
    $cx = $x0 + $j * ($kw + $gap) - $gap / 2
    $g.FillPath($black, (RoundRect ($cx - $bw / 2) ($y0 - $s * 0.004) $bw $bh ([Math]::Max(1, $s * 0.03))))
  }
  $g.Dispose()
  $ms = New-Object IO.MemoryStream
  $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  return , $ms.ToArray()
}

[IO.File]::WriteAllBytes((Join-Path $out 'icon-192.png'), (New-IconPng 192))
[IO.File]::WriteAllBytes((Join-Path $out 'icon-512.png'), (New-IconPng 512))
[IO.File]::WriteAllBytes((Join-Path $out 'icon-maskable-512.png'), (New-IconPng 512 0.08 $true))

# .ico with PNG frames (Windows Vista and later)
$sizes = 256, 64, 48, 32, 16
$frames = foreach ($sz in $sizes) { , (New-IconPng $sz) }
$ico = New-Object IO.MemoryStream
$bw = New-Object IO.BinaryWriter $ico
$bw.Write([uint16]0); $bw.Write([uint16]1); $bw.Write([uint16]$sizes.Count)
$offset = 6 + 16 * $sizes.Count
for ($i = 0; $i -lt $sizes.Count; $i++) {
  $d = if ($sizes[$i] -ge 256) { 0 } else { $sizes[$i] }
  $bw.Write([byte]$d); $bw.Write([byte]$d); $bw.Write([byte]0); $bw.Write([byte]0)
  $bw.Write([uint16]1); $bw.Write([uint16]32); $bw.Write([uint32]$frames[$i].Length); $bw.Write([uint32]$offset)
  $offset += $frames[$i].Length
}
foreach ($f in $frames) { $bw.Write($f) }
$bw.Flush()
[IO.File]::WriteAllBytes((Join-Path $out 'piano-practice.ico'), $ico.ToArray())
Write-Host "Icons written to $out"
