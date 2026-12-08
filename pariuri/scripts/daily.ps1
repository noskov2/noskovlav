<#
  Rularea zilnica: Pasul 1 (calcul in cod) + Pasul 2 (Claude Code headless, pe abonament).
  Programat de setup-task.ps1 la 12:00 (cu "ruleaza cat mai curand dupa o pornire ratata").
  Daca pasul Claude esueaza, se genereaza biletele algoritmic ("fara analiza AI").
#>
$ErrorActionPreference = 'Continue'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
$Date = Get-Date -Format 'yyyy-MM-dd'
New-Item -ItemType Directory -Force -Path (Join-Path $Root 'logs'), (Join-Path $Root 'data') | Out-Null
$Log = Join-Path $Root "logs\daily-$Date.log"
Start-Transcript -Path $Log -Append | Out-Null
Write-Host "=== Rulare zilnica $Date $(Get-Date -Format 'HH:mm:ss') ==="

# Claude Code trebuie sa foloseasca abonamentul, nu API-ul platit
if ($env:ANTHROPIC_API_KEY) {
  Write-Host 'ATENTIE: ANTHROPIC_API_KEY era setata. O scot pentru aceasta rulare (folosim abonamentul Claude).'
  Remove-Item Env:ANTHROPIC_API_KEY
}

$Out = "data/bilete-$Date.json"
$OutFull = Join-Path $Root $Out
if (Test-Path $OutFull) {
  $existing = Get-Content $OutFull -Raw | ConvertFrom-Json -ErrorAction SilentlyContinue
  if ($existing -and $existing.sursa -eq 'claude') {
    Write-Host "Biletele Claude pentru azi exista deja ($Out). Nimic de facut."
    Stop-Transcript | Out-Null
    exit 0
  }
}

# ---------- Pasul 1 ----------
Write-Host '--- Pasul 1: npm run collect ---'
npm run collect
if ($LASTEXITCODE -ne 0) {
  Write-Host "Pasul 1 a esuat (cod $LASTEXITCODE). Opresc rularea."
  Stop-Transcript | Out-Null
  exit 1
}

$azi = Get-Content (Join-Path $Root 'data\azi.json') -Raw | ConvertFrom-Json
if (-not $azi.numar_meciuri -or $azi.numar_meciuri -eq 0) {
  Write-Host 'Nu mai sunt meciuri azi dupa ora rularii. Nu generez bilete.'
  Stop-Transcript | Out-Null
  exit 0
}
Write-Host "Meciuri analizate: $($azi.numar_meciuri)"

# ---------- Pasul 2: Claude Code headless ----------
$ok = $false
$claude = Get-Command claude -ErrorAction SilentlyContinue
if (-not $claude) {
  Write-Host 'Claude Code nu este instalat sau nu este in PATH.'
} else {
  $Lock = Join-Path $Root 'data\.claude-running'
  Set-Content -Path $Lock -Value (Get-Date -Format o)
  $Prompt = "Citeste data/azi.json si BILETE.md. Pentru selectiile candidate cauta pe web stiri de ultima ora (absente, rotatie, motivatie, accidentari la tenis) si ajusteaza increderea. Genereaza cele 2 bilete de azi dupa reguli, cu o analiza scurta in romana pentru fiecare selectie (de ce, riscuri, incredere 1-5). Scrie rezultatul in $Out exact dupa schema/bilet.json."
  Write-Host '--- Pasul 2: Claude Code (abonament) ---'
  try {
    & claude -p $Prompt --allowedTools "Read,Write,WebSearch,WebFetch"
    $code = $LASTEXITCODE
    Write-Host "Claude Code a terminat cu codul $code"
  } catch {
    Write-Host "Claude Code a esuat: $_"
  } finally {
    Remove-Item $Lock -ErrorAction SilentlyContinue
  }

  if (Test-Path $OutFull) {
    npm run validate -- $Out
    if ($LASTEXITCODE -eq 0) {
      $ok = $true
      npm run import
    } else {
      $bad = Join-Path $Root "data\bilete-$Date.invalid-$(Get-Date -Format 'HHmmss').json"
      Move-Item $OutFull $bad -Force
      Write-Host "Fisierul scris de Claude nu respecta schema. L-am mutat in $bad"
    }
  } else {
    Write-Host 'Claude nu a scris fisierul de bilete (limita atinsa sau eroare).'
  }
}

# ---------- Rezerva ----------
if (-not $ok) {
  Write-Host '--- Rezerva: bilete algoritmice (fara analiza AI) ---'
  npm run fallback -- --force
}

Write-Host "=== Gata $(Get-Date -Format 'HH:mm:ss') ==="
Stop-Transcript | Out-Null
