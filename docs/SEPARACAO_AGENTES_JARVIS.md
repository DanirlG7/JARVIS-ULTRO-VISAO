# Separação de Agentes — Foco no J.A.R.V.I.S. (Zero Descarte)

Este documento registra exatamente o que ficou no **J.A.R.V.I.S.**, o que foi **separado para fora do escopo dele** (sem apagar nem descartar nada) e **onde cada função encaixa melhor** entre `J.A.R.V.I.S.`, `U.L.T.R.O.N.`, `V.I.S.Ã.O.` e `shared`.

## 1. Decisões travadas (melhor encaixe por agente)

| Tema | Decisão | Onde ficou | Nada foi perdido |
|---|---|---|---|
| `CLOSING` (22:30) em `BriefingService.java` | Passou de `ULTRON` para **`JARVIS`** (`feito; ficou; amanhã; o que já dá para preparar`) | `01-cloud-core/.../scheduler/BriefingService.java` | Prompt anterior de auditoria FinOps/overrides foi preservado integralmente em `UltronAgentBoundary.buildNightlyFinOpsAuditPrompt(...)` |
| `save_preference` (`<tool_call>`) | Movido para a **`V.I.S.Ã.O.`** (dona de memória, perfis e preferências persistentes) | `AgentCapabilityPolicy` + `ControlledToolExecutor` + `PersonaContextBuilder` | J.A.R.V.I.S. continua **lendo** `<licoes_e_preferencias_aprendidas>` e o aprendizado passivo `userPreferenceService.learnFromUserMessage` segue ativo em `AiExecutionService` |
| `flagSarcasmoCirurgico` | Passa somente o **booleano** (`ATIVO`/`INATIVO`) pela ponte controlada | `agents/shared/SarcasmFlagBridge.java` + `agents/jarvis/JarvisSarcasmFlagContributor.java` | `OverridesContextContributor` (`user_overrides` completo) permanece intacto para **`U.L.T.R.O.N.`** (e síntese da `V.I.S.Ã.O.` / Arena) |
| Troca automática de persona no chat | Desligada (`allowPersonaHandoff: false`) | `02-web-hud/src/components/ui/ruixen-moon-chat.tsx` | `UnifiedPersonaResolver` permanece intacto no backend; no chat o J.A.R.V.I.S. entrega o bloco `PASSAGEM` pronto para colar |
| Prompt padrão do J.A.R.V.I.S. | Gravado como **`V6__jarvis_brain_v6.sql`** (sem editar `V5__jarvis_brain_v5.sql`) | `V6__jarvis_brain_v6.sql` + `PersonaProfileService.java` + `prompts/jarvis.md` | `V5__jarvis_brain_v5.sql` permanece intocada no histórico Flyway |

## 2. Matriz completa de contexto (`ContextContributor`)

| Chave | Dono | J.A.R.V.I.S. (chat) | U.L.T.R.O.N. (chat) | V.I.S.Ã.O. (chat) | Arena de Debate |
|---|---|---|---|---|---|
| `clock_cuiaba` | `shared` | Sim | Sim | Sim | Sim |
| `node_and_quotas` | `shared` | Sim | Sim | Sim | Sim |
| `user_preferences` (`<licoes_e_preferencias_aprendidas>`) | `V.I.S.Ã.O.` (leitura compartilhada) | Sim (leitura) | Sim (leitura) | Sim (leitura + escrita) | Sim (leitura) |
| `daily_routines` | `J.A.R.V.I.S.` | Sim | Não | Não | Não |
| `inbox_and_backups` | `J.A.R.V.I.S.` | Sim | Não | Não | Não |
| `sarcasm_flag` (apenas booleano `flagSarcasmoCirurgico`) | `shared` (ponte p/ `J.A.R.V.I.S.`) | Sim | Não (usa `user_overrides`) | Não | Não |
| `user_overrides` (histórico detalhado) | `U.L.T.R.O.N.` | **Não** | Sim | Sim | Sim |
| `finops_ledger_and_projects` (`ai_token_ledger` + `project_reports`) | `U.L.T.R.O.N.` | **Não** | Sim | Sim | Sim (todos os 3) |
| `rag_knowledge_base` (Obsidian / `pgvector`) | `V.I.S.Ã.O.` | **Não** | Não | Sim | Não |

## 3. Matriz completa de ferramentas (`<tool_call>` e worker)

| Ferramenta / `taskType` | Dono | J.A.R.V.I.S. | U.L.T.R.O.N. | V.I.S.Ã.O. | Motivo / Observação |
|---|---|---|---|---|---|
| `create_inbox_item` | `J.A.R.V.I.S.` | Sim | Não | Não | Registro executivo / pendências |
| `create_routine` | `J.A.R.V.I.S.` | Sim | Não | Não | Agenda / rotinas recorrentes |
| `list_allowed_files` | `J.A.R.V.I.S.` | Sim | Não | Não | Consulta de pastas liberadas |
| `read_allowed_file` | `J.A.R.V.I.S.` | Sim | Não | Não | Leitura local (`sensitive=true` obrigatório) |
| `run_safe_shortcut` | `J.A.R.V.I.S.` | Sim | Não | Não | Sempre `CONFIRMATION_REQUIRED` (`OPEN_OBSIDIAN_NOTE` preservado por segurança até migração específica) |
| `enqueue_worker_task: FILE_JANITOR` | `J.A.R.V.I.S.` | Sim | Não | Não | Automático travado em `dry_run=true`; `dry_run=false` exige confirmação no HUD |
| `enqueue_worker_task: CODE_FACTORY` | `U.L.T.R.O.N.` | **Não** | Sim | Não | Evolução/refatoração arquitetural pertence ao U.L.T.R.O.N. |
| `enqueue_worker_task: RAG_INDEX` | `V.I.S.Ã.O.` | **Não** | Não | Sim | Indexação de vaults/embeddings pertence à V.I.S.Ã.O. |
| `save_preference` | `V.I.S.Ã.O.` | **Não** | Não | Sim | Escrita explícita de preferências fica centralizada na V.I.S.Ã.O. |
| `search_obsidian` | `V.I.S.Ã.O.` | **Não** | Não | Sim | Exige `sensitive=true` |
| `write_obsidian_note` | `V.I.S.Ã.O.` | **Não** | Não | Sim | Sempre `CONFIRMATION_REQUIRED` |
| `append_obsidian_daily` | `V.I.S.Ã.O.` | **Não** | Não | Sim | Sempre `CONFIRMATION_REQUIRED` |

Quando qualquer persona tenta chamar uma ferramenta ou `taskType` fora do seu escopo, `ControlledToolExecutor` **não apaga a função**: devolve `status = "REJECTED"` indicando explicitamente o agente dono (`ULTRON`, `VISAO` ou `JARVIS`).

## 4. Organização de pacotes e módulos

### Backend (`01-cloud-core/src/main/java/com/danirlg7/core/agents/`)
- `agents/shared/AgentCapabilityPolicy.java` — fonte única das permissões por persona e donos.
- `agents/shared/SarcasmFlagBridge.java` — ponte booleana `flagSarcasmoCirurgico`.
- `agents/jarvis/JarvisAgentBoundary.java` — fachada fina delegando para `BriefingService`, `DailyRoutineService`, `BackupHistoryService`, `UrgencyRadarService` e `LocalWorkerActionClient`.
- `agents/jarvis/JarvisSarcasmFlagContributor.java` — `ContextContributor` exclusivo do `JARVIS`.
- `agents/ultron/UltronAgentBoundary.java` — fronteira do `ULTRON` + prompt original de auditoria noturna FinOps preservado.
- `agents/visao/VisaoAgentBoundary.java` — fronteira da `VISAO` (Obsidian, RAG, preferências persistentes e síntese).

### Frontend (`02-web-hud/src/components/modules/`)
- `modules/jarvis/JarvisFilesModule.tsx`
- `modules/jarvis/JarvisMonitorModule.tsx`
- `modules/jarvis/JarvisOpsModules.tsx`
- `ModuleRouter.tsx` atualizado para carregar a pasta `modules/jarvis/`.
- `modules/UltronModules.tsx`, `modules/VisaoModules.tsx` e `modules/visao/` preservados intactos.
- `modules/organizer/` e `modules/monitor/` preservados nos mesmos caminhos para evitar ruído de diff.

## 5. Pontos futuros (não implementados nesta etapa — nada descartado)
- **Pendências em 4 status (`aberta`, `aguardando`, `concluída`, `abandonada`) + `data_cobranca` + alerta adiado:** `daily_events_inbox` ainda possui apenas `acknowledged BOOLEAN`. Exige migration dedicada futura.
- **`PASSAGEM` automática entre agentes:** hoje é entregável textual pronto para colar no chat do agente destino.
- **Agenda externa (Google Calendar), envio de e-mail (Gmail segue somente leitura) e contatos:** ainda não existem conectores no backend.
- **Nota de toggle `RAG` no HUD:** `PromptComposer.tsx` não foi alterado (edição local pré-existente do usuário). Com a política ativa, ligar `RAG` no chat do J.A.R.V.I.S. não injeta notas do vault no J.A.R.V.I.S. — consultas ao Obsidian/RAG ficam na V.I.S.Ã.O.
- **Atenção ao número de migration `V6`:** `V6__jarvis_brain_v6.sql` ocupa agora a versão `6` no Flyway. O arquivo `docs/contracts/V6__watcher_engine.reference.sql` é apenas referência; ao promovê-lo para `db/migration/`, renomeie para **`V7__watcher_engine.sql`**.
- **Nota sobre `userPreferenceService.learnFromUserMessage`:** permanece ativo no `AiExecutionService` para não interromper aprendizado passivo existente; apenas a tool explícita `<tool_call>save_preference</tool_call>` foi restrita à `V.I.S.Ã.O.`.
