param(
  [Parameter(Mandatory=$true)]
  [ValidatePattern('^\d+\.\d+\.\d+(-[A-Za-z0-9.]+)?$')]
  [string]$Version,
  [switch]$SkipBuild,
  [string]$ExePath = '',
  [string]$OutputDir = ''
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
if (-not $ExePath) { $ExePath = Join-Path $repo 'src\build\Helios.exe' }
if (-not $SkipBuild) {
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $repo 'src\build.ps1')
  if ($LASTEXITCODE -ne 0) { throw 'Release build failed.' }
}
if (-not (Test-Path -LiteralPath $ExePath -PathType Leaf)) { throw "Executable not found: $ExePath" }
$ExePath = (Resolve-Path -LiteralPath $ExePath).Path
if (-not $OutputDir) { $OutputDir = Join-Path $repo 'artifacts' }
if (Test-Path -LiteralPath $OutputDir) { Remove-Item -LiteralPath $OutputDir -Recurse -Force }
New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
$OutputDir = (Resolve-Path -LiteralPath $OutputDir).Path
$stage = Join-Path ([IO.Path]::GetTempPath()) ('helios-release-' + [guid]::NewGuid().ToString('N'))
$winRoot = Join-Path $stage "win\Helios-$Version"
$srcRoot = Join-Path $stage "source\Helios-$Version"
New-Item -ItemType Directory -Force -Path $winRoot,$srcRoot | Out-Null

function New-NormalizedZip([string]$sourceRoot,[string]$zipPath) {
  $fs = [IO.File]::Open($zipPath,[IO.FileMode]::CreateNew)
  $za = New-Object System.IO.Compression.ZipArchive($fs,[System.IO.Compression.ZipArchiveMode]::Create,$false,[Text.Encoding]::UTF8)
  try {
    $base = (Resolve-Path -LiteralPath $sourceRoot).Path.TrimEnd('\','/')
    foreach ($f in Get-ChildItem -LiteralPath $base -Recurse -File -Force) {
      $rel = $f.FullName.Substring($base.Length).TrimStart('\','/').Replace('\','/')
      [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($za,$f.FullName,$rel,[System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
    }
  } finally { $za.Dispose(); $fs.Dispose() }
}

try {
  # Windows package: executable + user-facing docs + all screenshots + WebView2 notices.
  Copy-Item -LiteralPath $ExePath -Destination (Join-Path $winRoot 'Helios.exe')
  Copy-Item -LiteralPath (Join-Path $repo 'Helios.ico') -Destination (Join-Path $winRoot 'Helios.ico')
  foreach ($f in @('README.md','RELEASE_NOTES.md','QA.md','LICENSE','PRIVACY.md','THIRD-PARTY-NOTICES.md')) {
    Copy-Item -LiteralPath (Join-Path $repo $f) -Destination $winRoot
  }
  Copy-Item -LiteralPath (Join-Path $repo 'screenshots') -Destination (Join-Path $winRoot 'screenshots') -Recurse
  New-Item -ItemType Directory -Force -Path (Join-Path $winRoot 'sdk') | Out-Null
  Copy-Item -LiteralPath (Join-Path $repo 'sdk\LICENSE.txt') -Destination (Join-Path $winRoot 'sdk\LICENSE.txt')
  Copy-Item -LiteralPath (Join-Path $repo 'sdk\NOTICE.txt') -Destination (Join-Path $winRoot 'sdk\NOTICE.txt')

  # Source package: same whitelist the release workflow publishes; never include
  # local profiles, browser data, builds, symlinks/shortcuts or artifacts.
  Get-ChildItem -LiteralPath $repo -Force | Where-Object { $_.Name -notin @('dist','artifacts','.git') } | ForEach-Object {
    Copy-Item -LiteralPath $_.FullName -Destination $srcRoot -Recurse -Force
  }
  foreach ($name in @('build','Helios-profile','testprofile','View')) {
    Get-ChildItem -LiteralPath $srcRoot -Recurse -Directory -Force -ErrorAction SilentlyContinue | Where-Object { $_.Name -eq $name } | Sort-Object { $_.FullName.Length } -Descending | ForEach-Object { Remove-Item -LiteralPath $_.FullName -Recurse -Force }
  }
  Get-ChildItem -LiteralPath $srcRoot -Recurse -File -Force -ErrorAction SilentlyContinue |
    Where-Object { $_.Extension -in @('.lnk','.user') } |
    Remove-Item -Force

  $winZip = Join-Path $OutputDir "Helios-$Version-win-x64.zip"
  $srcZip = Join-Path $OutputDir "Helios-$Version-source.zip"
  New-NormalizedZip (Join-Path $stage 'win') $winZip
  New-NormalizedZip (Join-Path $stage 'source') $srcZip
  Copy-Item -LiteralPath $ExePath -Destination (Join-Path $OutputDir 'Helios.exe') -Force
  Copy-Item -LiteralPath (Join-Path $repo 'Helios.ico') -Destination (Join-Path $OutputDir 'Helios.ico') -Force
  $names = @("Helios-$Version-source.zip","Helios-$Version-win-x64.zip",'Helios.exe','Helios.ico')
  $lines = @()
  foreach ($n in $names) {
    $h = (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $OutputDir $n)).Hash.ToUpperInvariant()
    $lines += "$h  $n"
  }
  [IO.File]::WriteAllLines((Join-Path $OutputDir 'SHA256SUMS.txt'),$lines,[Text.UTF8Encoding]::new($false))
  Get-ChildItem -LiteralPath $OutputDir -File | Select-Object Name,Length
} finally {
  if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue }
}
