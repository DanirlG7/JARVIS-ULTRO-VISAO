# Catálogo Completo — J.A.R.V.I.S. PC Monitor 3D

Este documento reúne tudo o que compõe o projeto **Jarvis PC Monitor** — tanto a versão completa (backend Python/FastAPI + frontend modular) quanto o arquivo HTML único (`monitor-hardware.html`), listando cada animação 3D, `@keyframes`, fonte, cor, técnica anti-oscilação, coletor nativo do Windows/AMD e endpoint.

---

## 1. Arquivos do Projeto

### Cópia no repositório Jarvis Ultron
- Diretório oficial: `C:\JARVIS-ULTRO-VISAO\jarvis-pc-monitor`

| Arquivo | Função |
| --- | --- |
| `iniciar_monitor.bat` | Resolve `.venv` / Python, abre `http://127.0.0.1:8765` após 2s e inicia `app.main` |
| `README.md` | Resumo de execução, autenticação e endpoints |
| `requirements.txt` | Dependências mínimas do servidor FastAPI/Uvicorn/Pydantic |
| `app/main.py` | Servidor FastAPI + WebSocket `/ws/telemetry`, autenticação `X-Monitor-Token`/`X-API-Key` e validação estrita de `Origin` |
| `app/models.py` | Schemas Pydantic (`TelemetrySnapshot`, `GpuMetrics`, `CpuMetrics`, `MemoryMetrics`, `DiskMetrics`, `ProcessInfo`, `FilteredProcessItem`, `ProcessFilterResponse`, `CloseProcessesRequest`, `JarvisBriefing`, `AutonomyConfig`) |
| `app/collectors/amd_adl.py` | Leitura direta da RX 6600 via `C:\Windows\System32\atiadlxx.dll` (ADL2 + `DedicatedVRAMUsage_Get` com limite físico seguro) |
| `app/collectors/win32_system.py` | Coleta Win32 de CPU, RAM, discos, processos, planos de energia e VRAM por PID (`pdh.dll`) + filtro/agrupamento |
| `app/collectors/lhm_bridge.py` | Ponte opcional HTTP para `LibreHardwareMonitor` (`127.0.0.1:8085/data.json`, temp CPU + fans de gabinete) |
| `app/collectors/aggregator.py` | Combina Win32 + AMD ADL2 + LHM em um `TelemetrySnapshot` unificado |
| `app/storage.py` | Persistência SQLite (`data/jarvis_telemetry.db`), amostras a cada 10s, retenção `prune_old`, alertas e check-ins 3x/dia |
| `app/watcher.py` | Loop autônomo em background (histerese 14s, cooldown 120s, 3 check-ins diários `08:00`/`14:00`/`21:00`, geração de briefings PT-BR) |
| `app/power_actions.py` | Alternância segura de plano de energia via `powercfg /setactive` |
| `app/process_actions.py` | Classificação (`optional`/`app`/`protected`), lista rígida de proteção (Windows, driver AMD, Ollama, Docker, Postgres, Java, Node, Python) e encerramento seguro via Win32 `TerminateProcess` |
| `static/index.html` | Estrutura HTML das 5 abas usando `/static/tailwind.css` compilado localmente (sem CDN JS externo) |
| `static/tailwind.css` | Utilitários Tailwind compilados localmente para funcionamento 100% offline |
| `static/styles.css` | Tokens CSS `:root`, 4 famílias tipográficas, grid blueprint, animações 3D e regras anti-oscilação |
| `static/app.js` | WebSocket + fallback HTTP autenticados (`X-Monitor-Token`), histórico, gráfico 60fps, renderizadores 3D, filtros RAM/VRAM, fechamento 2-cliques e voz TTS |
| `tests/test_watcher_and_api.py` | Suíte `pytest` automatizada |

### Arquivo HTML único (standalone)
- No repositório: `C:\JARVIS-ULTRO-VISAO\jarvis-pc-monitor\static\monitor-hardware-standalone.html` (preview autocontido único fora do build principal do `02-web-hud`).

---

## 2. Tipografia, CSS Offline e Paleta de Cores

- **Tailwind CSS local (`static/tailwind.css`):** compilado offline via Tailwind v3 para a interface em `static/index.html`.
- **4 Google Fonts configuradas:**
  1. `Orbitron` (`600, 700, 800`) -> classe `.f-display`: marca `J.A.R.V.I.S.`, grandes KPIs e resumos numéricos (com `tabular-nums`).
  2. `Oxanium` (`500, 600, 700`) -> classe `.f-hud`: títulos dos cards, botões, menus e subtítulos HUD em caixa alta.
  3. `Plus Jakarta Sans` (`400, 500, 600, 700`) -> classe `.f-ui`: textos corridos, descrições e recomendações.
  4. `JetBrains Mono` (`400, 500, 600, 700`) -> classe `.f-mono`: MHz, RPM, Watts, MB/GB, PIDs, paths e logs.
- **Tokens `:root` (`static/styles.css` / `monitor-hardware.html`):**
  - Superfícies: `--background: #060911`, `--content: #0a0f1c`, `--card: #101624`
  - Bordas e textos: `--border: #1e293b`, `--card-border: #1e293b`, `--foreground: #f1f5f9`, `--muted-foreground: #94a3b8`
  - Destaques e status: `--primary: #3b82f6`, `--primary-foreground: #ffffff`, `--success: #22c55e`, `--warning: #eab308`, `--error: #ef4444`
  - Séries dos gráficos e rotores: `--chart-1: #60a5fa` (GPU%), `--chart-2: #f59e0b` (°C), `--chart-3: #22d3ee` (CPU%), `--chart-4: #34d399` (RAM%)
- **Fundo blueprint HUD (`.hud-grid-bg`):** dois `radial-gradient` sutis (`--chart-1` e `--primary` a 10%) sobre grade quadriculada `28px × 28px`.

---

## 3. Lista Completa de Animações, Efeitos 3D e Interações

### A. Animações CSS (`@keyframes` e `perspective` / `preserve-3d`)
1. **Reator Giroscópico 3D (`.gyro-3d`, cabeçalho):**
   - Container com `perspective: 280px` e `transform-style: preserve-3d`.
   - `.ring-x` (`@keyframes spinGyroX`, `5.5s linear infinite`): anel inclinado `rotateX(68deg)` girando no eixo `Z`.
   - `.ring-y` (`@keyframes spinGyroY`, `7.5s linear infinite`): anel inclinado `rotateY(68deg)` girando em sentido inverso (`-360deg`).
   - `.ring-z` (`@keyframes spinGyroZ`, `11s linear infinite`): anel interno tracejado (`border-style: dashed`) em rotação `360deg`.
2. **Cubo Holográfico 3D (`.holo-cube`, centro do reator):**
   - Cubo `14px × 14px` com 6 faces (`.hf`, `.hb`, `.hr`, `.hl`, `.ht`, `.hbt`) deslocadas `translateZ(7px)` nos eixos X/Y/Z.
   - Animação `@keyframes orbitCube` (`8.5s linear infinite`): combina `rotateX`, `rotateY` (`0 -> 360deg`) e `rotateZ`.
3. **Cards 3D Tilt + Brilho Parallax (`.tilt-surface` + `.depth-pop`):**
   - `transform-style: preserve-3d`, `transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1)`.
   - Conteúdo interno com `.depth-pop` (`transform: translateZ(14px)`) dando paralaxe real acima do fundo do card.
   - Pseudo-elemento `.tilt-surface::after` cria reflexo radial seguindo o mouse via `--gx`, `--gy` e `--glare-op`.
   - Listener JS `mousemove` calcula inclinação 3D (`perspective(950px) rotateX(...) rotateY(...) translateZ(6px)`).
4. **Revelação em Cascata 3D ao Trocar Aba (`.anim-enter > *`):**
   - `@keyframes cascade3d` (`0.46s cubic-bezier(0.22, 1, 0.36, 1)`): entra de `translateY(18px) rotateX(8deg) scale(0.975)` com opacidade `0 -> 1`.
   - Atraso escalonado para os 4 primeiros blocos: `0ms`, `70ms`, `140ms`, `200ms`.
   - `switchTab()` força reflow (`void v.offsetWidth`) para reexecutar a cascata ao trocar de aba.
5. **Rotores de Ventoinha 3D Proporcionais ao RPM (`.fan-3d`, `.fan-rotor`, `.fan-rotor.sm`):**
   - Container `.fan-3d` com `perspective: 240px`; rotor inclinado em `rotateX(20deg)` com 3 pás (`.blade .b1/.b2/.b3` em `0°`, `120°`, `240°`) e gradiente `--chart-2 -> --chart-1`.
   - `@keyframes spinFan` usa duração dinâmica `--fan-dur`.
   - Em JS: `rawDur = s.gpuFan > 0 ? Math.max(0.25, Math.min(2.2, 1600 / s.gpuFan)) : 0`, **quantizado** (`Math.round(rawDur * 5) / 5`) via `lastFanBucket` para evitar reinício da animação a cada pequena variação de RPM.
6. **Anéis Orbitais e Arcos Radiais SVG (`.orbit-ring`, `#arc-gpu`, `#arc-cpu`, `#arc-ram`):**
   - Anel externo tracejado gira continuamente via `.orbit-ring` (`spinGyroZ 14s linear infinite`).
   - Arcos internos usam `stroke-dasharray="276.46"` (`CIRC = 276.46`) e `stroke-dashoffset` calculado via `setArc(id, pct)`.
7. **Palco 3D da Placa-Mãe & Núcleos Pulsantes (`.iso-stage`, `.iso-board`, `.iso-layer`, `.core-cell`):**
   - `.iso-stage` aplica `perspective: 1100px`.
   - `.iso-board` inicia com `rotateX(6deg)` legível de frente e alterna via `#toggle-iso-angle` para `.iso-angled` (`rotateX(18deg) rotateY(-8deg)`).
   - Blocos Socket AM4 e PCIe x8 usam `.iso-layer` (`translateZ(16px)`) para saltar à frente do PCB.
   - Grade 3×2 de núcleos Ryzen usa `.core-cell` (`@keyframes corePulse`, `2s ease-in-out infinite`, alternando `opacity` e `scale(0.96 <-> 1.03)` com delays escalonados `0.3s` / `0.6s`).
8. **Flip Cards 3D de Hardware (`.flip-scene`, `.flip-card`, `.flip-face`, `.flip-back`):**
   - `.flip-scene` com `perspective: 1200px` e `min-height: 360px`.
   - Hover prévia inclina (`rotateY(5deg) rotateX(2.5deg)`); clique ou tecla `Enter`/`Espaço` alterna `.flipped` (`rotateY(180deg)`) em `0.72s cubic-bezier(0.22, 1, 0.36, 1)`.
   - Faces protegidas por `backface-visibility: hidden` (frente GPU/CPU; verso Clocks/Tensão e Ponte API J.A.R.V.I.S.).
9. **Mini Overlay Flutuante 3D + Dot Pulsante (`.float-hud-3d`, `.pulse-dot`):**
   - `@keyframes floatHud3d` (`5.2s ease-in-out infinite`): levitação suave combinando `perspective(950px) rotateX/rotateY` e `translateY(0 <-> -8px)`.
   - `.pulse-dot::after` (`@keyframes pulseRing`, `1.8s ease-out infinite`): anel de radar verde expansivo (`scale(0.8 -> 2.1)`).
   - `#ov-stage` alterna alinhamento (`Centro 3D`, `Topo`, `Canto`) com `transition-all duration-300`.
10. **Equalizador de 12 Threads e Barras Suaves (`.thread-bar`, `.transition-all`):**
    - `.thread-bar` anima altura (`transition: height 0.35s cubic-bezier(0.22, 1, 0.36, 1)`) reaproveitando os 12 `<div>` filhos sem reconstruir o DOM (`renderThreadsEq()`).
    - Barras de progresso em `upsertMeterGrid`, `#disk-fill` (`duration-500`) e barras RAM/VRAM reutilizam nós no DOM para deslizar sem piscar.
11. **Acessibilidade de Movimento (`@media (prefers-reduced-motion: reduce)`):**
    - Desliga animações e transições 3D automaticamente quando o sistema operacional pede movimento reduzido.

### B. Canvas 60FPS & Recursos Interativos em JS (`static/app.js`)
- **Curva Holográfica Ao Vivo (`drawHoloChart()` via `requestAnimationFrame`):**
  - 4 séries (`GPU%`, `°C`, `CPU%`, `RAM%`) desenhadas com curvas Bézier quadráticas (`quadraticCurveTo`), brilho neon (`shadowBlur = 9`), preenchimento translúcido (`globalAlpha = 0.14`), ponta com halo pulsante (`Math.sin(performance.now() / 220)`), feixe scanner horizontal (`scanPhase`), linha tracejada e tooltip no hover (`#chart-tip`), além de chips de filtro por série (`.series-chip`).
- **Modos de Visualização Seguros:** `Ao Vivo (:8765)` (WebSocket + `/api/history` + fallback `/api/status`), presets visuais sem alterar o Windows (`Repouso`, `Em Jogo`, `Estresse 100W`, `Alerta`) e **`Simulador de Carga`** com sliders de GPU/Temp/CPU.
- **Voz TTS (`SpeechSynthesisUtterance`):** lê o briefing do J.A.R.V.I.S. em `pt-BR` (`Ouvir Voz`).
- **Estabilidade Anti-Oscilação:** `tabular-nums`, larguras reservadas (`min-width` em `ch`), `contain: layout`, `truncate`/`min-w-0`, hashes de comparação (`lastEventsHash`, `lastRecsHash`, `lastBreakdownHash`, `lastHeadlineHash`, `lastMemHash`) e congelamento de lista durante leitura ou confirmação de fechamento.

---

## 4. Endpoints do Backend FastAPI (`app/main.py`)

- `GET /` — Interface web 3D (`static/index.html`)
- `GET /api/status` — Snapshot JSON completo (`TelemetrySnapshot`)
- `GET /api/history?minutes=10` — Histórico recente em memória (1 a 60 min)
- `GET /api/processes?resource=all|ram|vram|optional&sort_by=ram|vram|cpu|total&q=...&min_mb=...&group_by_app=true&limit=40` — Filtro e agrupamento de RAM/VRAM por processo + classificação de 2º plano opcional
- `POST /api/processes/close` — Encerra processos não protegidos via `close_processes_safely()` e grava evento `PROCESS_CLOSED`
- `GET /api/events` & `POST /api/events/ack` — Timeline e reconhecimento de alertas/check-ins
- `GET /api/jarvis/briefing?slot=sob_demanda|manha|tarde|noite` & `POST /api/jarvis/simulate-check/{slot}` — Resumo e simulação dos 3 check-ins diários
- `GET /api/config/autonomy` & `POST /api/config/autonomy` — Limites térmicos/RAM e alternância automática opcional de plano
- `POST /api/actions/power-plan` — Troca de plano de energia via `powercfg`
- `WS /ws/telemetry` — Stream em tempo real para o painel
