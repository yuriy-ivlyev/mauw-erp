#requires -Version 5.1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$composeArgs = @(
    '-f', 'docker-compose.yml',
    '-f', 'docker-compose.dev.yml',
    'up', '-d', '--no-build', '--no-deps', 'web', 'proxy'
)

& docker compose @composeArgs
if ($LASTEXITCODE -ne 0) {
    throw "docker compose $($composeArgs -join ' ') ha restituito $LASTEXITCODE"
}

$port = if ($env:HTTPS_PORT) { $env:HTTPS_PORT } else { '5019' }
$url = "https://localhost:$port/"
$ready = $false
for ($attempt = 0; $attempt -lt 90; $attempt++) {
    $status = & curl.exe -k -s -o NUL -w '%{http_code}' $url 2>$null
    if ($LASTEXITCODE -eq 0 -and [string]$status -match '^[23]\d{2}$') {
        $ready = $true
        break
    }

    Start-Sleep -Seconds 2
}

if (-not $ready) {
    $logArgs = @(
        '-f', 'docker-compose.yml',
        '-f', 'docker-compose.dev.yml',
        'logs', '--tail', '60', 'web'
    )
    & docker compose @logArgs
    throw "Frontend Angular non disponibile su $url entro 180 secondi."
}

Write-Host "Angular con ricaricamento automatico: https://localhost:$port" -ForegroundColor Green
Write-Host 'Modifiche ai file Angular vengono rilevate senza rebuild dell''immagine web.' -ForegroundColor Green
