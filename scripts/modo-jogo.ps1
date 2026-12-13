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

function Get-FreeRamGb {
    $os = Get-CimInstance Win32_OperatingSystem
    return [math]::Round($os.FreePhysicalMemory / 1MB, 2)
}

function Invoke-QuietNative {
    param([scriptblock]$Action)
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        & $Action 2>&1 | Out-Null
    } finally {
        $ErrorActionPreference = $prevPref
    }
}

function Stop-HudPort5173 {
    $conns = Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue
    if (-not $conns) { return }
    $isHudHttp = $false
    try {
        $resp = Invoke-WebRequest -Uri "http://127.0.0.1:5173/" -UseBasicParsing -TimeoutSec 1 -ErrorAction Stop
        $isHudHttp = ([string]$resp.Content) -match "J\.A\.R\.V\.I\.S\. // ULTRON // VISAO"
    } catch {}
    $pids = $conns | Select-Object -ExpandProperty OwningProcess -Unique
    foreach ($procId in $pids) {
        if (-not $procId) { continue }
        $procInfo = Get-CimInstance Win32_Process -Filter "ProcessId=$procId" -ErrorAction SilentlyContinue
        $cmdLine = if ($procInfo) { [string]$procInfo.CommandLine } else { "" }
        $procName = if ($procInfo) { [string]$procInfo.Name } else { "" }
        $isOurHud = ($cmdLine -match "vite" -or $cmdLine -match "JARVIS-ULTRO-VISAO") -or ([string]::IsNullOrWhiteSpace($cmdLine) -and $isHudHttp)
        if ($procName -match "node" -and $isOurHud) {
            Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
        }
    }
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
                    Invoke-QuietNative { & $ollamaCmd.Source stop $name }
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
    $hudListen = [bool](Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue)

    Write-Host "=== J.A.R.V.I.S. // STATUS MOTOR PC ==="
    Write-Host "RAM livre Windows : $freeGb GB"
    Write-Host "WSL2 (vmmemWSL)   : $wslMb MB"
    Write-Host "ultron-core (8080): $(if ($coreUp) { 'ONLINE' } else { 'OFFLINE' })"
    Write-Host "UltronWorker(8000): $workerState (Tarefa: $taskState)"
    Write-Host "HUD Web (5173)    : $(if ($hudListen) { 'ONLINE' } else { 'OFFLINE' })"
}

if ($Mode -eq "Status") {
    Show-Status
    exit 0
}

if ($Mode -eq "Jogo") {
    Write-Host "[Modo Jogo] Encerrando HUD, worker, IA local, Docker e WSL2..."
    Stop-HudPort5173
    Stop-ScheduledTask -TaskName "UltronWorker" -ErrorAction SilentlyContinue
    Stop-LoadedOllamaModels

    $dockerCmd = Get-Command docker -ErrorAction SilentlyContinue
    if ($dockerCmd) {
        cmd /c "docker info >nul 2>nul"
        if ($LASTEXITCODE -eq 0) {
            Invoke-QuietNative { & $dockerCmd.Source stop ultron-core ultron-db }
        }
    }

    if (-not $KeepDockerDesktop) {
        Get-Process -Name "Docker Desktop","com.docker.backend" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 2
        Invoke-QuietNative { & wsl.exe --shutdown }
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
        $prevPref = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        try {
            if ($Build) {
                Write-Host "[Modo Trabalho] Compilando e subindo nucleo/banco com limites B1 enxutos..."
                & docker compose -f docker-compose.cloud.yml -f docker-compose.pc.yml --env-file $EnvFile up -d --build
            } else {
                Write-Host "[Modo Trabalho] Subindo nucleo e banco com limites B1 enxutos..."
                & docker compose -f docker-compose.cloud.yml -f docker-compose.pc.yml --env-file $EnvFile up -d
            }
            $composeCode = $LASTEXITCODE
        } finally {
            $ErrorActionPreference = $prevPref
        }
        if ($composeCode -ne 0) {
            throw "Falha ao subir docker compose B1 (codigo $composeCode)."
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
        $alreadyListening = [bool](Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue)
        if ($alreadyListening -and -not $Build) {
            Write-Host "[HUD] Ja ativo em http://127.0.0.1:5173/ — abrindo navegador..."
            Start-Process "http://127.0.0.1:5173/"
            exit 0
        }
        if ($alreadyListening) {
            Stop-HudPort5173
            Start-Sleep -Milliseconds 500
        }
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
