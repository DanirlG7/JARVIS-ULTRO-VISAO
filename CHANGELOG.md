# Changelog

Todas as mudanças relevantes e entregas deste projeto serão documentadas neste arquivo.

## [0.15.4] - 2026-12-22
### Adicionado (Sprint 7 — Unificação de Componentes IA no Chat `sprint/7-frontend`)
- **Compositor Inteligente (`02-web-hud/src/components/chat/PromptExtras.tsx` & `ruixen-moon-chat.tsx`):**
  - Menu de comandos rápidos `/` (`/resumo`, `/codigo`, `/finops`, `/obsidian`, `/plano`) com navegação por teclado (`↑`/`↓`/`↵`/`Esc`), `CommandPill` removível, suporte a drag-and-drop e `Ctrl+V` de arquivos/imagens com `AttachmentChip`, recuperação da última mensagem via `↑`, barras de esforço (`EffortBars`), botão **Enviar ↔ Parar** (`Esc`) e medidor de janela de contexto (`ContextMeterPill`) com breakdown e botão `Comprimir memória`.
- **Execução & Pensamento (`02-web-hud/src/components/chat/AgentExecutionCard.tsx` & `MessageList.tsx`):**
  - Unificados `AIPlan`, `AITodo` e `AIStackTrace` em `AgentExecutionCard` (barra segmentada na cor da persona, etapas numeradas com status, bloco de erro detalhado e confirmações ADR-019) + `LiveThinkingPlan` durante o envio.
- **Verificação:** `tsc -b && vite build` limpo e `10/10` testes Vitest passando.

## [0.15.3] - 2026-12-22
### Alterado (Sprint 7 — Títulos em Partículas/Moléculas em Todos os Módulos `sprint/7-frontend`)
- **`ParticleTitle` (`02-web-hud/src/components/ui/ParticleTitle.tsx`):** adicionado suporte a `as="h1" | "h2"` e modo `compact` (amostragem `1px` e padding reduzido) com `opacity: 0` no texto base, mantendo acessibilidade e nitidez nos cabeçalhos de módulo.
- **Cabeçalhos Unificados (`ModuleShell.tsx`, `JarvisFilesModule.tsx`):** todos os módulos inline — incluindo `Monitor do PC` (`AMD Ryzen 5 5600 · Radeon RX 6600` no HUD 3D), `Organizador de Arquivos`, `JarvisOpsModules`, `UltronModules` e `VisaoModules` — agora usam `ParticleTitle` com a cor da persona ativa.
- **Verificação:** `tsc -b && vite build` limpo e `9/9` testes Vitest passando.

## [0.15.2] - 2026-12-22
### Alterado (Sprint 7 — Organizador Inteligente 1:1 no módulo inline `sprint/7-frontend`, `ADR-027`)
- **`Organizador de Arquivos` (`02-web-hud/src/components/modules/JarvisFilesModule.tsx` + `organizer/`):** portado integralmente o design e as funções do `jarvis-organizador` (10 abas, ações Simular/Aplicar/Desfazer/Auto, confirmação obrigatória, donut A-Z, Telemetria SSD 80%, Raio-X C:, Apps, Nuvem/Vigia, Duplicados + Lixeira, Histórico + rollback).
- **Proxy & API (`vite.config.ts`, `.env.example`, `src/api/organizer.ts`):** proxy `/organizer` -> `127.0.0.1:8775` e cliente tipado com token de sessão `X-Organizer-Token`, tratamento de 503 e estado offline.
- **Layout:** cabeçalho/abas fixos e corpo com scroll interno dentro do chat.
- **Verificação:** `9/9` testes Vitest, `tsc -b && vite build` limpo.

## [0.15.1] - 2026-12-22
### Alterado (Sprint 7 — Restauração dos Designs Originais 3D & Cockpit nos Módulos Inline `sprint/7-frontend`)
- **Design System & Componentes Compartilhados (`02-web-hud/index.html`, `src/index.css`, `src/context/PersonaThemeContext.tsx`, `src/components/cockpit/`):**
  - Restauradas as 4 fontes originais (`Orbitron`, `Oxanium`, `Plus Jakarta Sans`, `JetBrains Mono`), tokens CSS por persona (`--primary` em `JARVIS`/`ULTRON`/`VISAO`, `--card`, `--content`, `--chart-1..6`), classes `.hud-heading`, `.hud-eyebrow`, `.hud-card-title`, `.tilt-surface`, `.flow-card`, `.gauge-arc`, `.storage-beam`, `.pulse-dot`, além dos componentes `HoloCube`, `GyroReactor` e `StatusPill`.
- **`Monitor do PC` (`02-web-hud/src/components/modules/JarvisMonitorModule.tsx` & `monitorData.ts`):**
  - Portado fielmente o HUD 3D de telemetria de `jarvis-pc-monitor/static/` (`GyroReactor`, 5 abas `HUD Geral 3D`, `Sensores & Palco 3D` com placa-mãe isométrica e 2 Flip Cards 3D, `Filtro RAM & VRAM`, `Vigia 3x/Dia` e `Mini Overlay 3D` flutuante), canvas 60fps `Curva Holográfica Ao Vivo`, equalizador de 12 threads, leitura por voz (`speechSynthesis`), presets `Repouso`/`Em Jogo`/`Estresse 100W`/`Alerta`, `Simulador de Carga` e aviso explícito quando `:8765` está offline (`PREVIEW · :8765 OFFLINE`).
- **Módulos Cockpit (`JarvisFilesModule`, `JarvisOpsModules`, `UltronModules`, `VisaoModules` & `api/client.ts` / `api/monitor.ts`):**
  - Portados integralmente os layouts, KPI strips e fluxos originais da Sprint 6 (`f26ddee` / `6ddecac~1`): gauge semicircular `TETO BURN RATE 80%` + Telemetria Telegram/Cotas em `FinOps & Cotas`, cards 3 colunas da `Arena de Debate`, `Briefings (06:30 / 22:30 Cuiabá) & Inbox`, `Rotina Fixa (Cuiabá)`, `Cérebro Conjunto // Obsidian & pgvector`, `Perfil Operacional & Cérebro` e `Organizador de Arquivos`.
- **Verificação:** `02-web-hud` (**`8/8` testes Vitest**, `tsc -b && vite build` limpo em `3.59s`, e inspeção visual ao vivo em `http://127.0.0.1:5173/` em `1440x820` sem barra vertical e sem erros de console JS).

## [0.15.0] - 2026-12-22
### Adicionado (Sprint 7 — Módulos Inline por Persona no `RuixenMoonChat` `sprint/7-frontend`, `ADR-026`)
- **Módulos Funcionais por Agente (`02-web-hud/src/components/modules/` & `ruixen-moon-chat.tsx`):**
  - Substituídos os chips fixos de preenchimento de *prompt* por chips dinâmicos da persona selecionada abaixo do compositor, abrindo módulos operacionais diretamente **inline no centro da tela** (`ModuleShell` com scroll interno e zero barra de rolagem vertical em `1440x820`, via `App.tsx`) sem disparar mensagens para `/api/ask` e fechando automaticamente ao trocar para uma persona incompatível ou iniciar conversa/envio.
  - **`J.A.R.V.I.S.`:** `Monitor do PC` (`JarvisMonitorModule` com telemetria ao vivo CPU/GPU RX 6600, Edge/Hotspot, RAM, discos, planos de energia, alertas e encerramento seguro de processos opcionais via `jarvis-pc-monitor`), `Organizador de Arquivos` (`JarvisFilesModule` com descoberta automática da primeira raiz permitida em `WORKER_ALLOWED_ROOTS`, navegação, preview, atalho Windows Explorer e faxina `FILE_JANITOR` em simulação `dry_run=true` com segunda confirmação para quarentena real) e `JarvisOpsModules` (`Radar de Urgências`, `Briefings & Inbox` + Backups, `Rotinas & Gmail`).
  - **`U.L.T.R.O.N.` (`UltronModules`):** `FinOps & Cotas`, `Arena de Debate`, `Overrides & Cobranças` e `Fábrica de Código` (`CODE_FACTORY` + relatórios).
  - **`V.I.S.Ã.O.` (`VisaoModules`):** `Vaults Obsidian`, `Busca RAG`, `Lições & Preferências` e `Perfis & Memória`.
- **Integrações & Proxy (`02-web-hud/vite.config.ts`, `.env.example`, `src/api/client.ts`, `src/api/monitor.ts`):**
  - Adicionado proxy `/monitor` (`VITE_MONITOR_TARGET=http://127.0.0.1:8765`, removendo `Origin`) e cliente tipado `monitorApi` com leitura automática de `<meta name="monitor-token">` e estado gracioso `MonitorOfflineError`.
  - Expandido `hudApi` em `src/api/client.ts` para todos os endpoints REST do `01-cloud-core` usados pelos novos módulos.
- **Verificação:** `02-web-hud` (**`8/8` testes Vitest**, `tsc -b && vite build` limpo em `4s` e inspeção visual ao vivo em `http://127.0.0.1:5173/` nas 3 personas + abertura direta do `Organizador de Arquivos` em `04-knowledge-base` com HTTP 200 OK).

## [0.14.6] - 2026-12-22
### Ajustado (Sprint 7 — Layout Centralizado de Partículas e Chat Abaixado `sprint/7-frontend`)
- **Composição da Tela Hero (`02-web-hud/src/components/ui/ruixen-moon-chat.tsx`, `particle-sphere.tsx`, `moon-horizon.tsx`, `PersonaThemeContext.tsx`, `index.html`):**
  - Removido o sufixo `AI` dos títulos (`J.A.R.V.I.S.`, `U.L.T.R.O.N.`, `V.I.S.Ã.O.`) e retirado o subtítulo de texto abaixo do título na tela inicial.
  - Centralizados o título e a esfera `ParticleSphere` (`centerY = 0.38`, `sphereRadius = 0.28`) no centro da viewport sobre o horizonte lunar, enquanto o compositor, alertas e chips de atalhos rápidos passaram para a parte inferior com encaixe exato em `100vh` (sem barra de rolagem vertical em `1440x820`).
- **Verificação:** `02-web-hud` (`6/6` testes Vitest, `tsc -b && vite build` e inspeção visual ao vivo em `http://127.0.0.1:5173/`).

## [0.14.5] - 2026-12-21
### Otimizado (Sprint 7 — Título Unificado ao Enxame Nanorrobô `sprint/7-frontend`)
- **Coesão Visual (`02-web-hud/src/components/ui/ParticleTitle.tsx`, `particle-sphere.tsx`, `particle-utils.ts`):**
  - Unificado `ParticleTitle` ao mesmo material, paleta de 3 tons por persona, composição aditiva (`lighter`), rastro suave (`destination-out`), micro-vibração nanorrobô, cintilação metálica em cruz e interação com o cursor do `ParticleSphere`.
  - Extraídos os utilitários compartilhados (`seededRandom`, `lerpChannel`, `lerpRgb`) para `02-web-hud/src/components/ui/particle-utils.ts`.
- **Verificação:** `02-web-hud` (`6/6` testes Vitest, `tsc -b && vite build` e inspeção visual ao vivo em `http://127.0.0.1:5173/` com mouse sweep e troca nas 3 personas).

## [0.14.4] - 2026-12-21
### Otimizado (Sprint 7 — Título em Metal Líquido Cromado `ParticleTitle` `sprint/7-frontend`)
- **Animação Cromada (`02-web-hud/src/components/ui/ParticleTitle.tsx` & `ruixen-moon-chat.tsx`):**
  - Atualizado `ParticleTitle` para formar as letras em partículas (`FORM=2.8s`), fundir em metal líquido prateado ondulante com reflexo da cor do agente (`SOLIDIFY=2.4s`), estabilizar com brilho lento periódico (`SHINE_EVERY=12s`) e rebobinar o título anterior ao trocar de persona (`REWIND=1.2s`).
  - Adicionado `key={heroSessionKey}` em `<ParticleTitle />` dentro de `RuixenMoonChat` para reiniciar direto na formação quando o usuário acionar `"Nova conversa"`.
- **Verificação:** `02-web-hud` (`6/6` testes Vitest, `tsc -b && vite build` e inspeção visual ao vivo em `http://127.0.0.1:5173/` nas 3 personas + reinício por `"Nova conversa"`).

## [0.14.3] - 2026-12-21
### Adicionado (Sprint 7 — Título Animado por Partículas `ParticleTitle` `sprint/7-frontend`)
- **Título Hero (`02-web-hud/src/components/ui/ParticleTitle.tsx` & `ruixen-moon-chat.tsx`):**
  - Adicionado componente `ParticleTitle` com animação cíclica de formação por partículas (quique `BOUNCE=1.8s`, efeito balão `0.12` durante `HOLD=4s`, rebobinagem rápida `REWIND=0.7s` com rastro por `destination-out` e cor `theme.particleColors.highlight` adaptada por persona).
  - Integrado ao título principal de `RuixenMoonChat` preservando o `<h1>` no layout e leitores de tela, com guarda para `prefers-reduced-motion` e `document.fonts?.ready`.
- **Verificação:** `02-web-hud` (`6/6` testes Vitest, `tsc -b && vite build` e inspeção visual ao vivo em `http://127.0.0.1:5173/` para `J.A.R.V.I.S. AI`, `U.L.T.R.O.N. AI` e `V.I.S.Ã.O. AI`).

## [0.14.2] - 2026-12-21
### Otimizado (Sprint 7 — Enxames Nanorrobô no `ParticleSphere` `sprint/7-frontend`)
- **Visual e Física (`02-web-hud/src/components/ui/particle-sphere.tsx`):**
  - Elevada a densidade para `3.500` partículas no desktop (`2.000` em `< 768px` para fluidez em celular) agrupadas em `28` enxames orbitais (`65%` em enxame).
  - Adicionado rastro suave (`destination-out` com `rgba(0, 0, 0, 0.38)` + `lighter`), onda orgânica composta (`wave`) e renderização quadrada estilo nanorrobô com micro-jitter (`jx`/`jy`) e reflexo metálico cintilante em cruz.
- **Verificação:** `02-web-hud` (`6/6` testes Vitest, `tsc -b && vite build` e inspeção visual ao vivo em `http://127.0.0.1:5173/` nas 3 personas).

## [0.14.1] - 2026-12-21
### Alterado (Sprint 7 — Acesso Local Direto sem Usuário/Senha `sprint/7-frontend`, `ADR-025`)
- **Frontend `02-web-hud/`:**
  - Removida integralmente a tela de login (`src/pages/LoginPage.tsx`), o gate de sessão em `src/App.tsx`, os fluxos de `login`/`logout` em `AuthContext.tsx` e `api/client.ts` e o botão `Sair` em `SidebarPanel.tsx`.
  - `RuixenMoonChat` abre direto no chat e mantém o aviso gracioso de `Núcleo inacessível` com botão `Reconectar` (além de alerta orientando rebuild caso um container antigo responda `401`).
- **Backend `01-cloud-core/` & Plano B1 (`docker-compose.pc.yml`, `.env.example`):**
  - Adicionada configuração `app.security.hud-auth-enabled` (`HUD_AUTH_ENABLED`, padrão `true` em `application.yml` e Oracle; `false` por padrão em `docker-compose.pc.yml`), permitindo acesso local direto sem JWT em `127.0.0.1` mantendo proteção para `Tailscale-Funnel-Request`, `/api/internal/**` (`X-API-Key`) e hardening `404`.
- **Verificação:** `01-cloud-core` (**`123/123` testes Java** incluindo `LocalPasswordlessModeIntegrationTest`), `02-web-hud` (**`6/6` testes Vitest** + `tsc -b && vite build`) e `docker compose --env-file .env.example -f docker-compose.cloud.yml -f docker-compose.pc.yml config --services` OK.

## [0.14.0] - 2026-12-21
### Adicionado (Sprint 7 — Base do Frontend Conversacional `sprint/7-frontend`, `ADR-024`)
- **Frontend Local `02-web-hud/` (Vite 5 + React 18 + TypeScript + Tailwind CSS, sem Vercel):**
  - Registrada `ADR-024` em [docs/DECISOES.md](docs/DECISOES.md) retomando o módulo `02-web-hud/` estritamente local (`127.0.0.1:5173`) com proxy Vite removendo `Origin` para `http://127.0.0.1:8080` (`ADR-016`) e alias `@/*`.
  - Base visual **Ruixen Moon Chat** (`src/components/ui/ruixen-moon-chat.tsx` + `moon-horizon.tsx` + `particle-sphere.tsx`): fundo `#000000`, horizonte lunar e esfera de partículas 3D interativa reativa ao mouse com paleta dinâmica por persona (`JARVIS`, `ULTRON`, `VISAO`), caixa de prompt flutuante auto-expansível, anexo local de arquivo texto, ditado por voz (`Whisper` bloqueado com modo `Local` ativo) e 2 fileiras de atalhos rápidos.
  - Autenticação JWT (`src/pages/LoginPage.tsx` + `AuthContext.tsx`) com estado gracioso de `Núcleo offline`, barra lateral retrátil (`src/components/SidebarPanel.tsx`) exibindo conversas (`/api/conversations`) e status em tempo real do PC + cotas (`/api/quotas`), além de renderização de mensagens (`src/components/MessageList.tsx`) com suporte a `manual-handoff`, compressão de memória e cartões `CONFIRMATION_REQUIRED`.
- **Verificação:** `02-web-hud` (`npm test` com **`7/7` testes Vitest**, `tsc -b && vite build` e inspeção visual ao vivo em `http://127.0.0.1:5173/`).

## [0.12.3] - 2026-12-13
### Otimizado / Adicionado (Desempenho Adaptativo B1 e Modo Jogo — `sprint/6-jarvis-brain-v5`, `ADR-020`)
- **Memória e VM (`C:\Users\danie\.wslconfig`, `.wslconfig.template`, `docker-compose.pc.yml`, `application.yml`):**
  - WSL2 reduzido de `4 GB` / `4` vCPUs para `memory=1536MB`, `processors=2`, `swap=1GB`, `autoMemoryReclaim=gradual` e `pageReporting=true` (devolve RAM ociosa ao Windows automaticamente mantendo folga sobre os `896 MB` máximos dos containers).
  - `docker-compose.pc.yml` limita `postgres` (`mem_limit: 256m`, `shared_buffers=64MB`, `max_connections=20`) e `cloud-core` (`mem_limit: 640m`, `-Xms128m -Xmx448m -XX:MaxMetaspaceSize=160m`, Tomcat `24` threads, Hikari `6` conexões); `UrgencyRadarJob.java` pula varreduras periódicas quando Telegram não está configurado.
- **Governador Adaptativo e IA Local Sob Demanda (`03-local-worker`):**
  - `resource_governor.py` acelera varredura para `2s`, amplia `GAME_EXES` apenas com jogos reais (sem *launchers* residentes como `upc.exe`), detecta aplicações em **tela cheia** exclusiva/*borderless*, adiciona histerese pós-jogo de `45s` (`GAME_COOLDOWN_SECONDS`), adiciona `antigravity.exe`/`cursor.exe` em `IDES` e aplica guarda `LOW_RAM` (`WORKER_LOW_RAM_MB=1800`) pausando tarefas pesadas automáticas de fila em `IDLE`.
  - `ollama_proxy.py` usa `keep_alive` dinâmico em `/api/generate` (`60s` padrão; `20s` sob pressão de RAM); `rag_indexer.py` descarrega embedding (`keep_alive: 0`) após indexar; `GET /state` expõe telemetria de RAM/cooldown/keep_alive preservando `/health`.
- **Alternância e Limpeza:** criado `scripts/modo-jogo.ps1` (`-Mode Jogo | Trabalho | Status`, `-Build`, `-WithHudPreview` abrindo automático `--open`) e removido o modelo exploratório `qwen3:8b` (`5,2 GB` livres no disco).
- **Verificação:** `docker compose --env-file .env.example config --services` OK (`postgres`, `cloud-core`), `03-local-worker` (**`35/35` pytest**), `02-web-hud` (**`tsc -b && vite build`** + **`8/8` Vitest**) e `01-cloud-core` (**`114/114` Java** em `.\mvnw.cmd -o clean package`).

## [0.12.2] - 2026-12-11
### Adicionado / Evoluído (Sprint 6 — Etapa 2B `sprint/6-jarvis-brain-v5`, `ADR-019`)
- **Isolamento XML e Prompt Unificado `Flyway V5` (`01-cloud-core`):**
  - `PersonaContextBuilder.java` passa a separar `user_preferences` de `<dados_operacionais_somente_leitura>` em bloco próprio `<licoes_e_preferencias_aprendidas>`, com reforço de precedência da segurança e ampliação de `stripControlTags`/`stripPassiveBlocksAndControlTags`.
  - Nova migração `V5__jarvis_brain_v5.sql` sincronizada com `PersonaProfileService.java` e `prompts/jarvis.md`: adota `[clock_cuiaba]`, formato `ALERTA:`, resposta explícita `"Nao tenho essa informacao"`, seções `AUTONOMIA`, `APRENDIZADO`, `SEGURANCA` (`OPCAO A`) e limite de 1 frase de sarcasmo.
- **Travas de Código e Confirmação Explícita (`ControlledToolExecutor` + HUD):**
  - `ControlledToolExecutor.java` bloqueia execução automática de `FILE_JANITOR` com `dry_run=false` e de `run_safe_shortcut` vindos de `<tool_call>`, retornando `CONFIRMATION_REQUIRED` com payload estruturado; `FILE_JANITOR` automático do chat força `dry_run=true`.
  - `02-web-hud/src/pages/HomeChatPage.tsx` passa a renderizar botões explícitos (`Simular (dry_run)`, `Confirmar Execucao Real`, `Confirmar e Executar`, `Recusar`) acionando as rotas JWT `/api/worker/shortcuts/run` e `/api/worker/tasks` apenas após clique do usuário.
- **Cálculos Prontos e Aprendizado Contínuo (`0` chamadas extras de IA):**
  - `InboxAndBackupContextContributor.java` entrega contagens `48h`/`72h`/atrasados, contagem regressiva exata por item em modo local (`ATRASADO`/`VENCE EM`) e idade em horas (`stale36h`) do último backup.
  - `NodeAndQuotaContextContributor.java` lista provedores `FREE_POOL` em `COOLDOWN` ou `>= 70%` (`BURN>=80%`); `OverridesContextContributor.java` restringe `flagSarcasmoCirurgico=ATIVO` a `failedCount > 0`.
  - `UserPreferenceService.java` sanitiza blocos passivos antes do regex e captura correções em linguagem natural (`"errado, ..."`, `"não faça..."`, `"da próxima vez..."`) como `INFERRED` (`0.60`), reforçando a cada repetição.
- **Verificação:** `01-cloud-core` (`.\mvnw.cmd -o clean package`) com **`113/113` testes Java passando**; `02-web-hud` (`tsc -b && vite build` PWA + Vitest) com **`8/8` testes passando**; `03-local-worker` com **`33/33` testes pytest passando**; aplicação ao vivo da `V5` no Docker/Postgres 16 real pendente de rebuild pelo usuário (Regra 2).

## [0.12.1] - 2026-12-11
### Corrigido (Revisão e hardening da `sprint/6-autonomia-apis`)
- **Contratos HUD <-> Backend/Worker:** corrigidos `AudioTranscriptionResult` (`provider`/`model`) e `runGmailTriage` (`maxResults`/`query`) em `02-web-hud/src/api/client.ts`; `QuotasPage.tsx` agora envia `project_dir`, `project_name` e `prompt` para `CODE_FACTORY` (e `poller.py` passa a aceitar também `target_dir` com fallback de `prompt`).
- **Segurança, CORS e Privacidade:** adicionada permissão CORS para `PATCH` em `SecurityConfig.java`; `ControlledToolExecutor.handleSavePreference` passa a herdar `sensitiveAllowed`; `PersonaContextBuilder` amplia `stripControlTags` e especifica o payload de `enqueue_worker_task`; `AiExecutionService` persiste resumo das ações executadas em `chat_messages`; `MemoryCompressorService` e `ControlledToolExecutor` passam a registrar chamadas Ollama locais no `ai_token_ledger`.
- **Estabilidade do RAG & Worker Python:** `KnowledgeRagService` corrige contagem dupla de falhas e limpa chunks órfãos quando arquivos encolhem ou esvaziam; `rag_indexer.py` resolve `filePath` relativo à raiz `04-knowledge-base`; `files_and_shortcuts.py` lê arquivos por faixa de bytes (evitando carregar arquivos grandes em RAM) e trata `ValueError -> 400` em `run_safe_shortcut`; `poller.py` marca `FAILED` caso `/requeue` retorne erro HTTP `>= 400`; `HomeChatPage.tsx` e `JarvisProfilePage.tsx` sincronizam RAG com modo sensível e tratam falhas de preferências.
- **Verificação:** `01-cloud-core` (`.\mvnw.cmd -o clean package`) com **`110/110` testes Java passando**; `03-local-worker` com **`33/33` testes pytest passando**; `02-web-hud` (`tsc -b && vite build` PWA + Vitest) com **`7/7` testes passando**.

## [0.12.0] - 2026-12-10
### Adicionado / Validado (Sprint 6 — Etapa 2 `sprint/6-autonomia-apis`, `ADR-018`)
- **`ADR-018` ([docs/DECISOES.md](docs/DECISOES.md)) & Contrato Worker ([docs/CONTRATO_WORKER_OLLAMA.md](docs/CONTRATO_WORKER_OLLAMA.md) Seção 8):** formalizadas as integrações Groq (`LLM` + `whisper-large-v3-turbo`), Gmail *read-only* no Ollama local (`ADR-011`), allowlist *fail-closed* `WORKER_ALLOWED_ROOTS`, `requeue` de fila e schema Flyway `V4`, mantendo APK/celular adiado para Etapa 3.
- **APIs Externas e Voz (`01-cloud-core`):**
  - `OpenAiCompatibleClient` implementando `AiClient` para `groq:*` (`/chat/completions`) e transcrição de áudio `whisper-large-v3-turbo` (`/audio/transcriptions`), somado a `AudioController` (`POST /api/audio/transcribe`, limite `10 MB`, `2000 RPD`/`20 RPM`, bloqueado em `503` se `sensitive=true` e excluído do roteamento de chat no `ResourceQuotaGovernor`).
  - Pacote `com.danirlg7.core.integrations.gmail`: `GmailClient`, `GmailTriageService`, `GmailTriageJob`, `GmailController` (`GET /api/integrations/gmail/status`, `POST /api/integrations/gmail/triage`) com classificação estritamente local no `LocalWorkerOllamaClient` e auditoria deduplicada em `gmail_triage_log`.
- **Autonomia Segura no PC (`03-local-worker` + Ponte Cloud):**
  - Novos módulos `security_paths.py`, `files_and_shortcuts.py`, `rag_indexer.py` e rotas `/files/list`, `/files/read` (PDF stdlib + tetos), `/shortcuts/run` (sem `shell=True`), além de validação de `WORKER_ALLOWED_ROOTS` + síntese `CODE_FACTORY` + `POST /api/internal/tasks/{id}/requeue` quando o PC muda para `GAMING`/`ECO`.
  - No `01-cloud-core`: `LocalWorkerActionClient`, `WorkerAutonomyController` (`/api/worker/{files/list,files/read,shortcuts/run,tasks}`, `/api/projects/reports`) e `InternalController` (`result_json` + criação automática de `ProjectReport` e `POST /api/internal/rag/upsert`).
- **Migração `V4__autonomia_preferencias_rag.sql` e Tríade Proativa:**
  - `ControlledToolExecutor` (até 3 ações validadas/turno sem expor arquivos locais ao `FREE_POOL`), `UserPreferenceService` + `PreferenceController` (`/api/preferences/**`), `UrgencyRadarService` + `UrgencyRadarJob` + `RadarController` (`GET /api/radar`), `FinOpsLedgerService` + `FinOpsLedgerContextContributor` + Arena com contexto operacional (`ai_token_ledger` 24h/7d + `project_reports`), e **V.I.S.Ã.O.** (`MemoryCompressorService` + `POST /api/conversations/{id}/compress` + `KnowledgeRagService`/`RagController` `pgvector` HNSW `SENSITIVE_LOCAL_ONLY`).
- **Atualizações no `02-web-hud/`:** `UrgencyRadarBanner.tsx`, gravação de áudio Whisper + toggle RAG + botão "Comprimir Memória" + pills de `actionsExecuted` em `HomeChatPage.tsx`, gestão de `user_preferences` e busca/reindexação RAG em `JarvisProfilePage.tsx`, painel `FinOps` real + Fila/Pastas/Atalhos em `QuotasPage.tsx` e triagem Gmail em `BriefingsInboxPage.tsx`.
- **Verificação:** `01-cloud-core` (`.\mvnw.cmd -o clean package`) com **`108/108` testes Java passando**; `03-local-worker` com **`33/33` testes pytest passando**; `02-web-hud` (`tsc -b && vite build` PWA + Vitest) com **`7/7` testes passando**; `docker compose --env-file .env.example config --services` validado nos manifests cloud e B1.

## [0.11.0] - 2026-12-06
### Adicionado / Validado (Sprint 6 — `sprint/6-jarvis-core`, Módulo J.A.R.V.I.S. Completo + Flyway + `ADR-017`)
- **`ADR-017` ([docs/DECISOES.md](docs/DECISOES.md)):** formalizada a adoção do **Flyway** (`flyway-core` + `flyway-database-postgresql`) congelando `scripts/init.sql` como `V1__baseline_init.sql` com `baseline-on-migrate=true` e `validate-on-migrate=true` (preservando `ddl-auto: validate` e o volume `ultron-db`), a migração `V2`, o SPI de contexto com isolamento de privacidade e o desvio controlado em `scripts/backup.sh` (`Regra 3`).
- **Migrações Flyway (`01-cloud-core/src/main/resources/db/migration/`):**
  - `V1__baseline_init.sql`: baseline congelado de `scripts/init.sql`.
  - `V2__jarvis_profiles_routines_backups.sql` + `V3__jarvis_free_agent_no_trael.sql`: tabela `persona_profiles` (semeada com `jarvis`, `ultron` e `visao`; atualizada na `V3` para tornar `jarvis` agente livre/proativo focado em urgências sem vínculo nem rotina fixa de emprego), `daily_routines` (`UNIC` + `BACKUP` na `V3`, com `TRAEL` removida) e `backup_history`.
- **Cérebro Modular, Memória Real e Hiperparâmetros (`01-cloud-core`):**
  - Novo pacote `com.danirlg7.core.persona`: `PersonaProfile`, `PersonaProfileService`, `ContextContributor` (SPI com 5 contribuintes: relógio Cuiabá, rotina do dia, telemetria PC/cotas, inbox/backups e overrides), `PersonaContextBuilder` (filtro `SAFE_METADATA` vs `SENSITIVE_LOCAL_ONLY` + proteção anti-*prompt injection* `<dados_operacionais_somente_leitura>` + memória cronológica multi-turno `<historico_conversa_somente_leitura>`) e `UnifiedPersonaResolver` (`@ultron`/`@visao`/`@jarvis` no mesmo fio).
  - `AiCallOptions` (`temperature`, `maxOutputTokens`) repassado ao `GeminiClient` (`generationConfig`) e ao `LocalWorkerOllamaClient` (`options.temperature`/`num_predict`, compatível com `03-local-worker` sem alterar código da Sprint 3).
  - `AiExecutionService.ask(...)` enriquecido com perfil do banco, memória conversacional real e `sensitiveByDefault` *fail-closed*; `BriefingService` sem o corte artificial de 6 linhas, combinando rotina fixa, prazos/faturas próximos da inbox, estado do PC/worker, cotas, overrides e `backup_history`.
  - Novos endpoints: `PersonaController` (`/api/personas/**`), `RoutineController` (`/api/routines/**`, `/api/routines/today`), `GET /api/backups`, `POST /api/internal/backups` (`X-API-Key` em `@Order(1)` com chamada não bloqueante em `scripts/backup.sh`) e `allowPersonaHandoff` em `POST /api/ask`.
- **Atualizações no `02-web-hud/`:** aba `Perfil J.A.R.V.I.S.` (`JarvisProfilePage.tsx`) para editar/restaurar prompt, temperatura, max tokens, complexidade/sensível padrão, estilo e ficha `user_context`; gestão de rotina diária e exibição de `backup_history` em `BriefingsInboxPage.tsx`; atalhos `@ultron`/`@visao` e balões coloridos por `msg.persona` no `HomeChatPage.tsx`.
- **Verificação:** `.\mvnw.cmd -o clean package` com **`89/89` testes Java passando**; `02-web-hud`: `tsc -b && vite build` (PWA OK) + **`5/5` testes Vitest passando**; `scripts/backup.sh` validado via Git Bash (`-n` e `--dry-run --local-only --env-file .env.example`); e **validação ao vivo em PostgreSQL `16.16` (`pgvector/pgvector:pg16` temporário)** confirmando `init.sql` + Flyway `baselineOnMigrate=true` (`V1`) + `V2` + `V3` + Hibernate `ddl-auto: validate` (`HTTP 200 /api/health`, `jarvis` atualizado e `TRAEL` removida de `daily_routines`).

## [0.10.0] - 2026-12-06
### Adicionado / Validado (Sprint 5B — `sprint/5-hud-frontend`, `LocalWorkerOllamaClient` + `02-web-hud/` + `ADR-016`)
- **`LocalWorkerOllamaClient` (`01-cloud-core/ai/`, `ADR-010`, `ADR-011`, `ADR-016`):** implementado cliente HTTP autenticado com `X-API-Key` para `POST ${LOCAL_WORKER_URL}/ollama/generate` e `/ollama/embed` (`AiEmbeddingResult`), com allowlist estrita (`qwen2.5-coder:7b` / `nomic-embed-text:latest`), timeouts independentes (`65s`/`20s`) e sanitização de segredos em logs/exceções. Integrado ao `AiExecutionService` com bloqueio estrito **fail-closed** para `sensitive=true` (roteando somente para `ollama-qwen-7b`, sem fallback para `FREE_POOL` ou `manual-handoff`) e suporte a roteamento `LOW` local quando online.
- **`ADR-016` (`docs/DECISOES.md`):** formalizado escopo da Sprint 5B exclusivamente em `127.0.0.1` (`localhost`) + proxy Vite (deixando Tailscale Serve privado e Vercel/Oracle para etapa posterior), ponte `LocalWorkerOllamaClient` *fail-closed* e versão oficial do Python **`3.13.9`** no `03-local-worker`.
- **Frontend `02-web-hud/` (React `18` + TypeScript + Tailwind CSS + Vite `5` + `vite-plugin-pwa`):**
  - `vite.config.ts` travado em `127.0.0.1` (`5173` dev / `4173` preview) com proxy `/api` -> `http://127.0.0.1:8080` (removendo cabeçalho `Origin` para manter fluxo *same-origin* sem abrir CORS) e `manifest.webmanifest` / service worker PWA (excluindo `/api/` do cache de navegação).
  - `PersonaThemeContext` (`Template 11.14`), `AuthContext` (JWT em memória + `sessionStorage`, detecção graciosa de `"Núcleo offline"`), `LoginPage`, `HomeChatPage` (histórico `/api/conversations`, complexidade e toggle `"Dado sensível (somente local)"`), `ArenaDebatePage` (`Opção A`, `Opção B`, `Síntese`, `Ignorar` -> `POST /api/overrides` e marcação `failedLater`), `QuotasPage` (estado do PC local, Telegram e `ai_providers_pool` respeitando `dailyTokenLimitInformed=false`) e `BriefingsInboxPage` (briefings `06:30`/`22:30` Cuiabá, badge `CATCH-UP`, `ACK` e inbox).
- **Verificação:** `.\mvnw.cmd -o clean package` com **`80/80` testes Java passando**; `02-web-hud`: `tsc -b && vite build` (bundle + SW PWA gerados), `npm test` (`vitest run`) com **`4/4` testes passando** e smoke test real do servidor Vite `127.0.0.1:5173` validando proxy `/api/health` com remoção de `Origin`.

## [0.9.0] - 2026-12-06
### Adicionado / Validado (Sprint 6 — `sprint/6-telegram`, mini-sprint Telegram)
- **Integração Telegram (`01-cloud-core/integrations/telegram/`, `ADR-015`):** implementados `TelegramProperties`, `TelegramClient`, `TelegramClientException`, `TelegramNotificationService`, `TelegramBotService`, `TelegramPollingRunner` e `TelegramController` usando *long polling* autenticado (`POST /bot<TOKEN>/getUpdates`) e `sendMessage` HTTPS em texto puro com fragmentação automática (`<= 4000` chars).
- **Segurança e Isolamento (`Regra 2`, `ADR-008`, `ADR-015`):** comandos aceitos exclusivamente do `TELEGRAM_CHAT_ID` numérico configurado (`MessageDigest.isEqual` em tempo constante, ignorando mensagens de bots e outros chats), sanitização de `/bot<TOKEN>` e padrão de tokens em `TelegramClient` e `UniformErrorHandler`, *backoff* limitado a `60s` em erros de polling, *thread pool* dedicada no `SchedulerConfig` (`poolSize=3`) e rotas administrativas `GET /api/integrations/telegram/status` e `POST /api/integrations/telegram/test` protegidas por JWT `ADMIN` sem expor segredos.
- **Alertas Proativos e Chat Rápido:** `BriefingService` envia automaticamente briefings (`06:30`), fechamentos (`22:30`) e *catch-ups* recém-gerados/forçados (`notifyTelegram=false` no `/briefing` para evitar eco); `AiExecutionService` e `ResourceQuotaGovernor` disparam alerta de *burn rate* (`>= 80%`) deduplicado 1x por provedor/dia (`America/Cuiaba`). Comandos suportados no bot: `/start`, `/help`, `/status`, `/quotas`, `/briefing [morning|closing]`, `/jarvis`, `/ultron`, `/visao`, `/debate`, `/novo` e texto livre para a persona ativa.
- **Compose e Configuração (`.env.example`, `docker-compose.cloud.yml`, `application.yml`):** adicionadas variáveis opcionais `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` e `TELEGRAM_POLLING_ENABLED` sem alterar `scripts/init.sql` (`ddl-auto: validate`) nem expor novas portas públicas.
- **Verificação:** `.\mvnw.cmd -o clean package` com **74/74 testes passando** (12 novos testes cobrindo `MockRestServiceServer`, vazamento de token, autorização de `chat_id`, comandos, *backoff*, deduplicação de *burn rate*, entrega de briefing e endpoints `401`/`200`/`502`/`503`) e `docker compose config --services` validado com `--env-file .env.example`. Aguarda configuração de `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` no `.env` e teste ao vivo pelo usuário.

## [0.8.0] - 2026-12-06
### Adicionado / Ajustado (Sprint 5A — `sprint/5-hud-briefing`, backend-only)
- **Adiamento da Sprint 5B (`02-web-hud`, `ADR-014`):** por decisão explícita do usuário, o módulo `02-web-hud/` (Web/PWA/App mobile) foi adiado para etapa futura (`Sprint 5B`), permanecendo apenas `02-web-hud/.gitkeep` e mantendo `docker-compose.pc.yml`, `.env.example`, `.gitignore` e `scripts/setup-b1.ps1` estritamente em `127.0.0.1:8080` (`ADR-008`).
- **Briefings, Unicidade e Agendamento Cuiabá (`01-cloud-core/scheduler/`, `scripts/init.sql`):** implementados `DailyEventInbox`, `DailyEventInboxRepository`, `BriefingService`, `BriefingJob` (`0 30 6 * * *`, `America/Cuiaba`, J.A.R.V.I.S.), `ClosingJob` (`0 30 22 * * *`, `America/Cuiaba`, U.L.T.R.O.N.), `BriefingCatchUpRunner` (startup + checagem periódica de *catch-up* pela `ADR-008`) e `SchedulerConfig` (`app.scheduler.enabled`). Adicionado índice único parcial `idx_daily_events_unique_job` em `scripts/init.sql` + tratamento de `DataIntegrityViolationException`, preservando `ddl-auto: validate`, sanitizando categorias e isolando texto livre (`summary`) do `FREE_POOL` (`ADR-011` ponto 5), com *fallback* determinístico caso a IA ou o *circuit breaker* bloqueiem.
- **Novos Endpoints no Núcleo (`01-cloud-core/api/`):** `OverrideController` (`GET/POST /api/overrides`, `POST /api/overrides/{id}/failed`), `BriefingController` (`GET /api/briefings`, `POST /api/briefings/run` idempotente por padrão com `force=false`, `POST /api/briefings/{id}/ack`, `GET/POST /api/inbox` com validação estrita de `category`/`source`, `POST /api/inbox/{id}/ack`), `ConversationController` (`GET /api/conversations`, `GET /api/conversations/{id}/messages`) e enriquecimento de `GET /api/quotas` com `nodes` (`node_heartbeat`, TTL 90s) e `serverTimeCuiaba`.
- **Verificação automatizada e ao vivo:** `.\mvnw.cmd -o clean package` com **62/62 testes passando** (incluindo `BriefingCatchUpIntegrationTest` com `app.scheduler.enabled=true`, cobertura `401` em todas as novas rotas `GET`/`POST`, idempotência de `POST /api/briefings/run`, *circuit breaker* `429` em `force=true`, sanitização contra *prompt injection* e `MutableClock` Cuiabá). Validado pelo usuário ao vivo em `06/12/2026` contra PostgreSQL `16.16` real (`ddl-auto: validate`, `Found 8 JPA repository interfaces`, índice único `idx_daily_events_unique_job` criado, `401` sem token/key, `/api/quotas` com `serverTimeCuiaba` `-04:00` e `nodes=1`, `POST /api/inbox` `id=2`, `POST /api/briefings/run` 2x retornando mesmo `id=1`, `POST /api/overrides` `id=1` e `docker restart ultron-core` sem duplicar *catch-up*).

## [0.7.0] - 2026-12-06
### Adicionado / Validado (Sprint 4 — `sprint/4-deploy-backup`)
- **Deploy Oracle + Plano B1 (`scripts/deploy-oracle.sh`, `ADR-013`):** suporte ao fluxo padrão `--oracle` (Template 11.12 com *preflight* contra placeholders, empacotamento limpo excluindo `01-cloud-core/target/`, `.venv/` e `backups/`, `chmod 600 .env` e `crontab` `03:00`) + modo `--b1` local (`docker-compose.cloud.yml` + `docker-compose.pc.yml`, healthcheck `127.0.0.1:8080/api/health`) e `.gitattributes` fixando `eol=lf` em `*.sh` e `*.sql`.
- **Backup Atômico e `rclone` Obrigatório (`scripts/backup.sh`):** dump em `.tmp` com validação `gzip -t`, retenção local de 7 dias, leitura segura de `.env` sem expandir `$`/`$$` de hashes bcrypt, detecção automática de `rclone.exe` em `%LOCALAPPDATA%\Microsoft\WinGet\Links`, falha explícita sem `rclone`/`RCLONE_REMOTE` (`ADR-008`, bypass apenas com `--local-only`) e modo `--verify-restore` em contêiner descartável.
- **Setup B1 e Tailscale Funnel (`scripts/setup-b1.ps1`):** criação da tarefa agendada `UltronBackup` (`03:00` diário), configuração do Tailscale Funnel (`443`) por allowlist pública (`/api/ask`, `/api/auth`, `/api/debate`, `/api/health`, `/api/quotas` — mantendo `/` e `/api/internal/*` fora da borda pública) e flag `-ResetFunnelOnly` para desligamento limpo.
- **Verificação:** `bash -n`, AST PowerShell (`0` erros), `--dry-run --env-file .env.example` (`--oracle` e `--b1`), execução real de `./scripts/backup.sh` com dump `ultron_2026-12-06.sql.gz` (`4085` bytes) enviado ao remote `rclone` (`backup:ultron-backups`) e **teste real de restore em banco limpo (`--verify-restore`)** validando `vector 0.8.7`, **`10` tabelas** e **`18` linhas** em `ai_providers_pool`. Teste externo 4G no Tailscale Funnel adiado por decisão do usuário para priorizar uso local (Funnel resetado com `AllowFunnel=False`); deploy real na Oracle mantido pronto aguardando desbloqueio de conta (`0.3`).

## [0.6.0] - 2026-12-04
### Adicionado / Validado (Sprint 3 — `sprint/3-local-worker`)
- **Contrato e Worker Local (`03-local-worker/`):** contrato JSON prévio em `docs/CONTRATO_WORKER_OLLAMA.md`; servidor FastAPI em `03-local-worker/app/main.py` (**Regra 9:** `app = FastAPI(title="ultron-local-worker", lifespan=lifespan)`), fail-fast de `WORKER_API_KEY` e autenticação via `secrets.compare_digest`, além de `.env.example`.
- **Proxy Ollama Autenticado (`ollama_proxy.py`):** endpoint compatível aceitando `200` em `IDLE`/`WORK`/`ACTIVE` e retornando `503` (*fail-closed*) em `GAMING`/`ECO`, com *allowlist* estrita de modelos, limites de entrada/timeout e sanitização de erros.
- **Governador de Recursos e Descarregamento GPU (`app/governor/resource_governor.py`):** leitura via Win32 API e *unload* de modelos/embedding via `/api/embed` (`ADR-010`), medido entre `322` e `345 ms` em teste real (`ollama ps` vazio e `503` ativos).
- **Poller, File Janitor e Software Factory (`app/queue/poller.py`, `app/janitor/file_janitor.py`, `app/software_factory/report_generator.py`):** `_is_forbidden_worker_path` bloqueando diretórios de sistema e raiz de drive em `target_dir`, `quarantine_dir` (`FILE_JANITOR`) e `project_dir` (`CODE_FACTORY`); `find_duplicates(..., exclude_dir=quarantine)` via `is_relative_to` evitando re-escaneamento da quarentena.
- **Setup Windows (`scripts/setup-local.ps1`):** criação/atualização da tarefa `UltronWorker` com `-BindHost 127.0.0.1` (após medição real `container -> worker` com `200 OK` via loopback) e flags `-AllowStartIfOnBatteries -DontStopIfGoingOnBatteries` (`DisallowBattery=False | StopBattery=False`).
- **Verificação:** suíte Python `pytest` (`03-local-worker/.venv`, Python `3.13.9`) com **`30/30` testes passando** (`0.78s`), testes reais `401`/`200`/`503`, unload GPU e validação do serviço `UltronWorker` via `Start-ScheduledTask` (`State: Running`) + `/health` (`ACTIVE`); verificação natural pós-reboot completo do Windows diferida para o próximo reinício do host pelo usuário.

## [0.5.0] - 2026-12-03
### Adicionado / Validado (Sprint 2 — `sprint/2-cloud-core`)
- **Núcleo Spring Boot (`01-cloud-core/`, `ADR-012`):** Java `21`, **Spring Boot `3.5.6`**, Maven Wrapper (`mvnw` / `mvnw.cmd`) e `.dockerignore` alinhado ao `Dockerfile`.
- **Segurança e Hardening (`ADR-009`):** `JwtService` (`JJWT 0.12.6` fixado em `HS256`, `JWT_SECRET >= 32` bytes não placeholder), `ApiKeyFilter` (`@Order(1)` para `/api/internal/**` com SHA-256 constant-time e fail-fast), `LoginRateLimiter` por usuário e global (sem confiar cegamente em `X-Forwarded-For`), CORS restrito por variável (`CORS_ALLOWED_ORIGINS`) e hardening com `404` uniforme UTF-8 sem `/actuator` nem *stack trace*.
- **Governança FinOps (`ResourceQuotaGovernor` + `ADR-011`):** `UPDATE` SQL atômico (`@Modifying`) em `AiProviderPoolRepository` para uso diário, `COOLDOWN` e reset por `reset_at`; tratamento explícito de `daily_token_limit = NULL`; circuito de 30 chamadas/10min e bloqueio estrito de dados sensíveis (`sensitive = true` -> `LOCAL`).
- **Orquestração, Prompts e Endpoints:** `prompts/{jarvis,ultron,visao}.md` (Template 11.5), `PersonaRouter` contra path traversal, `GeminiClient` (confirmação ao vivo de 11/11 IDs via `GET /v1beta/models`, retry curto `gemini-max-attempts=2`, mapeamento `502`/`503`/`504` e log sanitizado da cadeia `Caused by` no servidor), `DualDebateEngine` (3 chamadas individuais no RPD/RPM/circuit breaker/`ai_token_ledger`) e controllers `/api/ask`, `/api/debate` e `/api/internal/{heartbeat,tasks/next,tasks/{id}/done}`.
- **Verificação:** suíte `.\mvnw.cmd -o clean package` com **53/53 testes passando** (H2 perfil `test`) e runtime validado pelo usuário contra Postgres 16 real (`ddl-auto: validate`, login JWT rotacionado, Arena 3x no `ai_token_ledger` e `UTF-8`).

## [0.4.1] - 2026-12-02
### Corrigido / Ajustado (Auditoria Claude do 5d1afba — `sprint/1-infra-db`)
- **`scripts/init.sql`:** `google:gemini-embedding-001` alterado para `DISABLED` (ADR-011 ponto 5 e `vector(768)` exclusivo do `nomic-embed-text` local).
- **Volume de teste (`down -v`):** destruído o volume de teste criado no `5d1afba`, revalidado `init.sql` usando apenas `--env-file .env.example` e removido novamente com `down -v` (`docker volume ls` sem volumes do projeto). Documentado que `init.sql` roda apenas no primeiro start em volume vazio.
- **`ADR-011` e `.env.example`:** formalizado adendo (Regra 8) para `NULL` = *"não informado"* (nunca ilimitado nos `FREE_POOL`), `provider_name VARCHAR(80)` e `DEFAULT 0` em `tokens_in`/`tokens_out`; adicionado alerta sobre escape de `$` em hashes bcrypt no `.env.example`.
- **Governança:** removida marcação prematura de `[x]` da Sprint 1 até revisão final do auditor e registrados os itens de verificação obrigatória para a Sprint 2 + pendência da Regra 2.

## [0.4.0] - 2026-12-02
### Adicionado / Validado (Sprint 1 — `sprint/1-infra-db`)
- **Passo 0 encerrado com 2 riscos aceitos pelo usuário** (`0.3` sem Momento 3 com gatilho de reversão em jogo/anti-cheat; `0.6` com rotação pendente antes de faturamento) e Sprint 1 liberada pelo auditor Claude.
- **Árvore do monorepo e templates base:** criados `.gitkeep`s em `prompts/`, `01-cloud-core/`, `02-web-hud/`, `03-local-worker/`, `04-knowledge-base/` (`01-arquitetura`, `02-gestao-pcp`, `03-marketing`, `04-financas`) e `05-integrations-vault/`, além de `.wslconfig.template` (template 11.1 literal) e `Caddyfile` (template 11.2 literal).
- **Docker Compose (ADR-008 e ADR-009):** criado `docker-compose.cloud.yml` literal ao template 11.2 e `docker-compose.pc.yml` (`caddy.profiles: ["so-oracle"]`, `cloud-core` em `127.0.0.1:8080:8080`, `extra_hosts: host.docker.internal`, `LOCAL_WORKER_URL`). Validado com `config --services` (`caddy` ausente no modo PC).
- **Banco de Dados (`scripts/init.sql`):** consolidado template 11.4 + `ADR-007` (`chat_conversations`, `chat_messages`) + `ADR-011` (`ai_providers_pool` com uma linha por modelo, 18 seeds baseados em `01/12/2026` e `daily_token_limit = NULL` onde não há TPD informado; `ai_token_ledger` com `latency_ms`, `attempt_count`, `http_status` e `rate_limited_429_count`). Validado em `pgvector/pgvector:pg16` (`ultron-db`) com `\dt` (10 tabelas) e `\dx` (`vector 0.8.7`).

## [0.3.0] - 2026-12-01
### Consolidado (Passo 0 — User Override no 0.3 e Handoff para Auditoria Final)
- **`User Override` no Passo `0.3`:** usuário optou por dispensar a execução do teste em jogos (**Momento 3** — Valorant + 1 jogo) para concluir o Passo 0, assumindo o risco operacional de `16 GB` RAM (`0.90 GB` livres no Momento 2 *sem* jogo) e ausência de teste prévio de anti-cheat, com mitigação de desligar o Docker Desktop ao jogar.
- **Handoff de encerramento do Passo 0:** `0.1`, `0.2`, `0.4`, `0.5`, `0.7` [custo], `0.8` e `ADR-011` concluídos/aprovados; `0.3` e `0.6` registrados com *User Overrides* explícitos aguardando parecer final do auditor Claude para liberar a abertura da branch `sprint/1-infra-db`.

## [0.2.9] - 2026-12-01
### Registrado (Passo 0.6 — higiene .env e User Override)
- **Limpeza local do `.env`:** confirmado `GEMINI len=53 | GROQ len=56 | GROK len=0` (linha `GROK_API_KEY=` zerada pelo usuário).
- **Conferência dos painéis (`0.6`):** print do Google AI Studio mostrou chave de `30/11/2026` ainda ativa (não revogada), e print da Groq mostrou chave `ULTRON` (final cortado). Usuário optou explicitamente por **"usar mesmo assim"** (*user override* registrado sem marcar `[x]` unilateralmente; risco financeiro R$ 0,00 sem faturamento, Git 100% limpo, aguardando parecer do auditor Claude).

## [0.2.8] - 2026-12-01
### Aprovado / Atualizado (ADR-011)
- **ADR-011 promovida a `Aprovado`:** decisão oficial autorizada pelo usuário em `01/12/2026` após aprovação do texto pelo auditor Claude, enviada para `origin/main`.
- **Regra 2 preservada:** limpeza de `GROK_API_KEY=` no `.env` local e confirmação visual nos painéis das APIs mantidas estritamente a cargo do usuário.

## [0.2.7] - 2026-12-01
### Aprovado / Atualizado (Auditoria Claude de 0860eed..8dc7b0d)
- **Push liberado e concluído:** commits `5707932`..`8dc7b0d` aprovados pelo auditor e enviados para `origin/main` (sem `--amend`).
- **ADR-011 (texto aprovado; `Proposto` até decisão do usuário):** acrescidos dois requisitos do auditor — **uma linha por modelo** em `ai_providers_pool` e contagem de **tentativas e `429`** no `ai_token_ledger`.
- **Passo `0.3` (alerta de RAM e `autoMemoryReclaim`):** registrado que o critério `>= 2 GB` livres ainda não foi atendido (`0.90 GB` livres no Momento 2 *sem* jogo; `vmmemWSL` retém `~1.45 GB` após parar contêineres); verificada na doc oficial Microsoft (`learn.microsoft.com/en-us/windows/wsl/wsl-config`) a opção `[experimental] autoMemoryReclaim=gradual|dropCache` (+ `wsl --shutdown`), que exigirá nova ADR se adotada por alterar o template `11.1`.
- **Passo `0.6`:** explicitada preservação estrita da Regra 2 (testes de chave só pelo usuário; nenhuma chave nova passou pelo chat), pendência de limpar `GROK_API_KEY=` duplicado no `.env` local e opção de comprovar revogação das antigas pelo painel (`curl` opcional).

## [0.2.6] - 2026-12-01
### Verificado (Passo 0.6 parcial — rotação local e faturamento Google)
- **Chaves novas e `.env` local:** confirmado `.env` existente e ignorado pelo Git (`.gitignore:2:.env`), `.env.example` limpo, e testes locais com **`Gemini_NOVA HTTP 200`** e **`Groq_NOVA HTTP 200`**.
- **Faturamento Google AI Studio:** confirmado visualmente em `aistudio.google.com/spend` que o projeto opera no **Nível gratuito** e **sem faturamento configurado**.
- **Pendência para fechar `0.6`:** usuário já informou revogação das antigas; falta confirmar teste direto (`curl.exe`) com as 2 chaves antigas reais retornando erro (`400`/`401`/`403`).

## [0.2.5] - 2026-12-01
### Validado / Registrado (Passo 0.3 parcial — WSL2 + Docker Desktop)
- **WSL2 e Docker Desktop operacionais:** instalados WSL2 (`3.0.5.0`, kernel `6.18.58.1-1`, `Ubuntu` v2) e Docker Desktop (`v4.101.0`, Docker `29.10.1`); confirmado limite de `4 GB` da `.wslconfig` (`MemTotal = 4108902400` bytes).
- **Medição descartável fora do repo, sem portas e sem compose (Momentos 1, 2 e 4):** medidos `2.02 GB` livres em repouso (`vmmemWSL 835.7–876.6 MB`), `0.90 GB` livres com `passo0-core-teste` (`773.8 MiB / 1 GiB`) + `passo0-pg-teste` (`29.17–31.12 MiB`) devido a ~`8.9 GB` em apps abertos simultaneamente, e `2.15 GB` livres após parar/remover os contêineres (`docker ps -a` e `ollama ps` vazios). Teste com **Valorant + 1 jogo** (Momento 3) adiado para outro momento.

## [0.2.4] - 2026-12-01
### Corrigido / Verificado (Revisão do 645f924 e abba589)
- **Estrutura de `CONTEXTO_PROJETO.md`:** bloco de limites reais movido para `## 6.1 Limites de APIs (verificado em 01/12/2026)`, restaurando a continuidade da lista `## 5. Status das Sprints`.
- **Regex de varredura:** substituído o literal curto nos documentos pelos padrões `{10,}` (`gsk_[A-Za-z0-9]{10,}|AQ\.[A-Za-z0-9_-]{10,}`) para eliminar auto-casamento em `HEAD`.
- **Painel Vercel (`vercel.com`):** verificado ausência de banner `paused`/`suspended` no time; o alerta `"Exceeded free resources"` refere-se exclusivamente a 1 Blob Store público (`2,680 / 2K`, retomada em `28/12/2026`).
- **`ADR-011`:** mantida como `Proposto` até leitura completa pelo Claude via `git show abba589 -- docs/DECISOES.md`.

## [0.2.3] - 2026-12-01
### Adicionado / Ajustado (Auditoria Claude do 645f924)
- **ADR-011 (`Proposto`):** adicionada em `docs/DECISOES.md` e resumida em `CONTEXTO_PROJETO.md` prevendo colunas por requisição/minuto em `ai_providers_pool` (`daily_request_limit`, `requests_used_today`, `rpm_limit`, `tpm_limit`), roteamento pelo limite mais restritivo (RPD/tokens), modelo padrão `Flash Lite`, validação de `8K TPM` na Groq e restrição de dados sensíveis estritamente ao Ollama local.
- **Critérios de incidente e disponibilidade (`0.6` e `0.7`):** formalizados os 5 requisitos de encerramento do `0.6` (revogação, novas chaves em `.env` local, confirmação de falha das antigas, projeto Google sem faturamento e padrão `{10,}` vazio) e separado o risco de pausa/disponibilidade na Vercel (Blob `2.7K / 2K`) para checagem antes da Sprint 5.
- **Varredura de histórico:** confirmado que os padrões `{10,}` de chaves e `tail[a-z0-9]+\.ts\.net` retornam vazios em todo o histórico; push mantido bloqueado até auditoria final do histórico pelo Claude.

## [0.2.2] - 2026-12-01
### Verificado / Adicionado (Passo 0.3, 0.6 e 0.7)
- **Passo `0.3`:** registrado `VirtualizationFirmwareEnabled = True` no `AMD Ryzen 5 5600 6-Core Processor` (`SVM Mode` ativo na BIOS); confirmado localmente que WSL2 (`wsl --status`) e Docker Desktop (`C:\Program Files\Docker\Docker\Docker Desktop.exe`) ainda estão ausentes e `winget` está disponível.
- **Passo `0.7` concluído:** verificado diretamente no painel da Vercel (`vercel.com`) que a conta está no plano **Hobby (Active)**, sem método de pagamento/cartão cadastrado e com AI Gateway Credit `$0.00` (`Auto-reload Off`). Registrado alerta pré-existente de Blob (`2.7K / 2K`) para checagem antes da Sprint 5.
- **Passo `0.6` (limites reais):** registrados os limites vigentes no Google AI Studio (`500 RPD` em `Gemini 3.5/3.1 Flash Lite`, `20 RPD` nos `Flash` padrão, `14.4K RPD / 16K TPM` em `Gemma 4 26B/31B`) e na Groq (`30 RPM / 1K RPD / 8K TPM / 200K TPD` em `qwen/qwen3.8-27b` e `gpt-oss-120b/20b`), com impacto documentado para `init.sql` e `ResourceQuotaGovernor`. Rotação local das chaves segue pendente de confirmação do usuário.

## [0.2.1] - 2026-12-01
### Corrigido / Verificado (Revisão do `0860eed`)
- Aprovação oficial do **Passo `0.4`** pelo Claude (`PASSO 0.4 APROVADO`).
- Correção de redação em `CHANGELOG.md` e `CONTEXTO_PROJETO.md`: substituído "validado na Sprint 1/3" por **"a validar na Sprint 1/3"** (Docker ainda não instalado; Regra 7).
- Verificado que `git grep -n -E "tail[a-z0-9]+\.ts\.net"` e `git log --all -G"tail[a-z0-9]+\.ts\.net"` retornam vazios (nenhum domínio privado vazado em todo o histórico).

## [0.2.0] - 2026-12-01
### Validado (Passo 0.4)
- Teste real do **Tailscale Funnel em rede 4G** (com Wi-Fi e app Tailscale desligados no celular) concluído com sucesso (`200 OK` sobre HTTPS válido) e encerrado imediatamente com `tailscale funnel reset` (`No serve config`).

## [0.1.9] - 2026-12-01
### Corrigido / Ajustado (Revisão do `2c13c07`)
- **ADR-008 / Sprint 1:** `profiles: ["so-oracle"]` do serviço `caddy` movido para o override `docker-compose.pc.yml`, mantendo `docker-compose.cloud.yml` literal ao template 11.2 (a validar na Sprint 1 via `docker compose -f docker-compose.cloud.yml -f docker-compose.pc.yml config --services`).
- **Item `0.7` (Vercel):** atualizada fonte oficial para `vercel.com/docs/plans/hobby` e `vercel.com/docs/plans` (01/12/2026), usando "pausa ao exceder o uso", aviso de conta pausada e cartão virtual registrado como opcional enquanto R$ 0,00.
- **Regra 5 e ADR-010:** unificado padrão único de commit (`tipo(escopo): resumo`) e definidos estados de resposta do endpoint de inferência (`200` em `IDLE`/`WORK`/`ACTIVE`; `503` em `GAMING` e `ECO`).

## [0.1.8] - 2026-11-30
### Adicionado (Encerramento da auditoria documental pelo Claude)
- Incorporação na **ADR-010** e Sprint 3 dos critérios do endpoint de inferência do worker: *allowlist* de modelos, limite de entrada e timeout, contrato prévio documentado e testes automatizados `401`/`503`/`200`.
- Registro do encerramento da auditoria documental do Passo 0 e travamento explícito da branch `sprint/1-infra-db` até conclusão do Passo 0 técnico e autorização do usuário.

## [0.1.7] - 2026-11-30
### Ajustado / Confirmado
- Atualização de **ADR-008** (`profiles` no serviço `caddy` do `docker-compose.cloud.yml`) e **ADR-009** (hardening Sprint 2: sem `/actuator`, sem *stack trace*, `404` uniforme, rate limit usuário + global; medição `container -> worker` antes de fixar firewall na Sprint 3).
- Alinhamento da Regra 5 sobre padrão de commits, inclusão de teste anti-cheat no Passo 0.3 e confirmação na documentação oficial da Vercel de que o plano Hobby aplica *hard usage caps* sem *Spend Management* (`0.7`).

## [0.1.6] - 2026-11-30
### Adicionado
- Registro da **ADR-010** em `docs/DECISOES.md` e `CONTEXTO_PROJETO.md`: desvios controlados dos templates 11.8 (`unload_all_models()` com suporte a embedding via `/api/embed` ou `ollama stop`) e 11.9 (endpoint autenticado `X-API-Key` para proxy Ollama retornando `503` em `GAMING`).

## [0.1.5] - 2026-11-30
### Ajustado / Validado (Auditoria Claude do `f0f30d9` + Passo 0.4)
- Refinamento da **ADR-009** em `docs/DECISOES.md`: firewall da porta `8000` por interface (`-InterfaceAlias "vEthernet (WSL*)"` + Tailscale) em vez de sub-rede fixa do WSL; rate limit de login com validação do cabeçalho de IP real ou bloqueio progressivo por usuário.
- Registro dos testes reais do **Passo 0.4**: MagicDNS/HTTPS/Funnel ativados, `tailscale ping` PC <-> celular validado (212 ms), teste HTTPS `127.0.0.1:8080` validado e encerrado via `tailscale funnel reset`, mais diagnóstico de `SVM Mode` desativado na BIOS para o **Passo 0.3**.

## [0.1.4] - 2026-11-30
### Corrigido / Adicionado (Auditoria Claude do commit `888543a`)
- Atualização da Seção 1 do `CONTEXTO_PROJETO.md` refletindo o modo provisório B1 (núcleo não 24/7 enquanto no PC).
- Anotação na Seção 12 de `docs/GUIA_MESTRE_V4_COMPLETO.txt` marcando os itens de VM/PC desligado como válidos após migração Oracle.
- Revisão da **ADR-008** (adoção de override `docker-compose.pc.yml` na Sprint 1; registro do limite de banda não publicado e atributo `funnel` na ACL/policy do Tailscale).
- Registro da **ADR-009** em `docs/DECISOES.md`: `CLOUD_CORE_URL=http://127.0.0.1:8080` no B1, rate limit de login em memória, caminho `núcleo (WSL) -> worker (8000) -> Ollama (127.0.0.1:11434)` com firewall Tailscale + WSL (Ollama nunca em `0.0.0.0`) e modelo local padrão fixado em `qwen2.5-coder:7b`.
- Restauração dos itens `0.7` e `0.8` do Passo 0, alinhamento de status `0.2`/`0.3`/`0.4`, remoção de IP privado Tailscale e nomes de conta dos docs e proibição de `--amend` em commits já enviados.

## [0.1.3] - 2026-11-30
### Adicionado / Atualizado
- Registro da **ADR-008** em `docs/DECISOES.md`: adoção do **Plano B1 provisório** (núcleo no PC via Docker em `127.0.0.1:8080`, `.wslconfig` 4 GB, backup `rclone` obrigatório, HUD com estado `"núcleo offline"` e briefing com *catch-up*), mantendo a Oracle Cloud como destino final.
- Confirmação oficial na documentação do Tailscale (`tailscale.com/kb/1223/funnel`): **Tailscale Funnel** está incluído no plano gratuito Personal ($0/mês) e suporta exclusivamente as portas públicas `443`, `8443` e `10000` com HTTPS automático (`*.ts.net`).
- Atualização do `CONTEXTO_PROJETO.md` com progresso real do Passo 0 (Ollama `100% GPU` na RX 6600, Tailscale autenticado no PC, inventário de 16 GB RAM e pendência de WSL2/Docker Desktop).

## [0.1.2] - 2026-11-30
### Modificado / Ajustado
- Substituição do arquivo resumido `docs/GUIA_MESTRE_V4.md` pela versão integral em texto puro: [`docs/GUIA_MESTRE_V4_COMPLETO.txt`](docs/GUIA_MESTRE_V4_COMPLETO.txt) (1145 linhas com 100% dos templates 11.1 a 11.14, scripts de deploy, backup, autostart, FinOps, riscos e critérios de pronto detalhados).
- Atualização das regras 1 e 4 no `CONTEXTO_PROJETO.md` para apontar obrigatoriamente para `docs/GUIA_MESTRE_V4_COMPLETO.txt`.
- Refinamento do texto da ADR-002 no `docs/DECISOES.md`: backend Vulkan qualificado como "geralmente funciona em Radeon no Windows; validar no Passo 0".

## [0.1.1] - 2026-11-30
### Modificado / Ajustado
- Reforço do `.gitignore` para cobrir `.env.*`, certificados (`*.pfx`, `*.p12`), chaves SSH (`id_rsa*`), credenciais Google OAuth (`credentials*.json`, `token*.json`), `rclone.conf` e dumps de banco (`*.sql.gz`).
- Correção de ponteiro da regra 5 em `CONTEXTO_PROJETO.md` para `## 8. HANDOFF`.
- DDL completo das tabelas `chat_conversations` e `chat_messages` formalizado para o `init.sql` (Sprint 1).
- Adicionada coluna `latency_ms INT` no esquema do `ai_token_ledger` (Sprint 1).
- Inclusão das regras 8 e 9 no `CONTEXTO_PROJETO.md` (cópia literal de templates e padrão FastAPI lifespan).
- Atualização das ADRs: ADR-002 (fallback Vulkan), ADR-004 (notação `<->`) e ADR-005 (alerta de orçamento de US$ 1 na Oracle).

## [0.1.0] - 2026-11-30
### Adicionado
- Estrutura base do projeto fora do OneDrive (`C:\JARVIS-ULTRO-VISAO`).
- `.gitignore` restritivo bloqueando `.env`, chaves privadas, certs e pastas de credenciais.
- `.env.example` sanitizado como modelo de variáveis de ambiente.
- `CONTEXTO_PROJETO.md` consolidando a v5 do Guia Mestre e bloco de handover.
- Ponteiros de inicialização para agentes: `GEMINI.md`, `CLAUDE.md` e `AGENTS.md`.
- `docs/DECISOES.md` com os 7 primeiros registros de decisões arquiteturais (ADRs).
- Descrição conceitual da tabela de conversas (`chat_conversations` e `chat_messages`) para implementação no Sprint 1.
