# Windows で ADS-B の取得を5分おきに動かす設定。PowerShell で1回だけ実行する:  powershell -ExecutionPolicy Bypass -File setup-windows.ps1
# 取り込み用のURLとキーは、ここで入力する（キーは画面に出ない）。チャットには貼らないこと
$ErrorActionPreference = "Stop"
$h = $env:USERPROFILE
if (-not (Test-Path "$h\node\node.exe")) {
  Invoke-WebRequest https://nodejs.org/dist/v20.18.0/node-v20.18.0-win-x64.zip -OutFile "$h\node.zip"
  Expand-Archive "$h\node.zip" -DestinationPath "$h\nodetmp" -Force
  Move-Item "$h\nodetmp\node-v20.18.0-win-x64" "$h\node" -Force; Remove-Item "$h\node.zip","$h\nodetmp" -Recurse -Force
}
New-Item -ItemType Directory -Force "$h\adsb-fetcher" | Out-Null
$url = Read-Host "INGEST_URL（例 https://flight-unyo-board.pages.dev/api/ingest）"
$sec = Read-Host "INGEST_KEY（入力は表示されません）" -AsSecureString
$key = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
$fsec = Read-Host "FLY_KEY（FlyItalyADSBのキー。なければ空のままEnter）" -AsSecureString
$fly = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($fsec))
@"
@echo off
cd /d %USERPROFILE%\adsb-fetcher
curl -fsSL https://raw.githubusercontent.com/superdolphin737-500/adsb-fetcher/main/fetch.mjs -o fetch.mjs.new && move /y fetch.mjs.new fetch.mjs >nul
set INGEST_URL=$url
set INGEST_KEY=$key
set FULL=1
set FLY_KEY=$fly
"%USERPROFILE%\node\node.exe" fetch.mjs >> "%USERPROFILE%\adsb.log" 2>&1
"@ | Set-Content "$h\adsb-run.bat" -Encoding ASCII
schtasks /Create /F /SC MINUTE /MO 5 /TN "adsb-fetch" /TR "cmd /c `"$h\adsb-run.bat`"" | Out-Null
Write-Host "設定しました。パソコンが起動してサインインしている間、5分おきに動きます。ログ: $h\adsb.log"
