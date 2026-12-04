# scripts/setup-local.ps1
# Executar como Administrador quando aplicar firewall e tarefa agendada.
# ATENCAO (ADR-009): antes de usar -BindHost 0.0.0.0 -AllowWslInterface, execute a medicao real
# container -> worker descrita em docs/CONTRATO_WORKER_OLLAMA.md (secao 7).
param(
    [string]$BindHost = "127.0.0.1",
    [switch]$AllowWslInterface,
    [switch]$SkipFirewall,
    [switch]$SkipTask
)

$ErrorActionPreference = "Stop"
$Root = "C:\JARVIS-ULTRO-VISAO\03-local-worker"
$PythonExe = "python"

if (-not (Test-Path "$Root\.venv\Scripts\python.exe")) {
    & $PythonExe -m venv "$Root\.venv"
}

& "$Root\.venv\Scripts\pip.exe" install -r "$Root\requirements.txt"

if (-not $SkipFirewall) {
    # Remove regras antigas com mesmo nome para manter idempotencia
    Get-NetFirewallRule -DisplayName "Ultron Worker (Tailscale)" -ErrorAction SilentlyContinue | Remove-NetFirewallRule
    New-NetFirewallRule -DisplayName "Ultron Worker (Tailscale)" -Direction Inbound `
      -Protocol TCP -LocalPort 8000 -RemoteAddress 100.64.0.0/10 -Action Allow | Out-Null

    Get-NetFirewallRule -DisplayName "Ultron Worker (WSL B1)" -ErrorAction SilentlyContinue | Remove-NetFirewallRule
    if ($AllowWslInterface) {
        # Somente usar se a medicao real comprovar trafego via vEthernet (WSL*) no Plano B1 (ADR-009)
        New-NetFirewallRule -DisplayName "Ultron Worker (WSL B1)" -Direction Inbound `
          -Protocol TCP -LocalPort 8000 -InterfaceAlias "vEthernet (WSL*)" -Action Allow | Out-Null
    }
}

if (-not $SkipTask) {
    # Autostart no logon (precisa rodar na sessao do usuario para medir teclado/mouse)
    $action = New-ScheduledTaskAction -Execute "$Root\.venv\Scripts\python.exe" `
      -Argument "-m uvicorn app.main:app --host $BindHost --port 8000" -WorkingDirectory $Root
    $trigger = New-ScheduledTaskTrigger -AtLogOn
    $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
      -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero)
    Register-ScheduledTask -TaskName "UltronWorker" -Action $action -Trigger $trigger `
      -Settings $settings -Force | Out-Null
}

Write-Host "Setup concluido. BindHost=$BindHost | AllowWslInterface=$AllowWslInterface"
