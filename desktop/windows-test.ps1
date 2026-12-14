if ($env:GITHUB_ACTIONS -ne 'true') { throw 'Use a disposable Actions runner' }
$install = Join-Path $PWD '.release/Test Game'
$app = Join-Path $install 'ReZERO Lost in Memories English.exe'
$setup = (Get-Item .release/desktop/*.exe).FullName
$dataProfile = Join-Path $PWD '.release/playtest'
$dest = Join-Path $env:RUNNER_TEMP 'Moved Packs'
function Install-Preview([string]$file) {
  Write-Host (Get-Date -Format o) "Installing $file in $install"
  $p = Start-Process -WindowStyle Hidden -FilePath $file -ArgumentList "/S /currentuser /D=$install" -PassThru -Wait
  if ($p.ExitCode -ne 0 -or !(Test-Path -LiteralPath $app)) { throw 'Installer failed' }
}
if ($env:SCENARIO -in 'upgrade','browser') { $dest = Join-Path $env:LOCALAPPDATA 'Move test' }
$env:TEST_PACKS = if ($env:SCENARIO -in 'legacy','upgrade') {
  Join-Path $dataProfile 'packs'
} else {
  Join-Path $install 'ReZERO LIM Data'
}
