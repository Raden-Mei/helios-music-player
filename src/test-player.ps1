$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
& .\build.ps1 -PlayerQA
$run=Join-Path $PSScriptRoot ("build\play-"+[guid]::NewGuid().ToString('N').Substring(0,8))
New-Item -Path $run -ItemType Directory | Out-Null
Copy-Item -LiteralPath ".\build\QA-Player.exe" -Destination $run
Copy-Item -LiteralPath "..\test-downloads" -Destination "$run\music" -Recurse
node player-fixture.cjs "$run"
if($LASTEXITCODE){throw "fixture failed"}
$env:HELIOS_LIBRARY_ONLY='1'
$env:HELIOS_LIBRARY_ROOTS="$run\music"
foreach($step in 1..4){
  if($step -eq 2){Rename-Item -LiteralPath "$run\music\晨光练习曲.wav" -NewName 'offline.fixture'}
  if($step -eq 3){Rename-Item -LiteralPath "$run\music\offline.fixture" -NewName '晨光练习曲.wav'}
  $p=Start-Process -FilePath "$run\QA-Player.exe" -WorkingDirectory $run -PassThru -WindowStyle Hidden
  if(!$p.WaitForExit(55000)){throw "timeout $step"}
  Start-Sleep -Milliseconds 750
}
$lines=Get-Content -LiteralPath "$run\qa.log" -Encoding UTF8
Write-Output $run
$lines | Select-String '^log:(PHASE|FAIL|CATCH|ERROR|REJECT|\{)' | ForEach-Object {$_.Line}
Write-Output "PASS $(@($lines|Select-String '^log:PASS ').Count)"
if($lines -match '^log:(FAIL|CATCH|ERROR|REJECT)' -or @($lines|Select-String '^log:PHASE').Count -ne 4){throw 'Player test failed'}
