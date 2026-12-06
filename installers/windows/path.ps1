# Adds or removes Orange's folder on this user's PATH (used by the Orange installer and uninstaller).
#   powershell -File path.ps1 add "C:\...\Orange\bin"     or     ... remove "C:\...\Orange\bin"
param([string]$Action, [string]$Dir)
$path = [Environment]::GetEnvironmentVariable('Path', 'User')
$parts = @($path -split ';' | Where-Object { $_ -ne '' -and $_.TrimEnd('\') -ne $Dir.TrimEnd('\') })
if ($Action -eq 'add') { $parts += $Dir }
[Environment]::SetEnvironmentVariable('Path', ($parts -join ';'), 'User')
