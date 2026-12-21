# scripts/setup-obsidian.ps1
# Configura o Cerebro Conjunto (Obsidian + 04-knowledge-base + vaults existentes do Windows):
# - Garante configuracao limpa .obsidian (Daily Notes, Templates e Anexos) em 04-knowledge-base/
# - Descobre vaults registrados em %APPDATA%\obsidian\obsidian.json
# - Opcionalmente registra 04-knowledge-base no Obsidian (-RegisterVault)
# - Opcionalmente atualiza WORKER_ALLOWED_ROOTS, OBSIDIAN_VAULT_PATHS e OBSIDIAN_WRITE_ROOT
#   em 03-local-worker/.env sem exibir nem alterar segredos (-ApplyEnv)
param(
    [switch]$RegisterVault,
    [switch]$ApplyEnv,
    [switch]$OpenObsidian,
    [switch]$RestartObsidian,
    [switch]$RestartWorker,
    [bool]$IncludeExistingVaults = $true
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$KbVault = Join-Path $RepoRoot "04-knowledge-base"
$KbVaultPosix = $KbVault -replace "\\", "/"
$WorkerDir = Join-Path $RepoRoot "03-local-worker"
$WorkerEnvFile = Join-Path $WorkerDir ".env"
$RootEnvFile = Join-Path $RepoRoot ".env"
$ObsidianConfigDir = Join-Path $env:APPDATA "obsidian"
$ObsidianRegistryPath = Join-Path $ObsidianConfigDir "obsidian.json"

if (-not (Test-Path $KbVault)) {
    throw "Pasta do vault base nao encontrada: $KbVault"
}

function Normalize-PosixPath {
    param([string]$PathValue)
    return ($PathValue.Trim() -replace "\\", "/").TrimEnd("/")
}

function Write-Utf8NoBom {
    param(
        [string]$Path,
        [string]$Content
    )
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($Path, $Content, $utf8NoBom)
}

function Strip-BomFromJsonIfPresent {
    param([string]$Path)
    if (-not (Test-Path $Path)) { return }
    $raw = [System.IO.File]::ReadAllText($Path, [System.Text.Encoding]::UTF8).TrimStart([char]0xFEFF)
    Write-Utf8NoBom -Path $Path -Content $raw
}

function Ensure-MinimalObsidianConfig {
    param([string]$VaultRoot)

    $dotObsidian = Join-Path $VaultRoot ".obsidian"
    if (-not (Test-Path $dotObsidian)) {
        New-Item -ItemType Directory -Path $dotObsidian -Force | Out-Null
    }

    $appJsonPath = Join-Path $dotObsidian "app.json"
    if (-not (Test-Path $appJsonPath)) {
        $json = @{
            newFileLocation      = "folder"
            newFileFolderPath    = "00-Entrada-e-Diario"
            attachmentFolderPath = "99-Anexos"
            useMarkdownLinks     = $false
            showLineNumber       = $true
        } | ConvertTo-Json -Depth 4
        Write-Utf8NoBom -Path $appJsonPath -Content ($json -replace "`r`n", "`n")
    } else {
        Strip-BomFromJsonIfPresent -Path $appJsonPath
    }

    $dailyJsonPath = Join-Path $dotObsidian "daily-notes.json"
    if (-not (Test-Path $dailyJsonPath)) {
        $json = @{
            format   = "YYYY-MM-DD"
            folder   = "00-Entrada-e-Diario"
            template = "99-Templates/Template-Nota-Diaria"
        } | ConvertTo-Json -Depth 4
        Write-Utf8NoBom -Path $dailyJsonPath -Content ($json -replace "`r`n", "`n")
    } else {
        Strip-BomFromJsonIfPresent -Path $dailyJsonPath
    }

    $templatesJsonPath = Join-Path $dotObsidian "templates.json"
    if (-not (Test-Path $templatesJsonPath)) {
        $json = @{
            folder     = "99-Templates"
            dateFormat = "YYYY-MM-DD"
            timeFormat = "HH:mm"
        } | ConvertTo-Json -Depth 4
        Write-Utf8NoBom -Path $templatesJsonPath -Content ($json -replace "`r`n", "`n")
    } else {
        Strip-BomFromJsonIfPresent -Path $templatesJsonPath
    }
}

function Get-RegisteredObsidianVaults {
    $found = @()
    if (-not (Test-Path $ObsidianRegistryPath)) {
        return $found
    }
    try {
        $raw = Get-Content -Path $ObsidianRegistryPath -Raw -Encoding UTF8 | ConvertFrom-Json
        if ($null -ne $raw.vaults) {
            foreach ($prop in $raw.vaults.PSObject.Properties) {
                $p = [string]$prop.Value.path
                if (-not [string]::IsNullOrWhiteSpace($p) -and (Test-Path $p)) {
                    $found += $p
                }
            }
        }
    } catch {
        Write-Warning "Nao foi possivel ler ${ObsidianRegistryPath}: $($_.Exception.Message)"
    }
    return $found
}

function Register-KbVaultInObsidian {
    if (-not (Test-Path $ObsidianConfigDir)) {
        New-Item -ItemType Directory -Path $ObsidianConfigDir -Force | Out-Null
    }
    $registry = $null
    if (Test-Path $ObsidianRegistryPath) {
        Copy-Item -Path $ObsidianRegistryPath -Destination "$ObsidianRegistryPath.bak" -Force
        $registry = Get-Content -Path $ObsidianRegistryPath -Raw -Encoding UTF8 | ConvertFrom-Json
    } else {
        $registry = [PSCustomObject]@{ vaults = [PSCustomObject]@{} }
    }
    if ($null -eq $registry.vaults) {
        $registry | Add-Member -NotePropertyName "vaults" -NotePropertyValue ([PSCustomObject]@{}) -Force
    }

    $alreadyRegistered = $false
    $targetNorm = Normalize-PosixPath $KbVault
    foreach ($prop in $registry.vaults.PSObject.Properties) {
        if ((Normalize-PosixPath ([string]$prop.Value.path)).ToLowerInvariant() -eq $targetNorm.ToLowerInvariant()) {
            $alreadyRegistered = $true
            break
        }
    }

    if (-not $alreadyRegistered) {
        $newId = ([Guid]::NewGuid().ToString("N")).Substring(0, 16)
        $ts = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
        $entry = [PSCustomObject]@{
            path = $KbVault
            ts   = $ts
        }
        $registry.vaults | Add-Member -NotePropertyName $newId -NotePropertyValue $entry -Force
        Write-Host "[OK] Vault registrado no Obsidian: $KbVault"
    } else {
        Write-Host "[OK] Vault ja estava registrado no Obsidian: $KbVault"
    }
    $registryJson = ($registry | ConvertTo-Json -Depth 6) -replace "`r`n", "`n"
    Write-Utf8NoBom -Path $ObsidianRegistryPath -Content $registryJson
}

function Set-OrMergeEnvValue {
    param(
        [System.Collections.Generic.List[string]]$Lines,
        [string]$Key,
        [string]$Value
    )
    for ($i = 0; $i -lt $Lines.Count; $i++) {
        if ($Lines[$i] -match "^\s*$([Regex]::Escape($Key))=") {
            $Lines[$i] = "$Key=$Value"
            return
        }
    }
    $Lines.Add("$Key=$Value")
}

function Merge-SemicolonPaths {
    param([string[]]$CandidatePaths)
    $list = [System.Collections.Generic.List[string]]::new()
    $seen = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)
    foreach ($raw in $CandidatePaths) {
        if ([string]::IsNullOrWhiteSpace($raw)) { continue }
        foreach ($piece in ($raw -split ";")) {
            $norm = Normalize-PosixPath $piece
            if (-not [string]::IsNullOrWhiteSpace($norm) -and $seen.Add($norm)) {
                $list.Add($norm)
            }
        }
    }
    return ($list -join ";")
}

Ensure-MinimalObsidianConfig -VaultRoot $KbVault

$discoveredVaults = @($KbVaultPosix)
if ($IncludeExistingVaults) {
    foreach ($existing in (Get-RegisteredObsidianVaults)) {
        $discoveredVaults += (Normalize-PosixPath $existing)
    }
}
$mergedVaults = Merge-SemicolonPaths -CandidatePaths $discoveredVaults

Write-Host "=== CEREBRO CONJUNTO OBSIDIAN // J.A.R.V.I.S. ==="
Write-Host "Vault principal (escrita): $KbVaultPosix"
Write-Host "Vaults detectados        : $mergedVaults"

if ($RegisterVault) {
    Register-KbVaultInObsidian
}

if ($ApplyEnv) {
    $TargetEnvFile = if (Test-Path $WorkerEnvFile) {
        $WorkerEnvFile
    } elseif (Test-Path $RootEnvFile) {
        $RootEnvFile
    } else {
        throw "Nenhum arquivo .env encontrado em $WorkerEnvFile ou $RootEnvFile. Crie a partir de .env.example antes de usar -ApplyEnv."
    }

    $lines = [System.Collections.Generic.List[string]]::new()
    $rawLines = [System.IO.File]::ReadAllText($TargetEnvFile, [System.Text.Encoding]::UTF8).TrimStart([char]0xFEFF) -split "`r?`n"
    foreach ($line in $rawLines) {
        $lines.Add($line)
    }
    while ($lines.Count -gt 0 -and [string]::IsNullOrEmpty($lines[$lines.Count - 1])) {
        $lines.RemoveAt($lines.Count - 1)
    }

    $currentAllowed = ""
    foreach ($line in $lines) {
        if ($line -match "^\s*WORKER_ALLOWED_ROOTS=(.*)$") {
            $currentAllowed = $Matches[1]
            break
        }
    }

    $mergedAllowed = Merge-SemicolonPaths -CandidatePaths @($currentAllowed, $mergedVaults)
    Set-OrMergeEnvValue -Lines $lines -Key "WORKER_ALLOWED_ROOTS" -Value $mergedAllowed
    Set-OrMergeEnvValue -Lines $lines -Key "OBSIDIAN_VAULT_PATHS" -Value $mergedVaults
    Set-OrMergeEnvValue -Lines $lines -Key "OBSIDIAN_WRITE_ROOT" -Value $KbVaultPosix

    Write-Utf8NoBom -Path $TargetEnvFile -Content (($lines -join "`n") + "`n")
    Write-Host "[OK] $TargetEnvFile atualizado sem BOM (WORKER_ALLOWED_ROOTS, OBSIDIAN_VAULT_PATHS, OBSIDIAN_WRITE_ROOT)."
}

if ($RestartWorker) {
    $task = Get-ScheduledTask -TaskName "UltronWorker" -ErrorAction SilentlyContinue
    if ($task) {
        Stop-ScheduledTask -TaskName "UltronWorker" -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 1
        Start-ScheduledTask -TaskName "UltronWorker"
        Write-Host "[OK] Tarefa agendada UltronWorker reiniciada."
    } else {
        Write-Warning "Tarefa agendada UltronWorker nao encontrada."
    }
}

if ($RestartObsidian) {
    $obsProcs = Get-Process -Name "Obsidian" -ErrorAction SilentlyContinue
    if ($obsProcs) {
        $obsProcs | Stop-Process -Force -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 1
        Write-Host "[OK] Obsidian encerrado para recarregar obsidian.json."
    }
}

if ($OpenObsidian) {
    $vaultName = Split-Path -Leaf $KbVault
    $uri = "obsidian://open?vault=$([Uri]::EscapeDataString($vaultName))&file=$([Uri]::EscapeDataString('00-Painel-Cerebro'))"
    Start-Process $uri
    Write-Host "[OK] Abrindo vault '$vaultName' (00-Painel-Cerebro.md) no Obsidian..."
}
