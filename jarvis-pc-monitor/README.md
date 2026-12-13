# Jarvis PC Monitor (Protótipo)

Serviço local de telemetria em tempo real + vigia autônomo ("funcionário 24/7 com check-in 3x ao dia") projetado para ser embutido no projeto **Jarvis**.

## O que ele lê em tempo real hoje
- **GPU AMD Radeon (via `C:\Windows\System32\atiadlxx.dll` - ADL2):** uso %, temperatura Edge & Hotspot, VRAM usada/total, clock core/memória, RPM/% da fan, energia (W) e tensão (mV).
- **CPU & Sistema (via APIs Win32):** uso %, clock atual/base em MHz, contagem de threads, memória RAM, espaço em disco por unidade, uptime, top processos e plano de energia ativo (`powercfg`).
- **Opcional (Temperatura do Ryzen + Fans do gabinete B450M):** se você ligar o *Remote Web Server* do **LibreHardwareMonitor** em `http://127.0.0.1:8085/data.json`, o agente integra esses sensores automaticamente.

## Como rodar manualmente
```powershell
cd C:\Users\danie\.gemini\antigravity\scratch\jarvis-pc-monitor
python -m app.main
```
Depois abra `http://127.0.0.1:8765` no navegador (ou dê duplo clique em `iniciar_monitor.bat`).

## Endpoints para o Jarvis
- `GET /api/status` — Snapshot JSON completo atual
- `GET /api/jarvis/briefing?slot=sob_demanda|manha|tarde|noite` — Resumo estruturado + fala pronta em português
- `POST /api/jarvis/simulate-check/{manha|tarde|noite}` — Simula um dos 3 check-ins diários imediatamente
- `GET /api/events` — Alertas e check-ins emitidos pelo vigia autônomo
- `WS /ws/telemetry` — Stream em tempo real
