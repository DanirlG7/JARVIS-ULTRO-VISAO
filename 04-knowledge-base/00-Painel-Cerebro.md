---
title: Painel Central - Cérebro Conjunto
tags:
  - moc
  - cerebros/conjunto
  - jarvis
  - obsidian
---

# Painel Central — Cérebro Conjunto (Obsidian + J.A.R.V.I.S. / U.L.T.R.O.N. / V.I.S.Ã.O.)

> Este Vault (`04-knowledge-base/`) é a **memória visual e organizada** compartilhada entre **você**, o **Obsidian**, as personas do **01-cloud-core** (para os futuros **App PC e App Celular**) e o **Antigravity**.
> Código, containers e segredos continuam isolados fora do Obsidian em `C:\JARVIS-ULTRO-VISAO\` (sem `node_modules`, `.git`, `.venv` ou conflitos de OneDrive).

---

## Mapa Rápido das Pastas

| Pasta | Para que serve | Quem escreve |
|---|---|---|
| [[00-Entrada-e-Diario/Indice-Diario\|00-Entrada-e-Diario]] | Notas diárias (`YYYY-MM-DD`), briefings `06:30`, fechamentos `22:30` e capturas rápidas | Você + J.A.R.V.I.S. |
| [[01-arquitetura/Indice-Arquitetura\|01-arquitetura]] | Arquitetura, decisões técnicas, diagramas e padrões | Você + Antigravity |
| [[02-gestao-pcp/Indice-Gestao\|02-gestao-pcp]] | Gestão, rotina, estudos, processos e checklists | Você + J.A.R.V.I.S. |
| [[03-marketing/Indice-Marketing\|03-marketing]] | Ideias de conteúdo, campanhas e posicionamento | Você + Personas |
| [[04-financas/Indice-Financas\|04-financas]] | Finanças pessoais, faturas, recibos e FinOps | Você + J.A.R.V.I.S. (local) |
| [[05-Jarvis-Memoria/Indice-Memoria-IA\|05-Jarvis-Memoria]] | Espelho de lições aprendidas (`user_preferences`), resumos da V.I.S.Ã.O. e relatórios `CODE_FACTORY` | Sistema (Sync automático) |
| [[06-Projetos/JARVIS-ULTRO-VISAO\|06-Projetos]] | Páginas de projetos ativos ligadas por `[[wikilinks]]` | Você + IAs |
| `99-Templates/` | Modelos prontos para Nota Diária, Projeto, Decisão e Estudo | Templates Obsidian |
| `99-Anexos/` | Imagens e PDFs colados no Obsidian (ignorados pelo Git) | Obsidian |

---

## Como o Cérebro Conjunto funciona na prática

1. **Você escreve no Obsidian** (neste vault ou nos seus outros vaults conectados via `OBSIDIAN_VAULT_PATHS`).
2. **Privacidade estrita (`ADR-011`):** notas indexadas por RAG ou lidas do Obsidian são marcadas como `SENSITIVE_LOCAL_ONLY` e processadas **somente no Ollama local (RX 6600)** — nunca enviadas para APIs externas.
3. **Leitura & Busca semântica (Mão de Ida):** o worker indexa `.md` em `IDLE` (ignorando `.obsidian/` e `.trash/`), preservando títulos `#`, `#tags`, frontmatter YAML e `[[wikilinks]]` no `pgvector`.
4. **Escrita controlada (Mão de Volta):**
   - Briefings (`06:30`) e Fechamentos (`22:30`) são anexados automaticamente na Nota Diária em `00-Entrada-e-Diario/YYYY-MM-DD.md`.
   - No chat do assistente (via API `/api/ask` nos futuros App PC/Celular), quando o J.A.R.V.I.S. sugerir salvar ou anexar uma nota, exige confirmação explícita (`CONFIRMATION_REQUIRED`) antes de gravar no disco.
   - As rotas `/api/obsidian/*` e o worker mantêm a busca nos vaults, captura rápida, sincronização de memórias para `05-Jarvis-Memoria/` e auto-sync silencioso em segundo plano.

---

## Links Diretos

- [[06-Projetos/JARVIS-ULTRO-VISAO|Projeto J.A.R.V.I.S. / U.L.T.R.O.N. / V.I.S.Ã.O.]]
- [[05-Jarvis-Memoria/Indice-Memoria-IA|Memória Viva das Personas]]
- [[00-Entrada-e-Diario/Indice-Diario|Entrada e Notas Diárias]]
