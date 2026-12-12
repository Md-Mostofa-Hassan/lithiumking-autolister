# প্রতি ঘন্টায় AutoLister চালানোর wrapper — Task Scheduler এটাকে কল করে
$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$logDir = Join-Path $root "logs"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$log = Join-Path $logDir ("autolister-" + (Get-Date -Format "yyyy-MM-dd") + ".log")

$stamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
"[$stamp] ===== run start =====" | Out-File -FilePath $log -Append -Encoding utf8

& node src/index.js *>> $log
$code = $LASTEXITCODE

$stamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
"[$stamp] ===== run end (exit $code) =====" | Out-File -FilePath $log -Append -Encoding utf8
