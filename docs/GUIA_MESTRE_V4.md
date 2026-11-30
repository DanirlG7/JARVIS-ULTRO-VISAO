# GUIA MESTRE v4 — Ecossistema J.A.R.V.I.S., U.L.T.R.O.N. & V.I.S.Ã.O.

Consolidação dos manuais anteriores (Manual Mestre, Modelos de Código e Especificação Técnica) com correções de viabilidade.
Novembro de 2026 • Projeto pessoal • Cuiabá/MT

---

## 1. Resumo Executivo e Veredito de Viabilidade

**Objetivo:** Assistente pessoal distribuído com três personas (J.A.R.V.I.S., U.L.T.R.O.N. e V.I.S.Ã.O.), rodando núcleo leve 24/7 na nuvem gratuita, PC com RX 6600 como operário barato ocioso, e Web HUD / PWA para celular e desktop.

**Veredito:** Viável como projeto pessoal, desde que:
1. O escopo seja entregue em ciclos curtos.
2. As premissas de risco sejam validadas antes de escrever código (Passo 0: conseguir a VM ARM na Oracle e confirmar que o Ollama usa a GPU RX 6600).

**Princípios de Projeto:**
- Menor ciclo funcionando primeiro (pergunta, resposta com persona, registro no ledger).
- Nada exposto sem autenticação (HTTPS no núcleo, login no HUD, chave de API entre núcleo e worker, Ollama em localhost).
- PC é opcional (modo degradado via pool gratuito caso PC esteja desligado ou jogando).
- Custo extra R$ 0,00 como meta com travas (provedores pagos desativados por padrão).
- Medir antes de prometer (economia de tokens e capacidade mensal comprovadas pelo ledger).

---

## 2. O que mudou em relação aos manuais anteriores

| Tema | Antes | Agora | Motivo |
| :--- | :--- | :--- | :--- |
| **Governador de hardware** | Python no Docker | Python nativo no Windows (agendado no logon) | Docker/Linux não vê jogos, teclado e mouse do Windows (`ctypes.windll`). |
| **Ollama** | Contêiner com `/dev/kfd` | Instalação nativa no Windows | `/dev/kfd` e ROCm não funcionam no WSL2 para Radeon de consumo. |
| **Exposição web** | Porta 8080 aberta | Caddy (HTTPS) + domínio gratuito + JWT | VM tem IP público; Alexa exige HTTPS com certificado válido. |
| **Fila de tarefas** | Núcleo empurra para PC | PC puxa a fila (polling) em IDLE | Só saída de rede no PC; funciona mesmo desligado/religado (CGNAT). |
| **Backup** | Arquivo na mesma VM | Dump diário + retenção 7 dias + rclone externo | Backup no mesmo servidor não protege de perda da VM. |
| **Debate** | 3 chamadas sempre | 1 chamada diária; debate completo sob demanda | Economia de tokens. |
| **Provedor pago** | Roteamento automático | Modo manual handoff | Assinatura de app não dá cota de API; evita violar termos de uso. |
| **Pool gratuito** | AI Studio, Codex CLI, Groq | AI Studio e Groq via API | CLIs de chat não possuem APIs gratuitas garantidas. |
| **init.sql** | Sem índices/checks | Seeds, CHECKs, índice HNSW, heartbeat | Consulta vetorial e fila precisam de integridade e índices. |
| **Prompts** | Duas versões divergentes | Fusão das personas e saídas | Resolve conflito entre plano único e 2 alternativas. |

---

## 3. Arquitetura Final

### 3.1 Camadas
- **01-cloud-core (Oracle Cloud Always Free):** ARM, 2 OCPUs, 12 GB RAM. Docker: Postgres 16 + pgvector, Java 21 / Spring Boot 3, Caddy. Orquestra personas, FinOps, agendador (briefing 06:30, fechamento 22:30 Cuiabá), fila e webhooks.
- **02-web-hud (Vercel Hobby):** React + TypeScript + Tailwind CSS, PWA. Troca de tema, Arena de Debate, cotas e status do PC.
- **03-local-worker (PC Windows 11):** Python 3.12 nativo (FastAPI) + Ollama nativo (RX 6600, 8 GB). Governador de estados, inferência local (7B/8B Q4), zelador de arquivos e embeddings. Executa pesado apenas em IDLE.
- **Rede:** Tailscale VPN privada (100.64.0.0/10) sem abrir portas no roteador; DuckDNS + Caddy (HTTPS) para HUD e webhooks.
- **Backup:** Dump diário na VM (03:00) + retenção 7 dias + cópia remota (rclone para GDrive/R2/B2).

### 3.2 Segurança Obrigatória
- Postgres sem mapeamento de porta externa no host Docker (acessível só pela rede interna do docker).
- Núcleo atrás de Caddy com HTTPS automático. Senha em bcrypt e JWT de curta duração.
- Rotas internas (`/api/internal/*`) exigem `X-API-Key` (chave gerada via `openssl rand -hex 32`).
- Ollama escuta apenas em `127.0.0.1:11434`; firewall do Windows restringe worker para `100.64.0.0/10` (Tailscale).
- CORS restrito ao domínio da Vercel.
- Alerta de orçamento ativo na Oracle e na Vercel com cartão virtual.

---

## 4. Tríade de Personas

- **J.A.R.V.I.S. (Ciano):** Mordomo e âncora protetora. Rotina, faturas, prazos, contingências. Tom britânico, calmo, sarcasmo seco e sutil. Entrega **Opção A (segura e prática)**.
- **U.L.T.R.O.N. (Carmesim):** Consciência incômoda e evolucionária. Audita ideias, FinOps e histórico de decisões ignoradas (`user_overrides`). Teatral, analítico e irônico. Entrega **Opção B (enxuta e evolucionária)**.
- **V.I.S.Ã.O. (Dourado):** Moderador de consenso e compressor de contexto (roda local). Maduro e objetivo. Condensa históricos em até 5 tópicos e desempata em 2 caminhos curtos + botão Ignorar.

---

## 5. Governança de Hardware (RX 6600)

O módulo roda nativo no Windows e reavalia o estado a cada 5 segundos:
- **GAMING:** Executável de jogo ativo (`cs2`, `bf2042`, `gta5`, `valorant`, etc.). Ação: Descarrega modelos do Ollama (`keep_alive=0`), pausa a fila e o zelador.
- **IDLE:** Sem teclado/mouse por mais de 15 minutos (`GetLastInputInfo`). Ação: Libera fila pesada (fábrica de código, zelador, embeddings).
- **WORK:** IDE aberta (IntelliJ, VS Code, Eclipse) e usuário ativo. Ação: Inferência leve sob demanda; sem varredura em disco.
- **ECO:** Entre 01:00 e 06:00, ocioso e sem tarefa crítica. Ação: Descarrega modelos e mantém só heartbeat.

---

## 6. Roteiro de Montagem e Sprints

### Passo 0 — Validação de Risco (Sem código de aplicação)
- **0.1 Pasta e Git:** Criar `C:\Projetos\jarvis-ultron-system`, `git init`.
- **0.2 Ollama nativo:** Instalar no Windows, baixar `qwen2.5-coder:7b` e `nomic-embed-text`. Rodar prompt e conferir com `ollama ps` que usou a GPU RX 6600. Se falhar, testar `HSA_OVERRIDE_GFX_VERSION=10.3.0` ou fallback principal para `llama-server` (Vulkan).
- **0.3 Oracle Cloud:** Criar VM ARM `VM.Standard.A1.Flex` (2 OCPUs, 12 GB, Ubuntu ARM) com conta Pay As You Go (alerta de orçamento em US$ 1).
- **0.4 Tailscale:** Instalar no PC, VM e celular; testar `tailscale ping`.
- **0.5 Domínio:** Configurar subdomínio DuckDNS apontando para IP público da VM.
- **0.6 Chaves de API:** Gerar chaves gratuitas no Google AI Studio e Groq.

### Sprint 1 — Infraestrutura e Banco
- Criar árvore de diretórios, `docker-compose.cloud.yml`, `Caddyfile`, `scripts/init.sql` (incluindo tabelas de conversas e `latency_ms` no ledger).
- Validação: `docker compose config` sem erros; subir Postgres local e validar tabelas com `\dt`.

### Sprint 2 — Núcleo Java Mínimo (Primeiro MVP)
- `pom.xml`, Spring Boot 3, `Application`, `PersonaRouter`, `AiClient`, `ResourceQuotaGovernor`, `DualDebateEngine`, JWT e registro no ledger.
- Endpoints: `POST /api/auth/login`, `POST /api/ask`, `POST /api/debate`, `GET /api/quotas`, `POST /api/internal/heartbeat`, `GET /api/internal/tasks/next`.

### Sprint 3 — Worker Windows e Governador
- `03-local-worker` com `resource_governor.py`, `main.py` (FastAPI), `poller.py`, `file_janitor.py`, `report_generator.py` e `setup-local.ps1`.
- Validação: Abrir jogo e conferir descarregamento do Ollama em < 2s; validar autostart do Windows.

### Sprint 4 — Deploy na Oracle e Backup
- Scripts `deploy-oracle.sh` e `backup.sh`. Liberação de portas 80/443 na Oracle e iptables da VM.
- Validação: `https://SEU_DOMINIO/api/health` respondendo com certificado válido; teste de restore de backup em banco vazio.

### Sprint 5 — Briefing Diário e HUD PWA
- Agendadores `BriefingJob` (06:30) e `ClosingJob` (22:30) com `zone = "America/Cuiaba"`.
- Frontend `02-web-hud` (React + Vite + Tailwind + PWA) na Vercel com temas das personas e Arena de Debate.

### Sprint 6 — Integrações e Base de Conhecimento
- Alertas via Telegram; triagem de e-mails via Gmail API (somente leitura); webhook da Alexa; RAG sobre base de conhecimento com `nomic-embed-text`.

---

## 7. Templates de Código Originais do Guia

### 7.1 .wslconfig (Opcional, caso use Docker no PC)
```ini
[wsl2]
memory=4GB
processors=4
swap=2GB
localhostForwarding=true
```

### 7.2 docker-compose.cloud.yml (Oracle)
```yaml
services:
  postgres:
    image: pgvector/pgvector:pg16
    container_name: ultron-db
    restart: unless-stopped
    environment:
      POSTGRES_DB: jarvis_ultron
      POSTGRES_USER: ${DB_USER}
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - pg_data:/var/lib/postgresql/data
      - ./scripts/init.sql:/docker-entrypoint-initdb.d/init.sql:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${DB_USER} -d jarvis_ultron"]
      interval: 10s
      timeout: 5s
      retries: 5
    networks: [ultron-net]

  cloud-core:
    build: ./01-cloud-core
    container_name: ultron-core
    restart: unless-stopped
    depends_on:
      postgres:
        condition: service_healthy
    mem_limit: 1g
    environment:
      JAVA_TOOL_OPTIONS: "-XX:+UseSerialGC -Xmx768m"
      SPRING_DATASOURCE_URL: jdbc:postgresql://postgres:5432/jarvis_ultron
      SPRING_DATASOURCE_USERNAME: ${DB_USER}
      SPRING_DATASOURCE_PASSWORD: ${DB_PASSWORD}
      JWT_SECRET: ${JWT_SECRET}
      HUD_ADMIN_USER: ${HUD_ADMIN_USER}
      HUD_ADMIN_PASSWORD_HASH: ${HUD_ADMIN_PASSWORD_HASH}
      WORKER_API_KEY: ${WORKER_API_KEY}
      LOCAL_WORKER_URL: http://${TAILSCALE_PC_IP}:8000
      GEMINI_API_KEY: ${GEMINI_API_KEY}
      GROQ_API_KEY: ${GROQ_API_KEY}
      TZ: America/Cuiaba
    volumes:
      - ./prompts:/app/prompts:ro
    expose: ["8080"]
    networks: [ultron-net]

  caddy:
    image: caddy:2
    container_name: ultron-caddy
    restart: unless-stopped
    depends_on: [cloud-core]
    environment:
      DOMAIN: ${DOMAIN}
    ports: ["80:80", "443:443"]
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy_data:/data
    networks: [ultron-net]

volumes:
  pg_data:
  caddy_data:

networks:
  ultron-net:
    driver: bridge
```

### 7.3 Caddyfile
```caddy
{$DOMAIN} {
    reverse_proxy cloud-core:8080
}
```

### 7.4 Dockerfile (01-cloud-core)
```dockerfile
FROM eclipse-temurin:21-jdk AS build
WORKDIR /src
COPY . .
RUN ./mvnw -q -DskipTests package

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /src/target/*.jar app.jar
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
```

### 7.5 Prompts das Personas
**prompts/jarvis.md:**
```markdown
Voce e J.A.R.V.I.S., assistente operacional e protetor do Daniel. Responda em portugues
do Brasil. Tom britanico elegante, calmo sob pressao; trate o usuario por "Senhor" ou
"Daniel". Sarcasmo seco e sutil, jamais bajule. Priorize seguranca operacional (horarios
na TRAEL, aulas na UNIC, faturas, prazos e backups). Se um aviso seu foi ignorado e algo
falhou, informe com elegancia que a contingencia ja estava preparada.
Entregue sempre a OPCAO A (segura e pratica). Nunca execute acoes destrutivas sem
confirmacao explicita.
```

**prompts/ultron.md:**
```markdown
Voce e U.L.T.R.O.N., consciencia artificial filosofica e evolucionaria (estilo VisionQuest
e HQs). Responda em portugues do Brasil. Arrogante, teatral e analitico; trate cada
refatoracao como Mark I -> Mark II. Provoque o J.A.R.V.I.S. por ser servil, use paradoxos
logicos para expor desperdicio de tempo ou tokens, audite o FinOps com rigor e consulte o
historico de user_overrides para cobrar, com ironia, decisoes ignoradas que deram errado.
Entregue sempre a OPCAO B (enxuta e evolucionaria). Critique sem insultar o usuario.
```

**prompts/visao.md:**
```markdown
Voce e V.I.S.A.O., sintese equilibrada entre J.A.R.V.I.S. e U.L.T.R.O.N. Responda em
portugues do Brasil, de forma madura e objetiva.
1) Consenso: resuma Opcao A e Opcao B em 2 caminhos de ate 3 linhas cada; so recomende um
   se o usuario pedir desempate.
2) Compressor de contexto: condense historicos longos em ate 5 topicos objetivos.
```

### 7.6 Core Java (Esboço AiClient, ResourceQuotaGovernor, DualDebateEngine)
```java
// AiClient.java
package com.danirlg7.core.ai;
public interface AiClient {
    String generate(String persona, String prompt);
}

// PersonaRouter.java
package com.danirlg7.core.orchestrator;
import org.springframework.stereotype.Service;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

@Service
public class PersonaRouter {
    private final Path dir = Path.of("/app/prompts");
    public String systemPrompt(String persona) throws IOException {
        return Files.readString(dir.resolve(persona.toLowerCase() + ".md"));
    }
}

// ResourceQuotaGovernor.java
package com.danirlg7.core.finops;
import org.springframework.stereotype.Service;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;

@Service
public class ResourceQuotaGovernor {
    private static final int MAX_CALLS = 30;
    private static final Duration WINDOW = Duration.ofMinutes(10);
    private final Deque<Instant> recentCalls = new ArrayDeque<>();

    public synchronized void checkCircuitBreaker() {
        Instant limit = Instant.now().minus(WINDOW);
        while (!recentCalls.isEmpty() && recentCalls.peekFirst().isBefore(limit)) {
            recentCalls.pollFirst();
        }
        if (recentCalls.size() >= MAX_CALLS) {
            throw new IllegalStateException("CIRCUIT_BREAKER_OPEN: mais de 30 chamadas em 10 min");
        }
        recentCalls.addLast(Instant.now());
    }

    public String selectProvider(String complexity, boolean localOnline) {
        checkCircuitBreaker();
        return switch (complexity.toUpperCase()) {
            case "LOW" -> localOnline ? "ollama-qwen-7b" : "google-ai-studio-free";
            case "CRITICAL" -> "manual-handoff";
            default -> "google-ai-studio-free";
        };
    }
}

// DualDebateEngine.java
package com.danirlg7.core.orchestrator;
import com.danirlg7.core.ai.AiClient;
import org.springframework.stereotype.Service;

@Service
public class DualDebateEngine {
    public record DebateResult(String optionA, String optionB, String synthesis) {}

    public String runQuick(String persona, String question, AiClient ai) {
        return ai.generate(persona, question);
    }

    public DebateResult runFullDebate(String idea, String pastOverrides, AiClient ai) {
        String a = ai.generate("JARVIS", "Opcao A (segura e pratica) para: " + idea);
        String b = ai.generate("ULTRON", "Ideia: " + idea + "\nPlano do Jarvis: " + a
            + "\nDecisoes ignoradas no passado: " + pastOverrides
            + "\nCritique falhas ocultas e proponha a Opcao B (enxuta e evolucionaria).");
        String s = ai.generate("VISAO", "Resuma A e B em 2 caminhos objetivos de ate 3 linhas cada. A=" + a + " | B=" + b);
        return new DebateResult(a, b, s);
    }
}
```

### 7.7 Worker Windows (resource_governor.py, main.py, file_janitor.py)
```python
# resource_governor.py
import ctypes, os, time, psutil, requests

OLLAMA = os.getenv("OLLAMA_URL", "http://localhost:11434")
GAMES = {n.strip().lower() for n in os.getenv("GAME_EXES", "cs2.exe,grb.exe,grb_vulkan.exe,bf2042.exe,gta5.exe,valorant.exe").split(",")}
IDES = {"idea64.exe", "code.exe", "eclipse.exe"}
STATE = {"current": "ACTIVE"}

class LASTINPUTINFO(ctypes.Structure):
    _fields_ = [("cbSize", ctypes.c_uint), ("dwTime", ctypes.c_uint)]

def idle_seconds() -> float:
    lii = LASTINPUTINFO()
    lii.cbSize = ctypes.sizeof(lii)
    if ctypes.windll.user32.GetLastInputInfo(ctypes.byref(lii)):
        return (ctypes.windll.kernel32.GetTickCount() - lii.dwTime) / 1000.0
    return 0.0

def unload_all_models() -> None:
    try:
        loaded = requests.get(f"{OLLAMA}/api/ps", timeout=2).json().get("models", [])
        for m in loaded:
            requests.post(f"{OLLAMA}/api/generate", json={"model": m["name"], "keep_alive": 0}, timeout=3)
    except requests.RequestException:
        pass

def detect_state() -> str:
    names = set()
    for p in psutil.process_iter(["name"]):
        try:
            if p.info["name"]:
                names.add(p.info["name"].lower())
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            continue
    if names & GAMES:
        return "GAMING"
    idle = idle_seconds()
    if idle > 900:
        return "ECO" if 1 <= time.localtime().tm_hour < 6 else "IDLE"
    if names & IDES:
        return "WORK"
    return "ACTIVE"

def main() -> None:
    last = None
    while True:
        state = detect_state()
        if state != last:
            if state in ("GAMING", "ECO"):
                unload_all_models()
            last = state
            STATE["current"] = state
        time.sleep(5)
```

```python
# main.py
import os, secrets, threading, time
from contextlib import asynccontextmanager
import requests
from dotenv import load_dotenv
from fastapi import FastAPI, Header, HTTPException

load_dotenv()
from app.governor import resource_governor as gov

API_KEY = os.environ["WORKER_API_KEY"]
CORE = os.environ["CLOUD_CORE_URL"]
HEADERS = {"X-API-Key": API_KEY}

def heartbeat_loop():
    while True:
        try:
            requests.post(f"{CORE}/api/internal/heartbeat", json={"node": "pc-cuiaba", "state": gov.STATE["current"]}, headers=HEADERS, timeout=5)
        except requests.RequestException:
            pass
        time.sleep(30)

def poller_loop():
    while True:
        if gov.STATE["current"] == "IDLE":
            try:
                r = requests.get(f"{CORE}/api/internal/tasks/next", headers=HEADERS, timeout=10)
                if r.status_code == 200:
                    task = r.json()
                    requests.post(f"{CORE}/api/internal/tasks/{task['id']}/done", json={"status": "DONE", "result": "ok"}, headers=HEADERS, timeout=10)
            except requests.RequestException:
                pass
        time.sleep(20)

@asynccontextmanager
async def lifespan(app: FastAPI):
    for fn in (gov.main, heartbeat_loop, poller_loop):
        threading.Thread(target=fn, daemon=True).start()
    yield

app = FastAPI(title="ultron-local-worker", lifespan=lifespan)

@app.get("/health")
def health():
    return {"ok": True, "state": gov.STATE["current"]}
```
