<# Porneste serverul aplicatiei (folosit la logarea in Windows). #>
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
New-Item -ItemType Directory -Force -Path (Join-Path $Root 'logs') | Out-Null
if (-not (Test-Path (Join-Path $Root 'dist\web\index.html'))) {
  npm run build *>> (Join-Path $Root 'logs\server.log')
}
npm start *>> (Join-Path $Root 'logs\server.log')
