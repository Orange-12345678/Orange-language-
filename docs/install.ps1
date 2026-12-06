# Installs Orange: the `orange` command (Orange and Orange+), for Windows.
#   irm https://orange-12345678.github.io/Orange-language-/install.ps1 | iex
# Also install Orange Studio (the optional app):
#   $env:ORANGE_STUDIO=1; irm https://orange-12345678.github.io/Orange-language-/install.ps1 | iex
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'   # makes downloads much faster
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$repo = 'Orange-12345678/Orange-language-'
$base = if ($env:ORANGE_DOWNLOAD) { $env:ORANGE_DOWNLOAD } else { "https://github.com/$repo/releases/latest/download" }
$bin = Join-Path $env:LOCALAPPDATA 'Orange\bin'

function Get-OrangeFile($name, $to) {
  Write-Host "Downloading $name ..."
  try { Invoke-WebRequest -UseBasicParsing -Uri "$base/$name" -OutFile $to }
  catch { throw "Could not download $name. Check your internet. If that is fine, the newest Orange release does not have this file yet: see https://github.com/$repo/releases" }
}

if (-not $env:ORANGE_STUDIO_ONLY) {
  New-Item -ItemType Directory -Force -Path $bin | Out-Null
  $tmp = Join-Path $bin 'orange-new.exe'   # must end in .exe for Windows to run it
  Get-OrangeFile 'orange-windows-x64.exe' $tmp
  $version = & $tmp --version
  if ($LASTEXITCODE -ne 0) { throw 'The downloaded orange program did not start.' }
  Move-Item -Force $tmp (Join-Path $bin 'orange.exe')
  # `orangeplus` is the same command; `orangeplus new hello` makes an Orange+ file
  Set-Content -Encoding ASCII -Path (Join-Path $bin 'orangeplus.cmd') -Value "@echo off`r`nsetlocal`r`nset ORANGE_DEFAULT=plus`r`n`"%~dp0orange.exe`" %*"

  # put Orange on the PATH for new windows (just for this user, no admin needed)
  $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
  if (-not (($userPath -split ';') -contains $bin)) {
    $newPath = if ($userPath) { "$userPath;$bin" } else { $bin }
    [Environment]::SetEnvironmentVariable('Path', $newPath, 'User')
  }
  if (-not (($env:Path -split ';') -contains $bin)) { $env:Path = "$env:Path;$bin" }
  Write-Host ''
  Write-Host "$version is installed in $bin" -ForegroundColor Green
}

if ($env:ORANGE_STUDIO -or $env:ORANGE_STUDIO_ONLY) {
  $setup = Join-Path $env:TEMP 'Orange-Studio-Setup.exe'
  Get-OrangeFile 'Orange-Studio-Setup.exe' $setup
  Write-Host 'Opening the Orange Studio installer ...'
  Start-Process -FilePath $setup -Wait
  Remove-Item -Force $setup -ErrorAction SilentlyContinue
}

if (-not $env:ORANGE_STUDIO_ONLY) {
  Write-Host ''
  Write-Host 'Try it (this window works too):'
  Write-Host '  orange new hello'
  Write-Host '  orange hello.orange'
  Write-Host '  notepad hello.orange      # edit it, save, and run it again'
}
