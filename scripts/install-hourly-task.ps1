# একবার চালান: Windows Task Scheduler-এ প্রতি ঘন্টার অটোমেশন টাস্ক রেজিস্টার করবে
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
  -Description "LithiumKing AutoLister — প্রতি ঘন্টায় Facebook Marketplace পোস্ট" | Out-Null

Write-Host "✅ Task registered: $taskName"
Write-Host "   প্রতি ঘন্টায় চলবে · লগ: $root\logs\"
Write-Host "   মুছতে: Unregister-ScheduledTask -TaskName $taskName -Confirm:`$false"
