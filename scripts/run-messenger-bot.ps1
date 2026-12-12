# Keeps the Messenger bot alive forever (Task Scheduler runs this at logon)
$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$logDir = Join-Path $root "logs"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$log = Join-Path $logDir "messenger-bot.log"

while ($true) {
  if ((Test-Path $log) -and ((Get-Item $log).Length -gt 5MB)) {
    Move-Item -Force $log ($log + ".1")
  }
  $stamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
  "[$stamp] ===== bot start =====" | Out-File -FilePath $log -Append -Encoding utf8
  & node src/messenger-bot.js 2>&1 | Out-File -FilePath $log -Append -Encoding utf8
  $code = $LASTEXITCODE
  $stamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
  "[$stamp] ===== bot exit ($code) - restarting in 60s =====" | Out-File -FilePath $log -Append -Encoding utf8
  Start-Sleep -Seconds 60
}
