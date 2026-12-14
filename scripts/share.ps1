$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$port = 3000
$healthUrl = "http://localhost:$port/api/health"

function Test-App {
  try {
    $res = Invoke-WebRequest -UseBasicParsing -Uri $healthUrl -TimeoutSec 2
    return $res.StatusCode -eq 200
  } catch {
    return $false
  }
}

if (-not (Test-App)) {
  if (-not (Test-Path (Join-Path $root ".next\BUILD_ID"))) {
    Write-Host "Building the app (first run only)..."
    npm run build
  }
  New-Item -ItemType Directory -Force -Path (Join-Path $root "data") | Out-Null
  Start-Process -FilePath "cmd.exe" -ArgumentList "/c npx next start -p $port > data\server.log 2>&1" -WorkingDirectory $root -WindowStyle Hidden
  $ready = $false
  for ($i = 0; $i -lt 60; $i++) {
    Start-Sleep -Milliseconds 500
    if (Test-App) { $ready = $true; break }
  }
  if (-not $ready) {
    Write-Host "The app did not start. Check data\server.log"
    exit 1
  }
}

Write-Host ""
Write-Host "Local:  http://localhost:$port" -ForegroundColor Green

$cf = "C:\Program Files (x86)\cloudflared\cloudflared.exe"
if (-not (Test-Path $cf)) {
  $cmd = Get-Command cloudflared -ErrorAction SilentlyContinue
  if (-not $cmd) {
    Write-Host "cloudflared not found. Install it with: winget install Cloudflare.cloudflared"
    exit 0
  }
  $cf = $cmd.Source
}

$outLog = Join-Path $root "data\tunnel.log"
$errLog = Join-Path $root "data\tunnel.err.log"
Remove-Item $outLog, $errLog -Force -ErrorAction SilentlyContinue
Start-Process -FilePath $cf -ArgumentList "tunnel --url http://localhost:$port --no-autoupdate" -WorkingDirectory $root -RedirectStandardOutput $outLog -RedirectStandardError $errLog -WindowStyle Hidden

$publicUrl = $null
for ($i = 0; $i -lt 60; $i++) {
  Start-Sleep -Milliseconds 500
  foreach ($file in @($outLog, $errLog)) {
    if (Test-Path $file) {
      $match = Select-String -Path $file -Pattern "https://[a-z0-9-]+\.trycloudflare\.com" -AllMatches | Select-Object -First 1
      if ($match) { $publicUrl = $match.Matches[0].Value; break }
    }
  }
  if ($publicUrl) { break }
}

if ($publicUrl) {
  Write-Host "Public: $publicUrl" -ForegroundColor Cyan
  Write-Host ""
  Write-Host "Admin:  admin@docintel.local / Admin12345!"
  Write-Host "Member: alex@docintel.local / Member12345!"
  Write-Host ""
  Write-Host "Keep this window open? No - you can close it. To stop sharing, run stop-share.cmd."
} else {
  Write-Host "Local site is running, but the public tunnel did not start. Check data\tunnel.err.log"
}
