# Registro de Decisões Arquiteturais (ADRs)

Este documento registra todas as decisões estruturais do ecossistema **J.A.R.V.I.S., U.L.T.R.O.N. & V.I.S.Ã.O.** para evitar regressões ou que diferentes IAs refaçam trabalhos já resolvidos.

---

### ADR-001: Governador de Hardware Nativo no Windows
- **Data:** 30/11/2026
- **Status:** Aprovado
- **Decisão:** O módulo `resource_governor.py` deve rodar como processo Python nativo na sessão do Windows 11 (iniciado via Tarefa Agendada no logon), e não dentro de contêineres Docker/WSL2.
- **Motivo:** O Docker/Linux não tem visibilidade da Win32 API (`ctypes.windll.user32.GetLastInputInfo`) para monitorar inatividade de mouse/teclado, nem enxerga com precisão processos de jogos nativos em execução para descarregar a VRAM.

---

### ADR-002: Ollama Nativo no Windows para AMD Radeon RX 6600
- **Data:** 30/11/2026
- **Status:** Aprovado
- **Decisão:** O Ollama rodará instalado nativamente no Windows 11 escutando apenas em `localhost:11434`.
- **Motivo:** O repasse de dispositivo `/dev/kfd` e hacks de ROCm em WSL2 são instáveis para placas de consumo da AMD (Navi 23 / RDNA 2). Caso o Ollama nativo no Windows não reconheça a GPU de primeira, usar `HSA_OVERRIDE_GFX_VERSION=10.3.0` ou fallback com `llama-server` (Vulkan).

---

### ADR-003: Fila de Tarefas no Modelo PULL (Polling pelo Worker)
- **Data:** 30/11/2026
- **Status:** Aprovado
- **Decisão:** O nó local (Windows) fará requisições periódicas (`GET /api/internal/tasks/next`) ao núcleo na nuvem apenas quando o estado for `IDLE`.
- **Motivo:** Evita abrir portas no roteador doméstico, contorna CGNAT de provedores de internet e mantém o sistema operando de forma resiliente mesmo com o PC desligado ou reiniciando.

---

### ADR-004: Topologia de Rede Híbrida (Tailscale + Caddy)
- **Data:** 30/11/2026
- **Status:** Aprovado
- **Decisão:** A comunicação privada interna (núcleo $\leftrightarrow$ worker) ocorre exclusivamente pela rede Mesh VPN Tailscale (`100.64.0.0/10`). A exposição pública é feita via DuckDNS e Caddy (portas 80/443), estritamente para o Web HUD e webhooks externos.
- **Motivo:** Nenhuma porta de banco (PostgreSQL 5432) ou do Ollama (11434) fica exposta na internet pública.

---

### ADR-005: Conta Oracle Cloud Always Free com Estratégia PAYG
- **Data:** 30/11/2026
- **Status:** Aprovado
- **Decisão:** A VM ARM (`VM.Standard.A1.Flex`, 2 OCPUs, 12 GB RAM) deve ser criada sob conta Pay As You Go (mantendo os recursos estritamente dentro da faixa gratuita do Always Free).
- **Motivo:** Contas gratuitas puras sofrem com erros crônicos de *"Out of host capacity"* na América do Sul e correm risco de desligamento/exclusão por ociosidade (reclamation policy) se a CPU ficar abaixo de 20%.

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
