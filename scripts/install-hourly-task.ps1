# One-time setup: register the hourly automation task in Windows Task Scheduler
#   powershell -ExecutionPolicy Bypass -File scripts\install-hourly-task.ps1
$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$wrapper = Join-Path $root "scripts\run-hourly.ps1"
$taskName = "LithiumKing-AutoLister"

$action = New-ScheduledTaskAction -Execute "powershell.exe" `
  -Argument ('-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "{0}"' -f $wrapper) `
  -WorkingDirectory $root

$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(2) `
  -RepetitionInterval (New-TimeSpan -Hours 1) `
  -RepetitionDuration (New-TimeSpan -Days 3650)

$settings = New-ScheduledTaskSettingsSet `
  -StartWhenAvailable `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -MultipleInstances IgnoreNew `
  -ExecutionTimeLimit (New-TimeSpan -Minutes 30)

Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger `
  -Settings $settings -Force `
  -Description "LithiumKing AutoLister - hourly Facebook Marketplace post" | Out-Null

Write-Host "Task registered: $taskName"
Write-Host "Runs every hour. Logs: $root\logs\"
Write-Host "Remove with: Unregister-ScheduledTask -TaskName $taskName -Confirm:`$false"
