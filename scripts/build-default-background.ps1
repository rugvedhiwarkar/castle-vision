<#
.SYNOPSIS
  Builds the default background picture, public/backgrounds/default.jpg, from a source image.

.DESCRIPTION
  The source is a 19200 x 10800 PNG (171 MB), far too large to serve: the app shows
  backgrounds at most one image pixel per device pixel, so a 4K-high copy is as sharp as
  any screen up to 4K can display. Windows Imaging Component decodes the PNG directly at
  the target size (no full-size bitmap in memory) and the result is saved as a
  high-quality JPEG. Uses only what ships with Windows (WPF), so nothing is installed.

.EXAMPLE
  powershell -NoProfile -File scripts/build-default-background.ps1 -Source C:\path\to\picture.png
#>
param(
  [Parameter(Mandatory = $true)][string]$Source,
  [int]$Height = 2160,
  [ValidateRange(1, 100)][int]$Quality = 92
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationCore

$output = Join-Path $PSScriptRoot '..\public\backgrounds\default.jpg'
New-Item -ItemType Directory -Force -Path (Split-Path $output) | Out-Null

$bitmap = New-Object System.Windows.Media.Imaging.BitmapImage
$bitmap.BeginInit()
$bitmap.UriSource = New-Object System.Uri((Resolve-Path $Source).Path)
$bitmap.DecodePixelHeight = $Height
$bitmap.CacheOption = [System.Windows.Media.Imaging.BitmapCacheOption]::OnLoad
$bitmap.EndInit()
$bitmap.Freeze()

$encoder = New-Object System.Windows.Media.Imaging.JpegBitmapEncoder
$encoder.QualityLevel = $Quality
$encoder.Frames.Add([System.Windows.Media.Imaging.BitmapFrame]::Create($bitmap))
$stream = [System.IO.File]::Create([System.IO.Path]::GetFullPath($output))
try { $encoder.Save($stream) } finally { $stream.Dispose() }

$size = (Get-Item $output).Length / 1MB
Write-Output ('{0} x {1} -> {2:N1} MB' -f $bitmap.PixelWidth, $bitmap.PixelHeight, $size)
