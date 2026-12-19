<#
.SYNOPSIS
  Draws the app icons used when Castle Vision is installed (PWA), into public/icons/.

.DESCRIPTION
  Renders public/favicon.svg, the one source of the logo, so the tab icon, the top bar and the
  installed app always match. The SVG is read rather than copied: its background rect gives the
  colour and corner radius, and every <path> inside the <g> is drawn with the group's fill.
  "any" icons keep the rounded square; the maskable and Apple icons fill the whole square and
  shrink the rook into the central safe zone, because the launcher crops them to its own shape.
  Uses only what ships with Windows (WPF), so nothing is installed.

.EXAMPLE
  powershell -NoProfile -File scripts/build-app-icons.ps1
#>
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationCore, PresentationFramework, WindowsBase

$root = Join-Path $PSScriptRoot '..'
$outputDir = Join-Path $root 'public\icons'
New-Item -ItemType Directory -Force -Path $outputDir | Out-Null

[xml]$svg = Get-Content -Raw -Path (Join-Path $root 'public\favicon.svg')
$viewBoxSize = [double]($svg.svg.viewBox -split '\s+')[2]
$converter = [System.Windows.Media.BrushConverter]::new()
$background = $converter.ConvertFromString($svg.svg.rect.fill)
$cornerRadius = [double]$svg.svg.rect.rx
$foreground = $converter.ConvertFromString($svg.svg.g.fill)

# WPF's path markup is SVG's path syntax plus a fill-rule prefix: F0 is even-odd, F1 non-zero.
$shapes = foreach ($path in $svg.svg.g.path) {
  $rule = if ($path.'fill-rule' -eq 'evenodd') { 'F0' } else { 'F1' }
  [System.Windows.Media.Geometry]::Parse("$rule $($path.d)")
}

# The launcher keeps a circle of 80% of the icon; the rook's corners must stay inside it.
$safeZoneScale = 0.82

function Write-Icon([string]$name, [int]$size, [bool]$fullBleed) {
  $visual = New-Object System.Windows.Media.DrawingVisual
  $context = $visual.RenderOpen()
  $rect = New-Object System.Windows.Rect(0, 0, $size, $size)
  $scale = $size / $viewBoxSize
  if ($fullBleed) {
    $context.DrawRectangle($background, $null, $rect)
  } else {
    $radius = $cornerRadius * $scale
    $context.DrawRoundedRectangle($background, $null, $rect, $radius, $radius)
  }
  $markScale = if ($fullBleed) { $scale * $safeZoneScale } else { $scale }
  $offset = ($size - $viewBoxSize * $markScale) / 2
  $context.PushTransform((New-Object System.Windows.Media.TranslateTransform($offset, $offset)))
  $context.PushTransform((New-Object System.Windows.Media.ScaleTransform($markScale, $markScale)))
  foreach ($shape in $shapes) { $context.DrawGeometry($foreground, $null, $shape) }
  $context.Pop()
  $context.Pop()
  $context.Close()

  $bitmap = New-Object System.Windows.Media.Imaging.RenderTargetBitmap($size, $size, 96, 96, [System.Windows.Media.PixelFormats]::Pbgra32)
  $bitmap.Render($visual)
  $encoder = New-Object System.Windows.Media.Imaging.PngBitmapEncoder
  $encoder.Frames.Add([System.Windows.Media.Imaging.BitmapFrame]::Create($bitmap))
  $path = Join-Path $outputDir $name
  $stream = [System.IO.File]::Create($path)
  try { $encoder.Save($stream) } finally { $stream.Dispose() }
  Write-Host "Wrote $path"
}

Write-Icon 'icon-192.png' 192 $false
Write-Icon 'icon-512.png' 512 $false
Write-Icon 'icon-maskable-512.png' 512 $true
Write-Icon 'apple-touch-icon.png' 180 $true
