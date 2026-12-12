# One-time setup: register the Messenger bot task (starts now, auto-restarts every 10 min check)
#   powershell -ExecutionPolicy Bypass -File scripts\install-messenger-task.ps1
$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$wrapper = Join-Path $root "scripts\run-messenger-bot.ps1"
$taskName = "LithiumKing-MessengerBot"

$action = New-ScheduledTaskAction -Execute "powershell.exe" `
  -Argument ('-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "{0}"' -f $wrapper) `
  -WorkingDirectory $root

# Every 10 minutes: if the bot is already running (MultipleInstances=IgnoreNew) nothing happens,
# if it crashed or the PC restarted, it gets started again within 10 minutes.
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) `
  -RepetitionInterval (New-TimeSpan -Minutes 10) `
  -RepetitionDuration (New-TimeSpan -Days 3650)

$settings = New-ScheduledTaskSettingsSet `
  -StartWhenAvailable `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -MultipleInstances IgnoreNew `
  -ExecutionTimeLimit ([TimeSpan]::Zero)

Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger `
  -Settings $settings -Force `
  -Description "LithiumKing Messenger auto-reply bot (runs while PC is on)" | Out-Null

Write-Host "Task registered: $taskName"
Write-Host "Logs: $root\logs\messenger-bot.log"
Write-Host "Remove with: Unregister-ScheduledTask -TaskName $taskName -Confirm:`$false"
