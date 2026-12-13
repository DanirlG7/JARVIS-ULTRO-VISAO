# Jarvis PC Monitor

Serviço local de telemetria em tempo real + vigia autônomo ("funcionário 24/7 com check-in 3x ao dia") para Windows + AMD Radeon.

## O que ele lê em tempo real
- **GPU AMD Radeon (via `C:\Windows\System32\atiadlxx.dll` - ADL2):** uso %, temperatura Edge & Hotspot, VRAM dedicada (`ADL2_Adapter_DedicatedVRAMUsage_Get` com limite físico seguro), clock core/memória, RPM/% da fan, energia (W) e tensão (mV).
- **CPU & Sistema (via APIs Win32):** uso %, clock atual/base em MHz, contagem de threads, memória RAM, VRAM dedicada/compartilhada por PID (`pdh.dll`), espaço em disco por unidade, uptime, top processos e plano de energia ativo (`powercfg`).
- **Opcional (Temperatura do Ryzen + Fans do gabinete B450M):** se você ligar o *Remote Web Server* do **LibreHardwareMonitor** em `http://127.0.0.1:8085/data.json`, o agente integra esses sensores automaticamente.

## Como rodar manualmente
```powershell
cd C:\JARVIS-ULTRO-VISAO\jarvis-pc-monitor
..\03-local-worker\.venv\Scripts\python.exe -m app.main
```
Depois abra `http://127.0.0.1:8765` no navegador (ou dê duplo clique em `iniciar_monitor.bat`).

Para rodar os testes:
```powershell
Push-Location C:\JARVIS-ULTRO-VISAO\jarvis-pc-monitor
..\03-local-worker\.venv\Scripts\python.exe -m pytest -v
Pop-Location
```

## Autenticação e Endpoints
- Toda chamada em `/api/*` e `WS /ws/telemetry` exige origem loopback/permitida e `X-Monitor-Token` (injetado pela própria página `/`) ou `X-API-Key` (`MONITOR_API_KEY` / `WORKER_API_KEY`).
- `GET /` — Interface 3D offline (Tailwind CSS compilado localmente em `/static/tailwind.css`)
- `GET /api/status` — Snapshot JSON completo atual
- `GET /api/history?minutes=10` — Histórico recente em memória (1 a 60 min)
- `GET /api/processes` — Filtro/agrupamento de RAM e VRAM por processo (`all|ram|vram|optional`)
- `POST /api/processes/close` — Encerramento seguro de processos não protegidos (nunca encerra sistema, driver AMD, Python, Ollama, Docker, Postgres, Java ou Node)
- `GET /api/jarvis/briefing?slot=sob_demanda|manha|tarde|noite` — Resumo estruturado + fala pronta em português
- `POST /api/jarvis/simulate-check/{manha|tarde|noite}` — Simula um dos 3 check-ins diários imediatamente
- `GET /api/events` & `POST /api/events/ack` — Alertas e check-ins emitidos pelo vigia autônomo
- `GET /api/config/autonomy` & `POST /api/config/autonomy` — Limites térmicos/RAM e plano automático
- `POST /api/actions/power-plan` — Troca de plano de energia via `powercfg`
- `WS /ws/telemetry` — Stream em tempo real
