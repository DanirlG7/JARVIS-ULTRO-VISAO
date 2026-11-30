# Ecossistema J.A.R.V.I.S., U.L.T.R.O.N. & V.I.S.Ã.O.

Guia Mestre v5 — Assistente Pessoal Distribuído Multi-IA com Tríade de Personas e Custo R$ 0,00 Extra.

---

## 📌 Visão Geral
Sistema de produtividade e orquestração pessoal distribuído em três camadas:
1. **Núcleo Cloud 24/7:** Oracle Cloud Always Free (ARM, 2 OCPUs, 12 GB RAM) rodando Spring Boot 3, PostgreSQL com pgvector e Caddy com HTTPS automático.
2. **Interface Web / Mobile:** Web HUD PWA construído em React, TypeScript e Tailwind CSS, hospedado na Vercel Hobby.
3. **Nó Operário Local:** PC Windows 11 com AMD Radeon RX 6600 (8 GB VRAM), FastAPI e Ollama nativo para processamento em períodos ociosos.

A comunicação interna é 100% isolada via rede Mesh VPN **Tailscale**.

---

## 🚀 Status do Projeto
- [x] **Setup de Governança e Documentação v5:** Concluído.
- [ ] **Passo 0 (Em Validação):** Validação de Hardware (RX 6600 + Ollama) e Nuvem (Oracle ARM).
- [ ] **Sprint 1 (Próximo):** Infraestrutura Docker, Caddyfile e `init.sql`.

---

## 🧭 Para Agentes e Desenvolvedores
Este repositório é operado em cooperação por múltiplos agentes de IA (Antigravity/Gemini, Claude, ChatGPT e Ollama).
* A fonte única de verdade é o arquivo [`CONTEXTO_PROJETO.md`](CONTEXTO_PROJETO.md).
* As decisões arquiteturais estão registradas em [`docs/DECISOES.md`](docs/DECISOES.md).
* O histórico de versões está em [`CHANGELOG.md`](CHANGELOG.md).
