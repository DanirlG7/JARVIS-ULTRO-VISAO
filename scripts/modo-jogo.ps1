# scripts/modo-jogo.ps1
# Alterna o PC entre Modo Jogo (0 MB do projeto na RAM/VRAM), Modo Trabalho (motor enxuto B1) e Status.
param(
    [ValidateSet("Jogo", "Trabalho", "Status")]
    [string]$Mode = "Status",
    [switch]$KeepDockerDesktop,
    [switch]$Build,
    [switch]$WithHudPreview
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$EnvFile = Join-Path $RepoRoot ".env"
$EnvExample = Join-Path $RepoRoot ".env.example"

function Get-FreeRamGb {
    $os = Get-CimInstance Win32_OperatingSystem
    return [math]::Round($os.FreePhysicalMemory / 1MB, 2)
}

function Stop-LoadedOllamaModels {
    $ollamaCmd = Get-Command ollama -ErrorAction SilentlyContinue
    if (-not $ollamaCmd) { return }
    try {
        $resp = Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/ps" -TimeoutSec 2 -ErrorAction Stop
        if ($resp.models) {
            foreach ($m in $resp.models) {
                $name = $m.name
                if (-not $name) { $name = $m.model }
                if ($name) {
                    & $ollamaCmd.Source stop $name 2>$null | Out-Null
                }
            }
        }
    } catch {
        # Ollama ja pode estar parado ou ocioso
    }
}

function Show-Status {
    $freeGb = Get-FreeRamGb
    $task = Get-ScheduledTask -TaskName "UltronWorker" -ErrorAction SilentlyContinue
    $taskState = if ($task) { $task.State } else { "Ausente" }
    $coreUp = $false
    $workerState = "OFFLINE"
    try {
        $hCore = Invoke-RestMethod -Uri "http://127.0.0.1:8080/api/health" -TimeoutSec 2 -ErrorAction Stop
        $coreUp = [bool]$hCore.ok
    } catch {}
    try {
        $hWorker = Invoke-RestMethod -Uri "http://127.0.0.1:8000/health" -TimeoutSec 2 -ErrorAction Stop
        $workerState = [string]$hWorker.state
    } catch {}
    $vmmem = Get-Process -Name "vmmemWSL" -ErrorAction SilentlyContinue
    $wslMb = if ($vmmem) { [math]::Round(($vmmem | Measure-Object WorkingSet64 -Sum).Sum / 1MB, 1) } else { 0 }

    Write-Host "=== J.A.R.V.I.S. // STATUS MOTOR PC ==="
    Write-Host "RAM livre Windows : $freeGb GB"
    Write-Host "WSL2 (vmmemWSL)   : $wslMb MB"
    Write-Host "ultron-core (8080): $(if ($coreUp) { 'ONLINE' } else { 'OFFLINE' })"
    Write-Host "UltronWorker(8000): $workerState (Tarefa: $taskState)"
}

if ($Mode -eq "Status") {
    Show-Status
    exit 0
}

if ($Mode -eq "Jogo") {
    Write-Host "[Modo Jogo] Encerrando tarefas de IA e liberando RAM/VRAM..."
    Stop-ScheduledTask -TaskName "UltronWorker" -ErrorAction SilentlyContinue
    Stop-LoadedOllamaModels

    $composeEnv = if (Test-Path $EnvFile) { $EnvFile } else { $EnvExample }
    $dockerCmd = Get-Command docker -ErrorAction SilentlyContinue
    if ($dockerCmd) {
        cmd /c "docker info >nul 2>nul"
        if ($LASTEXITCODE -eq 0) {
            Push-Location $RepoRoot
            try {
                & $dockerCmd.Source compose -f docker-compose.cloud.yml -f docker-compose.pc.yml --env-file $composeEnv stop 2>$null | Out-Null
            } finally {
                Pop-Location
            }
        }
    }

    if (-not $KeepDockerDesktop) {
        Get-Process -Name "Docker Desktop","com.docker.backend" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 2
        & wsl.exe --shutdown 2>$null | Out-Null
    }

    Write-Host "[Modo Jogo] Concluido. RAM livre agora: $(Get-FreeRamGb) GB"
    exit 0
}

if ($Mode -eq "Trabalho") {
    if (-not (Test-Path $EnvFile)) {
        throw "Arquivo .env nao encontrado em $RepoRoot. Crie a partir de .env.example antes de subir."
    }

    cmd /c "docker info >nul 2>nul"
    if ($LASTEXITCODE -ne 0) {
        $dockerDesktop = "C:\Program Files\Docker\Docker\Docker Desktop.exe"
        if (-not (Test-Path $dockerDesktop)) {
            throw "Docker Desktop nao encontrado em $dockerDesktop."
        }
        Write-Host "[Modo Trabalho] Iniciando Docker Desktop..."
        Start-Process $dockerDesktop
        for ($i = 0; $i -lt 45; $i++) {
            cmd /c "docker info >nul 2>nul"
            if ($LASTEXITCODE -eq 0) { break }
            Start-Sleep -Seconds 2
        }
        cmd /c "docker info >nul 2>nul"
        if ($LASTEXITCODE -ne 0) {
            throw "Docker Desktop nao respondeu dentro do limite."
        }
    }

    Push-Location $RepoRoot
    try {
        if ($Build) {
            Write-Host "[Modo Trabalho] Compilando e subindo nucleo/banco com limites B1 enxutos..."
            & docker compose -f docker-compose.cloud.yml -f docker-compose.pc.yml --env-file $EnvFile up -d --build
        } else {
            Write-Host "[Modo Trabalho] Subindo nucleo e banco com limites B1 enxutos..."
            & docker compose -f docker-compose.cloud.yml -f docker-compose.pc.yml --env-file $EnvFile up -d
        }
        if ($LASTEXITCODE -ne 0) {
            throw "Falha ao subir docker compose B1."
        }
    } finally {
        Pop-Location
    }

    Stop-ScheduledTask -TaskName "UltronWorker" -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 1
    Start-ScheduledTask -TaskName "UltronWorker" -ErrorAction SilentlyContinue

    for ($i = 0; $i -lt 20; $i++) {
        try {
            $h = Invoke-RestMethod -Uri "http://127.0.0.1:8080/api/health" -TimeoutSec 2 -ErrorAction Stop
            if ($h.ok) { break }
        } catch {
            Start-Sleep -Seconds 2
        }
    }

    Show-Status

    if ($WithHudPreview) {
        $hudDir = Join-Path $RepoRoot "02-web-hud"
        $distDir = Join-Path $hudDir "dist"
        Push-Location $hudDir
        try {
            if ($Build -or -not (Test-Path $distDir)) {
                Write-Host "[HUD] Compilando build estatico leve..."
                npm run build
            }
            Write-Host "[HUD] Servindo build estatico leve em http://127.0.0.1:5173/ (Ctrl+C para fechar)..."
            npx vite preview --host 127.0.0.1 --port 5173 --open
        } finally {
            Pop-Location
        }
    }
}
