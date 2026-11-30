# Set up ADS-B fetching on Windows every 5 minutes (runs only while the PC is on and signed in).
# Run once in PowerShell:  powershell -ExecutionPolicy Bypass -File setup-windows.ps1
# You will be asked for INGEST_URL, INGEST_KEY and FLY_KEY. Keys are not echoed. Never paste keys in chat.
$ErrorActionPreference = "Stop"
$h = $env:USERPROFILE
if (-not (Test-Path "$h\node\node.exe")) {
  Write-Host "Downloading Node.js ..."
  Invoke-WebRequest https://nodejs.org/dist/v20.18.0/node-v20.18.0-win-x64.zip -OutFile "$h\node.zip"
  Expand-Archive "$h\node.zip" -DestinationPath "$h\nodetmp" -Force
  Move-Item "$h\nodetmp\node-v20.18.0-win-x64" "$h\node" -Force
  Remove-Item "$h\node.zip","$h\nodetmp" -Recurse -Force
}
New-Item -ItemType Directory -Force "$h\adsb-fetcher" | Out-Null
$url = Read-Host "INGEST_URL (https://flight-unyo-board.pages.dev/api/ingest)"
$sec = Read-Host "INGEST_KEY (hidden)" -AsSecureString
$key = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
$fsec = Read-Host "FLY_KEY (FlyItalyADSB key, hidden; press Enter to skip)" -AsSecureString
$fly = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($fsec))
$lines = @(
  "@echo off",
  "cd /d %USERPROFILE%\adsb-fetcher",
  "curl.exe -fsSL https://raw.githubusercontent.com/superdolphin737-500/adsb-fetcher/main/fetch.mjs -o fetch.mjs.new",
  "if exist fetch.mjs.new move /y fetch.mjs.new fetch.mjs >nul",
  "set INGEST_URL=$url",
  "set INGEST_KEY=$key",
  "set FULL=1",
  "set FLY_KEY=$fly",
  "%USERPROFILE%\node\node.exe fetch.mjs >> %USERPROFILE%\adsb.log 2>&1"
)
Set-Content -Path "$h\adsb-run.bat" -Value $lines -Encoding ASCII
schtasks /Create /F /SC MINUTE /MO 5 /TN "adsb-fetch" /TR "$h\adsb-run.bat" | Out-Null
schtasks /Run /TN "adsb-fetch" | Out-Null
Write-Host "Done. It runs every 5 minutes while the PC is on. Log: $h\adsb.log"
