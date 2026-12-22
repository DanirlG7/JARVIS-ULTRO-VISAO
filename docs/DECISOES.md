# Registro de Decisões Arquiteturais (ADRs)

Este documento registra todas as decisões estruturais do ecossistema **J.A.R.V.I.S., U.L.T.R.O.N. & V.I.S.Ã.O.** para evitar regressões ou que diferentes IAs refaçam trabalhos já resolvidos.

---

### ADR-001: Governador de Hardware Nativo no Windows
- **Data:** 30/11/2026
- **Status:** Aprovado
- **Decisão:** O módulo `resource_governor.py` deve rodar como processo Python nativo na sessão do Windows 11 (iniciado via Tarefa Agendada no logon), e não dentro de contêineres Docker/WSL2.
- **Motivo:** O Docker/Linux não tem visibilidade da Win32 API (`ctypes.windll.user32.GetLastInputInfo`) para monitorar inatividade de mouse/teclado, nem enxerga com precisão processos de jogos nativos em execução para descarregar a VRAM.

---

### ADR-002: Ollama Nativo no Windows para AMD Radeon RX 6600 e Fallback Vulkan
- **Data:** 30/11/2026 (Atualizado: 30/11/2026)
- **Status:** Aprovado
- **Decisão:** O Ollama rodará instalado nativamente no Windows 11 escutando apenas em `localhost:11434`. A variável `HSA_OVERRIDE_GFX_VERSION=10.3.0` é registrada apenas como tentativa experimental (pode não ter efeito no instalador Windows). Caso o Ollama não reconheça a RX 6600 e caia em CPU, o **fallback principal obrigatório** é utilizar o `llama-server` (llama.cpp) compilado com backend **Vulkan**, que geralmente funciona em Radeon no Windows (validar no Passo 0).
- **Motivo:** O repasse de dispositivo `/dev/kfd` e hacks de ROCm em WSL2 são instáveis para placas de consumo da AMD (Navi 23 / RDNA 2). O backend Vulkan garante aceleração por GPU independente do suporte ROCm do Ollama.

---

### ADR-003: Fila de Tarefas no Modelo PULL (Polling pelo Worker)
- **Data:** 30/11/2026
- **Status:** Aprovado
- **Decisão:** O nó local (Windows) fará requisições periódicas (`GET /api/internal/tasks/next`) ao núcleo na nuvem apenas quando o estado for `IDLE`.
- **Motivo:** Evita abrir portas no roteador doméstico, contorna CGNAT de provedores de internet e mantém o sistema operando de forma resiliente mesmo com o PC desligado ou reiniciando.

---

### ADR-004: Topologia de Rede Híbrida (Tailscale + Caddy)
- **Data:** 30/11/2026 (Atualizado: 30/11/2026)
- **Status:** Aprovado
- **Decisão:** A comunicação privada interna (núcleo <-> worker) ocorre exclusivamente pela rede Mesh VPN Tailscale (`100.64.0.0/10`). A exposição pública é feita via DuckDNS e Caddy (portas 80/443), estritamente para o Web HUD e webhooks externos.
- **Motivo:** Nenhuma porta de banco (PostgreSQL 5432) ou do Ollama (11434) fica exposta na internet pública. (Nota: notação `<->` adotada em substituição ao LaTeX para legibilidade universal em terminais).

---

### ADR-005: Conta Oracle Cloud Always Free com Estratégia PAYG e Alerta de Orçamento
- **Data:** 30/11/2026 (Atualizado: 30/11/2026)
- **Status:** Aprovado
- **Decisão:** A VM ARM (`VM.Standard.A1.Flex`, 2 OCPUs, 12 GB RAM) deve ser criada sob conta Pay As You Go (mantendo os recursos estritamente dentro da faixa gratuita do Always Free). **Obrigatório:** ativar previamente na console da Oracle um alerta de orçamento com limite estrito de US$ 1,00 (ou R$ 5,00) antes de subir a VM.
- **Motivo:** Contas gratuitas puras sofrem com erros crônicos de *"Out of host capacity"* na América do Sul e correm risco de desligamento/exclusão por ociosidade se a CPU ficar abaixo de 20%. O alerta de orçamento garante custo zero na prática.

---

### ADR-006: Protocolo de Governança Multi-IA (Single Source of Truth)
- **Data:** 30/11/2026
- **Status:** Aprovado
- **Decisão:** A governança entre diferentes IAs (Antigravity/Gemini, Claude, ChatGPT e Ollama) é centralizada no arquivo `CONTEXTO_PROJETO.md` e sincronizada via Git.
- **Motivo:** Evita alucinações de contexto e divergências entre sessões. Cada sessão deve atualizar o bloco `HANDOFF` e realizar um commit específico.

---

### ADR-007: Adiantamento do SQL da Tabela de Conversas para o Sprint 1
- **Data:** 30/11/2026
- **Status:** Aprovado
- **Decisão:** A modelagem das tabelas de conversas (`chat_conversations` e `chat_messages`) fica apenas descrita conceitualmente no `CONTEXTO_PROJETO.md` na etapa de setup. O código SQL correspondente será consolidado junto ao `init.sql` durante a Sprint 1.
- **Motivo:** Respeitar o congelamento da etapa de pré-código (Passo 0), garantindo que nenhum script SQL ou container de banco seja criado antes da validação de viabilidade.

---

### ADR-008: Núcleo Provisório no PC Local (Plano B1) com Tailscale Funnel
- **Data:** 30/11/2026 (Revisado após auditoria: 01/12/2026)
- **Status:** Aprovado (Ponte Provisória — Oracle Cloud segue como destino final)
- **Decisão:** Adotar o **Plano B1** (rodar `01-cloud-core` e Postgres 16 + `pgvector` via Docker no próprio PC Windows) a custo R$ 0,00 enquanto o cadastro na Oracle Cloud (bloqueado por exigência de CNPJ no formulário brasileiro) não for desbloqueado. O Plano B2 (Google Cloud `e2-micro` + Neon) foi rejeitado (1 GB RAM insuficiente; Postgres externo viola seção 3.3) e o Plano B3 (VPS paga) foi descartado pela restrição de custo extra R$ 0,00.
  - **Exposição HTTPS pública (sem domínio pago):** Utilizar **Tailscale Funnel** em vez de Cloudflare Tunnel (que exige domínio próprio para túnel nomeado). Confirmado na documentação oficial (`tailscale.com/kb/1223/funnel`): incluído em **todos os planos, incluindo o plano gratuito Personal ($0/mês)**; permite apenas as portas públicas **`443`**, **`8443`** e **`10000`** com certificado TLS válido (`*.ts.net`); exige MagicDNS, HTTPS Certificates e o **atributo `funnel` habilitado na ACL/policy** do Tailscale; sujeito a **limite de banda não configurável e não publicado oficialmente** pela Tailscale. Dispensa DuckDNS e Caddy enquanto no modo PC.
  - **Isolamento de portas no PC:** O container `cloud-core` deve publicar exclusivamente em `127.0.0.1:8080:8080` (nunca `0.0.0.0`). O Postgres continua sem `ports` (rede interna Docker) e o Ollama apenas em `127.0.0.1:11434` (nunca `0.0.0.0`). O Funnel expõe **somente** o núcleo.
  - **Recursos no PC (16 GB RAM total):** Manter `mem_limit: 1g` no `cloud-core` e configurar `C:\Users\danie\.wslconfig` com limite de 4 GB RAM, 4 núcleos e 2 GB swap para evitar disputa de memória com jogos (validar impacto em jogo no Passo 0).
  - **PC desligado:** O HUD na Vercel deve exibir estado gracioso `"núcleo offline"` em vez de erro genérico. O `BriefingJob` (06:30 America/Cuiaba) deve implementar lógica de *catch-up* ("briefing atrasado") na inicialização caso o PC seja ligado após o horário.
  - **Backup obrigatório:** Como PC e disco local passam a ser ponto único de falha no B1, o `pg_dump` diário com cópia externa via `rclone` deixa de ser opcional e torna-se obrigatório.
  - **Compose override (`docker-compose.pc.yml`) e migração futura para Oracle:** Na Sprint 1, manter `docker-compose.cloud.yml` **100% literal ao template 11.2** (sem editar nem adicionar `profiles` nele, garantindo que o template 11.12 `docker compose -f docker-compose.cloud.yml up -d --build` suba o Caddy normalmente na Oracle) e colocar o override do Caddy no arquivo **`docker-compose.pc.yml`**:
    - `services.caddy.profiles: ["so-oracle"]` (ao mesclar os arquivos no PC, o Caddy não sobe; rodando `docker-compose.cloud.yml` sozinho na Oracle, sobe normal);
    - `services.cloud-core.ports: ["127.0.0.1:8080:8080"]` e `extra_hosts: ["host.docker.internal:host-gateway"]`.
    - Validação obrigatória na Sprint 1: `docker compose -f docker-compose.cloud.yml -f docker-compose.pc.yml config --services` (`caddy` não deve aparecer).
- **Motivo:** Garantir avanço imediato a custo R$ 0,00 sem violar a Regra 8 nem quebrar o deploy automático do template 11.12 na Oracle.

---

### ADR-009: Comunicação Interna, Firewall WSL, Rate Limit e Modelo Padrão no Modo B1 (Sprints 1–3)
- **Data:** 30/11/2026 (Revisado após auditoria: 30/11/2026)
- **Status:** Aprovado
- **Decisão:**
  1. **Worker -> Núcleo no B1:** O worker Python nativo no Windows deve apontar para `CLOUD_CORE_URL=http://127.0.0.1:8080` (loopback local direto, **nunca** via URL pública `*.ts.net` do Funnel), mantendo o cabeçalho obrigatório `X-API-Key`.
  2. **Caminho Núcleo (Docker/WSL2) -> Worker/Ollama e Firewall:** No modo B1, o container `cloud-core` acessa o worker nativo (porta `8000`) via `host.docker.internal:8000` (definido no `docker-compose.pc.yml`). **Na Sprint 3, medir primeiro a origem real do tráfego `container -> worker` no Docker Desktop** (`127.0.0.1`/loopback vs adaptador `vEthernet (WSL*)`) antes de fixar a regra final do firewall (se o tráfego chegar por loopback e couber no B1, o worker pode escutar em `127.0.0.1`; caso contrário, escopar pela interface `-InterfaceAlias "vEthernet (WSL*)"` + `100.64.0.0/10` Tailscale, nunca `0.0.0.0`/Any). *(Alternativa futura: `networkingMode=mirrored` no `.wslconfig`, o que altera o template 11.1 e exigirá nova ADR se adotado).* **O Ollama NUNCA escuta em `0.0.0.0`**: permanece estritamente em `127.0.0.1:11434`, e toda chamada do núcleo em container ao Ollama passa obrigatoriamente pelo worker autenticado (`X-API-Key`, porta `8000`).
  3. **Rate Limit de Login e Hardening HTTP (Sprint 2):**
     - Implementar proteção de rate limit no endpoint `POST /api/auth/login` **em memória** no próprio Spring Boot (sem adicionar dependências externas ou Redis). Atrás do Funnel, o IP do socket chega como `127.0.0.1` (comprovado no Passo 0.4). Na Sprint 2, validar se algum cabeçalho traz o IP real; caso contrário, aplicar **rate limit por usuário + limite global** com bloqueio progressivo (*PROXY protocol* fica apenas como opção futura).
     - **Hardening obrigatório (Sprint 2):** nenhum endpoint `/actuator` exposto publicamente, nenhuma *stack trace* retornada em erros (`include-stacktrace: never`) e resposta **`404` uniforme** para rotas inexistentes/bloqueadas.
  4. **Modelo local padrão:** Mantido **`qwen2.5-coder:7b`** como modelo local oficial (`ollama-qwen-7b`), alinhado ao `init.sql` do guia (com `nomic-embed-text` para embeddings de 768 dimensões). O `qwen3:8b` já existente na máquina foi usado apenas no teste exploratório inicial; qualquer troca futura de modelo padrão exigirá nova ADR.
- **Motivo:** Fechar brechas de superfície de ataque no modo B1 (força bruta automatizada por bots após emissão do certificado em CT logs, quebra de firewall pós-reboot no WSL e exposição do Ollama em `0.0.0.0`) sem adicionar novas dependências.

---

### ADR-010: Desvios controlados dos templates 11.8 e 11.9 (Sprint 3)
- **Data:** 30/11/2026 (Critérios de endpoint atualizados: 01/12/2026)
- **Status:** Aprovado
- **Decisão:**
  1. `unload_all_models()` (11.8) mantém `/api/ps` + `/api/generate` com `keep_alive: 0` para modelos generativos e passa a descarregar modelos de embedding via `POST /api/embed` com `input` não vazio e `keep_alive: 0` (ou `ollama stop <modelo>`), com timeout curto e falhas ignoradas como no template.
  2. O worker ganha um endpoint de inferência autenticado (`X-API-Key`, mesmo `require_key` do 11.9) para o núcleo em contêiner usar o Ollama sem expô-lo. **Critérios obrigatórios na Sprint 3:**
     - **Estados que aceitam inferência (`200`):** `IDLE`, `WORK` (inferência leve sob demanda, conforme Seção 5) e `ACTIVE`;
     - **Estados que recusam inferência (`503`):** `GAMING` (VRAM reservada para jogos) e `ECO` (01:00–06:00, modelos descarregados para economia de energia — o núcleo cai para a fila ou pool gratuito);
     - *Allowlist* estrita de modelos permitidos (ex.: `qwen2.5-coder:7b`, `nomic-embed-text:latest`);
     - Limite máximo de tamanho de entrada e timeout explícito na chamada ao Ollama local;
     - Contrato JSON da rota documentado antes da implementação em código;
     - Cobertura com testes automatizados dos cenários **`401`**, **`503`** (`GAMING` e `ECO`) e **`200`**.
  3. Todo o restante dos templates segue literal (regra 8).
- **Motivo:** Achado do Passo 0.2 (embedding não descarrega por `/api/generate`) e necessidade do caminho núcleo -> worker -> Ollama da ADR-009 com superfície e política de estados explícitas.

---

### ADR-011: Cotas por requisição e classificação de dados (Sprints 1–2)
- **Data:** 01/12/2026
- **Status:** Aprovado (texto aprovado pelo auditor Claude e promoção autorizada pelo usuário em 01/12/2026)
- **Decisão:**
  1. `ai_providers_pool` passa a ter **uma linha por modelo** e ganha colunas para os limites reais: `daily_request_limit`, `requests_used_today`, `rpm_limit`, `tpm_limit`. Seeds com os valores verificados em `01/12/2026` (fonte: painel da conta), a reconferir mensalmente. Limites ficam no banco, nunca no código.
  2. `ai_token_ledger` passa a contar **tentativas e respostas `429`** (rate limit) além de tokens/latência; o `ResourceQuotaGovernor` alerta aos 80% do limite **mais restritivo** entre tokens e requisições, e escolhe o provedor considerando RPD.
  3. Provedor padrão do AI Studio na Sprint 2: um modelo da faixa de maior cota diária (`Flash Lite`). Modelos de cota baixa (`20 RPD`) ficam fora do roteamento do dia a dia. A Arena de Debate completa gasta 3 chamadas e deve contar contra o RPD.
  4. Groq: limite de TPM por requisição (`8K`) deve ser validado no tamanho do prompt antes de enviar.
  5. **Dados sensíveis (e-mails, faturas, arquivos pessoais) nunca vão para provedores `FREE_POOL`**, porque o nível gratuito pode usar os dados para treino (já previsto na seção 6 do guia). Triagem de Gmail na Sprint 6 usa só o Ollama local.
- **Motivo:** Os limites reais variam por modelo e não cabem no esquema do template 11.4 (que possui apenas `daily_token_limit`), e adicionar colunas altera o template (exigindo ADR pela Regra 8).
- **Adendo Sprint 1 (02/12/2026 — Regra 8):**
  - `daily_token_limit` aceita `NULL` com semântica estrita de **"não informado"** pelo provedor — **nunca** deve ser interpretado como ilimitado nos `FREE_POOL` (nessas linhas, o `ResourceQuotaGovernor` controla por `daily_request_limit` e `tpm_limit`).
  - Desvios de esquema sobre o template 11.4 formalizados pela Regra 8: `provider_name` ampliado de `VARCHAR(50)` para `VARCHAR(80)` (comporta `provedor:modelo`) e `tokens_in` / `tokens_out` em `ai_token_ledger` com `DEFAULT 0` (permite gravar tentativas e `429` sem consumo de tokens).

---

### ADR-012: Stack Java 21 / Spring Boot 3.5.6, Spring Security, JJWT e H2 em Testes (Sprint 2)
- **Data:** 03/12/2026
- **Status:** Aprovado (promovido no encerramento da Sprint 2 por autorização do usuário em 03/12/2026)
- **Decisão:** Formalizar as escolhas concretas do módulo `01-cloud-core/` que o Guia Mestre v4 deixou abertas fora do `pom.xml`:
  1. **Versão confirmada do núcleo:** Java `21`, **Spring Boot `3.5.6`** (`spring-boot-starter-web`, `data-jpa`, `validation`), `postgresql` em runtime e **Maven Wrapper (`./mvnw` / `mvnw.cmd`)** alinhado ao `Dockerfile` do template 11.2 (`eclipse-temurin:21-jdk` -> `jre`).
  2. **Spring Security (`spring-boot-starter-security`):** cadeia stateless em duas ordens (`@Order(1)` em `/api/internal/**` exigindo `X-API-Key` com digest SHA-256/`MessageDigest.isEqual` e fail-fast na inicialização se `WORKER_API_KEY` estiver vazia, curta ou placeholder; `@Order(2)` com `JwtFilter`, BCrypt para usuário único, `LoginRateLimiter` em memória sem confiar em `X-Forwarded-For` e hardening `404` uniforme sem `spring-boot-starter-actuator`, sem stack trace e CORS sem `*` nem origem padrão fixa no código).
  3. **JJWT `0.12.6` (`jjwt-api`, `jjwt-impl`, `jjwt-jackson`):** assinatura e verificação travadas estritamente em **`HS256`**, exigindo `JWT_SECRET >= 256 bits` não placeholder na inicialização e rejeição explícita de tokens sem assinatura (`alg=none`) ou de outro algoritmo.
  4. **H2 (`com.h2database:h2`) em escopo `test`:** adotado com `MODE=PostgreSQL` apenas para testes unitários, Web/MockMvc e JPA rápidos sem subir banco externo. **Limitação explícita:** o H2 **não** valida tipos nativos `vector(768)`, `JSONB` nem `ddl-auto: validate` contra o schema real de `scripts/init.sql`; essa validação continua obrigatória contra o Postgres real (`ultron-db`) executado pelo usuário pela Regra 2 Opção A.
  5. **Critério de seleção no `FREE_POOL` (`NORMAL`/`MEDIUM`), valores de `complexity` e mapeamento `502`/`503` UTF-8:**
     - **Seleção `3.1` vs `3.5` no modo `NORMAL`:** `ResourceQuotaGovernor.freePoolComparator()` ordena candidatos elegíveis por: (1) `burnRateAlert == false` primeiro (`< 80%`), (2) `flashLitePriority` (`0` para `google:gemini-3.5-flash-lite` e `google:gemini-3.1-flash-lite`; `1` para demais), (3) menor `maxUtilizationRatio` (`requests_used_today / daily_request_limit`), (4) maior `remainingRequests` e (5) desempate lexicográfico em `providerName` (`3.1` antes de `3.5`). Com ambos iniciando em `0/500 RPD`, chamadas consecutivas em `NORMAL` (como as 3 da Arena de Debate) alternam automaticamente 50/50 entre `gemini-3.1-flash-lite` e `gemini-3.5-flash-lite`.
     - **Valores válidos de `complexity` em `/api/ask` e `/api/debate`:** `LOW`, `NORMAL` (padrão quando omitido/vazio), `MEDIUM` e `CRITICAL` (`manual-handoff`); valores fora dessa lista retornam `400 Bad Request` com a mensagem explícita dos valores aceitos (sanitizada sem vazar nomes de classes ou pacotes).
     - **Erros de provedor (`RestClientException` / upstream), timeout (`504`), retry curto e UTF-8:** falhas HTTP/comunicação/deserialização no `GeminiClient` aplicam retry curto com backoff (`gemini-max-attempts: 2`, `gemini-retry-backoff-ms: 300`, apenas em `5xx`, resposta vazia ou `ResourceAccessException`; nunca em `429`/`4xx`) consumindo **1 unidade** do circuit breaker por tentativa lógica. Exceções viram `AiProviderException`, são gravadas no `ai_token_ledger` (com `tokens 0/0`, `attempt_count` real e `http_status = NULL` em timeout/rede) e mapeadas no `UniformErrorHandler` para `504 Gateway Timeout` (timeout/`ResourceAccessException`), `503 Service Unavailable` (`429`/`503`) ou `502 Bad Gateway` (demais erros HTTP/cliente upstream), com log da cadeia `Caused by` sanitizada no servidor (nunca na resposta HTTP e sem `x-goog-api-key`/body) e `charset=UTF-8` forçado (`server.servlet.encoding.force=true` e filtros de segurança).
- **Motivo:** O Guia Mestre v4 (seção 11) informa expressamente que `pom.xml`, segurança (JWT/ApiKey) e testes são lacunas a completar na Sprint 2; registrar a versão, as limitações do H2 e os contratos operacionais garante auditabilidade e compatibilidade antes do merge.

---

### ADR-013: Desvios Controlados de Deploy (B1/Oracle), Backup Obrigatório via rclone e Tailscale Funnel sem `/api/internal/*` (Sprint 4)
- **Data:** 04/12/2026 (Aprovado: 06/12/2026)
- **Status:** Aprovado (com adiamento aceito pelo usuário em 06/12/2026 do teste externo 4G no Tailscale Funnel)
- **Decisão:** Formalizar os desvios controlados sobre os Templates 11.12 e 11.13 (Regra 8) para atender simultaneamente o modo provisório **Plano B1** (Windows 11) e a migração futura para **Oracle Cloud Always Free**:
  1. **`scripts/deploy-oracle.sh` (Template 11.12 + preflight + modo `--b1`):**
     - Mantém o fluxo da Oracle como modo padrão (`--oracle`), adicionando *preflight* explícito que bloqueia execução contra placeholders (`TAILSCALE_ORACLE_IP=100.x.x.x`, `DOMAIN=seu-subdominio.duckdns.org`, segredos placeholder ou `SSH_KEY` ausente) e evita enviar `01-cloud-core/target/`, `.venv/`, `__pycache__/`, `backups/` e `.env*` durante o empacotamento remoto (`tar`), mantendo `scp` explícito de `docker-compose.cloud.yml`, `Caddyfile`, `.env` (`chmod 600`) e agendamento `crontab` das `03:00`.
     - Adiciona modo `--b1` (e `--dry-run` / `--env-file`) para subir localmente `docker compose -f docker-compose.cloud.yml -f docker-compose.pc.yml up -d --build`, validar `http://127.0.0.1:8080/api/health` e invocar `scripts/setup-b1.ps1`.
  2. **`scripts/backup.sh` (Template 11.13 endurecido pela ADR-008):**
     - Usa diretório portável `BACKUP_DIR="${BACKUP_DIR:-$(pwd)/backups}"` (funciona em `~/ultron/backups` na Oracle e em `backups/` no Windows B1), detecta automaticamente `rclone.exe` em `%LOCALAPPDATA%\Microsoft\WinGet\Links` no Windows e lê variáveis do `.env` sem expandir `$`/`$$` em hashes bcrypt.
     - Escreve primeiro em `"$FILE.tmp.$$"` com `trap` de limpeza, valida `gzip -t` e tamanho `> 0` antes de mover atomicamente para `"$FILE"`, mantendo retenção local de 7 dias.
     - Torna `rclone` e `RCLONE_REMOTE` **obrigatórios por padrão** (`LOCAL_ONLY=false`, falha com `exit 1` se ausentes, eliminando *skip* silencioso no B1), permitindo bypass apenas com `--local-only` explícito para testes/diagnósticos locais.
     - Inclui `--verify-restore [ARQUIVO]` para executar teste automatizado de restauração em contêiner limpo descartável (`ultron-db-restore-test`, sem `init.sql`), validando `\dx`, `\dt` e `ai_providers_pool`.
  3. **`scripts/setup-b1.ps1` e Bloqueio de `/api/internal/*` no Tailscale Funnel:**
     - Configura o Tailscale Funnel no B1 por **allowlist explícita de prefixos públicos** (`tailscale funnel --bg --set-path=...`) expondo apenas `/api/health`, `/api/auth`, `/api/ask`, `/api/debate` e `/api/quotas` -> `http://127.0.0.1:8080/...`, deixando `/` e `/api/internal/*` fora do Funnel (`404` na borda antes do `cloud-core`), enquanto `03-local-worker` continua em `http://127.0.0.1:8080/api/internal/*`. Inclui `-ResetFunnelOnly` para desligamento seguro quando em modo estritamente local.
     - Caso o futuro teste real em 4G revele redirecionamento `301` do `ServeMux` em rotas sem barra final (`POST /api/ask`, `GET /api/health`), prevê como *fallback* um micro-proxy Caddy no modo B1 (`127.0.0.1:8081` respondendo `404` em `/api/internal*`).
     - Registra a tarefa agendada `UltronBackup` às `03:00` no Windows (equivalente ao `crontab` da Oracle).
- **Motivo:** Garantir operação segura em R$ 0,00 no Plano B1 sem alterar `docker-compose.cloud.yml` ou `Caddyfile` da Sprint 1 (Regra 3), eliminar falhas silenciosas de backup e impedir exposição pública de `/api/internal/*`.

---

### ADR-014: Escopo Reduzido da Sprint 5 (Backend Jobs + APIs), Adiamento do `02-web-hud` e Persistência de Briefings (Sprint 5)
- **Data:** 06/12/2026
- **Status:** Aprovado (decisão explícita do usuário em 06/12/2026)
- **Decisão:**
  1. **Adiamento do `02-web-hud` (Web/PWA/App celular) para etapa futura:**
     - Por decisão do usuário na Sprint 5, a pasta `02-web-hud/` permanece reservada apenas com `.gitkeep` (sem frontend React/PWA, sem Capacitor/APK e sem exposição LAN/Vercel nesta sprint).
     - Como consequência, `docker-compose.pc.yml` (`127.0.0.1:8080:8080`), `.env.example` e `scripts/setup-b1.ps1` permanecem fechados no modo loopback local (`ADR-008` / `ADR-013`) até que o frontend/app venha a ser construído no futuro.
  2. **Persistência, unicidade e segurança de `BriefingJob` (`06:30`) e `ClosingJob` (`22:30` `America/Cuiaba`) + *catch-up*:**
     - Os briefings diários e *catch-ups* (`ADR-008`) usam exclusivamente as tabelas já existentes em `scripts/init.sql` (`daily_events_inbox`, `chat_conversations`, `chat_messages`), preservando `ddl-auto: validate` e o volume `pg_data` em produção sem exigir recriação do banco nem migração destrutiva.
     - A idempotência diária usa marcadores `source = 'BRIEFING_JOB'` / `'CLOSING_JOB'` e `category = 'MORNING:<YYYY-MM-DD>'` / `'CLOSING:<YYYY-MM-DD>'` no fuso `America/Cuiaba`, com `priority = 'CATCH_UP'` quando executado após a janela programada, protegida pelo índice único parcial `idx_daily_events_unique_job` em `scripts/init.sql` (e fallback em `DataIntegrityViolationException`), além de `POST /api/briefings/run` idempotente por padrão (`force=false`) e sujeito ao `ResourceQuotaGovernor` / *circuit breaker*.
     - Seguindo a `ADR-011` ponto 5 e defesa contra *prompt injection*, `POST /api/inbox` valida `category` estritamente como identificador seguro (`^[A-Za-z0-9_-]{1,32}$`), bloqueia `source` reservado ao agendador e `BriefingService` envia ao `FREE_POOL` apenas contagens e categorias sanitizadas, mantendo o texto livre de `summary` restrito ao banco local.
- **Motivo:** Priorizar a entrega e validação do núcleo de agendamento/briefing e contratos REST do `01-cloud-core` sem acoplar o projeto agora a frontend web, Vercel ou empacotamento mobile.

---

### ADR-015: Integração Telegram na Sprint 6 via Long Polling Autenticado por Chat ID e Variáveis no Compose (Sprint 6)
- **Data:** 06/12/2026
- **Status:** Aprovado (escopo mínimo Sprint 6 — Telegram selecionado pelo usuário)
- **Decisão:**
  1. **Comunicação outbound (`getUpdates` + `sendMessage`) em vez de webhook público:** O `01-cloud-core` recebe comandos do usuário via *long polling* autenticado (`POST /bot<TOKEN>/getUpdates`) em *thread pool* dedicada (`SchedulerConfig`, pool `3`, *backoff* limitado a `60s`) e aceita comandos **exclusivamente** quando `message.chat.id` coincide em tempo constante (`MessageDigest.isEqual`) com `TELEGRAM_CHAT_ID` numérico (ignorando bots e outros chats). Isso evita abrir nova superfície pública no `SecurityConfig` e funciona tanto no Plano B1 com `Tailscale Funnel` desligado (`AllowFunnel=False`) quanto na futura VM Oracle sem alterar `Caddyfile` ou `scripts/setup-b1.ps1`.
  2. **Alertas proativos, comando de chat e proteção contra vazamento de token:** `BriefingService` envia automaticamente briefings (`06:30`), fechamentos (`22:30`) e *catch-ups* recém-gerados ou forçados, enquanto `AiExecutionService` / `ResourceQuotaGovernor` enviam alerta de *burn rate* (`>= 80%`) deduplicado 1x por provedor por dia (`America/Cuiaba`), sem nunca interromper o fluxo principal caso a API do Telegram falhe. Comandos disponíveis: `/start`, `/help`, `/status`, `/quotas`, `/briefing [morning|closing]`, `/jarvis`, `/ultron`, `/visao`, `/debate`, `/novo` e texto livre para a persona ativa. `TelegramClient` e `UniformErrorHandler` mascaram `/bot<TOKEN>` e tokens de bot em logs e mensagens, e `GET /api/integrations/telegram/status` / `POST /api/integrations/telegram/test` exigem JWT `ADMIN` sem expor token ou `chat_id`.
  3. **Desvio controlado em `docker-compose.cloud.yml` e `.env.example` (`Regra 3` / `ADR-008`):** Adicionadas as variáveis opcionais `TELEGRAM_BOT_TOKEN=${TELEGRAM_BOT_TOKEN:-}`, `TELEGRAM_CHAT_ID=${TELEGRAM_CHAT_ID:-}` e `TELEGRAM_POLLING_ENABLED=${TELEGRAM_POLLING_ENABLED:-true}` no serviço `cloud-core` e no `.env.example`, mantendo `scripts/init.sql` (`ddl-auto: validate`), `docker-compose.pc.yml` e os demais mini-sprints da Sprint 6 (Gmail, Alexa, RAG e Fábrica de Código) intactos para sessões futuras.
- **Motivo:** Entregar canal móvel funcional de alertas e chat rápido com custo R$ 0,00 e superfície de ataque mínima no Plano B1, preservando compatibilidade direta com a Oracle Cloud.

---

### ADR-016: Escopo Localhost + Proxy Vite da Sprint 5B, Ponte `LocalWorkerOllamaClient` Fail-Closed e Python 3.13.9 no Worker (Sprint 5B)
- **Data:** 06/12/2026
- **Status:** Aprovado (parecer do Arquiteto Sênior Claude na Seção 6 de `docs/REVISAO_GERAL_PROJETO.md` e autorização do usuário)
- **Decisão:**
  1. **Exposição escalonada do `02-web-hud` (Sprint 5B somente `localhost` + proxy Vite):**
     - Na **Sprint 5B**, o frontend `02-web-hud/` (React + TypeScript + Tailwind + Vite + PWA) opera exclusivamente em **`127.0.0.1` (`localhost`)** usando o **proxy de desenvolvimento/preview do Vite** (`/api/*` -> `http://127.0.0.1:8080` por padrão, configurável via `VITE_PROXY_TARGET` para testes locais, removendo o cabeçalho `Origin` no proxy local para manter o comportamento *same-origin* sem abrir CORS no núcleo).
     - `docker-compose.pc.yml` (`127.0.0.1:8080:8080`), `.env.example`, `Caddyfile` e `scripts/setup-b1.ps1` (`AllowFunnel=False`) permanecem fechados sem exposição na rede local (`0.0.0.0` / LAN) nem na internet pública durante a Sprint 5B.
     - **Evolução escalonada pós-5B:** o acesso móvel no Plano B1 será habilitado futuramente via **Tailscale Serve privado** (`HTTPS *.ts.net` restrito à malha VPN privada do usuário), enquanto **Tailscale Funnel + deploy na Vercel** ficam reservados para a etapa na Oracle Cloud (que contará previamente com ADR própria de endurecimento do `Caddyfile` bloqueando `/api/internal*` na borda + override expondo `8080` apenas em `${TAILSCALE_ORACLE_IP}` e adoção do **Flyway** na 1ª alteração de schema com `init.sql` congelado como `V1` + `baselineOnMigrate=true`).
  2. **Ponte `01-cloud-core -> 03-local-worker` (`LocalWorkerOllamaClient` fail-closed):**
     - Implementado `LocalWorkerOllamaClient` no `01-cloud-core` conectando em `${LOCAL_WORKER_URL}/ollama/generate` e `/ollama/embed` com cabeçalho `X-API-Key` (`WORKER_API_KEY`) e allowlist estrita (`qwen2.5-coder:7b` / `nomic-embed-text:latest`).
     - Requisições marcadas com `sensitive=true` (como o toggle `"Dado sensível (somente local)"` no HUD) operam em modo estrito **fail-closed**: roteiam exclusivamente para `ollama-qwen-7b` e retornam `503` (ou `504` em timeout) caso o nó local esteja offline, em `GAMING`/`ECO`, com erro de chave ou inacessível, **nunca** fazendo *fallback* para provedores `FREE_POOL` ou `manual-handoff` (`ADR-011` ponto 5). No canal Telegram (`ADR-015`), `sensitive` permanece `false` por trafegar em servidor terceiro.
  3. **Versão oficial do Python em `03-local-worker`:**
     - Oficializar que `03-local-worker/.venv` no Windows 11 opera com **Python `3.13.9`** (em substituição à referência inicial `3.12` do Guia Mestre v4, já validada com `30/30` testes `pytest` na Sprint 3).
- **Motivo:** Garantir que o HUD web/PWA e o toggle de dados sensíveis sejam construídos e validados localmente sem ampliar a superfície de ataque do Plano B1 antes da rotação de segredos e sem depender de cadastro na Oracle ou publicação externa imediata.

---

### ADR-017: Flyway (`V1` Baseline + `V2`), Módulo de Perfis/Rotina/Backups e Cérebro Blindado do J.A.R.V.I.S. (Sprint 6)
- **Data:** 06/12/2026
- **Status:** Aprovado (diretriz Flyway aprovada pelo arquiteto Claude na Seção 6 de `docs/REVISAO_GERAL_PROJETO.md` e escopo J.A.R.V.I.S. confirmado pelo usuário)
- **Decisão:**
  1. **Introdução do Flyway (`flyway-core` + `flyway-database-postgresql`):**
     - `scripts/init.sql` permanece congelado na raiz e é espelhado literalmente em `01-cloud-core/src/main/resources/db/migration/V1__baseline_init.sql`.
     - `application.yml` habilita `spring.flyway.enabled: true`, `baseline-on-migrate: true`, `baseline-version: 1` e `validate-on-migrate: true`, preservando `spring.jpa.hibernate.ddl-auto: validate` para garantir integridade do volume `pg_data` existente no Plano B1 e compatibilidade com deploys novos na Oracle.
     - O perfil `test` com H2 (`ADR-012`) mantém `spring.flyway.enabled: false` e `ddl-auto: create-drop` porque a `V1` usa recursos nativos PostgreSQL (`CREATE EXTENSION vector`, `vector(768)`, `JSONB` e índice parcial `WHERE`); a aplicação real das migrações `V1+V2` é validada contra container `pgvector/pgvector:pg16`.
  2. **Migração `V2__jarvis_profiles_routines_backups.sql`:**
     - `persona_profiles`: estrutura única da tríade (semeada com `jarvis`, `ultron` e `visao`) contendo `slug`, `display_name`, `subtitle`, `accent_theme`, `system_prompt`, `temperature`, `max_output_tokens`, `default_complexity`, `sensitive_by_default`, estilo (`tone`, `verbosity`, `sarcasm_level`, `addressing`) e ficha `user_context` (rotina TRAEL/UNIC, fuso `America/Cuiaba`, segurança operacional), permitindo personalização imediata do J.A.R.V.I.S. e expansão direta para U.L.T.R.O.N. e V.I.S.Ã.O. na sessão seguinte.
     - `daily_routines`: agenda recorrente (`DAILY`, `WEEKLY`, `MONTHLY`, `ONCE`) em `America/Cuiaba` para alimentar o contexto do chat e os briefings automáticos.
     - `backup_history`: registro de execuções, tamanho, sincronia `rclone` e verificação de restore para alimentar o `BriefingService`.
  3. **Cérebro Blindado, Memória Real, Hiperparâmetros e Briefing Enriquecido:**
     - `PersonaContextBuilder` + interface extensível `ContextContributor` (SPI) classificam cada bloco como `SAFE_METADATA` ou `SENSITIVE_LOCAL_ONLY` (`ADR-011` ponto 5 / `ADR-014` / `ADR-016`): quando `sensitive=false` (elegível ao `FREE_POOL`), dados sensíveis são descartados na raiz antes do envio, e dados externos/usuário são delimitados contra *prompt injection*.
     - `AiExecutionService.ask(...)` passa a injetar histórico recente de `chat_messages` (suportando múltiplas personas na mesma conversa com `1` chamada FinOps por turno) e repassa `AiCallOptions` (`temperature`, `maxOutputTokens`) ao `GeminiClient` (`generationConfig`) e ao `LocalWorkerOllamaClient` (`options.temperature` e `options.num_predict`, já suportadas pelo `03-local-worker` sem alterar código da Sprint 3).
     - `BriefingService` remove o limite artificial de 6 linhas e consolida rotina do dia, prazos/faturas próximos de `daily_events_inbox`, telemetria do PC/worker, cotas, `user_overrides` e `backup_history`.
     - Novos endpoints JWT `ADMIN` `/api/personas/**` e `/api/routines/**`, mais `POST /api/internal/backups` sob `@Order(1)` (`X-API-Key`).
  4. **Desvio controlado em `scripts/backup.sh` (`Regra 3`):**
     - Ao concluir um backup real (não `--dry-run`), se `WORKER_API_KEY` estiver configurada no `.env` e `curl` disponível, `scripts/backup.sh` envia notificação não bloqueante (`|| true`) para `POST ${BACKUP_REPORT_URL:-http://127.0.0.1:8080/api/internal/backups}` sem jamais falhar o backup se o núcleo estiver desligado.
- **Motivo:** Viabilizar evolução segura de schema em bancos vivos, personalização operacional máxima do J.A.R.V.I.S. com isolamento estrito de dados sensíveis e base modular pronta para a expansão da tríade e integrações futuras.
- **Adendo `V3` (10/12/2026 — Perfil Livre sem TRAEL):** Adicionada a migração `V3__jarvis_free_agent_no_trael.sql` removendo o vínculo e a rotina padrão da `TRAEL` (`daily_routines`) e tornando o perfil padrão do J.A.R.V.I.S. (`V3`, `PersonaProfileService` e `prompts/jarvis.md`) um agente livre e proativo sem foco único ou dependência de horário fixo, priorizando análise ampla (vagas, recibos, faturas, cuidados pessoais, estudos, backups e riscos) com destaque de urgência.

---

### ADR-018: APIs (Groq LLM + Whisper STT + Gmail Read-Only), Autonomia Segura do Worker (`WORKER_ALLOWED_ROOTS`), Flyway `V4` e Tríade Proativa (Sprint 6 — Etapa 2)
- **Data:** 10/12/2026
- **Status:** Aprovado (escopo Sprint 6 Etapa 2 definido pelo usuário em 10/12/2026 mantendo APK/celular adiado para Etapa 3)
- **Decisão:**
  1. **Conector OpenAI-Compatible (`OpenAiCompatibleClient` — Groq LLM + `whisper-large-v3-turbo` STT):**
     - `OpenAiCompatibleClient` (`01-cloud-core/ai/`) implementa `AiClient` para `/chat/completions` (habilitado inicialmente para `groq:*` em `https://api.groq.com/openai/v1`, mantendo `PAID`/`OPENAI_API_KEY` bloqueados por padrão no `ResourceQuotaGovernor`) e `/audio/transcriptions` com `whisper-large-v3-turbo`.
     - `POST /api/audio/transcribe` (JWT `ADMIN`, limite `10 MB`, allowlist de áudio) consome o circuit breaker, RPD/RPM (`2000 RPD` / `20 RPM`) e grava no `ai_token_ledger` sob `groq:whisper-large-v3-turbo`; em modo `sensitive=true`, falha fechado com `503` (`SensitiveDataLocalRequiredException`), pois não envia áudio privado ao `FREE_POOL` (`ADR-011` ponto 5). O `ResourceQuotaGovernor` exclui modelos de áudio/STT do roteamento de chat.
  2. **Gmail API *Read-Only* com Triagem Estrita no Ollama Local (`ADR-011`):**
     - `GmailClient` + `GmailTriageService` (`01-cloud-core/integrations/gmail/`) realizam exclusivamente chamadas OAuth2 de renovação de token e leituras `GET` (`gmail.readonly`) usando `GMAIL_CLIENT_ID`/`GMAIL_CLIENT_SECRET`/`GMAIL_REFRESH_TOKEN` ou arquivos em `05-integrations-vault/` (`/app/vault:ro`).
     - A classificação/triagem de e-mails executa **estritamente** via `LocalWorkerOllamaClient` (`sensitive=true`, `ollama-qwen-7b`), falhando fechado em `503` quando o PC estiver offline, em `GAMING` ou em `ECO`, e nunca enviando conteúdo de e-mail para `FREE_POOL`. E-mails já processados são deduplicados em `gmail_triage_log` sem armazenar corpo/remetente na tabela de log.
  3. **Autonomia Segura no PC (`03-local-worker` + `WORKER_ALLOWED_ROOTS` + Requeue em `GAMING`/`ECO`):**
     - Adicionada *allowlist* obrigatória `WORKER_ALLOWED_ROOTS` (com comportamento *fail-closed* se vazia) no `03-local-worker`, bloqueando symlinks que apontem para fora das raízes, raízes de drive, pastas do sistema, `.env`, `*.key`, `*.pem`, `05-integrations-vault` e `.git`.
     - Novas rotas autenticadas (`X-API-Key`, respeitando política `503` em `GAMING`/`ECO` pela `ADR-010`) e mantendo `app = FastAPI(title="ultron-local-worker", lifespan=lifespan)` logo após `lifespan` (`Regra 9`): `POST /files/list`, `POST /files/read` (texto e extração PDF em stdlib com teto `WORKER_MAX_READ_BYTES`) e `POST /shortcuts/run` (catálogo fechado `OPEN_ALLOWED_DIR`, `OPEN_ALLOWED_FILE`, `OPEN_ALLOWED_URL` HTTPS e `LAUNCH_ALLOWED_APP` via `WORKER_ALLOWED_APPS`, sem `shell=True`).
     - `FILE_JANITOR`, `CODE_FACTORY` (com geração de `ULTRON_REPORT.md` + relatório estruturado retornado ao núcleo) e `RAG_INDEX` (chunking + `nomic-embed-text:latest` local em `IDLE` enviando para `POST /api/internal/rag/upsert`) passam a validar estritamente `WORKER_ALLOWED_ROOTS`.
     - Nova rota `POST /api/internal/tasks/{id}/requeue` (`X-API-Key`) devolve tarefas abortadas por `GAMING`/`ECO` de `RUNNING` para `PENDING` (`completed_at = NULL`), preservando o erro `400 Bad Request` quando `/done` recebe `PENDING`.
  4. **Schema Flyway `V4__autonomia_preferencias_rag.sql` (`Regra 3` / `ADR-017`):**
     - Cria `user_preferences` e `gmail_triage_log`; adiciona `compressed_summary`, `compressed_up_to_message_id` e `contains_sensitive` em `chat_conversations`; adiciona `result_json JSONB` em `local_task_queue`; adiciona `chunk_index`, `content_hash`, `created_at` e índice único `(file_path, chunk_index)` em `knowledge_embeddings`; e semeia `groq:whisper-large-v3-turbo` em `ai_providers_pool`. `scripts/init.sql` e `V1` permanecem congelados.
  5. **Tríade Proativa, Tool Calling Controlado, Radar no HUD, U.L.T.R.O.N. FinOps e V.I.S.Ã.O. RAG + Compressor:**
     - **Tool calling controlado:** `ControlledToolExecutor` executa até 3 ações validadas por turno de chat (`create_inbox_item`, `create_routine`, `save_preference`, `enqueue_worker_task`, `run_safe_shortcut`, `list_allowed_files`, `read_allowed_file`), sem ações destrutivas e garantindo que conteúdos lidos de arquivos locais nunca sejam devolvidos a provedores `FREE_POOL`.
     - **Aprendizado por preferência (`user_preferences`):** aprendizado contínuo via chat, sinais automáticos de `user_overrides` (Arena `Ignorar`) e endpoints `/api/preferences/**`, injetados por `UserPreferencesContextContributor` com respeito ao flag `sensitive`.
     - **Radar automático de urgência:** `UrgencyRadarService` + `UrgencyRadarJob` + `GET /api/radar` consolidam urgências reais (prazos/faturas, catch-ups, cotas >= 80%/cooldown, backups atrasados, falhas em fila/overrides) em tempo real no HUD e Telegram sem custo extra de LLM.
     - **U.L.T.R.O.N. FinOps real + Arena com contexto:** `FinOpsLedgerContextContributor` injeta agregações reais do `ai_token_ledger` (24h/7d) e `project_reports`; `AiExecutionService.debate(...)` habilita `includeOperationalContext=true` mantendo o filtro `SAFE_METADATA`/`SENSITIVE_LOCAL_ONLY`.
     - **V.I.S.Ã.O. Compressor + RAG `pgvector`:** `MemoryCompressorService` condensa conversas longas em até 5 tópicos objetivos (`POST /api/conversations/{id}/compress` e automático acima do limiar, respeitando `contains_sensitive`), e `KnowledgeRagService` + `KnowledgeRagContextContributor` indexam e consultam `04-knowledge-base/` em `knowledge_embeddings` (`vector(768)` HNSW, `SENSITIVE_LOCAL_ONLY`).
  6. **Desvio controlado em `docker-compose.cloud.yml` e `.env.example` (`Regra 3`):**
     - Adicionadas variáveis opcionais `GROQ_BASE_URL`, `GROQ_DEFAULT_MODEL`, `GMAIL_*`, `APP_KNOWLEDGE_BASE_DIR` e volumes `:ro` `./04-knowledge-base:/app/knowledge-base:ro` e `./05-integrations-vault:/app/vault:ro` no `cloud-core`.
- **Motivo:** Dar autonomia operacional real no PC e nas APIs gratuitas (Groq/Whisper/Gmail) mantendo custo R$ 0,00, proteção estrita de dados privados no Ollama local (`ADR-011`) e preparação sólida antes do futuro App Desktop/APK.

---

### ADR-019: Evolução do Cérebro J.A.R.V.I.S. (`V5`), Isolamento XML de Lições, Travas de Confirmação e Matemática Pronta no Contexto (Sprint 6 — Etapa 2B)
- **Data:** 11/12/2026
- **Status:** Aprovado (refinamento arquitetural após auditoria de personalização sobre `main` `f0a70b0`, antes da Etapa 3 Desktop Systray)
- **Decisão:**
  1. **Separação de blocos XML no `PersonaContextBuilder`:**
     - `user_preferences` deixa de ser injetado dentro de `<dados_operacionais_somente_leitura>` e passa a ocupar bloco próprio `<licoes_e_preferencias_aprendidas>...</licoes_e_preferencias_aprendidas>`, com reforço explícito de que lições nunca sobrepõem regras de segurança nem confirmação humana.
     - `stripControlTags` e `stripPassiveBlocksAndControlTags` sanitizam também as novas tags de lições e blocos passivos contra *prompt injection*.
  2. **Travas de código e confirmação explícita para impacto no PC (`ControlledToolExecutor` + HUD):**
     - Chamadas automáticas `<tool_call>` de `FILE_JANITOR` com `dry_run=false` e de `run_safe_shortcut` são bloqueadas para execução direta e retornam status `CONFIRMATION_REQUIRED` com payload estruturado; chamadas `FILE_JANITOR` sem `dry_run=false` são forçadas em código para `dry_run=true` (apenas simulação).
     - O HUD (`HomeChatPage`) exibe botões explícitos de confirmação/simulação/recusa acionando as rotas autenticadas JWT (`/api/worker/shortcuts/run` e `/api/worker/tasks`) somente após clique do operador.
  3. **Cálculos prontos no código e gatilho cirúrgico real de sarcasmo:**
     - `InboxAndBackupContextContributor` passa a entregar contagens `48h`/`72h`/atrasados, contagem regressiva exata por item em modo local (`ATRASADO ...` / `VENCE EM ...`) e idade em horas/estado `stale36h` do último backup.
     - `NodeAndQuotaContextContributor` detalha provedores `FREE_POOL` em `COOLDOWN` ou `>= 70%` (`BURN>=80%`).
     - `OverridesContextContributor` ativa `flagSarcasmoCirurgico=ATIVO` exclusivamente quando `failedCount > 0`.
  4. **Aprendizado contínuo no mesmo turno (0 chamadas extras de IA):**
     - `UserPreferenceService.learnFromUserMessage` sanitiza blocos passivos antes da extração e amplia o aprendizado automático para capturar correções operacionais em linguagem natural (`"errado, ..."`, `"não faça..."`, `"da próxima vez..."`) como `source='INFERRED'` (`0.60`), mantendo filtro estrito `SECRET_LIKE_PATTERN`.
  5. **Migração `V5__jarvis_brain_v5.sql`:**
     - Atualiza o perfil padrão `jarvis` em `persona_profiles` (sincronizado com `PersonaProfileService` e `prompts/jarvis.md`), adotando `[clock_cuiaba]`, formato `ALERTA:`, resposta explícita `"Nao tenho essa informacao"`, seções `AUTONOMIA`, `APRENDIZADO`, `SEGURANCA` (`OPCAO A`) e limite de sarcasmo.
- **Motivo:** Fechar a evolução cognitiva do J.A.R.V.I.S. sobre a infraestrutura PostgreSQL `V4` sem criar scripts paralelos (`memoria.json`), sem dobrar consumo de cota/RPM no `FREE_POOL` e travando ações de impacto no PC diretamente em código antes de iniciar a Etapa 3 (App PC em 2º plano).

---

### ADR-020: Ajuste Fino de Memória Plano B1, Governador Adaptativo (`2s` + Cooldown `45s` + Guarda de RAM) e Alternância `modo-jogo.ps1` (Sprint 6 — Etapa 2B)
- **Data:** 13/12/2026
- **Status:** Aprovado (solicitado pelo usuário em 13/12/2026 para reduzir footprint no PC de `16 GB` RAM mantendo folga para a IA local sob estresse e proteção total ao abrir jogos como Ghost Recon)
- **Decisão:**
  1. **Teto e retorno automático de RAM no Plano B1 (`docker-compose.pc.yml` + `.wslconfig`):**
     - `C:\Users\danie\.wslconfig` e `.wslconfig.template` passam de `memory=4GB` / `processors=4` / `swap=2GB` para **`memory=1536MB`**, **`processors=2`**, **`swap=1GB`**, **`autoMemoryReclaim=gradual`** e **`pageReporting=true`**, garantindo teto para picos de containers (`640m + 256m = 896m`) com devolução automática de *page cache* ao Windows quando ocioso.
     - `docker-compose.pc.yml` limita `ultron-db` (`mem_limit: 256m`, `shared_buffers=64MB`, `effective_cache_size=128MB`, `work_mem=4MB`, `maintenance_work_mem=32MB`, `max_connections=20`) e ajusta `ultron-core` (`mem_limit: 640m`, `JAVA_TOOL_OPTIONS="-XX:+UseSerialGC -Xms128m -Xmx448m -XX:MaxMetaspaceSize=160m"`, Tomcat `24` threads, Hikari `6` conexões) mantendo `docker-compose.cloud.yml` intacto para Oracle (`Regra 3`).
  2. **Threads, conexões e jobs enxutos no `01-cloud-core`:**
     - `application.yml` passa a adotar Tomcat limitado (`threads.max: 32` / `24` no PC, `min-spare: 2`) e HikariCP enxuto (`maximum-pool-size: 6`, `minimum-idle: 1`, `idle-timeout: 120000`).
     - `UrgencyRadarJob` salta a execução periódica de `buildSnapshot()` quando a integração Telegram não está configurada (`statusSnapshot().configured() == false`), preservando consultas ao vivo no `GET /api/radar`.
  3. **Governador adaptativo no `03-local-worker` (sem quebrar contrato `ADR-010`):**
     - `resource_governor.py` amplia `GAME_EXES` apenas com executáveis reais de jogos (ex.: `grb.exe`, `grb_vulkan.exe`, `grw.exe`, `ghostrecon.exe` — sem *launchers* residentes como `upc.exe`), inclui detecção Win32 de janela em **tela cheia** exclusiva/*borderless* (ignorando shell, navegadores e IDEs), adiciona `antigravity.exe`/`cursor.exe` em `IDES`, acelera varredura para **`2s`** (`GOVERNOR_POLL_SECONDS`), aplica histerese pós-jogo de **`45s`** (`GAME_COOLDOWN_SECONDS`) e ativa guarda `LOW_RAM` abaixo de **`1800 MB`** livres (`WORKER_LOW_RAM_MB`), bloqueando tarefas pesadas automáticas de fila em `IDLE` via `poller.py`.
     - `ollama_proxy.py` envia `keep_alive` dinâmico em `/api/generate` (**`60s`** padrão; **`20s`** em `LOW_RAM`) mantendo o modelo quente sob uso contínuo e liberando VRAM automaticamente na ociosidade; `rag_indexer.py` descarrega o modelo de embedding (`keep_alive: 0`) ao fim de cada indexação em lote; `GET /state` expõe telemetria (`free_ram_mb`, `low_ram_guard`, `cooldown_remaining_s`, `ollama_keep_alive`) mantendo `/health` inalterado.
  4. **Alternância manual e limpeza de disco (`scripts/modo-jogo.ps1` + limpeza `qwen3:8b`):**
     - Criado `scripts/modo-jogo.ps1` com modos `Jogo` (para `UltronWorker`, descarrega Ollama, para containers, encerra Docker Desktop e roda `wsl --shutdown` zerando RAM/VRAM), `Trabalho` (sobe B1 enxuto + `UltronWorker`, com `-Build` opcional para recompilar e `-WithHudPreview` abrindo o build estático `--open` em vez de `npm run dev`) e `Status`.
     - Removido modelo exploratório não utilizado `qwen3:8b` (`5,2 GB` recuperados no SSD).
- **Motivo:** Reduzir o consumo ocioso do ecossistema no Windows de `16 GB` sem sacrificar estabilidade da IA local em picos nem arriscar quedas/stutter ao abrir jogos pesados como Ghost Recon.

---

### ADR-021: Integração Bidirecional com Obsidian ("Cérebro Conjunto") sem Mover o Repositório (Sprint 6 — Etapa 2C)
- **Data:** 21/12/2026
- **Status:** Aprovado (solicitado pelo usuário para unir Obsidian, Antigravity e personas J.A.R.V.I.S./U.L.T.R.O.N./V.I.S.Ã.O. de forma organizada)
- **Decisão:**
  1. **Isolamento do repositório vs. Vault Obsidian:**
     - O repositório `C:\JARVIS-ULTRO-VISAO` **permanece fora do Obsidian e do OneDrive** (evitando indexação de `node_modules/`, `target/`, `.venv/`, `.git/`, conflitos de sincronização e risco de exposição de `.env` / `05-integrations-vault/`).
     - `04-knowledge-base/` passa a operar como **Vault organizado ("Cérebro Conjunto")** pronto para abrir no Obsidian (`00-Painel-Cerebro.md`, `00-Entrada-e-Diario/`, `01-arquitetura/`..`04-financas/`, `05-Jarvis-Memoria/`, `06-Projetos/`, `99-Templates/`, `99-Anexos/`), com `.gitignore` ignorando `.obsidian/`, `.trash/`, anexos e notas pessoais/dinâmicas enquanto mantém a estrutura base versionada.
     - Vaults externos já existentes no PC (ex.: `OneDrive/Documentos/Obsidian Vault` e `Geral IA`) podem ser conectados para leitura e indexação RAG via `OBSIDIAN_VAULT_PATHS` + `WORKER_ALLOWED_ROOTS` sem precisar mover arquivos.
  2. **Leitura e RAG "Obsidian-Aware" multi-vault (`03-local-worker` + `01-cloud-core`):**
     - `security_paths.py`, `rag_indexer.py` e `KnowledgeRagService.java` ignoram `.obsidian/`, `.trash/`, `.smart-env/`, `.copilot/`, `.claudian/`, `.opencode/`, `node_modules/`, `.venv/`, `target/` e `99-anexos/`.
     - `chunk_markdown_obsidian` interpreta frontmatter YAML, cabeçalhos `#`–`####`, `#tags` e `[[wikilinks]]`; vaults externos recebem prefixo `<vault-slug>/` em `file_path` para evitar colisão no índice único `(file_path, chunk_index)`.
     - Adicionadas rotas internas (`X-API-Key`) `GET /api/internal/rag/hashes` e `POST /api/internal/rag/sync` para pular embeddings inalterados antes de chamar Ollama e remover chunks órfãos de notas apagadas ou renomeadas; `RAG_INDEX` passa a aceitar `mode="ALL_VAULTS"`.
  3. **Escrita controlada, espelhamento e privacidade (`ADR-011` + `ADR-019`):**
     - `03-local-worker/app/obsidian_bridge.py` expõe `GET /obsidian/status`, `POST /obsidian/search`, `POST /obsidian/note` e `POST /obsidian/daily/append` (`X-API-Key`, bloqueados com `503` em `GAMING`/`ECO` pela `ADR-010`), e `files_and_shortcuts.py` ganha `OPEN_OBSIDIAN_NOTE` (`obsidian://open?path=...`).
     - `01-cloud-core` expõe `ObsidianController` (`/api/obsidian/*`, JWT `ADMIN`) e `ObsidianBridgeService`, espelhando de modo **não bloqueante** briefings (`06:30`/`22:30`), memórias comprimidas da `V.I.S.Ã.O.` e relatórios `CODE_FACTORY`, além de sincronizar `user_preferences`, memórias e relatórios para `05-Jarvis-Memoria/`.
     - No chat, `search_obsidian` exige `sensitive=true` (`ADR-011`), `KnowledgeRagContextContributor` ativa automaticamente com `sensitive=true` diante de menções ao Obsidian, e `write_obsidian_note`/`append_obsidian_daily` exigem `CONFIRMATION_REQUIRED` com preview e botões explícitos no HUD.
  4. **Web HUD (`02-web-hud`) e Setup (`scripts/setup-obsidian.ps1`):**
     - Adicionada aba dedicada **Obsidian** (`ObsidianPage.tsx`) com status dos vaults, busca combinada (disco ao vivo + `pgvector`), captura na Nota Diária, criação/edição de notas, botão `Sincronizar Memoria`, `Reindexar Vaults` e `Abrir no Obsidian`.
     - Criado `scripts/setup-obsidian.ps1` (`-RegisterVault`, `-ApplyEnv`, `-RestartObsidian`, `-RestartWorker`, `-OpenObsidian`) gravando JSON/`.env` estritamente em **UTF-8 sem BOM** e abrindo notas via `obsidian://open?vault=...&file=...`, respeitando a `Regra 2`.
  5. **Auto-sync silencioso do Obsidian e build seletivo no PC (`03-local-worker` + `scripts/modo-jogo.ps1`):**
     - `ObsidianAutoSyncWatcher` (`AUTO_SYNC_WATCHER` em `obsidian_bridge.py`, acoplado ao `poller_loop` em `queue/poller.py`) calcula assinatura leve (`compute_vaults_signature` por `mtime_ns` + tamanho, sem ler conteúdo), aplica janela de *debounce* (`OBSIDIAN_AUTO_SYNC_DEBOUNCE_SECONDS=45`) e intervalo mínimo (`OBSIDIAN_AUTO_SYNC_MIN_INTERVAL_SECONDS=120`), respeita estados permitidos (`OBSIDIAN_AUTO_SYNC_STATES=IDLE,WORK,ACTIVE`), bloqueia `GAMING`/`ECO`/`LOW_RAM` e dispara `index_all_obsidian_vaults` (que pula hashes inalterados e poda órfãos no `pgvector`).
     - `scripts/modo-jogo.ps1` passa a calcular impressões digitais por camada (`core`, `hud`, `worker`/`.env`) em `backups/.last-deploy-state.json` para recompilar ou reiniciar apenas o que mudou em `-Mode Trabalho` (com `-NoSmartBuild` como escape), além de ganhar `-BackgroundHud` (servidor estático em segundo plano sem travar o terminal) e `-WithObsidian`.
- **Motivo:** Entregar um cérebro único entre humano, Obsidian, Antigravity e as 3 personas sem poluir o Obsidian com código/dependências, sem enviar notas pessoais para APIs externas e sem exigir rebuilds manuais desnecessários no dia a dia.

---

### ADR-022: Cancelamento e Remoção da Rota Web (`02-web-hud/` / PWA / Vercel) em Favor de Apps PC e Celular (Sprint 6)
- **Data:** 21/12/2026
- **Status:** Aprovado (decisão explícita do usuário em 21/12/2026)
- **Decisão:**
  1. **Remoção integral do módulo `02-web-hud/` e da hospedagem Vercel:**
     - Excluído todo o diretório `02-web-hud/` (frontend React + TypeScript + Tailwind + Vite + PWA, incluindo o arquivo `02-web-hud/public/organizador.html`), cancelando definitivamente o plano de HUD Web/PWA e deploy na Vercel.
     - A interação com o usuário passará diretamente para os futuros clientes dedicados da **Etapa 3: App PC em segundo plano + App Celular**, consumindo diretamente a API REST do `01-cloud-core`.
  2. **Limpeza dos scripts, documentação e Vault (`scripts/modo-jogo.ps1`, `README.md`, `04-knowledge-base/`):**
     - Removidos de `scripts/modo-jogo.ps1` os parâmetros `-WithHudPreview` e `-BackgroundHud`, `Stop-HudPort5173`, a verificação de porta `5173` em `Show-Status` e a impressão digital `hud` em `Save-DeployStamp`, preservando o smart-build (`core` e `worker`/`.env`) e `-WithObsidian`.
     - Atualizadas as notas em `04-knowledge-base/` (`00-Painel-Cerebro.md`, `Indice-Diario.md`, `Indice-Memoria-IA.md`, `JARVIS-ULTRO-VISAO.md`) e `README.md` para remover referências ao Web HUD/React/Vercel.
  3. **Preservação de `01-cloud-core`, `jarvis-pc-monitor/`, Tailscale Funnel e Caddy/Oracle (`Regra 3`):**
     - Mantidos intactos todos os endpoints REST, `LocalWorkerOllamaClient`, `ObsidianBridgeService`, infraestrutura `Caddyfile`/`docker-compose.cloud.yml`/`scripts/deploy-oracle.sh`, `scripts/setup-b1.ps1` (Tailscale Funnel) e `jarvis-pc-monitor/` (porta `8765`).
     - Neutralizadas apenas as referências nominais à Vercel/HUD web nos testes de CORS de `01-cloud-core` (`SecurityHardeningIntegrationTest.java`, `BriefingAndOverrideControllerIntegrationTest.java`, `application-test.yml`), mantendo `CORS_ALLOWED_ORIGINS` vazio por padrão em produção e a política restrita de `SecurityConfig`.
- **Motivo:** Eliminar código e manutenção de uma interface Web/PWA desnecessária, uma vez que o ecossistema será operado exclusivamente por aplicativos nativos/dedicados no PC e no celular.

---

### ADR-023: Introdução Isolada do Módulo `watcher` (Extração de Vagas e Contratos Compartilhados da PR #1) (Sprint 6)
- **Data:** 21/12/2026
- **Status:** Aprovado (solicitado pelo usuário para embutir o módulo de vagas sem interferência em nenhuma outra função)
- **Decisão:**
  1. **Extração isolada da `origin/feat/travas-render-neon` (`c9694f8` / PR #1) para `sprint/6-obsidian-brain`:**
     - Incorporados exclusivamente os artefatos desacoplados do módulo de vagas/watcher:
       - `contracts/README.md` e `contracts/dedup_vectors.json` (fonte única de verdade para normalização NFKC, canonicalização de URL e chave SHA-256 `dedup_key`).
       - `03-local-worker/app/watcher/` (`__init__.py`, `schemas.py`, `deterministic_parser.py`, `ocr_extractor.py`) + testes (`tests/test_watcher_contract.py`, `tests/test_watcher_parser.py`), usando apenas `stdlib` + `pydantic` já presente no ambiente (e import opcional/fallback seguro para OCR CPU-only).
       - `01-cloud-core/src/main/java/com/danirlg7/core/watcher/` (`CandidateProperties.java`, `ContentFingerprint.java`) + testes (`CandidatePropertiesTest.java`, `ContentFingerprintContractTest.java`), registrados em `Application.java`, `application.yml` (`app.candidate.*`) e `.env.example` (`CANDIDATE_*`, vazios por padrão sem derrubar o boot).
       - `docs/contracts/V6__watcher_engine.reference.sql` adaptado de `V5__watcher_engine.reference.sql` para evitar colisão com `V5__jarvis_brain_v5.sql` já aplicada nesta branch (mantido apenas como referência de contrato, sem acionar Flyway até a criação futura das `@Entity` `WatcherProfile`/`IntelItem`).
  2. **Isolamento estrito e preservação integral do Plano B1 (`Regra 3`):**
     - **Não** foram importadas nesta branch as alterações de Render Free, Neon (`-pooler`/Flyway `baseline-on-migrate: false`), `cron-job.org`, `ProblemDetails`, `WORKER_INBOUND_TOKEN`, `Dockerfile` ou `docker-compose.cloud.yml` da PR #1, nem foram alteradas rotas existentes em `03-local-worker/app/main.py`, `poller.py`, `resource_governor.py`, `SecurityConfig`, `UniformErrorHandler` ou `jarvis-pc-monitor/`.
     - A remoção da branch remota `feat/travas-render-neon` ou de clones externos fora do workspace (ex.: `D:\`, `Desktop`, `Documents`) permanece sob decisão explícita do usuário.
- **Motivo:** Embutir a base determinística de extração e deduplicação de vagas de forma limpa, testável em paridade Java/Python e com risco zero de regressão nas funções existentes do J.A.R.V.I.S. (Plano B1, Obsidian, FinOps e Personas).

---

### ADR-024: Retomada Local do Frontend (`02-web-hud/`) em Vite + React + Tailwind com Base Visual Ruixen Moon Chat (Sprint 7)
- **Data:** 21/12/2026
- **Status:** Aprovado (decisão explícita do usuário em 21/12/2026)
- **Decisão:**
  1. **Reintrodução estritamente local do `02-web-hud/` (sem Vercel):**
     - Em evolução à `ADR-022`, é reintroduzida a interface web leve em `02-web-hud/` usando **Vite + React 18 + TypeScript + Tailwind CSS** (SPA local em `127.0.0.1:5173` com proxy Vite removendo `Origin` para `http://127.0.0.1:8080`, preservando o modelo *same-origin* da `ADR-016`), **sem** reativar hospedagem na Vercel nem abrir CORS no `01-cloud-core`.
  2. **Base visual Ruixen Moon Chat e escopo da entrega inicial:**
     - O componente principal (`@/components/ui/ruixen-moon-chat`) adota fundo escuro `#000000`, horizonte lunar luminoso adaptativo por persona (`JARVIS`, `ULTRON`, `VISAO`), caixa de prompt flutuante com *textarea* auto-expansível, atalhos rápidos de prompt e integração incremental com as APIs do `01-cloud-core`:
       - Autenticação JWT (`POST /api/auth/login`, `GET /api/auth/me`, `GET /api/health`) com estado gracioso de `Núcleo offline`;
       - Barra lateral de conversas (`/api/conversations`, `/api/conversations/{id}/messages`, `/api/conversations/{id}/compress`) e painel compacto de status do PC local + cotas (`/api/quotas`);
       - Chat `/api/ask` com seletor de persona e complexidade, toggle `Dado sensível (somente local)` *fail-closed* (`ADR-011`), toggle `RAG Obsidian`, gravação de voz (`POST /api/audio/transcribe` bloqueado quando `sensitive=true`) e cartões de confirmação humana `CONFIRMATION_REQUIRED` (`ADR-019` / `ADR-021`).
  3. **Preservação de outros módulos (`Regra 3`):**
     - `01-cloud-core/`, `03-local-worker/`, `jarvis-pc-monitor/`, `scripts/modo-jogo.ps1` e `docker-compose.*.yml` permanecem intactos; o frontend roda sob demanda localmente (`npm run dev` / `npm run preview`).
- **Motivo:** Iniciar o novo frontend do ecossistema pela interface conversacional Ruixen Moon Chat de forma leve, local e extensível sem alterar o backend validado.

---

### ADR-025: Acesso Local Direto sem Usuário e Senha no Modo PC (`HUD_AUTH_ENABLED=false`) (Sprint 7)
- **Data:** 21/12/2026
- **Status:** Aprovado (solicitado pelo usuário em 21/12/2026)
- **Decisão:**
  1. **Remoção da etapa de usuário/senha no `02-web-hud/`:**
     - Excluída `02-web-hud/src/pages/LoginPage.tsx` e removido o gate de sessão em `App.tsx`, `AuthContext.tsx`, `api/client.ts` e o botão `Sair` em `SidebarPanel.tsx`.
     - O frontend local em `127.0.0.1:5173` abre diretamente no `RuixenMoonChat`, exibindo o banner gracioso de `Núcleo inacessível` + `Reconectar` dentro do próprio chat quando o backend está offline (ou alerta orientando rebuild se um container antigo responder `401`).
  2. **Modo local sem senha configurável no `01-cloud-core` (`Regra 3`):**
     - Adicionada a propriedade `app.security.hud-auth-enabled` (`HUD_AUTH_ENABLED`, padrão `true` em `application.yml` e na Oracle via `docker-compose.cloud.yml`, mantendo intactas as políticas e testes de hardening da Sprint 2).
     - No override estritamente local **`docker-compose.pc.yml`** (escutando apenas `127.0.0.1:8080:8080`), `HUD_AUTH_ENABLED` passa a assumir `false` por padrão (`${HUD_AUTH_ENABLED:-false}`).
     - Com `hud-auth-enabled=false`, `JwtFilter` autentica automaticamente requisições locais como `ROLE_ADMIN` (usando `HUD_ADMIN_USER` ou `"local"`), `JwtService` aceita inicialização sem exigir `JWT_SECRET` forte e `GET /api/auth/me` expõe `"authEnabled": false`.
  3. **Defesas preservadas:**
     - Rotas internas `/api/internal/**` permanecem estritamente protegidas por `X-API-Key` (`ApiKeyFilter`), tráfego público com cabeçalho `Tailscale-Funnel-Request` nunca recebe bypass automático (retorna `401`), e o hardening `404` uniforme para rotas inexistentes/bloqueadas (`/actuator`, `/.env`) permanece ativo.
     - Caso o usuário exponha o núcleo na Oracle (`docker-compose.cloud.yml`) ou ative Tailscale Funnel público, `HUD_AUTH_ENABLED` deve ser mantido como `true`.
- **Motivo:** Eliminar atrito desnecessário de login com usuário e senha no uso pessoal exclusivamente local (`127.0.0.1:5173` -> `127.0.0.1:8080`) sem enfraquecer a arquitetura de segurança para cenários expostos (Funnel/Oracle) nem quebrar as rotas internas do worker.

---

### ADR-026: Módulos Inline por Persona e Proxy Local `/monitor` no `02-web-hud/` (Sprint 7)
- **Data:** 22/12/2026
- **Status:** Aprovado (solicitado pelo usuário em 22/12/2026)
- **Decisão:**
  1. **Substituição dos atalhos fixos de prompt por módulos funcionais por persona:**
     - Em vez de preencher o *prompt* do chat com textos fixos ou abrir páginas laterais/gavetas externas, cada persona (`J.A.R.V.I.S.`, `U.L.T.R.O.N.` e `V.I.S.Ã.O.`) expõe seus módulos operacionais dedicados como chips abaixo da caixa de entrada e abre a ferramenta escolhida em um painel **inline centralizado no palco principal** (`ModuleShell` + `ModuleRouter`, com scroll interno preservando `100vh` sem barra vertical em `1440x820`).
     - Mapeamento: `J.A.R.V.I.S.` (`Monitor do PC`, `Organizador de Arquivos`, `Radar de Urgências`, `Briefings & Inbox`, `Rotinas & Gmail`); `U.L.T.R.O.N.` (`FinOps & Cotas`, `Arena de Debate`, `Overrides & Cobranças`, `Fábrica de Código`); `V.I.S.Ã.O.` (`Vaults Obsidian`, `Busca RAG`, `Lições & Preferências`, `Perfis & Memória`).
  2. **Proxy local `/monitor` e cliente tipado `monitorApi` sem alterar `jarvis-pc-monitor/` (`Regra 3`):**
     - Adicionada rota `/monitor` em `02-web-hud/vite.config.ts` (`VITE_MONITOR_TARGET`, padrão `http://127.0.0.1:8765`) reutilizando remoção do header `origin` (`ADR-016`), acompanhada de `02-web-hud/src/api/monitor.ts` que extrai `<meta name="monitor-token">` de `/monitor/` sob demanda (renovando automaticamente em `401` ou queda de conexão) e trata estado offline via `MonitorOfflineError`.
  3. **Fidelidade aos designs próprios de cada módulo:**
     - Os módulos inline preservam os designs originais criados pelo usuário no repositório: HUD 3D completo do `jarvis-pc-monitor/static/` no `Monitor do PC` (5 abas, Flip Cards 3D, Palco Isométrico B450M/RX 6600, Curva Holográfica 60fps e `Simulador de Carga` quando `:8765` está offline com aviso explícito) e o design system Cockpit Sprint 6 (`Orbitron`/`Oxanium`, `HoloCube`, `StatusPill`, gauge SVG 80%, `.storage-beam`, `.tilt-surface`) nos painéis de FinOps, Arena, Briefings/Rotinas, Obsidian, Perfis e Organizador de Arquivos.
- **Motivo:** Transformar cada agente em um workspace operacional real direto na tela central do `RuixenMoonChat`, preservando exatamente o design de cada painel criado pelo usuário sem alterar os serviços de backend/worker.

### ADR-027: Organizador Inteligente via Proxy Local `/organizer` (Sprint 7)
- **Contexto:** o módulo `Organizador de Arquivos` era uma versão simplificada; o usuário já possui o `jarvis-organizador` (FastAPI `127.0.0.1:8775`) com UI e motor completos.
- **Decisão:** o `02-web-hud` consome diretamente o `jarvis-organizador` via proxy Vite `/organizer` (mesmo padrão do `/monitor`, ADR-026), reaproveitando o token de sessão da UI (`X-Organizer-Token`), e replica 1:1 a interface em React escopada em `.org-hud`. `01-cloud-core` e `03-local-worker` não são alterados nesta etapa; `jarvis_bridge/` fica para integração futura.
- **Consequências:** ações reais (aplicar, desfazer, lixeira, vigia) exigem confirmação explícita (ADR-019) e respeitam o governador GAMING/ECO (503). Sem o serviço ativo, o painel mostra offline sem dados simulados.
