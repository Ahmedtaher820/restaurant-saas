# Sync latest clean-split branch into A:\Projects\restaurant-saas
# Usage: powershell -ExecutionPolicy Bypass -File scripts\windows-sync.ps1

$ErrorActionPreference = "Stop"
$root = "A:\Projects\restaurant-saas"

if (-not (Test-Path $root)) {
  Write-Host "Missing $root — clone first into A:\Projects\restaurant-saas"
  exit 1
}

Set-Location $root
git fetch origin
git checkout cursor/restaurant-saas-clean-split-45ac
git pull origin cursor/restaurant-saas-clean-split-45ac

Write-Host ""
Write-Host "Layout should now be:"
Write-Host "  frontend\   backend\   packages\   docs\"
Write-Host ""
Write-Host "Next: pnpm install && docker compose up -d && pnpm db:generate && pnpm db:migrate:deploy && pnpm dev"
Write-Host "Deploy guide: docs\GITHUB_VERCEL.md"
