param([switch]$QA,[switch]$LibraryQA,[switch]$SwitchQA,[switch]$MotionQA,[switch]$BulkQA,[switch]$PlayerQA,[switch]$TourQA)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$build=Join-Path $PSScriptRoot 'build'
New-Item -Path $build -ItemType Directory -Force | Out-Null
$sdk=Join-Path $PSScriptRoot '..\sdk'
if (!(Test-Path -LiteralPath "$sdk\lib\net462\Microsoft.Web.WebView2.Core.dll")) {
    Invoke-WebRequest -UseBasicParsing -Uri 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.3351.48/microsoft.web.webview2.1.0.3351.48.nupkg' -OutFile "$build\webview.zip"
    Expand-Archive -LiteralPath "$build\webview.zip" -DestinationPath $sdk -Force
}
$lib="$sdk\lib\net462"
$native="$sdk\runtimes\win-x64\native\WebView2Loader.dll"
$css=(Get-Content style.css -Raw -Encoding utf8)+[Environment]::NewLine+(Get-Content stage.css -Raw -Encoding utf8)
$css+=[Environment]::NewLine+(Get-Content lab.css -Raw -Encoding utf8)
$css+=[Environment]::NewLine+(Get-Content archive.css -Raw -Encoding utf8)
$css+=[Environment]::NewLine+(Get-Content flow.css -Raw -Encoding utf8)
$css+=[Environment]::NewLine+(Get-Content library.css -Raw -Encoding utf8)
$css+=[Environment]::NewLine+(Get-Content release.css -Raw -Encoding utf8)
$css+=[Environment]::NewLine+(Get-Content collection.css -Raw -Encoding utf8)
$css+=[Environment]::NewLine+(Get-Content player.css -Raw -Encoding utf8)
$css+=[Environment]::NewLine+(Get-Content tour.css -Raw -Encoding utf8)
$code=(@('engine.js','mix.js','plots.js','space.js','render.js','atmosphere.js','imaging.js','ui.js','panels.js','captions.js','tide.js','terminal.js','motion.js','player.js','library.js','session.js','batch.js','release.js','tour.js') | ForEach-Object {Get-Content $_ -Raw -Encoding utf8}) -join [Environment]::NewLine
$license=(Get-Content "$sdk\LICENSE.txt" -Raw -Encoding utf8)
$notice=Get-Content "$sdk\NOTICE.txt" -Raw -Encoding utf8
$credit=ConvertTo-Json ($license+[Environment]::NewLine+$notice) -Compress
$code="const license="+$credit+";"+[Environment]::NewLine+$code
$html=(Get-Content index.html -Raw -Encoding utf8)
$exe="$build\Helios.exe"
$defArgs=@('/define:RELEASE')
if ($MotionQA -or $BulkQA -or $PlayerQA) {
  $defArgs=@('/define:QA')
  $suite=if($MotionQA){'Motion'}elseif($PlayerQA){'Player'}else{'Bulk'}
  $exe="$build\QA-$suite.exe"
  $code=(Get-Content "$suite-verify.js" -Raw -Encoding utf8)+[Environment]::NewLine+$code
} elseif ($SwitchQA) {
  $defArgs=@('/define:QA')
  $exe="$build\QA-Switch.exe"
  $injection=Get-Content switch-verify.js -Raw -Encoding utf8
  $code=$injection+[Environment]::NewLine+$code
} elseif ($LibraryQA) {
  $defArgs=@('/define:QA')
  $exe="$build\QA-Library.exe"
  $injection=Get-Content library-verify.js -Raw -Encoding utf8
  $code=$injection+[Environment]::NewLine+$code
} elseif ($TourQA) {
  $defArgs=@('/define:QA')
  $exe="$build\QA-Tour.exe"
  $injection=Get-Content tour-verify.js -Raw -Encoding utf8
  $code=$injection+[Environment]::NewLine+$code
} elseif ($QA) {
  $defArgs=@('/define:QA')
  $exe="$build\QA.exe"
  $injection=Get-Content verify.js -Raw -Encoding utf8
  $code=$injection+[Environment]::NewLine+$code
}
if ($QA -or $SwitchQA -or $MotionQA -or $BulkQA -or $TourQA) {
  $code=(Get-Content qa-signal.js -Raw -Encoding utf8)+[Environment]::NewLine+$code
}
if ($defArgs -contains '/define:QA') { $code='window.__HELIOS_QA__=true;'+[Environment]::NewLine+$code }
$html=$html.Replace('/*STYLE*/',$css).Replace('/*CODE*/',$code)
[IO.File]::WriteAllText("$build\index.html",$html,[Text.UTF8Encoding]::new($false))
& (Join-Path $PSScriptRoot 'build-icon.ps1') -OutputPath "$build\app.ico"
if (!(Test-Path -LiteralPath "$build\app.ico")) { throw 'Icon build failed' }
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 $defArgs "/win32icon:$build\app.ico" "/out:$exe" /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:System.Web.Extensions.dll "/r:$lib\Microsoft.Web.WebView2.Core.dll" "/r:$lib\Microsoft.Web.WebView2.WinForms.dll" "/resource:$lib\Microsoft.Web.WebView2.Core.dll,Microsoft.Web.WebView2.Core.dll" "/resource:$lib\Microsoft.Web.WebView2.WinForms.dll,Microsoft.Web.WebView2.WinForms.dll" "/resource:$native,loader" "/resource:$build\index.html,ui" "/resource:$build\app.ico,Helios.app.ico" Audio.cs Main.cs Library.cs TagReader.cs
if ($LASTEXITCODE -ne 0) { throw "Compile failed" }
Get-Item $exe | Select-Object Name,Length,LastWriteTime
