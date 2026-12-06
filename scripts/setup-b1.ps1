# scripts/setup-b1.ps1
# Configura ambiente Plano B1 no Windows 11:
# - Opcionalmente sobe docker-compose.cloud.yml + docker-compose.pc.yml
# - Configura Tailscale Funnel por allowlist publica (bloqueando /api/internal/*)
# - Registra tarefa agendada diaria UltronBackup (03:00) via Git Bash + scripts/backup.sh
param(
    [switch]$UpCompose,
    [switch]$SkipFunnel,
    [switch]$SkipBackupTask,
    [switch]$ResetFunnelOnly,
    [switch]$AllowLanHud,
    [switch]$RemoveLanHud,
    [string]$LanRemoteAddress = "LocalSubnet",
    [string]$TargetCoreUrl = "http://127.0.0.1:8080",
    [string]$BackupTime = "03:00"
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$EnvFile = Join-Path $RepoRoot ".env"
$BackupsDir = Join-Path $RepoRoot "backups"
$GitBash = "C:\Program Files\Git\bin\bash.exe"

$AllowedPublicPrefixes = @(
    "/api/health",
    "/api/auth",
    "/api/ask",
    "/api/debate",
    "/api/quotas",
    "/api/briefings",
    "/api/inbox",
    "/api/overrides",
    "/api/conversations"
)
$LanFirewallRuleName = "Ultron Core HUD (LAN Private)"

function Assert-LoopbackCoreUrl {
    param([string]$Url)
    $uri = [Uri]$Url
    if ($uri.Scheme -ne "http" -or ($uri.Host -ne "127.0.0.1" -and $uri.Host -ne "localhost")) {
        throw "TargetCoreUrl deve ser loopback HTTP local (ex.: http://127.0.0.1:8080). Recebido: $Url"
    }
}

Assert-LoopbackCoreUrl -Url $TargetCoreUrl
$NormalizedCoreUrl = $TargetCoreUrl.TrimEnd("/")

if ($ResetFunnelOnly) {
    $ts = Get-Command tailscale -ErrorAction Stop
    & $ts.Source funnel reset
    if ($LASTEXITCODE -ne 0) {
        throw "Falha ao executar 'tailscale funnel reset' (codigo $LASTEXITCODE)."
    }
    Write-Host "Tailscale Funnel resetado com sucesso."
    exit 0
}

if (-not (Test-Path $EnvFile)) {
    throw "Arquivo .env nao encontrado na raiz ($RepoRoot). Crie a partir de .env.example antes de executar."
}

if ($RemoveLanHud) {
    Get-NetFirewallRule -DisplayName $LanFirewallRuleName -ErrorAction SilentlyContinue | Remove-NetFirewallRule
    Write-Host "Regra de firewall LAN '$LanFirewallRuleName' removida (se existente)."
}

if ($AllowLanHud) {
    Write-Host "[LAN] Configurando firewall TCP 8080 restrito ao perfil Private ($LanRemoteAddress) pela ADR-014..."
    Get-NetFirewallRule -DisplayName $LanFirewallRuleName -ErrorAction SilentlyContinue | Remove-NetFirewallRule
    New-NetFirewallRule -DisplayName $LanFirewallRuleName -Direction Inbound `
        -Profile Private -Protocol TCP -LocalPort 8080 -RemoteAddress $LanRemoteAddress -Action Allow | Out-Null
    Write-Host "[LAN] Regra '$LanFirewallRuleName' aplicada (somente Private / $LanRemoteAddress). Garanta PC_CORE_BIND_IP=0.0.0.0 e CORS_ALLOWED_ORIGINS no .env."
}

if ($UpCompose) {
    $docker = Get-Command docker -ErrorAction Stop
    Push-Location $RepoRoot
    try {
        Write-Host "[1/3] Subindo stack Plano B1 (docker-compose.cloud.yml + docker-compose.pc.yml)..."
        & $docker.Source compose -f docker-compose.cloud.yml -f docker-compose.pc.yml up -d --build
        if ($LASTEXITCODE -ne 0) {
            throw "Falha ao subir stack B1 via docker compose (codigo $LASTEXITCODE)."
        }

        Write-Host "[1/3] Aguardando /api/health em $NormalizedCoreUrl/api/health..."
        $healthy = $false
        for ($i = 0; $i -lt 30; $i++) {
            try {
                $resp = Invoke-WebRequest -Uri "$NormalizedCoreUrl/api/health" -UseBasicParsing -TimeoutSec 2
                if ($resp.StatusCode -eq 200) {
                    $healthy = $true
                    break
                }
            } catch {
                Start-Sleep -Seconds 2
            }
        }
        if (-not $healthy) {
            throw "Nucleo nao respondeu 200 OK em $NormalizedCoreUrl/api/health dentro de 60s."
        }
        Write-Host "[1/3] Nucleo saudavel em $NormalizedCoreUrl."
    } finally {
        Pop-Location
    }
}

if (-not $SkipFunnel) {
    $ts = Get-Command tailscale -ErrorAction Stop
    Write-Host "[2/3] Verificando daemon Tailscale e aplicando Funnel com bloqueio de /api/internal/*..."

    $null = & $ts.Source status 2>&1
    if ($LASTEXITCODE -ne 0) {
        throw "Tailscale nao esta conectado/ativo neste host. Conecte o cliente Tailscale antes de configurar o Funnel."
    }

    & $ts.Source funnel reset
    if ($LASTEXITCODE -ne 0) {
        throw "Falha ao limpar configuracao anterior com 'tailscale funnel reset'."
    }

    foreach ($prefix in $AllowedPublicPrefixes) {
        $backendTarget = "$NormalizedCoreUrl$prefix"
        & $ts.Source funnel --bg --https=443 --set-path=$prefix $backendTarget
        if ($LASTEXITCODE -ne 0) {
            throw "Falha ao registrar Tailscale Funnel para prefixo '$prefix' (codigo $LASTEXITCODE)."
        }
    }

    $funnelJsonRaw = & $ts.Source funnel status --json 2>&1
    if ($LASTEXITCODE -ne 0) {
        throw "Falha ao inspecionar 'tailscale funnel status --json'."
    }

    $funnelObj = $funnelJsonRaw | ConvertFrom-Json
    $mountedPaths = @()
    if ($null -ne $funnelObj.Web) {
        foreach ($hostProp in $funnelObj.Web.PSObject.Properties) {
            $handlers = $hostProp.Value.Handlers
            if ($null -ne $handlers) {
                foreach ($hProp in $handlers.PSObject.Properties) {
                    $mountedPaths += $hProp.Name
                }
            }
        }
    }

    $forbidden = $mountedPaths | Where-Object { $_ -eq "/" -or $_ -like "/api/internal*" }
    if ($forbidden.Count -gt 0) {
        & $ts.Source funnel reset | Out-Null
        throw "Validacao de seguranca falhou: rota proibida detectada no Funnel ($($forbidden -join ', ')). Funnel resetado."
    }

    $normalizedMounted = $mountedPaths | ForEach-Object { $_.TrimEnd("/") }
    foreach ($prefix in $AllowedPublicPrefixes) {
        if ($normalizedMounted -notcontains $prefix) {
            throw "Validacao falhou: prefixo esperado '$prefix' nao apareceu em 'tailscale funnel status --json'."
        }
    }

    $funnelEnabled = $false
    if ($null -ne $funnelObj.AllowFunnel) {
        foreach ($afProp in $funnelObj.AllowFunnel.PSObject.Properties) {
            if ($afProp.Value -eq $true) { $funnelEnabled = $true }
        }
    }
    if (-not $funnelEnabled) {
        throw "Validacao falhou: AllowFunnel nao esta ativo em 'tailscale funnel status --json'."
    }

    Write-Host ("[2/3] Tailscale Funnel ativo (443) somente para: " + (($mountedPaths | Sort-Object) -join ", "))
    Write-Host "[2/3] Rotas /api/internal/* e / permanecem fora do Funnel (bloqueadas com 404 na borda)."
}

if (-not $SkipBackupTask) {
    Write-Host "[3/3] Configurando tarefa agendada diaria UltronBackup ($BackupTime)..."
    if (-not (Test-Path $GitBash)) {
        throw "Git Bash nao encontrado em '$GitBash'. Necessario para executar scripts/backup.sh no Windows."
    }
    if (-not (Test-Path $BackupsDir)) {
        New-Item -ItemType Directory -Path $BackupsDir -Force | Out-Null
    }

    $rcloneCmd = Get-Command rclone -ErrorAction SilentlyContinue
    if (-not $rcloneCmd -and (Test-Path "$env:LOCALAPPDATA\Microsoft\WinGet\Links\rclone.exe")) {
        $rcloneCmd = "$env:LOCALAPPDATA\Microsoft\WinGet\Links\rclone.exe"
    }
    if (-not $rcloneCmd) {
        Write-Warning "ADR-008: 'rclone' nao encontrado no PATH. Instale (ex.: winget install Rclone.Rclone) e execute 'rclone config' antes do primeiro backup agendado."
    }

    $drive = $RepoRoot.Substring(0, 1).ToLowerInvariant()
    $rest = ($RepoRoot.Substring(2) -replace "\\", "/")
    $posixRoot = "/$drive$rest"
    $bashCmd = "cd '$posixRoot' && ./scripts/backup.sh >> '$posixRoot/backups/backup.log' 2>&1"

    $action = New-ScheduledTaskAction -Execute $GitBash -Argument "-lc `"$bashCmd`"" -WorkingDirectory $RepoRoot
    $trigger = New-ScheduledTaskTrigger -Daily -At $BackupTime
    $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
        -ExecutionTimeLimit (New-TimeSpan -Minutes 30)

    Register-ScheduledTask -TaskName "UltronBackup" -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
    Write-Host "[3/3] Tarefa agendada 'UltronBackup' registrada para $BackupTime (diario)."
}

Write-Host "Setup Plano B1 concluido."
