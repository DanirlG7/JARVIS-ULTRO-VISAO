---
title: J.A.R.V.I.S., U.L.T.R.O.N. & V.I.S.Ã.O.
tags:
  - projeto
  - arquitetura
  - spring-boot
  - react
  - python
status: ativo
---

# Projeto J.A.R.V.I.S., U.L.T.R.O.N. & V.I.S.Ã.O.

Repositório de código: `C:\JARVIS-ULTRO-VISAO` *(fora do Obsidian/OneDrive para evitar lentidão e conflitos de build)*.

## Componentes Principais

- **01-cloud-core:** Java 21 + Spring Boot 3 + PostgreSQL 16 (`pgvector`) + Flyway.
- **02-web-hud:** React + TypeScript + Tailwind + Vite PWA (`127.0.0.1:5173`).
- **03-local-worker:** Python 3.13.9 nativo no Windows + Governador RX 6600 + Indexador Obsidian/RAG + Ponte de escrita segura.
- **jarvis-pc-monitor:** Supervisor de hardware local (`127.0.0.1:8765`).

## Como usar junto com o Obsidian

- Use [[00-Painel-Cerebro|Painel Central]] como tela inicial no Obsidian.
- Registre decisões de arquitetura e ideias aqui em `01-arquitetura/` e `06-Projetos/`.
- Use o Web HUD (aba **Obsidian**) para reindexar todos os vaults, buscar em tempo real e sincronizar memórias.

Voltar para [[00-Painel-Cerebro]].
