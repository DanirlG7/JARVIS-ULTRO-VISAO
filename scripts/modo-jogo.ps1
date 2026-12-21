# scripts/modo-jogo.ps1
# Alterna o PC entre Modo Jogo (0 MB do projeto na RAM/VRAM), Modo Trabalho (motor enxuto B1) e Status.
param(
    [ValidateSet("Jogo", "Trabalho", "Status")]
    [string]$Mode = "Status",
    [switch]$KeepDockerDesktop,
    [switch]$Build,
    [switch]$NoSmartBuild,
    [switch]$WithHudPreview,
    [switch]$BackgroundHud,
    [switch]$WithObsidian
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$EnvFile = Join-Path $RepoRoot ".env"
$BackupsDir = Join-Path $RepoRoot "backups"
$DeployStampFile = Join-Path $BackupsDir ".last-deploy-state.json"

function Get-ComponentFingerprint {
    param(
        [string[]]$GitPaths,
        [string[]]$StatFiles = @()
    )
    $sb = [System.Text.StringBuilder]::new()
    $gitCmd = Get-Command git -ErrorAction SilentlyContinue
    if ($gitCmd) {
        $prevPref = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        try {
            $lsOut = & $gitCmd.Source -C $RepoRoot ls-files -s -- @GitPaths 2>$null
            if ($lsOut) { [void]$sb.AppendLine(($lsOut -join "`n")) }
            $stOut = & $gitCmd.Source -C $RepoRoot status --porcelain -- @GitPaths 2>$null
            if ($stOut) {
                [void]$sb.AppendLine("DIRTY:")
                foreach ($line in $stOut) {
                    if ([string]::IsNullOrWhiteSpace($line) -or $line.Length -lt 4) { continue }
                    [void]$sb.AppendLine($line)
                    $rel = $line.Substring(3).Trim().Trim('"')
                    if ($rel -match " -> (.+)$") { $rel = $Matches[1].Trim('"') }
                    $full = Join-Path $RepoRoot $rel
                    if (Test-Path $full -PathType Leaf) {
                        $fi = Get-Item $full -ErrorAction SilentlyContinue
                        if ($fi) {
                            [void]$sb.AppendLine("$rel|$($fi.Length)|$($fi.LastWriteTimeUtc.Ticks)")
                        }
                    }
                }
            }
        } finally {
            $ErrorActionPreference = $prevPref
        }
    }
    foreach ($sf in $StatFiles) {
        if (Test-Path $sf -PathType Leaf) {
            $fi = Get-Item $sf -ErrorAction SilentlyContinue
            if ($fi) {
                [void]$sb.AppendLine("FILE:$($fi.Name)|$($fi.Length)|$($fi.LastWriteTimeUtc.Ticks)")
            }
        }
    }
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        $bytes = [System.Text.Encoding]::UTF8.GetBytes($sb.ToString())
        $hash = $sha.ComputeHash($bytes)
        return ([BitConverter]::ToString($hash) -replace "-", "").ToLowerInvariant()
    } finally {
        $sha.Dispose()
    }
}

function Read-DeployStamp {
    if (-not (Test-Path $DeployStampFile)) { return $null }
    try {
        return Get-Content -Path $DeployStampFile -Raw -Encoding UTF8 | ConvertFrom-Json
    } catch {
        return $null
    }
}

function Save-DeployStamp {
    param(
        [string]$CoreHash,
        [string]$HudHash,
        [string]$WorkerHash
    )
    if (-not (Test-Path $BackupsDir)) {
        New-Item -ItemType Directory -Path $BackupsDir -Force | Out-Null
    }
    $obj = [PSCustomObject]@{
        core      = $CoreHash
        hud       = $HudHash
        worker    = $WorkerHash
        updatedAt = (Get-Date).ToString("o")
    }
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($DeployStampFile, ($obj | ConvertTo-Json -Depth 4), $utf8NoBom)
}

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

    $corePaths = @("01-cloud-core/src", "01-cloud-core/pom.xml", "01-cloud-core/Dockerfile", "prompts", "docker-compose.cloud.yml", "docker-compose.pc.yml", "Caddyfile")
    $hudPaths = @("02-web-hud/src", "02-web-hud/index.html", "02-web-hud/package.json", "02-web-hud/vite.config.ts", "02-web-hud/tailwind.config.js")
    $workerPaths = @("03-local-worker/app", "03-local-worker/requirements.txt")
    $workerEnv = Join-Path $RepoRoot "03-local-worker\.env"

    $currCoreHash = Get-ComponentFingerprint -GitPaths $corePaths
    $currHudHash = Get-ComponentFingerprint -GitPaths $hudPaths
    $currWorkerHash = Get-ComponentFingerprint -GitPaths $workerPaths -StatFiles @($EnvFile, $workerEnv)
    $prevStamp = Read-DeployStamp

    cmd /c "docker image inspect jarvis-ultro-visao-cloud-core:latest >nul 2>nul"
    $coreImageExists = ($LASTEXITCODE -eq 0)
    $hudDistIndex = Join-Path $RepoRoot "02-web-hud\dist\index.html"

    $smartEnabled = -not $NoSmartBuild
    $needCoreBuild = [bool]$Build -or (-not $coreImageExists) -or ($smartEnabled -and $null -ne $prevStamp -and $prevStamp.core -ne $currCoreHash)
    $needHudBuild = [bool]$Build -or (-not (Test-Path $hudDistIndex)) -or ($smartEnabled -and $null -ne $prevStamp -and $prevStamp.hud -ne $currHudHash)
    $taskBefore = Get-ScheduledTask -TaskName "UltronWorker" -ErrorAction SilentlyContinue
    $workerRunning = ($taskBefore -and $taskBefore.State -eq "Running")
    $needWorkerRestart = [bool]$Build -or (-not $workerRunning) -or ($null -eq $prevStamp) -or ($smartEnabled -and $prevStamp.worker -ne $currWorkerHash)

    if (-not $needCoreBuild -and -not $needHudBuild -and -not $needWorkerRestart) {
        Write-Host "[Smart] Nenhuma alteracao de codigo/env detectada — subindo rapido sem recompilar."
    } else {
        Write-Host ("[Smart] Plano detectado -> BuildCore={0} | BuildHud={1} | RestartWorker={2}" -f $needCoreBuild, $needHudBuild, $needWorkerRestart)
    }

    Push-Location $RepoRoot
    try {
        $prevPref = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        try {
            if ($needCoreBuild) {
                Write-Host "[Modo Trabalho] Compilando e subindo nucleo/banco com limites B1 enxutos..."
                & docker compose -f docker-compose.cloud.yml -f docker-compose.pc.yml --env-file $EnvFile up -d --build
            } else {
                Write-Host "[Modo Trabalho] Subindo nucleo e banco com limites B1 enxutos (sem rebuild)..."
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

    if ($needWorkerRestart) {
        Stop-ScheduledTask -TaskName "UltronWorker" -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 1
        Start-ScheduledTask -TaskName "UltronWorker" -ErrorAction SilentlyContinue
    }

    for ($i = 0; $i -lt 20; $i++) {
        try {
            $h = Invoke-RestMethod -Uri "http://127.0.0.1:8080/api/health" -TimeoutSec 2 -ErrorAction Stop
            if ($h.ok) { break }
        } catch {
            Start-Sleep -Seconds 2
        }
    }

    $wantHud = [bool]($WithHudPreview -or $BackgroundHud)
    $hudBuiltNow = $false
    if ($wantHud) {
        $hudDir = Join-Path $RepoRoot "02-web-hud"
        $distDir = Join-Path $hudDir "dist"
        $alreadyListening = [bool](Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue)
        if ($alreadyListening -and -not $needHudBuild) {
            Write-Host "[HUD] Ja ativo em http://127.0.0.1:5173/ — abrindo navegador..."
            Start-Process "http://127.0.0.1:5173/"
        } else {
            if ($alreadyListening) {
                Stop-HudPort5173
                Start-Sleep -Milliseconds 500
            }
            Push-Location $hudDir
            try {
                if ($needHudBuild -or -not (Test-Path $distDir)) {
                    Write-Host "[HUD] Compilando build estatico leve..."
                    npm run build
                    if ($LASTEXITCODE -ne 0) {
                        throw "Falha ao compilar 02-web-hud (codigo $LASTEXITCODE)."
                    }
                    $hudBuiltNow = $true
                }
            } finally {
                Pop-Location
            }

            if ($BackgroundHud) {
                $viteBin = Join-Path $hudDir "node_modules\vite\bin\vite.js"
                $nodeCmd = Get-Command node -ErrorAction Stop
                Start-Process -FilePath $nodeCmd.Source `
                    -ArgumentList "`"$viteBin`" preview --host 127.0.0.1 --port 5173" `
                    -WorkingDirectory $hudDir `
                    -WindowStyle Hidden
                $hudUp = $false
                for ($i = 0; $i -lt 15; $i++) {
                    try {
                        $r = Invoke-WebRequest -Uri "http://127.0.0.1:5173/" -UseBasicParsing -TimeoutSec 1 -ErrorAction Stop
                        if ($r.StatusCode -eq 200) { $hudUp = $true; break }
                    } catch {
                        Start-Sleep -Milliseconds 500
                    }
                }
                if ($hudUp) {
                    Write-Host "[HUD] Rodando em segundo plano em http://127.0.0.1:5173/"
                    Start-Process "http://127.0.0.1:5173/"
                } else {
                    Write-Warning "[HUD] Subiu em segundo plano, mas porta 5173 demorou a responder."
                }
            } else {
                Save-DeployStamp -CoreHash $currCoreHash -HudHash $currHudHash -WorkerHash $currWorkerHash
                Show-Status
                if ($WithObsidian) {
                    Start-Process "obsidian://open?vault=04-knowledge-base&file=00-Painel-Cerebro"
                }
                Push-Location $hudDir
                try {
                    Write-Host "[HUD] Servindo build estatico leve em http://127.0.0.1:5173/ (Ctrl+C para fechar)..."
                    npx vite preview --host 127.0.0.1 --port 5173 --open
                } finally {
                    Pop-Location
                }
                exit 0
            }
        }
    }

    $savedHudHash = if ($hudBuiltNow -or ($null -eq $prevStamp -and (Test-Path $hudDistIndex))) { $currHudHash } elseif ($prevStamp -and $prevStamp.hud) { $prevStamp.hud } else { $currHudHash }
    Save-DeployStamp -CoreHash $currCoreHash -HudHash $savedHudHash -WorkerHash $currWorkerHash
    Show-Status
    if ($WithObsidian) {
        Start-Process "obsidian://open?vault=04-knowledge-base&file=00-Painel-Cerebro"
    }
}
