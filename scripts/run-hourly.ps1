# Hourly wrapper for AutoLister - called by Task Scheduler
$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$logDir = Join-Path $root "logs"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$log = Join-Path $logDir ("autolister-" + (Get-Date -Format "yyyy-MM-dd") + ".log")

$stamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
"[$stamp] ===== run start =====" | Out-File -FilePath $log -Append -Encoding utf8

& node src/index.js 2>&1 | Out-File -FilePath $log -Append -Encoding utf8
$code = $LASTEXITCODE

$stamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
"[$stamp] ===== run end (exit $code) =====" | Out-File -FilePath $log -Append -Encoding utf8
