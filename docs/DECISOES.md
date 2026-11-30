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
