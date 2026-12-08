<#
  Creeaza in Task Scheduler:
   1. "Pariuri - Analiza zilnica": zilnic la 12:00, ruleaza scripts/daily.ps1.
      Setarea "Run task as soon as possible after a scheduled start is missed" este activata:
      daca PC-ul e oprit la 12:00, analiza ruleaza cand il pornesti (daca mai sunt meciuri azi).
   2. "Pariuri - Server aplicatie": la logarea in Windows porneste aplicatia (scripts/start.ps1).
  Rulare (PowerShell, din folderul aplicatiei):
     powershell -ExecutionPolicy Bypass -File scripts\setup-task.ps1
#>
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$Daily = Join-Path $Root 'scripts\daily.ps1'
$Start = Join-Path $Root 'scripts\start.ps1'
$PS = (Get-Command powershell.exe).Source
$User = "$env:USERDOMAIN\$env:USERNAME"

# ruleaza doar cand utilizatorul e logat: Claude Code foloseste login-ul tau (abonamentul)
$Principal = New-ScheduledTaskPrincipal -UserId $User -LogonType Interactive -RunLevel Limited

# 1. Analiza zilnica la 12:00
$a1 = New-ScheduledTaskAction -Execute $PS -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$Daily`"" -WorkingDirectory $Root
$t1 = New-ScheduledTaskTrigger -Daily -At '12:00'
$s1 = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit (New-TimeSpan -Hours 2) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName 'Pariuri - Analiza zilnica' -Action $a1 -Trigger $t1 -Settings $s1 -Principal $Principal `
  -Description 'Pasul 1 (npm run collect) + Pasul 2 (Claude Code headless) + rezerva algoritmica' -Force | Out-Null
Write-Host "OK: 'Pariuri - Analiza zilnica' la 12:00 (ruleaza si dupa o pornire ratata)"

# 2. Serverul aplicatiei la logare
$a2 = New-ScheduledTaskAction -Execute $PS -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$Start`"" -WorkingDirectory $Root
$t2 = New-ScheduledTaskTrigger -AtLogOn -User $User
$s2 = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Seconds 0) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName 'Pariuri - Server aplicatie' -Action $a2 -Trigger $t2 -Settings $s2 -Principal $Principal `
  -Description 'Porneste aplicatia de analiza pariuri la logarea in Windows' -Force | Out-Null
Write-Host "OK: 'Pariuri - Server aplicatie' porneste la logare"

# Firewall pentru acces de pe telefon (necesita drepturi de administrator)
$port = 3000
$envFile = Join-Path $Root '.env'
if (Test-Path $envFile) {
  $m = Select-String -Path $envFile -Pattern '^\s*PORT\s*=\s*(\d+)' | Select-Object -First 1
  if ($m) { $port = [int]$m.Matches[0].Groups[1].Value }
}
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if ($isAdmin) {
  if (-not (Get-NetFirewallRule -DisplayName 'Pariuri app' -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -DisplayName 'Pariuri app' -Direction Inbound -Protocol TCP -LocalPort $port -Action Allow -Profile Private | Out-Null
  }
  Write-Host "OK: regula de firewall pentru portul $port (doar retele private)"
} else {
  Write-Host "Info: pentru acces de pe telefon, permite Node.js in Windows Firewall pe retele private (sau ruleaza acest script ca Administrator)."
}

Write-Host ''
Write-Host 'Gata. Verifica in Task Scheduler (taskschd.msc). Pornesc serverul acum...'
Start-ScheduledTask -TaskName 'Pariuri - Server aplicatie'
