# Contrato JSON do Worker Local e Proxy Ollama (`03-local-worker`)

> **Referências:** `ADR-001`, `ADR-002`, `ADR-003`, `ADR-009`, `ADR-010`, `Regra 2 (Opção A)` e `Regra 9`.
> **Status:** Documentado previamente à implementação do código da Sprint 3 (conforme `ADR-010`).

---

## 1. Visão Geral e Isolamento de Rede

O `ultron-local-worker` roda nativamente no Windows (porta `8000`) e atua como o único portão autenticado para o Ollama local (`127.0.0.1:11434`).

- O Ollama **nunca** escuta em `0.0.0.0`; permanece estritamente em `127.0.0.1:11434`.
- No modo provisório **Plano B1 (`ADR-009`)**, o worker envia `heartbeat` e consome a fila em `CLOUD_CORE_URL=http://127.0.0.1:8080`.
- O núcleo `01-cloud-core` (em contêiner Docker/WSL2 no B1 ou na Oracle via Tailscale no destino final) acessa a inferência local exclusivamente através dos endpoints autenticados do worker (`POST /ollama/generate` e `POST /ollama/embed`).

---

## 2. Autenticação e Fail-Fast (`X-API-Key`)

- Todas as rotas protegidas (`/state`, `/ollama/generate`, `/ollama/embed`) exigem o cabeçalho HTTP `X-API-Key`.
- A validação usa `secrets.compare_digest` (`require_key`) e ocorre **antes** de qualquer checagem de estado do governador, allowlist de modelos ou tamanho de payload — evitando vazar o estado do PC (`GAMING`, `ECO`, `IDLE`, etc.) para chamadores não autenticados.
- **Fail-fast na inicialização (`lifespan`):** o worker recusa iniciar se `WORKER_API_KEY` estiver ausente, vazia ou configurada com valores de placeholder (`mesma-chave-do-nucleo`, `gerar-com-openssl-rand-hex-32`, `changeme`).
- Chave ausente, vazia ou inválida retorna **`401 Unauthorized`**:
  ```json
  {
    "detail": "unauthorized"
  }
  ```

---

## 3. Política de Estados do Hardware (`ADR-010`)

O governador (`resource_governor.py`) mantém `STATE["current"]` atualizado a cada 5 segundos.

| Estado | Aceita Inferência? | HTTP Status | Comportamento |
| --- | --- | --- | --- |
| `IDLE` | Sim | `200 OK` | Executa inferência normalmente e libera o poller da fila |
| `WORK` | Sim | `200 OK` | Inferência leve sob demanda permitida |
| `ACTIVE` | Sim | `200 OK` | Inferência sob demanda permitida |
| `GAMING` | Não | `503 Service Unavailable` | VRAM reservada para jogos; Ollama descarregado |
| `ECO` | Não | `503 Service Unavailable` | Janela `01:00–06:00` ociosa; modelos descarregados |
| Qualquer outro (desconhecido) | Não (*fail-closed*) | `503 Service Unavailable` | Bloqueia inferência por segurança |

Quando recusado por estado (`GAMING`, `ECO` ou desconhecido), o worker **não** chama o Ollama e responde:
- **Status:** `503 Service Unavailable`
- **Header:** `Retry-After: 60`
- **Body:**
  ```json
  {
    "detail": "worker unavailable for inference in state GAMING"
  }
  ```

---

## 4. Allowlist Estrita de Modelos, Limites e Timeouts

### 4.1 Allowlist Estrita
Somente os modelos oficiais validados no Passo 0.2 (`ADR-009` / `ADR-010`) são aceitos:

| Rota | Modelos Permitidos (exato) |
| --- | --- |
| `POST /ollama/generate` | `qwen2.5-coder:7b` |
| `POST /ollama/embed` | `nomic-embed-text:latest` |

Qualquer outro modelo (ex.: `qwen3:8b`, `llama3:8b`, string vazia) ou modelo trocado entre rotas (ex.: `nomic-embed-text:latest` em `/ollama/generate`) é rejeitado com **`400 Bad Request`**.

### 4.2 Limites de Entrada e Timeouts
Configuráveis via variáveis de ambiente com valores padrão seguros:

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `OLLAMA_URL` | `http://127.0.0.1:11434` | URL local do Ollama (somente loopback) |
| `OLLAMA_MAX_INPUT_CHARS` | `16000` | Limite máximo de caracteres para `prompt` (combinado com `system`) e `input` |
| `OLLAMA_MAX_SYSTEM_CHARS` | `8000` | Limite máximo de caracteres para `system` |
| `OLLAMA_GENERATE_TIMEOUT_SECONDS` | `60` | Timeout explícito da chamada `/api/generate` no Ollama |
| `OLLAMA_EMBED_TIMEOUT_SECONDS` | `15` | Timeout explícito da chamada `/api/embed` no Ollama |

- Em `POST /ollama/generate`, `stream` é sempre forçado para `false` no payload enviado ao Ollama.
- Em `options` (opcional), apenas chaves numéricas da allowlist `temperature`, `top_p`, `num_predict` e `num_ctx` são encaminhadas; qualquer chave fora dessa lista ou valor não numérico/inválido retorna **`400 Bad Request`**.

---

## 5. Especificação dos Endpoints

### 5.1 `GET /health` (Público)
Verifica disponibilidade básica do worker e expõe apenas `ok` e o estado corrente (útil para medição de IP de origem `container -> worker` nos logs do Uvicorn).

- **Response `200 OK`:**
  ```json
  {
    "ok": true,
    "state": "ACTIVE"
  }
  ```

### 5.2 `GET /state` (Autenticado — `X-API-Key`)
Retorna o estado atual detectado pelo governador.

- **Headers:** `X-API-Key: <WORKER_API_KEY>`
- **Response `200 OK`:**
  ```json
  {
    "state": "IDLE"
  }
  ```
- **Erros:** `401`.

### 5.3 `POST /ollama/generate` (Autenticado — `X-API-Key`)
Executa inferência de texto/código síncrona (`stream: false`) no Ollama local.

- **Headers:**
  - `X-API-Key: <WORKER_API_KEY>`
  - `Content-Type: application/json`
- **Request Body:**
  ```json
  {
    "model": "qwen2.5-coder:7b",
    "prompt": "Resuma em 2 linhas o objetivo do arquivo.",
    "system": "Voce e V.I.S.A.O., sintetico e objetivo.",
    "options": {
      "temperature": 0.2,
      "top_p": 0.9,
      "num_predict": 512,
      "num_ctx": 4096
    }
  }
  ```
  - `model` (`string`, obrigatório): deve estar em `ALLOWED_GENERATE_MODELS` (`qwen2.5-coder:7b`).
  - `prompt` (`string`, obrigatório, não vazio após `.strip()`).
  - `system` (`string | null`, opcional).
  - `options` (`object | null`, opcional): apenas `temperature`, `top_p`, `num_predict`, `num_ctx`.
- **Response `200 OK`:**
  ```json
  {
    "model": "qwen2.5-coder:7b",
    "response": "Texto gerado pelo modelo.",
    "tokens_in": 42,
    "tokens_out": 85,
    "latency_ms": 612,
    "state": "IDLE"
  }
  ```

### 5.4 `POST /ollama/embed` (Autenticado — `X-API-Key`)
Gera vetor de embedding (768 dimensões para `nomic-embed-text:latest`).

- **Headers:**
  - `X-API-Key: <WORKER_API_KEY>`
  - `Content-Type: application/json`
- **Request Body:**
  ```json
  {
    "model": "nomic-embed-text:latest",
    "input": "Texto para indexacao vetorial no pgvector."
  }
  ```
  - `model` (`string`, obrigatório): deve estar em `ALLOWED_EMBED_MODELS` (`nomic-embed-text:latest`).
  - `input` (`string`, obrigatório, não vazio após `.strip()`).
- **Response `200 OK`:**
  ```json
  {
    "model": "nomic-embed-text:latest",
    "embedding": [0.0123, -0.0456],
    "dimensions": 768,
    "latency_ms": 84,
    "state": "IDLE"
  }
  ```

---

## 6. Matriz Padronizada de Erros (Sem Stack Trace)

| HTTP Status | Causa | Exemplo de `detail` |
| --- | --- | --- |
| `401` | `X-API-Key` ausente ou inválida | `"unauthorized"` |
| `503` | Estado `GAMING`, `ECO` ou desconhecido | `"worker unavailable for inference in state GAMING"` |
| `400` | Modelo fora da allowlist/rota ou `options` inválido | `"model 'qwen3:8b' is not allowed for generate"` |
| `413` | `prompt`, `system` ou `prompt + system` / `input` excede limite | `"input length exceeds maximum of 16000 characters"` |
| `422` | JSON inválido ou campos obrigatórios vazios (Pydantic) | Detalhe padrão de validação FastAPI |
| `504` | Timeout na chamada ao Ollama local | `"ollama request timed out"` |
| `502` | Erro de conexão, HTTP `>= 400` ou payload inválido do Ollama | `"ollama upstream error"` |

---

## 7. Medição Real `container -> worker` Antes de Fixar Firewall (`ADR-009`)

No **Plano B1**, o container `ultron-core` (Docker Desktop / WSL2) acessa o worker nativo no Windows por `http://host.docker.internal:8000` (definido em `docker-compose.pc.yml`).

Antes de fixar regras de firewall no Windows ou alterar `--host`:

1. Subir o worker manualmente em modo diagnóstico no PowerShell (carregando o `.env` real da pasta `03-local-worker` pelo usuário — **Regra 2 Opção A**):
   - Primeiro testar com bind restrito (`127.0.0.1` ou `0.0.0.0` temporário apenas durante o teste de medição em rede privada) e observar o campo de IP de origem nos logs do `uvicorn`.
   ```powershell
   cd C:\JARVIS-ULTRO-VISAO\03-local-worker
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000
   ```
2. Em outro terminal PowerShell, disparar uma chamada a partir de um contêiner Docker na mesma rede/configuração do `docker-compose.pc.yml`:
   ```powershell
   docker run --rm --add-host host.docker.internal:host-gateway curlimages/curl:latest -sS http://host.docker.internal:8000/health
   ```
3. Inspecionar o log de acesso do `uvicorn` (`INFO: <ORIGEM_IP>:<PORTA> - "GET /health HTTP/1.1" 200 OK`) e também checar a interface WSL no Windows (`Get-NetIPAddress | Where-Object InterfaceAlias -like "*WSL*"`):
   - **Caso A:** Se o tráfego chegar por `127.0.0.1` (proxy de loopback do Docker Desktop), o worker pode permanecer com `--host 127.0.0.1` sem abrir regra extra para WSL no firewall.
   - **Caso B:** Se o tráfego falhar em `127.0.0.1` e chegar com IP da sub-rede `vEthernet (WSL*)` (ex.: `172.x.x.x`), utilizar `--host 0.0.0.0` e aplicar regra de firewall **escopada** com `-InterfaceAlias "vEthernet (WSL*)"` + `100.64.0.0/10` (Tailscale) — **nunca** liberar `Any` / rede local aberta (`scripts/setup-local.ps1 -BindHost 0.0.0.0 -AllowWslInterface`).
4. Registrar o IP/interface medido no `## 8. HANDOFF` de `CONTEXTO_PROJETO.md` e executar o script `scripts/setup-local.ps1` com a configuração comprovada.

---

## 8. Autonomia Segura no PC (`ADR-018` — Sprint 6 Etapa 2)

### 8.1 Allowlist `WORKER_ALLOWED_ROOTS` (*Fail-Closed*)
- O worker exige que `WORKER_ALLOWED_ROOTS` (lista de diretórios separados por `;`) esteja configurada para qualquer operação de sistema de arquivos (`/files/*`, `FILE_JANITOR`, `CODE_FACTORY`, `RAG_INDEX`, `OPEN_ALLOWED_DIR`, `OPEN_ALLOWED_FILE`).
- Se `WORKER_ALLOWED_ROOTS` estiver vazia/ausente, toda operação de disco é recusada (*fail-closed*).
- Caminhos resolvidos (incluindo alvos de symlinks) devem estar estritamente contidos em uma raiz autorizada, e arquivos/pastas sensíveis (`.env`, `*.key`, `*.pem`, `05-integrations-vault`, `.git`, `FORBIDDEN_SYSTEM_PATHS`, raízes de drive) são sempre bloqueados (`403 Forbidden` nas rotas HTTP; `FAILED` nas tarefas em fila).

### 8.2 Novos Endpoints Autenticados (`X-API-Key`, Política `503` em `GAMING`/`ECO`)
- `POST /files/list`: lista entradas de uma pasta autorizada dentro de `WORKER_ALLOWED_ROOTS` (`max_entries <= 200`, sem sair da allowlist).
- `POST /files/read`: lê conteúdo textual (`.txt`, `.md`, `.json`, `.csv`, `.log`, `.xml`, `.ofx`, `.html`, `.pdf` via extrator stdlib) limitado a `WORKER_MAX_READ_BYTES` (padrão `32768`).
- `POST /shortcuts/run`: executa exclusivamente ações nomeadas na allowlist (`OPEN_ALLOWED_DIR`, `OPEN_ALLOWED_FILE`, `OPEN_ALLOWED_URL` `https://` em `WORKER_ALLOWED_URLS`, `LAUNCH_ALLOWED_APP` em `WORKER_ALLOWED_APPS`) sem `shell=True`.
- Todas as três rotas aplicam `require_key` (`401`) antes de checar o estado do governador (`503` com `Retry-After: 60` em `GAMING`, `ECO` ou estado desconhecido).

### 8.3 Tarefas em Fila (`IDLE`) e Requeue em `GAMING`/`ECO`
- `FILE_JANITOR`, `CODE_FACTORY` (gera `ULTRON_REPORT.md` e opcionalmente síntese local via Ollama) e `RAG_INDEX` (gera chunks + embeddings `nomic-embed-text:latest` e envia via `POST /api/internal/rag/upsert`) executam apenas em `IDLE` e validam `WORKER_ALLOWED_ROOTS`.
- Se o governador entrar em `GAMING` ou `ECO` durante a execução, o poller aborta a tarefa e chama `POST /api/internal/tasks/{id}/requeue` para devolvê-la ao estado `PENDING`.
